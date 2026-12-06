import { beforeEach, describe, it, expect, vi } from "vitest";
import { MongoServerError } from "mongodb";
import { createGuestToken, GUEST_COOKIE } from "../src/lib/guest-token";
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  database: vi.fn(),
  collections: vi.fn(),
  generate: vi.fn(),
  wordFind: vi.fn(),
  usage: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/lib/db", () => ({
  database: mocks.database,
  collections: mocks.collections,
}));
vi.mock("@/lib/custom-lesson-provider", () => ({
  generateCustomContent: mocks.generate,
}));
import {
  createCustomLesson,
  getCustomLesson,
  listCustomLessons,
  type CustomLessonDoc,
} from "../src/lib/custom-lessons";
import { GET, POST } from "../src/app/api/custom-lessons/route";
import { GET as detail } from "../src/app/api/custom-lessons/[id]/route";
import { customLessonRequest } from "../src/lib/custom-lesson";
const words = ["茶", "咖啡", "牛奶", "糖", "水"].map((text, i) => ({
  id: `word-${i}`,
  text,
  pinyin: `pinyin-${i}`,
  meaning: `meaning-${i}`,
  context: "原始對話".repeat(100),
  registers: ["casual" as const],
  domains: ["everyday" as const],
  userId: "user-a",
}));
const input = { wordIds: words.map((word) => word.id) };
const content = {
  title: "At the café",
  introduction: "Order a drink with a friend.",
  lines: words.map((word) => ({
    wordId: word.id,
    text: `我想喝${word.text}。`,
    pinyin: "wǒ xiǎng hē",
    meaning: "An example.",
  })),
};
const request = (body: unknown, origin = "https://convocab.test") =>
  new Request("https://convocab.test/api/custom-lessons", {
    method: "POST",
    headers: { origin },
    body: JSON.stringify(body),
  });
