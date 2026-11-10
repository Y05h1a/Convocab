import { test, expect } from "@playwright/test";
test.use({ userAgent: "Convocab local analytics QA" });
test("consent-first tracking counts page-only guests, retains IDs and shows a private-content-free dashboard", async ({
  page,
  request,
}) => {
  const report = async () => (await request.get("/api/analytics")).json();
  const baseline = await report();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Allow usage analytics" }),
  ).toBeVisible();
  await expect
    .poll(async () => (await report()).unlinkedViews)
    .toBe(baseline.unlinkedViews + 1);
  expect((await report()).uniqueVisitors).toBe(baseline.uniqueVisitors);
  expect(
    await page.evaluate(() =>
      localStorage.getItem("convocab-analytics-visitor"),
    ),
  ).toBeNull();
  await page.getByRole("button", { name: "Allow usage analytics" }).click();
  await expect
    .poll(async () => (await report()).uniqueVisitors)
    .toBe(baseline.uniqueVisitors + 1);
  expect((await report()).viewOnlyVisitors).toBe(baseline.viewOnlyVisitors + 1);
  expect((await report()).pageViews).toBe(baseline.pageViews + 1);
  const identity = await page.evaluate(() =>
    localStorage.getItem("convocab-analytics-visitor"),
  );
  await page.reload();
  await expect
    .poll(async () => (await report()).pageViews)
    .toBe(baseline.pageViews + 2);
  expect((await report()).uniqueVisitors).toBe(baseline.uniqueVisitors + 1);
  await page.goto("/learn");
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: /Word banks/ })
    .click();
  await expect
    .poll(
      async () =>
        (await report()).events.find(
          (e: { name: string }) => e.name === "workspace_view: bank",
        )?.count ?? 0,
    )
    .toBeGreaterThan(0);
  expect(
    await page.evaluate(() =>
      localStorage.getItem("convocab-analytics-visitor"),
    ),
  ).toBe(identity);
  await page
    .locator(".workspace-support")
    .getByRole("button", { name: /Usage analytics/ })
    .click();
  await page.getByRole("button", { name: "No thanks" }).click();
  expect(
    await page.evaluate(() =>
      localStorage.getItem("convocab-analytics-visitor"),
    ),
  ).toBeNull();
  // Separate browser profiles demonstrate unlinked and consented view-only visits.
  const other = await page
    .context()
    .browser()!
    .newContext({ userAgent: "Convocab local analytics QA" });
  const guest = await other.newPage();
  const unlinkedBefore = (await report()).unlinkedViews;
  await guest.goto("/");
  await expect
    .poll(async () => (await report()).unlinkedViews)
    .toBe(unlinkedBefore + 1);
  await other.close();
  const passive = await page
    .context()
    .browser()!
    .newContext({ userAgent: "Convocab local analytics QA" });
  const passivePage = await passive.newPage();
  await passivePage.goto("/");
  await passivePage
    .getByRole("button", { name: "Allow usage analytics" })
    .click();
  await expect
    .poll(async () => (await report()).uniqueVisitors)
    .toBe(baseline.uniqueVisitors + 2);
  await passive.close();
  await page.goto("/analytics");
  await expect(
    page.getByRole("heading", { name: "Visitor & engagement analytics" }),
  ).toBeVisible();
  await expect(
    page.getByText("Estimated total visitors", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Consented unique browsers", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("progressbar", {
      name: "Estimated reach toward 200 visitors",
    }),
  ).toBeVisible();
  await page.screenshot({
    path: "docs/images/analytics-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "docs/images/analytics-mobile.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
