import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  collections: vi.fn(),
  limited: vi.fn(),
  importYoutube: vi.fn(),
  translate: vi.fn(),
  deleteBlob: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/lib/db", () => ({
  collections: mocks.collections,
  database: vi.fn(),
  publicLesson: (doc: unknown) => doc,
}));
vi.mock("@/lib/http", async (original) => ({
  ...(await original<typeof import("../src/lib/http")>()),
  limited: mocks.limited,
}));
vi.mock("@/lib/youtube-lessons", () => ({
  importYouTubeLesson: mocks.importYoutube,
}));
vi.mock("@/lib/providers", () => ({
  translate: mocks.translate,
  speech: vi.fn(),
  transcriptResult: vi.fn(),
}));
vi.mock("@vercel/blob", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@vercel/blob")>()),
  del: mocks.deleteBlob,
  head: vi.fn(),
  get: vi.fn(),
}));
import {
  createGuestToken,
  readGuestToken,
  GUEST_COOKIE,
} from "../src/lib/guest-token";
import { GUEST_LIFETIME, guestExpiry } from "../src/lib/guest-limits";
import { POST, GET } from "../src/app/api/[...path]/route";
import { POST as session } from "../src/app/api/guest/session/route";
import { GET as cleanupRoute } from "../src/app/api/cron/guest-cleanup/route";
import { cleanupGuests } from "../src/lib/guest-cleanup";
import { HttpError } from "../src/lib/http";
import { guestLimited } from "../src/lib/guest";
const secret = "test-only-signing-secret-00000000000000";
const context = (...path: string[]) => ({ params: Promise.resolve({ path }) });
let token: string, ownerId: string;
const lessons = {
  findOne: vi.fn(),
  insertOne: vi.fn(),
  find: vi.fn(),
  deleteOne: vi.fn(),
};
function request(
  path: string,
  body?: object,
  cookie = token,
  origin = "https://convocab.test",
) {
  return new Request(`https://convocab.test/api/${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      origin,
      cookie: `${GUEST_COOKIE}=${cookie}`,
      "content-type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}
beforeEach(() => {
  vi.resetAllMocks();
  for (const [key, value] of Object.entries({
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "test",
    CLERK_SECRET_KEY: "test",
    MONGODB_URI: "test",
    APP_URL: "https://convocab.test",
    MEDIA_SIGNING_SECRET: secret,
    CRON_SECRET: secret,
    BLOB_READ_WRITE_TOKEN: "test",
    ASSEMBLYAI_API_KEY: "test",
  }))
    vi.stubEnv(key, value);
  mocks.auth.mockResolvedValue({ userId: null });
  mocks.collections.mockResolvedValue({ lessons });
  mocks.limited.mockResolvedValue(undefined);
  token = createGuestToken(secret);
  ownerId = readGuestToken(token, secret)!;
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
describe("guest access", () => {
  it.each([
    { title: undefined, expected: "mandarin-chat" },
    { title: "   ", expected: "mandarin-chat" },
    { title: "  Morning conversation  ", expected: "Morning conversation" },
  ])(
    "stores an optional recording title or falls back to the filename",
    async ({ title, expected }) => {
      const response = await POST(
        request("lessons", {
          name: "mandarin-chat.mp3",
          title,
          size: 1000,
          duration: 30,
          consent: true,
        }),
        context("lessons"),
      );
      expect(response.status).toBe(200);
      expect(lessons.insertOne.mock.calls[0][0].title).toBe(expected);
    },
  );

  it("rejects forged, expired and wrong-secret tokens", () => {
    const now = Date.now();
    const fresh = createGuestToken(secret, now);
    expect(readGuestToken(fresh, secret, now)).toMatch(/^guest-/);
    expect(readGuestToken(fresh, secret, now + GUEST_LIFETIME)).toBeNull();
    expect(
      readGuestToken(fresh.replace("guest-", "guest-0"), secret, now),
    ).toBeNull();
    expect(readGuestToken(fresh, secret + "wrong", now)).toBeNull();
  });
  it("issues an HttpOnly secure session cookie only for same-origin requests", async () => {
    const good = await session(request("guest/session", {}, ""));
    expect(good.status).toBe(200);
    expect(good.headers.get("set-cookie")).toContain(
      "HttpOnly; SameSite=Lax; Secure",
    );
    expect(
      (await session(request("guest/session", {}, "", "https://attacker.test")))
        .status,
    ).toBe(403);
  });
  it("does not issue new sessions when cleanup is unconfigured", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await session(request("guest/session", {}, ""))).status).toBe(503);
    expect(mocks.limited).not.toHaveBeenCalled();
  });
  it("reuses the existing session without extending its lifetime", async () => {
    const response = await session(request("guest/session", {}));
    expect((await response.json()).expiresAt).toBe(
      guestExpiry(ownerId)!.toISOString(),
    );
    expect(response.headers.has("set-cookie")).toBe(false);
    expect(mocks.limited).not.toHaveBeenCalled();
  });
  it("cannot access the account library or word writes using a guest cookie", async () => {
    expect((await GET(request("library"), context("library"))).status).toBe(
      401,
    );
    expect((await POST(request("words", {}), context("words"))).status).toBe(
      401,
    );
    expect(mocks.collections).not.toHaveBeenCalled();
  });
  it("uses the updated guest translation cap in the additional guest guard", async () => {
    await guestLimited(ownerId, "lookups");
    expect(mocks.limited).toHaveBeenCalledWith(ownerId, "guest-lookups", 30);
    expect(mocks.limited).toHaveBeenCalledWith(
      "guest-shared-budget",
      "guest-lookups",
      200,
    );
  });
  it("scopes imported YouTube captions to the signed guest identity", async () => {
    mocks.importYoutube.mockResolvedValue({ id: "video", status: "ready" });
    const response = await POST(
      request("youtube", { url: "https://youtu.be/abcdefghijk" }),
      context("youtube"),
    );
    expect(response.status).toBe(200);
    expect(mocks.importYoutube).toHaveBeenCalledWith(ownerId, {
      url: "https://youtu.be/abcdefghijk",
    });
    expect(mocks.limited).toHaveBeenCalledWith(
      "guest-shared-budget",
      "guest-youtube",
      30,
    );
  });
  it("rejects another guest's lesson before returning any transcript", async () => {
    lessons.findOne.mockResolvedValue(null);
    expect(
      (await GET(request("lessons/other"), context("lessons", "other"))).status,
    ).toBe(404);
    expect(lessons.findOne).toHaveBeenCalledWith({
      id: "other",
      userId: ownerId,
    });
  });
  it("does not import when the shared allowance is exhausted", async () => {
    mocks.limited.mockImplementation(async (id: string) => {
      if (id === "guest-shared-budget") throw new HttpError(429, "Daily limit");
    });
    const response = await POST(
      request("youtube", { url: "https://youtu.be/abcdefghijk" }),
      context("youtube"),
    );
    expect(response.status).toBe(429);
    expect(mocks.importYoutube).not.toHaveBeenCalled();
  });
  it("limits guest recording size and duration before storing or submitting anything", async () => {
    for (const [size, duration] of [
      [11 * 1024 * 1024, 30],
      [1000, 301],
    ]) {
      const response = await POST(
        request("lessons", { name: "test.mp3", size, duration, consent: true }),
        context("lessons"),
      );
      expect(response.status).toBe(400);
    }
    expect(lessons.insertOne).not.toHaveBeenCalled();
  });
  it("stores an expiration on a valid guest upload without changing account ownership", async () => {
    const response = await POST(
      request("lessons", {
        name: "test.mp3",
        size: 1000,
        duration: 30,
        consent: true,
      }),
      context("lessons"),
    );
    expect(response.status).toBe(200);
    expect(lessons.insertOne.mock.calls[0][0]).toMatchObject({
      userId: ownerId,
      expiresAt: guestExpiry(ownerId),
    });
    mocks.auth.mockResolvedValue({ userId: "user-account" });
    await POST(
      request("youtube", { url: "https://youtu.be/abcdefghijk" }),
      context("youtube"),
    );
    expect(mocks.importYoutube).toHaveBeenLastCalledWith(
      "user-account",
      expect.anything(),
    );
  });
});
describe("guest cleanup", () => {
  const expired = {
    id: "old",
    userId: "guest-test",
    providerId: "job",
    uploadPath: "audio/guest-test/file.mp3",
  };
  function stored(items = [expired]) {
    const cursor = {
      sort: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      toArray: vi.fn().mockResolvedValue(items),
    };
    lessons.find.mockReturnValue(cursor);
  }
  it("rejects unauthorized cleanup before accessing data", async () => {
    expect((await cleanupRoute(request("cron/guest-cleanup"))).status).toBe(
      401,
    );
    expect(mocks.collections).not.toHaveBeenCalled();
  });
  it("deletes external media before the expired guest record", async () => {
    stored();
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    expect(await cleanupGuests()).toEqual({
      deleted: 1,
      failed: 0,
      pending: 0,
    });
    expect(lessons.find.mock.calls[0][0]).toMatchObject({
      userId: /^guest-/,
      expiresAt: { $lte: expect.any(Date) },
    });
    expect(mocks.deleteBlob).toHaveBeenCalledWith(
      expired.uploadPath,
      expect.anything(),
    );
    expect(mocks.deleteBlob.mock.invocationCallOrder[0]).toBeLessThan(
      lessons.deleteOne.mock.invocationCallOrder[0],
    );
  });
  it("retains records on provider failure so cleanup can retry", async () => {
    stored();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 503 })),
    );
    expect(await cleanupGuests()).toEqual({
      deleted: 0,
      failed: 1,
      pending: 0,
    });
    expect(mocks.deleteBlob).not.toHaveBeenCalled();
    expect(lessons.deleteOne).not.toHaveBeenCalled();
  });
  it("keeps uncertain submissions for reconciliation while deleting Blob audio", async () => {
    const cursor = {
      sort: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      toArray: vi
        .fn()
        .mockResolvedValue([
          { ...expired, providerId: undefined, status: "submission_unknown" },
        ]),
    };
    lessons.find.mockReturnValue(cursor);
    expect(await cleanupGuests()).toEqual({
      deleted: 0,
      failed: 1,
      pending: 0,
    });
    expect(mocks.deleteBlob).toHaveBeenCalledWith(
      expired.uploadPath,
      expect.anything(),
    );
    expect(lessons.deleteOne).not.toHaveBeenCalled();
  });
});

