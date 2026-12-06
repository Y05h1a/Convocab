"use client";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  LoaderCircle,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Volume2,
  Square,
} from "lucide-react";
import { api } from "@/lib/api-client";
import {
  defaultLessonOptions,
  lessonRegions,
  type LessonOptions,
  type CustomLesson,
  type CustomLessonPage,
  type CustomLessonSummary,
} from "@/lib/custom-lesson";
import type { Library } from "@/lib/types";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { VocabularyUsageTags } from "./vocabulary-usage";
import { usageText } from "@/lib/vocabulary-labels";
import { useChinese } from "./chinese-script";
import { gapParts } from "@/lib/lesson-exercises";
import { mandarin } from "@/lib/mandarin";
import { useLessonGapAudio } from "./lesson-gap-audio";
import {
  LessonTranslation,
  type LessonAnswerChecker,
} from "./lesson-translation";

const errorMessage = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "The lesson could not be loaded. Please try again.";
export function CustomLessons({
  cloud,
  online,
  ensureGuest,
  canGenerate,
  blockedReason,
  checksRemaining,
  library,
}: {
  cloud: boolean;
  online: boolean;
  ensureGuest: () => Promise<void>;
  canGenerate: boolean;
  blockedReason?: string;
  checksRemaining?: number;
  library: Library;
}) {
  const chinese = useChinese();
  const [items, setItems] = useState<CustomLessonSummary[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState("");
  const [error, setError] = useState("");
  const [current, setCurrent] = useState<CustomLesson | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [pickerStep, setPickerStep] = useState<"words" | "settings">("words");
  const [options, setOptions] = useState<LessonOptions>({
    ...defaultLessonOptions,
  });
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [bank, setBank] = useState("all");
  const [busy, setBusy] = useState(false);
  const load = useCallback(
    async (before?: string) => {
      if (!online) return;
      setLoading(true);
      setListError("");
      try {
        await ensureGuest();
        const page = await api<CustomLessonPage>(
          `custom-lessons${before ? `?before=${encodeURIComponent(before)}` : ""}`,
        );
        setItems((old) =>
          before
            ? [
                ...old,
                ...page.items.filter(
                  (item) => !old.some((existing) => existing.id === item.id),
                ),
              ]
            : page.items,
        );
        setCursor(page.nextCursor);
      } catch (error) {
        setListError(errorMessage(error));
      } finally {
        setLoading(false);
      }
    },
    [online],
  );
  useEffect(() => {
    void load();
  }, [load]);
  const refreshCurrent = useCallback(async (id: string) => {
    const lesson = await api<CustomLesson>(`custom-lessons/${id}`);
    setCurrent(lesson);
    setItems((old) =>
      old.map((item) => (item.id === lesson.id ? lesson : item)),
    );
    return lesson;
  }, []);
  useEffect(() => {
    if (current?.status !== "generating") return;
    let stopped = false;
    const timer = setTimeout(async () => {
      try {
        const lesson = await api<CustomLesson>(`custom-lessons/${current.id}`);
        if (!stopped) {
          setCurrent(lesson);
          setItems((old) =>
            old.map((item) => (item.id === lesson.id ? lesson : item)),
          );
        }
      } catch (error) {
        if (!stopped) setError(errorMessage(error));
      }
    }, 3000);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [current]);
  async function open(id: string) {
    setError("");
    setOpening(id);
    try {
      await refreshCurrent(id);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setOpening(null);
    }
  }
  async function generate(wordIds = selected, lessonOptions = options) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await ensureGuest();
      const lesson = await api<CustomLesson>("custom-lessons", {
        wordIds,
        options: lessonOptions,
        ...(!cloud
          ? {
              guestWords: library.words
                .filter((word) => wordIds.includes(word.id))
                .map(
                  ({
                    id,
                    text,
                    pinyin,
                    meaning,
                    context,
                    registers,
                    domains,
                  }) => ({
                    id,
                    text,
                    pinyin: pinyin.slice(0, 300),
                    meaning: meaning.slice(0, 500),
                    context: lessonOptions.includeSourceContext
                      ? context.slice(0, 240)
                      : "",
                    registers,
                    domains,
                  }),
                ),
            }
          : {}),
      });
      setCurrent(lesson);
      setPicker(false);
      setSelected([]);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
      void load();
    }
  }
  const candidates = library.words.filter(
    (word) =>
      (bank === "all" || word.bankId === bank) &&
      `${word.text} ${chinese.text(word.text)} ${word.pinyin} ${word.meaning} ${usageText(word)}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const openPicker = () => {
    setError("");
    setPickerStep("words");
    setPicker(true);
  };
  return (
    <section className="custom-lessons-view">
      <div className="page-heading">
        <div>
          <h1>Lessons</h1>
          <p className="subheading">
            Read and practice with sentences based on your saved vocabulary.
          </p>
        </div>
        <Button onClick={openPicker} disabled={!online || !canGenerate || busy}>
          <Plus size={17} />
          Create a lesson
        </Button>
      </div>
      {!cloud && (
        <p className="custom-notice">
          Guests can create one lesson per day from 5–10 saved expressions.
          Selected vocabulary is sent for generation; guest lessons expire with
          your 24-hour guest session.
        </p>
      )}
      {!online ? (
        <div className="empty-state">
          <BookOpen size={32} />
          <h2>Create a lesson</h2>
          <p>
            Lesson generation is unavailable in this local preview. When
            connected, save at least five different words or phrases to create a
            lesson.
          </p>
        </div>
      ) : (
        <>
          {!canGenerate && (
            <p className="custom-notice">
              {blockedReason ||
                "Lesson creation is unavailable. You can open saved lessons below."}
            </p>
          )}
          {error && !picker && (
            <p className="inline-error" role="alert">
              {error}
            </p>
          )}
          {current ? (
            <>
              <Button
                variant="ghost"
                onClick={() => {
                  setCurrent(null);
                  setError("");
                }}
              >
                <ArrowLeft size={16} />
                All lessons
              </Button>
              {current.status === "ready" && current.content ? (
                <LessonReader
                  key={current.id}
                  lesson={current}
                  checksRemaining={checksRemaining}
                />
              ) : (
                <div className="custom-status-card">
                  {current.status === "generating" ? (
                    <>
                      <LoaderCircle size={26} className="spin" />
                      <h2>Building your lesson…</h2>
                      <p>
                        You can leave this tab and return later. Checking its
                        status does not generate it again.
                      </p>
                      <Button
                        variant="outline"
                        onClick={() => void open(current.id)}
                      >
                        Check status
                      </Button>
                    </>
                  ) : (
                    <>
                      <h2>This lesson needs another attempt</h2>
                      <p>{current.error}</p>
                      <p className="small muted">
                        Retrying may use more Gemini quota. No retries happen
                        automatically.
                      </p>
                      <Button
                        disabled={busy || !canGenerate}
                        onClick={() =>
                          void generate(
                            current.wordIds,
                            current.options || defaultLessonOptions,
                          )
                        }
                      >
                        {busy ? "Generating…" : "Retry generation"}
                      </Button>
                    </>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="custom-library-heading">
                <div>
                  <h2>Saved lessons</h2>
                  <p className="small muted">
                    Open and practice as often as you like.
                  </p>
                </div>
                <Button
                  variant="ghost"
                  disabled={loading}
                  onClick={() => void load()}
                >
                  <RefreshCw size={15} />
                  Refresh
                </Button>
              </div>
              {loading && !items.length && (
                <p role="status">Loading your lessons…</p>
              )}
              {listError && (
                <p className="inline-error" role="alert">
                  {listError}
                </p>
              )}
              {!loading && !listError && !items.length && (
                <div className="empty-state">
                  <Sparkles size={32} />
                  <h2>No saved lessons yet</h2>
                  <p>
                    Choose 5–10 saved entries. Get a short scene, pronunciation,
                    translations, fill-in-the-blank practice, and
                    English-to-Mandarin writing.
                  </p>
                  <Button disabled={!canGenerate} onClick={openPicker}>
                    Choose vocabulary
                  </Button>
                </div>
              )}
              <div className="custom-lesson-list">
                {items.map((item) => (
                  <button
                    className="custom-lesson-card"
                    key={item.id}
                    disabled={!!opening}
                    onClick={() => void open(item.id)}
                  >
                    <span className="custom-card-icon">
                      <BookOpen size={22} />
                    </span>
                    <span>
                      <strong>{item.title}</strong>
                      <small>
                        {item.wordIds.length} entries ·{" "}
                        {new Date(item.createdAt).toLocaleDateString()} ·{" "}
                        {item.status === "ready"
                          ? "Ready to practice"
                          : item.status === "generating"
                            ? "Generating"
                            : "Needs another attempt"}
                      </small>
                      {item.options && (
                        <small>
                          {item.options.situation || "Lesson settings"} ·{" "}
                          {item.options.difficulty} ·{" "}
                          {item.options.speechStyle === "match-vocabulary"
                            ? "Vocabulary’s natural style"
                            : item.options.speechStyle}
                        </small>
                      )}
                    </span>
                    {opening === item.id ? (
                      <LoaderCircle size={18} className="spin" />
                    ) : (
                      <ArrowRight size={18} />
                    )}
                  </button>
                ))}
              </div>
              {cursor && (
                <Button
                  variant="outline"
                  disabled={loading}
                  onClick={() => void load(cursor)}
                >
                  Load more lessons
                </Button>
              )}
            </>
          )}
        </>
      )}
      <Dialog
        open={picker}
        onOpenChange={(next) => {
          if (!busy) {
            setPicker(next);
            setError("");
          }
        }}
        title={
          pickerStep === "words"
            ? "Choose your lesson vocabulary"
            : "Shape your lesson"
        }
        description={
          pickerStep === "words"
            ? "Step 1 of 2 · Choose 5–10 different words or phrases."
            : "Step 2 of 2 · Choose where and how you want to use these words."
        }
        className="custom-picker-dialog"
      >
        {pickerStep === "words" && (
          <>
            <div className="custom-picker-tools">
              <div className="search-field">
                <Search size={16} />
                <input
                  aria-label="Search lesson vocabulary"
                  placeholder="Characters, pinyin, or meaning"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <select
                aria-label="Lesson word bank"
                value={bank}
                onChange={(e) => setBank(e.target.value)}
              >
                <option value="all">All word banks</option>
                {library.banks.map((bank) => (
                  <option key={bank.id} value={bank.id}>
                    {bank.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="custom-selection-count">
              <strong>{selected.length} / 10 selected</strong>
              <button
                disabled={busy || !selected.length}
                onClick={() => setSelected([])}
              >
                Clear selection
              </button>
            </div>
            <div className="custom-word-picker">
              {candidates.map((word) => (
                <label key={word.id}>
                  <input
                    type="checkbox"
                    aria-label={`Include ${chinese.text(word.text)}`}
                    checked={selected.includes(word.id)}
                    disabled={
                      busy ||
                      (!selected.includes(word.id) && selected.length >= 10)
                    }
                    onChange={(e) =>
                      setSelected((old) =>
                        e.target.checked
                          ? [...old, word.id]
                          : old.filter((id) => id !== word.id),
                      )
                    }
                  />
                  <span>
                    <strong lang={chinese.lang}>
                      {chinese.text(word.text)}
                    </strong>
                    <small>{word.pinyin}</small>
                    <span>{word.meaning}</span>
                    <VocabularyUsageTags value={word} />
                  </span>
                </label>
              ))}
              {!candidates.length && (
                <p className="muted">
                  No matching saved entries. Save vocabulary from a transcript
                  first, or change your filter.
                </p>
              )}
            </div>
          </>
        )}
        {pickerStep === "settings" && (
          <div className="custom-settings form-stack">
            <p className="small muted">
              {selected.length} entries selected. Your saved meanings and usage
              labels guide the examples.
            </p>
            <label>
              Learning situation
              <textarea
                value={options.situation}
                maxLength={240}
                disabled={busy}
                placeholder="e.g. Ordering lunch with classmates, following a university lecture, or presenting at work"
                onChange={(e) =>
                  setOptions((old) => ({ ...old, situation: e.target.value }))
                }
              />
            </label>
            <p className="small muted">
              Optional · Leave blank to choose a setting from your vocabulary.
            </p>
            <div className="lesson-option-grid">
              <label>
                Difficulty
                <select
                  value={options.difficulty}
                  disabled={busy}
                  onChange={(e) =>
                    setOptions((old) => ({
                      ...old,
                      difficulty: e.target.value as LessonOptions["difficulty"],
                    }))
                  }
                >
                  <option value="beginner">
                    Beginner · short, simple sentences
                  </option>
                  <option value="intermediate">
                    Intermediate · connected ideas
                  </option>
                  <option value="advanced">
                    Advanced · nuanced expression
                  </option>
                </select>
              </label>
              <label>
                Speech style
                <select
                  value={options.speechStyle}
                  disabled={busy}
                  onChange={(e) =>
                    setOptions((old) => ({
                      ...old,
                      speechStyle: e.target
                        .value as LessonOptions["speechStyle"],
                    }))
                  }
                >
                  <option value="match-vocabulary">Match my vocabulary</option>
                  <option value="casual">Casual</option>
                  <option value="neutral">Neutral</option>
                  <option value="formal">Formal</option>
                </select>
              </label>
            </div>
            <label>
              Region (optional)
              <select
                value={options.region ?? "match-vocabulary"}
                disabled={busy}
                onChange={(e) =>
                  setOptions((old) => ({
                    ...old,
                    region: e.target.value as LessonOptions["region"],
                  }))
                }
              >
                {Object.entries(lessonRegions).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <p className="small muted">
              Adapt lesson wording to this region. Your saved vocabulary stays
              unchanged.
            </p>
            <label className="lesson-context-toggle">
              <input
                type="checkbox"
                checked={options.includeSourceContext}
                disabled={busy}
                onChange={(e) =>
                  setOptions((old) => ({
                    ...old,
                    includeSourceContext: e.target.checked,
                  }))
                }
              />
              Use short excerpts from the original transcripts
            </label>
          </div>
        )}
        <p className="small muted">
          A new lesson uses one Gemini generation request and is saved to your
          account.
        </p>
        {error && (
          <p className="inline-error" role="alert">
            {error}
          </p>
        )}
        {pickerStep === "settings" && (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => setPickerStep("words")}
          >
            <ArrowLeft size={16} />
            Back to vocabulary
          </Button>
        )}
        <Button
          disabled={
            busy || !canGenerate || selected.length < 5 || selected.length > 10
          }
          onClick={() =>
            pickerStep === "words" ? setPickerStep("settings") : void generate()
          }
        >
          {busy ? (
            <>
              <LoaderCircle size={16} className="spin" />
              Generating and saving…
            </>
          ) : (
            <>
              <Sparkles size={16} />
              {pickerStep === "words"
                ? "Next: lesson settings"
                : "Create or open lesson"}
            </>
          )}
        </Button>
      </Dialog>
    </section>
  );
}

export function LessonReader({
  lesson,
  checkAnswers,
  checksRemaining,
}: {
  lesson: CustomLesson;
  checkAnswers?: LessonAnswerChecker;
  checksRemaining?: number;
}) {
  const chinese = useChinese();
  const [tab, setTab] = useState<"read" | "practice" | "translate">("read");
  const gapAudio = useLessonGapAudio(tab);
  const [gapPinyin, setGapPinyin] = useState(false);
  const [translations, setTranslations] = useState(true);
  const [pronunciation, setPronunciation] = useState(true);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [readIndex, setReadIndex] = useState(0);
  const [gapIndex, setGapIndex] = useState(0);
  const [verified, setVerified] = useState<Record<string, boolean>>({});
  const checked = !!verified[lesson.content!.lines[gapIndex].wordId];
  const content = lesson.content!;
  const expressionFor = (word: (typeof lesson.words)[number]) =>
    content.lines.find((line) => line.wordId === word.id)?.expression ||
    word.text;
  const sentenceNav = (
    index: number,
    change: (next: number) => void,
    locked = false,
  ) => (
    <nav className="lesson-sentence-nav" aria-label="Sentence navigation">
      <Button
        type="button"
        variant="outline"
        disabled={index === 0}
        onClick={() => change(index - 1)}
      >
        Previous
      </Button>
      <span role="status">
        Sentence {index + 1} of {content.lines.length}
      </span>
      <Button
        type="button"
        variant="outline"
        disabled={index === content.lines.length - 1 || locked}
        onClick={() => change(index + 1)}
      >
        Next
      </Button>
    </nav>
  );
  const correct = content.lines.filter(
    (line) => verified[line.wordId] && answers[line.wordId] === line.wordId,
  ).length;
  return (
    <article className="custom-reader">
      <header>
        <p className="eyebrow">
          SAVED PERSONAL LESSON · {lesson.words.length} ENTRIES
        </p>
        <h2>{lesson.title}</h2>
        {lesson.options && (
          <div className="lesson-saved-settings">
            <p>Lesson settings</p>
            {lesson.options.situation && <p>{lesson.options.situation}</p>}
            <span>
              {lessonRegions[lesson.options.region ?? "match-vocabulary"]} ·{" "}
              {lesson.options.difficulty} ·{" "}
              {lesson.options.speechStyle === "match-vocabulary"
                ? "Vocabulary’s natural style"
                : lesson.options.speechStyle}{" "}
              ·{" "}
              {lesson.options.includeSourceContext
                ? "Original context included where available"
                : "Without source excerpts"}
            </span>
          </div>
        )}
        <small>
          Practice sentences generated by Gemini. Check meanings and phrasing as
          you study.
        </small>
      </header>
      <div
        className="custom-reader-tabs"
        role="group"
        aria-label="Lesson activity"
      >
        <button aria-pressed={tab === "read"} onClick={() => setTab("read")}>
          Read the scene
        </button>
        <button
          aria-pressed={tab === "practice"}
          onClick={() => setTab("practice")}
        >
          Fill the gaps
        </button>
        <button
          aria-pressed={tab === "translate"}
          onClick={() => setTab("translate")}
        >
          Translate into Mandarin
        </button>
      </div>
      <div hidden={tab !== "translate"}>
        <LessonTranslation
          lesson={lesson}
          checkAnswers={checkAnswers}
          checksRemaining={checksRemaining}
        />
      </div>
      {tab === "read" ? (
        <>
          <div className="custom-reader-options">
            <label>
              <input
                type="checkbox"
                checked={pronunciation}
                onChange={(e) => setPronunciation(e.target.checked)}
              />
              Show pinyin
            </label>
            <label>
              <input
                type="checkbox"
                checked={translations}
                onChange={(e) => setTranslations(e.target.checked)}
              />
              Show translations
            </label>
          </div>
          <ol className="custom-scene">
            {content.lines.slice(readIndex, readIndex + 1).map((line) => {
              const word = lesson.words.find(
                (word) => word.id === line.wordId,
              )!;
              const parts = line.text.split(expressionFor(word));
              return (
                <li key={line.wordId}>
                  {pronunciation && (
                    <p className="custom-line-pinyin">{line.pinyin}</p>
                  )}
                  <p className="custom-line-text" lang={chinese.lang}>
                    {parts.map((part, index) => (
                      <span key={index}>
                        {index > 0 && (
                          <mark>{chinese.text(expressionFor(word))}</mark>
                        )}
                        {chinese.text(part)}
                      </span>
                    ))}
                  </p>
                  {translations && <p>{line.meaning}</p>}
                </li>
              );
            })}
          </ol>
          {sentenceNav(readIndex, setReadIndex)}
          <details className="custom-vocabulary">
            <summary>Review the {lesson.words.length} saved entries</summary>
            {lesson.words.map((word) => (
              <div key={word.id}>
                <strong lang={chinese.lang}>{chinese.text(word.text)}</strong>
                <span>{word.pinyin}</span>
                <p>{word.meaning}</p>
                <VocabularyUsageTags value={word} />
              </div>
            ))}
          </details>
        </>
      ) : tab === "translate" ? null : (
        <>
          <div className="custom-reader-options">
            <label>
              <input
                type="checkbox"
                checked={gapPinyin}
                onChange={(event) => setGapPinyin(event.target.checked)}
              />
              Show pinyin
            </label>
          </div>
          <p className="custom-practice-intro">
            Choose the expression that completes this sentence, then check your
            answer. Listen with a quiet tone in place of the missing expression.
          </p>
          {gapAudio.error && (
            <p className="inline-error" role="alert">
              {gapAudio.error}
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setVerified((old) => ({
                ...old,
                [content.lines[gapIndex].wordId]: true,
              }));
            }}
          >
            <ol className="custom-scene">
              {content.lines.slice(gapIndex, gapIndex + 1).map((line) => {
                const index = gapIndex;
                const word = lesson.words.find(
                  (word) => word.id === line.wordId,
                )!;
                const parts = gapParts(line.text, expressionFor(word));
                return (
                  <li key={line.wordId}>
                    {gapPinyin && (
                      <p className="custom-line-pinyin">
                        {parts.map((part, partIndex) => (
                          <span key={partIndex}>
                            {partIndex > 0 && (
                              <span
                                className="custom-gap"
                                role="img"
                                aria-label="blank"
                              />
                            )}{" "}
                            {part.pinyin}{" "}
                          </span>
                        ))}
                      </p>
                    )}
                    <p className="custom-line-text" lang={chinese.lang}>
                      {parts.map((part, partIndex) => (
                        <span key={partIndex}>
                          {partIndex > 0 && (
                            <span
                              className="custom-gap"
                              role="img"
                              aria-label="blank"
                            />
                          )}
                          {chinese.text(part.text)}
                        </span>
                      ))}
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      aria-label={`${gapAudio.playing === line.wordId ? "Stop" : "Listen to"} sentence ${index + 1}`}
                      onClick={() =>
                        void gapAudio.play(
                          line.wordId,
                          parts.map((part) => part.text),
                        )
                      }
                    >
                      {gapAudio.playing === line.wordId ? (
                        <Square size={16} />
                      ) : (
                        <Volume2 size={16} />
                      )}
                      {gapAudio.playing === line.wordId
                        ? "Stop audio"
                        : "Listen"}
                    </Button>
                    <select
                      aria-label={`Answer for line ${index + 1}`}
                      value={answers[line.wordId] || ""}
                      disabled={checked}
                      required
                      onChange={(e) =>
                        setAnswers((old) => ({
                          ...old,
                          [line.wordId]: e.target.value,
                        }))
                      }
                    >
                      <option value="">Choose an expression</option>
                      {lesson.words.map((option) => (
                        <option key={option.id} value={option.id}>
                          {chinese.text(expressionFor(option))}
                          {gapPinyin
                            ? ` · ${mandarin(expressionFor(option)).pinyin}`
                            : ""}
                        </option>
                      ))}
                    </select>
                    {checked && (
                      <div
                        className="custom-answer"
                        data-correct={answers[line.wordId] === line.wordId}
                      >
                        <strong>
                          {answers[line.wordId] === line.wordId
                            ? "Correct"
                            : "Review this one"}
                          : {chinese.text(expressionFor(word))}
                        </strong>
                        {gapPinyin && <p>{line.pinyin}</p>}
                        <p>{line.meaning}</p>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
            {checked ? (
              <div className="custom-practice-result" role="status">
                <Check size={20} />
                <strong>
                  {correct} of {lesson.words.length} correct so far
                </strong>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setAnswers({});
                    setVerified({});
                    setGapIndex(0);
                    gapAudio.stop();
                  }}
                >
                  Practice again
                </Button>
              </div>
            ) : (
              <Button
                type="submit"
                disabled={!answers[content.lines[gapIndex].wordId]}
              >
                Check answer
              </Button>
            )}
          </form>
          {sentenceNav(
            gapIndex,
            (next) => {
              gapAudio.stop();
              setGapIndex(next);
            },
            !checked,
          )}
        </>
      )}
    </article>
  );
}

