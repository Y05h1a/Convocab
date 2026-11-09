import "server-only";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";
import { database } from "./db";
import type { AnalyticsEvent, StoredAnalyticsEvent } from "./analytics-schema";

export function analyticsEnabled() {
  return (
    process.env.ANALYTICS_ENABLED !== "false" &&
    (process.env.NODE_ENV === "development" ||
      process.env.ANALYTICS_ENABLED === "true")
  );
}
export function localAnalytics(request: Request) {
  return (
    process.env.NODE_ENV === "development" &&
    process.env.ANALYTICS_STORAGE !== "mongodb" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(new URL(request.url).hostname)
  );
}
const retention = 90 * 86400000;
const directory = join(process.cwd(), ".local", "analytics");
const filename = join(directory, "events.json");
let queue: Promise<unknown> = Promise.resolve();
async function serial<T>(fn: () => Promise<T>): Promise<T> {
  const task = queue.then(fn, fn);
  queue = task.catch(() => undefined);
  return task;
}
async function localRead() {
  try {
    return JSON.parse(
      await readFile(filename, "utf8"),
    ) as StoredAnalyticsEvent[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}
async function collection() {
  if (process.env.ANALYTICS_STORAGE !== "mongodb")
    throw new Error("Production analytics requires MongoDB storage.");
  return (await database()).collection<
    StoredAnalyticsEvent & { _id: string; expiresAt: Date }
  >("analyticsEvents");
}
export async function saveAnalytics(events: AnalyticsEvent[], local: boolean) {
  const receivedAt = new Date().toISOString();
  if (!local) {
    const rows = await collection();
    await rows.bulkWrite(
      events.map((event) => ({
        updateOne: {
          filter: { _id: event.eventId },
          update: {
            $set: event,
            $setOnInsert: {
              receivedAt,
              expiresAt: new Date(Date.now() + retention),
            },
          },
          upsert: true,
        },
      })),
      { ordered: false },
    );
    return;
  }
  return serial(async () => {
    const old = (await localRead()).filter(
      (event) => Date.parse(event.receivedAt) > Date.now() - retention,
    );
    const rows = new Map(old.map((event) => [event.eventId, event]));
    for (const event of events)
      rows.set(event.eventId, {
        ...rows.get(event.eventId),
        ...event,
        receivedAt: rows.get(event.eventId)?.receivedAt ?? receivedAt,
      });
    await mkdir(directory, { recursive: true });
    await writeFile(filename + ".tmp", JSON.stringify([...rows.values()]));
    await rename(filename + ".tmp", filename);
  });
}
export async function readAnalytics(local: boolean, since: string) {
  if (local)
    return serial(async () =>
      (await localRead()).filter((event) => event.receivedAt >= since),
    );
  throw new Error("Use aggregate reports for MongoDB analytics.");
}

export async function reportAnalytics(local: boolean, since: string) {
  const { summarizeAnalytics } = await import("./analytics-schema");
  if (local) return summarizeAnalytics(await readAnalytics(true, since));
  const { aggregateAnalytics } = await import("./analytics-report");
  return aggregateAnalytics(await collection(), since);
}
