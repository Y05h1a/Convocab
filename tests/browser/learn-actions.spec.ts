import { test, expect } from "@playwright/test";

test("primary imports stay above the fold on desktop and mobile with the new default theme", async ({
  page,
}) => {
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [1100, 700],
    [390, 667],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/learn");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "studio");
    for (const name of ["Import YouTube video", "Import audio recording"]) {
      const button = page.getByRole("button", { name, exact: true });
      await expect(button).toBeVisible();
      const box = (await button.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(width <= 760 ? 76 : 88);
      expect(box.y + box.height).toBeLessThan(height);
      expect(
        await button.evaluate((element) =>
          parseFloat(getComputedStyle(element).fontSize),
        ),
      ).toBeGreaterThanOrEqual(18);
    }
    expect(await page.evaluate(() => scrollY)).toBe(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `tmp/studio-red-${width}-${height}.png`,
      fullPage: true,
    });
  }
});

test("signed-out visits start in Studio Red despite an old demo theme and allow previews", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "convocab-preferences:demo",
      JSON.stringify({ theme: "jade" }),
    ),
  );
  await page.goto("/learn");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "studio");
  await page.getByRole("button", { name: "Choose appearance theme" }).click();
  await page.getByRole("button", { name: /Jade/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "jade");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "studio");
});
