import { test, expect } from "@playwright/test";
import { sample } from "../../src/lib/sample";
import { openFixture } from "./fixtures";

test("legacy transcript and selected pinyin agree for traditional train vocabulary", async ({
  page,
}) => {
  await page.goto("/learn");
  await openFixture(page, {
    ...sample,
    segments: [
      {
        id: "train",
        start: 0,
        end: 5,
        text: "我要買火車票。",
        pinyin: "wǒ yào mǎi huǒ jū piào 。",
      },
    ],
  });
  await expect(page.locator(".transcript-lines .segment-pinyin")).toHaveText(
    "wǒ yào mǎi huǒ chē piào 。",
  );
  const line = page.locator(".transcript-lines .segment-text");
  await line.evaluate((el) => {
    const range = document.createRange();
    range.setStart(el.firstChild!, 3);
    range.setEnd(el.firstChild!, 5);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
  });
  await line.dispatchEvent("mouseup");
  await expect(page.locator(".selected-phrase .segment-pinyin")).toHaveText(
    "huǒ chē",
  );
  await page.getByText("Edit pinyin", { exact: true }).click();
  await page
    .getByRole("textbox", { name: "Pinyin", exact: true })
    .fill("custom pronunciation");
  await page
    .getByRole("textbox", { name: "English meaning", exact: true })
    .fill("train");
  await page.getByRole("button", { name: "Save phrase", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("convocab-demo-v2")!).words[0].pinyin,
      ),
    )
    .toBe("custom pronunciation");
});
