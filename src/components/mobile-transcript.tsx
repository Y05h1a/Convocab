"use client";
import { useMemo, useRef, useState } from "react";
import { SeekableTranscriptLine } from "./seekable-transcript-line";
import { timestamp } from "@/lib/utils";
import { useChinese } from "./chinese-script";
import { sourceSelection } from "@/lib/chinese-script";
import type { Segment } from "@/lib/types";
import type { LookupAnchor } from "@/lib/lookup-position";

export function MobileTranscript({
  segments,
  onSelect,
  onDismiss,
  onSeek,
  active,
}: {
  segments: Segment[];
  onSeek: (time: number) => void;
  active: number;
  onSelect: (
    text: string,
    segment: Pick<Segment, "text" | "start">,
    anchor: LookupAnchor,
    offset: number,
  ) => void;
  onDismiss: () => void;
}) {
  const chinese = useChinese();
  const root = useRef<HTMLDivElement>(null);
  const gesture = useRef<{
    id: number;
    start: number;
    end: number;
    x: number;
    y: number;
    selecting: boolean;
  } | null>(null);
  const [range, setRange] = useState<[number, number] | null>(null);
  const tokens = useMemo(() => {
    const segmenter = new Intl.Segmenter("zh", { granularity: "word" });
    return segments.flatMap((line, lineIndex) => {
      const displayed = chinese.text(line.text);
      return Array.from(segmenter.segment(displayed), (part) => ({
        line: lineIndex,
        text: part.segment,
        source:
          sourceSelection(
            line.text,
            displayed,
            part.index,
            part.index + part.segment.length,
          ) ?? part.segment,
      }));
    });
  }, [segments, chinese]);
  const lines = useMemo(() => {
    const grouped = segments.map(
      () => [] as { token: (typeof tokens)[number]; index: number }[],
    );
    tokens.forEach((token, index) =>
      grouped[token.line].push({ token, index }),
    );
    return grouped;
  }, [segments, tokens]);
  function finish(start: number, end: number) {
    const first = Math.min(start, end),
      last = Math.max(start, end);
    const chosen = tokens.slice(first, last + 1);
    const rects = Array.from(
      root.current!.querySelectorAll<HTMLElement>("[data-token]"),
    )
      .slice(first, last + 1)
      .map((el) => el.getBoundingClientRect());
    const left = Math.min(...rects.map((r) => r.left));
    const top = Math.min(...rects.map((r) => r.top));
    onSelect(
      chosen
        .map(
          (t, i) => (i && chosen[i - 1].line !== t.line ? "\n" : "") + t.source,
        )
        .join(""),
      {
        text: segments
          .slice(chosen[0].line, chosen.at(-1)!.line + 1)
          .map((s) => s.text)
          .join("\n"),
        start: segments[chosen[0].line].start,
      },
      {
        left,
        top,
        width: Math.max(...rects.map((r) => r.right)) - left,
        height: Math.max(...rects.map((r) => r.bottom)) - top,
      },
      tokens
        .slice(0, first)
        .filter((token) => token.line === chosen[0].line)
        .reduce((length, token) => length + token.source.length, 0),
    );
  }
  return (
    <div
      ref={root}
      className="mobile-transcript transcript-lines"
      aria-label="Transcript"
      onContextMenu={(e) => e.preventDefault()}
      onScroll={() => {
        onDismiss();
      }}
      onPointerMove={(e) => {
        const current = gesture.current;
        if (!current || current.id !== e.pointerId) return;
        const dx = Math.abs(e.clientX - current.x);
        const dy = Math.abs(e.clientY - current.y);
        if (!current.selecting) {
          if (dy > 8 && dy >= dx) {
            gesture.current = null;
            setRange(null);
            return;
          }
          if (dx <= 8) return;
          current.selecting = true;
        }
        const target = document
          .elementFromPoint(e.clientX, e.clientY)
          ?.closest<HTMLElement>("[data-token]");
        if (!target || !root.current?.contains(target)) return;
        current.end = Number(target.dataset.token);
        setRange([
          Math.min(current.start, current.end),
          Math.max(current.start, current.end),
        ]);
      }}
      onPointerUp={(e) => {
        const current = gesture.current;
        if (!current || current.id !== e.pointerId) return;
        gesture.current = null;
        finish(current.start, current.end);
      }}
      onPointerCancel={() => {
        gesture.current = null;
        setRange(null);
      }}
    >
      <p className="mobile-selection-hint">
        Tap words to translate; drag sideways to select. Tap a timestamp or line
        space to seek. Swipe up or down to scroll.
      </p>
      {segments.map((line, lineIndex) => (
        <SeekableTranscriptLine
          className={
            active === lineIndex
              ? "mobile-transcript-line is-current"
              : "mobile-transcript-line"
          }
          lang={chinese.lang}
          key={line.id}
          index={lineIndex}
          onSeek={() => {
            onDismiss();
            onSeek(line.start);
          }}
        >
          <button
            className="mobile-line-seek"
            aria-label={`Seek to ${timestamp(line.start)}`}
            onClick={() => {
              onDismiss();
              onSeek(line.start);
            }}
          >
            {timestamp(line.start)}
          </button>
          <div>
            {lines[lineIndex].map(({ token, index }) => (
              <span
                key={index}
                data-token={index}
                role="button"
                tabIndex={0}
                aria-label={`Translate ${token.text}`}
                className={
                  range && index >= range[0] && index <= range[1]
                    ? "is-selected"
                    : undefined
                }
                onPointerDown={(e) => {
                  if (!e.isPrimary || e.button !== 0) return;
                  onDismiss();
                  gesture.current = {
                    id: e.pointerId,
                    start: index,
                    end: index,
                    x: e.clientX,
                    y: e.clientY,
                    selecting: false,
                  };
                  setRange([index, index]);
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setRange([index, index]);
                    finish(index, index);
                  }
                }}
              >
                {token.text}
              </span>
            ))}
          </div>
        </SeekableTranscriptLine>
      ))}
    </div>
  );
}
