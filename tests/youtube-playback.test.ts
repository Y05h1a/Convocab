import { expect, it } from "vitest";
import { youtubePlaybackError } from "../src/lib/youtube-playback";
it.each([101, 150])(
  "explains owner-disabled embedding for error %s without blocking study",
  (code) => {
    const error = youtubePlaybackError(code);
    expect(error.title).toBe("Watch this video on YouTube");
    expect(error.message).toContain("video owner");
    expect(error.message).toContain("transcript is still available");
  },
);
it("distinguishes removed videos and keeps unknown errors neutral", () => {
  expect(youtubePlaybackError(100).title).toContain("no longer available");
  expect(youtubePlaybackError(153).message).not.toContain("owner");
  expect(youtubePlaybackError().message).toContain("transcript");
});
