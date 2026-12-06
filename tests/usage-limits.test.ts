import { beforeEach, afterEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  counts: new Map<string, number>(),
  fail: false,
}));
vi.mock("@/lib/db", () => ({
  database: async () => ({
    collection: () => ({
      findOneAndUpdate: async ({ _id }: { _id: string }) => {
        if (state.fail) throw new Error("Database unavailable");
        const count = (state.counts.get(_id) || 0) + 1;
        state.counts.set(_id, count);
        return { count };
      },
      find: ({ _id }: { _id: { $in: string[] } }) => ({
        toArray: async () =>
          _id.$in.map((key) => ({
            _id: key,
            count: state.counts.get(key) || 0,
          })),
      }),
      findOne: async ({ _id }: { _id: string }) => ({
        count: state.counts.get(_id) || 0,
      }),
    }),
  }),
}));
import { limited, usageStatus } from "../src/lib/http";
import { usageDay } from "../src/lib/usage-policy";
import { providerError } from "../src/lib/provider-errors";
beforeEach(() => {
  state.counts.clear();
  state.fail = false;
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-06T20:00:00Z"));
});
afterEach(() => vi.useRealTimers());
it("allows only 100 translations even with parallel attempts", async () => {
  const results = await Promise.allSettled(
    Array.from({ length: 115 }, () => limited("user", "lookups", 150)),
  );
  expect(
    results.filter((result) => result.status === "fulfilled"),
  ).toHaveLength(100);
  const row = (await usageStatus("user")).find(
    (row) => row.action === "lookups",
  );
  expect(row).toMatchObject({ blocked: true, remaining: 0, limit: 100 });
});
it("blocks another user at the shared monthly cap and keeps other services available", async () => {
  state.counts.set("shared:lookups:2026-11", 12000);
  await expect(limited("other", "lookups", 150)).rejects.toThrow(
    "monthly translation",
  );
  await expect(limited("other", "uploads", 10)).resolves.toBeUndefined();
});
it("has a stricter guest translation allowance and exposes the guest shared cap", async () => {
  const results = await Promise.allSettled(
    Array.from({ length: 32 }, () => limited("guest-test", "lookups", 150)),
  );
  expect(
    results.filter((result) => result.status === "fulfilled"),
  ).toHaveLength(30);
  state.counts.set("guest-shared-budget:guest-uploads:2026-11-06", 10);
  expect(
    (await usageStatus("guest-other")).find((r) => r.action === "uploads")
      ?.blocked,
  ).toBe(true);
});
it("resets daily usage at Pacific midnight, including daylight saving", async () => {
  expect(usageDay(new Date("2026-07-01T06:59:59Z"))).toBe("2026-06-30");
  expect(usageDay(new Date("2026-07-01T07:00:00Z"))).toBe("2026-07-01");
  await limited("user", "uploads", 10);
  await limited("user", "uploads", 10);
  await limited("user", "uploads", 10);
  await expect(limited("user", "uploads", 10)).rejects.toThrow(
    "midnight Pacific",
  );
  vi.setSystemTime(new Date("2026-11-07T08:00:00Z"));
  await expect(limited("user", "uploads", 10)).resolves.toBeUndefined();
});
it("allows one generated guest lesson per day without raising the shared generation budget", async () => {
  await limited("guest-test", "custom-lessons", 999);
  await expect(
    limited("guest-test", "custom-lessons", 999),
  ).rejects.toMatchObject({ status: 429 });
  expect(
    (await usageStatus("guest-test")).find(
      (row) => row.action === "custom-lessons",
    ),
  ).toMatchObject({ limit: 1, remaining: 0, blocked: true });
});
it("limits translation checks separately for guests and accounts", async () => {
  for (const [user, cap] of [
    ["guest-test", 3],
    ["user", 10],
  ] as const) {
    const results = await Promise.allSettled(
      Array.from({ length: cap + 1 }, () =>
        limited(user, "translation-checks", 999),
      ),
    );
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(cap);
    expect(
      (await usageStatus(user)).find(
        (row) => row.action === "translation-checks",
      ),
    ).toMatchObject({ limit: cap, remaining: 0, blocked: true });
  }
  state.counts.set("shared:translation-checks:2026-11-06", 100);
  await expect(
    limited("new-user", "translation-checks", 999),
  ).rejects.toMatchObject({ status: 429 });
});
it("cannot bypass the shared cap with a larger caller limit", async () => {
  // An exhausted shared budget never admits a provider call, regardless of caller limit.
  state.counts.set("shared:uploads:2026-11-06", 20);
  await expect(limited("new", "uploads", 9999)).rejects.toMatchObject({
    status: 429,
  });
});
it("distinguishes Gemini daily quotas from short rate limits and prepaid credits", async () => {
  await expect(
    providerError(
      Response.json(
        { error: { details: [{ quotaId: "GenerateRequestsPerDay" }] } },
        { status: 429 },
      ),
      "Gemini",
    ),
  ).rejects.toThrow("midnight Pacific");
  await expect(
    providerError(Response.json({}, { status: 429 }), "Gemini"),
  ).rejects.toThrow("try again later");
  await expect(
    providerError(Response.json({}, { status: 402 }), "AssemblyAI"),
  ).rejects.toThrow("credits are used up");
  await expect(
    providerError(Response.json({}, { status: 402 }), "Supadata"),
  ).rejects.toThrow("Video import is paused");
});

