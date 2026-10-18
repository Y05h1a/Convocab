import { test, expect } from "@playwright/test";

for (const cancellation of ["interrupted", "canceled"] as const) {
  test(`repeated pronunciation ignores ${cancellation} but reports actual failures`, async ({
    page,
  }) => {
    await page.addInitScript((error) => {
      let current: SpeechSynthesisUtterance | undefined;
      const spoken: string[] = [];
      const fail = (
        utterance: SpeechSynthesisUtterance | undefined,
        reason: SpeechSynthesisErrorCode,
      ) => {
        if (utterance)
          utterance.onerror?.call(utterance, {
            error: reason,
          } as SpeechSynthesisErrorEvent);
      };
      Object.defineProperty(window, "speechSynthesis", {
        value: {
          getVoices: () => [{ lang: "zh-TW", name: "Test Mandarin" }],
          cancel: () => {
            const previous = current;
            current = undefined;
            // The old request may report its cancellation after the new one starts.
            queueMicrotask(() => fail(previous, error));
          },
          speak: (utterance: SpeechSynthesisUtterance) => {
            current = utterance;
            spoken.push(utterance.text);
          },
        },
      });
      // Use a plain utterance so the test doesn't depend on installed OS voices.
      Object.defineProperty(window, "SpeechSynthesisUtterance", {
        value: class {
          text: string;
          constructor(text: string) {
            this.text = text;
          }
        },
      });
      Object.assign(window, {
        pronunciationTest: { spoken, fail: () => fail(current, "audio-busy") },
      });
      localStorage.setItem(
        "convocab-demo-v2",
        JSON.stringify({
          banks: [{ id: "bank-a", name: "Everyday Mandarin" }],
          lessons: [],
          reviews: [],
          words: [
            {
              id: "word-a",
              bankId: "bank-a",
              text: "茶",
              pinyin: "chá",
              meaning: "tea",
              context: "喝茶",
              lessonId: "sample",
              start: 0,
              createdAt: "2026-10-01",
            },
          ],
        }),
      );
    }, cancellation);
    await page.goto("/learn");
    await page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("button", { name: /Word banks/ })
      .click();
    const pronounce = page.getByRole("button", {
      name: "Pronounce 茶",
      exact: true,
    });
    for (let i = 0; i < 6; i++) await pronounce.click();
    const warning = page.getByText(
      "Pronunciation audio could not play. Try again or use text review.",
      { exact: true },
    );
    await expect(warning).toHaveCount(0);
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { pronunciationTest: { spoken: string[] } })
            .pronunciationTest.spoken,
      ),
    ).toEqual(Array(6).fill("茶"));
    await page.evaluate(() =>
      (
        window as unknown as { pronunciationTest: { fail: () => void } }
      ).pronunciationTest.fail(),
    );
    await expect(warning).toBeVisible();
    await pronounce.click();
    await expect(warning).toHaveCount(0);
    await page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("button", { name: "Learn", exact: true })
      .click();
    await expect(warning).toHaveCount(0);
  });
}
