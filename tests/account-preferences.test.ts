import { beforeEach, describe, it, expect, vi } from "vitest";
import { Binary } from "mongodb";
import sharp from "sharp";
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  database: vi.fn(),
  findOne: vi.fn(),
  update: vi.fn(),
  aggregate: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/lib/db", () => ({ database: mocks.database }));
import { GET, PATCH } from "../src/app/api/preferences/route";
import {
  GET as imageGet,
  PUT as imagePut,
  DELETE as imageDelete,
} from "../src/app/api/backdrop/route";
import {
  readProgress,
  type PreferenceDoc,
} from "../src/lib/account-preferences";
const request = (
  method: string,
  body?: object,
  origin = "https://convocab.test",
) =>
  new Request("https://convocab.test/api/preferences", {
    method,
    headers: { origin },
    body: body ? JSON.stringify(body) : undefined,
  });

describe("private account settings and backdrops", () => {
  let docs: Map<string, PreferenceDoc>;
  beforeEach(() => {
    Object.assign(process.env, {
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "configured",
      CLERK_SECRET_KEY: "configured",
      MONGODB_URI: "configured",
      APP_URL: "https://convocab.test",
    });
    docs = new Map();
    mocks.auth.mockResolvedValue({ userId: "user-a" });
    mocks.findOne.mockImplementation(async ({ _id }) => docs.get(_id) ?? null);
    mocks.update.mockImplementation(async ({ _id }, update, options) => {
      if (!docs.has(_id) && !options?.upsert) return null;
      const doc = { ...(docs.get(_id) ?? { _id }), ...update.$set };
      if (update.$unset?.backdrop !== undefined) delete doc.backdrop;
      docs.set(_id, doc);
      return doc;
    });
    mocks.aggregate.mockReturnValue({
      toArray: async () => [{ day: 2, week: 1100, month: 1200 }],
    });
    mocks.database.mockResolvedValue({
      collection: (name: string) =>
        name === "preferences"
          ? { findOne: mocks.findOne, findOneAndUpdate: mocks.update }
          : name === "words"
            ? { aggregate: mocks.aggregate }
            : { findOneAndUpdate: async () => ({ count: 1 }) },
    });
  });
  it("persists a trimmed account name alongside an existing goal", async () => {
    docs.set("user-a", {
      _id: "user-a",
      goal: { target: 30, period: "day" },
      goalPromptDismissed: true,
    });
    expect(await (await GET()).json()).toMatchObject({ name: "" });
    const response = await PATCH(request("PATCH", { name: "  Alice Chen  " }));
    expect(response.status).toBe(200);
    expect(await (await GET()).json()).toMatchObject({
      name: "Alice Chen",
      goal: { target: 30, period: "day" },
    });
    expect((await PATCH(request("PATCH", { name: "   " }))).status).toBe(400);
  });
  it("does not expose another account's theme, goal, or backdrop", async () => {
    docs.set("user-b", {
      _id: "user-b",
      theme: "rose",
      goal: { target: 20, period: "week" },
      backdrop: {
        version: "private",
        width: 800,
        height: 450,
        data: new Binary(Buffer.from("private")),
      },
    });
    expect(await (await GET()).json()).toMatchObject({
      theme: "studio",
      goal: null,
      backdrop: null,
      configured: false,
      pauseOnLookup: true,
    });
    expect((await imageGet()).status).toBe(404);
    await PATCH(request("PATCH", { theme: "cobalt" }));
    expect(docs.get("user-b")?.theme).toBe("rose");
    expect(docs.get("user-a")?.theme).toBe("cobalt");
  });
  it("patches one preference without losing the others or returning binary data", async () => {
    docs.set("user-a", {
      _id: "user-a",
      theme: "rose",
      goal: { target: 20, period: "week" },
      backdrop: {
        version: "v1",
        width: 800,
        height: 450,
        data: new Binary(Buffer.from("private")),
      },
    });
    const response = await PATCH(request("PATCH", { theme: "aurora" }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({
      theme: "aurora",
      goal: { target: 20, period: "week" },
      backdrop: { url: "/api/backdrop?v=v1" },
    });
    expect(body._id).toBeUndefined();
    expect(body.backdrop.data).toBeUndefined();
    expect(docs.get("user-a")?.backdrop?.data).toBeInstanceOf(Binary);
  });
  it("saves a goal and stops future onboarding prompts", async () => {
    const response = await PATCH(
      request("PATCH", { goal: { target: 7, period: "day" } }),
    );
    expect(await response.json()).toMatchObject({
      goal: { target: 7, period: "day" },
      goalPromptDismissed: true,
    });
  });
  it("persists playback selection behavior without replacing an existing theme", async () => {
    docs.set("user-a", { _id: "user-a", theme: "jade" });
    expect(await (await GET()).json()).toMatchObject({
      pauseOnLookup: true,
      theme: "jade",
    });
    expect(
      await (await PATCH(request("PATCH", { pauseOnLookup: false }))).json(),
    ).toMatchObject({ pauseOnLookup: false, theme: "jade" });
    expect(await (await GET()).json()).toMatchObject({
      pauseOnLookup: false,
      theme: "jade",
    });
  });
  it("fails closed for anonymous requests and cross-origin mutations", async () => {
    expect(
      (await PATCH(request("PATCH", { theme: "rose" }, "https://other.test")))
        .status,
    ).toBe(403);
    expect(
      (await imagePut(request("PUT", {}, "https://other.test"))).status,
    ).toBe(403);
    expect(
      (await imageDelete(request("DELETE", undefined, "https://other.test")))
        .status,
    ).toBe(403);
    mocks.auth.mockResolvedValue({ userId: null });
    expect((await GET()).status).toBe(401);
    expect((await PATCH(request("PATCH", { theme: "rose" }))).status).toBe(401);
    expect((await imageGet()).status).toBe(401);
    expect(mocks.database).not.toHaveBeenCalled();
  });
  it("defaults existing accounts to Traditional and persists the script for the current owner", async () => {
    docs.set("user-a", { _id: "user-a", theme: "jade" });
    docs.set("user-b", { _id: "user-b", chineseScript: "traditional" });
    expect(await (await GET()).json()).toMatchObject({
      chineseScript: "traditional",
    });
    expect(
      await (
        await PATCH(request("PATCH", { chineseScript: "simplified" }))
      ).json(),
    ).toMatchObject({ chineseScript: "simplified", theme: "jade" });
    expect(await (await GET()).json()).toMatchObject({
      chineseScript: "simplified",
    });
    expect(docs.get("user-b")?.chineseScript).toBe("traditional");
  });
  it("rejects attempts to change ownership or bypass the image processor", async () => {
    expect(
      (await PATCH(request("PATCH", { theme: "rose", userId: "user-b" })))
        .status,
    ).toBe(400);
    expect(
      (
        await PATCH(
          request("PATCH", { backdrop: { url: "https://other.test" } }),
        )
      ).status,
    ).toBe(400);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("stores an optimized private backdrop and deletes only that field", async () => {
    docs.set("user-a", { _id: "user-a", theme: "cobalt" });
    const input = await sharp({
      create: { width: 800, height: 450, channels: 3, background: "blue" },
    })
      .png()
      .toBuffer();
    const response = await imagePut(
      new Request("https://convocab.test/api/backdrop", {
        method: "PUT",
        headers: {
          origin: "https://convocab.test",
          "content-type": "image/png",
        },
        body: new Uint8Array(input),
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      theme: "cobalt",
      backdrop: { width: 800, height: 450 },
    });
    const image = await imageGet();
    expect(image.headers.get("cache-control")).toBe("private, no-store");
    const saved = Buffer.from(await image.arrayBuffer());
    expect((await sharp(saved).metadata()).format).toBe("jpeg");
    expect(
      saved.equals(Buffer.from(docs.get("user-a")!.backdrop!.data!.buffer)),
    ).toBe(true);
    await imageDelete(request("DELETE"));
    expect(docs.get("user-a")).toEqual({ _id: "user-a", theme: "cobalt" });
  });
  it("scopes progress to the owner and account time zone without a display limit", async () => {
    docs.set("user-a", { _id: "user-a", timeZone: "America/Los_Angeles" });
    expect(
      await readProgress("user-a", new Date("2026-10-16T03:00:00Z")),
    ).toEqual({ day: 2, week: 1100, month: 1200 });
    const pipeline = mocks.aggregate.mock.calls[0][0];
    expect(pipeline[0].$match.userId).toBe("user-a");
    expect(pipeline[1].$project.day.$dateToString.timezone).toBe(
      "America/Los_Angeles",
    );
    expect(JSON.stringify(pipeline)).toContain("2026-10-15");
    expect(pipeline.some((stage: object) => "$limit" in stage)).toBe(false);
  });
});

