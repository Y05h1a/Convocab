import { openFixture } from "./fixtures";
import { test, expect } from "@playwright/test";

test("stalled analytics does not block sample translation or saving", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("convocab-analytics-choice", "allow"),
  );
  await page.route("**/api/analytics", () => {
    /* Deliberately never respond. */
  });
  await page.goto("/learn");
  await openFixture(page);
  await page
    .getByRole("button", { name: "Look up line 1", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "English meaning", exact: true }),
  ).toHaveValue("Hello, I would like to order a cup of tea.");
  await page.getByRole("button", { name: "Save phrase", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

for (const width of [1440, 390])
  test(`help walkthrough and analytics controls remain accessible at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const events: Record<string, unknown>[] = [];
    await page.route("**/api/analytics", async (route) => {
      if (route.request().method() === "POST") {
        events.push(...route.request().postDataJSON().events);
        await route.fulfill({ status: 202, json: { ok: true } });
      } else await route.continue();
    });
    await page.goto("/learn");
    const support = page.locator(".workspace-support");
    const analytics = support.getByRole("button", { name: /Usage analytics/ });
    await expect(
      page.getByRole("button", { name: "Help", exact: true }),
    ).toHaveCount(1);
    await expect(
      page.getByRole("button", { name: /Usage analytics/ }),
    ).toHaveCount(1);
    await expect(page.locator(".page-footer button")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /Explore sample|Try the sample/ }),
    ).toHaveCount(0);
    await expect(analytics).toBeVisible();
    await expect(page.locator(".analytics-choice")).toHaveCount(0);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await analytics.scrollIntoViewIfNeeded();
    const helpBox = await support
      .getByRole("button", { name: "Help", exact: true })
      .boundingBox();
    const analyticsBox = await analytics.boundingBox();
    expect(analyticsBox!.y).toBeGreaterThanOrEqual(
      helpBox!.y + helpBox!.height,
    );
    await page.screenshot({
      path: `docs/images/learn-support-${width}.png`,
      fullPage: true,
    });
    await analytics.click();
    await expect(
      page.getByRole("dialog", { name: "Usage analytics", exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: `docs/images/analytics-settings-${width}.png`,
    });
    await page.getByRole("button", { name: "No thanks", exact: true }).click();
    await expect(analytics).toHaveAccessibleName("Usage analytics: Declined");
    expect(
      events.every((event) => event.name === "page_view" && !event.visitorId),
    ).toBe(true);
    await support.getByRole("button", { name: "Help", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Choose & listen", exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: `docs/images/help-walkthrough-${width}.png`,
    });
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Select & translate", exact: true }),
    ).toBeVisible();
    await page.screenshot({ path: `docs/images/help-selection-${width}.png` });
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Save your phrase", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Remember & reuse", exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await analytics.click();
    await page
      .getByRole("button", { name: "Allow usage analytics", exact: true })
      .click();
    await expect(analytics).toHaveAccessibleName("Usage analytics: Allowed");
    await openFixture(page);
    await page
      .getByRole("button", { name: "Look up line 1", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Save phrase", exact: true })
      .click();
    await expect
      .poll(() => events.find((event) => event.name === "phrase_saved"))
      .toMatchObject({
        source: "sample",
        selectionLength: "5–15",
        funnelStep: 4,
      });
    expect(events.some((event) => "text" in event || "lessonId" in event)).toBe(
      false,
    );
    await page.getByRole("link", { name: "Give feedback" }).click();
    await expect
      .poll(() => events.some((event) => event.name === "feedback_clicked"))
      .toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
