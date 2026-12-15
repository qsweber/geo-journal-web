import { describe, expect, it } from "vitest";
import { cognitoConfig } from "./cognito-config";

describe("cognitoConfig", () => {
  it("uses the prod pool for prod builds", () => {
    expect(cognitoConfig("prod").userPoolId).toBe("us-west-2_E17RlloBP");
  });

  it("uses the dev pool for dev builds, local development and tests", () => {
    for (const stage of ["dev", undefined, ""]) {
      expect(cognitoConfig(stage).userPoolId).toBe("us-west-2_cZd2FyC4g");
    }
  });
});
