import { test, expect } from "@playwright/test";
for (const backwards of [false, true]) {
  test(`selects and saves text across transcript lines (${backwards ? "backward" : "forward"})`, async ({
    page,
  }) => {
    await page.goto("/learn");
    await page
      .locator(".page-footer")
      .getByRole("button", { name: "Help", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Explore sample", exact: true })
      .click();
    const lines = page.locator(".segment-text");
    const texts = await lines.allTextContents();
    const expected = [texts[0].slice(3), texts[1], texts[2].slice(0, 5)].join(
      "\n",
    );
    await lines.first().evaluate((_, reverse) => {
      const lines = document.querySelectorAll(".segment-text");
      const first = lines[0].firstChild!;
      const last = lines[2].firstChild!;
      const selection = window.getSelection()!;
      if (reverse) selection.setBaseAndExtent(last, 5, first, 3);
      else selection.setBaseAndExtent(first, 3, last, 5);
    }, backwards);
    await lines.nth(backwards ? 0 : 2).dispatchEvent("mouseup");
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(
      await page.locator(".selected-phrase .segment-text").textContent(),
    ).toBe(expected);
    await page
      .getByRole("textbox", { name: "English meaning", exact: true })
      .fill("A complete translation of the selected lines.");
    await page
      .getByRole("button", { name: "Save phrase", exact: true })
      .click();
    const saved = await page.evaluate(
      () => JSON.parse(localStorage.getItem("convocab-demo-v2")!).words[0],
    );
    expect(saved.text).toBe(expected);
    expect(saved.context).toBe(texts.slice(0, 3).join("\n"));
    expect(saved.start).toBe(0);
    await page.reload();
    await page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("button", { name: /Word banks/ })
      .click();
    await expect(
      page.getByRole("heading", {
        name: expected.replace(/\s+/g, " "),
        exact: true,
      }),
    ).toBeVisible();
  });
}
test("local demo captures a phrase, persists it, and records a flashcard answer", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/learn");
  await expect(
    page.getByRole("heading", { name: "Learn", exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: "tmp/home-desktop.png", fullPage: true });
  await page
    .locator(".page-footer")
    .getByRole("button", { name: "Help", exact: true })
    .click();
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
    page.getByRole("heading", { name: "Practice complete" }),
  ).toBeVisible();
  await expect(
    page.getByText("Self-assessment saved in this browser.", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("convocab-demo-v2")!).reviews,
    ),
  ).toEqual([expect.objectContaining({ correct: true })]);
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
  await page.goto("/learn");
  await expect(
    page.getByRole("button", { name: "Create a lesson", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: "tmp/home-mobile.png", fullPage: true });
  await page
    .locator(".page-footer")
    .getByRole("button", { name: "Help", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Explore sample", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Look up line 2", exact: true })
    .focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveAttribute("aria-modal", "false");
  await expect(page.locator(".dialog-overlay")).toHaveCount(0);
  const pronunciation = await page
    .getByRole("dialog")
    .locator(".segment-pinyin")
    .boundingBox();
  const characters = await page
    .locator(".selected-phrase .segment-text")
    .boundingBox();
  expect(pronunciation!.y).toBeLessThan(characters!.y);
  const transcriptStyles = await page
    .locator(".transcript-lines .segment-pinyin")
    .first()
    .evaluate((element) => {
      const style = getComputedStyle(element);
      return [
        style.fontSize,
        style.lineHeight,
        style.color,
        style.marginBottom,
      ];
    });
  expect(
    await page
      .locator(".selected-phrase .segment-pinyin")
      .evaluate((element) => {
        const style = getComputedStyle(element);
        return [
          style.fontSize,
          style.lineHeight,
          style.color,
          style.marginBottom,
        ];
      }),
  ).toEqual(transcriptStyles);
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
