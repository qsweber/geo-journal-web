"use client";

import { useMemo } from "react";
import { useAuth } from "@qsweber/auth-kit";
import { ApiClient } from "./client";

// The API is served on the site's own origin: CloudFront sends /api/* to it, and in local
// development next.config.js proxies /api/* to the dev site.
const API_BASE_URL = "/api/v1";

/**
 * Hook to get an API client that sends the signed-in user's ID token.
 */
export const useApiClient = (): ApiClient => {
  const { getIdToken } = useAuth();

  return useMemo(
    () => new ApiClient({ baseUrl: API_BASE_URL, getIdToken }),
    [getIdToken],
  );
};
