"use client";
import { useEffect, useRef, useState } from "react";

export function useLessonGapAudio(activity: string) {
  const [playing, setPlaying] = useState<string | null>(null);
  const [error, setError] = useState("");
  const playback = useRef<{
    context: AudioContext;
    utterance?: SpeechSynthesisUtterance;
  } | null>(null);

  function stop() {
    const current = playback.current;
    playback.current = null;
    if (current) {
      window.speechSynthesis.cancel();
      void current.context.close().catch(() => {});
    }
    setPlaying(null);
  }
  useEffect(() => {
    stop();
    setError("");
    return stop;
  }, [activity]);

  async function play(id: string, parts: string[]) {
    const wasPlaying = playing === id;
    stop();
    setError("");
    if (wasPlaying) return;
    if (!("speechSynthesis" in window) || !("AudioContext" in window)) {
      setError("Sentence audio is unavailable in this browser.");
      return;
    }
    const voice = window.speechSynthesis
      .getVoices()
      .find(
        (v) =>
          /^(zh($|[-_](TW|CN|SG|Hans|Hant))|cmn($|[-_]))/i.test(v.lang) &&
          !/cantonese/i.test(v.name),
      );
    if (!voice) {
      setError(
        "No Mandarin voice is available. Install a Mandarin system voice, then try again.",
      );
      return;
    }
    let current: NonNullable<typeof playback.current> | undefined;
    try {
      current = { context: new AudioContext() };
      playback.current = current;
      setPlaying(id);
      await current.context.resume();
      const session = current;
      const next = (index: number) => {
        if (playback.current !== session) return;
        if (index >= parts.length) {
          stop();
          return;
        }
        const gap = () => {
          if (playback.current !== session) return;
          if (index === parts.length - 1) {
            stop();
            return;
          }
          // A soft 160 ms sine tone with fades avoids clicks or a harsh beep.
          const tone = session.context.createOscillator();
          const gain = session.context.createGain();
          const start = session.context.currentTime;
          tone.frequency.value = 440;
          gain.gain.setValueAtTime(0, start);
          gain.gain.linearRampToValueAtTime(0.035, start + 0.025);
          gain.gain.linearRampToValueAtTime(0, start + 0.16);
          tone.connect(gain);
          gain.connect(session.context.destination);
          tone.onended = () => {
            tone.disconnect();
            gain.disconnect();
            next(index + 1);
          };
          tone.start(start);
          tone.stop(start + 0.2);
        };
        if (!/[\p{L}\p{N}]/u.test(parts[index])) {
          gap();
          return;
        }
        const utterance = new SpeechSynthesisUtterance(parts[index]);
        session.utterance = utterance;
        utterance.voice = voice;
        utterance.lang = voice.lang;
        utterance.rate = 0.85;
        utterance.onend = gap;
        utterance.onerror = (event) => {
          if (playback.current !== session) return;
          stop();
          if (event.error !== "interrupted" && event.error !== "canceled")
            setError("Sentence audio could not play. Please try again.");
        };
        window.speechSynthesis.speak(utterance);
      };
      next(0);
    } catch {
      if (current && playback.current !== current) return;
      stop();
      setError("Sentence audio could not play. Please try again.");
    }
  }
  return { playing, error, play, stop };
}

