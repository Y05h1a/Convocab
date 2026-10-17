import "server-only";
import { auth } from "@clerk/nextjs/server";
import { ZodError } from "zod";
import { features } from "./config";
import { database } from "./db";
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
export async function limited(userId: string, action: string, limit: number) {
  const day = new Date().toISOString().slice(0, 10);
  const db = await database();
  const usage = db.collection<{ _id: string; count: number; expiresAt: Date }>(
    "usage",
  );
  const row = await usage.findOneAndUpdate(
    { _id: `${userId}:${action}:${day}` },
    {
      $inc: { count: 1 },
      $setOnInsert: { expiresAt: new Date(Date.now() + 172800000) },
    },
    { upsert: true, returnDocument: "after" },
  );
  if (!row || row.count > limit)
    throw new HttpError(
      429,
      `Daily ${action} limit reached. Try again tomorrow.`,
    );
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
