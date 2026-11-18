import { describe, expect, it } from "vitest";
import { exportBank } from "../src/lib/domain";
import { parseWordExport } from "../src/lib/word-import";

const word = { text: "茶", pinyin: "chá", meaning: "tea", context: "一杯茶" };
describe("vocabulary text imports", () => {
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
