"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { SeekableTranscriptLine } from "./seekable-transcript-line";
import { selectionPinyin } from "@/lib/pronunciation";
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
  showPinyin,
  onShowPinyin,
  follow,
  onFollow,
}: {
  segments: Segment[];
  onSeek: (time: number) => void;
  active: number;
  follow: boolean;
  onFollow: (enabled: boolean) => void;
  showPinyin: boolean;
  onShowPinyin: (show: boolean) => void;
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
  const [fontSize, setFontSize] = useState(22);
  const fontSizeRef = useRef(22);
  const suppressPress = useRef(0);
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    let pinch: { distance: number; size: number } | null = null;
    const distance = (touches: TouchList) =>
      Math.hypot(
        touches[0].clientX - touches[1].clientX,
        touches[0].clientY - touches[1].clientY,
      );
    const start = (event: TouchEvent) => {
      if (event.touches.length !== 2) return;
      event.preventDefault();
      pinch = {
        distance: Math.max(1, distance(event.touches)),
        size: fontSizeRef.current,
      };
      gesture.current = null;
      setRange(null);
      suppressPress.current = Infinity;
      dismissRef.current();
    };
    const move = (event: TouchEvent) => {
      if (!pinch || event.touches.length !== 2) return;
      event.preventDefault();
      const size = Math.max(
        16,
        Math.min(36, (pinch.size * distance(event.touches)) / pinch.distance),
      );
      fontSizeRef.current = size;
      setFontSize(size);
    };
    const end = (event: TouchEvent) => {
      if (pinch && event.touches.length < 2) {
        pinch = null;
        suppressPress.current = Date.now() + 500;
      }
    };
    element.addEventListener("touchstart", start, { passive: false });
    element.addEventListener("touchmove", move, { passive: false });
    element.addEventListener("touchend", end);
    element.addEventListener("touchcancel", end);
    return () => {
      element.removeEventListener("touchstart", start);
      element.removeEventListener("touchmove", move);
      element.removeEventListener("touchend", end);
      element.removeEventListener("touchcancel", end);
    };
  }, []);
  const [range, setRange] = useState<[number, number] | null>(null);
  const tokens = useMemo(() => {
    const segmenter = new Intl.Segmenter("zh", { granularity: "word" });
    return segments.flatMap((line, lineIndex) => {
      const displayed = chinese.text(line.text);
      return Array.from(segmenter.segment(displayed), (part) => ({
        line: lineIndex,
        text: part.segment,
        pronunciation: /\p{Script=Han}/u.test(part.segment)
          ? selectionPinyin(
              sourceSelection(
                line.text,
                displayed,
                part.index,
                part.index + part.segment.length,
              ) ?? part.segment,
              line.text,
              sourceSelection(line.text, displayed, 0, part.index)?.length || 0,
            )
          : "",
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
  function centerCurrent() {
    const viewport = root.current;
    const line = viewport?.querySelector<HTMLElement>(
      `[data-index="${active}"]`,
    );
    if (!viewport || !line) return;
    const top =
      line.getBoundingClientRect().top -
      viewport.getBoundingClientRect().top +
      viewport.scrollTop;
    viewport.scrollTo({
      top: top + line.offsetHeight / 2 - viewport.clientHeight / 2,
      behavior: "instant",
    });
  }
  useLayoutEffect(() => {
    const viewport = root.current;
    if (!viewport) return;
    const rows = viewport.querySelectorAll<HTMLElement>(
      ".mobile-transcript-line",
    );
    const layout = () => {
      // Allow even the first and final caption to sit in the viewport's center.
      viewport.style.paddingTop = `${Math.max(0, (viewport.clientHeight - (rows[0]?.offsetHeight || 0)) / 2)}px`;
      viewport.style.paddingBottom = `${Math.max(0, (viewport.clientHeight - (rows[rows.length - 1]?.offsetHeight || 0)) / 2)}px`;
      if (follow) centerCurrent();
    };
    layout();
    const observer = new ResizeObserver(layout);
    observer.observe(viewport, { box: "border-box" });
    return () => observer.disconnect();
  }, [active, follow, fontSize, showPinyin, segments]);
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
    <div className="mobile-transcript-shell">
      <div className="mobile-transcript-toolbar">
        <button
          type="button"
          className="mobile-current-line"
          disabled={active < 0}
          onClick={() => {
            onDismiss();
            centerCurrent();
          }}
        >
          Current line
        </button>
        <label>
          <input
            type="checkbox"
            checked={follow}
            onChange={(event) => {
              onDismiss();
              onFollow(event.target.checked);
            }}
          />{" "}
          Follow audio
        </label>
        <label>
          <input
            type="checkbox"
            checked={showPinyin}
            onChange={(event) => onShowPinyin(event.target.checked)}
          />{" "}
          Pinyin
        </label>
      </div>
      <div
        ref={root}
        className="mobile-transcript transcript-lines"
        aria-label="Transcript"
        style={{ fontSize }}
        onClickCapture={(event) => {
          if (Date.now() < suppressPress.current) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        onWheel={() => onFollow(false)}
        onTouchMove={() => onFollow(false)}
        onContextMenu={(e) => e.preventDefault()}
        onScroll={() => {
          onDismiss();
        }}
        onPointerMove={(e) => {
          const current = gesture.current;
          if (
            !current ||
            current.id !== e.pointerId ||
            Date.now() < suppressPress.current
          )
            return;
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
            <div className="mobile-word-flow">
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
                    if (
                      !e.isPrimary ||
                      e.button !== 0 ||
                      Date.now() < suppressPress.current
                    )
                      return;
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
                  {showPinyin && (
                    <span className="mobile-word-pinyin" aria-hidden="true">
                      {token.pronunciation || "\u00a0"}
                    </span>
                  )}
                  <span>{token.text}</span>
                </span>
              ))}
            </div>
          </SeekableTranscriptLine>
        ))}
      </div>
    </div>
  );
}

