import { z } from "zod";

export const translationCheckRequest = z
  .object({
    answers: z
      .array(
        z
          .object({
            wordId: z.string().min(1).max(100),
            text: z.string().trim().min(1).max(1400),
          })
          .strict(),
      )
      .min(1)
      .max(10),
  })
  .strict();

export const translationCheckResult = z.object({
  results: z
    .array(
      z
        .object({
          wordId: z.string().min(1).max(100),
          verdict: z.enum(["correct", "needs-work", "uncertain"]),
          feedback: z.string().trim().min(1).max(700),
        })
        .strict(),
    )
    .min(1)
    .max(10),
});
export type TranslationCheckResult = z.infer<typeof translationCheckResult>;
