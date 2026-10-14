import { randomUUID } from "node:crypto";
import { get, head, del } from "@vercel/blob";
import { parseWebStream } from "music-metadata";
import { z } from "zod";
import { collections, publicDoc, publicLesson } from "@/lib/db";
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
  MAX_BYTES,
  MAX_SECONDS,
  validSelection,
} from "@/lib/domain";
import { mediaToken } from "@/lib/media-token";
import { sample } from "@/lib/sample";
import { speech, transcriptResult, translate } from "@/lib/providers";
export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ path: string[] }> };
async function dispatch(request: Request, ctx: Context) {
  const userId = await owner();
  const { path } = await ctx.params;
  const [resource, id, action] = path;
  if (request.method !== "GET") sameOrigin(request);
  const db = await collections();
  if (resource === "library" && request.method === "GET") {
    const bankId = `default-${userId}`;
    await db.banks.updateOne(
      { _id: bankId },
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
      db.words.find({ userId }).sort({ createdAt: -1 }).limit(1000).toArray(),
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
    const body = lookupSchema.parse(await jsonBody(request));
    await validateContext();
    await limited(userId, "lookups", 150);
    return Response.json(await translate(body.text, body.context));
    async function validateContext() {
      const lesson =
        body.lessonId === "sample"
          ? sample
          : await db.lessons.findOne({ id: body.lessonId, userId });
      if (
        !lesson ||
        !lesson.segments.some(
          (s) =>
            s.text === body.context &&
            s.start === body.start &&
            validSelection(body.text, s.text),
        )
      )
        throw new HttpError(400, "Select text from a transcript segment.");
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
    if (
      !lesson ||
      !lesson.segments.some(
        (s) =>
          s.start === body.start &&
          s.text === body.context &&
          validSelection(body.text, s.text),
      )
    )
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
        "Audio uploads need the storage, speech, and public URL settings.",
      );
    const body = fileSchema.parse(await jsonBody(request));
    const ext = extension(body.name);
    if (!ext) throw new HttpError(400, "Use MP3, WAV, or M4A audio.");
    await limited(userId, "uploads", 10);
    const lessonId = randomUUID();
    const doc = {
      _id: lessonId,
      id: lessonId,
      userId,
      title: body.name.replace(/\.[^.]+$/, ""),
      status: "uploading" as const,
      duration: body.duration,
      segments: [],
      createdAt: new Date().toISOString(),
      uploadPath: `audio/${userId}/${lessonId}.${ext}`,
    };
    await db.lessons.insertOne(doc);
    return Response.json({ ...publicLesson(doc), uploadPath: doc.uploadPath });
  }
  if (resource === "lessons" && id) {
    const lesson = await db.lessons.findOne({ id, userId });
    if (!lesson) throw new HttpError(404, "Lesson not found.");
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
      await del(lesson.uploadPath);
      await db.lessons.deleteOne({ id, userId });
      return Response.json({ ok: true });
    }
    if (action === "start" && request.method === "POST") {
      if (lesson.status !== "uploading")
        return Response.json(publicLesson(lesson));
      if (!features().upload)
        throw new HttpError(503, "Transcription is not configured.");
      const blob = await head(lesson.uploadPath);
      if (blob.size > MAX_BYTES)
        throw new HttpError(400, "Audio must be under 50 MB.");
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
      if (!duration || !Number.isFinite(duration) || duration > MAX_SECONDS)
        throw new HttpError(
          400,
          "Audio must have a valid duration of no more than 30 minutes.",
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
      } catch {
        // A timeout may occur after acceptance: never silently submit a second paid job.
        await db.lessons.updateOne(
          { id, userId },
          {
            $set: {
              status: "submission_unknown",
              error: submitted
                ? "The job was accepted but could not be saved. Contact the administrator to reconcile it."
                : "The service did not confirm submission. Contact the administrator before trying another upload.",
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
                "Submission was interrupted. Contact the administrator to reconcile the provider job.",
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
