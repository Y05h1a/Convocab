import { z } from "zod";
import type { Segment } from "./types";
export const MAX_BYTES = 50 * 1024 * 1024;
export const MAX_SECONDS = 1800;
export const fileSchema = z.object({
  name: z.string().min(1).max(180),
  size: z.number().int().positive().max(MAX_BYTES),
  duration: z.number().positive().max(MAX_SECONDS),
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
});
export function activeSegment(segments: Segment[], seconds: number) {
  return segments.findIndex((s) => seconds >= s.start && seconds < s.end);
}
export function validSelection(text: string, context: string) {
  return text.trim().length > 0 && text.length <= 300 && context.includes(text);
}
export function extension(name: string) {
  const ext = name.toLowerCase().split(".").pop();
  return ext && ["mp3", "wav", "m4a"].includes(ext) ? ext : null;
}
export function exportBank(
  words: { text: string; pinyin: string; meaning: string; context: string }[],
) {
  const escape = (value: string) =>
    value
      .replaceAll("\\", "\\\\")
      .replaceAll("\t", "\\t")
      .replaceAll("\r", "\\r")
      .replaceAll("\n", "\\n");
  return (
    "Convocab vocabulary v1\ntext\tpinyin\tmeaning\tcontext\n" +
    words
      .map((w) =>
        [w.text, w.pinyin, w.meaning, w.context].map(escape).join("\t"),
      )
      .join("\n")
  );
}
