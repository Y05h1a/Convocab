import { afterEach, beforeEach, expect, it, vi } from "vitest";
const fs = vi.hoisted(() => ({
  readFile: vi.fn(),
  writeFile: vi.fn(),
  rename: vi.fn(),
  mkdir: vi.fn(),
}));
vi.mock("node:fs/promises", () => fs);
vi.mock("@/lib/db", () => ({ database: vi.fn() }));
import {
  localAnalytics,
  saveAnalytics,
  readAnalytics,
  reportAnalytics,
} from "../src/lib/analytics-store";
const event = {
  eventId: "8193814d-d0fc-4384-b80d-0f3ffbb89a6d",
  name: "page_view" as const,
  page: "/" as const,
};
let content: string;
beforeEach(() => {
  vi.resetAllMocks();
  content = "[]";
  fs.readFile.mockImplementation(async () => content);
  fs.writeFile.mockImplementation(async (_file, data) => {
    content = data;
  });
});
afterEach(() => vi.unstubAllEnvs());
it("deduplicates consent upgrades and does not erase IDs on an out-of-order retry", async () => {
  await saveAnalytics([event], true);
  await saveAnalytics(
    [{ ...event, visitorId: "visitor", sessionId: "session" }],
    true,
  );
  await saveAnalytics([event], true);
  const rows = await readAnalytics(true, "2000-01-01");
  expect(rows).toHaveLength(1);
  expect(rows[0].visitorId).toBe("visitor");
});
it("serializes simultaneous writes and expires old local rows", async () => {
  content = JSON.stringify([
    { ...event, eventId: "old", receivedAt: "2000-01-01" },
  ]);
  await Promise.all([
    saveAnalytics([event], true),
    saveAnalytics([{ ...event, eventId: "another" }], true),
  ]);
  const rows = await readAnalytics(true, "2000-01-01");
  expect(rows).toHaveLength(2);
  expect(rows.some((row) => row.eventId === "old")).toBe(false);
});
it("never enables local storage in production or Mongo mode", () => {
  const request = new Request("http://localhost:3000/api/analytics");
  vi.stubEnv("NODE_ENV", "production");
  expect(localAnalytics(request)).toBe(false);
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("ANALYTICS_STORAGE", "mongodb");
  expect(localAnalytics(request)).toBe(false);
});
it("keeps and reports local data beyond 100,000 events", async () => {
  const receivedAt = new Date().toISOString();
  content = JSON.stringify(
    Array.from({ length: 100001 }, (_, i) => ({
      ...event,
      eventId: String(i),
      receivedAt,
    })),
  );
  await saveAnalytics([{ ...event, eventId: "new-event" }], true);
  const report = await reportAnalytics(true, "2000-01-01");
  expect(report.pageViews).toBe(100002);
  expect(report.unlinkedViews).toBe(100002);
});
