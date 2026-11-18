import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  read: vi.fn(),
  count: vi.fn(),
  access: vi.fn(),
  enabled: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  database: async () => ({ collection: () => ({ find: mocks.read }) }),
}));
vi.mock("@clerk/nextjs/server", () => ({
  clerkClient: async () => ({ users: { getCount: mocks.count } }),
}));
vi.mock("@/lib/analytics-access", () => ({ analyticsAccess: mocks.access }));
vi.mock("@/lib/analytics-store", () => ({ analyticsEnabled: mocks.enabled }));
import {
  sharedUsageDefinitions,
  sharedUsageReport,
} from "../src/lib/shared-usage";
import { GET } from "../src/app/api/analytics/limits/route";
beforeEach(() => {
  vi.stubEnv("LOCAL_PREVIEW", "false");
  vi.stubEnv("CLERK_SECRET_KEY", "sk_test_placeholder");
  vi.stubEnv("SUPADATA_MONTHLY_CAP", "100");
  mocks.read.mockReset().mockReturnValue({ toArray: async () => [] });
  mocks.count.mockReset().mockResolvedValue(95);
  mocks.access.mockResolvedValue(200);
  mocks.enabled.mockReturnValue(true);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});
it("uses Pacific dates across UTC month boundaries and daylight saving time", () => {
  expect(sharedUsageDefinitions(new Date("2026-12-01T07:59:00Z"))[0].key).toBe(
    "shared:lookups:2026-11-30",
  );
  expect(sharedUsageDefinitions(new Date("2026-07-01T07:00:00Z"))[1].key).toBe(
    "shared:lookups:2026-07",
  );
});
it("reports shared and guest pools with bounded remaining capacity", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-11T20:00:00Z"));
  mocks.read.mockReturnValue({
    toArray: async () => [
      { _id: "shared:lookups:2026-11-11", count: 601 },
      { _id: "guest-shared-budget:guest-lookups:2026-11-11", count: 160 },
      { _id: "shared:supadata:2026-11", count: 80 },
    ],
  });
  const report = await sharedUsageReport();
  expect(report.rows).toHaveLength(17);
  expect(report.rows[0]).toMatchObject({ used: 601, remaining: 0, limit: 600 });
  expect(
    report.rows.find(
      (row) => row.label === "Translations" && row.scope === "Guests only",
    ),
  ).toMatchObject({ used: 160, remaining: 40 });
  expect(report.rows.at(-1)).toMatchObject({ used: 80, remaining: 20 });
  expect(report.accounts).toEqual({ used: 95, limit: 100 });
  expect(mocks.read).toHaveBeenCalledTimes(1);
});
it("does not mistake unavailable storage for unused capacity", async () => {
  mocks.read.mockImplementation(() => {
    throw new Error("offline");
  });
  const report = await sharedUsageReport();
  expect(
    report.rows.every((row) => row.used === null && row.remaining === null),
  ).toBe(true);
  expect(report.accounts.used).toBe(95);
});
it("isolates Clerk failures from usage counters", async () => {
  mocks.count.mockRejectedValue(new Error("offline"));
  const report = await sharedUsageReport();
  expect(report.accounts.used).toBeNull();
  expect(report.rows[0].used).toBe(0);
});
it("honors a disabled Supadata cap and rejects invalid configuration", () => {
  vi.stubEnv("SUPADATA_MONTHLY_CAP", "0");
  expect(sharedUsageDefinitions().at(-1)?.limit).toBe(0);
  vi.stubEnv("SUPADATA_MONTHLY_CAP", "-1");
  expect(sharedUsageDefinitions().at(-1)?.limit).toBe(100);
});
it.each([401, 403, 503])(
  "denies non-owner access before reading counters (%i)",
  async (status) => {
    mocks.access.mockResolvedValue(status);
    const response = await GET(
      new Request("https://convocab.example/api/analytics/limits"),
    );
    expect(response.status).toBe(status);
    expect(mocks.read).not.toHaveBeenCalled();
    expect(mocks.count).not.toHaveBeenCalled();
  },
);
it("returns private uncached owner reports", async () => {
  const response = await GET(
    new Request("https://convocab.example/api/analytics/limits"),
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect((await response.json()).rows).toHaveLength(17);
});
