import { test, expect } from "@playwright/test";
import { openFixture } from "./fixtures";
import { sample } from "../../src/lib/sample";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
test("mobile studio fills viewport, selects by touch, saves, and exits", async ({
  page,
}) => {
  await page.goto("/learn");
  await openFixture(page, {
    ...sample,
    source: "youtube",
    youtubeId: "abcdefghijk",
  });
  await page.getByRole("button", { name: "Enter mobile view" }).click();
  const studio = page.locator(".studio-mobile-view");
  const box = (await studio.boundingBox())!;
  expect(box.y).toBe(0);
  expect(box.height).toBe(844);
  const player = (await studio.locator(".player-panel").boundingBox())!;
  expect(player.height).toBeCloseTo(844 / 3, 0);
  const token = studio.locator("[data-token]").first();
  await token.tap();
  await expect(token).toHaveClass("is-selected");
  const popup = page.getByRole("dialog", { name: "Save phrase" });
  await expect(popup).toBeVisible();
  await expect(
    popup.getByRole("button", { name: "Move lookup panel" }),
  ).toHaveCount(0);
  const panelBox = (await popup.boundingBox())!;
  expect(panelBox.width).toBeLessThanOrEqual(320);
  expect(panelBox.x).toBeGreaterThanOrEqual(12);
  expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(378);
  await popup
    .getByRole("textbox", { name: "English meaning" })
    .fill("Mobile translation");
  await popup.getByRole("button", { name: "Save phrase", exact: true }).click();
  await expect(popup).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(() =>
        JSON.parse(localStorage.getItem("convocab-demo-v2")!).words.some(
          (w: { meaning: string }) => w.meaning === "Mobile translation",
        ),
      ),
    )
    .toBe(true);
  // Pointer capture extends the highlight across words without native selection.
  const tokens = studio.locator("[data-token]");
  const start = (await tokens.nth(0).boundingBox())!;
  const end = (await tokens.nth(3).boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: start.x + 2, y: start.y + 5 }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x: end.x + 2, y: end.y + 5 }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect(studio.locator(".is-selected")).toHaveCount(4);
  await expect(popup).toBeVisible();
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("");
  await page.screenshot({ path: "tmp/mobile-studio.png" });
  await page.setViewportSize({ width: 844, height: 390 });
  expect((await studio.boundingBox())!.height).toBe(390);
  await studio.locator(".mobile-transcript").evaluate((el) => {
    el.scrollTop = 150;
  });
  await expect(popup).toHaveCount(0);
  await page.getByRole("button", { name: "Exit mobile view" }).click();
  await expect(studio).toHaveCount(0);
  await expect(popup).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Enter mobile view" }),
  ).toBeFocused();
  expect(await page.evaluate(() => document.body.style.overflow)).not.toBe(
    "hidden",
  );
});
