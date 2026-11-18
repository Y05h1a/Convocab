import { describe, expect, it } from "vitest";
import { transcriptPinyin, selectionPinyin } from "../src/lib/pronunciation";
import { mandarin } from "../src/lib/mandarin";

describe("consistent transcript and selection pinyin", () => {
  it("uses phrase readings for traditional characters without changing the text", () => {
    expect(mandarin("火車票")).toEqual({
      text: "火車票",
      pinyin: "huǒ chē piào",
    });
    expect(transcriptPinyin("車票")).toBe("chē piào");
    expect(transcriptPinyin("火車")).toBe(transcriptPinyin("火车"));
    expect(transcriptPinyin("銀行行長")).toBe("yín háng háng zhǎng");
  });
  it("preserves the exact occurrence's contextual pronunciation", () => {
    const context = "銀行可以步行到達";
    expect(selectionPinyin("行", context, 1)).toBe("háng");
    expect(selectionPinyin("行", context, 5)).toBe("xíng");
    expect(selectionPinyin("車票", "我要買火車票。", 4)).toBe("chē piào");
  });
  it("preserves line boundaries and Unicode offsets", () => {
    expect(selectionPinyin("火車\n車票", "我要搭火車\n車票在哪裡？", 3)).toBe(
      "huǒ chē\nchē piào",
    );
    expect(selectionPinyin("車票", "🚆車票", 2)).toBe("chē piào");
    expect(selectionPinyin("車票", "沒有這個詞", 99)).toBe("chē piào");
  });
});
