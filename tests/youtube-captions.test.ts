import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  retrieveYouTubeCaptions,
  captionSegments,
} from "../src/lib/youtube-captions";
import { cachedYouTubeCaptions } from "../src/lib/caption-cache";
const fetchMock = vi.fn();
vi.mock("@/lib/caption-cache", () => ({
  cachedYouTubeCaptions: vi.fn((_id: string, retrieve: () => unknown) =>
    retrieve(),
  ),
}));
vi.mock("@/lib/db", () => ({
  database: async () => ({
    collection: () => ({ findOneAndUpdate: async () => ({ count: 1 }) }),
  }),
}));
const track = (lang: string) => ({
  languageCode: lang,
  baseUrl: `https://www.youtube.com/api/timedtext?lang=${lang}`,
});
const player = (langs = ["zh-Hans"]) => ({
  videoDetails: { title: "Mandarin lesson" },
  captions: {
    playerCaptionsTracklistRenderer: { captionTracks: langs.map(track) },
  },
});
const caption =
  '<transcript><text start="1.5" dur="2">学中文</text></transcript>';
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("SUPADATA_API_KEY", "test-only");
  vi.stubEnv("YOUTUBE_FORCE_SUPADATA", "");
  fetchMock.mockReset();
  vi.mocked(cachedYouTubeCaptions).mockClear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
