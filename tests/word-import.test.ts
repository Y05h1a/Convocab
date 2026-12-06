import { describe, expect, it } from "vitest";
import { exportBank } from "../src/lib/domain";
import { parseWordExport } from "../src/lib/word-import";

const word = { text: "茶", pinyin: "chá", meaning: "tea", context: "一杯茶" };
describe("vocabulary text imports", () => {
  it("preserves multiple labels, empty labels, and missing labels in v2 exports", () => {
    const words = [
      {
        ...word,
        registers: ["casual", "neutral"] as ("casual" | "neutral")[],
        domains: ["travel", "everyday"] as ("travel" | "everyday")[],
      },
      { ...word, registers: [], domains: [] },
      word,
    ];
    expect(exportBank(words)).toContain("Convocab vocabulary v2");
    expect(parseWordExport(exportBank(words))).toEqual(words);
  });
  it("still imports original four-column v1 exports", () => {
    expect(
      parseWordExport(
        "Convocab vocabulary v1\ntext\tpinyin\tmeaning\tcontext\n茶\tchá\ttea\t一杯茶",
      ),
    ).toEqual([word]);
  });
  it("rejects malformed, unsupported, or duplicate labels", () => {
    const prefix = exportBank([word]);
    for (const labels of ["not-json", '["unknown"]', '["casual","casual"]']) {
      expect(() =>
        parseWordExport(prefix.slice(0, -2) + "\t" + labels + "\t[]"),
      ).toThrow("Line 3");
    }
  });
  it("round trips escaped tabs, line breaks, and literal escape sequences", () => {
    const words = [
      word,
      { ...word, meaning: "tea\tleaf", context: "a\nb\rc\\d\\n\\\\" },
    ];
    expect(parseWordExport(exportBank(words))).toEqual(words);
    expect(
      parseWordExport(
        "\uFEFF" + exportBank(words).replaceAll("\n", "\r\n") + "\r\n",
      ),
    ).toEqual(words);
  });
  it("rejects empty, unrelated, malformed, and oversized rows before importing anything", () => {
    expect(() => parseWordExport("random text")).toThrow("Convocab");
    expect(() => parseWordExport(exportBank([]))).toThrow("no words");
    expect(() => parseWordExport(exportBank([word]) + "\ninvalid")).toThrow(
      "Line 4",
    );
    expect(() => parseWordExport(exportBank([word]) + "\\")).toThrow("Line 3");
    expect(() => parseWordExport(exportBank([word]) + "\\x")).toThrow("Line 3");
    expect(() =>
      parseWordExport(exportBank([{ ...word, text: "字".repeat(301) }])),
    ).toThrow("Line 3");
    expect(() => parseWordExport(exportBank(Array(1001).fill(word)))).toThrow(
      "1,000",
    );
  });
});