describe("saved custom lessons", () => {
  let docs: Map<string, CustomLessonDoc>;
  let saved: typeof words;
  beforeEach(() => {
    Object.assign(process.env, {
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "configured",
      CLERK_SECRET_KEY: "configured",
      MONGODB_URI: "configured",
      APP_URL: "https://convocab.test",
      GEMINI_API_KEY: "configured",
      GEMINI_MODEL: "test-model",
    });
    docs = new Map();
    saved = structuredClone(words);
    mocks.auth.mockResolvedValue({ userId: "user-a" });
    mocks.generate.mockResolvedValue(structuredClone(content));
    mocks.wordFind.mockImplementation((query) => ({
      toArray: async () =>
        saved.filter(
          (word) =>
            word.userId === query.userId && query.id.$in.includes(word.id),
        ),
    }));
    mocks.collections.mockResolvedValue({ words: { find: mocks.wordFind } });
    mocks.usage.mockResolvedValue({ count: 1 });
    const matches = (doc: CustomLessonDoc | undefined, q: any) =>
      doc &&
      doc.userId === q.userId &&
      (!q.attempt || q.attempt === doc.attempt) &&
      (!q.status || q.status === doc.status) &&
      (!q.$or ||
        doc.status === "failed" ||
        (doc.status === "generating" &&
          doc.startedAt <= q.$or[1].startedAt.$lte));
    const update = (q: any, u: any, options: any) => {
      const old = docs.get(q._id);
      if (!matches(old, q)) {
        if (!options?.upsert) return null;
        if (old)
          throw new MongoServerError({ code: 11000, message: "duplicate" });
      }
      const next = {
        ...old,
        ...(!old ? u.$setOnInsert : {}),
        ...u.$set,
        _id: q._id,
      } as CustomLessonDoc;
      for (const key of Object.keys(u.$unset || {})) delete (next as any)[key];
      docs.set(q._id, next);
      return next;
    };
    mocks.database.mockResolvedValue({
      collection: (name: string) =>
        name === "usage"
          ? { findOneAndUpdate: mocks.usage }
          : {
              findOne: async (q: any) => {
                const doc = docs.get(q._id);
                return doc?.userId === q.userId ? doc : null;
              },
              updateOne: vi.fn(async (q, u, o) => {
                update(q, u, o);
                return { matchedCount: 1 };
              }),
              findOneAndUpdate: vi.fn(async (q, u, o) => update(q, u, o)),
              find: (q: any) => ({
                sort: () => ({
                  limit: (limit: number) => ({
                    toArray: async () =>
                      [...docs.values()]
                        .filter((doc) => doc.userId === q.userId)
                        .slice(0, limit),
                  }),
                }),
              }),
            },
    });
  });
  it("generates once, persists content, and reuses reordered selections without quota", async () => {
    const first = await createCustomLesson("user-a", input);
    const second = await createCustomLesson("user-a", {
      wordIds: [...input.wordIds].reverse(),
    });
    expect(second).toEqual(first);
    expect(first.status).toBe("ready");
    expect(first.content).toEqual(content);
    expect(mocks.generate).toHaveBeenCalledTimes(1);
    expect(mocks.usage).toHaveBeenCalledTimes(3);
    expect(first).not.toHaveProperty("userId");
    expect(first).not.toHaveProperty("attempt");
    delete process.env.GEMINI_API_KEY;
    expect(await createCustomLesson("user-a", input)).toEqual(first);
    saved = [];
    expect(await getCustomLesson("user-a", first.id)).toEqual(first);
    expect(mocks.generate).toHaveBeenCalledTimes(1);
  });
  it("accepts bounded guest vocabulary, isolates the lesson and expires it with the guest session", async () => {
    const expires = Date.now() + 3600000;
    const guest = `guest-fixture-${expires}`;
    const guestWords = words.map(
      ({ id, text, pinyin, meaning, context, registers, domains }) => ({
        id,
        text,
        pinyin,
        meaning,
        context: context.slice(0, 240),
        registers,
        domains,
      }),
    );
    const lesson = await createCustomLesson(guest, { ...input, guestWords });
    expect(lesson.status).toBe("ready");
    expect(mocks.wordFind).not.toHaveBeenCalled();
    expect([...docs.values()][0].expiresAt).toEqual(new Date(expires));
    await expect(
      getCustomLesson("guest-other", lesson.id),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      createCustomLesson("user-a", { ...input, guestWords }),
    ).rejects.toThrow();
    await expect(
      createCustomLesson(guest, { ...input, guestWords: guestWords.slice(1) }),
    ).rejects.toThrow();
    [...docs.values()][0].expiresAt = new Date(Date.now() - 1);
    await expect(getCustomLesson(guest, lesson.id)).rejects.toMatchObject({
      status: 404,
    });
  });
  it("allows guest generation only with a valid signed guest cookie", async () => {
    process.env.MEDIA_SIGNING_SECRET = "s".repeat(40);
    process.env.CRON_SECRET = "c".repeat(40);
    mocks.auth.mockResolvedValue({ userId: null });
    const guestWords = words.map(({ id, text, pinyin, meaning, context }) => ({
      id,
      text,
      pinyin,
      meaning,
      context: context.slice(0, 240),
    }));
    const token = createGuestToken(process.env.MEDIA_SIGNING_SECRET);
    const body = { ...input, guestWords };
    const unsigned = await POST(request(body));
    expect(unsigned.status).toBe(401);
    const signed = request(body);
    signed.headers.set("cookie", `${GUEST_COOKIE}=${token}`);
    expect((await POST(signed)).status).toBe(200);
    expect([...docs.values()][0].userId).toBe(token.split(".")[0]);
  });
  it("preserves the old snapshot when a word changes and generates for the new selection", async () => {
    const first = await createCustomLesson("user-a", input);
    saved[0].meaning = "updated meaning";
    const second = await createCustomLesson("user-a", input);
    expect(second.id).not.toBe(first.id);
    expect((await getCustomLesson("user-a", first.id)).words[0].meaning).toBe(
      "meaning-0",
    );
    expect(second.words[0].meaning).toBe("updated meaning");
  });
  it("saves settings and bounded context, reuses matching settings, and separates different settings", async () => {
    const options = {
      situation: " Ordering lunch ",
      difficulty: "intermediate",
      speechStyle: "formal",
      includeSourceContext: true,
    };
    const first = await createCustomLesson("user-a", { ...input, options });
    expect(first.options).toEqual({
      ...options,
      region: "match-vocabulary",
      situation: "Ordering lunch",
    });
    expect(first.words[0].sourceContext).toHaveLength(240);
    expect(first.words[0].registers).toEqual(["casual"]);
    expect(mocks.generate).toHaveBeenCalledWith(first.words, first.options);
    expect(
      (
        await createCustomLesson("user-a", {
          ...input,
          options: { ...options, situation: "Ordering lunch" },
        })
      ).id,
    ).toBe(first.id);
    for (const change of [
      { situation: "University lecture" },
      { difficulty: "advanced" },
      { speechStyle: "casual" },
      { includeSourceContext: false },
    ]) {
      const other = await createCustomLesson("user-a", {
        ...input,
        options: { ...options, ...change },
      });
      expect(other.id).not.toBe(first.id);
    }
    expect(mocks.generate).toHaveBeenCalledTimes(5);
    const last = mocks.generate.mock.calls.at(-1)!;
    expect(last[0].every((word: any) => !word.sourceContext)).toBe(true);
    expect((await getCustomLesson("user-a", first.id)).options).toEqual(
      first.options,
    );
    expect((await listCustomLessons("user-a", null)).items[0].options).toEqual(
      first.options,
    );
  });
  it("changes the cache for edited labels or included context, but ignores excluded context", async () => {
    const first = await createCustomLesson("user-a", input);
    saved[0].registers = [];
    const changed = await createCustomLesson("user-a", input);
    expect(changed.id).not.toBe(first.id);
    const noContext = { ...input, options: { includeSourceContext: false } };
    const before = await createCustomLesson("user-a", noContext);
    saved[0].context = "changed context";
    expect((await createCustomLesson("user-a", noContext)).id).toBe(before.id);
    expect((await createCustomLesson("user-a", input)).id).not.toBe(changed.id);
  });
  it.each([
    { situation: "x".repeat(241) },
    { difficulty: "expert" },
    { speechStyle: "academic" },
    { includeSourceContext: "yes" },
    { region: "Taiwan" },
  ])(
    "rejects invalid lesson settings before consuming quota: %j",
    async (options) => {
      await expect(
        createCustomLesson("user-a", { ...input, options }),
      ).rejects.toThrow();
      expect(mocks.generate).not.toHaveBeenCalled();
      expect(mocks.usage).not.toHaveBeenCalled();
    },
  );
  it("isolates lesson detail and lists by owner", async () => {
    const first = await createCustomLesson("user-a", input);
    await expect(getCustomLesson("user-b", first.id)).rejects.toMatchObject({
      status: 404,
    });
    expect((await listCustomLessons("user-b", null)).items).toEqual([]);
    const page = await listCustomLessons("user-a", null);
    expect(page.items).toHaveLength(1);
    expect(page.items[0]).not.toHaveProperty("content");
    expect(page.items[0]).not.toHaveProperty("words");
  });
  it("rejects missing or unowned words before generating", async () => {
    saved[0].userId = "user-b";
    await expect(createCustomLesson("user-a", input)).rejects.toMatchObject({
      status: 400,
    });
    expect(mocks.generate).not.toHaveBeenCalled();
    expect(mocks.usage).not.toHaveBeenCalled();
  });
  it("rejects duplicate Chinese entries from different banks", async () => {
    saved[1].text = saved[0].text;
    await expect(createCustomLesson("user-a", input)).rejects.toMatchObject({
      status: 400,
    });
    expect(mocks.generate).not.toHaveBeenCalled();
  });
  it("shares in-flight generation without issuing another provider request", async () => {
    let finish!: (value: typeof content) => void;
    mocks.generate.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const first = createCustomLesson("user-a", input);
    await vi.waitFor(() => expect(mocks.generate).toHaveBeenCalledTimes(1));
    const pending = await createCustomLesson("user-a", input);
    expect(pending.status).toBe("generating");
    expect(mocks.usage).toHaveBeenCalledTimes(3);
    finish(content);
    await first;
    expect((await getCustomLesson("user-a", pending.id)).status).toBe("ready");
  });
  it("prevents an old generation from overwriting an explicitly retried attempt", async () => {
    let finish!: (value: typeof content) => void;
    mocks.generate.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const first = createCustomLesson("user-a", input).catch((error) => error);
    await vi.waitFor(() => expect(mocks.generate).toHaveBeenCalledTimes(1));
    const doc = [...docs.values()][0];
    doc.startedAt = new Date(Date.now() - 121000);
    expect((await getCustomLesson("user-a", doc.id)).status).toBe("failed");
    const retried = await createCustomLesson("user-a", input);
    finish({ ...content, title: "Old result" });
    expect(await first).toMatchObject({ status: 409 });
    expect((await getCustomLesson("user-a", doc.id)).content).toEqual(
      retried.content,
    );
  });
  it("enforces quota before Gemini and does not retry automatically", async () => {
    mocks.usage.mockResolvedValue({ count: 6 });
    await expect(createCustomLesson("user-a", input)).rejects.toMatchObject({
      status: 429,
    });
    expect(mocks.generate).not.toHaveBeenCalled();
    expect([...docs.values()][0].status).toBe("failed");
  });
  it("records a sanitized failure, then allows an explicit retry", async () => {
    mocks.generate.mockRejectedValueOnce(new Error("private provider payload"));
    await expect(createCustomLesson("user-a", input)).rejects.toThrow();
    const failed = [...docs.values()][0];
    expect(failed.status).toBe("failed");
    expect(failed.error).not.toContain("private");
    expect(mocks.generate).toHaveBeenCalledTimes(1);
    expect((await createCustomLesson("user-a", input)).status).toBe("ready");
    expect(mocks.generate).toHaveBeenCalledTimes(2);
  });
  it("rejects bad request sizes, repeated IDs, and client-supplied content", () => {
    for (const body of [
      { wordIds: input.wordIds.slice(0, 4) },
      { wordIds: Array.from({ length: 11 }, (_, i) => String(i)) },
      { wordIds: Array(5).fill("same") },
      { ...input, content },
      { ...input, userId: "other" },
    ])
      expect(customLessonRequest.safeParse(body).success).toBe(false);
  });
  it("protects routes from anonymous users and cross-origin generation", async () => {
    expect((await POST(request(input, "https://other.test"))).status).toBe(403);
    mocks.auth.mockResolvedValue({ userId: null });
    expect((await POST(request(input))).status).toBe(401);
    expect(
      (await GET(new Request("https://convocab.test/api/custom-lessons")))
        .status,
    ).toBe(401);
    expect(
      (
        await detail(new Request("https://convocab.test"), {
          params: Promise.resolve({ id: "test" }),
        })
      ).status,
    ).toBe(401);
    expect(mocks.generate).not.toHaveBeenCalled();
    expect(mocks.database).not.toHaveBeenCalled();
  });
  it("returns owner-scoped cached JSON through routes without generating", async () => {
    const first = await POST(request(input));
    const lesson = await first.json();
    const read = await detail(new Request("https://convocab.test"), {
      params: Promise.resolve({ id: lesson.id }),
    });
    expect(read.headers.get("cache-control")).toBe("private, no-store");
    expect((await read.json()).content).toEqual(content);
    expect(mocks.generate).toHaveBeenCalledTimes(1);
  });
  it("rejects invalid pagination rather than accepting query operators", async () => {
    await expect(
      listCustomLessons("user-a", '{"$ne":null}'),
    ).rejects.toMatchObject({ status: 400 });
  });
});

