import { test, expect } from "@playwright/test";

test("edits saved words, preserves source/history, handles cancel and duplicates, and persists on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    if (localStorage.getItem("convocab-demo-v2")) return;
    localStorage.setItem(
      "convocab-demo-v2",
      JSON.stringify({
        banks: [
          { id: "bank-a", name: "Everyday Mandarin" },
          { id: "bank-b", name: "Food and drinks" },
        ],
        lessons: [],
        words: [
          {
            id: "word-a",
            bankId: "bank-a",
            text: "茶",
            pinyin: "cha",
            meaning: "a drink",
            context: "我想喝茶。",
            lessonId: "deleted-lesson",
            start: 12,
            createdAt: "2026-10-01",
          },
          {
            id: "word-b",
            bankId: "bank-a",
            text: "咖啡",
            pinyin: "kā fēi",
            meaning: "coffee",
            context: "我想喝咖啡。",
            lessonId: "deleted-lesson",
            start: 20,
            createdAt: "2026-10-01",
          },
        ],
        reviews: [
          {
            id: "review-a",
            wordId: "word-a",
            correct: true,
            createdAt: "2026-10-01",
          },
        ],
      }),
    );
  });
  await page.goto("/learn");
  const bank = page
    .locator(".mobile-nav")
    .getByRole("button", { name: /Word banks/ });
  await bank.click();
  await page.getByRole("button", { name: "Edit 茶", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Edit saved phrase" });
  await expect(dialog.getByLabel("Chinese text")).toHaveValue("茶");
  await expect(dialog.getByLabel("Pinyin")).toHaveValue("cha");
  await expect(dialog.getByLabel("English meaning")).toHaveValue("a drink");
  await dialog.getByLabel("English meaning").fill("discard this");
  await dialog.getByLabel("Word bank", { exact: true }).selectOption("bank-b");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Edit 茶", exact: true }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Edit 茶", exact: true }).click();
  await expect(dialog.getByLabel("English meaning")).toHaveValue("a drink");
  await expect(dialog.getByLabel("Word bank", { exact: true })).toHaveValue(
    "bank-a",
  );
  await dialog.getByLabel("Chinese text").fill("喝茶");
  await dialog.getByLabel("Pinyin").fill("hē chá");
  await dialog.getByLabel("English meaning").fill("drink tea");
  await page.screenshot({ path: "tmp/edit-phrase-mobile.png", fullPage: true });
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "喝茶", exact: true }),
  ).toBeVisible();
  await page.reload();
  await bank.click();
  await page.getByRole("button", { name: "Edit 喝茶", exact: true }).click();
  await expect(dialog.getByLabel("Pinyin")).toHaveValue("hē chá");
  await expect(dialog.getByLabel("English meaning")).toHaveValue("drink tea");
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("convocab-demo-v2")!),
  );
  expect(saved.words[0]).toMatchObject({
    id: "word-a",
    bankId: "bank-a",
    context: "我想喝茶。",
    start: 12,
    lessonId: "deleted-lesson",
    createdAt: "2026-10-01",
    text: "喝茶",
  });
  expect(saved.reviews).toHaveLength(1);
  expect(saved.reviews[0].wordId).toBe("word-a");
  await dialog.getByLabel("Chinese text").fill("咖啡");
  await dialog.getByLabel("English meaning").fill("coffee");
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(dialog.getByRole("alert")).toContainText(
    "already has that text and translation",
  );
  await expect(dialog.getByLabel("Chinese text")).toHaveValue("咖啡");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "喝茶", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  // Move from a filtered bank, then verify both banks after a reload.
  await page.getByLabel("Filter by word bank").selectOption("bank-a");
  await page.getByRole("button", { name: "Edit 喝茶", exact: true }).click();
  await dialog.getByLabel("Word bank", { exact: true }).selectOption("bank-b");
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "喝茶", exact: true }),
  ).toHaveCount(0);
  await page.reload();
  await bank.click();
  await page.getByLabel("Filter by word bank").selectOption("bank-b");
  await expect(
    page.getByRole("heading", { name: "喝茶", exact: true }),
  ).toBeVisible();
  const moved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("convocab-demo-v2")!),
  );
  expect(moved.words).toHaveLength(2);
  expect(moved.words[0]).toEqual({ ...saved.words[0], bankId: "bank-b" });
  expect(moved.reviews).toEqual(saved.reviews);
  // Moving and editing to match a destination entry must keep both originals.
  await page.getByRole("button", { name: "Edit 喝茶", exact: true }).click();
  await dialog.getByLabel("Word bank", { exact: true }).selectOption("bank-a");
  await dialog.getByLabel("Chinese text").fill("咖啡");
  await dialog.getByLabel("English meaning").fill("coffee");
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(dialog.getByRole("alert")).toContainText(
    "already has that text and translation",
  );
  expect(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem("convocab-demo-v2")!),
    ),
  ).toEqual(moved);
});
