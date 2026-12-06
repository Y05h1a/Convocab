import { test, expect, type Page } from "@playwright/test";
import { sample } from "../../src/lib/sample";
import { openFixture } from "./fixtures";

async function videoFixture(page: Page, id = "sample") {
  await page.addInitScript(`
    window.__seeks = [];
    window.__videoTime = 0;
    window.YT = { Player: class {
      constructor(element, options) {
        this.frame = document.createElement('iframe');
        this.frame.srcdoc = '<body style="margin:0;background:#171b24;color:#fff;display:grid;place-content:center;height:100vh;text-align:center;font-family:system-ui"><div style="font-size:36px">▶</div><p>A conversation at the tea shop</p><small style="color:#aeb7c7">Video placeholder · UI preview</small></body>';
        element.replaceWith(this.frame);
        setTimeout(() => options.events.onReady(), 0);
      }
      getIframe() { return this.frame; }
      getCurrentTime() { return window.__videoTime; }
      seekTo(time) { window.__seeks.push(time); clearTimeout(window.__seekTimer); if (window.__seekDelay) window.__seekTimer = setTimeout(() => { window.__videoTime = time; }, window.__seekDelay); else window.__videoTime = time; }
      pauseVideo() {}
      destroy() { this.frame.remove(); }
    }};
  `);
  await page.goto("/learn");
  await openFixture(page, {
    ...sample,
    id,
    source: "youtube",
    youtubeId: "abcdefghijk",
  });
  await expect(page.getByTitle("YouTube lesson video")).toBeVisible();
}

test("desktop line clicks seek, while selection and lookup buttons do not", async ({
  page,
}) => {
  await videoFixture(page);
  const line = page.locator(".transcript-line").nth(1);
  await line.click({ position: { x: 110, y: 12 } });
  expect(await page.evaluate("window.__seeks")).toEqual([5]);
  await page
    .getByRole("button", { name: "Look up line 3", exact: true })
    .click();
  expect(await page.evaluate("window.__seeks")).toEqual([5]);
  await page.getByRole("button", { name: "Close lookup" }).click();
  await line.locator(".segment-text").evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
  });
  await line.dispatchEvent("click");
  expect(await page.evaluate("window.__seeks")).toEqual([5]);
});

test.describe("touch gestures", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test("taps seek, vertical swipes scroll over words without seeking, and words translate", async ({
    page,
  }) => {
    await videoFixture(page);
    await page.getByRole("button", { name: "Enter mobile view" }).click();
    const line = page.locator(".mobile-transcript-line").nth(1);
    const box = (await line.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width - 3, box.y + 10);
    expect(await page.evaluate("window.__seeks")).toEqual([5]);
    await page.getByRole("button", { name: "Seek to 0:10", exact: true }).tap();
    expect(await page.evaluate("window.__seeks")).toEqual([5, 10]);
    const token = page
      .locator(".mobile-transcript-line")
      .nth(2)
      .locator("[data-token]")
      .first();
    const start = (await token.boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: start.x + 5, y: start.y + 10 }],
    });
    for (let i = 1; i <= 6; i++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: start.x + 5, y: start.y + 10 - i * 22 }],
      });
    }
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect
      .poll(() =>
        page.locator(".mobile-transcript").evaluate((el) => el.scrollTop),
      )
      .toBeGreaterThan(0);
    expect(await page.evaluate("window.__seeks")).toEqual([5, 10]);
    await expect(page.getByRole("dialog", { name: "Save phrase" })).toHaveCount(
      0,
    );
    await page.locator(".mobile-transcript").evaluate((el) => {
      el.scrollTop = 0;
    });
    await page.screenshot({ path: "tmp/mobile-view-preview.png" });
    await page.locator("[data-token]").first().tap();
    await expect(
      page.getByRole("textbox", { name: "English meaning" }),
    ).toHaveValue("Hello");
    expect(await page.evaluate("window.__seeks")).toEqual([5, 10]);
    await page.screenshot({ path: "tmp/mobile-translation-preview.png" });
  });
});

