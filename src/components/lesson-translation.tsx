"use client";
import { useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import type { CustomLesson } from "@/lib/custom-lesson";
import { api } from "@/lib/api-client";
import {
  translationCheckResult,
  type TranslationCheckResult,
} from "@/lib/translation-check";
import { useChinese } from "./chinese-script";
import { Button } from "./ui/button";

export function LessonTranslation({ lesson }: { lesson: CustomLesson }) {
  const chinese = useChinese();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<TranslationCheckResult | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState("");
  const checked = result !== null;
  const lines = lesson.content!.lines;
  async function check() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const response = translationCheckResult.parse(
        await api<TranslationCheckResult>(
          `custom-lessons/${encodeURIComponent(lesson.id)}/check`,
          {
            answers: lines.map((line) => ({
              wordId: line.wordId,
              text: answers[line.wordId] || "",
            })),
          },
        ),
      );
      if (
        response.results.length !== lines.length ||
        new Set(response.results.map((item) => item.wordId)).size !==
          lines.length ||
        response.results.some(
          (item) => !lines.some((line) => line.wordId === item.wordId),
        )
      )
        throw new Error("The check was incomplete. Please try again.");
      setResult(response);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Your translations could not be checked. Please try again.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void check();
      }}
    >
      <p className="custom-practice-intro">
        Translate each English sentence into Mandarin using the suggested
        vocabulary. Traditional and Simplified Chinese are both accepted. Check
        your answers when you’re ready. Valid alternative translations are
        accepted.
      </p>
      <ol className="custom-scene">
        {lines.map((line, index) => {
          const word = lesson.words.find((word) => word.id === line.wordId)!;
          const feedback = result?.results.find(
            (item) => item.wordId === line.wordId,
          );
          return (
            <li key={line.wordId}>
              <p id={`translation-prompt-${index}`}>{line.meaning}</p>
              <p className="custom-translation-hint">
                Use: <span lang={chinese.lang}>{chinese.text(word.text)}</span>{" "}
                · {word.meaning}
              </p>
              <label className="custom-translation-label">
                Your Mandarin translation
                <textarea
                  aria-label={`Mandarin translation for line ${index + 1}`}
                  aria-describedby={`translation-prompt-${index}`}
                  lang={chinese.lang}
                  value={answers[line.wordId] || ""}
                  required
                  maxLength={1400}
                  readOnly={checked || busy}
                  rows={3}
                  placeholder="Write the full sentence in Chinese"
                  onChange={(event) =>
                    setAnswers((old) => ({
                      ...old,
                      [line.wordId]: event.target.value,
                    }))
                  }
                />
              </label>
              {feedback && (
                <div
                  className="custom-answer custom-translation-answer"
                  data-correct={feedback.verdict === "correct"}
                >
                  <strong>
                    {feedback.verdict === "correct"
                      ? "Correct"
                      : feedback.verdict === "needs-work"
                        ? "Needs a little work"
                        : "Needs review"}
                  </strong>
                  <p>{feedback.feedback}</p>
                  <details>
                    <summary>See a sample answer</summary>
                    <p className="custom-line-text" lang={chinese.lang}>
                      {chinese.text(line.text)}
                    </p>
                    <p>{line.pinyin}</p>
                  </details>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
      <p className="small muted">
        AI feedback checks meaning, grammar, and vocabulary use, and may
        occasionally be mistaken. Each batch uses one translation check when AI
        is needed.
      </p>
      {checked ? (
        <div className="custom-practice-result" role="status">
          <p>
            {result.results.filter((item) => item.verdict === "correct").length}{" "}
            of {lines.length} correct.
            {result.results.some((item) => item.verdict === "uncertain") &&
              " Some answers need review."}
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => setResult(null)}
          >
            Revise answers
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setAnswers({});
              setResult(null);
            }}
          >
            Practise translation again
          </Button>
        </div>
      ) : (
        <Button
          type="submit"
          disabled={busy || lines.some((line) => !answers[line.wordId]?.trim())}
        >
          {busy && <LoaderCircle size={16} className="spin" />}
          {busy ? "Checking translations…" : "Check translations"}
        </Button>
      )}
    </form>
  );
}
