import { z } from "zod";

export const analyticsNames = [
  "page_view",
  "interaction",
  "visible_time",
  "workspace_view",
  "playback_started",
  "lookup_requested",
  "translation_received",
  "phrase_saved",
  "review_answered",
  "audio_submitted",
  "video_imported",
  "request_failed",
  "limit_reached",
  "lookup_failed",
  "transcription_completed",
  "transcription_failed",
  "feedback_clicked",
] as const;
export const analyticsEventSchema = z
  .object({
    eventId: z.string().uuid(),
    name: z.enum(analyticsNames),
    page: z.enum(["/", "/learn", "/feedback"]),
    visitorId: z.string().uuid().optional(),
    sessionId: z.string().uuid().optional(),
    detail: z
      .enum([
        "click",
        "scroll",
        "learn",
        "listen",
        "bank",
        "review",
        "custom",
        "goals",
        "social",
        "lookup",
        "upload",
        "video",
        "other",
      ])
      .optional(),
    seconds: z.number().int().min(1).max(30).optional(),
    source: z.enum(["sample", "youtube", "audio", "unknown"]).optional(),
    selectionLength: z.enum(["1–4", "5–15", "16+"]).optional(),
    latency: z.enum(["under 1s", "1–3s", "3–10s", "10s+"]).optional(),
    delivery: z.enum(["sample", "cache", "request"]).optional(),
    failure: z
      .enum(["limit", "session", "network", "service", "invalid", "other"])
      .optional(),
    funnelStep: z.number().int().min(1).max(5).optional(),
  })
  .strict()
  .superRefine((event, ctx) => {
    if (
      (!event.visitorId || !event.sessionId) &&
      (event.name !== "page_view" ||
        event.visitorId ||
        event.sessionId ||
        event.detail ||
        event.seconds ||
        event.source ||
        event.selectionLength ||
        event.latency ||
        event.delivery ||
        event.failure ||
        event.funnelStep)
    )
      ctx.addIssue({
        code: "custom",
        message: "Only unlinked page views are accepted without consent IDs.",
      });
    if ((event.name === "visible_time") !== (event.seconds !== undefined))
      ctx.addIssue({
        code: "custom",
        message: "Duration is only accepted for visible time.",
      });
    for (const [field, allowed] of [
      ["source", ["phrase_saved"]],
      ["selectionLength", ["phrase_saved"]],
      ["latency", ["translation_received", "lookup_failed"]],
      ["delivery", ["translation_received"]],
      ["failure", ["lookup_failed"]],
    ] as const) {
      if (
        event[field] !== undefined &&
        !(allowed as readonly string[]).includes(event.name)
      )
        ctx.addIssue({
          code: "custom",
          message: `Unexpected ${field} for this event.`,
        });
    }
  });
export type AnalyticsEvent = z.infer<typeof analyticsEventSchema>;
export type StoredAnalyticsEvent = AnalyticsEvent & { receivedAt: string };

export const funnelLabels = [
  "Visited",
  "Opened workspace",
  "Received translation",
  "Saved vocabulary",
  "Answered flashcard",
];
export const breakdownFields = [
  "source",
  "selectionLength",
  "latency",
  "delivery",
  "failure",
] as const;
export function engagementSummary(events: StoredAnalyticsEvent[]) {
  const sessions = new Map<string, { visitor: string; step: number }>();
  const breakdowns: Record<string, number> = {};
  for (const event of events) {
    if (!event.visitorId || !event.sessionId) continue;
    const key = `${event.visitorId}:${event.sessionId}`;
    const old = sessions.get(key);
    sessions.set(key, {
      visitor: event.visitorId,
      step: Math.max(old?.step ?? 0, event.funnelStep ?? 0),
    });
    for (const field of breakdownFields)
      if (event[field]) {
        const label = `${event.name} / ${field} / ${event[field]}`;
        breakdowns[label] = (breakdowns[label] ?? 0) + 1;
      }
  }
  const visits = new Map<string, number>();
  for (const session of sessions.values())
    visits.set(session.visitor, (visits.get(session.visitor) ?? 0) + 1);
  return {
    returningVisitors: [...visits.values()].filter((count) => count > 1).length,
    funnel: funnelLabels.map((label, index) => ({
      label,
      sessions: [...sessions.values()].filter((s) => s.step > index).length,
    })),
    breakdowns: Object.entries(breakdowns)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, count]) => ({ label, count })),
  };
}