test("clicking an audio transcript line seeks the recording", async ({
  page,
}) => {
  const wav = Buffer.alloc(44 + 8000 * 30 * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  await page.route("**/api/media/audio-fixture", (route) => {
    const range = route.request().headers().range;
    const match = range?.match(/bytes=(\d+)-(\d*)/);
    const start = match ? Number(match[1]) : 0;
    const end = match?.[2] ? Number(match[2]) : wav.length - 1;
    return route.fulfill({
      status: match ? 206 : 200,
      contentType: "audio/wav",
      headers: {
        "Accept-Ranges": "bytes",
        ...(match
          ? { "Content-Range": `bytes ${start}-${end}/${wav.length}` }
          : {}),
      },
      body: wav.subarray(start, end + 1),
    });
  });
  await page.goto("/learn");
  await openFixture(page, { ...sample, id: "audio-fixture" });
  const audio = page.locator("audio");
  await expect
    .poll(() => audio.evaluate((el) => (el as HTMLAudioElement).readyState))
    .toBeGreaterThan(2);
  await page
    .locator(".transcript-line")
    .nth(2)
    .click({ position: { x: 110, y: 12 } });
  await expect
    .poll(() => audio.evaluate((el) => (el as HTMLAudioElement).currentTime))
    .toBe(10);
});

test.describe("mobile typography and viewport", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test("entry, pinyin toggle, pinch reflow, and video fit", async ({
    page,
  }) => {
    await videoFixture(page);
    const entry = page.getByRole("button", { name: "Enter mobile view" });
    const heading = page.locator(".lesson-heading .eyebrow");
    const entryBox = (await entry.boundingBox())!;
    expect(entryBox.y + entryBox.height).toBeLessThanOrEqual(
      (await heading.boundingBox())!.y,
    );
    expect(
      await entry.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
    ).toBeGreaterThanOrEqual(18);
    for (const width of [320, 390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      const script = page.getByRole("combobox", { name: "Chinese script" });
      const rect = (await script.boundingBox())!;
      expect(rect.width).toBeGreaterThanOrEqual(150);
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width).toBeLessThanOrEqual(width);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: "tmp/mobile-entry-updated.png" });
    await entry.click();
    await expect(
      page.getByText("Tap words to translate", { exact: false }),
    ).toHaveCount(0);
    const pinyin = page
      .locator(".mobile-transcript-toolbar")
      .getByRole("checkbox", { name: "Pinyin" });
    await expect(pinyin).toBeChecked();
    await expect(page.locator(".mobile-word-pinyin").first()).toHaveText(
      "nǐ hǎo",
    );
    await page.screenshot({ path: "tmp/mobile-pinyin-updated.png" });
    await pinyin.uncheck();
    await expect(page.locator(".mobile-word-pinyin")).toHaveCount(0);
    await page.screenshot({ path: "tmp/mobile-no-pinyin-updated.png" });
    await pinyin.check();
    const cdp = await page.context().newCDPSession(page);
    const pinch = async (from: number, to: number) => {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [
          { x: 195 - from / 2, y: 460, id: 1 },
          { x: 195 + from / 2, y: 460, id: 2 },
        ],
      });
      for (let step = 1; step <= 5; step++) {
        const span = from + ((to - from) * step) / 5;
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [
            { x: 195 - span / 2, y: 460, id: 1 },
            { x: 195 + span / 2, y: 460, id: 2 },
          ],
        });
      }
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
    };
    const font = () =>
      page
        .locator(".mobile-transcript-line")
        .first()
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    const initialHeight = (await page
      .locator(".mobile-transcript-line")
      .first()
      .boundingBox())!.height;
    await pinch(90, 160);
    await expect.poll(font).toBeGreaterThan(30);
    expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1);
    expect(
      (await page.locator(".mobile-transcript-line").first().boundingBox())!
        .height,
    ).toBeGreaterThan(initialHeight);
    await page.screenshot({ path: "tmp/mobile-zoom-updated.png" });
    await pinch(160, 80);
    await expect.poll(font).toBeLessThan(22);
    expect(await page.evaluate("window.__seeks")).toEqual([]);
    await expect(page.getByRole("dialog", { name: "Save phrase" })).toHaveCount(
      0,
    );
    for (const [width, height] of [
      [320, 740],
      [390, 844],
      [430, 932],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height });
      const frame = (await page
        .getByTitle("YouTube lesson video")
        .boundingBox())!;
      expect(frame.x).toBe(0);
      expect(frame.width).toBe(width);
      expect(
        await page
          .locator(".mobile-transcript")
          .evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
    }
  });
});

test.describe("following playback", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test("centers current lines, supports one-time jumps, and rejects stale seek highlights", async ({
    page,
  }) => {
    await videoFixture(page, "video-sync");
    await page.getByRole("button", { name: "Enter mobile view" }).click();
    const follow = page.getByRole("checkbox", {
      name: "Follow audio",
      exact: true,
    });
    await expect(follow).toBeChecked();
    const root = page.locator(".mobile-transcript");
    const centered = () =>
      root.evaluate((el) => {
        const row = el.querySelector<HTMLElement>(".is-current")!;
        const r = row.getBoundingClientRect(),
          v = el.getBoundingClientRect();
        return Math.abs(r.top + r.height / 2 - v.top - v.height / 2);
      });
    await expect.poll(centered).toBeLessThan(2);
    await page.evaluate("window.__videoTime = 15");
    await expect(root.locator(".is-current")).toHaveAttribute(
      "data-index",
      "3",
    );
    await expect.poll(centered).toBeLessThan(2);
    await follow.uncheck();
    await root.evaluate((el) => {
      el.scrollTop = 0;
    });
    await page
      .getByRole("button", { name: "Current line", exact: true })
      .click();
    await expect.poll(centered).toBeLessThan(2);
    await expect(follow).not.toBeChecked();
    const top = await root.evaluate((el) => el.scrollTop);
    await page.evaluate("window.__videoTime = 20");
    await expect(root.locator(".is-current")).toHaveAttribute(
      "data-index",
      "4",
    );
    expect(await root.evaluate((el) => el.scrollTop)).toBe(top);
    await follow.check();
    await expect.poll(centered).toBeLessThan(2);
    await page.evaluate("window.__seekDelay = 1400");
    await page.getByRole("button", { name: "Seek to 0:05", exact: true }).tap();
    await expect(root.locator(".is-current")).toHaveAttribute(
      "data-index",
      "1",
    );
    await root.evaluate((el) => {
      (window as any).__highlights = [];
      const observer = new MutationObserver(() =>
        (window as any).__highlights.push(
          el.querySelector(".is-current")?.getAttribute("data-index"),
        ),
      );
      observer.observe(el, {
        subtree: true,
        attributes: true,
        attributeFilter: ["class"],
      });
    });
    await page.waitForTimeout(900);
    expect(await page.evaluate("window.__videoTime")).toBe(20);
    await expect(root.locator(".is-current")).toHaveAttribute(
      "data-index",
      "1",
    );
    expect(await page.evaluate("window.__highlights")).not.toContain("4");
    await expect.poll(() => page.evaluate("window.__videoTime")).toBe(5);
    await expect.poll(centered).toBeLessThan(2);
    await page.screenshot({ path: "tmp/mobile-follow-audio.png" });
  });
});

