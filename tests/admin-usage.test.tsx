import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
const state = vi.hoisted(() => ({ counts: new Map<string, number>() }));
vi.mock("@/lib/db", () => ({
  database: async () => ({
    collection: () => ({
      findOneAndUpdate: async ({ _id }: { _id: string }) => {
        const count = (state.counts.get(_id) ?? 0) + 1;
        state.counts.set(_id, count);
        return { count };
      },
      find: ({ _id }: { _id: { $in: string[] } }) => ({
        toArray: async () =>
          _id.$in.map((key) => ({
            _id: key,
            count: state.counts.get(key) ?? 0,
          })),
      }),
    }),
  }),
}));
import { limited, usageStatus } from "../src/lib/http";
import { isAdmin } from "../src/lib/admin";
import { DemoUsage } from "../src/components/demo-usage";
beforeEach(() => {
  state.counts.clear();
  vi.stubEnv("ANALYTICS_OWNER_USER_ID", "user_owner");
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-17T20:00:00Z"));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});
it("exempts only the configured owner from personal limits while counting shared use", async () => {
  state.counts.set("user_owner:lookups:2026-11-17", 50);
  state.counts.set("user_other:lookups:2026-11-17", 100);
  await limited("user_owner", "lookups", 50);
  expect(state.counts.get("user_owner:lookups:2026-11-17")).toBe(50);
  expect(state.counts.get("shared:lookups:2026-11-17")).toBe(1);
  expect(state.counts.get("shared:lookups:2026-11")).toBe(1);
  await expect(limited("user_other", "lookups", 50)).rejects.toThrow(
    "Your daily",
  );
  await expect(limited("user_owner", "saves", 0)).resolves.toBeUndefined();
});
it("keeps shared budgets enforced for the owner and reports shared capacity", async () => {
  state.counts.set("shared:uploads:2026-11-17", 20);
  state.counts.set("shared:lookups:2026-11", 12000);
  await expect(limited("user_owner", "uploads", 2)).rejects.toThrow(
    "Demo-wide daily",
  );
  await expect(limited("user_owner", "lookups", 50)).rejects.toThrow(
    "Demo-wide monthly",
  );
  const rows = await usageStatus("user_owner");
  expect(rows.find((row) => row.action === "uploads")).toMatchObject({
    scope: "shared",
    limit: 20,
    remaining: 0,
    blocked: true,
  });
  expect(rows.find((row) => row.action === "lookups")).toMatchObject({
    monthlyLimit: 12000,
    monthlyRemaining: 0,
    blocked: true,
  });
  expect((await usageStatus("user_other"))[0]).not.toHaveProperty("scope");
});
it("does not grant an exemption for absent or malformed owner configuration", () => {
  vi.stubEnv("ANALYTICS_OWNER_USER_ID", "");
  expect(isAdmin("")).toBe(false);
  vi.stubEnv("ANALYTICS_OWNER_USER_ID", "guest-test");
  expect(isAdmin("guest-test")).toBe(false);
});
it("renders overall counters for the owner instead of personal allowance tables", async () => {
  const html = renderToStaticMarkup(
    <DemoUsage
      rows={await usageStatus("user_owner")}
      online
      signedIn
      unavailable={false}
    />,
  );
  expect(html).toContain("Overall demo usage");
  expect(html).toContain("0/600 today");
  expect(html).toContain("0/12000");
  expect(html).not.toContain("Daily demo allowances");
});

