import { App, CfnOutput, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { CfnBucket, CfnBucketPolicy } from "aws-cdk-lib/aws-s3";
import {
  CfnCachePolicy,
  CfnDistribution,
  CfnFunction,
  OriginRequestPolicy,
} from "aws-cdk-lib/aws-cloudfront";
import { CfnRecordSet } from "aws-cdk-lib/aws-route53";
import { Construct } from "constructs";
import { EnvConfig } from "./config";

export class GeoJournalWebStack extends Stack {
  constructor(scope: App, id: string, cfg: EnvConfig, props: StackProps) {
    super(scope, id, props);

    const siteOriginId = "site";

    const bucket = new CfnBucket(this, "Bucket", {
      bucketName: cfg.bucketName,
      versioningConfiguration: {
        status: "Enabled",
      },
      bucketEncryption: {
        serverSideEncryptionConfiguration: [
          {
            serverSideEncryptionByDefault: {
              sseAlgorithm: "AES256",
            },
          },
        ],
      },
      websiteConfiguration: {
        indexDocument: "index.html",
        errorDocument: "index.html",
      },
      ownershipControls: {
        rules: [{ objectOwnership: "ObjectWriter" }],
      },
      publicAccessBlockConfiguration: {
        blockPublicAcls: false,
        ignorePublicAcls: false,
        blockPublicPolicy: false,
        restrictPublicBuckets: false,
      },
    });
    bucket.applyRemovalPolicy(RemovalPolicy.RETAIN);

    const bucketPolicy = new CfnBucketPolicy(this, "BucketPolicy", {
      bucket: bucket.ref,
      policyDocument: {
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Principal: "*",
            Action: ["s3:GetObject"],
            Resource: [`arn:aws:s3:::${cfg.bucketName}/*`],
          },
        ],
      },
    });
    bucketPolicy.addDependency(bucket);

    // The geo-journal API (qsweber/geo-journal) is served at its execute-api endpoint.
    const apiOriginId = "geo-journal-api";

    // The API serves /v0/...; strip the /api prefix the site uses for it. The /api/* behaviour
    // is the only one using this function, so every URI it sees starts with "/api/".
    const stripApiPrefix = new CfnFunction(this, "StripApiPrefixFunction", {
      name: `geo-journal-web-${cfg.env}-strip-api-prefix`,
      autoPublish: true,
      functionConfig: {
        comment: "Strips the /api prefix before requests reach the API origin",
        runtime: "cloudfront-js-2.0",
      },
      functionCode: [
        "function handler(event) {",
        "  var request = event.request;",
        '  request.uri = request.uri.substring("/api".length);',
        "  return request;",
        "}",
      ].join("\n"),
    });

    // API responses are never cached (the API sends Cache-Control: no-store and the default TTL
    // is 0), but this can't be the managed CachingDisabled policy: CloudFront forwards the
    // Authorization header on GET requests only when the cache policy puts it in the cache key,
    // and a policy can only have cache key headers when its max TTL is above 0. Keying on
    // Authorization also means one user's response could never be served to another.
    const apiCachePolicy = new CfnCachePolicy(this, "ApiCachePolicy", {
      cachePolicyConfig: {
        name: `geo-journal-web-${cfg.env}-api`,
        comment: "Forwards Authorization to the API; responses are not cached",
        minTtl: 0,
        defaultTtl: 0,
        maxTtl: 1,
        parametersInCacheKeyAndForwardedToOrigin: {
          enableAcceptEncodingGzip: false,
          enableAcceptEncodingBrotli: false,
          headersConfig: {
            headerBehavior: "whitelist",
            headers: ["Authorization"],
          },
          queryStringsConfig: { queryStringBehavior: "all" },
          cookiesConfig: { cookieBehavior: "none" },
        },
      },
    });

    const distribution = new CfnDistribution(this, "Distribution", {
      distributionConfig: {
        enabled: true,
        aliases: [cfg.siteDomain],
        defaultRootObject: "index.html",
        ipv6Enabled: true,
        comment: "",
        priceClass: "PriceClass_All",
        httpVersion: "http2",
        origins: [
          {
            id: siteOriginId,
            domainName: `${cfg.bucketName}.s3-website-${cfg.region}.amazonaws.com`,
            customOriginConfig: {
              httpPort: 80,
              httpsPort: 443,
              originProtocolPolicy: "http-only",
              originSslProtocols: ["TLSv1", "TLSv1.1", "TLSv1.2"],
            },
          },
          {
            id: apiOriginId,
            domainName: cfg.apiHostname,
            customOriginConfig: {
              httpsPort: 443,
              originProtocolPolicy: "https-only",
              originSslProtocols: ["TLSv1.2"],
            },
          },
        ],
        // Path-based routing (CloudFront calls these cache behaviors): /api/* goes to the API,
        // uncached, and every other path falls through to defaultCacheBehavior (the S3 site). The
        // AllViewerExceptHostHeader policy forwards the query string and headers but not Host:
        // API Gateway needs its own hostname there. The body of POST and DELETE requests is
        // always forwarded.
        cacheBehaviors: [
          {
            pathPattern: "/api/*",
            targetOriginId: apiOriginId,
            viewerProtocolPolicy: "redirect-to-https",
            allowedMethods: [
              "GET",
              "HEAD",
              "OPTIONS",
              "PUT",
              "PATCH",
              "POST",
              "DELETE",
            ],
            cachedMethods: ["GET", "HEAD"],
            compress: true,
            cachePolicyId: apiCachePolicy.attrId,
            originRequestPolicyId:
              OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER
                .originRequestPolicyId,
            functionAssociations: [
              {
                eventType: "viewer-request",
                functionArn: stripApiPrefix.attrFunctionArn,
              },
            ],
          },
        ],
        defaultCacheBehavior: {
          targetOriginId: siteOriginId,
          viewerProtocolPolicy: "redirect-to-https",
          allowedMethods: ["GET", "HEAD"],
          cachedMethods: ["GET", "HEAD"],
          compress: true,
          minTtl: 31536000,
          defaultTtl: 31536000,
          maxTtl: 31536000,
          forwardedValues: {
            queryString: false,
            cookies: {
              forward: "none",
            },
          },
        },
        restrictions: {
          geoRestriction: {
            restrictionType: "none",
          },
        },
        viewerCertificate: {
          acmCertificateArn: cfg.certificateArn,
          sslSupportMethod: "sni-only",
          minimumProtocolVersion: "TLSv1.2_2021",
        },
      },
    });

    distribution.applyRemovalPolicy(RemovalPolicy.RETAIN);
    distribution.addDependency(bucket);

    const cnameRecord = new CfnRecordSet(this, "CNameRecord", {
      name: cfg.siteDomain,
      type: "CNAME",
      hostedZoneId: cfg.zoneId,
      ttl: "3600",
      resourceRecords: [distribution.attrDomainName],
    });
    cnameRecord.applyRemovalPolicy(RemovalPolicy.RETAIN);
    cnameRecord.addDependency(distribution);

    new CfnOutput(this, "DistributionId", { value: distribution.ref });
    new CfnOutput(this, "SiteUrl", { value: `https://${cfg.siteDomain}` });
    new CfnOutput(this, "S3BucketUri", { value: `s3://${cfg.bucketName}` });
    new CfnOutput(this, "ApiUrl", {
      value: `https://${cfg.siteDomain}/api/v0`,
    });
    new CfnOutput(this, "UserPoolId", { value: cfg.userPoolId });
    new CfnOutput(this, "UserPoolClientId", { value: cfg.userPoolClientId });
  }
}
