import { test, expect } from "@playwright/test";

test("Word Bank keeps the composer anchored and fillers separate from search on desktop", async ({
  page,
}) => {
  for (const viewport of [
    { width: 1366, height: 768 },
    { width: 1920, height: 1080 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/preview/social");
    await expect(page.locator(".demo-strip")).toBeVisible();
    await expect(page.locator(".page-footer")).toHaveCount(0);
    await page.getByRole("button", { name: "Translate", exact: true }).click();
    await page.getByRole("textbox", { name: "English meaning" }).fill("Hello");
    await page
      .getByRole("button", { name: "Save phrase", exact: true })
      .click();
    const message = page.getByRole("textbox", { name: "Message", exact: true });
    const send = page.getByRole("button", { name: "Send", exact: true });
    const before = await message.boundingBox();
    const sendBefore = await send.boundingBox();
    await page.getByRole("button", { name: "Word bank", exact: true }).click();
    const search = page.getByRole("textbox", { name: "Search saved words" });
    await search.fill("hello");
    await page
      .locator(".social-fillers")
      .getByRole("button", { name: "我", exact: true })
      .click();
    await expect(search).toHaveValue("hello");
    await expect(message).toHaveValue("我");
    await expect(page.locator(".social-vocabulary-options button")).toHaveCount(
      1,
    );
    expect((await message.boundingBox())!.y).toBeLessThanOrEqual(before!.y);
    expect((await send.boundingBox())!.y).toBeLessThanOrEqual(sendBefore!.y);
    await expect(send).toBeInViewport();
    await expect(page.locator(".page-footer")).toHaveCount(0);
    expect(
      await page
        .locator(".page-content")
        .evaluate(
          (element) => element.scrollHeight <= element.clientHeight + 1,
        ),
    ).toBe(true);
    await page.locator(".demo-allowance summary").click();
    await expect(send).toBeInViewport();
    await expect(page.locator(".page-footer")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollHeight <= innerHeight,
      ),
    ).toBe(true);
  }
});

test("guest Social navigation prompts sign-in without sample chats", async ({
  page,
}) => {
  await page.goto("/learn");
  if (await page.getByRole("dialog").count())
    await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Social (Beta)", exact: true }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(page.getByText("Mei Chen", { exact: true })).toHaveCount(0);
});

test("Enter sends, Shift+Enter inserts a newline, and IME confirmation does not send", async ({
  page,
}) => {
  await page.goto("/preview/social");
  const message = page.getByRole("textbox", { name: "Message", exact: true });
  await message.fill("First line");
  await message.press("Shift+Enter");
  await message.pressSequentially("Second line");
  await expect(message).toHaveValue("First line\nSecond line");
  await expect(page.locator(".outgoing")).toHaveCount(0);
  await message.dispatchEvent("keydown", {
    key: "Enter",
    code: "Enter",
    isComposing: true,
  });
  await expect(page.locator(".outgoing")).toHaveCount(0);
  await message.press("Enter");
  await expect(page.locator(".outgoing .social-bubble")).toHaveText(
    "First line\nSecond line",
  );
  await expect(message).toHaveValue("");
  await message.press("Enter");
  await expect(page.locator(".outgoing")).toHaveCount(1);
});

test("word bank mode builds distinct messages, translates messages, and handles consent and friends", async ({
  page,
}) => {
  await page.goto("/preview/social");
  await page.getByRole("button", { name: "Translate", exact: true }).click();
  await page.getByRole("textbox", { name: "English meaning" }).fill("Hello");
  await page.getByRole("button", { name: "Save phrase", exact: true }).click();
  await page.getByRole("button", { name: "Word bank", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "Message", exact: true }),
  ).toHaveAttribute("readonly", "");
  await expect(
    page.getByRole("button", { name: "Send", exact: true }),
  ).toBeDisabled();
  await page
    .locator(".social-vocabulary-options")
    .getByRole("button", { name: /你好！/ })
    .click();
  await page.getByRole("button", { name: "？", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Message", exact: true })
    .press("Enter");
  await expect(
    page.locator(".outgoing .social-bubble.vocabulary"),
  ).toContainText("Word bank");
  await expect(
    page.locator(".outgoing .social-bubble.vocabulary"),
  ).toContainText("你好！？");
  const friendRequest = page
    .locator(".social-request")
    .filter({ hasText: "Friend request" });
  await friendRequest
    .getByRole("button", { name: "Accept", exact: true })
    .click();
  await expect(
    page.getByRole("complementary", { name: "Friends" }),
  ).toContainText("Alex Rivera");
  await expect(page.locator(".social-contact")).toHaveCount(1);
  await page
    .getByRole("complementary", { name: "Friends" })
    .getByRole("button", { name: "Open chat", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Social", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Friends", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".social-chat-header")).toContainText(
    "Alex Rivera",
  );
  await expect(page.locator(".social-contact")).toHaveCount(2);
  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await page.getByRole("combobox", { name: "Username or email" }).fill("@mei");
  await page.getByRole("button", { name: "Send request", exact: true }).click();
  await expect(page.locator(".social-chat-header")).toContainText("Mei Chen");
  await expect(page.locator(".social-contact")).toHaveCount(2);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("new requests remain pending, and declined requests do not open chats", async ({
  page,
}) => {
  await page.goto("/preview/social");
  await page
    .locator(".social-chat-header")
    .getByRole("button", { name: "Add friend" })
    .click();
  await page.getByRole("combobox", { name: "Username or email" }).fill("@mei");
  await page.getByRole("button", { name: "Send request", exact: true }).click();
  await expect(
    page.getByRole("complementary", { name: "Friends" }),
  ).toContainText("No friends yet.");
  await expect(page.locator(".social-contacts")).toContainText(
    "Friend request pending",
  );
  await page
    .locator(".social-request")
    .filter({ hasText: "Chat request" })
    .getByRole("button", { name: "Decline" })
    .click();
  await expect(page.locator(".social-contact")).toHaveCount(1);
});

test("panels fill the workspace and the word bank resizes upwards", async ({
  page,
}) => {
  await page.goto("/preview/social");
  await expect(page.locator(".social-chat-header")).toContainText(
    "Mei Chen (mei)",
  );
  await expect(page.getByText("Save received words to")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Share a word" })).toHaveCount(
    0,
  );
  const chat = await page.locator(".social-chat").boundingBox();
  for (const selector of [".social-contacts", ".social-friends"]) {
    const box = await page.locator(selector).boundingBox();
    expect(box!.height).toBeCloseTo(chat!.height, 0);
    expect(box!.y).toBeCloseTo(chat!.y, 0);
  }
  await page.getByRole("button", { name: "Word bank", exact: true }).click();
  await expect(page.locator(".social-tokens")).toHaveCount(0);
  const handle = page.getByRole("separator", { name: "Resize word bank" });
  const before = await page.locator(".social-vocabulary-builder").boundingBox();
  const box = await handle.boundingBox();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width / 2, box!.y - 90);
  await page.mouse.up();
  expect(
    (await page.locator(".social-vocabulary-builder").boundingBox())!.height,
  ).toBeGreaterThan(before!.height);
  await handle.focus();
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("button", { name: "Send", exact: true }),
  ).toBeInViewport();
  await page.screenshot({ path: "tmp/social-updated.png", fullPage: true });
});

