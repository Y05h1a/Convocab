import { z } from "zod";
import { usageShape, type VocabularyUsage } from "./vocabulary-labels";
import type { Segment } from "./types";
export const MAX_BYTES = 50 * 1024 * 1024;
export const MAX_SECONDS = 900;
export const lessonTitleSchema = z
  .object({
    title: z.string().trim().min(1, "Enter a transcript name.").max(180),
  })
  .strict();
export const fileSchema = z.object({
  title: z
    .string()
    .trim()
    .max(180, "Keep the title under 181 characters.")
    .optional(),
  name: z.string().min(1).max(180),
  size: z
    .number()
    .int()
    .positive()
    .max(MAX_BYTES, "File too large. Choose audio up to 50 MB."),
  duration: z
    .number()
    .positive("Choose playable audio.")
    .max(MAX_SECONDS, "Choose audio no longer than 15 minutes."),
  consent: z.literal(true),
});
export const lookupSchema = z.object({
  text: z.string().trim().min(1).max(300),
  context: z.string().max(1200),
  lessonId: z.string().min(1).max(100),
  start: z.number().nonnegative(),
});
export const wordSchema = lookupSchema.extend({
  bankId: z.string().min(1).max(100),
  pinyin: z.string().trim().min(1).max(2000),
  meaning: z.string().trim().min(1).max(2000),
  registers: usageShape.registers.optional(),
  domains: usageShape.domains.optional(),
});
export const wordEditSchema = wordSchema
  .pick({
    text: true,
    pinyin: true,
    meaning: true,
    registers: true,
    domains: true,
  })
  .extend({ bankId: wordSchema.shape.bankId.optional() })
  .strict();
export function activeSegment(segments: Segment[], seconds: number) {
  return segments.findIndex((s) => seconds >= s.start && seconds < s.end);
}
export function validSelection(text: string, context: string) {
  return text.trim().length > 0 && text.length <= 300 && context.includes(text);
}
export function validTranscriptSelection(
  segments: Segment[],
  selection: { text: string; context: string; start: number },
) {
  if (
    selection.context.length > 1200 ||
    !validSelection(selection.text, selection.context)
  )
    return false;
  return segments.some((segment, first) => {
    if (segment.start !== selection.start) return false;
    let context = "";
    for (let last = first; last < segments.length; last++) {
      context += (last === first ? "" : "\n") + segments[last].text;
      if (context === selection.context) return true;
      if (context.length >= selection.context.length) break;
    }
    return false;
  });
}
export function extension(name: string) {
  const ext = name.toLowerCase().split(".").pop();
  return ext && ["mp3", "wav", "m4a"].includes(ext) ? ext : null;
}
export function exportBank(
  words: ({
    text: string;
    pinyin: string;
    meaning: string;
    context: string;
  } & VocabularyUsage)[],
) {
  const escape = (value: string) =>
    value
      .replaceAll("\\", "\\\\")
      .replaceAll("\t", "\\t")
      .replaceAll("\r", "\\r")
      .replaceAll("\n", "\\n");
  return (
    "Convocab vocabulary v2\ntext\tpinyin\tmeaning\tcontext\tspeech_styles\ttopics\n" +
    words
      .map((w) =>
        [
          w.text,
          w.pinyin,
          w.meaning,
          w.context,
          w.registers === undefined ? "" : JSON.stringify(w.registers),
          w.domains === undefined ? "" : JSON.stringify(w.domains),
        ]
          .map(escape)
          .join("\t"),
      )
      .join("\n")
  );
}

