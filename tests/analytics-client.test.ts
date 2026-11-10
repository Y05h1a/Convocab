import { afterEach, beforeEach, expect, it, vi } from "vitest";
function storage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => items.set(key, value),
    removeItem: (key: string) => items.delete(key),
  };
}
const fetchMock = vi.fn().mockResolvedValue({ ok: true });
beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  fetchMock.mockClear();
  vi.stubGlobal("localStorage", storage());
  vi.stubGlobal("sessionStorage", storage());
  vi.stubGlobal("window", { dispatchEvent: vi.fn() });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const sent = () =>
  fetchMock.mock.calls.flatMap((call) => JSON.parse(call[1].body).events);
it("advances the session funnel only in order, survives navigation and resets with the session", async () => {
  const analytics = await import("../src/lib/analytics-client");
  analytics.beginAnalyticsPage("/");
  analytics.chooseAnalytics("allow");
  analytics.trackAnalytics("review_answered");
  analytics.beginAnalyticsPage("/learn");
  analytics.trackAnalytics("phrase_saved");
  analytics.flushAnalytics();
  expect(sent().at(-1).funnelStep).toBe(2);
  analytics.trackAnalytics("translation_received");
  analytics.trackAnalytics("phrase_saved", undefined, undefined, {
    source: "sample",
    selectionLength: "5–15",
  });
  analytics.trackAnalytics("review_answered");
  analytics.flushAnalytics();
  expect(sent().at(-1).funnelStep).toBe(5);
  const session = sent().at(-1).sessionId;
  vi.advanceTimersByTime(31 * 60000);
  analytics.beginAnalyticsPage("/learn");
  expect(sent().at(-1).funnelStep).toBe(2);
  expect(sent().at(-1).sessionId).not.toBe(session);
});
it("sends an unlinked initial view but no feature events before consent", async () => {
  const analytics = await import("../src/lib/analytics-client");
  analytics.beginAnalyticsPage("/");
  analytics.trackAnalytics("phrase_saved");
  analytics.flushAnalytics();
  expect(sent()).toHaveLength(1);
  expect(sent()[0].visitorId).toBeUndefined();
  expect(localStorage.getItem("convocab-analytics-visitor")).toBeNull();
});
it("stores only a consent preference in the rendering cookie", async () => {
  vi.stubGlobal("document", { cookie: "" });
  vi.stubGlobal("location", { protocol: "https:" });
  const analytics = await import("../src/lib/analytics-client");
  analytics.beginAnalyticsPage("/");
  expect(document.cookie).toBe("");
  analytics.chooseAnalytics("allow");
  expect(document.cookie).toBe(
    "convocab-analytics-consent=allow; Path=/; Max-Age=7776000; SameSite=Lax; Secure",
  );
  expect(document.cookie).not.toContain(sent().at(-1).visitorId);
  analytics.chooseAnalytics("deny");
  expect(document.cookie).toContain("convocab-analytics-consent=deny;");
});
it("upgrades the current page without duplicating it and retains identity across navigation", async () => {
  const analytics = await import("../src/lib/analytics-client");
  analytics.beginAnalyticsPage("/");
  analytics.chooseAnalytics("allow");
  analytics.beginAnalyticsPage("/learn");
  analytics.trackAnalytics("phrase_saved");
  analytics.flushAnalytics();
  const events = sent();
  expect(events[0].eventId).toBe(events[1].eventId);
  expect(events[1].visitorId).toBe(events[2].visitorId);
  expect(events[3].name).toBe("phrase_saved");
});
it("withdrawal clears identifiers and queued feature events", async () => {
  const analytics = await import("../src/lib/analytics-client");
  analytics.beginAnalyticsPage("/");
  analytics.chooseAnalytics("allow");
  analytics.trackAnalytics("phrase_saved");
  analytics.chooseAnalytics("deny");
  analytics.trackAnalytics("review_answered");
  analytics.flushAnalytics();
  expect(
    sent().some(
      (e) => e.name === "phrase_saved" || e.name === "review_answered",
    ),
  ).toBe(false);
  expect(localStorage.getItem("convocab-analytics-visitor")).toBeNull();
  analytics.beginAnalyticsPage("/learn");
  expect(sent().at(-1).visitorId).toBeUndefined();
});
it("excludes dashboard and query strings and tolerates unavailable storage", async () => {
  const analytics = await import("../src/lib/analytics-client");
  analytics.beginAnalyticsPage("/analytics");
  expect(sent()).toHaveLength(0);
  vi.stubGlobal("localStorage", {
    getItem: () => {
      throw new Error("blocked");
    },
  });
  analytics.beginAnalyticsPage("/learn");
  expect(sent()[0].visitorId).toBeUndefined();
});
it("excludes admin test visits and drops queued events after consent withdrawal in another tab", async () => {
  const analytics = await import("../src/lib/analytics-client");
  analytics.beginAnalyticsPage("/");
  analytics.chooseAnalytics("allow");
  analytics.trackAnalytics("phrase_saved");
  localStorage.setItem("convocab-analytics-choice", "deny");
  analytics.flushAnalytics();
  expect(sent().some((e) => e.name === "phrase_saved")).toBe(false);
  const count = sent().length;
  localStorage.setItem("convocab-analytics-exclude", "true");
  analytics.beginAnalyticsPage("/learn");
  analytics.flushAnalytics();
  expect(sent()).toHaveLength(count);
});
