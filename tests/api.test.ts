import { beforeEach, describe, it, expect, vi } from "vitest";
import { MongoServerError } from "mongodb";
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  collections: vi.fn(),
  database: vi.fn(),
  translate: vi.fn(),
  importYoutube: vi.fn(),
  speech: vi.fn(),
  deleteBlob: vi.fn(),
}));
vi.mock("@/lib/providers", () => ({
  translate: mocks.translate,
  speech: mocks.speech,
  transcriptResult: vi.fn(),
}));
vi.mock("@/lib/youtube-lessons", () => ({
  importYouTubeLesson: mocks.importYoutube,
}));
vi.mock("@vercel/blob", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@vercel/blob")>()),
  del: mocks.deleteBlob,
  head: vi.fn(),
  get: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/lib/db", () => ({
  collections: mocks.collections,
  database: mocks.database,
  publicDoc: (doc: Record<string, unknown>) => {
    const { _id, userId, ...rest } = doc;
    return rest;
  },
  publicLesson: (doc: unknown) => doc,
}));
import { POST, DELETE, GET, PATCH } from "../src/app/api/[...path]/route";
const context = (...path: string[]) => ({ params: Promise.resolve({ path }) });
const request = (body: object, origin = "https://convocab.test") =>
  new Request("https://convocab.test/api/words", {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify(body),
  });
