import { beforeEach, describe, it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  collections: vi.fn(),
  database: vi.fn(),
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
import { POST, DELETE, GET } from "../src/app/api/[...path]/route";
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
  it("rejects cross-origin mutations", async () => {
    const response = await POST(
      request({}, "https://attacker.test"),
      context("words"),
    );
    expect(response.status).toBe(403);
    expect(mocks.collections).not.toHaveBeenCalled();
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
