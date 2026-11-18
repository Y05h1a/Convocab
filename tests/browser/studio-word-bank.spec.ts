import { test, expect } from "@playwright/test";
import { openFixture } from "./fixtures";
import { demoLibrary } from "../../src/lib/sample";

test("studio dropdown stays in place and shows only the current lesson's newest words", async ({
  page,
}) => {
  await page.addInitScript(
    (library) =>
      localStorage.setItem("convocab-demo-v2", JSON.stringify(library)),
    {
      ...demoLibrary,
      words: [
        {
          id: "old",
          bankId: "b1",
          text: "茶",
          pinyin: "chá",
          meaning: "Older tea",
          context: "",
          lessonId: "sample",
          start: 0,
          createdAt: "2026-11-01T00:00:00Z",
        },
        {
          id: "other",
          bankId: "b1",
          text: "水",
          pinyin: "shuǐ",
          meaning: "Other video water",
          context: "",
          lessonId: "other-video",
          start: 0,
          createdAt: "2026-11-03T00:00:00Z",
        },
        {
          id: "new",
          bankId: "b1",
          text: "你好",
          pinyin: "nǐ hǎo",
          meaning: "Newest greeting",
          context: "",
          lessonId: "sample",
          start: 0,
          createdAt: "2026-11-02T00:00:00Z",
        },
      ],
    },
  );
  await page.goto("/learn");
  await openFixture(page);
  const button = page.getByRole("button", { name: "Word bank", exact: true });
  await button.click();
  const dropdown = page.getByRole("region", {
    name: "Recent words from this lesson",
  });
  await expect(dropdown).toBeVisible();
  await expect(page.locator(".studio-grid")).toBeVisible();
  await expect(dropdown.locator("li").first()).toContainText("Newest greeting");
  await expect(dropdown.locator("li")).toHaveCount(2);
  await expect(dropdown).not.toContainText("Other video water");
  await page.keyboard.press("Escape");
  await expect(dropdown).toHaveCount(0);
  await expect(button).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  await button.click();
  const box = (await dropdown.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await page.locator(".transcript-header").click();
  await expect(dropdown).toHaveCount(0);
});
