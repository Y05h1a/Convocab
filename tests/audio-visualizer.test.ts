import { expect, it } from "vitest";
import {
  waveformPeaks,
  waveformPath,
  visibleWaveformPeaks,
  waveformViewport,
  waveformTime,
} from "../src/lib/audio-visualizer";

it("shows silence as a flat centerline instead of artificial amplitude", () => {
  const peaks = waveformPeaks([new Float32Array(1000)], 10);
  expect(peaks).toEqual(Array(10).fill({ low: 0, high: 0 }));
  expect(waveformPath(peaks)).toContain(",70.00V70.00");
});

it("clamps zoomed windows to the recording edges and restores the full duration", () => {
  expect(waveformViewport(120, 4, 110)).toEqual({
    from: 90,
    to: 120,
    span: 30,
  });
  expect(waveformViewport(120, 4, -15)).toEqual({ from: 0, to: 30, span: 30 });
  expect(waveformViewport(120, 1, 90)).toEqual({ from: 0, to: 120, span: 120 });
  expect(waveformViewport(0, 1, 0)).toEqual({ from: 0, to: 0, span: 0 });
});

it("reveals detailed peaks only within the visible section without decoding again", () => {
  const samples = new Float32Array(2400);
  samples[300] = 1;
  samples[1800] = -0.75;
  samples[2399] = 0.5;
  const peaks = waveformPeaks([samples], 2400);
  const first = visibleWaveformPeaks(peaks, 0, 30, 120, 600);
  expect(first).toHaveLength(600);
  expect(first[300].high).toBe(1);
  expect(first.every((peak) => peak.low === 0)).toBe(true);
  const last = visibleWaveformPeaks(peaks, 90, 120, 120, 600);
  expect(last[0].low).toBe(-0.75);
  expect(last[599].high).toBe(0.5);
  expect(visibleWaveformPeaks([], 0, 30, 120)).toEqual([]);
});

it("formats fractional positions and minute boundaries for precise seeking", () => {
  expect(waveformTime(65.25, true)).toBe("1:05.25");
  expect(waveformTime(59.999, true)).toBe("1:00.00");
  expect(waveformTime(5, false)).toBe("0:05");
});
it("preserves short transients, their position, and all audio channels", () => {
  const left = new Float32Array(1000),
    right = new Float32Array(1000);
  left[203] = 0.75;
  right[209] = -0.5;
  right[999] = 1;
  const peaks = waveformPeaks([left, right], 10);
  expect(peaks[2]).toEqual({ low: -0.5, high: 0.75 });
  expect(peaks[9]).toEqual({ low: 0, high: 1 });
  expect(peaks[0]).toEqual({ low: 0, high: 0 });
});
it("handles empty, short, non-divisible, and invalid samples without losing the end", () => {
  expect(waveformPeaks([])).toEqual([]);
  expect(waveformPeaks([new Float32Array([1, -1])], 600)).toHaveLength(2);
  expect(
    waveformPeaks([new Float32Array([NaN, Infinity, 0, 0, -1])], 2),
  ).toEqual([
    { low: 0, high: 0 },
    { low: -1, high: 0 },
  ]);
});
