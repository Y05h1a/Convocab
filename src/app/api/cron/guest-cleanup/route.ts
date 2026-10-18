import { timingSafeEqual } from "node:crypto";
import { handle, HttpError } from "@/lib/http";
import { cleanupGuests } from "@/lib/guest-cleanup";
export const runtime = "nodejs";
export const maxDuration = 60;
export const GET = (request: Request) =>
  handle(async () => {
    const expected = `Bearer ${process.env.CRON_SECRET || ""}`;
    const actual = request.headers.get("authorization") || "";
    if (
      !process.env.CRON_SECRET ||
      Buffer.byteLength(actual) !== Buffer.byteLength(expected) ||
      !timingSafeEqual(Buffer.from(actual), Buffer.from(expected))
    )
      throw new HttpError(401, "Unauthorized.");
    const result = await cleanupGuests();
    return Response.json(result, {
      status: result.failed || result.pending ? 503 : 200,
    });
  });
