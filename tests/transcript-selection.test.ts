import { describe, expect, it } from "vitest";
import { validTranscriptSelection } from "../src/lib/domain";

const segments = [
  { id: "a", text: "我本來想搭公車", start: 1, end: 3, pinyin: "" },
  { id: "b", text: "但是因為下雨", start: 3, end: 5, pinyin: "" },
  { id: "c", text: "所以決定坐計程車。", start: 5, end: 8, pinyin: "" },
];
const context = segments.map((segment) => segment.text).join("\n");

describe("selection source validation", () => {
  it("accepts partial endpoints spanning consecutive transcript lines", () => {
    expect(
      validTranscriptSelection(segments, {
        text: "搭公車\n但是因為下雨\n所以決定",
        context,
        start: 1,
      }),
    ).toBe(true);
  });
  it("preserves single-line selections and their timestamps", () => {
    expect(
      validTranscriptSelection(segments, {
        text: "下雨",
        context: segments[1].text,
        start: 3,
      }),
    ).toBe(true);
  });
  it("rejects skipped lines, altered text, and incorrect timestamps", () => {
    for (const selection of [
      {
        text: "我本來想搭公車\n所以決定坐計程車。",
        context: "我本來想搭公車\n所以決定坐計程車。",
        start: 1,
      },
      { text: "搭飛機", context, start: 1 },
      { text: "搭公車\n但是因為下雨", context, start: 3 },
    ])
      expect(validTranscriptSelection(segments, selection)).toBe(false);
  });
  it("keeps the selection and context size limits", () => {
    const long = [{ ...segments[0], text: "字".repeat(1201) }];
    expect(
      validTranscriptSelection(long, {
        text: "字",
        context: long[0].text,
        start: 1,
      }),
    ).toBe(false);
    expect(
      validTranscriptSelection(long, {
        text: "字".repeat(301),
        context: long[0].text,
        start: 1,
      }),
    ).toBe(false);
  });
});
