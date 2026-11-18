import { describe, expect, it } from "vitest";
import { gapParts, matchesTranslation } from "../src/lib/lesson-exercises";

describe("lesson exercises", () => {
  it("removes every occurrence before generating pinyin or speech", () => {
    const parts = gapParts("我想喝茶。茶很好喝。", "茶");
    expect(parts.map((part) => part.text)).toEqual([
      "我想喝",
      "。",
      "很好喝。",
    ]);
    expect(parts.map((part) => part.pinyin).join(" ")).not.toContain("chá");
    expect(parts[0].pinyin).toContain("wǒ");
  });
  it("handles whole phrases, punctuation, adjacent blanks, and edge blanks literally", () => {
    expect(gapParts("真的？真的？", "真的？").map((part) => part.text)).toEqual(
      ["", "", ""],
    );
    expect(gapParts("茶和茶", "茶").map((part) => part.text)).toEqual([
      "",
      "和",
      "",
    ]);
  });
  it("matches either script and ignores spacing and punctuation", () => {
    expect(matchesTranslation("我 想 喝 这 杯 茶!", "我想喝這杯茶。")).toBe(
      true,
    );
    expect(matchesTranslation("我想喝咖啡。", "我想喝茶。")).toBe(false);
    expect(matchesTranslation(" ！ ", "。")).toBe(false);
  });
});
