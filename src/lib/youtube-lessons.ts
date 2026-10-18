import "server-only";
import { createHash } from "node:crypto";
import { MongoServerError } from "mongodb";
import { collections, publicLesson } from "./db";
import { HttpError, limited } from "./http";
import { youtubeId, youtubeImportSchema } from "./youtube";
import { retrieveYouTubeCaptions } from "./youtube-captions";
import { youtubeVideoTitle } from "./youtube-metadata";
import { guestExpiry } from "./guest-limits";

export async function importYouTubeLesson(userId: string, input: unknown) {
  const body = youtubeImportSchema.parse(input);
  let videoId: string;
  try {
    videoId = youtubeId(body.url);
  } catch {
    throw new HttpError(400, "Enter a valid YouTube video link.");
  }
  const { lessons } = await collections();
  const id = `youtube-${createHash("sha256").update(`${userId}:${videoId}`).digest("hex")}`;
  const key = { id, userId };
  const existing = await lessons.findOne(key);
  if (existing?.status === "ready") return publicLesson(existing);
  if (
    existing?.status === "processing" &&
    existing.importStartedAt &&
    existing.importStartedAt.getTime() > Date.now() - 90_000
  )
    throw new HttpError(
      409,
      "This video is already being imported. Wait a moment, then open it from your library.",
    );
  await limited(userId, "youtube-imports", 10);
  const started = new Date();
  const title = body.title || `Youtube - ${videoId}`;
  try {
    await lessons.updateOne(
      {
        _id: id,
        userId,
        $or: [
          { status: "failed" },
          {
            importStartedAt: { $lt: new Date(Date.now() - 90_000) },
            status: "processing",
          },
        ],
      },
      {
        $setOnInsert: {
          _id: id,
          id,
          userId,
          createdAt: started.toISOString(),
          ...(guestExpiry(userId) ? { expiresAt: guestExpiry(userId) } : {}),
        },
        $set: {
          source: "youtube",
          youtubeId: videoId,
          status: "processing",
          title,
          duration: 0,
          segments: [],
          importStartedAt: started,
        },
        $unset: { error: "" },
      },
      { upsert: true },
    );
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000)
      throw new HttpError(
        409,
        "This video is already in your library or being imported. Open it from your library in a moment.",
      );
    throw error;
  }
  try {
    const result = await retrieveYouTubeCaptions(videoId);
    const extractedTitle =
      "title" in result && typeof result.title === "string"
        ? result.title.trim().slice(0, 180)
        : "";
    const videoTitle = body.title
      ? ""
      : extractedTitle || (await youtubeVideoTitle(videoId));
    const finalTitle =
      body.title || `Youtube - ${videoTitle || videoId}`.slice(0, 180);
    const updated = await lessons.findOneAndUpdate(
      { ...key, importStartedAt: started },
      {
        $set: {
          status: "ready",
          segments: result.segments,
          duration: Math.max(...result.segments.map((segment) => segment.end)),
          title: finalTitle,
          captionProvider: result.provider,
          captionLanguage: result.language,
        },
        $unset: { importStartedAt: "", error: "" },
      },
      { returnDocument: "after" },
    );
    if (!updated)
      throw new HttpError(
        409,
        "The lesson changed during import. Open it again from your library.",
      );
    return publicLesson(updated);
  } catch (error) {
    await lessons.updateOne(
      { ...key, importStartedAt: started },
      {
        $set: {
          status: "failed",
          error:
            error instanceof HttpError
              ? error.message
              : "Caption import failed. Try importing this YouTube link again.",
        },
        $unset: { importStartedAt: "" },
      },
    );
    throw error;
  }
}
