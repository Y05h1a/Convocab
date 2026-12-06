import { test, expect } from "@playwright/test";
import { exportBank } from "../../src/lib/domain";

test("guest export imports persist and repeated files skip duplicates", async ({
  page,
}) => {
  const word = {
    text: "茶",
    pinyin: "chá",
    meaning: "tea",
    context: "茶\n第二行\\n",
    registers: ["neutral"] as "neutral"[],
    domains: ["everyday", "travel"] as ("everyday" | "travel")[],
  };
  await page.goto("/learn");
  if (await page.getByRole("dialog").count())
    await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: /Word banks/ })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Import", exact: true }),
  ).toHaveClass(/button-ghost/);
  const file = {
    name: "vocabulary.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(exportBank([word, word])),
  };
  const open = async () => {
    await page.getByRole("button", { name: "Import", exact: true }).click();
    await page.getByLabel("Vocabulary file").setInputFiles(file);
    await page
      .getByRole("button", { name: "Import words", exact: true })
      .click();
  };
  await open();
  await expect(page.getByRole("dialog")).toContainText(
    "1 imported · 1 already in this bank",
  );
  await page.keyboard.press("Escape");
  await page.reload();
  if (await page.getByRole("dialog").count())
    await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: /Word banks/ })
    .first()
    .click();
  await open();
  await expect(page.getByRole("dialog")).toContainText(
    "0 imported · 2 already in this bank",
  );
  const saved = await page.evaluate(
    () => JSON.parse(localStorage.getItem("convocab-demo-v2")!).words,
  );
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject(word);
  await page
    .getByLabel("Vocabulary file")
    .setInputFiles({ ...file, buffer: Buffer.from("invalid") });
  await expect(page.getByRole("alert")).toContainText("Choose a Convocab");
  await expect(
    page.getByRole("button", { name: "Import words", exact: true }),
  ).toBeDisabled();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

