import { z } from "zod";
import type { Word } from "./types";
export type SharedWord = { text: string; pinyin: string; meaning: string };
export type VocabularyToken = { kind: "word" | "filler"; id: string };
export const chatFillers = [
  { id: "i", text: "我", meaning: "I / me" },
  { id: "you", text: "你", meaning: "you" },
  { id: "is", text: "是", meaning: "am / is / are" },
  { id: "not", text: "不", meaning: "not" },
  { id: "and", text: "和", meaning: "and" },
  { id: "de", text: "的", meaning: "possessive particle" },
  { id: "le", text: "了", meaning: "completion particle" },
  { id: "ma", text: "嗎", meaning: "question particle" },
  { id: "comma", text: "，", meaning: "comma" },
  { id: "period", text: "。", meaning: "period" },
  { id: "question", text: "？", meaning: "question mark" },
  { id: "newline", text: "\n", meaning: "new line" },
];
export function composeVocabulary(
  tokens: VocabularyToken[],
  words: Pick<Word, "id" | "text">[],
) {
  const lookup = new Map(words.map((word) => [word.id, word.text]));
  return tokens
    .map((token) => {
      const text =
        token.kind === "word"
          ? lookup.get(token.id)
          : chatFillers.find((filler) => filler.id === token.id)?.text;
      if (text === undefined)
        throw new Error(
          "A selected word is no longer available. Remove it and try again.",
        );
      return text;
    })
    .join("");
}
export type SocialMessage = {
  id: string;
  sender: string;
  participants: string[];
  text: string;
  mode?: "manual" | "vocabulary";
  word?: SharedWord;
  createdAt: string;
};
export type SocialContact = { id: string; name: string; username?: string };
export type RequestKind = "chat" | "friend";
export type Consent = {
  from: string;
  status: "pending" | "accepted" | "declined";
};
export type SocialRelation = {
  _id: string;
  participants: string[];
  chat?: Consent;
  friend?: Consent;
};
export const relationId = (a: string, b: string) =>
  JSON.stringify([a, b].sort());
export type SocialRequest = {
  id: string;
  kind: RequestKind;
  from: string;
  status: Consent["status"];
  peer: SocialContact;
};
export type SocialState = {
  me: SocialContact;
  contacts: SocialContact[];
  friends: SocialContact[];
  requests: SocialRequest[];
  messages: SocialMessage[];
};
export const socialAction = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("open-chat"),
    recipient: z.string().min(1).max(100),
  }),
  z.object({
    action: z.literal("profile"),
    name: z.string().trim().min(1).max(40),
  }),
  z.object({
    action: z.literal("connect"),
    identifier: z.string().trim().min(1).max(254),
    kind: z.enum(["chat", "friend"]).default("chat"),
  }),
  z.object({
    action: z.literal("respond"),
    requestId: z.string().min(1).max(300),
    kind: z.enum(["chat", "friend"]),
    accept: z.boolean(),
  }),
  z
    .object({
      action: z.literal("send"),
      recipient: z.string().min(1).max(100),
      mode: z.enum(["manual", "vocabulary"]).default("manual"),
      text: z.string().trim().max(2000).default(""),
      wordId: z.string().max(100).optional(),
      tokens: z
        .array(
          z.object({
            kind: z.enum(["word", "filler"]),
            id: z.string().min(1).max(100),
          }),
        )
        .max(100)
        .optional(),
    })
    .superRefine((v, ctx) => {
      if (
        v.mode === "manual"
          ? !v.text && !v.wordId
          : !v.tokens?.some((t) => t.kind === "word") || !!v.text || !!v.wordId
      )
        ctx.addIssue({
          code: "custom",
          message:
            v.mode === "manual"
              ? "Write a message or choose a word."
              : "Build your message from saved words and optional fillers.",
        });
    }),
  z.object({
    action: z.literal("save"),
    messageId: z.string().uuid(),
    bankId: z.string().min(1).max(100),
  }),
]);

/** Search stays Latin-text based; normalize tone marks, tone numbers and spacing. */
export function normalizePinyin(value: string) {
  return value
    .toLowerCase()
    .replace(/u:/g, "v")
    .normalize("NFD")
    .replace(/u\u0308/g, "v")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[1-5]/g, "")
    .replace(/[\s'’-]/g, "");
}
export function matchesSocialWord(
  word: Pick<Word, "meaning" | "pinyin">,
  query: string,
) {
  const value = query.trim().toLowerCase();
  if (!value) return true;
  return (
    word.meaning.toLowerCase().includes(value) ||
    (!!normalizePinyin(value) &&
      normalizePinyin(word.pinyin).includes(normalizePinyin(value)))
  );
}

