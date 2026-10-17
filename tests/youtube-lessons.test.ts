import { beforeEach, describe, expect, it, vi } from "vitest";
import { MongoServerError } from "mongodb";
const mocks = vi.hoisted(() => ({
  findOne: vi.fn(),
  updateOne: vi.fn(),
  findOneAndUpdate: vi.fn(),
  retrieve: vi.fn(),
  limited: vi.fn(),
  videoTitle: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  collections: async () => ({ lessons: mocks }),
  publicLesson: (value: unknown) => value,
}));
vi.mock("@/lib/youtube-captions", () => ({
  retrieveYouTubeCaptions: mocks.retrieve,
}));
vi.mock("@/lib/youtube-metadata", () => ({
  youtubeVideoTitle: mocks.videoTitle,
}));
vi.mock("@/lib/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/http")>()),
  limited: mocks.limited,
}));
import { importYouTubeLesson } from "../src/lib/youtube-lessons";
const input = { url: "https://youtu.be/abcdefghijk", title: "Tea time" };
beforeEach(() => {
  vi.resetAllMocks();
  mocks.findOne.mockResolvedValue(null);
  mocks.retrieve.mockResolvedValue({
    provider: "open-source",
    language: "zh",
    segments: [{ id: "cue-1", start: 1, end: 3, text: "茶", pinyin: "chá" }],
  });
  mocks.findOneAndUpdate.mockResolvedValue({ id: "saved", status: "ready" });
});
describe("YouTube lesson storage", () => {
  it.each(["open-source", "supadata"])(
    "uses the video title for an unnamed %s import",
    async (provider) => {
      mocks.retrieve.mockResolvedValue({
        provider,
        language: "zh",
        ...(provider === "open-source"
          ? { title: "A Mandarin conversation" }
          : {}),
        segments: [
          { id: "cue", start: 0, end: 1, text: "你好", pinyin: "nǐ hǎo" },
        ],
      });
      mocks.videoTitle.mockResolvedValue("A Mandarin conversation");
      await importYouTubeLesson("user-a", { url: input.url });
      expect(mocks.findOneAndUpdate.mock.calls[0][1].$set.title).toBe(
        "Youtube - A Mandarin conversation",
      );
      expect(mocks.videoTitle).toHaveBeenCalledTimes(
        provider === "supadata" ? 1 : 0,
      );
    },
  );
  it("keeps a usable fallback name when video metadata is unavailable", async () => {
    await importYouTubeLesson("user-a", { url: input.url });
    expect(mocks.findOneAndUpdate.mock.calls[0][1].$set.title).toBe(
      "Youtube - abcdefghijk",
    );
  });
  it("reuses a saved owned lesson without providers or another import allowance", async () => {
    mocks.findOne.mockResolvedValue({ id: "saved", status: "ready" });
    await expect(importYouTubeLesson("user-a", input)).resolves.toEqual({
      id: "saved",
      status: "ready",
    });
    expect(mocks.findOne.mock.calls[0][0].userId).toBe("user-a");
    expect(mocks.retrieve).not.toHaveBeenCalled();
    expect(mocks.limited).not.toHaveBeenCalled();
  });
  it("stores a ready YouTube lesson without an audio upload or provider job", async () => {
    await importYouTubeLesson("user-a", input);
    expect(mocks.limited).toHaveBeenCalledWith("user-a", "youtube-imports", 10);
    expect(mocks.retrieve).toHaveBeenCalledWith("abcdefghijk");
    const reservation = mocks.updateOne.mock.calls[0][1];
    expect(reservation.$set).toMatchObject({
      source: "youtube",
      youtubeId: "abcdefghijk",
    });
    expect(reservation.$set).not.toHaveProperty("uploadPath");
    const [filter, update] = mocks.findOneAndUpdate.mock.calls[0];
    expect(filter.userId).toBe("user-a");
    expect(update.$set).toMatchObject({
      status: "ready",
      captionProvider: "open-source",
      title: "Tea time",
      duration: 3,
    });
    expect(mocks.videoTitle).not.toHaveBeenCalled();
  });
  it("does not start a second extraction when another request owns the reservation", async () => {
    mocks.updateOne.mockRejectedValue(
      new MongoServerError({ code: 11000, message: "duplicate" }),
    );
    await expect(importYouTubeLesson("user-a", input)).rejects.toMatchObject({
      status: 409,
    });
    expect(mocks.retrieve).not.toHaveBeenCalled();
  });
  it("marks failed extraction for retry, without storing provider error details", async () => {
    mocks.retrieve.mockRejectedValue(new Error("sensitive provider error"));
    await expect(importYouTubeLesson("user-a", input)).rejects.toThrow();
    expect(mocks.updateOne.mock.calls[1][1].$set.status).toBe("failed");
    expect(JSON.stringify(mocks.updateOne.mock.calls)).not.toContain(
      "sensitive provider error",
    );
  });
  it("rejects malformed video links before reserving usage", async () => {
    await expect(
      importYouTubeLesson("user-a", { url: "https://example.com/private" }),
    ).rejects.toMatchObject({ status: 400 });
    expect(mocks.limited).not.toHaveBeenCalled();
  });
});
