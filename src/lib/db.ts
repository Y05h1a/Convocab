import "server-only";
import { MongoClient, type Db } from "mongodb";
import type { Lesson, Bank, Word, Review } from "./types";
export type Owned<T> = T & { _id: string; userId: string };
export type LessonDoc = Owned<Lesson> & {
  expiresAt?: Date;
  uploadPath?: string;
  importStartedAt?: Date;
  providerId?: string;
  lastPoll?: Date;
  submittedAt?: Date;
};
declare global {
  var convocabDb: Promise<Db> | undefined;
}
export async function database() {
  if (!process.env.MONGODB_URI) throw new Error("Database not configured");
  if (!global.convocabDb)
    global.convocabDb = (async () => {
      const client = new MongoClient(process.env.MONGODB_URI!, {
        maxPoolSize: 5,
        serverSelectionTimeoutMS: 8000,
      });
      await client.connect();
      const db = client.db(process.env.MONGODB_DB || "convocab");
      await Promise.all([
        db.collection("socialRelations").createIndex({ participants: 1 }),
        db
          .collection("socialProfiles")
          .createIndex({ code: 1 }, { unique: true }),
        db
          .collection("socialMessages")
          .createIndex({ participants: 1, createdAt: -1 }),
        db.collection("lessons").createIndex({ userId: 1, createdAt: -1 }),
        // Cleanup deletes provider audio before removing the document; no TTL here.
        db.collection("lessons").createIndex({ expiresAt: 1 }),
        db.collection("words").createIndex({ userId: 1, createdAt: -1 }),
        db
          .collection("customLessons")
          .createIndex({ userId: 1, createdAt: -1, _id: -1 }),
        db
          .collection("customLessons")
          .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
        db
          .collection("words")
          .createIndex(
            { userId: 1, bankId: 1, text: 1, meaning: 1 },
            { unique: true },
          ),
        db
          .collection("banks")
          .createIndex({ userId: 1, name: 1 }, { unique: true }),
        db.collection("reviews").createIndex({ userId: 1, createdAt: -1 }),
        db
          .collection("analyticsEvents")
          .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
        db.collection("analyticsEvents").createIndex({ receivedAt: 1 }),
        db
          .collection("youtubeCaptionCache")
          .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
        db
          .collection("usage")
          .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      ]);
      return db;
    })().catch((error) => {
      global.convocabDb = undefined;
      throw error;
    });
  return global.convocabDb;
}
export async function collections() {
  const db = await database();
  return {
    lessons: db.collection<LessonDoc>("lessons"),
    banks: db.collection<Owned<Bank>>("banks"),
    words: db.collection<Owned<Word>>("words"),
    reviews: db.collection<Owned<Review>>("reviews"),
  };
}
export function publicDoc<T extends { _id: string; userId: string }>(doc: T) {
  const { _id, userId, ...rest } = doc;
  void _id;
  void userId;
  return rest;
}
export function publicLesson(doc: LessonDoc): Lesson {
  return {
    id: doc.id,
    title: doc.title,
    status: doc.status,
    duration: doc.duration,
    segments: doc.segments || [],
    createdAt: doc.createdAt,
    error: doc.error,
    source: doc.source,
    youtubeId: doc.youtubeId,
    captionProvider: doc.captionProvider,
    captionLanguage: doc.captionLanguage,
  };
}

