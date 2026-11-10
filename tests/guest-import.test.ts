import { beforeEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  user: "user-a" as string | null,
  banks: [] as any[],
  words: [] as any[],
  fail: false,
  limited: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ userId: state.user }),
}));
vi.mock("../src/lib/config", () => ({ features: () => ({ cloud: true }) }));
vi.mock("../src/lib/db", () => {
  const matches = (doc: any, filter: any) =>
    Object.entries(filter).every(([k, v]) => doc[k] === v);
  const collection = (key: "banks" | "words") => ({
    findOne: async (filter: any) =>
      state[key].find((doc) => matches(doc, filter)) || null,
    updateOne: async (filter: any, update: any) => {
      if (key === "words" && state.fail) throw new Error("interrupted write");
      if (!state[key].some((doc) => matches(doc, filter)))
        state[key].push(update.$setOnInsert);
    },
  });
  return {
    collections: async () => ({
      banks: collection("banks"),
      words: collection("words"),
    }),
    publicDoc: ({ _id, userId, ...rest }: any) => rest,
    database: async () => ({
      collection: () => ({ findOneAndUpdate: state.limited }),
    }),
  };
});
import { POST } from "../src/app/api/guest-import/route";
import { guestImportItems, importReceiptKey } from "../src/lib/guest-import";
const item = {
  bankName: "Travel",
  word: {
    text: "茶",
    pinyin: "chá",
    meaning: "tea",
    context: "一杯茶",
    registers: ["neutral"],
    domains: ["everyday"],
  },
};
function request(
  body: unknown = { ...item, accountId: "user-a" },
  origin = "https://convocab.test",
) {
  return new Request("https://convocab.test/api/guest-import", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
beforeEach(() => {
  state.user = "user-a";
  state.banks = [];
  state.words = [];
  state.fail = false;
  state.limited.mockReset().mockResolvedValue({ count: 1 });
  vi.stubEnv("APP_URL", "https://convocab.test");
});
it("imports guest words for a new account and preserves meaning, context, labels and bank", async () => {
  const response = await POST(request());
  expect(response.status).toBe(200);
  const result = await response.json();
  expect(result.bank.name).toBe("Travel");
  expect(result.word).toMatchObject({
    ...item.word,
    lessonId: "guest-import",
    start: 0,
  });
  expect(result.word).not.toHaveProperty("userId");
  expect(state.words[0].userId).toBe("user-a");
});
it("merges with existing banks and skips duplicate words without replacing edits or spending more quota", async () => {
  await POST(request());
  state.words[0].pinyin = "existing edited pinyin";
  state.limited.mockClear();
  await Promise.all([POST(request()), POST(request())]);
  expect(state.banks).toHaveLength(1);
  expect(state.words).toHaveLength(1);
  expect(state.words[0].pinyin).toBe("existing edited pinyin");
  expect(state.limited).not.toHaveBeenCalled();
});
it("retries a partially completed import without duplicating its bank", async () => {
  state.fail = true;
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  expect((await POST(request())).status).toBe(500);
  state.fail = false;
  expect((await POST(request())).status).toBe(200);
  expect(state.banks).toHaveLength(1);
  expect(state.words).toHaveLength(1);
  log.mockRestore();
});
it("rejects guest, cross-origin and changed-account requests", async () => {
  expect((await POST(request(undefined, "https://other.test"))).status).toBe(
    403,
  );
  state.user = null;
  expect((await POST(request())).status).toBe(401);
  state.user = "user-b";
  expect((await POST(request())).status).toBe(409);
  expect(state.words).toHaveLength(0);
});
it("isolates imports between accounts even with matching guest vocabulary", async () => {
  await POST(request());
  state.user = "user-b";
  await POST(request({ ...item, accountId: "user-b" }));
  expect(state.words).toHaveLength(2);
  expect(state.words[0].bankId).not.toBe(state.words[1].bankId);
  expect(importReceiptKey("user-a")).not.toBe(importReceiptKey("user-b"));
});
it("enforces the normal save cap and never silently imports a partial word", async () => {
  state.banks.push({ _id: "b", id: "b", userId: "user-a", name: "Travel" });
  state.limited.mockResolvedValue({ count: 301 });
  const response = await POST(request());
  expect(response.status).toBe(429);
  expect((await response.json()).error).toContain("word saving");
  expect(state.words).toHaveLength(0);
});
it.each([
  { ...item, userId: "another-owner" },
  { ...item, word: { ...item.word, lessonId: "private-recording" } },
  { ...item, word: { ...item.word, text: "字".repeat(301) } },
])(
  "rejects untrusted owner/source fields and oversized content",
  async (input) => {
    expect(
      (await POST(request({ ...input, accountId: "user-a" }))).status,
    ).toBe(400);
    expect(state.words).toHaveLength(0);
  },
);
it("extracts only guest vocabulary and leaves the serialized browser copy unchanged", () => {
  const raw = JSON.stringify({
    banks: [{ id: "b", name: "Travel" }],
    words: [
      {
        ...item.word,
        id: "w",
        bankId: "b",
        lessonId: "expired-guest-recording",
      },
    ],
    reviews: [{ id: "private-review" }],
  });
  expect(guestImportItems(raw)).toEqual([item]);
  expect(raw).toContain("expired-guest-recording");
  expect(() => guestImportItems('{"words":null}')).toThrow("browser copy");
});
