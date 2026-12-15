const {
  PHASE_DEVELOPMENT_SERVER,
  PHASE_PRODUCTION_BUILD,
} = require("next/constants");

module.exports = (phase) => {
  // A build is deployed to one stage, and NEXT_PUBLIC_STAGE picks that stage's Cognito user pool
  // (lib/cognito-config.ts). Refuse to build without it, so a prod build can't fall back to the
  // dev pool.
  if (
    phase === PHASE_PRODUCTION_BUILD &&
    !["dev", "prod"].includes(process.env.NEXT_PUBLIC_STAGE)
  ) {
    throw new Error(
      `NEXT_PUBLIC_STAGE must be "dev" or "prod" to build, not ${JSON.stringify(process.env.NEXT_PUBLIC_STAGE)}`,
    );
  }

  /** @type {import('next').NextConfig} */
  const nextConfig = {
    output: "export",
    trailingSlash: true,
    images: {
      unoptimized: true,
    },
    // @qsweber/auth-kit ships raw TS/TSX source rather than a prebuilt dist,
    // so Next's own compiler is the only thing that ever compiles its
    // Emotion styled-components (consistent with this app's own).
    transpilePackages: ["@qsweber/auth-kit"],
  };

  // In production, CloudFront proxies /api/* to the API. The dev server does the same against
  // the dev site, so the browser calls its own origin either way and the API needs no CORS.
  // Rewrites can't be combined with a static export, so the dev server skips the export, and it
  // skips the trailing-slash redirect, which would turn /api/v1/photos into /api/v1/photos/.
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    delete nextConfig.output;
    nextConfig.skipTrailingSlashRedirect = true;
    nextConfig.rewrites = async () => [
      {
        source: "/api/:path*",
        destination: "https://geojournal-dev.quinnweber.com/api/:path*",
      },
    ];
  }

  return nextConfig;
};
