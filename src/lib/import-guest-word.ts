import "server-only";
import { randomUUID } from "node:crypto";
import { MongoServerError } from "mongodb";
import { collections, publicDoc } from "./db";
import { limited } from "./http";
import { guestImportSchema } from "./guest-import";

export async function importGuestWord(userId: string, input: unknown) {
  const { bankName, word } = guestImportSchema.parse(input);
  const { banks, words } = await collections();
  let bank = await banks.findOne({ userId, name: bankName });
  if (!bank) {
    await limited(userId, "banks", 30);
    const id = randomUUID();
    try {
      await banks.updateOne(
        { userId, name: bankName },
        { $setOnInsert: { _id: id, id, userId, name: bankName } },
        { upsert: true },
      );
    } catch (error) {
      if (!(error instanceof MongoServerError && error.code === 11000))
        throw error;
    }
    bank = await banks.findOne({ userId, name: bankName });
  }
  if (!bank) throw new Error("Import bank unavailable");
  const key = {
    userId,
    bankId: bank.id,
    text: word.text,
    meaning: word.meaning,
  };
  let saved = await words.findOne(key);
  if (!saved) {
    await limited(userId, "saves", 300);
    const id = randomUUID();
    try {
      await words.updateOne(
        key,
        {
          $setOnInsert: {
            _id: id,
            id,
            ...key,
            ...word,
            // Guest source IDs must never grant access to another owner's recording.
            lessonId: "guest-import",
            start: 0,
            createdAt: new Date().toISOString(),
          },
        },
        { upsert: true },
      );
    } catch (error) {
      if (!(error instanceof MongoServerError && error.code === 11000))
        throw error;
    }
    saved = await words.findOne(key);
  }
  if (!saved) throw new Error("Imported word unavailable");
  return { bank: publicDoc(bank), word: publicDoc(saved) };
}
