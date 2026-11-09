import { describe, it, expect } from "vitest";
import {
  activeSegment,
  fileSchema,
  validSelection,
  exportBank,
} from "../src/lib/domain";
import { mediaToken, validMediaToken } from "../src/lib/media-token";
import { transcriptResult } from "../src/lib/providers";
describe("playback alignment", () => {
  const segments = [
    { id: "a", start: 0, end: 2, text: "你好", pinyin: "nǐ hǎo" },
    { id: "b", start: 3, end: 5, text: "茶", pinyin: "chá" },
  ];
  it("does not highlight across silence or after the final word", () => {
    expect(activeSegment(segments, 1.9)).toBe(0);
    expect(activeSegment(segments, 2)).toBe(-1);
    expect(activeSegment(segments, 3)).toBe(1);
    expect(activeSegment(segments, 5)).toBe(-1);
  });
  it("recovers the correct segment after backward seeking", () => {
    expect(activeSegment(segments, 4)).toBe(1);
    expect(activeSegment(segments, 0.2)).toBe(0);
  });
});
describe("input boundaries", () => {
  it("accepts exactly fifteen minutes but rejects longer recordings", () => {
    const file = {
      name: "test.mp3",
      size: 1000,
      duration: 900,
      consent: true,
    };
    expect(fileSchema.safeParse(file).success).toBe(true);
    expect(fileSchema.safeParse({ ...file, duration: 900.1 }).success).toBe(
      false,
    );
  });
  it("requires consent and bounded size", () => {
    expect(
      fileSchema.safeParse({
        name: "a.mp3",
        size: 50 * 1024 * 1024,
        duration: 900,
        consent: true,
      }).success,
    ).toBe(true);
    expect(
      fileSchema.safeParse({
        name: "a.mp3",
        size: 50 * 1024 * 1024 + 1,
        duration: 1,
        consent: true,
      }).success,
    ).toBe(false);
    expect(
      fileSchema.safeParse({
        name: "a.mp3",
        size: 1,
        duration: 1,
        consent: false,
      }).success,
    ).toBe(false);
  });
  it("requires a real span in its source context", () => {
    expect(validSelection("一杯茶", "你好，我想點一杯茶。")).toBe(true);
    expect(validSelection("咖啡", "一杯茶")).toBe(false);
    expect(validSelection(" ", " ")).toBe(false);
    expect(validSelection("茶".repeat(301), "茶".repeat(301))).toBe(false);
  });
  it("escapes embedded tabs and line breaks in portable exports", () => {
    const text = exportBank([
      { text: "茶", pinyin: "chá", meaning: "tea\tleaf", context: "a\nb\\c" },
    ]);
    expect(text.split("\n")).toHaveLength(3);
    expect(text).toContain("tea\\tleaf\ta\\nb\\\\c");
  });
});
describe("scoped media authorization", () => {
  const secret = "x".repeat(32),
    now = 100000000,
    expires = now + 60000;
  const token = mediaToken("lesson-a", expires, secret);
  it("accepts a valid scoped access token", () =>
    expect(validMediaToken("lesson-a", expires, token, secret, now)).toBe(
      true,
    ));
  it("rejects tampering and access to another recording", () => {
    expect(validMediaToken("lesson-b", expires, token, secret, now)).toBe(
      false,
    );
    expect(validMediaToken("lesson-a", expires + 1, token, secret, now)).toBe(
      false,
    );
  });
  it("rejects expired, oversized and malformed tokens", () => {
    expect(
      validMediaToken("lesson-a", expires, token, secret, expires + 1),
    ).toBe(false);
    expect(
      validMediaToken("lesson-a", now + 3 * 3600000, token, secret, now),
    ).toBe(false);
    expect(validMediaToken("lesson-a", expires, "nope", secret, now)).toBe(
      false,
    );
  });
});
describe("speech normalization", () => {
  it("preserves code-switched English and leaves long silences unhighlighted", () => {
    const result = transcriptResult({
      status: "completed",
      words: [
        { text: "我用", start: 0, end: 400 },
        { text: "Next", start: 400, end: 600 },
        { text: "JS。", start: 600, end: 900 },
        { text: "你好", start: 1000, end: 1400 },
        { text: "茶", start: 4000, end: 4500 },
      ],
    });
    expect(result.segments[0].text).toBe("我用Next JS。");
    expect(activeSegment(result.segments, 3)).toBe(-1);
    expect(result.segments).toHaveLength(3);
  });
  it("preserves timestamps and converts the transcript to Traditional Chinese", () => {
    const result = transcriptResult({
      status: "completed",
      audio_duration: 2,
      words: [
        { text: "这杯茶", start: 200, end: 1100 },
        { text: "多少钱？", start: 1100, end: 1900 },
      ],
    });
    expect(result.segments).toHaveLength(1);
    expect(result.segments[0].start).toBe(0.2);
    expect(result.segments[0].end).toBe(1.9);
    expect(result.segments[0].text).toBe("這杯茶多少錢？");
    expect(result.segments[0].pinyin).toContain("chá");
  });
  it("does not invent speech for silence", () =>
    expect(
      transcriptResult({ status: "completed", words: [] }).segments,
    ).toEqual([]));
  it("rejects invalid timing", () =>
    expect(() =>
      transcriptResult({
        status: "completed",
        words: [{ text: "茶", start: 1000, end: 500 }],
      }),
    ).toThrow());
});
