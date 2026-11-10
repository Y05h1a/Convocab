import { z } from "zod";
import { wordSchema } from "./domain";
import type { Library } from "./types";

export const guestImportSchema = z
  .object({
    bankName: z.string().trim().min(1).max(60),
    word: wordSchema
      .omit({ bankId: true, lessonId: true, start: true })
      .strict(),
  })
  .strict();
export type GuestImportItem = z.infer<typeof guestImportSchema>;
export function guestImportItems(raw: string): GuestImportItem[] {
  const library = JSON.parse(raw) as Library;
  if (!Array.isArray(library.words) || !Array.isArray(library.banks))
    throw new Error(
      "Guest words could not be read. Your browser copy has not been changed.",
    );
  return library.words.map((word) =>
    guestImportSchema.parse({
      bankName:
        library.banks.find((bank) => bank.id === word.bankId)?.name ||
        "Imported guest words",
      word: {
        text: word.text,
        pinyin: word.pinyin,
        meaning: word.meaning,
        context: word.context,
        registers: word.registers,
        domains: word.domains,
      },
    }),
  );
}
// Only remember confirmed imports, scoped to the signed-in account. Never remove guest data.
export const importReceiptKey = (identity: string) =>
  `convocab-guest-import:${identity}`;
export const importFingerprint = (item: GuestImportItem) =>
  JSON.stringify(item);
