import { test, expect } from "@playwright/test";

test("Learn panels align and fill the available desktop height", async ({
  page,
}) => {
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/learn");
    await expect(
      page.getByText("Practice your saved vocabulary", { exact: true }),
    ).toHaveCount(0);
    await expect(
      page.locator(
        ".learn-sources .source-card, .workspace-library .library-rail",
      ),
    ).toHaveCount(3);
    const panels = await page
      .locator(".learn-sources .source-card, .workspace-library .library-rail")
      .all();
    expect(panels).toHaveLength(3);
    const boxes = await Promise.all(panels.map((panel) => panel.boundingBox()));
    for (const box of boxes) {
      expect(box!.height).toBeCloseTo(boxes[0]!.height, 0);
      expect(box!.y).toBeCloseTo(boxes[0]!.y, 0);
      expect(box!.y + box!.height).toBeCloseTo(height - 20, 0);
    }
    await page.screenshot({
      path: `tmp/learn-panels-${width}.png`,
      fullPage: true,
    });
  }
});

test("allowance table shows the new quotas without translation checks", async ({
  page,
}) => {
  await page.goto("/learn");
  await page.locator(".demo-allowance summary").click();
  const table = page.getByRole("table");
  await expect(table).not.toContainText("Translation checks");
  for (const [label, guest, account] of [
    ["Translations", "30", "100"],
    ["Audio uploads", "1", "3"],
    ["Video imports", "3", "5"],
    ["New lessons", "1", "3"],
  ]) {
    const row = table.getByRole("row").filter({ hasText: label });
    await expect(row.getByRole("cell").nth(0)).toHaveText(`${guest} / day`);
    await expect(row.getByRole("cell").nth(1)).toHaveText(`${account} / day`);
  }
});

test("lesson reader omits descriptions and shows a compact check count", async ({
  page,
}) => {
  await page.goto("/lesson-preview");
  const reader = page.locator(".custom-reader");
  await expect(
    reader.getByText("Lesson settings", { exact: true }),
  ).toBeVisible();
  await expect(reader).not.toContainText(
    "Travel to a café and order drinks with a friend.",
  );
  await expect(reader).not.toContainText("saved snapshot");
  await reader.getByRole("button", { name: /Translate into Mandarin/ }).click();
  await expect(reader).toContainText("Checks left: —");
});

