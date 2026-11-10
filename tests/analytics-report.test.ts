import { expect, it, vi } from "vitest";
import { aggregate } from "mingo";
import type { Collection, Document } from "mongodb";
import { aggregateAnalytics } from "../src/lib/analytics-report";
import {
  summarizeAnalytics,
  type StoredAnalyticsEvent,
} from "../src/lib/analytics-schema";

function collection(events: StoredAnalyticsEvent[]) {
  const run = vi.fn((pipeline: Document[], options: unknown) => ({
    toArray: async () => aggregate(events, pipeline),
  }));
  return { source: { aggregate: run } as unknown as Collection, run };
}
const base: StoredAnalyticsEvent = {
  eventId: "event",
  name: "page_view",
  page: "/",
  receivedAt: "2026-11-01T00:00:00Z",
};
function ordered(report: ReturnType<typeof summarizeAnalytics>) {
  return {
    ...report,
    events: report.events.sort((a, b) => a.name.localeCompare(b.name)),
  };
}
it("matches existing metrics across days, sessions, passive views, details and consent states", async () => {
  const linked = { ...base, visitorId: "one", sessionId: "first" };
  const events: StoredAnalyticsEvent[] = [
    base,
    linked,
    { ...linked, name: "visible_time", seconds: 15 },
    { ...linked, name: "workspace_view", detail: "learn" },
    { ...linked, name: "lookup_requested" },
    {
      ...linked,
      page: "/learn",
      sessionId: "second",
      receivedAt: "2026-11-02T00:00:00Z",
    },
    { ...linked, visitorId: "two", sessionId: "third" },
    {
      ...linked,
      visitorId: "three",
      sessionId: "fourth",
      name: "phrase_saved",
    },
    { ...base, page: "/feedback" },
  ];
  const { source, run } = collection([
    ...events,
    { ...base, receivedAt: "2000-01-01" },
  ]);
  const result = await aggregateAnalytics(source, "2026-11-01");
  expect(ordered(result)).toEqual(ordered(summarizeAnalytics(events)));
  expect(JSON.stringify(result)).not.toContain('"visitorId"');
  for (const [pipeline, options] of run.mock.calls) {
    expect(JSON.stringify(pipeline)).not.toMatch(/\$limit|\$addToSet|\$facet/);
    expect(options).toEqual({ allowDiskUse: true, maxTimeMS: 30000 });
  }
});
it("returns complete summaries for more than 100,000 events", async () => {
  const events = Array.from({ length: 100005 }, (_, i) => ({
    ...base,
    eventId: String(i),
    ...(i % 3
      ? { visitorId: `visitor-${i % 400}`, sessionId: `session-${i % 900}` }
      : {}),
  }));
  const { source } = collection(events);
  const result = await aggregateAnalytics(source, "2026-11-01");
  expect(ordered(result)).toEqual(ordered(summarizeAnalytics(events)));
  expect(result.pageViews).toBe(100005);
}, 30000);
it("aggregates ordered session progress, returning browsers and safe metadata without raw IDs", async () => {
  const linked = { ...base, visitorId: "a", sessionId: "one" };
  const events: StoredAnalyticsEvent[] = [
    { ...linked, funnelStep: 2 },
    {
      ...linked,
      name: "translation_received",
      funnelStep: 3,
      latency: "1–3s",
      delivery: "request",
    },
    {
      ...linked,
      name: "phrase_saved",
      funnelStep: 4,
      source: "youtube",
      selectionLength: "5–15",
    },
    { ...linked, name: "review_answered", funnelStep: 5 },
    { ...linked, sessionId: "two", funnelStep: 2 },
    {
      ...linked,
      visitorId: "b",
      sessionId: "three",
      name: "lookup_failed",
      failure: "network",
      latency: "10s+",
      funnelStep: 2,
    },
    base,
  ];
  const { source } = collection(events);
  const report = await aggregateAnalytics(source, "2026-11-01");
  expect(ordered(report)).toEqual(ordered(summarizeAnalytics(events)));
  expect(report.returningVisitors).toBe(1);
  expect(report.funnel.map((step) => step.sessions)).toEqual([3, 3, 1, 1, 1]);
  expect(report.breakdowns).toContainEqual({
    label: "phrase_saved / source / youtube",
    count: 1,
  });
});
it("handles empty and unlinked-only periods without inventing unique visitors", async () => {
  for (const events of [[], [base, base]]) {
    const { source } = collection(events);
    expect(await aggregateAnalytics(source, "2026-11-01")).toEqual(
      summarizeAnalytics(events),
    );
  }
});
