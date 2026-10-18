import * as OpenCC from "opencc-js";
export type ChineseScript = "traditional" | "simplified";
const converters = {
  traditional: OpenCC.Converter({ from: "cn", to: "tw" }),
  simplified: OpenCC.Converter({ from: "tw", to: "cn" }),
};
const cache = new Map<string, string>();
export function chineseText(text: string, script: ChineseScript) {
  const key = `${script}:${text}`;
  const existing = cache.get(key);
  if (existing !== undefined) return existing;
  const converted = converters[script](text);
  if (cache.size >= 2000) cache.clear();
  cache.set(key, converted);
  return converted;
}

// Script conversion preserves character positions, but a converted character
// can occupy two UTF-16 units. Translate DOM offsets back to the source text;
// never reverse-convert selections (e.g. 發 and 髮 both become 发).
export function sourceSelection(
  source: string,
  displayed: string,
  start: number,
  end: number,
) {
  if (end <= start) return "";
  const original = Array.from(source);
  const visible = Array.from(displayed);
  if (original.length !== visible.length) return null;
  let offset = 0;
  return original
    .filter((_, index) => {
      const next = offset + visible[index].length;
      const selected = next > start && offset < end;
      offset = next;
      return selected;
    })
    .join("");
}
