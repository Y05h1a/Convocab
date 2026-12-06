import { randomUUID } from "node:crypto";
import { MongoServerError } from "mongodb";
import { get, head, del } from "@vercel/blob";
import { parseWebStream } from "music-metadata";
import { z } from "zod";
import { database, collections, publicDoc, publicLesson } from "@/lib/db";
import {
  handle,
  owner,
  sameOrigin,
  jsonBody,
  HttpError,
  limited,
} from "@/lib/http";
import { features } from "@/lib/config";
import {
  extension,
  fileSchema,
  lookupSchema,
  wordSchema,
  wordEditSchema,
  lessonTitleSchema,
  MAX_BYTES,
  MAX_SECONDS,
  validTranscriptSelection,
} from "@/lib/domain";
import { mediaToken } from "@/lib/media-token";
import { sample } from "@/lib/sample";
import { speech, transcriptResult, translate } from "@/lib/providers";
import { importYouTubeLesson } from "@/lib/youtube-lessons";
import { learningOwner, guestLimited } from "@/lib/guest";
import {
  isGuest,
  guestExpiry,
  GUEST_BYTES,
  GUEST_SECONDS,
} from "@/lib/guest-limits";
export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ path: string[] }> };
async function dispatch(request: Request, ctx: Context) {
  const requestStarted = performance.now();
  const { path } = await ctx.params;
  const [resource, id, action] = path;
  const userId = ["youtube", "lessons", "lookup", "guest-library"].includes(
    resource,
  )
    ? await learningOwner(request)
    : await owner();
  const guest = isGuest(userId);
  if (request.method !== "GET") sameOrigin(request);
  const db = await collections();
  if (resource === "guest-library" && request.method === "GET") {
    const lessons = await db.lessons
      .find({ userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray();
    return Response.json(lessons.map(publicLesson), {
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  if (resource === "youtube" && !id && request.method === "POST") {
    await guestLimited(userId, "youtube");
    return Response.json(
      await importYouTubeLesson(userId, await jsonBody(request)),
    );
  }
  if (resource === "library" && request.method === "GET") {
    const bankId = `default-${userId}`;
    await db.banks.updateOne(
      { userId, name: "Everyday Mandarin" },
      {
        $setOnInsert: {
          _id: bankId,
          id: bankId,
          userId,
          name: "Everyday Mandarin",
        },
      },
      { upsert: true },
    );
    const [banks, words, lessons, reviews] = await Promise.all([
      db.banks.find({ userId }).toArray(),
      db.words.find({ userId }).sort({ createdAt: -1 }).limit(10000).toArray(),
      db.lessons
        .find({ userId }, { projection: { segments: 0 } })
        .sort({ createdAt: -1 })
        .limit(50)
        .toArray(),
      db.reviews.find({ userId }).sort({ createdAt: -1 }).limit(2000).toArray(),
    ]);
    return Response.json({
      banks: banks.map(publicDoc),
      words: words.map(publicDoc),
      lessons: lessons.map(publicLesson),
      reviews: reviews.map(publicDoc),
    });
  }
  if (resource === "banks" && request.method === "POST") {
    const { name } = z
      .object({ name: z.string().trim().min(1).max(60) })
      .parse(await jsonBody(request));
    await limited(userId, "banks", 30);
    const bankId = randomUUID();
    await db.banks.updateOne(
      { userId, name },
      { $setOnInsert: { _id: bankId, id: bankId, userId, name } },
      { upsert: true },
    );
    return Response.json(
      publicDoc((await db.banks.findOne({ userId, name }))!),
    );
  }
  if (resource === "lookup" && request.method === "POST") {
    const setupFinished = performance.now();
    const body = lookupSchema.parse(await jsonBody(request));
    await validateContext();
    const validated = performance.now();
    await guestLimited(userId, "lookups");
    await limited(userId, "lookups", 50);
    const admitted = performance.now();
    const result = await translate(body.text, body.context);
    const completed = performance.now();
    return Response.json(result, {
      headers: {
        "Cache-Control": "private, no-store",
        "Server-Timing": `setup;dur=${(setupFinished - requestStarted).toFixed(1)}, validation;dur=${(validated - setupFinished).toFixed(1)}, quota;dur=${(admitted - validated).toFixed(1)}, gemini;dur=${(completed - admitted).toFixed(1)}`,
      },
    });
    async function validateContext() {
      if (body.lessonId.startsWith("social:")) {
        await validateSocialSelection(userId, body);
        return;
      }
      const lesson =
        body.lessonId === "sample"
          ? sample
          : await db.lessons.findOne({ id: body.lessonId, userId });
      if (!lesson || !validTranscriptSelection(lesson.segments, body))
        throw new HttpError(
          400,
          "Select text from consecutive transcript lines.",
        );
    }
  }
  if (resource === "words" && request.method === "POST") {
    const body = wordSchema.parse(await jsonBody(request));
    await limited(userId, "saves", 300);
    if (!(await db.banks.findOne({ id: body.bankId, userId })))
      throw new HttpError(404, "Word bank not found.");
    const lesson =
      body.lessonId === "sample"
        ? sample
        : await db.lessons.findOne({ id: body.lessonId, userId });
    if (body.lessonId.startsWith("social:"))
      await validateSocialSelection(userId, body);
    else if (!lesson || !validTranscriptSelection(lesson.segments, body))
      throw new HttpError(400, "This selection no longer matches its source.");
    const key = {
      userId,
      bankId: body.bankId,
      text: body.text,
      meaning: body.meaning,
    };
    const wordId = randomUUID();
    await db.words.updateOne(
      key,
      {
        $setOnInsert: {
          _id: wordId,
          id: wordId,
          userId,
          ...body,
          createdAt: new Date().toISOString(),
        },
      },
      { upsert: true },
    );
    return Response.json(publicDoc((await db.words.findOne(key))!));
  }
  if (resource === "words" && id && !action && request.method === "PATCH") {
    const changes = wordEditSchema.parse(await jsonBody(request));
    if (
      changes.bankId !== undefined &&
      !(await db.banks.findOne({ id: changes.bankId, userId }))
    )
      throw new HttpError(404, "Destination word bank not found.");
    try {
      const word = await db.words.findOneAndUpdate(
        { id, userId },
        { $set: changes },
        { returnDocument: "after" },
      );
      if (!word) throw new HttpError(404, "Saved phrase not found.");
      return Response.json(publicDoc(word));
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000)
        throw new HttpError(
          409,
          "Another entry in this word bank already has that text and translation.",
        );
      throw error;
    }
  }
  if (resource === "words" && id && request.method === "DELETE") {
    await db.words.deleteOne({ id, userId });
    return Response.json({ ok: true });
  }
  if (resource === "reviews" && request.method === "POST") {
    const body = z
      .object({
        id: z.uuid(),
        wordId: z.string().max(100),
        correct: z.boolean(),
      })
      .parse(await jsonBody(request));
    if (!(await db.words.findOne({ id: body.wordId, userId })))
      throw new HttpError(404, "Saved phrase not found.");
    const key = { _id: `${userId}:${body.id}` };
    const createdAt = new Date().toISOString();
    await db.reviews.updateOne(
      key,
      { $setOnInsert: { ...key, ...body, userId, createdAt } },
      { upsert: true },
    );
    return Response.json(publicDoc((await db.reviews.findOne(key))!));
  }
  if (resource === "lessons" && !id && request.method === "POST") {
    if (!features().upload)
      throw new HttpError(
        503,
        "Audio uploads are temporarily unavailable. Please try again later.",
      );
    const body = fileSchema.parse(await jsonBody(request));
    if (guest && (body.size > GUEST_BYTES || body.duration > GUEST_SECONDS))
      throw new HttpError(
        400,
        "Demo recordings must be no longer than 5 minutes and no larger than 10 MB.",
      );
    const ext = extension(body.name);
    if (!ext) throw new HttpError(400, "Use MP3, WAV, or M4A audio.");
    await limited(userId, "uploads", 2);
    await guestLimited(userId, "uploads");
    const lessonId = randomUUID();
    const doc = {
      _id: lessonId,
      id: lessonId,
      userId,
      title: body.title || body.name.replace(/\.[^.]+$/, ""),
      status: "uploading" as const,
      duration: body.duration,
      segments: [],
      createdAt: new Date().toISOString(),
      uploadPath: `audio/${userId}/${lessonId}.${ext}`,
      ...(guest ? { expiresAt: guestExpiry(userId) } : {}),
    };
    await db.lessons.insertOne(doc);
    return Response.json({ ...publicLesson(doc), uploadPath: doc.uploadPath });
  }
  if (resource === "lessons" && id) {
    const lesson = await db.lessons.findOne({ id, userId });
    if (!lesson) throw new HttpError(404, "Lesson not found.");
    if (!action && request.method === "PATCH") {
      const { title } = lessonTitleSchema.parse(await jsonBody(request));
      const updated = await db.lessons.findOneAndUpdate(
        { id, userId },
        { $set: { title } },
        { returnDocument: "after" },
      );
      if (!updated) throw new HttpError(404, "Lesson not found.");
      return Response.json(publicLesson(updated));
    }
    if (request.method === "GET") return Response.json(publicLesson(lesson));
    if (request.method === "DELETE") {
      if (["submitting", "submission_unknown"].includes(lesson.status))
        throw new HttpError(
          409,
          "This submission needs reconciliation before deletion. Check its status or contact the app administrator.",
        );
      if (lesson.providerId) {
        const result = await fetch(
          `https://api.assemblyai.com/v2/transcript/${encodeURIComponent(lesson.providerId)}`,
          {
            method: "DELETE",
            headers: { authorization: process.env.ASSEMBLYAI_API_KEY! },
            signal: AbortSignal.timeout(15000),
          },
        );
        if (!result.ok && result.status !== 404)
          throw new HttpError(
            502,
            "The speech service could not delete this recording yet. Please retry.",
          );
      }
      if (lesson.uploadPath) await del(lesson.uploadPath);
      await db.lessons.deleteOne({ id, userId });
      return Response.json({ ok: true });
    }
    if (action === "start" && request.method === "POST") {
      if (lesson.source === "youtube")
        throw new HttpError(
          400,
          "YouTube lessons use existing captions. Import the video link again to retry.",
        );
      if (lesson.status !== "uploading")
        return Response.json(publicLesson(lesson));
      if (!lesson.uploadPath)
        throw new HttpError(404, "Audio upload not found.");
      if (!features().upload)
        throw new HttpError(
          503,
          "Audio transcription is temporarily unavailable. Please try again later.",
        );
      const blob = await head(lesson.uploadPath);
      if (blob.size > (guest ? GUEST_BYTES : MAX_BYTES))
        throw new HttpError(
          400,
          guest
            ? "File too large. Guests can upload audio up to 10 MB."
            : "File too large. Choose audio up to 50 MB.",
        );
      const result = await get(lesson.uploadPath, { access: "private" });
      if (!result || result.statusCode !== 200)
        throw new HttpError(404, "Upload not found. Please upload again.");
      let duration: number | undefined;
      try {
        const metadata = await parseWebStream(
          result.stream,
          { mimeType: blob.contentType, size: blob.size },
          { duration: true, skipCovers: true },
        );
        duration = metadata.format.duration;
      } catch {
        throw new HttpError(
          400,
          "This audio could not be decoded. Try a different MP3, WAV, or M4A file.",
        );
      }
      if (
        !duration ||
        !Number.isFinite(duration) ||
        duration > (guest ? GUEST_SECONDS : MAX_SECONDS)
      )
        throw new HttpError(
          400,
          guest
            ? "Demo audio must have a valid duration of no more than 5 minutes."
            : "Audio must have a valid duration of no more than 15 minutes.",
        );
      const claimed = await db.lessons.findOneAndUpdate(
        { id, userId, status: "uploading" },
        { $set: { status: "submitting", duration, submittedAt: new Date() } },
        { returnDocument: "after" },
      );
      if (!claimed)
        return Response.json(
          publicLesson((await db.lessons.findOne({ id, userId }))!),
        );
      const expires = Date.now() + 2 * 3600_000;
      const token = mediaToken(id, expires, process.env.MEDIA_SIGNING_SECRET!);
      let submitted = false;
      try {
        const job = z.object({ id: z.string().min(1) }).parse(
          await speech("/transcript", {
            audio_url: `${process.env.APP_URL!.replace(/\/$/, "")}/api/media/${id}?expires=${expires}&token=${token}`,
            language_code: "zh",
            speech_models: [
              process.env.ASSEMBLYAI_SPEECH_MODEL || "universal-2",
            ],
            punctuate: true,
            format_text: true,
          }),
        );
        submitted = true;
        await db.lessons.updateOne(
          { id, userId },
          {
            $set: {
              providerId: job.id,
              status: "processing",
              lastPoll: new Date(0),
            },
          },
        );
      } catch (error) {
        // A timeout may occur after acceptance: never silently submit a second paid job.
        await db.lessons.updateOne(
          { id, userId },
          {
            $set: {
              status: "submission_unknown",
              error:
                error instanceof HttpError
                  ? error.message
                  : submitted
                    ? "Your audio was submitted, but its progress could not be saved. Please contact support before uploading again."
                    : "We could not confirm your audio submission. Please contact support before uploading again.",
            },
          },
        );
      }
      return Response.json(
        publicLesson((await db.lessons.findOne({ id, userId }))!),
      );
    }
    if (action === "refresh" && request.method === "POST") {
      if (
        lesson.status === "submitting" &&
        lesson.submittedAt &&
        Date.now() - lesson.submittedAt.getTime() > 120000
      ) {
        await db.lessons.updateOne(
          { id, userId, status: "submitting" },
          {
            $set: {
              status: "submission_unknown",
              error:
                "Your audio submission was interrupted. Please contact support before uploading again.",
            },
          },
        );
      }
      if (lesson.status === "processing" && lesson.providerId) {
        const claim = await db.lessons.findOneAndUpdate(
          {
            id,
            userId,
            status: "processing",
            lastPoll: { $lte: new Date(Date.now() - 9000) },
          },
          { $set: { lastPoll: new Date() } },
        );
        if (claim) {
          const result = transcriptResult(
            await speech(
              `/transcript/${encodeURIComponent(lesson.providerId)}`,
            ),
          );
          if (result.status === "completed")
            await db.lessons.updateOne(
              { id, userId, status: "processing" },
              {
                $set: result.segments.length
                  ? { status: "ready", segments: result.segments }
                  : {
                      status: "failed",
                      error:
                        "No speech was found. Try a clearer Mandarin recording.",
                    },
              },
            );
          else if (result.status === "error")
            await db.lessons.updateOne(
              { id, userId, status: "processing" },
              {
                $set: {
                  status: "failed",
                  error:
                    "The recording could not be transcribed. Check the audio format and try another recording.",
                },
              },
            );
        }
      }
      return Response.json(
        publicLesson((await db.lessons.findOne({ id, userId }))!),
      );
    }
  }
  throw new HttpError(404, "Endpoint not found.");
}
export const GET = (request: Request, ctx: Context) =>
  handle(() => dispatch(request, ctx));
export const POST = (request: Request, ctx: Context) =>
  handle(() => dispatch(request, ctx));
export const DELETE = (request: Request, ctx: Context) =>
  handle(() => dispatch(request, ctx));
export const PATCH = (request: Request, ctx: Context) =>
  handle(() => dispatch(request, ctx));

async function validateSocialSelection(
  userId: string,
  body: z.infer<typeof lookupSchema>,
) {
  const message = await (
    await database()
  )
    .collection("socialMessages")
    .findOne({
      id: body.lessonId.slice(7),
      participants: userId,
      word: { $exists: false },
    });
  if (
    !message ||
    typeof message.text !== "string" ||
    !body.context ||
    !message.text.includes(body.context) ||
    !body.context.includes(body.text) ||
    body.start !== 0
  )
    throw new HttpError(
      400,
      "Select text from a message in your conversation.",
    );
}

