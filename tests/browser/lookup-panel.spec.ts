import { test, expect } from "@playwright/test";

test("lookup remembers manual placement across selections and refreshes until reset", async ({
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
  const lines = page.locator(".transcript-lines .segment-text");
  await lines.nth(4).evaluate((element) => {
    const range = document.createRange();
    range.setStart(element.firstChild!, 0);
    range.setEnd(element.firstChild!, 4);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
  });
  const anchor = await page.evaluate(() => {
    const rect = window.getSelection()!.getRangeAt(0).getBoundingClientRect();
    return { left: rect.left, top: rect.top, width: rect.width };
  });
  await lines.nth(4).dispatchEvent("mouseup");
  const panel = page.getByRole("dialog", { name: "Save phrase" });
  await expect(panel).toBeVisible();
  const initial = (await panel.boundingBox())!;
  expect(initial.width).toBe(560);
  expect(initial.height).toBeLessThan(440);
  expect(initial.y + initial.height).toBeLessThanOrEqual(anchor.top - 10);
  expect(
    Math.abs(initial.x + initial.width / 2 - anchor.left - anchor.width / 2),
  ).toBeLessThan(2);
  const handle = page.getByRole("button", { name: "Move lookup panel" });
  const grip = (await handle.boundingBox())!;
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    grip.x + grip.width / 2 - 140,
    grip.y + grip.height / 2 + 60,
    { steps: 6 },
  );
  await page.mouse.up();
  let moved = (await panel.boundingBox())!;
  expect(moved.x).toBeCloseTo(initial.x - 140, 0);
  expect(moved.y).toBeCloseTo(initial.y + 60, 0);
  await handle.focus();
  await page.keyboard.press("ArrowRight");
  expect((await panel.boundingBox())!.x).toBeCloseTo(moved.x + 10, 0);
  // Editing or expanding content must not snap a manually positioned panel back.
  moved = (await panel.boundingBox())!;
  await panel.getByText("Edit pinyin", { exact: true }).click();
  await panel
    .getByRole("textbox", { name: "Pinyin", exact: true })
    .fill("hē chá");
  expect((await panel.boundingBox())!.x).toBeCloseTo(moved.x, 0);
  expect((await panel.boundingBox())!.y).toBeCloseTo(moved.y, 0);
  await page.screenshot({ path: "tmp/lookup-draggable-desktop.png" });
  await page.setViewportSize({ width: 390, height: 600 });
  await expect
    .poll(async () => {
      const box = (await panel.boundingBox())!;
      return (
        box.x >= 11 &&
        box.y >= 11 &&
        box.x + box.width <= 379 &&
        box.y + box.height <= 589
      );
    })
    .toBe(true);
  await page.screenshot({ path: "tmp/lookup-draggable-mobile.png" });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page
    .getByRole("button", { name: "Look up line 6", exact: true })
    .dispatchEvent("click");
  await expect
    .poll(async () => (await panel.boundingBox())!.x)
    .toBeCloseTo(moved.x, 0);
  await expect
    .poll(async () => (await panel.boundingBox())!.y)
    .toBeCloseTo(moved.y, 0);
  await page.getByRole("button", { name: "Close lookup" }).click();
  await expect(panel).toHaveCount(0);
  await page
    .getByRole("button", { name: "Look up line 6", exact: true })
    .dispatchEvent("click");
  await expect(panel).toBeVisible();
  expect((await panel.boundingBox())!.x).toBeCloseTo(moved.x, 0);
  expect((await panel.boundingBox())!.y).toBeCloseTo(moved.y, 0);
  await page.reload();
  await page
    .locator(".page-footer")
    .getByRole("button", { name: "Help", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Explore sample", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Look up line 6", exact: true })
    .dispatchEvent("click");
  await expect(panel).toBeVisible();
  expect((await panel.boundingBox())!.x).toBeCloseTo(moved.x, 0);
  expect((await panel.boundingBox())!.y).toBeCloseTo(moved.y, 0);
  const newAnchor = (await lines.nth(5).boundingBox())!;
  await panel
    .getByRole("button", { name: "Near selection", exact: true })
    .click();
  await expect(
    panel.getByRole("button", { name: "Near selection", exact: true }),
  ).toBeDisabled();
  await expect
    .poll(async () => {
      const box = (await panel.boundingBox())!;
      return box.y + box.height;
    })
    .toBeLessThanOrEqual(newAnchor.y - 10);
  await page
    .getByRole("button", { name: "Look up line 5", exact: true })
    .dispatchEvent("click");
  const followingAnchor = (await lines.nth(4).boundingBox())!;
  await expect
    .poll(async () => {
      const box = (await panel.boundingBox())!;
      return box.y + box.height;
    })
    .toBeLessThanOrEqual(followingAnchor.y - 10);
  await page.getByRole("button", { name: "Close lookup" }).click();
  await expect(panel).toHaveCount(0);
  await page.reload();
  await page
    .locator(".page-footer")
    .getByRole("button", { name: "Help", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Explore sample", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Look up line 6", exact: true })
    .dispatchEvent("click");
  await expect(
    panel.getByRole("button", { name: "Near selection", exact: true }),
  ).toBeDisabled();
  const resetAnchor = (await lines.nth(5).boundingBox())!;
  await expect
    .poll(async () => {
      const box = (await panel.boundingBox())!;
      return box.y + box.height;
    })
    .toBeLessThanOrEqual(resetAnchor.y - 10);
});
