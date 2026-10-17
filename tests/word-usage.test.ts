import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  collections: vi.fn(),
  database: vi.fn(),
  find: vi.fn(),
  update: vi.fn(),
  usage: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/lib/db", () => ({
  collections: mocks.collections,
  database: mocks.database,
  publicDoc: ({ _id, userId, ...word }: any) => word,
}));
import { generateWordUsage } from "../src/lib/word-usage";
import { POST } from "../src/app/api/word-usage/route";
import type { Word } from "../src/lib/types";
let saved: (Word & { _id: string; userId: string })[];
const suggestions = [
  { id: "a", registers: ["casual"], domains: ["everyday"] },
  { id: "b", registers: ["neutral"], domains: ["travel"] },
];
const provider = (items: unknown = suggestions, finishReason = "STOP") =>
  Response.json({
    candidates: [
      {
        finishReason,
        content: { parts: [{ text: JSON.stringify({ items }) }] },
      },
    ],
  });
beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "configured");
  vi.stubEnv("CLERK_SECRET_KEY", "configured");
  vi.stubEnv("MONGODB_URI", "configured");
  vi.stubEnv("APP_URL", "https://convocab.test");
  vi.stubEnv("GEMINI_API_KEY", "configured");
  vi.stubEnv("GEMINI_MODEL", "test-model");
  saved = ["a", "b"].map((id) => ({
    _id: id,
    id,
    userId: "user-a",
    text: "茶",
    pinyin: "chá",
    meaning: "tea",
    context: "茶".repeat(400),
    lessonId: "sample",
    bankId: "bank-a",
    start: 0,
    createdAt: "2026-10-01",
  }));
  saved[1].registers = ["formal"];
  mocks.auth.mockResolvedValue({ userId: "user-a" });
  mocks.find.mockImplementation((q) => ({
    toArray: async () =>
      structuredClone(
        saved.filter(
          (word) => word.userId === q.userId && q.id.$in.includes(word.id),
        ),
      ),
  }));
  mocks.update.mockImplementation(async (q, update) => {
    const word = saved.find(
      (word) => word.id === q.id && word.userId === q.userId,
    );
    if (
      !word ||
      ["text", "meaning", "context", "registers", "domains"].some(
        (key) =>
          JSON.stringify((word as any)[key]) !==
          JSON.stringify(q[key]?.$exists === false ? undefined : q[key]),
      )
    )
      return null;
    Object.assign(word, update.$set);
    return word;
  });
  mocks.collections.mockResolvedValue({
    words: { find: mocks.find, findOneAndUpdate: mocks.update },
  });
  mocks.usage.mockResolvedValue({ count: 1 });
  mocks.database.mockResolvedValue({
    collection: () => ({ findOneAndUpdate: mocks.usage }),
  });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(provider()));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("generates one batch, bounds context, fills missing groups, and preserves existing labels and word data", async () => {
  const result = await generateWordUsage("user-a", { wordIds: ["a", "b"] });
  expect(fetch).toHaveBeenCalledTimes(1);
  const payload = JSON.parse((fetch as any).mock.calls[0][1].body);
  const vocabulary = JSON.parse(payload.contents[0].parts[0].text).vocabulary;
  expect(vocabulary[0].context).toHaveLength(300);
  expect(vocabulary[0]).not.toHaveProperty("userId");
  expect(result.words[0]).toMatchObject({
    registers: ["casual"],
    domains: ["everyday"],
    meaning: "tea",
    pinyin: "chá",
  });
  expect(result.words[1]).toMatchObject({
    registers: ["formal"],
    domains: ["travel"],
  });
  expect(result.words[0]).not.toHaveProperty("userId");
  await generateWordUsage("user-a", { wordIds: ["a", "b"] });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(mocks.usage).toHaveBeenCalledTimes(1);
});
it("skips a word edited while the provider is running", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async () => {
      saved[0].meaning = "edited by user";
      return provider();
    }),
  );
  const result = await generateWordUsage("user-a", { wordIds: ["a", "b"] });
  expect(result.skipped).toBe(1);
  expect(saved[0].registers).toBeUndefined();
  expect(saved[0].meaning).toBe("edited by user");
});
it("does not send unowned or missing words to Gemini", async () => {
  saved[0].userId = "user-b";
  await expect(
    generateWordUsage("user-a", { wordIds: ["a", "b"] }),
  ).rejects.toMatchObject({ status: 404 });
  expect(fetch).not.toHaveBeenCalled();
  expect(mocks.usage).not.toHaveBeenCalled();
});
it.each([[], Array(21).fill("a"), ["a", "a"]])(
  "rejects empty, oversized, or repeated selections",
  async (wordIds) => {
    await expect(generateWordUsage("user-a", { wordIds })).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  },
);
it.each([
  suggestions.slice(0, 1),
  [suggestions[0], suggestions[0]],
  [{ ...suggestions[0], id: "other" }, suggestions[1]],
  [{ ...suggestions[0], registers: ["unknown-option"] }, suggestions[1]],
])("validates the complete batch before changing any labels", async (items) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(provider(items)));
  await expect(
    generateWordUsage("user-a", { wordIds: ["a", "b"] }),
  ).rejects.toMatchObject({ status: 502 });
  expect(mocks.update).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledTimes(1);
});
it("rejects truncated responses and provider errors without automatic retries", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(provider(suggestions, "MAX_TOKENS")),
  );
  await expect(
    generateWordUsage("user-a", { wordIds: ["a", "b"] }),
  ).rejects.toMatchObject({ status: 502 });
  expect(mocks.update).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledTimes(1);
});
it("enforces the batch quota before contacting Gemini", async () => {
  mocks.usage.mockResolvedValue({ count: 11 });
  await expect(
    generateWordUsage("user-a", { wordIds: ["a"] }),
  ).rejects.toMatchObject({ status: 429 });
  expect(fetch).not.toHaveBeenCalled();
});
it("protects the endpoint from anonymous and cross-origin requests", async () => {
  const request = (origin: string) =>
    new Request("https://convocab.test/api/word-usage", {
      method: "POST",
      headers: { origin },
      body: JSON.stringify({ wordIds: ["a"] }),
    });
  expect((await POST(request("https://other.test"))).status).toBe(403);
  mocks.auth.mockResolvedValue({ userId: null });
  expect((await POST(request("https://convocab.test"))).status).toBe(401);
  expect(fetch).not.toHaveBeenCalled();
});
