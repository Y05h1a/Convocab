import { providerError } from "./provider-errors";
import { usageCount } from "./http";
import { usageDay } from "./usage-policy";
import "server-only";
import {
  fetchTranscript,
  YoutubeTranscriptNotAvailableLanguageError,
} from "youtube-transcript";
import { z } from "zod";
import { HttpError } from "./http";
import {
  cleanCaption,
  MAX_CAPTION_CHARS,
  MAX_CAPTION_SECONDS,
} from "./youtube";
import { mandarin } from "./mandarin";
import type { Segment } from "./types";
import { cachedYouTubeCaptions } from "./caption-cache";

const chinese = /^(zh|cmn)(-|$)/i;
const rowsSchema = z
  .array(
    z.object({
      text: z.string().max(12000),
      offset: z.number().finite().nonnegative(),
      duration: z.number().finite().positive(),
      lang: z.string().optional(),
    }),
  )
  .min(1)
  .max(5000);
export function captionSegments(input: unknown, divisor: number): Segment[] {
  // Providers can return valid cues out of order. Playback and selection need
  // chronological order; equal timestamps retain their provider text order.
  const rows = rowsSchema.parse(input).sort((a, b) => a.offset - b.offset);
  let total = 0;
  const segments: Segment[] = [];
  for (const row of rows) {
    const text = cleanCaption(row.text);
    if (!text) continue;
    total += text.length;
    const start = row.offset / divisor;
    const end = (row.offset + row.duration) / divisor;
    if (
      text.length > 1200 ||
      total > MAX_CAPTION_CHARS ||
      end > MAX_CAPTION_SECONDS
    )
      throw new HttpError(
        422,
        "This transcript is too large. Choose a video with captions under two hours and 100,000 characters.",
      );
    const previous = segments.at(-1);
    if (previous && start === previous.start) {
      previous.text = `${previous.text} ${text}`;
      if (previous.text.length > 1200) throw new Error("Caption too long");
      Object.assign(previous, mandarin(previous.text));
      previous.end = Math.max(previous.end, end);
    } else
      segments.push({
        id: `caption-${segments.length}`,
        start,
        end,
        ...mandarin(text),
      });
  }
  if (!segments.length) throw new Error("Empty captions");
  // Rolling captions may overlap; switch highlighting to the newest cue.
  return segments.map((cue, index) => ({
    ...cue,
    end: Math.min(cue.end, segments[index + 1]?.start ?? cue.end),
  }));
}
async function boundedText(response: Response, max: number): Promise<string> {
  if (!response.body) throw new Error("Empty response");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0,
    text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      total += value.byteLength;
      if (total > max) throw new Error("Provider response too large");
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
}

async function openSource(videoId: string) {
  const signal = AbortSignal.timeout(12_000);
  const responses = new Map<
    string,
    { text: string; status: number; headers: Headers }
  >();
  let divisor = 1;
  let title: string | undefined;
  const fetcher: typeof fetch = async (input, init) => {
    signal.throwIfAborted();
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (
      url.protocol !== "https:" ||
      !(
        url.hostname === "youtube.com" || url.hostname.endsWith(".youtube.com")
      ) ||
      url.username ||
      url.password ||
      url.port
    )
      throw new Error("Invalid caption endpoint");
    const key = `${url.href}:${init?.body || ""}`;
    let cached = responses.get(key);
    if (!cached) {
      const response = await fetch(url, {
        ...init,
        redirect: "error",
        signal,
        cache: "no-store",
      });
      cached = {
        text: await boundedText(response, 5_000_000),
        status: response.status,
        headers: response.headers,
      };
      responses.set(key, cached);
    }
    // v1.3.1 returns milliseconds for srv3 XML and seconds for classic XML.
    if (url.pathname.includes("timedtext"))
      divisor = /<p\s+t="\d+"/.test(cached.text) ? 1000 : 1;
    if (url.pathname.includes("/youtubei/")) {
      try {
        title = JSON.parse(cached.text).videoDetails?.title;
      } catch {
        /* extractor handles invalid responses */
      }
    }
    return new Response(cached.text, {
      status: cached.status,
      headers: cached.headers,
    });
  };
  for (const lang of ["zh-Hans", "zh-Hant", "zh", "zh-TW", "zh-CN", "cmn"]) {
    try {
      const rows = await fetchTranscript(videoId, { lang, fetch: fetcher });
      if (
        !rows.length ||
        rows.some((row) => !row.lang || !chinese.test(row.lang))
      )
        throw new Error("No Chinese captions");
      return {
        segments: captionSegments(rows, divisor),
        language: rows[0].lang!,
        title,
        provider: "open-source" as const,
      };
    } catch (error) {
      if (error instanceof YoutubeTranscriptNotAvailableLanguageError) continue;
      throw error;
    }
  }
  throw new Error("No Chinese captions");
}

