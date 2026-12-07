"use client";

import { useMemo } from "react";
import { useAuth } from "@qsweber/auth-kit";
import { ApiClient } from "./client";

/**
 * Hook to get an authenticated API client.
 *
 * The client always calls its own origin (paths start with /api/v0). The site's CloudFront
 * distribution proxies /api/* to the geo-journal API, and `npm run dev` proxies it to the dev
 * site (next.config.js).
 */
export const useApiClient = (): ApiClient => {
  const { getIdToken } = useAuth();

  return useMemo(
    () => new ApiClient({ baseUrl: "", getIdToken }),
    [getIdToken],
  );
};