describe("caption retrieval without transcription", () => {
  it("forces native Supadata retrieval and restores direct extraction when disabled", async () => {
    fetchMock.mockImplementation(async (url: URL, init: RequestInit) => {
      if (url.hostname === "api.supadata.ai") {
        expect(url.searchParams.get("mode")).toBe("native");
        expect(url.searchParams.get("text")).toBe("false");
        expect(init.headers).toEqual({ "x-api-key": "test-only" });
        return Response.json({
          lang: "zh",
          content: [{ text: "你好", offset: 1000, duration: 2000 }],
        });
      }
      return url.pathname.includes("/youtubei/")
        ? Response.json(player())
        : new Response(caption);
    });
    vi.stubEnv("YOUTUBE_FORCE_SUPADATA", "true");
    const result = await retrieveYouTubeCaptions("abcdefghijk");
    expect(result.provider).toBe("supadata");
    expect(result.segments[0]).toMatchObject({ start: 1, end: 3 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cachedYouTubeCaptions).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls[0][0].hostname).toBe("api.supadata.ai");

    fetchMock.mockClear();
    vi.stubEnv("YOUTUBE_FORCE_SUPADATA", "false");
    expect((await retrieveYouTubeCaptions("abcdefghijk")).provider).toBe(
      "open-source",
    );
    expect(
      fetchMock.mock.calls.every(([url]) => url.hostname === "www.youtube.com"),
    ).toBe(true);
  });
  it("reports a missing key without contacting either provider in forced mode", async () => {
    vi.stubEnv("YOUTUBE_FORCE_SUPADATA", "true");
    vi.stubEnv("SUPADATA_API_KEY", "");
    await expect(retrieveYouTubeCaptions("abcdefghijk")).rejects.toMatchObject({
      status: 503,
      message: expect.stringContaining(
        "Video imports are temporarily unavailable",
      ),
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("surfaces Supadata failures without trying direct extraction in forced mode", async () => {
    vi.stubEnv("YOUTUBE_FORCE_SUPADATA", "true");
    fetchMock.mockResolvedValue(new Response("", { status: 401 }));
    await expect(retrieveYouTubeCaptions("abcdefghijk")).rejects.toMatchObject({
      status: 503,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0].hostname).toBe("api.supadata.ai");
  });
  it.each([
    [caption, 1.5, 3.5],
    ['<timedtext><p t="1500" d="2000"><s>学中文</s></p></timedtext>', 1.5, 3.5],
  ])(
    "normalizes extractor timestamps and never calls Supadata on success",
    async (xml, start, end) => {
      fetchMock.mockImplementation(async (url: URL) =>
        url.pathname.includes("/youtubei/")
          ? Response.json(player())
          : new Response(String(xml)),
      );
      const result = await retrieveYouTubeCaptions("abcdefghijk");
      expect(result.provider).toBe("open-source");
      expect(result.segments[0]).toMatchObject({ start, end, text: "學中文" });
      expect(result.segments[0].pinyin).toContain("xué");
      expect(
        fetchMock.mock.calls.every(
          ([url]) => url.hostname === "www.youtube.com",
        ),
      ).toBe(true);
    },
  );
  it("finds a Traditional Chinese track without repeating the player request", async () => {
    fetchMock.mockImplementation(async (url: URL) =>
      url.pathname.includes("/youtubei/")
        ? Response.json(player(["en", "zh-Hant"]))
        : new Response(caption),
    );
    expect((await retrieveYouTubeCaptions("abcdefghijk")).language).toBe(
      "zh-Hant",
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("falls back only to native Chinese captions, converting milliseconds to seconds", async () => {
    fetchMock.mockImplementation(async (url: URL, init: RequestInit) => {
      if (url.hostname !== "api.supadata.ai")
        throw new Error("Request blocked");
      expect(url.searchParams.get("mode")).toBe("native");
      expect(url.searchParams.get("text")).toBe("false");
      expect(url.searchParams.get("lang")).toBe("zh");
      expect(url.searchParams.get("url")).toBe(
        "https://www.youtube.com/watch?v=abcdefghijk",
      );
      expect(init.headers).toEqual({ "x-api-key": "test-only" });
      return Response.json({
        lang: "zh-TW",
        content: [{ text: "你好", offset: 1000, duration: 2000 }],
      });
    });
    const result = await retrieveYouTubeCaptions("abcdefghijk");
    expect(result.provider).toBe("supadata");
    expect(result.segments[0]).toMatchObject({ start: 1, end: 3 });
  });
  it("does not call the backup if it is unconfigured", async () => {
    vi.stubEnv("SUPADATA_API_KEY", "");
    fetchMock.mockRejectedValue(new Error("Unavailable"));
    await expect(retrieveYouTubeCaptions("abcdefghijk")).rejects.toMatchObject({
      status: 503,
    });
    expect(
      fetchMock.mock.calls.some(([url]) => url.hostname === "api.supadata.ai"),
    ).toBe(false);
  });
  it("requests a listed Chinese variant when the provider returns its default language", async () => {
    fetchMock.mockImplementation(async (url: URL) => {
      if (url.hostname !== "api.supadata.ai") throw new Error("Unavailable");
      return Response.json(
        url.searchParams.get("lang") === "zh-TW"
          ? {
              lang: "zh-TW",
              content: [{ text: "你好", offset: 0, duration: 1000 }],
            }
          : {
              lang: "en",
              availableLangs: ["en", "zh-TW"],
              content: [{ text: "hello", offset: 0, duration: 1000 }],
            },
      );
    });
    expect((await retrieveYouTubeCaptions("abcdefghijk")).language).toBe(
      "zh-TW",
    );
    expect(
      fetchMock.mock.calls.filter(
        ([url]) => url.hostname === "api.supadata.ai",
      ),
    ).toHaveLength(2);
  });
  it.each([
    [
      Response.json({
        lang: "en",
        content: [{ text: "hello", offset: 0, duration: 1000 }],
      }),
      422,
    ],
    [new Response("", { status: 429 }), 429],
    [new Response("", { status: 401 }), 503],
    [new Response("", { status: 206 }), 422],
    [Response.json({ lang: "zh", content: [] }), 502],
  ])(
    "rejects unavailable, wrong-language, and invalid backup results",
    async (response, status) => {
      fetchMock.mockImplementation(async (url: URL) => {
        if (url.hostname === "api.supadata.ai") return response.clone();
        throw new Error("Unavailable");
      });
      await expect(
        retrieveYouTubeCaptions("abcdefghijk"),
      ).rejects.toMatchObject({ status });
    },
  );
  it("rejects arbitrary URLs before requesting a provider", async () => {
    await expect(
      retrieveYouTubeCaptions("http://localhost"),
    ).rejects.toMatchObject({ status: 400 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("rejects caption endpoint redirects or non-YouTube destinations", async () => {
    vi.stubEnv("SUPADATA_API_KEY", "");
    const data = player();
    data.captions.playerCaptionsTracklistRenderer.captionTracks[0].baseUrl =
      "http://127.0.0.1/private";
    fetchMock.mockResolvedValue(Response.json(data));
    await expect(retrieveYouTubeCaptions("abcdefghijk")).rejects.toMatchObject({
      status: 503,
    });
    expect(
      fetchMock.mock.calls.every(
        ([url, init]) =>
          url.hostname === "www.youtube.com" && init.redirect === "error",
      ),
    ).toBe(true);
  });
  it("polls a backup job without starting another transcript request", async () => {
    fetchMock.mockImplementation(async (url: URL) => {
      if (url.hostname !== "api.supadata.ai") throw new Error("Unavailable");
      return url.pathname.endsWith("/job-1")
        ? Response.json({
            status: "completed",
            result: {
              lang: "zh",
              content: [{ text: "你好", offset: 0, duration: 2000 }],
            },
          })
        : Response.json({ jobId: "job-1" }, { status: 202 });
    });
    expect((await retrieveYouTubeCaptions("abcdefghijk")).provider).toBe(
      "supadata",
    );
    expect(
      fetchMock.mock.calls.filter(
        ([url]) => url.hostname === "api.supadata.ai",
      ),
    ).toHaveLength(2);
  });
  it("bounds captions and handles overlapping cue highlighting", () => {
    expect(
      captionSegments(
        [
          { text: "你好", offset: 0, duration: 3 },
          { text: "世界", offset: 2, duration: 3 },
        ],
        1,
      )[0].end,
    ).toBe(2);
    expect(() =>
      captionSegments([{ text: "你好", offset: 7200, duration: 2 }], 1),
    ).toThrow();
  });
  it("imports unordered Supadata cues in chronological order without losing text", async () => {
    vi.stubEnv("YOUTUBE_FORCE_SUPADATA", "true");
    const content = [
      { text: "再见", offset: 8000, duration: 1000 },
      { text: "你好", offset: 1000, duration: 4000 },
      { text: "朋友", offset: 1000, duration: 3000 },
      { text: "今天", offset: 3000, duration: 1000 },
    ];
    fetchMock.mockResolvedValue(Response.json({ lang: "zh", content }));
    const result = await retrieveYouTubeCaptions("abcdefghijk");
    expect(result.provider).toBe("supadata");
    expect(
      result.segments.map(({ id, start, end, text }) => ({
        id,
        start,
        end,
        text,
      })),
    ).toEqual([
      { id: "caption-0", start: 1, end: 3, text: "你好 朋友" },
      { id: "caption-1", start: 3, end: 4, text: "今天" },
      { id: "caption-2", start: 8, end: 9, text: "再見" },
    ]);
    expect(result.segments.every((cue) => cue.pinyin.length > 0)).toBe(true);
    expect(content[0].offset).toBe(8000);
  });
});
