export type WaveformPeak = { low: number; high: number };
export const WAVEFORM_MAX_ZOOM = 64;
export const WAVEFORM_DETAIL = 600 * WAVEFORM_MAX_ZOOM;

export function waveformViewport(
  duration: number,
  zoom: number,
  start: number,
) {
  const span = duration / Math.max(1, zoom);
  const from = Math.max(0, Math.min(start, duration - span));
  return { from, to: from + span, span };
}

// Reduce only the visible section from a detailed envelope, rather than stretching
// the original 600 bars. The decoded PCM can be released after the first pass.
export function visibleWaveformPeaks(
  peaks: WaveformPeak[],
  from: number,
  to: number,
  duration: number,
  count = 600,
): WaveformPeak[] {
  if (!peaks.length || duration <= 0 || to <= from) return [];
  const first = Math.max(0, Math.floor((from / duration) * peaks.length));
  const last = Math.min(
    peaks.length,
    Math.ceil((to / duration) * peaks.length),
  );
  const buckets = Math.min(count, last - first);
  return Array.from({ length: buckets }, (_, index) => {
    const begin = first + Math.floor((index * (last - first)) / buckets);
    const end = first + Math.floor(((index + 1) * (last - first)) / buckets);
    let low = 0,
      high = 0;
    for (let i = begin; i < end; i++) {
      low = Math.min(low, peaks[i].low);
      high = Math.max(high, peaks[i].high);
    }
    return { low, high };
  });
}

export function waveformTime(seconds: number, precise = false) {
  const hundredths = Math.round(Math.max(0, seconds) * 100);
  const minutes = Math.floor(hundredths / 6000);
  const remainder = Math.floor((hundredths % 6000) / 100)
    .toString()
    .padStart(2, "0");
  return `${minutes}:${remainder}${precise ? `.${(hundredths % 100).toString().padStart(2, "0")}` : ""}`;
}

// Preserve each time bucket's extrema across every channel, including brief transients.
export function waveformPeaks(
  channels: Float32Array[],
  count = 600,
): WaveformPeak[] {
  const length = channels[0]?.length ?? 0;
  if (!length || count < 1) return [];
  const buckets = Math.min(length, Math.floor(count));
  return Array.from({ length: buckets }, (_, index) => {
    const from = Math.floor((index * length) / buckets);
    const to = Math.floor(((index + 1) * length) / buckets);
    let low = 0,
      high = 0;
    for (const channel of channels) {
      for (let sample = from; sample < to; sample++) {
        const value = channel[sample];
        if (Number.isFinite(value)) {
          low = Math.min(low, value);
          high = Math.max(high, value);
        }
      }
    }
    return { low: Math.max(-1, low), high: Math.min(1, high) };
  });
}

export function waveformPath(peaks: WaveformPeak[]) {
  return peaks
    .map(({ low, high }, index) => {
      const x = ((index + 0.5) * 600) / peaks.length;
      return `M${x.toFixed(2)},${(70 - high * 62).toFixed(2)}V${(70 - low * 62).toFixed(2)}`;
    })
    .join(" ");
}
