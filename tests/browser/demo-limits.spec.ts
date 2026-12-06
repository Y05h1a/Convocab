import { test, expect } from "@playwright/test";

test("demo notices, allowances and feedback work on desktop and mobile", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(
      page.getByText(
        "Demo · Contextual translations and audio uploads have limited allowances.",
      ),
    ).toBeVisible();
    await page.screenshot({
      path: `tmp/demo-landing-${width}.png`,
      fullPage: true,
    });
    await expect(
      page.getByRole("link", { name: "About", exact: true }),
    ).toHaveCount(0);
    await expect(page.locator(".landing-demo-note")).toHaveCSS(
      "font-style",
      "italic",
    );
    await page.locator("#about").scrollIntoViewIfNeeded();
    await expect(
      page.getByRole("heading", { name: "A little about Convocab." }),
    ).toBeInViewport();
    await page.goto("/learn");
    await expect(page.locator(".demo-strip")).toContainText(
      "Translation & upload limits",
    );
    await page.locator(".demo-allowance summary").click();
    await expect(page.locator(".demo-allowance-panel")).toContainText(
      "no live translation or transcription requests",
    );
    await expect(
      page.getByRole("meter", { name: "Translations remaining" }),
    ).toBeVisible();
    const panel = page.locator(".demo-allowance-panel");
    await expect(panel).not.toContainText("Label batches");
    await expect(panel).not.toContainText("Attempts count");
    await expect(
      page.getByRole("meter", { name: "Translations remaining" }),
    ).toHaveAttribute("max", "30");
    await expect(
      page.getByRole("meter", { name: "New lessons remaining" }),
    ).toHaveAttribute("max", "1");
    await expect(panel.locator("em")).toContainText(
      "Account places are limited;",
    );
    if (width > 1000) {
      const bars = await page.getByRole("meter").all();
      const boxes = await Promise.all(bars.map((bar) => bar.boundingBox()));
      expect(new Set(boxes.map((box) => Math.round(box!.y))).size).toBe(1);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `tmp/demo-learn-${width}.png`,
      fullPage: true,
    });
    await page.locator(".demo-allowance summary").click();
    await page
      .getByRole("button", { name: "Import audio recording", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toContainText("5 minutes");
    const title = page.getByRole("textbox", {
      name: "Recording title (optional)",
    });
    await expect(title).toHaveValue("");
    await title.fill("Morning conversation");
    await expect(title).toHaveValue("Morning conversation");
    await expect(
      page.getByRole("button", { name: "Upload and transcribe", exact: true }),
    ).toBeDisabled();
    await page.screenshot({
      path: `tmp/demo-upload-${width}.png`,
      fullPage: true,
    });
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("link", { name: "Give feedback" }).click();
    await expect(page).toHaveURL(/\/feedback$/);
    await expect(
      page.getByRole("heading", { name: "Help shape Convocab" }),
    ).toBeVisible();
  }
  expect(errors).toEqual([]);
});

