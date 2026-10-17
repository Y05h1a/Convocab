import { z } from "zod";
import type { Word } from "./types";

export type LessonWord = Pick<
  Word,
  "id" | "text" | "pinyin" | "meaning" | "registers" | "domains"
> & { sourceContext?: string };
export const lessonOptionsSchema = z
  .object({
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
export const customContentSchema = z.object({
  title: z.string().trim().min(1).max(120),
  introduction: z.string().trim().min(1).max(700),
  lines: z
    .array(
      z.object({
        wordId: z.string().min(1).max(100),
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
// Exercises are derived from the persisted scene; checking/restarting never needs AI.
export function clozeLine(text: string, word: string) {
  return text.split(word).join("＿＿＿");
}
