"use client";
import { useRef, type ReactNode } from "react";

// A press may seek; selecting text, scrolling, and child controls must not.
export function SeekableTranscriptLine({
  children,
  onSeek,
  className,
  index,
  lang,
}: {
  children: ReactNode;
  onSeek: () => void;
  className: string;
  index: number;
  lang?: string;
}) {
  const press = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  return (
    <article
      className={className}
      data-index={index}
      lang={lang}
      tabIndex={0}
      aria-label={`Transcript line ${index + 1}. Press Enter to seek.`}
      onPointerDownCapture={(e) => {
        press.current = {
          x: e.clientX,
          y: e.clientY,
          moved: !e.isPrimary || e.button !== 0,
        };
      }}
      onPointerMoveCapture={(e) => {
        if (
          press.current &&
          Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) >
            8
        )
          press.current.moved = true;
      }}
      onPointerCancel={() => {
        if (press.current) press.current.moved = true;
      }}
      onClick={(e) => {
        if (
          (e.target as HTMLElement).closest(
            "button, a, input, [role=button]",
          ) ||
          press.current?.moved ||
          !window.getSelection()?.isCollapsed
        )
          return;
        onSeek();
      }}
      onKeyDown={(e) => {
        if (
          e.target === e.currentTarget &&
          (e.key === "Enter" || e.key === " ")
        ) {
          e.preventDefault();
          onSeek();
        }
      }}
    >
      {children}
    </article>
  );
}
