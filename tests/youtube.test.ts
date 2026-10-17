import { describe, it, expect } from "vitest";
import { youtubeId, parseCaptions } from "../src/lib/youtube";

describe("YouTube video links", () => {
  it.each([
    "https://www.youtube.com/watch?v=abcdefghijk&t=10s",
    "https://youtu.be/abcdefghijk?si=share",
    "https://m.youtube.com/shorts/abcdefghijk",
    "https://youtube.com/live/abcdefghijk",
  ])("extracts a video ID from %s", (value) =>
    expect(youtubeId(value)).toBe("abcdefghijk"),
  );
  it.each([
    "https://youtube.com.evil.test/watch?v=abcdefghijk",
    "https://example.com/abcdefghijk",
    "javascript:alert(1)",
    "https://youtube.com/playlist?list=abcdefghijk",
    "https://youtube.com/watch?v=short",
  ])("rejects %s", (value) => expect(() => youtubeId(value)).toThrow());
});
describe("caption imports", () => {
  it("reads SRT, normalizes Mandarin, and generates pinyin without a provider", () => {
    const cues = parseCaptions(
      "1\r\n00:00:01,250 --> 00:00:03,500\r\n<b>学中文</b>\r\n\r\n2\r\n00:00:04,000 --> 00:00:06,000\r\n你好 &amp; hello",
    );
    expect(cues[0]).toMatchObject({ start: 1.25, end: 3.5, text: "學中文" });
    expect(cues[0].pinyin).toContain("xué");
    expect(cues[1].text).toBe("你好 & hello");
  });
  it("reads WebVTT cue identifiers and positioning while ignoring metadata", () => {
    const cues = parseCaptions(
      "WEBVTT\n\nNOTE source\nmetadata\n\ncue-1\n00:01.000 --> 00:03.000 align:start position:0%\n你好\n世界",
    );
    expect(cues[0]).toMatchObject({ start: 1, end: 3, text: "你好 世界" });
  });
  it("reads copied YouTube timestamps and estimates the final cue end", () => {
    const cues = parseCaptions("0:01\n你好\n0:04 今天怎么样？");
    expect(cues.map((c) => [c.start, c.end])).toEqual([
      [1, 4],
      [4, 9],
    ]);
    expect(cues[1].text).toBe("今天怎麼樣？");
  });
  it.each([
    "",
    "你好世界",
    "0:01\n",
    "0:04\n你好\n0:03\n世界",
    "00:00:04,000 --> 00:00:03,000\n你好",
    "0:99\n你好",
    "2:00:00\n你好",
    "0:00\n" + "字".repeat(1201),
    "x".repeat(100001),
  ])("rejects unusable or unbounded caption input", (value) =>
    expect(() => parseCaptions(value)).toThrow(),
  );
});
