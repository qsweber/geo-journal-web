import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // tests/ holds the Playwright smoke tests, which run with `npm run test:smoke`.
    include: ["{app,lib}/**/*.test.{ts,tsx}"],
  },
});
