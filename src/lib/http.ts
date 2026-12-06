import "server-only";
import { auth } from "@clerk/nextjs/server";
import { ZodError } from "zod";
import { features } from "./config";
import { database } from "./db";
import { usagePolicy, usageDay, type UsageAction } from "./usage-policy";
import { isGuest } from "./guest-limits";
import { infrastructureError } from "./service-messages";
import { blobErrorMessage } from "./blob-errors";
import { allowanceMessage, guestSharedLimits } from "./usage-policy";
import { isAdmin } from "./admin";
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
      "Account storage is temporarily unavailable. Please try again later.",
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
  // Preview deployments have their own trusted hostnames, not the live APP_URL.
  const previewOrigins =
    process.env.VERCEL_ENV === "preview"
      ? [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]
          .filter(Boolean)
          .map((host) => `https://${host}`)
      : [];
  const allowed = previewOrigins.length ? previewOrigins : [expected];
  if (origin && !allowed.includes(origin))
    throw new HttpError(
      403,
      "Open Convocab at its main site address, then try again.",
    );
}
export async function jsonBody(request: Request) {
  const text = await request.text();
  if (text.length > 20_000)
    throw new HttpError(
      413,
      "This request is too large. Try a smaller selection.",
    );
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(
      400,
      "This action could not be read. Refresh and try again.",
    );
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
  const admin = isAdmin(userId);
  const policy = usagePolicy[action as UsageAction];
  if (!policy)
    return admin
      ? undefined
      : usageCount(
          userId + ":" + action + ":" + day,
          limit,
          allowanceMessage(action, "personal"),
        );
  const personal = isGuest(userId) ? policy.guest : policy.daily;
  if (!admin)
    await usageCount(
      userId + ":" + action + ":" + day,
      personal,
      allowanceMessage(action, "personal"),
    );
  await usageCount(
    "shared:" + action + ":" + day,
    policy.sharedDaily,
    allowanceMessage(action, "shared"),
  );
  await usageCount(
    "shared:" + action + ":" + day.slice(0, 7),
    policy.monthly,
    allowanceMessage(action, "monthly"),
    35,
  );
}
export async function usageStatus(userId: string) {
  const day = usageDay();
  const admin = isAdmin(userId);
  const guest = isGuest(userId);
  const guestActions: Record<string, { action: string; cap: number }> = {
    lookups: { action: "lookups", cap: guestSharedLimits.lookups },
    uploads: { action: "uploads", cap: guestSharedLimits.uploads },
    "youtube-imports": { action: "youtube", cap: guestSharedLimits.youtube },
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
    if (admin) {
      const remaining = Math.max(
        0,
        policy.sharedDaily - count("shared:" + action + ":" + day),
      );
      const monthlyRemaining = Math.max(
        0,
        policy.monthly - count("shared:" + action + ":" + day.slice(0, 7)),
      );
      return {
        action,
        label: policy.label,
        scope: "shared" as const,
        limit: policy.sharedDaily,
        remaining,
        monthlyLimit: policy.monthly,
        monthlyRemaining,
        blocked: remaining === 0 || monthlyRemaining === 0,
        message:
          monthlyRemaining === 0
            ? allowanceMessage(action, "monthly")
            : remaining === 0
              ? allowanceMessage(action, "shared")
              : undefined,
      };
    }
    const limit = guest ? policy.guest : policy.daily;
    const remaining = Math.max(
      0,
      limit - count(userId + ":" + action + ":" + day),
    );
    const monthBlocked =
      count("shared:" + action + ":" + day.slice(0, 7)) >= policy.monthly;
    const dayBlocked =
      count("shared:" + action + ":" + day) >= policy.sharedDaily;
    const guestPoolBlocked =
      guest &&
      !!guestActions[action] &&
      count(
        "guest-shared-budget:guest-" + guestActions[action].action + ":" + day,
      ) >= guestActions[action].cap;
    return {
      action,
      label: policy.label,
      limit,
      remaining,
      blocked: !remaining || monthBlocked || dayBlocked || guestPoolBlocked,
      message: !limit
        ? "Sign in to use this feature."
        : monthBlocked
          ? allowanceMessage(action, "monthly")
          : dayBlocked
            ? allowanceMessage(action, "shared")
            : guestPoolBlocked
              ? allowanceMessage(
                  "guest-" + guestActions[action].action,
                  "shared",
                )
              : !remaining
                ? allowanceMessage(action, "personal")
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
        { error: inputErrorMessage(error) },
        { status: 400 },
      );
    if (error instanceof HttpError)
      return Response.json({ error: error.message }, { status: error.status });
    const known = infrastructureError(error);
    if (known)
      return Response.json({ error: known.message }, { status: known.status });
    const blob = blobErrorMessage(error);
    if (blob) return Response.json({ error: blob }, { status: 503 });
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

function inputErrorMessage(error: ZodError) {
  const issue = error.issues[0];
  if (!issue) return "Check your input and try again.";
  const field = String(issue.path.at(-1));
  const names: Record<string, string> = {
    text: "Selected text",
    context: "Sentence context",
    meaning: "Translation",
    pinyin: "Pinyin",
    title: "Title",
    name: "Name",
    bankName: "Word bank name",
    situation: "Lesson instructions",
  };
  if (issue.code === "too_big" && issue.origin === "string")
    return `${names[field] || "Text"} must be ${issue.maximum} characters or fewer.`;
  if (
    (issue.code === "too_big" || issue.code === "too_small") &&
    ["wordIds", "guestWords"].includes(field)
  )
    return "Choose 5–10 saved words for a lesson.";
  // Preserve deliberately written validation messages; hide schema terminology.
  if (
    /^(Invalid |Too (big|small):|Unrecognized |Invalid input)/.test(
      issue.message,
    )
  )
    return "Check the selected words and required fields, then try again.";
  return issue.message;
}

