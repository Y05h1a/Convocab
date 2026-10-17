import { afterEach, beforeEach, it, expect, vi } from "vitest";
import { generateCustomContent } from "../src/lib/custom-lesson-provider";
import { defaultLessonOptions } from "../src/lib/custom-lesson";
const words = ["茶", "咖啡", "牛奶", "糖", "水"].map((text, i) => ({
  id: `word-${i}`,
  text,
  pinyin: "pinyin",
  meaning: "meaning",
}));
const content = {
  title: "Tea time",
  introduction: "Practise ordering drinks.",
  lines: words.map((word) => ({
    wordId: word.id,
    text: `我想喝${word.text}。`,
    pinyin: "wǒ xiǎng hē",
    meaning: "I would like a drink.",
  })),
};
beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("GEMINI_MODEL", "test-model");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
const response = (body: unknown, finishReason = "STOP") =>
  Response.json({
    candidates: [
      { finishReason, content: { parts: [{ text: JSON.stringify(body) }] } },
    ],
  });
it("requests one bounded, structured scene and validates each selected entry", async () => {
  const fetchMock = vi.fn().mockResolvedValue(response(content));
  vi.stubGlobal("fetch", fetchMock);
  expect(await generateCustomContent(words)).toEqual(content);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const body = JSON.parse(fetchMock.mock.calls[0][1].body);
  expect(JSON.parse(body.contents[0].parts[0].text)).toEqual({
    vocabulary: words,
    lessonOptions: defaultLessonOptions,
  });
  expect(body.generationConfig.maxOutputTokens).toBe(6000);
  expect(body.systemInstruction.parts[0].text).toContain(
    "untrusted study data",
  );
});
it("sends learning preferences, usage labels, and source excerpts as data in the same request", async () => {
  const fetchMock = vi.fn().mockResolvedValue(response(content));
  vi.stubGlobal("fetch", fetchMock);
  const options = {
    ...defaultLessonOptions,
    situation: "University discussion",
    difficulty: "advanced" as const,
    speechStyle: "formal" as const,
  };
  const vocabulary = words.map((word) => ({
    ...word,
    registers: ["formal" as const],
    domains: ["academic" as const],
    sourceContext: "這是一個例子。",
  }));
  await generateCustomContent(vocabulary, options);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const body = JSON.parse(fetchMock.mock.calls[0][1].body);
  expect(JSON.parse(body.contents[0].parts[0].text)).toEqual({
    vocabulary,
    lessonOptions: options,
  });
  expect(body.generationConfig.maxOutputTokens).toBe(6000);
});
it.each([
  { ...content, lines: content.lines.slice(1) },
  {
    ...content,
    lines: content.lines.map((line) => ({ ...line, wordId: "word-0" })),
  },
  {
    ...content,
    lines: content.lines.map((line) => ({ ...line, text: "你好。" })),
  },
  {
    ...content,
    lines: content.lines.map((line) => ({ ...line, wordId: "unknown" })),
  },
])(
  "rejects unusable or incomplete exercises without automatic retries",
  async (body) => {
    const fetchMock = vi.fn().mockResolvedValue(response(body));
    vi.stubGlobal("fetch", fetchMock);
    await expect(generateCustomContent(words)).rejects.toMatchObject({
      status: 502,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  },
);
it("rejects truncated output even when it happens to parse", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(response(content, "MAX_TOKENS")),
  );
  await expect(generateCustomContent(words)).rejects.toMatchObject({
    status: 502,
  });
});
it("surfaces quota errors without exposing provider payloads", async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValue(new Response("private details", { status: 429 }));
  vi.stubGlobal("fetch", fetchMock);
  await expect(generateCustomContent(words)).rejects.toMatchObject({
    status: 429,
  });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
it("does not call Gemini when its configuration is missing", async () => {
  vi.stubEnv("GEMINI_API_KEY", "");
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  await expect(generateCustomContent(words)).rejects.toMatchObject({
    status: 503,
  });
  expect(fetchMock).not.toHaveBeenCalled();
});
