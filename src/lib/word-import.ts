import { wordSchema } from "./domain";

export const IMPORT_MAX_BYTES = 8 * 1024 * 1024;
export const importedWordSchema = wordSchema
  .pick({
    text: true,
    pinyin: true,
    meaning: true,
    context: true,
    registers: true,
    domains: true,
  })
  .strict();
export type ImportedWord = ReturnType<typeof importedWordSchema.parse>;
export function parseWordExport(raw: string): ImportedWord[] {
  const lines = raw.replace(/^\uFEFF/, "").split(/\r?\n/);
  const version = lines.shift();
  const header = lines.shift();
  const legacy = version === "Convocab vocabulary v1";
  if (
    !(legacy && header === "text\tpinyin\tmeaning\tcontext") &&
    !(
      version === "Convocab vocabulary v2" &&
      header === "text\tpinyin\tmeaning\tcontext\tspeech_styles\ttopics"
    )
  )
    throw new Error("Choose a Convocab vocabulary .txt export.");
  while (lines.at(-1) === "") lines.pop();
  if (!lines.length) throw new Error("This export has no words to import.");
  if (lines.length > 1000)
    throw new Error("Import up to 1,000 words at a time.");
  const decode = (value: string) =>
    value.replace(/\\(.)/g, (_, char: string) => {
      const escapes: Record<string, string> = {
        "\\": "\\",
        t: "\t",
        r: "\r",
        n: "\n",
      };
      if (!(char in escapes)) throw new Error("Invalid escape");
      return escapes[char];
    });
  return lines.map((line, index) => {
    try {
      const fields = line.split("\t");
      if (
        fields.length !== (legacy ? 4 : 6) ||
        fields.some((field) => /(?<!\\)(?:\\\\)*\\$/.test(field))
      )
        throw new Error("Invalid row");
      const [text, pinyin, meaning, context, styles, topics] =
        fields.map(decode);
      return importedWordSchema.parse({
        text,
        pinyin,
        meaning,
        context,
        ...(styles ? { registers: JSON.parse(styles) } : {}),
        ...(topics ? { domains: JSON.parse(topics) } : {}),
      });
    } catch {
      throw new Error(
        `Line ${index + 3} cannot be read. Re-export the file and try again.`,
      );
    }
  });
}

