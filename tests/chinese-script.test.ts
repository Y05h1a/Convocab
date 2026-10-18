import { describe, it, expect } from "vitest";
import { chineseText, sourceSelection } from "../src/lib/chinese-script";

describe("Chinese script display and canonical selections", () => {
  it("converts full phrases in both directions", () => {
    expect(chineseText("你喜歡喝熱的還是冰的？", "simplified")).toBe(
      "你喜欢喝热的还是冰的？",
    );
    expect(chineseText("头发发展", "traditional")).toBe("頭髮發展");
  });
  it("keeps distinct source characters when their Simplified form is identical", () => {
    const original = "頭髮發展";
    const displayed = chineseText(original, "simplified");
    expect(sourceSelection(original, displayed, 1, 2)).toBe("髮");
    expect(sourceSelection(original, displayed, 2, 3)).toBe("發");
    expect(original).toBe("頭髮發展");
  });
  it("handles converted supplementary Unicode characters before a selection", () => {
    const original = "二噁英污染";
    const displayed = chineseText(original, "simplified");
    expect(displayed).toBe("二𫫇英污染");
    expect(sourceSelection(original, displayed, 4, 6)).toBe("污染");
    expect(sourceSelection(original, displayed, 1, 3)).toBe("噁");
  });
  it("does not guess a selection when the displayed text no longer matches source positions", () => {
    expect(sourceSelection("原文", "Different text", 0, 2)).toBeNull();
  });
});
