import { test, expect } from "@playwright/test";
test("local demo captures a phrase, persists it, and records a flashcard answer", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Real conversations. Words that stay." }),
  ).toBeVisible();
  await page.screenshot({ path: "tmp/home-desktop.png", fullPage: true });
  await page
    .getByRole("button", { name: "Explore sample", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Look up line 1", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "English meaning", exact: true }),
  ).toHaveValue("Hello, I would like to order a cup of tea.");
  await page.getByRole("button", { name: "Save phrase", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Word bank", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "你好，我想點一杯茶。", exact: true }),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: /Word banks/ })
    .click();
  await expect(
    page.getByRole("heading", { name: "你好，我想點一杯茶。", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "New bank", exact: true }).click();
  await page.getByLabel("Word bank name").fill("Tea shop");
  await page
    .getByRole("button", { name: "Create word bank", exact: true })
    .click();
  await expect(page.getByLabel("Filter by word bank")).toContainText(
    "Tea shop",
  );
  await page
    .getByRole("button", { name: "Practice flashcards", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Start practice", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Remembered", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Reveal translation", exact: true })
    .click();
  await page.getByRole("button", { name: "Remembered", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "A little more familiar." }),
  ).toBeVisible();
  await expect(
    page.getByText("1 review answers recorded", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Back to word banks", exact: true })
    .click();
  await page.getByLabel("Filter by word bank").selectOption("all");
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  expect((await downloadEvent).suggestedFilename()).toBe(
    "convocab-word-bank.txt",
  );
  await page
    .getByRole("button", { name: "Delete 你好，我想點一杯茶。", exact: true })
    .click();
  await page.getByRole("button", { name: "Keep it", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "你好，我想點一杯茶。", exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
test("mobile layout and keyboard lookup remain usable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Explore sample", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: "tmp/home-mobile.png", fullPage: true });
  await page
    .getByRole("button", { name: "Explore sample", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Look up line 2", exact: true })
    .focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Look up line 2", exact: true }),
  ).toBeFocused();
  await page.screenshot({ path: "tmp/listen-mobile.png", fullPage: true });
});
test("unconfigured cloud endpoints fail closed", async ({ request }) => {
  const response = await request.get("/api/library");
  expect(response.status()).toBe(503);
  const upload = await request.post("/api/lessons", {
    data: { name: "example.mp3", size: 10, duration: 5, consent: true },
  });
  expect(upload.status()).toBe(503);
});
