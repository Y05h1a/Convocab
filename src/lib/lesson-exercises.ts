import { pinyin } from "pinyin-pro";
import { chineseText } from "./chinese-script";

// Split before generating pronunciation so the answer can never leak into a hint.
export function gapParts(text: string, word: string) {
  return (word ? text.split(word) : [text]).map((text) => ({
    text,
    pinyin: text ? pinyin(text, { toneType: "symbol" }) : "",
  }));
}

export function matchesTranslation(answer: string, sample: string) {
  const normalize = (value: string) =>
    chineseText(value.normalize("NFKC"), "simplified")
      .replace(/[\p{P}\p{Z}\s]/gu, "")
      .toLowerCase();
  return !!normalize(answer) && normalize(answer) === normalize(sample);
}
