import { test, expect, type Page } from "@playwright/test";

/**
 * Loads every route of the static export, signed out, and asserts it renders with zero console
 * errors. Signed out, the app makes no API calls, so the tests don't depend on the backend.
 */

const routes = [
  "/",
  "/login/",
  "/signup/",
  "/confirm/",
  "/forgot-password/",
  "/reset-password/",
  "/profile/",
  "/photos/",
  "/protected/",
];

function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = [];

  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });

  page.on("pageerror", (error) => {
    errors.push(error.message);
  });

  return errors;
}

for (const route of routes) {
  test(`${route} has no console errors`, async ({ page }) => {
    const errors = collectConsoleErrors(page);

    await page.goto(route);
    await page.waitForLoadState("networkidle");

    await expect(page).toHaveTitle("Geo Journal");
    expect(errors).toEqual([]);
  });
}

for (const route of ["/protected/", "/photos/"]) {
  test(`signed-out visitors to ${route} are sent to the login page`, async ({
    page,
  }) => {
    await page.goto(route);
    await expect(page).toHaveURL(/\/login\/?/);
  });
}
