export interface EnvConfig {
  env: string;
  account: string;
  region: string;
  // S3 bucket holding the static site, named {repo}-{env}-site.
  bucketName: string;
  // Hostname the site is served at through CloudFront. Passkeys are bound to it, so it must
  // match SiteDomainName in geo-journal's cdk/main.go (the Cognito WebAuthn relying party).
  siteDomain: string;
  zoneId: string;
  certificateArn: string;
  // Hostname of the geo-journal API's execute-api endpoint (the geo-journal stack's ApiURL
  // output, without https:// and /v0). CloudFront proxies /api/* to that host.
  apiHostname: string;
  // Cognito user pool and client, owned by the geo-journal stack.
  userPoolId: string;
  userPoolClientId: string;
}
