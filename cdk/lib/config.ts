export interface EnvConfig {
  env: string;
  account: string;
  region: string;
  // S3 bucket holding the static site, named {repo}-{env}-site.
  bucketName: string;
  // Hostname the site is served at through CloudFront.
  siteDomain: string;
  zoneId: string;
  certificateArn: string;
  // Hostname of the geo-journal API's execute-api endpoint (the geo-journal stack's ApiURL
  // output, without https:// and /v1). CloudFront proxies /api/* to that host.
  apiHostname: string;
}
