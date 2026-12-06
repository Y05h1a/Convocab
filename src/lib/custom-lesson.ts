import { z } from "zod";
import type { Word } from "./types";
import { usageShape } from "./vocabulary-labels";

export type LessonWord = Pick<
  Word,
  "id" | "text" | "pinyin" | "meaning" | "registers" | "domains"
> & { sourceContext?: string };
export const lessonRegions = {
  "match-vocabulary": "Match my vocabulary",
  taiwan: "Taiwan Mandarin",
  mainland: "Mainland China Mandarin",
  "hong-kong": "Hong Kong Mandarin",
  singapore: "Singapore Mandarin",
  malaysia: "Malaysia Mandarin",
} as const;
export const lessonOptionsSchema = z
  .object({
    region: z
      .enum([
        "match-vocabulary",
        "taiwan",
        "mainland",
        "hong-kong",
        "singapore",
        "malaysia",
      ])
      .default("match-vocabulary"),
    situation: z.string().trim().max(240).default(""),
    difficulty: z
      .enum(["beginner", "intermediate", "advanced"])
      .default("beginner"),
    speechStyle: z
      .enum(["match-vocabulary", "casual", "neutral", "formal"])
      .default("match-vocabulary"),
    includeSourceContext: z.boolean().default(true),
  })
  .strict();
export type LessonOptions = z.infer<typeof lessonOptionsSchema>;
export const defaultLessonOptions = lessonOptionsSchema.parse({});
export const customLessonRequest = z
  .object({
    options: lessonOptionsSchema.default(defaultLessonOptions),
    wordIds: z
      .array(z.string().min(1).max(100))
      .min(5)
      .max(10)
      .refine(
        (ids) => new Set(ids).size === ids.length,
        "Choose 5–10 different saved entries.",
      ),
  })
  .strict();
export const guestCustomLessonRequest = customLessonRequest
  .extend({
    guestWords: z
      .array(
        z
          .object({
            id: z.string().min(1).max(100),
            text: z.string().trim().min(1).max(300),
            pinyin: z.string().trim().min(1).max(300),
            meaning: z.string().trim().min(1).max(500),
            context: z.string().max(240),
            registers: usageShape.registers.optional(),
            domains: usageShape.domains.optional(),
          })
          .strict(),
      )
      .min(5)
      .max(10),
  })
  .superRefine((value, ctx) => {
    if (
      value.guestWords.length !== value.wordIds.length ||
      new Set(value.guestWords.map((w) => w.id)).size !==
        value.wordIds.length ||
      value.guestWords.some((w) => !value.wordIds.includes(w.id))
    )
      ctx.addIssue({
        code: "custom",
        message: "Choose 5–10 different entries from your word bank.",
      });
  });
export const customContentSchema = z.object({
  title: z.string().trim().min(1).max(120),
  introduction: z.string().trim().min(1).max(700),
  lines: z
    .array(
      z.object({
        wordId: z.string().min(1).max(100),
        expression: z.string().trim().min(1).max(300).optional(),
        text: z.string().trim().min(1).max(700),
        pinyin: z.string().trim().min(1).max(1400),
        meaning: z.string().trim().min(1).max(1400),
      }),
    )
    .min(5)
    .max(10),
});
export type CustomContent = z.infer<typeof customContentSchema>;
export type CustomLessonSummary = {
  id: string;
  title: string;
  status: "generating" | "ready" | "failed";
  createdAt: string;
  wordIds: string[];
  options?: LessonOptions;
  error?: string;
};
export type CustomLesson = CustomLessonSummary & {
  words: LessonWord[];
  content?: CustomContent;
};
export type CustomLessonPage = {
  items: CustomLessonSummary[];
  nextCursor: string | null;
};

