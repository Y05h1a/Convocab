import { test, expect } from "@playwright/test";

test("username suggestions support typing, keyboard selection, and friend requests", async ({
  page,
}) => {
  await page.goto("/preview/social");
  await page
    .getByRole("complementary", { name: "Friends" })
    .getByRole("button", { name: "Add friend" })
    .click();
  const input = page.getByRole("combobox", { name: "Username or email" });
  await input.fill("me");
  await expect(
    page.getByRole("option", { name: "Mei Chen @mei" }),
  ).toBeVisible();
  await input.press("ArrowDown");
  await input.press("Enter");
  await expect(input).toHaveValue("@mei");
  await expect(
    page.getByRole("listbox", { name: "Matching users" }),
  ).toHaveCount(0);
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Send request", exact: true }).click();
  await expect(page.locator(".social-contacts")).toContainText(
    "Friend request pending",
  );
});

test("chat suggestions update, select by click, and keep full email lookup available", async ({
  page,
}) => {
  await page.goto("/preview/social");
  await page.getByRole("button", { name: "New chat", exact: true }).click();
  const input = page.getByRole("combobox", { name: "Username or email" });
  await input.fill("al");
  await expect(
    page.getByRole("option", { name: "Alex Rivera @alex" }),
  ).toBeVisible();
  await input.fill("me");
  await expect(
    page.getByRole("option", { name: "Mei Chen @mei" }),
  ).toBeVisible();
  await expect(
    page.getByRole("option", { name: "Alex Rivera @alex" }),
  ).toHaveCount(0);
  await page.getByRole("option", { name: "Mei Chen @mei" }).click();
  await expect(input).toHaveValue("@mei");
  await input.fill("unmatched");
  await expect(page.getByRole("status")).toContainText(
    "No matching usernames.",
  );
  await input.fill("mei@example.com");
  await expect(
    page.getByRole("listbox", { name: "Matching users" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Send request", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".social-chat-header")).toContainText("Mei Chen");
});

