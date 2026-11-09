import "server-only";
import { auth } from "@clerk/nextjs/server";
import { ZodError } from "zod";
import { features } from "./config";
import { database } from "./db";
import { usagePolicy, usageDay, type UsageAction } from "./usage-policy";
import { isGuest } from "./guest-limits";
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function owner() {
  if (!features().cloud)
    throw new HttpError(
      503,
      "Cloud services are not configured. Try the local demo.",
    );
  const { userId } = await auth();
  if (!userId) throw new HttpError(401, "Please sign in to continue.");
  return userId;
}
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const expected = process.env.APP_URL
    ? new URL(process.env.APP_URL).origin
    : new URL(request.url).origin;
  if (origin && origin !== expected)
    throw new HttpError(403, "Request origin is not allowed.");
}
export async function jsonBody(request: Request) {
  const text = await request.text();
  if (text.length > 20_000) throw new HttpError(413, "Request too large.");
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "Invalid JSON.");
  }
}
// Atomic increments admit no more than the cap, including concurrent requests.
// Attempts are not refunded after uncertain failures.
export async function usageCount(
  key: string,
  limit: number,
  message: string,
  retentionDays = 2,
) {
  const usage = (await database()).collection<{
    _id: string;
    count: number;
    expiresAt: Date;
  }>("usage");
  const row = await usage.findOneAndUpdate(
    { _id: key },
    {
      $inc: { count: 1 },
      $setOnInsert: {
        expiresAt: new Date(Date.now() + retentionDays * 86400000),
      },
    },
    { upsert: true, returnDocument: "after" },
  );
  if (!row || row.count > limit) throw new HttpError(429, message);
}
export async function limited(userId: string, action: string, limit: number) {
  const day = usageDay();
  const policy = usagePolicy[action as UsageAction];
  if (!policy)
    return usageCount(
      userId + ":" + action + ":" + day,
      limit,
      "Daily " + action + " limit reached. Try tomorrow.",
    );
  const personal = isGuest(userId) ? policy.guest : policy.daily;
  await usageCount(
    userId + ":" + action + ":" + day,
    personal,
    policy.provider +
      ": daily " +
      policy.label.toLowerCase() +
      " allowance used. Resets at midnight Pacific.",
  );
  await usageCount(
    "shared:" + action + ":" + day,
    policy.sharedDaily,
    policy.provider +
      ": shared daily allowance used. Try tomorrow (Pacific time).",
  );
  await usageCount(
    "shared:" + action + ":" + day.slice(0, 7),
    policy.monthly,
    policy.provider +
      ": monthly demo allowance used. Keep studying saved material.",
    35,
  );
}
export async function usageStatus(userId: string) {
  const day = usageDay();
  const guest = isGuest(userId);
  const guestActions: Record<string, { action: string; cap: number }> = {
    lookups: { action: "lookups", cap: 200 },
    uploads: { action: "uploads", cap: 10 },
    "youtube-imports": { action: "youtube", cap: 30 },
  };
  const entries = Object.entries(usagePolicy);
  const keys = entries.flatMap(([action]) => [
    userId + ":" + action + ":" + day,
    "shared:" + action + ":" + day,
    "shared:" + action + ":" + day.slice(0, 7),
    ...(guest && guestActions[action]
      ? ["guest-shared-budget:guest-" + guestActions[action].action + ":" + day]
      : []),
  ]);
  // One indexed query, instead of 15–18 individual reads competing for the pool.
  const documents = await (
    await database()
  )
    .collection<{ _id: string; count: number }>("usage")
    .find({ _id: { $in: keys } }, { projection: { _id: 1, count: 1 } })
    .toArray();
  const counts = new Map(documents.map((row) => [row._id, row.count]));
  const count = (key: string) => counts.get(key) || 0;
  return entries.map(([action, policy]) => {
    const limit = guest ? policy.guest : policy.daily;
    const remaining = Math.max(
      0,
      limit - count(userId + ":" + action + ":" + day),
    );
    const monthBlocked =
      count("shared:" + action + ":" + day.slice(0, 7)) >= policy.monthly;
    const dayBlocked =
      count("shared:" + action + ":" + day) >= policy.sharedDaily ||
      (guest &&
        !!guestActions[action] &&
        count(
          "guest-shared-budget:guest-" +
            guestActions[action].action +
            ":" +
            day,
        ) >= guestActions[action].cap);
    return {
      action,
      label: policy.label,
      limit,
      remaining,
      blocked: !remaining || monthBlocked || dayBlocked,
      message: !limit
        ? "Sign in to use this Gemini feature."
        : monthBlocked
          ? policy.provider +
            ": monthly demo allowance used. Saved material is available."
          : dayBlocked
            ? policy.provider +
              ": shared daily allowance used. Try tomorrow (Pacific time)."
            : !remaining
              ? policy.provider +
                ": daily allowance used. Resets at midnight Pacific."
              : undefined,
    };
  });
}
export async function handle(fn: () => Promise<Response>) {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof ZodError)
      return Response.json(
        { error: error.issues[0]?.message || "Invalid input." },
        { status: 400 },
      );
    if (error instanceof HttpError)
      return Response.json({ error: error.message }, { status: error.status });
    // Do not expose provider payloads, database URLs, or private user content.
    const code =
      error instanceof Error && "code" in error ? error.code : undefined;
    const syscall =
      error instanceof Error && "syscall" in error ? error.syscall : undefined;
    const safeCode =
      typeof code === "number" ||
      (typeof code === "string" &&
        [
          "ECONNREFUSED",
          "ENOTFOUND",
          "ETIMEOUT",
          "ETIMEDOUT",
          "ESERVFAIL",
          "ENODATA",
          "EAI_AGAIN",
          "ECONNRESET",
        ].includes(code))
        ? code
        : undefined;
    const safeSyscall =
      typeof syscall === "string" &&
      ["querySrv", "queryTxt", "getaddrinfo", "connect"].includes(syscall)
        ? syscall
        : undefined;
    console.error(
      "Convocab request failed:",
      error instanceof Error ? error.name : "UnknownError",
      { code: safeCode, syscall: safeSyscall },
    );
    return Response.json(
      { error: "The request could not be completed. Please try again." },
      { status: 500 },
    );
  }
}
