import type { Page } from "@playwright/test";
import { sample } from "../../src/lib/sample";

// Fixture setup for transcript UI tests, not an assertion that offline imports
// are enabled. The real disabled upload/import controls have separate tests.
export async function openFixture(page: Page, lesson = sample) {
  if (await page.getByRole("dialog").count())
    await page.keyboard.press("Escape");
  await page.route("**/api/guest/session", (route) =>
    route.fulfill({
      json: { expiresAt: new Date(Date.now() + 86400000).toISOString() },
    }),
  );
  await page.route("**/api/youtube", (route) =>
    route.fulfill({ json: lesson }),
  );
  await page
    .getByRole("button", { name: "Import YouTube video", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "YouTube video URL" })
    .fill("https://www.youtube.com/watch?v=abcdefghijk");
  await page
    .getByRole("dialog")
    .locator("form")
    .evaluate((form) => (form as HTMLFormElement).requestSubmit());
  await page.locator(".transcript-lines").waitFor();
}
