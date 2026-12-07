# Geo Journal Web

![CI](https://github.com/qsweber/geo-journal-web/actions/workflows/production.yml/badge.svg)

Prod: https://geojournal.quinnweber.com/ (dev: https://geojournal-dev.quinnweber.com/)

A personal website template built with [Next.js](https://nextjs.org/) and configured for static site generation.

## Features

- Built with Next.js 14 App Router
- Static site export (no server required)
- TypeScript support
- Emotion CSS-in-JS for styling
- Responsive design
- **AWS Cognito Authentication** - User registration, login, and email verification

## Authentication

This template includes AWS Cognito integration for user authentication. The Cognito user pool
itself is created and managed by the paired [geo-journal](https://github.com/qsweber/geo-journal)
backend, not by this repo - see [docs/COGNITO_SETUP.md](./docs/COGNITO_SETUP.md) for details.

### Quick Start for Authentication

1. Get the user pool ID and client ID for your environment from `cdk/config/dev.json` or
   `cdk/config/prod.json` in this repo (or from geo-journal's CDK stack outputs).
2. Set environment variables in `.env.local`:
   ```
   NEXT_PUBLIC_COGNITO_REGION=us-west-2
   NEXT_PUBLIC_COGNITO_USER_POOL_ID=<your-pool-id>
   NEXT_PUBLIC_COGNITO_CLIENT_ID=<your-client-id>
   ```
3. Run the app: `npm run dev`

## Available Scripts

In the project directory, you can run:

### `npm run dev`

Runs the app in development mode.\
Open [http://localhost:3000](http://localhost:3000) to view it in the browser.

The page will hot-reload if you make edits.\
You will also see any lint errors in the console.

### `npm run build`

Builds the app for production and exports it as a static site to the `out` folder.\
The site is fully static with all pages pre-rendered at build time.

The build is optimized for the best performance.\
Your app is ready to be deployed!

### `npm start`

Starts the Next.js production server locally.\
Note: For static hosting, deploy the contents of the `out` folder instead.

## API

The site calls the [geo-journal](https://github.com/qsweber/geo-journal) API at `/api/v0/...` on
its own origin. The CloudFront distribution sends `/api/*` to the API's execute-api endpoint,
uncached, with a CloudFront Function that strips the `/api` prefix (the API serves `/v0/...`). The
endpoint's hostname is `apiHostname` in `cdk/config/*.json` (the geo-journal stack's `ApiURL`
output, without `https://` and `/v0`); update it there if the API is ever replaced. The `/api/*`
behaviour uses a cache policy that keys on (and so forwards) the `Authorization` header with a
default TTL of 0, since CloudFront drops `Authorization` on GET requests otherwise.

The API has no CORS configuration, so the browser must always call it on the page's own origin.
For local development, `npm run dev` proxies `/api/*` to the dev site
(`https://geojournal-dev.quinnweber.com/api/*`; see `next.config.js`), so no setup is needed.

## Deployment

This site is configured for static export. After running `npm run build`, the static files will be in the `out` directory.

AWS CDK (`cdk/`) manages the S3 + CloudFront + Route 53 infrastructure. The site is built into the
`geo-journal-web-{dev,prod}-site` bucket and served by CloudFront at the hostname in
`cdk/config/*.json` (`siteDomain`). To work with it locally:

```bash
cd cdk
npm install
npx cdk diff geo-journal-web-dev        # or geo-journal-web-prod
npx cdk deploy geo-journal-web-dev
```

CI (`.github/workflows/ci.yml`) is a reusable workflow that lints, runs `cdk deploy`, builds the
site, syncs `out/` to S3, invalidates CloudFront, and then checks the live site and the API
(through the site's `/api/*`) respond.

- Pull requests to `main` deploy `geo-journal-web-dev` and show a CDK diff for prod.
- Pushes to `main` deploy `geo-journal-web-prod` and cut a GitHub release.
- Deploys to one environment never overlap: each workflow is in a `deploy-dev` / `deploy-prod`
  concurrency group with `cancel-in-progress: false`.

No AWS secrets are needed: workflows assume the `github-actions-deploy` IAM role via GitHub OIDC
(defined in [qsweber/infrastructure](https://github.com/qsweber/infrastructure)). The `dev` and
`prod` GitHub environments are used for the deploy job. `GH_PACKAGES_TOKEN` is still needed to
install `@qsweber/auth-kit` from GitHub Packages.

## Learn More

To learn more about Next.js, check out the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

To learn React, check out the [React documentation](https://reactjs.org/).