export function estimateReach(
  uniqueVisitors: number,
  pageViews: number,
  unlinkedViews: number,
  sampleVisitors: number,
) {
  const consentedPageViews = pageViews - unlinkedViews;
  const viewsPerVisitor = sampleVisitors
    ? consentedPageViews / sampleVisitors
    : null;
  const additional =
    unlinkedViews === 0
      ? 0
      : viewsPerVisitor === null
        ? null
        : unlinkedViews / viewsPerVisitor;
  return {
    total: additional === null ? null : Math.round(uniqueVisitors + additional),
    additional: additional === null ? null : Math.round(additional),
    consentedPageViews,
    sampleVisitors,
    viewsPerVisitor,
    smallSample: unlinkedViews > 0 && sampleVisitors < 30,
  };
}

export function summarizeAnalytics(events: StoredAnalyticsEvent[]) {
  const pageVisitors = new Set<string>();
  const visitors = new Set<string>(),
    sessions = new Map<string, { visitor: string; interacted: boolean }>();
  const counts: Record<string, { events: number; visitors: Set<string> }> = {};
  const pages: Record<string, number> = {};
  const days: Record<string, { views: number; visitors: Set<string> }> = {};
  let unlinkedViews = 0,
    pageViews = 0,
    visibleSeconds = 0;
  for (const event of events) {
    const day = event.receivedAt.slice(0, 10);
    days[day] ??= { views: 0, visitors: new Set() };
    if (event.visitorId) {
      visitors.add(event.visitorId);
      days[day].visitors.add(event.visitorId);
    }
    if (event.sessionId && event.visitorId) {
      const session = sessions.get(event.sessionId) ?? {
        visitor: event.visitorId,
        interacted: false,
      };
      if (!["page_view", "visible_time", "workspace_view"].includes(event.name))
        session.interacted = true;
      sessions.set(event.sessionId, session);
    }
    if (event.name === "page_view") {
      pageViews++;
      days[day].views++;
      pages[event.page] = (pages[event.page] ?? 0) + 1;
      if (!event.visitorId) unlinkedViews++;
      else pageVisitors.add(event.visitorId);
    }
    if (event.name === "visible_time") visibleSeconds += event.seconds ?? 0;
    const label = event.detail ? `${event.name}: ${event.detail}` : event.name;
    counts[label] ??= { events: 0, visitors: new Set() };
    counts[label].events++;
    if (event.visitorId) counts[label].visitors.add(event.visitorId);
  }
  const engaged = new Set(
    [...sessions.values()].filter((s) => s.interacted).map((s) => s.visitor),
  );
  return {
    ...engagementSummary(events),
    reachEstimate: estimateReach(
      visitors.size,
      pageViews,
      unlinkedViews,
      pageVisitors.size,
    ),
    uniqueVisitors: visitors.size,
    pageViews,
    unlinkedViews,
    sessions: sessions.size,
    engagedVisitors: engaged.size,
    viewOnlyVisitors: [...visitors].filter((id) => !engaged.has(id)).length,
    viewOnlySessions: [...sessions.values()].filter((s) => !s.interacted)
      .length,
    visibleSeconds,
    pages,
    events: Object.entries(counts).map(([name, value]) => ({
      name,
      count: value.events,
      visitors: value.visitors.size,
    })),
    days: Object.entries(days)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, value]) => ({
        day,
        views: value.views,
        visitors: value.visitors.size,
      })),
  };
}

