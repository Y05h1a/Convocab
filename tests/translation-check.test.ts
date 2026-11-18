import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  lesson: vi.fn(),
  limited: vi.fn(),
  owner: vi.fn(),
}));
vi.mock("@/lib/custom-lessons", () => ({ getCustomLesson: mocks.lesson }));
vi.mock("@/lib/guest", () => ({ learningOwner: mocks.owner }));
vi.mock("@/lib/http", async (original) => ({
  ...(await original<typeof import("../src/lib/http")>()),
  limited: mocks.limited,
}));
import { checkLessonTranslations } from "../src/lib/translation-check-provider";
import { POST } from "../src/app/api/custom-lessons/[id]/check/route";
import { HttpError } from "../src/lib/http";

const lesson = {
  status: "ready",
  words: [
    { id: "tea", text: "茶", meaning: "tea" },
    { id: "milk", text: "牛奶", meaning: "milk" },
  ],
  content: {
    lines: [
      {
        wordId: "tea",
        text: "我想喝一杯茶。",
        meaning: "I would like a cup of tea.",
      },
      { wordId: "milk", text: "請給我牛奶。", meaning: "Please give me milk." },
    ],
  },
};
const input = {
  answers: [
    { wordId: "tea", text: "我想要一杯茶。" },
    { wordId: "milk", text: "请给我牛奶!" },
  ],
};
const result = {
  wordId: "tea",
  verdict: "correct",
  feedback: "This naturally expresses the same request.",
};
const response = (results: unknown[], finishReason = "STOP") =>
  Response.json({
    candidates: [
      {
        finishReason,
        content: { parts: [{ text: JSON.stringify({ results }) }] },
      },
    ],
  });
let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("GEMINI_MODEL", "test-model");
  vi.stubEnv("APP_URL", "https://convocab.test");
  mocks.lesson.mockReset().mockResolvedValue(lesson);
  mocks.limited.mockReset().mockResolvedValue(undefined);
  mocks.owner.mockReset().mockResolvedValue("user-a");
  fetchMock = vi.fn().mockResolvedValue(response([result]));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("checks alternatives against owned saved prompts and merges exact script-equivalent answers", async () => {
  const checked = await checkLessonTranslations("user-a", "lesson-a", input);
  expect(mocks.lesson).toHaveBeenCalledWith("user-a", "lesson-a");
  expect(mocks.limited).toHaveBeenCalledWith(
    "user-a",
    "translation-checks",
    10,
  );
  expect(checked.results.map((r) => r.verdict)).toEqual(["correct", "correct"]);
  expect(fetchMock).toHaveBeenCalledOnce();
  const body = JSON.parse(fetchMock.mock.calls[0][1].body);
  expect(JSON.parse(body.contents[0].parts[0].text).exercises).toEqual([
    {
      wordId: "tea",
      english: lesson.content.lines[0].meaning,
      sample: lesson.content.lines[0].text,
      vocabulary: lesson.words[0],
      answer: input.answers[0].text,
    },
  ]);
});
it("checks exact answers without provider availability or consuming quota", async () => {
  vi.stubEnv("GEMINI_API_KEY", "");
  const checked = await checkLessonTranslations("user-a", "lesson-a", {
    answers: lesson.content.lines.map((line) => ({
      wordId: line.wordId,
      text: line.text,
    })),
  });
  expect(checked.results.every((r) => r.verdict === "correct")).toBe(true);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(mocks.limited).not.toHaveBeenCalled();
});
it.each([
  { answers: [input.answers[0]] },
  { answers: [input.answers[0], input.answers[0]] },
  { answers: [input.answers[0], { wordId: "other", text: "你好" }] },
  { answers: [{ wordId: "tea", text: " " }, input.answers[1]] },
  { answers: [{ wordId: "tea", text: "字".repeat(1401) }, input.answers[1]] },
  { ...input, sample: "client-supplied answer" },
])(
  "rejects incomplete or client-tampered requests before spending quota",
  async (body) => {
    await expect(
      checkLessonTranslations("user-a", "lesson-a", body),
    ).rejects.toThrow();
    expect(mocks.limited).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  },
);
it.each(["needs-work", "uncertain"])(
  "preserves %s feedback without labeling it correct",
  async (verdict) => {
    fetchMock.mockResolvedValue(response([{ ...result, verdict }]));
    expect(
      (await checkLessonTranslations("user-a", "lesson-a", input)).results[0]
        .verdict,
    ).toBe(verdict);
  },
);
it.each([
  { results: [] },
  { results: [result, result] },
  { results: [{ ...result, wordId: "other" }] },
  { results: [{ ...result, verdict: "maybe" }] },
  { results: [{ ...result, feedback: "" }] },
])("rejects malformed or partial provider output", async ({ results }) => {
  fetchMock.mockResolvedValue(response(results));
  await expect(
    checkLessonTranslations("user-a", "lesson-a", input),
  ).rejects.toMatchObject({ status: 502 });
  expect(fetchMock).toHaveBeenCalledOnce();
});
it("rejects truncated output and sanitizes provider failures", async () => {
  fetchMock.mockResolvedValueOnce(response([result], "MAX_TOKENS"));
  await expect(
    checkLessonTranslations("user-a", "lesson-a", input),
  ).rejects.toMatchObject({ status: 502 });
  fetchMock.mockRejectedValueOnce(new Error("private provider payload"));
  await expect(
    checkLessonTranslations("user-a", "lesson-a", input),
  ).rejects.toThrow("Your translations could not be checked");
});
it("does not send requests when lesson ownership, readiness or quota fails", async () => {
  mocks.lesson.mockRejectedValueOnce(new HttpError(404, "Not found"));
  await expect(
    checkLessonTranslations("other-user", "lesson-a", input),
  ).rejects.toMatchObject({ status: 404 });
  mocks.lesson.mockResolvedValueOnce({ ...lesson, status: "generating" });
  await expect(
    checkLessonTranslations("user-a", "lesson-a", input),
  ).rejects.toMatchObject({ status: 409 });
  expect(mocks.limited).not.toHaveBeenCalled();
  mocks.limited.mockRejectedValueOnce(new HttpError(429, "Allowance used"));
  await expect(
    checkLessonTranslations("user-a", "lesson-a", input),
  ).rejects.toMatchObject({ status: 429 });
  expect(fetchMock).not.toHaveBeenCalled();
});
const request = (origin = "https://convocab.test") =>
  new Request("https://convocab.test/api/custom-lessons/lesson-a/check", {
    method: "POST",
    headers: { origin },
    body: JSON.stringify(input),
  });
const context = { params: Promise.resolve({ id: "lesson-a" }) };
it("protects the route from cross-origin and unauthenticated requests", async () => {
  expect((await POST(request("https://other.test"), context)).status).toBe(403);
  mocks.owner.mockRejectedValue(new HttpError(401, "Sign in"));
  expect((await POST(request(), context)).status).toBe(401);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(mocks.lesson).not.toHaveBeenCalled();
});
it("returns private no-store feedback for the authenticated owner", async () => {
  const res = await POST(request(), context);
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toBe("private, no-store");
  expect((await res.json()).results).toHaveLength(2);
});
