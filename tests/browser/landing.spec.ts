import { test, expect } from "@playwright/test";

test("home introduces the app and offers a guest path into Learn", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "The words you hear.",
    );
    await expect(page.locator("html")).toHaveAttribute("data-theme", "studio");
    await expect(
      page
        .locator(".landing-nav")
        .getByRole("button", { name: "Log in", exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "How it works" })).toHaveCount(
      0,
    );
    await expect(
      page.getByRole("button", { name: "Get started", exact: true }),
    ).toHaveCount(0);
    await expect(page.locator(".landing-footer")).not.toContainText(
      "Mandarin learning, made personal",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const hero = await page.locator(".landing-hero").boundingBox();
    const nav = await page.locator(".landing-nav").boundingBox();
    expect(hero!.x).toBe(nav!.x);
    await page.screenshot({ path: `tmp/landing-${width}.png`, fullPage: true });
  }
  await page
    .getByRole("button", { name: "Start learning", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByText(/Convocab does not store your passwords/),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Continue without an account" })
    .click();
  await expect(page).toHaveURL(/\/learn$/);
  await expect(
    page.getByRole("heading", { name: "Learn", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Import YouTube video", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "YouTube video URL" }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText(
    "Transcripts expire with your 24-hour demo session",
  );
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page
    .getByRole("button", { name: "Import audio recording", exact: true })
    .click();
  await expect(page.getByLabel("Recording", { exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText("5 minutes and 10 MB");
  expect(errors).toEqual([]);
});
