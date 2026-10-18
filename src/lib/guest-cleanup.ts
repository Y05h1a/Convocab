import "server-only";
import { del } from "@vercel/blob";
import { collections } from "./db";

export async function cleanupGuests(now = new Date()) {
  const { lessons } = await collections();
  // Allow in-flight uploads/import requests to settle after access expires.
  const cutoff = new Date(now.getTime() - 15 * 60_000);
  const expired = await lessons
    .find({ userId: /^guest-/, expiresAt: { $lte: cutoff } })
    .sort({ expiresAt: 1 })
    .limit(51)
    .toArray();
  let deleted = 0,
    failed = 0;
  const queue = expired.slice(0, 50);
  const deadline = Date.now() + 40_000;
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      while (queue.length && Date.now() < deadline) {
        const lesson = queue.shift()!;
        try {
          if (
            !lesson.providerId &&
            ["submitting", "submission_unknown"].includes(lesson.status)
          ) {
            if (lesson.uploadPath)
              await del(lesson.uploadPath, {
                abortSignal: AbortSignal.timeout(5000),
              });
            // Preserve the submission record for an administrator to reconcile
            // a provider job that may have been accepted before a timeout.
            throw new Error("Provider submission requires reconciliation");
          }
          if (lesson.providerId) {
            const response = await fetch(
              `https://api.assemblyai.com/v2/transcript/${encodeURIComponent(lesson.providerId)}`,
              {
                method: "DELETE",
                headers: { authorization: process.env.ASSEMBLYAI_API_KEY! },
                signal: AbortSignal.timeout(5000),
              },
            );
            if (!response.ok && response.status !== 404)
              throw new Error("Provider cleanup failed");
          }
          if (lesson.uploadPath)
            await del(lesson.uploadPath, {
              abortSignal: AbortSignal.timeout(5000),
            });
          await lessons.deleteOne({
            id: lesson.id,
            userId: lesson.userId,
            expiresAt: { $lte: cutoff },
          });
          deleted++;
        } catch {
          // Retain the document so the next scheduled run can retry external cleanup.
          failed++;
        }
      }
    }),
  );
  return {
    deleted,
    failed,
    pending: queue.length + (expired.length > 50 ? 1 : 0),
  };
}
