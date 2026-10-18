import { test, expect } from "@playwright/test";

test("Simplified selections preserve the source and the display choice survives refresh", async ({
  page,
}) => {
  await page.goto("/learn");
  const script = page.getByRole("combobox", { name: "Chinese script" });
  await expect(script).toBeEnabled();
  await script.selectOption("simplified");
  await page
    .locator(".sidebar-bottom")
    .getByRole("button", { name: "Help", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Explore sample", exact: true })
    .click();
  const transcript = page.locator(".segment-text");
  await expect(transcript.first()).toHaveText("你好，我想点一杯茶。");
  await transcript.first().evaluate(() => {
    const lines = document.querySelectorAll(".segment-text");
    window
      .getSelection()!
      .setBaseAndExtent(lines[0].firstChild!, 3, lines[2].firstChild!, 5);
  });
  await transcript.nth(2).dispatchEvent("mouseup");
  await expect(page.locator(".selected-phrase .segment-text")).toHaveText(
    "我想点一杯茶。\n你喜欢喝热的还是冰的？\n冰的，谢谢",
  );
  await page
    .getByRole("textbox", { name: "English meaning", exact: true })
    .fill("A tea shop conversation.");
  await page.getByRole("button", { name: "Save phrase", exact: true }).click();
  const saved = await page.evaluate(
    () => JSON.parse(localStorage.getItem("convocab-demo-v2")!).words[0],
  );
  expect(saved.text).toBe("我想點一杯茶。\n你喜歡喝熱的還是冰的？\n冰的，謝謝");
  await page.reload();
  await expect(script).toHaveValue("simplified");
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: /Word banks/ })
    .click();
  await expect(page.locator(".word-main h3")).toContainText(
    "你喜欢喝热的还是冰的？",
  );
  await script.selectOption("traditional");
  await expect(page.locator(".word-main h3")).toContainText(
    "你喜歡喝熱的還是冰的？",
  );
});

test("script switch fits on mobile and demo status lives below Help", async ({
  page,
}) => {
  await page.goto("/learn");
  await expect(page.locator(".topbar")).not.toContainText("Local demo");
  const help = await page.locator(".sidebar-bottom .help-button").boundingBox();
  const status = await page.locator(".sidebar-mode").boundingBox();
  expect(status!.y).toBeGreaterThan(help!.y + help!.height);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("combobox", { name: "Chinese script" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(page.locator(".mobile-workspace-mode")).toHaveText("Local demo");
  await page.screenshot({ path: "tmp/script-mobile.png", fullPage: true });
});
