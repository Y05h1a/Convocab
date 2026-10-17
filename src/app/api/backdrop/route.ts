import { randomUUID } from "node:crypto";
import { Binary } from "mongodb";
import { handle, owner, sameOrigin, limited, HttpError } from "@/lib/http";
import {
  preferenceCollection,
  publicPreferences,
} from "@/lib/account-preferences";
import { readBackdropBody, normalizeBackdrop } from "@/lib/backdrop";
export const runtime = "nodejs";
export const GET = () =>
  handle(async () => {
    const userId = await owner();
    const doc = await (
      await preferenceCollection()
    ).findOne({ _id: userId }, { projection: { backdrop: 1 } });
    if (!doc?.backdrop?.data)
      throw new HttpError(404, "No backdrop has been saved.");
    return new Response(new Uint8Array(doc.backdrop.data.buffer), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
export const PUT = (request: Request) =>
  handle(async () => {
    const userId = await owner();
    sameOrigin(request);
    await limited(userId, "backdrops", 20);
    const { data, info } = await normalizeBackdrop(
      await readBackdropBody(request),
    );
    const doc = await (
      await preferenceCollection()
    ).findOneAndUpdate(
      { _id: userId },
      {
        $set: {
          backdrop: {
            version: randomUUID(),
            width: info.width,
            height: info.height,
            data: new Binary(data),
          },
        },
      },
      {
        upsert: true,
        returnDocument: "after",
        projection: { "backdrop.data": 0 },
      },
    );
    return Response.json(publicPreferences(doc));
  });
export const DELETE = (request: Request) =>
  handle(async () => {
    const userId = await owner();
    sameOrigin(request);
    const doc = await (
      await preferenceCollection()
    ).findOneAndUpdate(
      { _id: userId },
      { $unset: { backdrop: "" } },
      { returnDocument: "after" },
    );
    return Response.json(publicPreferences(doc));
  });
