import { test, expect } from "@playwright/test";

test("social saves received words, shares them, sends messages, and persists locally", async ({
  page,
}) => {
  await page.goto("/learn");
  if (await page.getByRole("dialog").count())
    await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Social", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Mei Chen" })).toBeVisible();
  await page
    .getByRole("button", { name: "Save to word bank", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Saved to word bank" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Share a word", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /烏龍茶/ })
    .click();
  await page
    .getByRole("textbox", { name: "Message", exact: true })
    .fill("Let’s order tea tomorrow!");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("log")).toContainText(
    "Let’s order tea tomorrow!",
  );
  await expect(page.locator(".outgoing .social-word")).toContainText("烏龍茶");
  await page.getByRole("button", { name: /Alex Rivera/ }).click();
  await expect(page.getByRole("log")).not.toContainText(
    "Let’s order tea tomorrow!",
  );
  await page.reload();
  if (await page.getByRole("dialog").count())
    await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Social", exact: true }).click();
  await expect(page.getByRole("log")).toContainText(
    "Let’s order tea tomorrow!",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("textbox", { name: "Message", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("new users start chats by username or email in the local preview", async ({
  page,
}) => {
  await page.goto("/preview/social");
  await expect(
    page.getByRole("heading", { name: "Make room for a conversation" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "New chat", exact: true })
    .last()
    .click();
  await page.getByRole("textbox", { name: "Username or email" }).fill("@mei");
  await page.getByRole("button", { name: "Start chat" }).click();
  await expect(page.getByRole("heading", { name: "Mei Chen" })).toBeVisible();
  await page
    .getByRole("textbox", { name: "Message", exact: true })
    .fill("Hello Mei");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Username or email" })
    .fill("mei@example.com");
  await page.getByRole("button", { name: "Start chat" }).click();
  await expect(page.getByRole("log")).toContainText("Hello Mei");
  await expect(page.locator(".social-contact")).toHaveCount(1);
});
