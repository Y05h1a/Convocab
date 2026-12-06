import { randomUUID } from "node:crypto";
import { MongoServerError } from "mongodb";
import { z } from "zod";
import { collections, publicDoc } from "@/lib/db";
import {
  handle,
  owner,
  sameOrigin,
  jsonBody,
  HttpError,
  limited,
} from "@/lib/http";
import { importedWordSchema } from "@/lib/word-import";

export const runtime = "nodejs";
export const POST = (request: Request) =>
  handle(async () => {
    sameOrigin(request);
    const userId = await owner();
    const { bankId, accountId, word } = z
      .object({
        bankId: z.string().min(1).max(100),
        accountId: z.string().min(1).max(100),
        word: importedWordSchema,
      })
      .strict()
      .parse(await jsonBody(request));
    if (accountId !== userId)
      throw new HttpError(
        409,
        "Your account changed. Refresh before importing words.",
      );
    const { banks, words } = await collections();
    if (!(await banks.findOne({ id: bankId, userId })))
      throw new HttpError(404, "Word bank not found. Choose another bank.");
    const key = { userId, bankId, text: word.text, meaning: word.meaning };
    let saved = await words.findOne(key);
    let added = false;
    if (!saved) {
      await limited(userId, "saves", 300);
      const id = randomUUID();
      try {
        const result = await words.updateOne(
          key,
          {
            $setOnInsert: {
              _id: id,
              id,
              ...key,
              ...word,
              lessonId: "text-import",
              start: 0,
              createdAt: new Date().toISOString(),
            },
          },
          { upsert: true },
        );
        added = result.upsertedCount === 1;
      } catch (error) {
        if (!(error instanceof MongoServerError && error.code === 11000))
          throw error;
      }
      saved = await words.findOne(key);
    }
    if (!saved)
      throw new HttpError(
        503,
        "This word could not be imported. Please try again.",
      );
    return Response.json(
      { word: publicDoc(saved), added },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  });

