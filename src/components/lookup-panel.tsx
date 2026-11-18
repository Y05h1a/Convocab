"use client";
// @refresh reset
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent,
} from "react";
import { GripVertical, RotateCcw, X } from "lucide-react";
import {
  clampLookupPosition,
  placeLookupPanel,
  LOOKUP_MARGIN,
  type LookupAnchor,
  type PanelPoint,
} from "@/lib/lookup-position";
export function LookupPanel({
  compact = false,
  open,
  anchor,
  identity,
  onClose,
  children,
}: {
  compact?: boolean;
  open: boolean;
  anchor: LookupAnchor | null;
  identity: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const panel = useRef<HTMLElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  const [position, setPosition] = useState<PanelPoint | null>(null);
  const currentPosition = useRef<PanelPoint>({ left: 12, top: 12 });
  // Keep the preferred location separate from viewport clamping (e.g. a mobile keyboard).
  const preferredPosition = useRef<PanelPoint | null>(null);
  const [manuallyPlaced, setManuallyPlaced] = useState(false);
  const storageKey = `convocab-lookup-position:${identity}`;
  useLayoutEffect(() => {
    let saved: PanelPoint | null = null;
    try {
      const value = JSON.parse(localStorage.getItem(storageKey) || "null");
      if (value && Number.isFinite(value.left) && Number.isFinite(value.top))
        saved = { left: value.left, top: value.top };
    } catch {
      // Storage may be unavailable; dragging still works for this session.
    }
    preferredPosition.current = saved;
    setManuallyPlaced(saved !== null);
  }, [storageKey]);
  const remember = (point: PanelPoint | null) => {
    try {
      if (point) localStorage.setItem(storageKey, JSON.stringify(point));
      else localStorage.removeItem(storageKey);
    } catch {
      // Keep the in-memory position when browser storage is blocked or full.
    }
  };
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);
  const viewport = () => {
    const visual = window.visualViewport;
    return {
      left: visual?.offsetLeft ?? 0,
      top: visual?.offsetTop ?? 0,
      width: visual?.width ?? window.innerWidth,
      height: visual?.height ?? window.innerHeight,
    };
  };
  const updatePosition = (point: PanelPoint) => {
    currentPosition.current = point;
    setPosition((old) =>
      old?.left === point.left && old?.top === point.top ? old : point,
    );
  };
  const move = (point: PanelPoint) => {
    if (!panel.current) return;
    const next = clampLookupPosition(
      point,
      panel.current.getBoundingClientRect(),
      viewport(),
    );
    preferredPosition.current = next;
    remember(next);
    setManuallyPlaced(true);
    updatePosition(next);
  };
  const reset = () => {
    if (!panel.current) return;
    preferredPosition.current = null;
    remember(null);
    setManuallyPlaced(false);
    updatePosition(
      placeLookupPanel(
        anchor,
        panel.current.getBoundingClientRect(),
        viewport(),
      ),
    );
  };
  useLayoutEffect(() => {
    if (!open || !panel.current) return;
    const element = panel.current;
    drag.current = null;
    const place = () => {
      const bounds = viewport();
      element.style.width = `${Math.max(0, Math.min(compact ? 320 : 560, bounds.width - LOOKUP_MARGIN * 2))}px`;
      element.style.maxHeight = `${Math.max(0, Math.min(480, bounds.height - LOOKUP_MARGIN * 2))}px`;
      const size = element.getBoundingClientRect();
      updatePosition(
        !compact && preferredPosition.current
          ? clampLookupPosition(preferredPosition.current, size, bounds)
          : placeLookupPanel(anchor, size, bounds),
      );
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(element);
    window.addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    window.visualViewport?.addEventListener("scroll", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("scroll", place);
    };
  }, [open, anchor, storageKey, compact]);
  const positioned = position !== null;
  useEffect(() => {
    if (!open || !positioned) return;
    previous.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const element = panel.current;
    element?.focus({ preventScroll: true });
    return () => {
      if (
        (document.activeElement === document.body ||
          element?.contains(document.activeElement)) &&
        previous.current?.isConnected
      )
        previous.current.focus({ preventScroll: true });
    };
  }, [open, positioned]);
  if (!open) return null;
  return (
    <section
      ref={panel}
      tabIndex={-1}
      className={compact ? "lookup-panel lookup-panel-compact" : "lookup-panel"}
      style={{
        left: position?.left,
        top: position?.top,
        visibility: position ? "visible" : "hidden",
      }}
      role="dialog"
      aria-modal="false"
      aria-labelledby="lookup-panel-title"
      aria-describedby={compact ? undefined : "lookup-panel-description"}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      {compact ? (
        <header className="lookup-compact-header">
          <h2 id="lookup-panel-title" className="sr-only">
            Save phrase
          </h2>
          <button
            type="button"
            className="icon-button"
            aria-label="Close lookup"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </header>
      ) : (
        <header
          className="lookup-drag-header"
          onPointerDown={(event: PointerEvent<HTMLElement>) => {
            if (
              event.button !== 0 ||
              (event.target as HTMLElement).closest(
                "button:not(.lookup-drag-handle)",
              )
            )
              return;
            event.preventDefault();
            panel.current
              ?.querySelector<HTMLButtonElement>(".lookup-drag-handle")
              ?.focus({ preventScroll: true });
            drag.current = {
              id: event.pointerId,
              x: event.clientX,
              y: event.clientY,
              ...currentPosition.current,
            };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const active = drag.current;
            if (!active || active.id !== event.pointerId) return;
            move({
              left: active.left + event.clientX - active.x,
              top: active.top + event.clientY - active.y,
            });
          }}
          onPointerUp={(event) => {
            drag.current = null;
            if (event.currentTarget.hasPointerCapture(event.pointerId))
              event.currentTarget.releasePointerCapture(event.pointerId);
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
        >
          <div>
            <h2 id="lookup-panel-title">Save phrase</h2>
            <p id="lookup-panel-description">
              {manuallyPlaced
                ? "Position kept for your next selection"
                : "Drag the header to keep a position"}
            </p>
          </div>
          <button
            type="button"
            className="lookup-reset-position"
            title="Use automatic placement near the selected text"
            disabled={!manuallyPlaced}
            onClick={reset}
          >
            <RotateCcw size={14} aria-hidden="true" />
            Near selection
          </button>
          <button
            type="button"
            className="icon-button lookup-drag-handle"
            aria-label="Move lookup panel"
            aria-describedby="lookup-move-help"
            onKeyDown={(event) => {
              const step = event.shiftKey ? 40 : 10;
              const directions: Record<string, [number, number]> = {
                ArrowLeft: [-step, 0],
                ArrowRight: [step, 0],
                ArrowUp: [0, -step],
                ArrowDown: [0, step],
              };
              if (event.key === "Home") {
                event.preventDefault();
                reset();
              } else if (directions[event.key]) {
                event.preventDefault();
                const [x, y] = directions[event.key];
                move({
                  left: currentPosition.current.left + x,
                  top: currentPosition.current.top + y,
                });
              }
            }}
          >
            <GripVertical size={20} />
          </button>
          <span id="lookup-move-help" className="sr-only">
            Use arrow keys to move, Shift for larger steps, or Home to return to
            the selected text.
          </span>
          <button
            type="button"
            className="icon-button"
            aria-label="Close lookup"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>
      )}
      {children}
    </section>
  );
}
