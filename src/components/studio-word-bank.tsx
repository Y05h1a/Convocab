"use client";
import { useEffect, useId, useRef, useState } from "react";
import { BookOpen, ChevronDown } from "lucide-react";
import { Button } from "./ui/button";
import { useChinese } from "./chinese-script";
import type { Word } from "@/lib/types";

export function StudioWordBank({
  words,
  lessonId,
}: {
  words: Word[];
  lessonId: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  const chinese = useChinese();
  const recent = words
    .filter((word) => word.lessonId === lessonId)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 10);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        root.current?.querySelector("button")?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div
      className="studio-word-bank"
      ref={root}
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget as Node)
        )
          setOpen(false);
      }}
    >
      <Button
        variant="outline"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <BookOpen size={16} />
        Word bank
        <ChevronDown size={14} aria-hidden="true" />
      </Button>
      {open && (
        <section
          id={id}
          tabIndex={0}
          className="studio-word-dropdown"
          aria-label="Recent words from this lesson"
        >
          <header>
            <h2>Recently saved</h2>
            <p>From this lesson · newest first · up to 10 words</p>
          </header>
          {recent.length ? (
            <ul>
              {recent.map((word) => (
                <li key={word.id}>
                  <h3 lang={chinese.lang}>{chinese.text(word.text)}</h3>
                  <p className="studio-word-pinyin">{word.pinyin}</p>
                  <p>{word.meaning}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="studio-word-empty">
              No words saved from this lesson yet. Select a phrase in the
              transcript to add one.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
