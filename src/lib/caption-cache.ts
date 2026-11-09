import "server-only";
import { randomUUID } from "node:crypto";
import { MongoServerError } from "mongodb";
import { database } from "./db";
import { HttpError } from "./http";
import type { Segment } from "./types";

export type CaptionResult = {
  segments: Segment[];
  language: string;
  provider: "open-source" | "supadata";
  title?: string;
};
type CacheDoc = {
  _id: string;
  result?: CaptionResult;
  expiresAt: Date;
  owner?: string;
  leaseUntil?: Date;
};
const DAY = 86_400_000;
const LEASE = 60_000;
const pending = new Map<string, Promise<CaptionResult>>();

// A fixed language-selection policy is part of the key. Bump the version if
// track preference or normalization changes; never mix in a user's lesson data.
export async function cachedYouTubeCaptions(
  videoId: string,
  retrieve: () => Promise<CaptionResult>,
): Promise<CaptionResult> {
  const key = `v1:zh-Hans,zh-Hant,zh,zh-TW,zh-CN,cmn:${videoId}`;
  let work = pending.get(key);
  if (!work) {
    work = shared(key, retrieve);
    pending.set(key, work);
  }
  try {
    // Each lesson gets its own copy, including when two callers share a promise.
    return structuredClone(await work);
  } finally {
    if (pending.get(key) === work) pending.delete(key);
  }
}

async function shared(key: string, retrieve: () => Promise<CaptionResult>) {
  const cache = (await database()).collection<CacheDoc>("youtubeCaptionCache");
  const owner = randomUUID();
  const deadline = Date.now() + 40_000;
  while (true) {
    const now = new Date();
    const entry = await cache.findOne({ _id: key }, { maxTimeMS: 1000 });
    if (entry?.result && entry.expiresAt > now) return entry.result;
    if (!entry?.leaseUntil || entry.leaseUntil <= now) {
      try {
        const claimed = await cache.findOneAndUpdate(
          {
            _id: key,
            $or: [
              { leaseUntil: { $exists: false } },
              { leaseUntil: { $lte: now } },
            ],
            expiresAt: { $lte: now },
          },
          {
            $set: {
              owner,
              leaseUntil: new Date(now.getTime() + LEASE),
              expiresAt: new Date(now.getTime() + LEASE),
            },
            $unset: { result: "" },
          },
          { upsert: true, returnDocument: "after", maxTimeMS: 1000 },
        );
        if (claimed?.owner === owner) break;
      } catch (error) {
        // Another server won the unique _id reservation. Read its result below.
        if (!(error instanceof MongoServerError && error.code === 11000))
          throw error;
      }
    }
    if (Date.now() >= deadline)
      throw new HttpError(
        503,
        "This video's captions are still being fetched. Try again shortly.",
      );
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  let persisted = false;
  try {
    const fetched = await retrieve();
    // Explicit allowlist: no user IDs, custom titles, uploaded audio or edits.
    const result: CaptionResult = {
      language: fetched.language,
      provider: fetched.provider,
      segments: fetched.segments.map(({ id, start, end, text, pinyin }) => ({
        id,
        start,
        end,
        text,
        pinyin,
      })),
      ...(fetched.title ? { title: fetched.title } : {}),
    };
    // Cache persistence is best-effort after a successful paid/free extraction.
    await cache
      .updateOne(
        { _id: key, owner },
        {
          $set: { result, expiresAt: new Date(Date.now() + DAY) },
          $unset: { owner: "", leaseUntil: "" },
        },
        { maxTimeMS: 1000 },
      )
      .then(() => {
        persisted = true;
      })
      .catch(() => undefined);
    return result;
  } finally {
    // Fenced cleanup cannot delete a newer owner's result. Never cache errors.
    if (!persisted)
      await cache
        .deleteOne({ _id: key, owner }, { maxTimeMS: 1000 })
        .catch(() => undefined);
  }
}
