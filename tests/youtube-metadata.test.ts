import { afterEach, expect, it, vi } from "vitest";
import { youtubeVideoTitle } from "../src/lib/youtube-metadata";
afterEach(() => vi.unstubAllGlobals());
it("retrieves the video title from YouTube without provider credentials", async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValue(Response.json({ title: "  Mandarin chat  " }));
  vi.stubGlobal("fetch", fetchMock);
  expect(await youtubeVideoTitle("abcdefghijk")).toBe("Mandarin chat");
  const [url, options] = fetchMock.mock.calls[0];
  expect(url.origin).toBe("https://www.youtube.com");
  expect(url.pathname).toBe("/oembed");
  expect(url.searchParams.get("url")).toBe(
    "https://www.youtube.com/watch?v=abcdefghijk",
  );
  expect(options.headers).toBeUndefined();
  expect(options.redirect).toBe("error");
});
it.each([
  new Response("Unavailable", { status: 403 }),
  new Response("<!DOCTYPE html>"),
  Response.json({ title: "  " }),
  Response.json({ title: 123 }),
])(
  "does not fail caption imports when metadata cannot be read",
  async (response) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response.clone()));
    expect(await youtubeVideoTitle("abcdefghijk")).toBeUndefined();
  },
);
it("does not request metadata for an invalid ID", async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  expect(await youtubeVideoTitle("https://localhost")).toBeUndefined();
  expect(fetchMock).not.toHaveBeenCalled();
});
