import { beforeEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  user: "user-a" as string | null,
  words: [] as any[],
  limited: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ userId: state.user }),
}));
vi.mock("../src/lib/config", () => ({ features: () => ({ cloud: true }) }));
vi.mock("../src/lib/db", () => {
  const matches = (doc: any, filter: any) =>
    Object.entries(filter).every(([k, v]) => doc[k] === v);
  return {
    collections: async () => ({
      banks: {
        findOne: async (filter: any) =>
          matches({ id: "bank-a", userId: "user-a" }, filter)
            ? { id: "bank-a" }
            : null,
      },
      words: {
        findOne: async (filter: any) =>
          state.words.find((w) => matches(w, filter)) || null,
        updateOne: async (filter: any, update: any) => {
          if (state.words.some((w) => matches(w, filter)))
            return { upsertedCount: 0 };
          state.words.push(update.$setOnInsert);
          return { upsertedCount: 1 };
        },
      },
    }),
    publicDoc: ({ _id, userId, ...rest }: any) => rest,
    database: async () => ({
      collection: () => ({ findOneAndUpdate: state.limited }),
    }),
  };
});
import { POST } from "../src/app/api/word-import/route";
const item = {
  accountId: "user-a",
  bankId: "bank-a",
  word: {
    text: "茶",
    pinyin: "chá",
    meaning: "tea",
    context: "一杯茶",
    registers: ["neutral"],
    domains: ["everyday", "travel"],
  },
};
const request = (body: unknown = item, origin = "https://convocab.test") =>
  new Request("https://convocab.test/api/word-import", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  state.user = "user-a";
  state.words = [];
  state.limited.mockReset().mockResolvedValue({ count: 1 });
  vi.stubEnv("APP_URL", "https://convocab.test");
});
it("imports without source access and retries without duplicates or extra save allowance", async () => {
  const response = await POST(request());
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    added: true,
    word: { ...item.word, lessonId: "text-import", start: 0 },
  });
  state.words[0].pinyin = "edited";
  state.limited.mockClear();
  const repeated = await POST(request());
  expect(await repeated.json()).toMatchObject({
    added: false,
    word: { pinyin: "edited" },
  });
  expect(state.words).toHaveLength(1);
  expect(state.limited).not.toHaveBeenCalled();
});
it("rejects unauthenticated, cross-origin, switched-account and other-owner banks", async () => {
  expect((await POST(request(item, "https://other.test"))).status).toBe(403);
  state.user = null;
  expect((await POST(request())).status).toBe(401);
  state.user = "user-b";
  expect((await POST(request())).status).toBe(409);
  expect((await POST(request({ ...item, accountId: "user-b" }))).status).toBe(
    404,
  );
  expect(state.words).toHaveLength(0);
});
it("enforces save limits and rejects forged source fields", async () => {
  expect(
    (
      await POST(
        request({ ...item, word: { ...item.word, lessonId: "private" } }),
      )
    ).status,
  ).toBe(400);
  state.limited.mockResolvedValue({ count: 301 });
  expect((await POST(request())).status).toBe(429);
  expect(state.words).toHaveLength(0);
});

