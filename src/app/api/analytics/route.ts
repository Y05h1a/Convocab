import { z } from "zod";
import { analyticsEventSchema } from "@/lib/analytics-schema";
import {
  analyticsEnabled,
  localAnalytics,
  reportAnalytics,
  saveAnalytics,
} from "@/lib/analytics-store";
import { analyticsAccess } from "@/lib/analytics-access";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const headers = { "Cache-Control": "private, no-store" };
const batch = z
  .object({ events: z.array(analyticsEventSchema).min(1).max(20) })
  .strict();
const rates = new Map<string, { count: number; until: number }>();
export async function POST(request: Request) {
  if (!analyticsEnabled()) return new Response(null, { status: 204, headers });
  const origin = request.headers.get("origin");
  const url = new URL(request.url);
  const localOrigin =
    localAnalytics(request) &&
    origin &&
    ["http://localhost:" + url.port, "http://127.0.0.1:" + url.port].includes(
      origin,
    );
  if (origin !== url.origin && !localOrigin)
    return new Response(null, { status: 403, headers });
  if (
    /bot|crawler|spider|headless/i.test(request.headers.get("user-agent") ?? "")
  )
    return new Response(null, { status: 204, headers });
  try {
    // Bound the stream rather than trusting Content-Length.
    const reader = request.body?.getReader();
    if (!reader) return new Response(null, { status: 400, headers });
    let bytes = 0,
      text = "";
    const decoder = new TextDecoder();
    while (true) {
      const item = await reader.read();
      if (item.done) break;
      bytes += item.value.byteLength;
      if (bytes > 12000) {
        await reader.cancel();
        return new Response(null, { status: 413, headers });
      }
      text += decoder.decode(item.value, { stream: true });
    }
    text += decoder.decode();
    const parsed = batch.safeParse(JSON.parse(text));
    if (!parsed.success) return new Response(null, { status: 400, headers });
    // Best-effort per-process abuse bound; no IP addresses or user agents persisted.
    const key = parsed.data.events[0].visitorId ?? "unlinked";
    const now = Date.now();
    for (const [id, entry] of rates) if (entry.until <= now) rates.delete(id);
    const limit = key === "unlinked" ? 1000 : 240;
    const rate = rates.get(key) ?? { count: 0, until: now + 60000 };
    rate.count += parsed.data.events.length;
    rates.set(key, rate);
    if (rate.count > limit || rates.size > 5000)
      return new Response(null, { status: 429, headers });
    await saveAnalytics(parsed.data.events, localAnalytics(request));
    return new Response(null, { status: 204, headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
export async function GET(request: Request) {
  if (!analyticsEnabled())
    return Response.json(
      { error: "Analytics is disabled." },
      { status: 404, headers },
    );
  const access = await analyticsAccess(new URL(request.url).host);
  if (access !== 200)
    return Response.json(
      {
        error:
          access === 401
            ? "Sign in with the owner's account."
            : "Analytics access is unavailable for this account.",
      },
      { status: access, headers },
    );
  const days = Number(new URL(request.url).searchParams.get("days") ?? 90);
  if (![7, 30, 90].includes(days))
    return new Response(null, { status: 400, headers });
  try {
    const report = await reportAnalytics(
      localAnalytics(request),
      new Date(Date.now() - days * 86400000).toISOString(),
    );
    return Response.json(
      {
        ...report,
        daysSelected: days,
        storage: localAnalytics(request) ? "Local file" : "MongoDB",
      },
      { headers },
    );
  } catch {
    return Response.json(
      { error: "Analytics storage is unavailable." },
      { status: 503, headers },
    );
  }
}