async function supadata(videoId: string) {
  const signal = AbortSignal.timeout(25_000);
  const url = new URL("https://api.supadata.ai/v1/transcript");
  url.search = new URLSearchParams({
    url: `https://www.youtube.com/watch?v=${videoId}`,
    mode: "native",
    text: "false",
    lang: "zh",
  }).toString();
  const get = async (endpoint: URL) => {
    const response = await fetch(endpoint, {
      headers: { "x-api-key": process.env.SUPADATA_API_KEY! },
      signal,
      cache: "no-store",
      redirect: "error",
    });
    if (response.status === 429 || response.status === 402)
      await providerError(response, "Supadata");
    if (response.status === 401 || response.status === 403)
      throw new HttpError(
        503,
        "The backup caption service is not available. Ask the app administrator to check its configuration.",
      );
    if (response.status === 206 || response.status === 404)
      throw new HttpError(
        422,
        "No accessible Chinese captions were found for this video. Try another captioned Mandarin video.",
      );
    if (!response.ok) throw new Error("Caption provider failed");
    return {
      status: response.status,
      data: JSON.parse(await boundedText(response, 2_000_000)),
    };
  };
  const resolveResult = async (endpoint: URL) => {
    const configured = Number(process.env.SUPADATA_MONTHLY_CAP ?? "100");
    const cap =
      Number.isSafeInteger(configured) && configured >= 0 ? configured : 100;
    await usageCount(
      "shared:supadata:" + usageDay().slice(0, 7),
      cap,
      "Supadata monthly caption allowance used. Open an existing lesson or upload audio.",
      35,
    );
    let { status, data } = await get(endpoint);
    if (status === 202) {
      const job = z.object({ jobId: z.string().min(1).max(200) }).parse(data);
      const endpoint = new URL(
        `https://api.supadata.ai/v1/transcript/${encodeURIComponent(job.jobId)}`,
      );
      do {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        ({ data } = await get(endpoint));
        if (data.status === "failed") throw new Error("Caption job failed");
      } while (data.status !== "completed");
      data = data.result ?? data;
    }
    return data;
  };
  let data = await resolveResult(url);
  if (
    typeof data.lang === "string" &&
    !chinese.test(data.lang) &&
    Array.isArray(data.availableLangs)
  ) {
    const alternative = data.availableLangs.find(
      (lang: unknown) => typeof lang === "string" && chinese.test(lang),
    );
    if (alternative) {
      url.searchParams.set("lang", alternative);
      data = await resolveResult(url);
    }
  }
  if (typeof data.lang !== "string" || !chinese.test(data.lang))
    throw new HttpError(
      422,
      "This video does not have accessible Chinese captions. Choose a Mandarin caption track or another video.",
    );
  const rows = rowsSchema.parse(data.content);
  if (rows.some((row) => row.lang && !chinese.test(row.lang)))
    throw new Error("Unexpected caption language");
  return {
    segments: captionSegments(rows, 1000),
    language: data.lang as string,
    provider: "supadata" as const,
  };
}

export async function retrieveYouTubeCaptions(videoId: string) {
  if (!/^[\w-]{11}$/.test(videoId))
    throw new HttpError(400, "Invalid YouTube video ID.");
  // Explicit provider test mode must neither read nor populate the shared cache.
  if (process.env.YOUTUBE_FORCE_SUPADATA === "true")
    return retrieveUncached(videoId);
  return cachedYouTubeCaptions(videoId, () => retrieveUncached(videoId));
}

async function retrieveUncached(videoId: string) {
  const forceSupadata = process.env.YOUTUBE_FORCE_SUPADATA === "true";
  if (!forceSupadata) {
    try {
      return await openSource(videoId);
    } catch (error) {
      if (error instanceof HttpError && error.status === 422) throw error;
    }
  }
  if (!process.env.SUPADATA_API_KEY)
    throw new HttpError(
      503,
      forceSupadata
        ? "Supadata test mode is enabled, but SUPADATA_API_KEY is missing. Configure the key or disable YOUTUBE_FORCE_SUPADATA."
        : "Direct caption retrieval failed. Try another captioned Mandarin video, or ask the app administrator to configure the optional Supadata fallback.",
    );
  try {
    return await supadata(videoId);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(
      502,
      "Chinese captions could not be retrieved. Try another video or retry later. No audio transcription was requested.",
    );
  }
}
