import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { MongoServerError } from "mongodb";
import { database, collections, type Owned } from "./db";
import { HttpError, limited } from "./http";
import { mandarin } from "./mandarin";
import {
  customLessonRequest,
  guestCustomLessonRequest,
  type CustomLesson,
  type CustomLessonSummary,
  type CustomLessonPage,
} from "./custom-lesson";
import { generateCustomContent } from "./custom-lesson-provider";
import { guestExpiry, isGuest } from "./guest-limits";

export type CustomLessonDoc = Owned<CustomLesson> & {
  startedAt: Date;
  attempt: string;
  expiresAt?: Date;
};
const leaseMs = 120_000;
async function collection() {
  return (await database()).collection<CustomLessonDoc>("customLessons");
}
export function lessonSummary(doc: CustomLessonDoc): CustomLessonSummary {
  const interrupted =
    doc.status === "generating" &&
    doc.startedAt.getTime() < Date.now() - leaseMs;
  return {
    id: doc.id,
    title: doc.title,
    status: interrupted ? "failed" : doc.status,
    createdAt: doc.createdAt,
    wordIds: doc.wordIds,
    ...(doc.options ? { options: doc.options } : {}),
    ...(interrupted
      ? {
          error:
            "Generation was interrupted. Retry explicitly if you want another attempt; it may use additional quota.",
        }
      : doc.error
        ? { error: doc.error }
        : {}),
  };
}
function publicLesson(doc: CustomLessonDoc): CustomLesson {
  return {
    ...lessonSummary(doc),
    words: doc.words,
    ...(doc.status === "ready" ? { content: doc.content } : {}),
  };
}
export async function getCustomLesson(userId: string, id: string) {
  const doc = await (await collection()).findOne({ userId, _id: id });
  if (!doc || (doc.expiresAt && doc.expiresAt.getTime() <= Date.now()))
    throw new HttpError(404, "This custom lesson was not found.");
  return publicLesson(doc);
}
export async function listCustomLessons(
  userId: string,
  cursor: string | null,
): Promise<CustomLessonPage> {
  let before: { createdAt: string; id: string } | undefined;
  if (cursor) {
    const [createdAt, id, ...rest] = cursor.split("|");
    if (
      rest.length ||
      !/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(createdAt) ||
      !Number.isFinite(Date.parse(createdAt)) ||
      !/^[a-f0-9]{64}$/.test(id || "")
    )
      throw new HttpError(400, "Invalid lesson page. Refresh the list.");
    before = { createdAt, id };
  }
  const rows = await (
    await collection()
  )
    .find(
      {
        userId,
        ...(isGuest(userId) ? { expiresAt: { $gt: new Date() } } : {}),
        ...(before
          ? {
              $or: [
                { createdAt: { $lt: before.createdAt } },
                { createdAt: before.createdAt, _id: { $lt: before.id } },
              ],
            }
          : {}),
      },
      { projection: { content: 0, words: 0 } },
    )
    .sort({ createdAt: -1, _id: -1 })
    .limit(21)
    .toArray();
  const page = rows.slice(0, 20);
  const last = page.at(-1);
  return {
    items: page.map(lessonSummary),
    nextCursor:
      rows.length > 20 && last ? `${last.createdAt}|${last.id}` : null,
  };
}
export async function createCustomLesson(userId: string, input: unknown) {
  const guest = isGuest(userId);
  const expiresAt = guestExpiry(userId);
  if (guest && (!expiresAt || expiresAt.getTime() <= Date.now()))
    throw new HttpError(
      401,
      "Your guest session expired. Refresh and try again.",
    );
  const guestInput = guest ? guestCustomLessonRequest.parse(input) : null;
  const parsed = guestInput ?? customLessonRequest.parse(input);
  const { wordIds, options } = parsed;
  const saved = guestInput
    ? guestInput.guestWords
    : await (
        await collections()
      ).words
        .find({ userId, id: { $in: wordIds } })
        .toArray();
  if (saved.length !== wordIds.length)
    throw new HttpError(
      400,
      "Some selected entries are no longer available in your word banks. Refresh and choose again.",
    );
  const words = saved
    .map(({ id, text, pinyin, meaning, context, registers, domains }) => ({
      id,
      text: mandarin(text).text,
      pinyin,
      meaning,
      registers: [...(registers || [])].sort(),
      domains: [...(domains || [])].sort(),
      ...(options.includeSourceContext && context
        ? { sourceContext: context.slice(0, 240) }
        : {}),
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
  if (new Set(words.map((word) => word.text)).size !== words.length)
    throw new HttpError(
      400,
      "Choose different words or phrases; the selection includes duplicate Chinese text.",
    );
  const { region, ...originalOptions } = options;
  const identityOptions =
    region === "match-vocabulary" ? originalOptions : options;
  const id = createHash("sha256")
    .update(
      JSON.stringify({ version: 2, userId, words, options: identityOptions }),
    )
    .digest("hex");
  const lessons = await collection();
  const key = { _id: id, userId };
  const existing = await lessons.findOne(key);
  if (existing?.status === "ready") return publicLesson(existing);
  if (
    existing?.status === "generating" &&
    existing.startedAt.getTime() > Date.now() - leaseMs
  )
    return publicLesson(existing);
  if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_MODEL)
    throw new HttpError(
      503,
      "Lesson creation is temporarily unavailable. Try opening a saved lesson.",
    );
  const startedAt = new Date();
  const attempt = randomUUID();
  try {
    await lessons.updateOne(
      {
        ...key,
        $or: [
          { status: "failed" },
          {
            status: "generating",
            startedAt: { $lte: new Date(Date.now() - leaseMs) },
          },
        ],
      },
      {
        $setOnInsert: {
          id,
          userId,
          createdAt: startedAt.toISOString(),
          ...(expiresAt ? { expiresAt } : {}),
        },
        $set: {
          title: `Practice: ${words
            .slice(0, 3)
            .map((word) => word.text)
            .join(" · ")}`.slice(0, 120),
          status: "generating",
          words,
          options,
          wordIds: words.map((word) => word.id),
          startedAt,
          attempt,
        },
        $unset: { error: "", content: "" },
      },
      { upsert: true },
    );
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000)
      return getCustomLesson(userId, id);
    throw error;
  }
  try {
    await limited(userId, "custom-lessons", 2);
    const content = await generateCustomContent(words, options);
    const doc = await lessons.findOneAndUpdate(
      { ...key, attempt, status: "generating" },
      {
        $set: { status: "ready", title: content.title, content },
        $unset: { error: "" },
      },
      { returnDocument: "after" },
    );
    if (!doc)
      throw new HttpError(
        409,
        "This lesson changed while generating. Refresh your saved lessons.",
      );
    return publicLesson(doc);
  } catch (error) {
    await lessons.updateOne(
      { ...key, attempt, status: "generating" },
      {
        $set: {
          status: "failed",
          error:
            error instanceof HttpError
              ? error.message
              : "The lesson could not be saved. Refresh your lessons before trying again.",
        },
      },
    );
    throw error;
  }
}

