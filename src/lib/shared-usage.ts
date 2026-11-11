import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { database } from "./db";
import {
  usageDay,
  usagePolicy,
  guestSharedLimits,
  supadataMonthlyCap,
} from "./usage-policy";

export function sharedUsageDefinitions(now = new Date()) {
  const day = usageDay(now),
    month = day.slice(0, 7);
  const rows = Object.entries(usagePolicy).flatMap(([action, policy]) =>
    (["Daily", "Monthly"] as const).map((period) => ({
      key: `shared:${action}:${period === "Daily" ? day : month}`,
      label:
        action === "usage-label batches"
          ? "Vocabulary suggestions"
          : policy.label,
      scope: "All users",
      period,
      limit: period === "Daily" ? policy.sharedDaily : policy.monthly,
    })),
  );
  const labels = {
    uploads: "Audio uploads",
    youtube: "Video imports",
    lookups: "Translations",
    sessions: "New guest sessions",
  };
  return [
    ...rows,
    ...Object.entries(guestSharedLimits).map(([action, limit]) => ({
      key: `guest-shared-budget:guest-${action}:${day}`,
      label: labels[action as keyof typeof labels],
      scope: "Guests only",
      period: "Daily",
      limit,
    })),
    {
      key: `shared:supadata:${month}`,
      label: "Supadata caption fallback",
      scope: "All users",
      period: "Monthly",
      limit: supadataMonthlyCap(),
    },
  ];
}

export async function sharedUsageReport() {
  const now = new Date();
  const definitions = sharedUsageDefinitions(now);
  const [usage, accounts] = await Promise.allSettled([
    (async () => {
      if (process.env.LOCAL_PREVIEW === "true") throw new Error("Preview");
      return (await database())
        .collection<{ _id: string; count: number }>("usage")
        .find(
          { _id: { $in: definitions.map((row) => row.key) } },
          { projection: { _id: 1, count: 1 } },
        )
        .toArray();
    })(),
    (async () => {
      if (process.env.LOCAL_PREVIEW === "true" || !process.env.CLERK_SECRET_KEY)
        throw new Error("Unavailable");
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const count = await Promise.race([
          clerkClient().then((client) => client.users.getCount()),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error("Timeout")), 3000);
          }),
        ]);
        if (!Number.isSafeInteger(count) || count < 0)
          throw new Error("Invalid count");
        return count;
      } finally {
        clearTimeout(timer);
      }
    })(),
  ]);
  const counts = new Map(
    usage.status === "fulfilled"
      ? usage.value.map((row) => [row._id, row.count])
      : [],
  );
  const rows = definitions.map(({ key, ...row }) => {
    const used = usage.status === "fulfilled" ? (counts.get(key) ?? 0) : null;
    return {
      ...row,
      used,
      remaining: used === null ? null : Math.max(0, row.limit - used),
    };
  });
  return {
    checkedAt: now.toISOString(),
    day: usageDay(now),
    rows,
    accounts: {
      used: accounts.status === "fulfilled" ? accounts.value : null,
      limit: process.env.CLERK_SECRET_KEY?.startsWith("sk_test_") ? 100 : null,
    },
  };
}
export type SharedUsageReport = Awaited<ReturnType<typeof sharedUsageReport>>;
