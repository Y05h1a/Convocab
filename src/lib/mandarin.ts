import { transcriptPinyin } from "./pronunciation";
import * as OpenCC from "opencc-js";
const traditional = OpenCC.Converter({ from: "cn", to: "tw" });
export function mandarin(text: string) {
  const converted = traditional(text);
  return { text: converted, pinyin: transcriptPinyin(converted) };
}
