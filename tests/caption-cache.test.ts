import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MongoServerError } from "mongodb";
import type { CaptionResult } from "../src/lib/caption-cache";
const db = vi.hoisted(() => ({
  findOne: vi.fn(),
  findOneAndUpdate: vi.fn(),
  updateOne: vi.fn(),
  deleteOne: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  database: async () => ({ collection: () => db }),
}));
import { cachedYouTubeCaptions } from "../src/lib/caption-cache";
const result: CaptionResult = {
  language: "zh-TW",
  provider: "supadata",
  title: "Public title",
  segments: [{ id: "cue", start: 0, end: 2, text: "你好", pinyin: "nǐ hǎo" }],
};
let doc: Record<string, any> | null;
beforeEach(() => {
  vi.resetAllMocks();
  doc = null;
  db.findOne.mockImplementation(async () => doc && structuredClone(doc));
  db.findOneAndUpdate.mockImplementation(async (filter, update) => {
    if (doc && (doc.expiresAt > new Date() || doc.leaseUntil > new Date()))
      throw new MongoServerError({ code: 11000, message: "duplicate" });
    doc = { _id: filter._id, ...update.$set };
    return structuredClone(doc);
  });
  db.updateOne.mockImplementation(async (filter, update) => {
    if (doc?.owner === filter.owner) {
      Object.assign(doc!, update.$set);
      delete doc!.owner;
      delete doc!.leaseUntil;
    }
  });
  db.deleteOne.mockImplementation(async (filter) => {
    if (doc?.owner === filter.owner) doc = null;
  });
});
afterEach(() => vi.useRealTimers());
describe("shared public caption cache", () => {
  it("reuses captions across callers and isolates returned edits", async () => {
    const retrieve = vi.fn().mockResolvedValue(result);
    const first = await cachedYouTubeCaptions("abcdefghijk", retrieve);
    first.title = "Private title";
    first.segments[0].text = "Private edit";
    const second = await cachedYouTubeCaptions("abcdefghijk", retrieve);
    expect(second).toEqual(result);
    expect(retrieve).toHaveBeenCalledTimes(1);
    expect(doc?.expiresAt.getTime() - Date.now()).toBeGreaterThan(86_390_000);
  });
  it("coalesces simultaneous callers and saves only provider fields", async () => {
    let finish!: (value: CaptionResult) => void;
    const retrieve = vi.fn(
      () =>
        new Promise<CaptionResult>((resolve) => {
          finish = resolve;
        }),
    );
    const first = cachedYouTubeCaptions("abcdefghijk", retrieve);
    const second = cachedYouTubeCaptions("abcdefghijk", retrieve);
    await vi.waitFor(() => expect(retrieve).toHaveBeenCalledTimes(1));
    finish({
      ...result,
      userId: "private",
      customTitle: "private",
    } as CaptionResult);
    const [a, b] = await Promise.all([first, second]);
    expect(a).toEqual(result);
    expect(a).not.toBe(b);
    expect(doc?.result).toEqual(result);
    expect(JSON.stringify(doc)).not.toContain("private");
  });
  it("refreshes expired data even before Mongo TTL cleanup", async () => {
    doc = { _id: "key", result, expiresAt: new Date(0) };
    const retrieve = vi.fn().mockResolvedValue({ ...result, title: "Updated" });
    expect((await cachedYouTubeCaptions("abcdefghijk", retrieve)).title).toBe(
      "Updated",
    );
    expect(retrieve).toHaveBeenCalledOnce();
  });
  it("releases failures and lets a later request retry", async () => {
    const retrieve = vi
      .fn()
      .mockRejectedValueOnce(new Error("failure"))
      .mockResolvedValue(result);
    await expect(
      cachedYouTubeCaptions("abcdefghijk", retrieve),
    ).rejects.toThrow("failure");
    expect(doc).toBeNull();
    await expect(
      cachedYouTubeCaptions("abcdefghijk", retrieve),
    ).resolves.toEqual(result);
    expect(retrieve).toHaveBeenCalledTimes(2);
  });
  it("waits for another server's reservation instead of duplicating extraction", async () => {
    vi.useFakeTimers();
    doc = {
      owner: "other",
      leaseUntil: new Date(Date.now() + 60000),
      expiresAt: new Date(Date.now() + 60000),
    };
    const retrieve = vi.fn();
    const task = cachedYouTubeCaptions("abcdefghijk", retrieve);
    await vi.advanceTimersByTimeAsync(150);
    doc = { result, expiresAt: new Date(Date.now() + 86400000) };
    await vi.advanceTimersByTimeAsync(150);
    await expect(task).resolves.toEqual(result);
    expect(retrieve).not.toHaveBeenCalled();
  });
  it("handles a lost atomic claim by reading the winner's result", async () => {
    vi.useFakeTimers();
    db.findOneAndUpdate.mockImplementationOnce(async () => {
      doc = { result, expiresAt: new Date(Date.now() + 86400000) };
      throw new MongoServerError({ code: 11000, message: "duplicate" });
    });
    const retrieve = vi.fn();
    const task = cachedYouTubeCaptions("abcdefghijk", retrieve);
    await vi.advanceTimersByTimeAsync(150);
    await expect(task).resolves.toEqual(result);
    expect(retrieve).not.toHaveBeenCalled();
  });
  it("reclaims an expired reservation after an interrupted process", async () => {
    doc = { owner: "dead", leaseUntil: new Date(0), expiresAt: new Date(0) };
    const retrieve = vi.fn().mockResolvedValue(result);
    await expect(
      cachedYouTubeCaptions("abcdefghijk", retrieve),
    ).resolves.toEqual(result);
    expect(retrieve).toHaveBeenCalledOnce();
  });
  it("returns successful captions when cache persistence fails", async () => {
    db.updateOne.mockRejectedValue(new Error("write unavailable"));
    await expect(
      cachedYouTubeCaptions("abcdefghijk", async () => result),
    ).resolves.toEqual(result);
    expect(doc).toBeNull();
  });
  it("cannot overwrite or delete a newer owner's reservation", async () => {
    await cachedYouTubeCaptions("abcdefghijk", async () => {
      doc = { owner: "new-owner", expiresAt: new Date(Date.now() + 60000) };
      return result;
    });
    expect(doc?.owner).toBe("new-owner");
    expect(doc?.result).toBeUndefined();
  });
  it("bounds waiting for a stalled owner without starting another paid call", async () => {
    vi.useFakeTimers();
    doc = {
      owner: "other",
      leaseUntil: new Date(Date.now() + 60000),
      expiresAt: new Date(Date.now() + 60000),
    };
    const retrieve = vi.fn();
    const task = expect(
      cachedYouTubeCaptions("abcdefghijk", retrieve),
    ).rejects.toMatchObject({ status: 503 });
    await vi.advanceTimersByTimeAsync(40500);
    await task;
    expect(retrieve).not.toHaveBeenCalled();
  });
});
