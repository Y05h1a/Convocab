import "server-only";

/** Public metadata only; failure must not discard otherwise usable captions. */
export async function youtubeVideoTitle(
  videoId: string,
): Promise<string | undefined> {
  if (!/^[\w-]{11}$/.test(videoId)) return;
  try {
    const url = new URL("https://www.youtube.com/oembed");
    url.search = new URLSearchParams({
      url: `https://www.youtube.com/watch?v=${videoId}`,
      format: "json",
    }).toString();
    const response = await fetch(url, {
      signal: AbortSignal.timeout(5000),
      redirect: "error",
      cache: "no-store",
    });
    if (!response.ok) return;
    const data = await response.json();
    if (typeof data?.title === "string") return data.title.trim() || undefined;
  } catch {
    // A blocked metadata request must not prevent caption imports.
  }
}
