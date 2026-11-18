import { pinyin } from "pinyin-pro";
import { chineseText } from "./chinese-script";

const cache = new Map<string, string[]>();
function syllables(text: string) {
  const existing = cache.get(text);
  if (existing) return existing;
  // The phrase dictionary matches simplified Chinese. Looking up traditional
  // characters directly falls back to incorrect readings such as 車 -> jū.
  const result = pinyin(chineseText(text, "simplified"), {
    toneType: "symbol",
    type: "array",
  });
  if (cache.size >= 500) cache.clear();
  cache.set(text, result);
  return result;
}

export function transcriptPinyin(text: string): string {
  return text
    .split("\n")
    .map((line) => syllables(line).join(" "))
    .join("\n");
}

// Use the same complete-line readings for a selected substring, so polyphonic
// characters retain their context instead of being pronounced in isolation.
export function selectionPinyin(
  text: string,
  context: string,
  offset?: number,
): string {
  const start = offset ?? context.indexOf(text);
  if (start < 0 || context.slice(start, start + text.length) !== text)
    return transcriptPinyin(text);
  const original = Array.from(context);
  const readings = context
    .split("\n")
    .flatMap((line, index) =>
      index ? ["\n", ...syllables(line)] : syllables(line),
    );
  if (readings.length !== original.length) return transcriptPinyin(text);
  const first = Array.from(context.slice(0, start)).length;
  return readings
    .slice(first, first + Array.from(text).length)
    .join(" ")
    .replace(/ *\n */g, "\n");
}
