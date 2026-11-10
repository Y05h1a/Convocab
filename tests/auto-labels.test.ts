import { expect, it } from "vitest";
import type { Word } from "../src/lib/types";
import { mergeAutomaticLabels } from "../src/lib/auto-labels";
const word: Word = {
  id: "w",
  text: "每天",
  meaning: "every day",
  context: "每天",
  pinyin: "měi tiān",
  bankId: "b",
  lessonId: "l",
  start: 0,
  createdAt: "now",
  registers: ["formal"],
};
it("only fills missing labels and preserves manual labels and current word fields", () => {
  const result = mergeAutomaticLabels(word, {
    ...word,
    bankId: "old-bank",
    pinyin: "old-pinyin",
    registers: ["casual"],
    domains: ["everyday"],
  });
  expect(result).toEqual({ ...word, domains: ["everyday"] });
});
it("ignores late suggestions after a meaning or source edit", () => {
  expect(
    mergeAutomaticLabels(word, {
      ...word,
      meaning: "old",
      domains: ["everyday"],
    }),
  ).toBe(word);
  expect(
    mergeAutomaticLabels(word, {
      ...word,
      context: "old",
      domains: ["everyday"],
    }),
  ).toBe(word);
});
