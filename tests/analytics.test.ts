import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  analyticsEventSchema,
  summarizeAnalytics,
} from "../src/lib/analytics-schema";
const visitor = "a55e3931-4e80-4ae5-8e6b-c8bd2f17320c",
  session = "94f33db6-0ffd-468f-83fb-e83dbff56f49";
const event = {
  eventId: "8193814d-d0fc-4384-b80d-0f3ffbb89a6d",
  name: "page_view" as const,
  page: "/" as const,
};
describe("analytics privacy and reporting", () => {
  it("estimates unlinked reach from the selected period's consented page views", () => {
    const base = { ...event, receivedAt: "2026-11-01T00:00:00Z" };
    const linked = Array.from({ length: 150 }, (_, i) => ({
      ...base,
      visitorId: `visitor-${i % 100}`,
      sessionId: `session-${i}`,
    }));
    const report = summarizeAnalytics([
      ...linked,
      ...Array.from({ length: 120 }, () => ({ ...base })),
      { ...linked[0], name: "phrase_saved" },
    ]);
    expect(report.uniqueVisitors).toBe(100);
    expect(report.reachEstimate).toEqual({
      total: 180,
      additional: 80,
      consentedPageViews: 150,
      sampleVisitors: 100,
      viewsPerVisitor: 1.5,
      smallSample: false,
    });
    expect(report.unlinkedViews).toBe(120);
  });
  it("does not invent a ratio without consented page views", () => {
    const base = { ...event, receivedAt: "2026-11-01T00:00:00Z" };
    expect(summarizeAnalytics([]).reachEstimate.total).toBe(0);
    const report = summarizeAnalytics([
      base,
      { ...base, visitorId: visitor, sessionId: session, name: "phrase_saved" },
    ]);
    expect(report.uniqueVisitors).toBe(1);
    expect(report.reachEstimate.total).toBeNull();
    expect(report.reachEstimate.viewsPerVisitor).toBeNull();
  });
  it("keeps measured reach when all views are linked and flags small estimates", () => {
    const base = { ...event, receivedAt: "2026-11-01T00:00:00Z" };
    const linked = { ...base, visitorId: visitor, sessionId: session };
    expect(summarizeAnalytics([linked, linked]).reachEstimate.total).toBe(1);
    const estimate = summarizeAnalytics([
      linked,
      linked,
      linked,
      base,
      base,
    ]).reachEstimate;
    expect(estimate.total).toBe(2);
    expect(estimate.viewsPerVisitor).toBe(3);
    expect(estimate.smallSample).toBe(true);
  });
  it("accepts only unlinked page views without consent identifiers", () => {
    expect(analyticsEventSchema.safeParse(event).success).toBe(true);
    expect(
      analyticsEventSchema.safeParse({ ...event, name: "phrase_saved" })
        .success,
    ).toBe(false);
    expect(
      analyticsEventSchema.safeParse({ ...event, visitorId: visitor }).success,
    ).toBe(false);
  });
  it("rejects arbitrary text, routes, identity fields and oversized time", () => {
    for (const addition of [
      { text: "private" },
      { email: "test" },
      { page: "/learn?token=secret" },
      { detail: "private filename" },
      { seconds: 900 },
    ])
      expect(
        analyticsEventSchema.safeParse({ ...event, ...addition }).success,
      ).toBe(false);
  });
  it("deduplicates visitors across days without counting unlinked views as people", () => {
    const report = summarizeAnalytics([
      { ...event, receivedAt: "2026-11-01T00:00:00Z" },
      {
        ...event,
        visitorId: visitor,
        sessionId: session,
        receivedAt: "2026-11-02T00:00:00Z",
      },
      {
        ...event,
        visitorId: visitor,
        sessionId: "other-session",
        receivedAt: "2026-11-03T00:00:00Z",
      },
    ]);
    expect(report.uniqueVisitors).toBe(1);
    expect(report.unlinkedViews).toBe(1);
    expect(report.pageViews).toBe(3);
    expect(report.viewOnlySessions).toBe(2);
    expect(report.viewOnlyVisitors).toBe(1);
  });
  it("visible time and workspace navigation alone do not invent feature engagement", () => {
    const base = {
      ...event,
      visitorId: visitor,
      sessionId: session,
      receivedAt: new Date().toISOString(),
    };
    const report = summarizeAnalytics([
      base,
      { ...base, name: "visible_time", seconds: 15 },
      { ...base, name: "phrase_saved" },
    ]);
    expect(report.visibleSeconds).toBe(15);
    expect(report.engagedVisitors).toBe(1);
    expect(report.viewOnlySessions).toBe(0);
  });
});
const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  read: vi.fn(),
  admin: vi.fn(),
}));
vi.mock("@/lib/analytics-store", () => ({
  analyticsEnabled: () => true,
  localAnalytics: () => true,
  saveAnalytics: mocks.save,
  reportAnalytics: mocks.read,
}));
vi.mock("@/lib/analytics-access", () => ({ analyticsAccess: mocks.admin }));
import { GET, POST } from "../src/app/api/analytics/route";
beforeEach(() => {
  vi.resetAllMocks();
  mocks.read.mockResolvedValue(summarizeAnalytics([]));
  mocks.admin.mockResolvedValue(401);
});
function request(body: unknown, origin = "http://localhost:3000") {
  return new Request("http://localhost:3000/api/analytics", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
it("protects reports and never returns raw identifiers", async () => {
  expect(
    (await GET(new Request("http://localhost:3000/api/analytics"))).status,
  ).toBe(401);
  expect(mocks.read).not.toHaveBeenCalled();
  mocks.admin.mockResolvedValue(200);
  mocks.read.mockResolvedValue(
    summarizeAnalytics([
      {
        ...event,
        visitorId: visitor,
        sessionId: session,
        receivedAt: new Date().toISOString(),
      },
    ]),
  );
  const response = await GET(
    new Request("http://localhost:3000/api/analytics"),
  );
  expect(await response.text()).not.toContain(visitor);
  expect(response.headers.get("cache-control")).toContain("no-store");
});
it.each([401, 403, 503])(
  "awaits authorization and rejects access status %i before reading storage",
  async (status) => {
    mocks.admin.mockResolvedValue(status);
    const response = await GET(
      new Request("http://localhost:3000/api/analytics", {
        headers: { authorization: "Bearer old-admin-token" },
      }),
    );
    expect(response.status).toBe(status);
    expect(mocks.read).not.toHaveBeenCalled();
  },
);
it("returns a summary above the old 100,000-event ceiling", async () => {
  mocks.admin.mockResolvedValue(200);
  mocks.read.mockResolvedValue({
    ...summarizeAnalytics([]),
    pageViews: 200001,
  });
  const response = await GET(
    new Request("http://localhost:3000/api/analytics"),
  );
  expect(response.status).toBe(200);
  expect((await response.json()).pageViews).toBe(200001);
});
it("rejects cross-origin requests, private payloads and large requests", async () => {
  expect(
    (await POST(request({ events: [event] }, "https://other.test"))).status,
  ).toBe(403);
  expect(
    (await POST(request({ events: [{ ...event, text: "private" }] }))).status,
  ).toBe(400);
  expect((await POST(request({ padding: "a".repeat(13000) }))).status).toBe(
    413,
  );
  expect(mocks.save).not.toHaveBeenCalled();
});
it("records page views without requiring a login or guest session", async () => {
  expect((await POST(request({ events: [event] }))).status).toBe(204);
  expect(mocks.save).toHaveBeenCalledWith([event], true);
});
