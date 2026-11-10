import { handle, owner, sameOrigin, jsonBody, HttpError } from "@/lib/http";
import { guestImportSchema } from "@/lib/guest-import";
import { z } from "zod";
import { importGuestWord } from "@/lib/import-guest-word";
export const runtime = "nodejs";
export const POST = (request: Request) =>
  handle(async () => {
    sameOrigin(request);
    const userId = await owner();
    const { accountId, ...item } = guestImportSchema
      .extend({ accountId: z.string().min(1).max(100) })
      .parse(await jsonBody(request));
    if (accountId !== userId)
      throw new HttpError(
        409,
        "Your account changed. Refresh before importing guest words.",
      );
    return Response.json(await importGuestWord(userId, item), {
      headers: { "Cache-Control": "private, no-store" },
    });
  });
