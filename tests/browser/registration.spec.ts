import { test, expect } from "@playwright/test";
test("registration fails closed without connected auth and offers a guest path", async ({
  page,
}) => {
  await page.goto("/sign-up");
  await expect(page.getByRole("status")).toContainText(
    "couldn't check account availability",
  );
  await expect(
    page.getByRole("link", { name: "Sign in to an existing account" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Continue as a guest" }),
  ).toBeVisible();
  await expect(page.locator(".account-form")).toBeEmpty();
  await page.getByRole("link", { name: "Continue as a guest" }).click();
  await expect(page).toHaveURL(/\/learn$/);
});
