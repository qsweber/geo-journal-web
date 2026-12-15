// The Cognito user pool and app client for each stage, created by the geo-journal stacks
// (qsweber/geo-journal; its CognitoUserPoolId and CognitoUserPoolClientId outputs). Both IDs are
// public: every visitor's browser receives them.
const pools = {
  dev: {
    userPoolId: "us-west-2_cZd2FyC4g",
    userPoolClientId: "1lg8ab88foqkg9upe0v3t7krs6",
  },
  prod: {
    userPoolId: "us-west-2_E17RlloBP",
    userPoolClientId: "4chj22ktu0op51bs8obgrn46p0",
  },
};

// cognitoConfig returns the pool for a stage. CI builds each stage with NEXT_PUBLIC_STAGE set;
// anything else (local development, the smoke tests) uses dev.
export function cognitoConfig(stage: string | undefined) {
  return stage === "prod" ? pools.prod : pools.dev;
}
