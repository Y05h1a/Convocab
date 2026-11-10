import { HttpError } from "./http";

export async function providerError(
  response: Response,
  provider: "Gemini" | "AssemblyAI" | "Supadata",
  feature = provider === "Gemini"
    ? "Translation"
    : provider === "AssemblyAI"
      ? "Audio transcription"
      : "Video import",
) {
  if (response.ok) return;
  const payload = await response.json().catch(() => null);
  // AssemblyAI documents insufficient funds as HTTP 400, not just 402.
  const speechBalance =
    provider === "AssemblyAI" &&
    [400, 401].includes(response.status) &&
    typeof payload?.error === "string" &&
    /balance is negative|insufficient (funds|balance|credits)/i.test(
      payload.error,
    );
  if (response.status === 402 || speechBalance)
    throw new HttpError(
      503,
      `${feature} is paused for everyone: this demo’s credits are used up. Please try again later.`,
    );
  if (response.status === 429) {
    // Only a named daily quota warrants a tomorrow promise. Do not surface raw payloads.
    const daily =
      provider === "Gemini" &&
      /perday|per_day|requestsperday/i.test(
        JSON.stringify(payload?.error?.details || []),
      );
    throw new HttpError(
      429,
      daily
        ? `${feature} is paused for everyone: the demo’s daily service limit is reached. Try after midnight Pacific.`
        : `${feature} is temporarily limited for the whole demo. Please try again later.`,
    );
  }
  throw new HttpError(
    502,
    `${feature} is temporarily unavailable. Please try again later.`,
  );
}
