import { test, expect } from "@playwright/test";
import { openFixture } from "./fixtures";
import { sample } from "../../src/lib/sample";

test("desktop YouTube studio retains its layout and full lookup controls", async ({
  page,
}) => {
  await page.goto("/learn");
  await openFixture(page, {
    ...sample,
    source: "youtube",
    youtubeId: "abcdefghijk",
  });
  for (const width of [1440, 1280]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect(
      page.getByRole("button", { name: "Enter mobile view" }),
    ).toBeHidden();
    await expect(page.locator(".studio-mobile-view")).toHaveCount(0);
    const player = (await page.locator(".player-panel").boundingBox())!;
    const transcript = (await page.locator(".transcript-panel").boundingBox())!;
    expect(transcript.x).toBeGreaterThanOrEqual(player.x + player.width);
    expect(Math.abs(transcript.y - player.y)).toBeLessThan(2);
    await expect(page.locator(".player-controls")).toBeVisible();
    await expect(page.locator(".transcript-header")).toBeVisible();
    await expect(page.locator(".transcript-footer")).toBeVisible();
  }
  await page
    .getByRole("button", { name: "Look up line 1", exact: true })
    .click();
  const panel = page.getByRole("dialog", { name: "Save phrase" });
  await expect(panel).toBeVisible();
  expect((await panel.boundingBox())!.width).toBe(560);
  await expect(panel.locator(".selected-phrase")).toBeVisible();
  await expect(panel.getByText("Edit pinyin", { exact: true })).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "Move lookup panel" }),
  ).toBeVisible();
  await page.screenshot({
    path: "tmp/desktop-studio-verified.png",
    fullPage: true,
  });
});
