import { HttpError } from "./http";

export async function providerError(
  response: Response,
  provider: "Gemini" | "AssemblyAI" | "Supadata",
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
      `${provider} credits are exhausted. Use saved material while the demo budget is renewed.`,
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
        ? "Gemini daily quota reached. Try after midnight Pacific; saved material still works."
        : `${provider} is rate-limited. Try later; saved material still works.`,
    );
  }
  throw new HttpError(
    502,
    `${provider} is unavailable. Try later or use saved material.`,
  );
}
