import type { Word } from "./types";
/** Merge only optional labels; a delayed suggestion must not revert a user edit. */
export function mergeAutomaticLabels(current: Word, suggestion?: Word): Word {
  if (
    !suggestion ||
    current.text !== suggestion.text ||
    current.meaning !== suggestion.meaning ||
    current.context !== suggestion.context
  )
    return current;
  return {
    ...current,
    registers: current.registers?.length
      ? current.registers
      : suggestion.registers,
    domains: current.domains?.length ? current.domains : suggestion.domains,
  };
}
