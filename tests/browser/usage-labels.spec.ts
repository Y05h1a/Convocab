import { test, expect } from "@playwright/test";

test("saves multiple usage labels, persists edits, filters them, and clears to unknown", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/learn");
  await page
    .locator(".page-footer")
    .getByRole("button", { name: "Help", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Explore sample", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Look up line 1", exact: true })
    .click();
  const lookup = page.getByRole("dialog", { name: "Save phrase", exact: true });
  await lookup.getByText("Usage labels", { exact: false }).click();
  await lookup.getByLabel("Casual", { exact: true }).check();
  await lookup.getByLabel("Neutral", { exact: true }).check();
  await lookup.getByLabel("Everyday conversation", { exact: true }).check();
  await lookup.getByLabel("Travel", { exact: true }).check();
  await lookup
    .getByLabel("English meaning")
    .fill("Hello, I would like a cup of tea.");
  await lookup
    .getByRole("button", { name: "Save phrase", exact: true })
    .click();
  await expect(lookup).toHaveCount(0);
  await page.reload();
  await page
    .locator(".mobile-nav")
    .getByRole("button", { name: /Word banks/ })
    .click();
  await expect(page.locator(".word-row .usage-tags")).toContainText("Casual");
  await page
    .getByRole("combobox", { name: "Register", exact: true })
    .selectOption("formal");
  await expect(page.locator(".word-row")).toHaveCount(0);
  await page
    .getByRole("combobox", { name: "Register", exact: true })
    .selectOption("casual");
  await page
    .getByRole("combobox", { name: "Domain", exact: true })
    .selectOption("travel");
  await expect(page.locator(".word-row")).toHaveCount(1);
  await page.getByRole("button", { name: /^Edit / }).click();
  const edit = page.getByRole("dialog", { name: "Edit saved phrase" });
  await edit.getByText("Usage labels", { exact: false }).click();
  await expect(edit.getByLabel("Neutral", { exact: true })).toBeChecked();
  await edit.getByLabel("Casual", { exact: true }).uncheck();
  await edit.getByLabel("Neutral", { exact: true }).uncheck();
  await edit.getByLabel("Travel", { exact: true }).uncheck();
  await edit.getByLabel("Everyday conversation", { exact: true }).uncheck();
  await page.screenshot({
    path: "tmp/usage-labels-mobile.png",
    fullPage: true,
  });
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator(".word-row")).toHaveCount(0);
  await page
    .getByRole("combobox", { name: "Register", exact: true })
    .selectOption("unknown");
  await page
    .getByRole("combobox", { name: "Domain", exact: true })
    .selectOption("unknown");
  await expect(page.locator(".word-row")).toHaveCount(1);
  await page.reload();
  await page
    .locator(".mobile-nav")
    .getByRole("button", { name: /Word banks/ })
    .click();
  await expect(page.locator(".word-row .usage-tags")).toHaveCount(0);
  const word = await page.evaluate(
    () => JSON.parse(localStorage.getItem("convocab-demo-v2")!).words[0],
  );
  expect(word.registers).toEqual([]);
  expect(word.domains).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
