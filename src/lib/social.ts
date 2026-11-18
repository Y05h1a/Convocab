import { z } from "zod";
export type SharedWord = { text: string; pinyin: string; meaning: string };
export type SocialMessage = {
  id: string;
  sender: string;
  participants: string[];
  text: string;
  word?: SharedWord;
  createdAt: string;
};
export type SocialContact = { id: string; name: string; username?: string };
export type SocialState = {
  me: SocialContact;
  contacts: SocialContact[];
  messages: SocialMessage[];
};
export const socialAction = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("profile"),
    name: z.string().trim().min(1).max(40),
  }),
  z.object({
    action: z.literal("connect"),
    identifier: z.string().trim().min(1).max(254),
  }),
  z
    .object({
      action: z.literal("send"),
      recipient: z.string().min(1).max(100),
      text: z.string().trim().max(2000),
      wordId: z.string().max(100).optional(),
    })
    .refine((v) => v.text || v.wordId, "Write a message or choose a word."),
  z.object({
    action: z.literal("save"),
    messageId: z.string().uuid(),
    bankId: z.string().min(1).max(100),
  }),
]);
export const demoSocial: SocialState = {
  me: { id: "demo", name: "You" },
  contacts: [
    { id: "mei", name: "Mei Chen" },
    { id: "alex", name: "Alex Rivera" },
  ],
  messages: [
    {
      id: "welcome",
      sender: "mei",
      participants: ["demo", "mei"],
      text: "你好！ Want to practice Mandarin together? Send me a word you learned today.",
      createdAt: "2026-11-17T10:00:00Z",
    },
    {
      id: "sample-word",
      sender: "mei",
      participants: ["demo", "mei"],
      text: "Here’s one for our next tea order ☕",
      word: { text: "烏龍茶", pinyin: "wū lóng chá", meaning: "Oolong tea" },
      createdAt: "2026-11-17T10:01:00Z",
    },
  ],
};
