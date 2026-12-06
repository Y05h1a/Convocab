"use client";
import { useState } from "react";
import { LessonReader } from "@/components/custom-lessons";
import {
  defaultLessonOptions,
  lessonRegions,
  type CustomLesson,
} from "@/lib/custom-lesson";
import { matchesTranslation } from "@/lib/lesson-exercises";
import { mandarin } from "@/lib/mandarin";
import type { LessonAnswerChecker } from "@/components/lesson-translation";

const examples = [
  [
    "出租車",
    "計程車",
    "taxi",
    "我們坐計程車去咖啡店。",
    "We take a taxi to the café.",
  ],
  [
    "咖啡",
    "咖啡",
    "coffee",
    "我想喝一杯咖啡。",
    "I would like a cup of coffee.",
  ],
  [
    "牛奶",
    "牛奶",
    "milk",
    "請在咖啡裡加一點牛奶。",
    "Please add a little milk to the coffee.",
  ],
  [
    "糖",
    "糖",
    "sugar",
    "這杯咖啡不需要加糖。",
    "This cup of coffee does not need sugar.",
  ],
  [
    "水",
    "水",
    "water",
    "可以給我一杯水嗎？",
    "Could you give me a glass of water?",
  ],
];
const words = examples.map(([text, , meaning], i) => ({
  id: `preview-${i}`,
  text,
  meaning,
  pinyin: mandarin(text).pinyin,
}));
const lesson: CustomLesson = {
  id: "local-preview",
  title: "An afternoon at the café",
  status: "ready",
  createdAt: "2026-11-17",
  words,
  wordIds: words.map((word) => word.id),
  options: {
    ...defaultLessonOptions,
    region: "taiwan",
    situation: "Visiting a café with a friend",
  },
  content: {
    title: "An afternoon at the café",
    introduction: "Travel to a café and order drinks with a friend.",
    lines: examples.map(([, expression, , text, meaning], i) => ({
      wordId: words[i].id,
      expression,
      text,
      meaning,
      pinyin: mandarin(text).pinyin,
    })),
  },
};
const checkAnswers: LessonAnswerChecker = async (answers) => ({
  results: answers.map((answer) => {
    const sample = lesson.content!.lines.find(
      (line) => line.wordId === answer.wordId,
    )!;
    const correct = matchesTranslation(answer.text, sample.text);
    return {
      wordId: answer.wordId,
      verdict: correct ? "correct" : "uncertain",
      feedback: correct
        ? "Your answer matches the sample sentence."
        : "Preview only: this differs from the sample. Live Gemini checking can assess alternative translations.",
    };
  }),
});

export default function Preview() {
  const [version, setVersion] = useState(0);
  return (
    <main style={{ maxWidth: 850, margin: "32px auto", padding: 20 }}>
      <h1>Interactive lesson preview</h1>
      <p>
        Sample Taiwan Mandarin lesson. Try all three activities below. Answers
        are checked locally against the samples; no Gemini requests, account, or
        saved data are involved.
      </p>
      <p>
        Region choices in lesson creation:{" "}
        {Object.values(lessonRegions).join(" · ")}.
      </p>
      <button onClick={() => setVersion(version + 1)}>Restart preview</button>
      <details style={{ margin: "16px 0" }}>
        <summary>Sample translations for testing</summary>
        <ol>
          {lesson.content!.lines.map((line) => (
            <li key={line.wordId}>{line.text}</li>
          ))}
        </ol>
      </details>
      <LessonReader key={version} lesson={lesson} checkAnswers={checkAnswers} />
    </main>
  );
}

