# Geo Journal Web

![CI](https://github.com/qsweber/geo-journal-web/actions/workflows/production.yml/badge.svg)

The front end for [geo-journal](https://github.com/qsweber/geo-journal): a visual travel journal.
Upload photos and see them on a map, by where they were taken.

Prod: https://geojournal.quinnweber.com/ (dev: https://geojournal-dev.quinnweber.com/)

Built with [Next.js](https://nextjs.org/) (App Router) as a fully static export, with Emotion for
styling and [`@qsweber/auth-kit`](https://github.com/qsweber/auth-kit) (Amplify Auth, Cognito) for
accounts, including passkey sign-in.

## Authentication

The Cognito user pool and app client are created by the geo-journal stacks, not here. Their IDs
for each stage are in `lib/cognito-config.ts`, picked by `NEXT_PUBLIC_STAGE`. `next build` fails
unless it's `dev` or `prod`, so a prod build can't fall back to the dev pool; CI sets it for each
stage. The dev server and unit tests don't need it, and use the dev pool. If a pool is
ever replaced, update its IDs there (geo-journal's `CognitoUserPoolId` and
`CognitoUserPoolClientId` outputs).

`@qsweber/auth-kit` is installed from GitHub Packages, so `npm install` needs a GitHub token with
`read:packages` in `GH_PACKAGES_TOKEN` (see `.npmrc`). CI reads it from the `GH_PACKAGES_TOKEN`
repository secret.

## API

The site calls the API on its own origin at `/api/v1/...` (`lib/api/client.ts`). The CloudFront
distribution sends `/api/*` to the geo-journal API's execute-api endpoint, uncached, with a
CloudFront Function that strips the `/api` prefix (the API serves `/v1/...`). The endpoint's
hostname is `apiHostname` in `cdk/config/*.json` (the geo-journal stack's `ApiURL` output, without
`https://` and `/v1`); update it there if the API is ever replaced.

The API has no CORS configuration, so the browser must always call it on the page's own origin.
For local development, `npm run dev` proxies `/api/*` to the dev site
(`https://geojournal-dev.quinnweber.com/api/*`; see `next.config.js`), so no setup is needed.

## Available Scripts

- `npm run dev`: run the app in development mode at http://localhost:3000
- `NEXT_PUBLIC_STAGE=dev npm run build`: build and export the static site to `out/` (with the dev
  user pool; `next build` requires `NEXT_PUBLIC_STAGE`)
- `npm run lint`: run ESLint (with Prettier) across the project
- `npm test`: run the unit tests (Vitest, `{app,lib}/**/*.test.{ts,tsx}`)
- `npm run test:smoke`: run the Playwright smoke tests against `out/` (build first)

## Deployment

AWS CDK (`cdk/`) manages the S3 + CloudFront + Route 53 infrastructure. The site is served from
the `geo-journal-web-{dev,prod}-site` bucket by CloudFront at the hostname in `cdk/config/*.json`
(`siteDomain`). To work with it locally:

```bash
cd cdk
npm install
npx cdk diff geo-journal-web-dev        # or geo-journal-web-prod
npx cdk deploy geo-journal-web-dev
```

CI (`.github/workflows/ci.yml`) is a reusable workflow that tests, lints and type-checks, builds
the site, runs the Playwright smoke tests against the build and synthesizes the stacks. Its deploy
job then runs `cdk deploy`, syncs `out/` to S3, invalidates CloudFront and waits for the
invalidation, and a final job checks the live site and the API (through the site's `/api/*`)
respond.

- Pull requests to `main` deploy `geo-journal-web-dev`.
- Pushes to `main` deploy `geo-journal-web-prod` and cut a GitHub release.
- Deploys to one environment never overlap: each workflow is in a `deploy-dev` / `deploy-prod`
  concurrency group with `cancel-in-progress: false`.

No AWS secrets are needed: workflows assume the `github-actions-deploy` IAM role via GitHub OIDC
(defined in [qsweber/infrastructure](https://github.com/qsweber/infrastructure)). The `dev` and
`prod` GitHub environments are used for the deploy job.
