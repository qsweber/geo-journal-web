import { Amplify } from "aws-amplify";

export interface AuthKitConfig {
  userPoolId: string;
  userPoolClientId: string;
  region?: string;
}

let authConfig: AuthKitConfig | null = null;

/**
 * Configures Cognito/Amplify auth for the app. Call this once, early, and not
 * from within a component body (see lib/auth-setup.ts).
 */
export const configureAuth = (config: AuthKitConfig): void => {
  if (!config.userPoolId || !config.userPoolClientId) {
    return;
  }

  authConfig = config;

  Amplify.configure({
    Auth: {
      Cognito: {
        userPoolId: config.userPoolId,
        userPoolClientId: config.userPoolClientId,
      },
    },
  });
};

export const isAuthConfigured = (): boolean => authConfig !== null;
