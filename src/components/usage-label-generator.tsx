"use client";
import { useEffect, useRef } from "react";
import type { Word } from "@/lib/types";
import { usageDay } from "@/lib/usage-policy";
import { api } from "@/lib/api-client";

/** Optional background enrichment; never blocks a save or changes manual labels. */
export function UsageLabelGenerator({
  words,
  enabled,
  identity,
  onSaved,
}: {
  words: Word[];
  enabled: boolean;
  identity: string;
  onSaved: (words: Word[]) => void;
}) {
  const mounted = useRef(false);
  const busy = useRef(false);
  const save = useRef(onSaved);
  useEffect(() => {
    save.current = onSaved;
  }, [onSaved]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (!enabled || busy.current) return;
    const timer = setTimeout(() => {
      const key = `convocab-auto-labels:${identity}:${usageDay()}`;
      let state: { runs: number; ids: string[] };
      try {
        state = JSON.parse(
          sessionStorage.getItem(key) || '{"runs":0,"ids":[]}',
        );
        if (
          !Number.isInteger(state.runs) ||
          !Array.isArray(state.ids) ||
          state.runs >= 2
        )
          return;
      } catch {
        return;
      }
      const candidates = words
        .filter(
          (word) =>
            (!word.registers?.length || !word.domains?.length) &&
            !state.ids.includes(word.id),
        )
        .slice(0, 20);
      if (!candidates.length) return;
      const wordIds = candidates.map((word) => word.id);
      try {
        sessionStorage.setItem(
          key,
          JSON.stringify({
            runs: state.runs + 1,
            ids: [...state.ids, ...wordIds],
          }),
        );
      } catch {
        return;
      }
      busy.current = true;
      void api<{ words: Word[] }>("word-usage", { wordIds })
        .then((result) => {
          if (mounted.current) save.current(result.words);
        })
        .catch(() => {
          /* Optional suggestions must never interrupt studying. */
        })
        .finally(() => {
          busy.current = false;
        });
    }, 1500);
    return () => clearTimeout(timer);
  }, [words, enabled, identity]);
  return null;
}
