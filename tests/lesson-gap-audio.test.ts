import { beforeEach, afterEach, expect, it, vi } from "vitest";
const hooks = vi.hoisted(() => ({
  cleanup: undefined as (() => void) | undefined,
  state: vi.fn(),
}));
vi.mock("react", () => ({
  useState: () => [null, hooks.state],
  useRef: () => ({ current: null }),
  useEffect: (effect: () => () => void) => {
    hooks.cleanup = effect();
  },
}));
import { useLessonGapAudio } from "../src/components/lesson-gap-audio";

let speech: {
  getVoices: ReturnType<typeof vi.fn>;
  cancel: ReturnType<typeof vi.fn>;
  speak: ReturnType<typeof vi.fn>;
};
let tones: Array<{
  onended: () => void;
  frequency: { value: number };
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}>;
let ramps: ReturnType<typeof vi.fn>;
let close: ReturnType<typeof vi.fn>;
beforeEach(() => {
  hooks.state.mockClear();
  tones = [];
  ramps = vi.fn();
  close = vi.fn().mockResolvedValue(undefined);
  speech = {
    getVoices: vi.fn(() => [{ lang: "zh-TW", name: "Mandarin" }]),
    cancel: vi.fn(),
    speak: vi.fn(),
  };
  class Context {
    currentTime = 0;
    destination = {};
    resume = vi.fn().mockResolvedValue(undefined);
    close = close;
    createGain = () => ({
      gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: ramps },
      connect: vi.fn(),
      disconnect: vi.fn(),
    });
    createOscillator = () => {
      const tone = {
        onended: () => {},
        frequency: { value: 0 },
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      tones.push(tone);
      return tone;
    };
  }
  vi.stubGlobal("window", { speechSynthesis: speech, AudioContext: Context });
  vi.stubGlobal("AudioContext", Context);
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      constructor(public text: string) {}
    },
  );
});
afterEach(() => {
  hooks.cleanup?.();
  vi.unstubAllGlobals();
});
it("sequences only visible words with a quiet faded tone for each blank", async () => {
  const audio = useLessonGapAudio("practice");
  await audio.play("a", ["我想喝", "。", "很好喝。"]);
  expect(speech.speak.mock.calls[0][0].text).toBe("我想喝");
  speech.speak.mock.calls[0][0].onend();
  expect(ramps.mock.calls).toEqual([
    [0.035, 0.025],
    [0, 0.16],
  ]);
  tones[0].onended();
  expect(tones).toHaveLength(2);
  tones[1].onended();
  expect(speech.speak.mock.calls.map(([utterance]) => utterance.text)).toEqual([
    "我想喝",
    "很好喝。",
  ]);
  speech.speak.mock.calls[1][0].onend();
  expect(close).toHaveBeenCalledOnce();
});
it("cancels stale callbacks when another sentence starts or the activity unmounts", async () => {
  const audio = useLessonGapAudio("practice");
  await audio.play("a", ["第一句", "後半句"]);
  const old = speech.speak.mock.calls[0][0];
  await audio.play("b", ["第二句", "結尾"]);
  old.onend();
  old.onerror({ error: "canceled" });
  expect(tones).toHaveLength(0);
  hooks.cleanup?.();
  speech.speak.mock.calls[1][0].onend();
  expect(tones).toHaveLength(0);
  expect(close).toHaveBeenCalledTimes(2);
});
it("handles blank-only sentences and missing Mandarin voices", async () => {
  const audio = useLessonGapAudio("practice");
  await audio.play("a", ["", "", ""]);
  tones[0].onended();
  tones[1].onended();
  expect(speech.speak).not.toHaveBeenCalled();
  speech.getVoices.mockReturnValue([]);
  await audio.play("b", ["中文", ""]);
  expect(hooks.state).toHaveBeenCalledWith(
    expect.stringContaining("No Mandarin voice"),
  );
});
