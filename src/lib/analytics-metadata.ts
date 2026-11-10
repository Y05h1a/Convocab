import type { AnalyticsEvent } from "./analytics-schema";
import type { Lesson } from "./types";

export function saveMetadata(
  text: string,
  lesson?: Pick<Lesson, "id" | "source">,
) {
  const length = [...text.replace(/\s/g, "")].length;
  return {
    source: !lesson
      ? "unknown"
      : lesson.id === "sample"
        ? "sample"
        : lesson.source === "youtube"
          ? "youtube"
          : "audio",
    selectionLength: length <= 4 ? "1–4" : length <= 15 ? "5–15" : "16+",
  } as Pick<AnalyticsEvent, "source" | "selectionLength">;
}
export function lookupLatency(milliseconds: number): AnalyticsEvent["latency"] {
  return milliseconds < 1000
    ? "under 1s"
    : milliseconds < 3000
      ? "1–3s"
      : milliseconds < 10000
        ? "3–10s"
        : "10s+";
}
export function lookupFailure(error: unknown): AnalyticsEvent["failure"] {
  const status =
    error && typeof error === "object" && "status" in error
      ? error.status
      : undefined;
  if (status === 429 || status === 402) return "limit";
  if (status === 401 || status === 403) return "session";
  if (typeof status === "number" && status >= 500) return "service";
  if (typeof status === "number" && status >= 400) return "invalid";
  if (
    error instanceof TypeError ||
    (error instanceof Error &&
      ["AbortError", "TimeoutError"].includes(error.name))
  )
    return "network";
  return "other";
}
