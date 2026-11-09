"use client";
import {
  useEffect,
  useId,
  useMemo,
  useState,
  type RefObject,
  type PointerEvent,
} from "react";
import { ZoomIn, ZoomOut, ChevronLeft, ChevronRight } from "lucide-react";
import {
  waveformPath,
  waveformPeaks,
  visibleWaveformPeaks,
  waveformViewport,
  waveformTime,
  WAVEFORM_DETAIL,
  WAVEFORM_MAX_ZOOM,
  type WaveformPeak,
} from "@/lib/audio-visualizer";
import { timestamp } from "@/lib/utils";

export function AudioVisualizer({
  audioRef,
}: {
  audioRef: RefObject<HTMLAudioElement | null>;
}) {
  const clipId = useId();
  const [peaks, setPeaks] = useState<WaveformPeak[]>([]);
  const [zoom, setZoom] = useState(1);
  const [start, setStart] = useState(0);
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const abort = new AbortController();
    let disposed = false;
    setError(false);
    setPeaks([]);
    setZoom(1);
    setStart(0);
    const sync = () => {
      setPosition(audio.currentTime);
      if (Number.isFinite(audio.duration) && audio.duration > 0)
        setDuration(audio.duration);
    };
    const events = [
      "timeupdate",
      "loadedmetadata",
      "durationchange",
      "seeking",
      "seeked",
      "ended",
    ];
    events.forEach((event) => audio.addEventListener(event, sync));
    sync();
    void (async () => {
      try {
        // Low-rate offline decoding bounds PCM memory for the 15-minute upload limit.
        // It never connects to the playback element or requests microphone access.
        if (!window.OfflineAudioContext)
          throw new Error("Audio decoding unavailable");
        const response = await fetch(audio.currentSrc || audio.src, {
          signal: abort.signal,
        });
        if (!response.ok) throw new Error("Audio download failed");
        const bytes = await response.arrayBuffer();
        if (disposed) return;
        const decoder = new OfflineAudioContext(1, 1, 8000);
        const decoded = await decoder.decodeAudioData(bytes);
        if (disposed) return;
        const channels = Array.from(
          { length: decoded.numberOfChannels },
          (_, channel) => decoded.getChannelData(channel),
        );
        setPeaks(waveformPeaks(channels, WAVEFORM_DETAIL));
        setDuration(decoded.duration);
      } catch {
        if (!disposed) setError(true);
      }
    })();
    return () => {
      disposed = true;
      abort.abort();
      events.forEach((event) => audio.removeEventListener(event, sync));
    };
  }, [audioRef, attempt]);
  const { from, to, span } = waveformViewport(duration, zoom, start);
  const path = useMemo(
    () => waveformPath(visibleWaveformPeaks(peaks, from, to, duration)),
    [peaks, from, to, duration],
  );
  const progress = span
    ? Math.min(1, Math.max(0, (position - from) / span))
    : 0;
  const playheadVisible = position >= from && position <= to;
  const seekPosition = Math.min(to, Math.max(from, position));
  const maxZoom = Math.max(
    1,
    2 **
      Math.floor(
        Math.log2(Math.min(WAVEFORM_MAX_ZOOM, Math.max(1, duration / 2))),
      ),
  );
  const changeZoom = (next: number) => {
    const anchor = playheadVisible ? position : from + span / 2;
    setZoom(next);
    setStart(
      waveformViewport(duration, next, anchor - duration / next / 2).from,
    );
  };
  const seekPointer = (event: PointerEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration)) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const fraction = Math.max(
      0,
      Math.min(1, (event.clientX - bounds.left) / bounds.width),
    );
    audio.currentTime = Math.min(audio.duration, from + span * fraction);
    setPosition(audio.currentTime);
  };
  return (
    <section className="recording-waveform" aria-label="Recording waveform">
      <h2>Recording timeline</h2>
      {path ? (
        <>
          <div
            className="waveform-zoom"
            role="group"
            aria-label="Waveform zoom"
          >
            <button
              type="button"
              aria-label="Zoom out waveform"
              title="Zoom out"
              disabled={zoom <= 1}
              onClick={() => changeZoom(Math.max(1, zoom / 2))}
            >
              <ZoomOut size={16} />
            </button>
            <output aria-live="polite">{zoom}×</output>
            <button
              type="button"
              aria-label="Zoom in waveform"
              title="Zoom in"
              disabled={zoom >= maxZoom}
              onClick={() => changeZoom(Math.min(maxZoom, zoom * 2))}
            >
              <ZoomIn size={16} />
            </button>
            <button
              type="button"
              disabled={zoom === 1}
              onClick={() => changeZoom(1)}
            >
              Fit recording
            </button>
          </div>
          <div className="waveform-track">
            <svg
              viewBox="0 0 600 140"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <clipPath id={clipId}>
                  <rect width={progress * 600} height={140} />
                </clipPath>
              </defs>
              <line className="waveform-zero" x1={0} y1={70} x2={600} y2={70} />
              <path className="waveform-unplayed" d={path} />
              <path
                className="waveform-played"
                d={path}
                clipPath={`url(#${clipId})`}
              />
              {playheadVisible && (
                <line
                  className="waveform-playhead"
                  x1={progress * 600}
                  x2={progress * 600}
                  y1={0}
                  y2={140}
                />
              )}
            </svg>
            <input
              type="range"
              min={from}
              max={to || 1}
              step="any"
              value={seekPosition}
              aria-label="Seek recording"
              aria-valuetext={`${waveformTime(seekPosition, zoom > 1)} of ${timestamp(duration)}${playheadVisible ? "" : "; playback is outside the visible section"}`}
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                event.preventDefault();
                event.currentTarget.focus({ preventScroll: true });
                event.currentTarget.setPointerCapture(event.pointerId);
                seekPointer(event);
              }}
              onPointerMove={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId))
                  seekPointer(event);
              }}
              onPointerUp={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId))
                  event.currentTarget.releasePointerCapture(event.pointerId);
              }}
              onKeyDown={(event) => {
                const steps: Record<string, number> = {
                  ArrowLeft: -0.01,
                  ArrowDown: -0.01,
                  ArrowRight: 0.01,
                  ArrowUp: 0.01,
                  PageDown: -span / 10,
                  PageUp: span / 10,
                };
                const next =
                  event.key === "Home"
                    ? from
                    : event.key === "End"
                      ? to
                      : event.key in steps
                        ? seekPosition + steps[event.key]
                        : undefined;
                const audio = audioRef.current;
                if (
                  next !== undefined &&
                  audio &&
                  Number.isFinite(audio.duration)
                ) {
                  event.preventDefault();
                  audio.currentTime = Math.max(from, Math.min(to, next));
                  setPosition(audio.currentTime);
                }
              }}
              onChange={(event) => {
                const audio = audioRef.current;
                if (audio && Number.isFinite(audio.duration)) {
                  audio.currentTime = Number(event.target.value);
                  setPosition(audio.currentTime);
                }
              }}
            />
          </div>
          <div className="waveform-ticks" aria-hidden="true">
            {[0, 0.25, 0.5, 0.75, 1].map((fraction) => (
              <span key={fraction}>
                {waveformTime(from + span * fraction, zoom > 1)}
              </span>
            ))}
          </div>
          {zoom > 1 && (
            <div className="waveform-pan">
              <div className="waveform-pan-label">
                <span>Visible section</span>
                <span>
                  {waveformTime(from, true)} – {waveformTime(to, true)}
                </span>
              </div>
              <div className="waveform-pan-controls">
                <button
                  type="button"
                  aria-label="Show earlier waveform section"
                  disabled={from <= 0}
                  onClick={() => setStart(Math.max(0, from - span / 2))}
                >
                  <ChevronLeft size={16} />
                </button>
                <input
                  type="range"
                  aria-label="Move visible waveform section"
                  min={0}
                  max={Math.max(0, duration - span)}
                  step="any"
                  value={from}
                  aria-valuetext={`${waveformTime(from, true)} to ${waveformTime(to, true)}`}
                  onChange={(event) => setStart(Number(event.target.value))}
                />
                <button
                  type="button"
                  aria-label="Show later waveform section"
                  disabled={to >= duration}
                  onClick={() =>
                    setStart(Math.min(duration - span, from + span / 2))
                  }
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
          <p className="waveform-hint">
            Click the waveform to seek · {waveformTime(position, zoom > 1)} /{" "}
            {timestamp(duration)}
          </p>
          {!playheadVisible && (
            <button
              type="button"
              className="waveform-show-playhead"
              onClick={() =>
                setStart(
                  waveformViewport(duration, zoom, position - span / 2).from,
                )
              }
            >
              Show playback position
            </button>
          )}
        </>
      ) : (
        <div className="waveform-loading" role="status">
          {error ? (
            <>
              Waveform unavailable. You can still use the audio controls below.
              <button
                type="button"
                onClick={() => setAttempt((value) => value + 1)}
              >
                Retry waveform
              </button>
            </>
          ) : (
            "Preparing recording waveform…"
          )}
        </div>
      )}
    </section>
  );
}