describe("API ownership and retry contracts", () => {
  let words: {
    findOne: ReturnType<typeof vi.fn>;
    deleteOne: ReturnType<typeof vi.fn>;
    findOneAndUpdate: ReturnType<typeof vi.fn>;
  };
  let reviews: {
    updateOne: ReturnType<typeof vi.fn>;
    findOne: ReturnType<typeof vi.fn>;
  };
  beforeEach(() => {
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = "configured";
    process.env.CLERK_SECRET_KEY = "configured";
    process.env.MONGODB_URI = "configured";
    process.env.APP_URL = "https://convocab.test";
    mocks.auth.mockResolvedValue({ userId: "user-a" });
    words = {
      findOne: vi.fn(),
      deleteOne: vi.fn().mockResolvedValue({ deletedCount: 0 }),
      findOneAndUpdate: vi.fn(),
    };
    reviews = {
      updateOne: vi.fn().mockResolvedValue({}),
      findOne: vi.fn().mockResolvedValue({
        _id: "internal",
        userId: "user-a",
        id: "attempt",
        correct: true,
      }),
    };
    mocks.collections.mockResolvedValue({ words, reviews });
  });
  it("rejects anonymous access before touching the database", async () => {
    mocks.auth.mockResolvedValue({ userId: null });
    const response = await GET(
      new Request("https://convocab.test/api/library"),
      context("library"),
    );
    expect(response.status).toBe(401);
    expect(mocks.collections).not.toHaveBeenCalled();
  });
  it("ensures Everyday Mandarin exists before returning the account library", async () => {
    const bank = {
      _id: "existing-bank",
      id: "existing-bank",
      userId: "user-a",
      name: "Everyday Mandarin",
    };
    const banks = {
      updateOne: vi.fn().mockResolvedValue({}),
      find: vi.fn().mockReturnValue({ toArray: async () => [bank] }),
    };
    const list = {
      find: vi.fn().mockReturnValue({
        sort: () => ({ limit: () => ({ toArray: async () => [] }) }),
      }),
    };
    mocks.collections.mockResolvedValue({
      banks,
      words: list,
      lessons: list,
      reviews: list,
    });
    for (let i = 0; i < 2; i++) {
      const response = await GET(
        new Request("https://convocab.test/api/library"),
        context("library"),
      );
      expect(response.status).toBe(200);
      expect((await response.json()).banks).toEqual([
        { id: "existing-bank", name: "Everyday Mandarin" },
      ]);
    }
    expect(banks.updateOne).toHaveBeenCalledWith(
      { userId: "user-a", name: "Everyday Mandarin" },
      {
        $setOnInsert: {
          _id: "default-user-a",
          id: "default-user-a",
          userId: "user-a",
          name: "Everyday Mandarin",
        },
      },
      { upsert: true },
    );
  });
  it("loads up to 10,000 saved words for the signed-in account", async () => {
    const saved = Array.from({ length: 10001 }, (_, index) => ({
      id: `word-${index}`,
      userId: "user-a",
      text: `Word ${index}`,
    }));
    const wordList = {
      find: vi.fn().mockImplementation(({ userId }: { userId: string }) => ({
        sort: () => ({
          limit: (count: number) => ({
            toArray: async () =>
              saved.filter((word) => word.userId === userId).slice(0, count),
          }),
        }),
      })),
    };
    const empty = {
      find: () => ({
        sort: () => ({ limit: () => ({ toArray: async () => [] }) }),
      }),
    };
    mocks.collections.mockResolvedValue({
      banks: {
        updateOne: async () => ({}),
        find: () => ({ toArray: async () => [] }),
      },
      words: wordList,
      lessons: empty,
      reviews: empty,
    });
    const response = await GET(
      new Request("https://convocab.test/api/library"),
      context("library"),
    );
    expect(response.status).toBe(200);
    const library = await response.json();
    expect(library.words).toHaveLength(10000);
    expect(library.words.at(-1).id).toBe("word-9999");
    expect(wordList.find).toHaveBeenCalledWith({ userId: "user-a" });
  });
  it("imports YouTube captions for the signed-in owner without audio services", async () => {
    delete process.env.ASSEMBLYAI_API_KEY;
    delete process.env.BLOB_READ_WRITE_TOKEN;
    mocks.importYoutube.mockResolvedValue({ id: "youtube-a", status: "ready" });
    const body = { url: "https://youtu.be/abcdefghijk" };
    const response = await POST(request(body), context("youtube"));
    expect(response.status).toBe(200);
    expect(mocks.importYoutube).toHaveBeenCalledWith("user-a", body);
    expect(mocks.speech).not.toHaveBeenCalled();
  });
  it("rejects anonymous and cross-origin YouTube imports", async () => {
    expect(
      (await POST(request({}, "https://attacker.test"), context("youtube")))
        .status,
    ).toBe(403);
    mocks.auth.mockResolvedValue({ userId: null });
    expect((await POST(request({}), context("youtube"))).status).toBe(401);
    expect(mocks.importYoutube).not.toHaveBeenCalled();
  });
  it("deletes an owned YouTube lesson without calling Blob or AssemblyAI", async () => {
    const lessons = {
      findOne: vi.fn().mockResolvedValue({
        id: "youtube-a",
        source: "youtube",
        status: "ready",
      }),
      deleteOne: vi.fn(),
    };
    mocks.collections.mockResolvedValue({ lessons });
    const response = await DELETE(
      new Request("https://convocab.test/api/lessons/youtube-a", {
        method: "DELETE",
        headers: { origin: "https://convocab.test" },
      }),
      context("lessons", "youtube-a"),
    );
    expect(response.status).toBe(200);
    expect(lessons.deleteOne).toHaveBeenCalledWith({
      id: "youtube-a",
      userId: "user-a",
    });
    expect(mocks.deleteBlob).not.toHaveBeenCalled();
    expect(mocks.speech).not.toHaveBeenCalled();
  });
  it("does not allow a YouTube lesson to start audio transcription", async () => {
    mocks.collections.mockResolvedValue({
      lessons: {
        findOne: vi.fn().mockResolvedValue({
          id: "youtube-a",
          source: "youtube",
          status: "ready",
        }),
      },
    });
    expect(
      (await POST(request({}), context("lessons", "youtube-a", "start")))
        .status,
    ).toBe(400);
    expect(mocks.speech).not.toHaveBeenCalled();
  });
  it("renames only an owned lesson and preserves its transcript", async () => {
    const lesson = {
      id: "lesson-a",
      title: "Old title",
      segments: [{ text: "你好" }],
    };
    const lessons = {
      findOne: vi.fn().mockResolvedValue(lesson),
      findOneAndUpdate: vi
        .fn()
        .mockResolvedValue({ ...lesson, title: "New title" }),
    };
    mocks.collections.mockResolvedValue({ lessons });
    const response = await PATCH(
      new Request("https://convocab.test/api/lessons/lesson-a", {
        method: "PATCH",
        headers: {
          origin: "https://convocab.test",
          "content-type": "application/json",
        },
        body: JSON.stringify({ title: "  New title  " }),
      }),
      context("lessons", "lesson-a"),
    );
    expect(response.status).toBe(200);
    expect(lessons.findOne).toHaveBeenCalledWith({
      id: "lesson-a",
      userId: "user-a",
    });
    expect(lessons.findOneAndUpdate).toHaveBeenCalledWith(
      { id: "lesson-a", userId: "user-a" },
      { $set: { title: "New title" } },
      { returnDocument: "after" },
    );
    expect(await response.json()).toMatchObject({
      title: "New title",
      segments: lesson.segments,
    });
  });
  it.each([
    { title: "  " },
    { title: "x".repeat(181) },
    { title: "New", userId: "other" },
  ])("rejects invalid lesson title edits", async (body) => {
    const lessons = {
      findOne: vi.fn().mockResolvedValue({ id: "lesson-a" }),
      findOneAndUpdate: vi.fn(),
    };
    mocks.collections.mockResolvedValue({ lessons });
    const response = await PATCH(
      new Request("https://convocab.test/api/lessons/lesson-a", {
        method: "PATCH",
        headers: { origin: "https://convocab.test" },
        body: JSON.stringify(body),
      }),
      context("lessons", "lesson-a"),
    );
    expect(response.status).toBe(400);
    expect(lessons.findOneAndUpdate).not.toHaveBeenCalled();
  });
  it("cannot rename another user's lesson", async () => {
    const lessons = {
      findOne: vi.fn().mockResolvedValue(null),
      findOneAndUpdate: vi.fn(),
    };
    mocks.collections.mockResolvedValue({ lessons });
    const response = await PATCH(
      new Request("https://convocab.test/api/lessons/other", {
        method: "PATCH",
        headers: { origin: "https://convocab.test" },
        body: JSON.stringify({ title: "New" }),
      }),
      context("lessons", "other"),
    );
    expect(response.status).toBe(404);
    expect(lessons.findOne).toHaveBeenCalledWith({
      id: "other",
      userId: "user-a",
    });
    expect(lessons.findOneAndUpdate).not.toHaveBeenCalled();
  });
  it("logs DNS failure codes without exposing connection credentials", async () => {
    const secret = "mongodb+srv://user:secret@private.example/";
    mocks.collections.mockRejectedValueOnce(
      Object.assign(new Error(secret), {
        code: "ECONNREFUSED",
        syscall: "querySrv",
        hostname: secret,
      }),
    );
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await GET(
        new Request("https://convocab.test/api/library"),
        context("library"),
      );
      expect(response.status).toBe(500);
      expect(log).toHaveBeenCalledWith("Convocab request failed:", "Error", {
        code: "ECONNREFUSED",
        syscall: "querySrv",
      });
      expect(JSON.stringify(log.mock.calls)).not.toContain(secret);
      expect(await response.text()).not.toContain(secret);
    } finally {
      log.mockRestore();
    }
  });
  it("does not log arbitrary error codes or syscall values", async () => {
    mocks.collections.mockRejectedValueOnce(
      Object.assign(new Error("private payload"), {
        code: "private code",
        syscall: "private syscall",
      }),
    );
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await GET(
        new Request("https://convocab.test/api/library"),
        context("library"),
      );
      expect(log).toHaveBeenCalledWith("Convocab request failed:", "Error", {
        code: undefined,
        syscall: undefined,
      });
    } finally {
      log.mockRestore();
    }
  });
  it("rejects cross-origin mutations", async () => {
    const response = await POST(
      request({}, "https://attacker.test"),
      context("words"),
    );
    expect(response.status).toBe(403);
    expect(mocks.collections).not.toHaveBeenCalled();
  });
  it("translates and saves a multi-line selection with owner-scoped source checks", async () => {
    const segments = [
      { id: "a", text: "雖然今天下雨，", start: 2, end: 4, pinyin: "" },
      {
        id: "b",
        text: "但是我還是想去公園散步。",
        start: 4,
        end: 8,
        pinyin: "",
      },
    ];
    const selected = {
      text: "今天下雨，\n但是我還是想去公園",
      context: segments.map((s) => s.text).join("\n"),
      start: 2,
      lessonId: "lesson-a",
    };
    const translation = {
      meaning: "It is raining today, but I still want to go to the park.",
      pinyin: "jīn tiān xià yǔ",
      registers: ["casual", "neutral"],
      domains: ["everyday"],
    };
    const lessons = { findOne: vi.fn().mockResolvedValue({ segments }) };
    const banks = { findOne: vi.fn().mockResolvedValue({ id: "bank-a" }) };
    const savedWords = {
      updateOne: vi.fn().mockResolvedValue({}),
      findOne: vi
        .fn()
        .mockResolvedValue({ ...selected, ...translation, bankId: "bank-a" }),
    };
    mocks.collections.mockResolvedValue({ lessons, banks, words: savedWords });
    mocks.database.mockResolvedValue({
      collection: () => ({ findOneAndUpdate: async () => ({ count: 1 }) }),
    });
    mocks.translate.mockResolvedValue(translation);
    const lookup = await POST(request(selected), context("lookup"));
    expect(lookup.status).toBe(200);
    expect(mocks.translate).toHaveBeenCalledWith(
      selected.text,
      selected.context,
    );
    const save = await POST(
      request({ ...selected, ...translation, bankId: "bank-a" }),
      context("words"),
    );
    expect(save.status).toBe(200);
    expect(lessons.findOne).toHaveBeenCalledWith({
      id: "lesson-a",
      userId: "user-a",
    });
    expect(savedWords.updateOne.mock.calls[0][1].$setOnInsert).toMatchObject({
      ...selected,
      ...translation,
      userId: "user-a",
    });

    lessons.findOne.mockResolvedValue(null);
    const unowned = await POST(request(selected), context("lookup"));
    expect(unowned.status).toBe(400);
    expect(mocks.translate).toHaveBeenCalledTimes(1);
    const unownedSave = await POST(
      request({ ...selected, ...translation, bankId: "bank-a" }),
      context("words"),
    );
    expect(unownedSave.status).toBe(400);
    expect(savedWords.updateOne).toHaveBeenCalledTimes(1);
  });
  it("translates and saves chat selections only for participants and matching message text", async () => {
    const selected = {
      text: "你好",
      context: "你好！",
      start: 0,
      lessonId: "social:message-a",
    };
    const translation = { meaning: "Hello", pinyin: "nǐ hǎo" };
    const messages = { findOne: vi.fn().mockResolvedValue({ text: "你好！" }) };
    const savedWords = {
      updateOne: vi.fn(),
      findOne: vi.fn().mockResolvedValue({ ...selected, ...translation }),
    };
    mocks.collections.mockResolvedValue({
      lessons: { findOne: vi.fn() },
      banks: { findOne: vi.fn().mockResolvedValue({ id: "bank-a" }) },
      words: savedWords,
    });
    mocks.database.mockResolvedValue({
      collection: (name: string) =>
        name === "socialMessages"
          ? messages
          : { findOneAndUpdate: async () => ({ count: 1 }) },
    });
    mocks.translate.mockResolvedValue(translation);
    expect((await POST(request(selected), context("lookup"))).status).toBe(200);
    expect(messages.findOne).toHaveBeenCalledWith({
      id: "message-a",
      participants: "user-a",
      word: { $exists: false },
    });
    expect(
      (
        await POST(
          request({ ...selected, ...translation, bankId: "bank-a" }),
          context("words"),
        )
      ).status,
    ).toBe(200);
    expect(
      (await POST(request({ ...selected, text: "別的" }), context("lookup")))
        .status,
    ).toBe(400);
    messages.findOne.mockResolvedValue(null);
    expect((await POST(request(selected), context("lookup"))).status).toBe(400);
    expect(
      (
        await POST(
          request({ ...selected, ...translation, bankId: "bank-a" }),
          context("words"),
        )
      ).status,
    ).toBe(400);
    expect(mocks.translate).toHaveBeenCalledTimes(1);
    expect(savedWords.updateOne).toHaveBeenCalledTimes(1);
  });
  it("scopes deletion to the caller even when another item ID is supplied", async () => {
    const response = await DELETE(
      new Request("https://convocab.test/api/words/another-users-word", {
        method: "DELETE",
        headers: { origin: "https://convocab.test" },
      }),
      context("words", "another-users-word"),
    );
    expect(response.status).toBe(200);
    expect(words.deleteOne).toHaveBeenCalledWith({
      id: "another-users-word",
      userId: "user-a",
    });
  });
  it("refuses a review for an unowned word", async () => {
    words.findOne.mockResolvedValue(null);
    const response = await POST(
      request({
        id: "bd015d64-e75b-4c36-a158-90b038a52a17",
        wordId: "other",
        correct: true,
      }),
      context("reviews"),
    );
    expect(response.status).toBe(404);
    expect(words.findOne).toHaveBeenCalledWith({
      id: "other",
      userId: "user-a",
    });
    expect(reviews.updateOne).not.toHaveBeenCalled();
  });
  const edited = { text: "茶", pinyin: "chá", meaning: "tea" };
  const editRequest = (body: object, origin = "https://convocab.test") =>
    new Request("https://convocab.test/api/words/word-a", {
      method: "PATCH",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify(body),
    });
  it("updates only editable fields of an owned entry, preserving provenance and identity", async () => {
    const original = {
      _id: "internal",
      userId: "user-a",
      id: "word-a",
      context: "原始句子",
      lessonId: "deleted-lesson",
      start: 12,
      createdAt: "2026-10-01",
      bankId: "bank-a",
    };
    words.findOneAndUpdate.mockResolvedValue({ ...original, ...edited });
    const response = await PATCH(
      editRequest({ ...edited, meaning: " tea " }),
      context("words", "word-a"),
    );
    expect(response.status).toBe(200);
    expect(words.findOneAndUpdate).toHaveBeenCalledWith(
      { id: "word-a", userId: "user-a" },
      { $set: edited },
      { returnDocument: "after" },
    );
    expect(await response.json()).toEqual({
      id: "word-a",
      context: original.context,
      lessonId: original.lessonId,
      start: 12,
      createdAt: original.createdAt,
      bankId: "bank-a",
      ...edited,
    });
  });
  it.each([
    { registers: ["casual", "neutral"], domains: ["everyday", "travel"] },
    { registers: [], domains: [] },
  ])("saves and clears usage labels on an owned word", async (labels) => {
    const changes = { ...edited, ...labels };
    words.findOneAndUpdate.mockResolvedValue({ id: "word-a", ...changes });
    const result = await PATCH(
      editRequest(changes),
      context("words", "word-a"),
    );
    expect(result.status).toBe(200);
    expect(words.findOneAndUpdate).toHaveBeenCalledWith(
      { id: "word-a", userId: "user-a" },
      { $set: changes },
      { returnDocument: "after" },
    );
    expect(await result.json()).toMatchObject(labels);
  });
  it("returns not found when editing an entry the user does not own", async () => {
    words.findOneAndUpdate.mockResolvedValue(null);
    const response = await PATCH(
      editRequest(edited),
      context("words", "word-a"),
    );
    expect(response.status).toBe(404);
    expect(words.findOneAndUpdate.mock.calls[0][0]).toEqual({
      id: "word-a",
      userId: "user-a",
    });
  });
  it("reports edit conflicts without exposing database error details", async () => {
    words.findOneAndUpdate.mockRejectedValue(
      new MongoServerError({
        code: 11000,
        message: "private database details",
      }),
    );
    const response = await PATCH(
      editRequest(edited),
      context("words", "word-a"),
    );
    expect(response.status).toBe(409);
    expect((await response.json()).error).toBe(
      "Another entry in this word bank already has that text and translation.",
    );
  });
  it.each([
    { ...edited, text: " " },
    { ...edited, pinyin: " " },
    { ...edited, meaning: " " },
    { ...edited, text: "字".repeat(301) },
    { ...edited, userId: "someone-else" },
    { ...edited, context: "rewritten source" },
    { ...edited, bankId: "" },
    { ...edited, bankId: "x".repeat(101) },
    { ...edited, registers: ["casual", "casual"] },
    { ...edited, registers: ["academic"] },
    { ...edited, domains: ["formal"] },
    { ...edited, domains: ["Taiwan"] },
    { ...edited, region: "Taiwan" },
  ])("rejects invalid edit fields before writing: %j", async (body) => {
    const response = await PATCH(editRequest(body), context("words", "word-a"));
    expect(response.status).toBe(400);
    expect(words.findOneAndUpdate).not.toHaveBeenCalled();
  });
  it("rejects anonymous and cross-origin edits", async () => {
    const crossOrigin = await PATCH(
      editRequest(edited, "https://attacker.test"),
      context("words", "word-a"),
    );
    expect(crossOrigin.status).toBe(403);
    mocks.auth.mockResolvedValue({ userId: null });
    const anonymous = await PATCH(
      editRequest(edited),
      context("words", "word-a"),
    );
    expect(anonymous.status).toBe(401);
    expect(words.findOneAndUpdate).not.toHaveBeenCalled();
  });
  it("moves an owned word into an owned bank without replacing its record", async () => {
    const banks = { findOne: vi.fn().mockResolvedValue({ id: "bank-b" }) };
    mocks.collections.mockResolvedValue({ words, reviews, banks });
    const changes = { ...edited, bankId: "bank-b" };
    words.findOneAndUpdate.mockResolvedValue({ id: "word-a", ...changes });
    const response = await PATCH(
      editRequest(changes),
      context("words", "word-a"),
    );
    expect(response.status).toBe(200);
    expect(banks.findOne).toHaveBeenCalledWith({
      id: "bank-b",
      userId: "user-a",
    });
    expect(words.findOneAndUpdate).toHaveBeenCalledWith(
      { id: "word-a", userId: "user-a" },
      { $set: changes },
      { returnDocument: "after" },
    );
    expect(await response.json()).toEqual({ id: "word-a", ...changes });
    expect(reviews.updateOne).not.toHaveBeenCalled();
  });
  it("rejects a missing or unowned destination bank before changing the word", async () => {
    const banks = { findOne: vi.fn().mockResolvedValue(null) };
    mocks.collections.mockResolvedValue({ words, reviews, banks });
    const response = await PATCH(
      editRequest({ ...edited, bankId: "other-bank" }),
      context("words", "word-a"),
    );
    expect(response.status).toBe(404);
    expect(banks.findOne).toHaveBeenCalledWith({
      id: "other-bank",
      userId: "user-a",
    });
    expect(words.findOneAndUpdate).not.toHaveBeenCalled();
  });
  it("reports a destination duplicate without deleting or merging either word", async () => {
    const banks = { findOne: vi.fn().mockResolvedValue({ id: "bank-b" }) };
    mocks.collections.mockResolvedValue({ words, reviews, banks });
    words.findOneAndUpdate.mockRejectedValue(
      new MongoServerError({ code: 11000, message: "duplicate" }),
    );
    const response = await PATCH(
      editRequest({ ...edited, bankId: "bank-b" }),
      context("words", "word-a"),
    );
    expect(response.status).toBe(409);
    expect(words.deleteOne).not.toHaveBeenCalled();
    expect(reviews.updateOne).not.toHaveBeenCalled();
  });
  it("retries an answer with the same owner-scoped idempotency key", async () => {
    words.findOne.mockResolvedValue({ id: "word-a" });
    const body = {
      id: "bd015d64-e75b-4c36-a158-90b038a52a17",
      wordId: "word-a",
      correct: true,
    };
    await POST(request(body), context("reviews"));
    await POST(request(body), context("reviews"));
    expect(reviews.updateOne).toHaveBeenCalledTimes(2);
    expect(reviews.updateOne.mock.calls[0][0]).toEqual(
      reviews.updateOne.mock.calls[1][0],
    );
    expect(reviews.updateOne.mock.calls[0][1]).toHaveProperty("$setOnInsert");
  });
});

