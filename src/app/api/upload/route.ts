import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { sameOrigin, handle, HttpError } from "@/lib/http";
import { learningOwner } from "@/lib/guest";
import { isGuest, guestExpiry, GUEST_BYTES } from "@/lib/guest-limits";
import { collections } from "@/lib/db";
import { MAX_BYTES } from "@/lib/domain";
export const runtime = "nodejs";
export const POST = (request: Request) =>
  handle(async () => {
    const body = (await request.json()) as HandleUploadBody;
    return Response.json(
      await handleUpload({
        body,
        request,
        onBeforeGenerateToken: async (pathname) => {
          sameOrigin(request);
          const userId = await learningOwner(request);
          const { lessons } = await collections();
          const lesson = await lessons.findOne({
            userId,
            uploadPath: pathname,
            status: "uploading",
          });
          if (!lesson) throw new HttpError(403, "Upload not authorized.");
          return {
            allowedContentTypes: [
              "audio/mpeg",
              "audio/mp3",
              "audio/wav",
              "audio/x-wav",
              "audio/mp4",
              "audio/x-m4a",
            ],
            maximumSizeInBytes: isGuest(userId) ? GUEST_BYTES : MAX_BYTES,
            addRandomSuffix: false,
            allowOverwrite: false,
            validUntil: Math.min(
              Date.now() + 15 * 60_000,
              guestExpiry(userId)?.getTime() ?? Infinity,
            ),
          };
        },
        // Completion is validated by the user's explicit start request via Blob head.
        onUploadCompleted: async () => {},
      }),
    );
  });
