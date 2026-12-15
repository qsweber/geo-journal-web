import { configureAuth } from "@qsweber/auth-kit";
import { cognitoConfig } from "./cognito-config";

configureAuth({
  ...cognitoConfig(process.env.NEXT_PUBLIC_STAGE),
  region: "us-west-2",
});
