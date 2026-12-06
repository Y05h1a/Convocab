import { test, expect } from "@playwright/test";
test("flashcard defaults, presets, bank changes, and empty banks", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "convocab-demo-v2",
      JSON.stringify({
        banks: [
          { id: "a", name: "Bank A" },
          { id: "b", name: "Bank B" },
          { id: "empty", name: "Empty bank" },
        ],
        reviews: [],
        lessons: [],
        words: Array.from({ length: 125 }, (_, i) => ({
          id: String(i),
          bankId: i < 30 ? "a" : "b",
          text: "你好",
          pinyin: "nǐ hǎo",
          meaning: "Hello",
          context: "你好",
          lessonId: "sample",
          start: 0,
          createdAt: new Date().toISOString(),
        })),
      }),
    ),
  );
  await page.goto("/learn");
  if (await page.getByRole("dialog").count())
    await page.keyboard.press("Escape");
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: "Flashcards" })
    .click();
  const dialog = page.getByRole("dialog");
  const count = dialog.getByRole("spinbutton", { name: "Number of cards" });
  const bank = dialog.getByRole("combobox", { name: "Word bank" });
  await expect(count).toHaveValue("125");
  await dialog.getByRole("button", { name: "100", exact: true }).click();
  await expect(count).toHaveValue("100");
  await dialog.getByRole("button", { name: "All", exact: true }).click();
  await expect(count).toHaveValue("125");
  await bank.selectOption("a");
  await expect(count).toHaveValue("30");
  await dialog.getByRole("button", { name: "50", exact: true }).click();
  await expect(count).toHaveValue("30");
  await dialog.getByRole("button", { name: "5", exact: true }).click();
  await expect(count).toHaveValue("5");
  await dialog.getByRole("button", { name: "10", exact: true }).click();
  await expect(count).toHaveValue("10");
  await bank.selectOption("all");
  await expect(count).toHaveValue("125");
  await bank.selectOption("empty");
  await expect(count).toHaveValue("0");
  await expect(count).toBeDisabled();
});

