import { head } from "@vercel/blob";
import { collections } from "@/lib/db";
import { handle, HttpError } from "@/lib/http";
import { learningOwner } from "@/lib/guest";
import { validMediaToken } from "@/lib/media-token";
export const runtime = "nodejs";
export const maxDuration = 60;
export const GET = (
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) =>
  handle(async () => {
    const { id } = await params;
    const url = new URL(request.url);
    const expires = Number(url.searchParams.get("expires"));
    const signed = validMediaToken(
      id,
      expires,
      url.searchParams.get("token") || "",
      process.env.MEDIA_SIGNING_SECRET || "",
    );
    const userId = signed ? undefined : await learningOwner(request);
    const { lessons } = await collections();
    const lesson = await lessons.findOne({ id, ...(userId ? { userId } : {}) });
    if (!lesson || lesson.source === "youtube" || !lesson.uploadPath)
      throw new HttpError(404, "Recording not found.");
    if (lesson.expiresAt && lesson.expiresAt.getTime() <= Date.now())
      throw new HttpError(410, "This demo recording has expired.");
    const blob = await head(lesson.uploadPath);
    // The URL comes from our private store, never from request input. Forward range
    // reads to support seeking without buffering a recording in function memory.
    const headers: Record<string, string> = {
      authorization: `Bearer ${process.env.BLOB_READ_WRITE_TOKEN}`,
    };
    const range = request.headers.get("range");
    if (range && /^bytes=\d*-\d*$/.test(range)) headers.range = range;
    const audio = await fetch(blob.url, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(50000),
    });
    if (!audio.ok && audio.status !== 416)
      throw new HttpError(502, "Audio is temporarily unavailable.");
    const outgoing = new Headers({
      "Cache-Control": "private, no-store",
      "Content-Type": blob.contentType,
      "X-Content-Type-Options": "nosniff",
    });
    for (const key of ["content-range", "content-length", "accept-ranges"]) {
      const value = audio.headers.get(key);
      if (value) outgoing.set(key, value);
    }
    return new Response(audio.body, {
      status: audio.status,
      headers: outgoing,
    });
  });