it("fails closed when the database cannot reserve usage", async () => {
  state.fail = true;
  await expect(limited("user", "lookups", 30)).rejects.toThrow(
    "Database unavailable",
  );
});

it("reports a shared cap while preserving the user's remaining allowance", async () => {
  state.counts.set("shared:lookups:2026-11-06", 600);
  const row = (await usageStatus("user-new")).find(
    (row) => row.action === "lookups",
  );
  expect(row).toMatchObject({ remaining: 100, blocked: true });
  expect(row?.message).toContain("shared by all users");
  expect(row?.message).not.toContain("Your daily");
  await expect(limited("user-new", "lookups", 50)).rejects.toThrow(
    "shared by all users",
  );
});

it("distinguishes the guest pool from the demo-wide and personal caps", async () => {
  state.counts.set("guest-shared-budget:guest-lookups:2026-11-06", 200);
  const row = (await usageStatus("guest-new")).find(
    (row) => row.action === "lookups",
  );
  expect(row).toMatchObject({ remaining: 30, blocked: true });
  expect(row?.message).toContain("all guests");
  expect(
    (await usageStatus("user-new")).find((row) => row.action === "lookups")
      ?.blocked,
  ).toBe(false);
  state.counts.clear();
  state.counts.set("user-new:lookups:2026-11-06", 100);
  const personal = (await usageStatus("user-new")).find(
    (row) => row.action === "lookups",
  );
  expect(personal?.message).toContain("Your daily translation allowance");
  expect(personal?.message).not.toContain("all users");
});

it("identifies provider daily limits as shared without claiming the user's allowance is exhausted", async () => {
  await expect(
    providerError(
      Response.json(
        { error: { details: [{ quotaId: "GenerateRequestsPerDay" }] } },
        { status: 429 },
      ),
      "Gemini",
    ),
  ).rejects.toThrow("paused for everyone");
  await expect(
    providerError(Response.json({}, { status: 429 }), "Gemini"),
  ).rejects.toThrow("whole demo");
});

it("recognizes AssemblyAI documented HTTP 400 negative balance without exposing its payload", async () => {
  await expect(
    providerError(
      Response.json(
        {
          error:
            "Your current account balance is negative. Please top up to continue using the API.",
        },
        { status: 400 },
      ),
      "AssemblyAI",
    ),
  ).rejects.toThrow("Audio transcription is paused");
});

it.each([
  ["uploads", 3],
  ["youtube-imports", 5],
  ["custom-lessons", 3],
] as const)(
  "enforces the updated %s account allowance",
  async (action, cap) => {
    const results = await Promise.allSettled(
      Array.from({ length: cap + 1 }, () => limited("user", action, 999)),
    );
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(cap);
    expect(
      (await usageStatus("user")).find((row) => row.action === action),
    ).toMatchObject({ limit: cap, remaining: 0, blocked: true });
  },
);

