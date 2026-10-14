"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { SignInButton, UserButton, useAuth } from "@clerk/nextjs";
import { upload } from "@vercel/blob/client";
import { pinyin } from "pinyin-pro";
import {
  ArrowRight,
  ArrowLeft,
  AudioLines,
  BookOpen,
  Check,
  ChevronRight,
  CircleHelp,
  Cloud,
  FileAudio,
  Headphones,
  Layers,
  Leaf,
  LoaderCircle,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  X,
  Download,
  RefreshCw,
} from "lucide-react";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { sample, sampleMeanings, demoLibrary } from "@/lib/sample";
import {
  activeSegment,
  exportBank,
  extension,
  MAX_BYTES,
  MAX_SECONDS,
  wordSchema,
} from "@/lib/domain";
import { timestamp, cn } from "@/lib/utils";
import type {
  Bank,
  Features,
  Lesson,
  Library,
  Segment,
  Word,
} from "@/lib/types";

async function api<T>(
  path: string,
  body?: unknown,
  method?: string,
): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method: method || (body ? "POST" : "GET"),
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(data.error || "Request failed. Please try again.");
  return data;
}
const message = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
export function Workspace({ features }: { features: Features }) {
  return features.auth ? (
    <Authenticated features={features} />
  ) : (
    <Studio features={features} signedIn={false} identity="demo" />
  );
}
function Authenticated({ features }: { features: Features }) {
  const { userId, isLoaded } = useAuth();
  if (!isLoaded)
    return (
      <div className="loading-screen">
        <LoaderCircle className="spin" /> Opening your workspace…
      </div>
    );
  return (
    <Studio
      key={userId || "demo"}
      features={features}
      signedIn={!!userId}
      identity={userId || "demo"}
    />
  );
}

function Studio({
  features,
  signedIn,
  identity,
}: {
  features: Features;
  signedIn: boolean;
  identity: string;
}) {
  const cloud = features.cloud && signedIn;
  const [library, setLibrary] = useState<Library>(() =>
    structuredClone(demoLibrary),
  );
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [view, setView] = useState<"learn" | "listen" | "bank" | "review">(
    "learn",
  );
  const [lesson, setLesson] = useState<Lesson>(sample);
  const [notice, setNotice] = useState("");
  const [setup, setSetup] = useState(false);
  const [query, setQuery] = useState("");
  const [bank, setBank] = useState("all");
  const [newBank, setNewBank] = useState(false);
  const [bankName, setBankName] = useState("");
  const [creatingBank, setCreatingBank] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [speed, setSpeed] = useState("1");
  const [showPinyin, setShowPinyin] = useState(true);
  const [follow, setFollow] = useState(true);
  const audio = useRef<HTMLAudioElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState<{
    text: string;
    context: string;
    start: number;
    lessonId: string;
  } | null>(null);
  const [meaning, setMeaning] = useState("");
  const [pronunciation, setPronunciation] = useState("");
  const [saveBank, setSaveBank] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const lookupVersion = useRef(0);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<{
    type: "word" | "lesson";
    id: string;
    title: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [reviewSettings, setReviewSettings] = useState(false);
  const [reviewBank, setReviewBank] = useState("all");
  const [count, setCount] = useState(10);
  const [promptChars, setPromptChars] = useState(true);
  const [promptPinyin, setPromptPinyin] = useState(true);
  const [promptAudio, setPromptAudio] = useState(false);
  const [cards, setCards] = useState<Word[]>([]);
  const [cardIndex, setCardIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [results, setResults] = useState<boolean[]>([]);
  const [answerBusy, setAnswerBusy] = useState(false);
  const answerLock = useRef(false);
  const sessionId = useRef("");

  async function load() {
    setLoadError("");
    try {
      if (cloud) setLibrary(await api<Library>("library"));
      else {
        const saved = localStorage.getItem("convocab-demo-v2");
        if (saved) {
          const value = JSON.parse(saved);
          if (
            !Array.isArray(value.banks) ||
            !Array.isArray(value.words) ||
            !Array.isArray(value.reviews)
          )
            throw new Error(
              "The local demo data could not be read. Export or clear the browser's site data to reset it.",
            );
          setLibrary({ ...demoLibrary, ...value, lessons: [] });
        }
      }
      setLoaded(true);
    } catch (error) {
      setLoadError(message(error));
    }
  }
  useEffect(() => {
    void load(); /* Identity changes remount the studio. */
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (loaded && !cloud) {
      try {
        localStorage.setItem("convocab-demo-v2", JSON.stringify(library));
      } catch {
        setNotice(
          "Browser storage is full or blocked. Export your word bank before leaving.",
        );
      }
    }
  }, [library, loaded, cloud]);
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(""), 6500);
    return () => clearTimeout(timeout);
  }, [notice]);
  useEffect(() => {
    if (!saveBank && library.banks[0]) setSaveBank(library.banks[0].id);
  }, [library.banks, saveBank]);
  const active = activeSegment(lesson.segments, seconds);
  useEffect(() => {
    if (follow && view === "listen" && active >= 0 && lesson.id !== "sample")
      transcript.current
        ?.querySelector(`[data-index="${active}"]`)
        ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [active, follow, view, lesson.id]);
  useEffect(() => {
    if (
      !cloud ||
      view !== "listen" ||
      !["processing", "submitting"].includes(lesson.status)
    )
      return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const updated = await api<Lesson>(`lessons/${lesson.id}/refresh`, {});
        if (!stopped) {
          setLesson(updated);
          setLibrary((current) => ({
            ...current,
            lessons: current.lessons.map((l) =>
              l.id === updated.id ? updated : l,
            ),
          }));
        }
      } catch (error) {
        if (!stopped) setNotice(message(error));
      } finally {
        if (!stopped) timer = setTimeout(poll, 10000);
      }
    };
    timer = setTimeout(poll, 1000);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [cloud, lesson.id, lesson.status, view]);
  useEffect(() => {
    if (audio.current) audio.current.playbackRate = Number(speed);
  }, [speed]);
  useEffect(
    () => () => {
      window.speechSynthesis?.cancel();
    },
    [],
  );
  useEffect(() => {
    if (view === "review" && promptAudio && cards[cardIndex])
      speak(cards[cardIndex].text);
  }, [view, cardIndex, cards, promptAudio]); // eslint-disable-line react-hooks/exhaustive-deps

  function speak(text: string) {
    audio.current?.pause();
    if (!("speechSynthesis" in window)) {
      setNotice(
        "Speech playback is unavailable in this browser. Use the text prompt instead.",
      );
      return;
    }
    const voices = window.speechSynthesis.getVoices();
    const voice =
      voices.find((v) => v.lang === "zh-TW") ||
      voices.find((v) => /^zh(-|_)/i.test(v.lang));
    if (!voice) {
      if (view === "review" && !promptChars && !promptPinyin)
        setPromptChars(true);
      setNotice(
        "No Mandarin voice is installed. Text review remains available; install a Mandarin system voice for pronunciation.",
      );
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "zh-TW";
    utterance.voice = voice;
    utterance.rate = 0.85;
    utterance.onerror = () =>
      setNotice(
        "Pronunciation audio could not play. Try again or use text review.",
      );
    window.speechSynthesis.speak(utterance);
  }
  function navigate(next: typeof view) {
    setView(next);
    if (next !== "listen") audio.current?.pause();
    window.speechSynthesis?.cancel();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  async function openLesson(item: Lesson) {
    try {
      const full =
        cloud && item.id !== "sample" && item.status === "ready"
          ? await api<Lesson>(`lessons/${item.id}`)
          : item;
      setLesson(full);
      setSeconds(0);
      setFollow(true);
      setSelection(null);
      navigate("listen");
    } catch (error) {
      setNotice(message(error));
    }
  }
  function seek(time: number) {
    if (audio.current) {
      audio.current.currentTime = time;
      setSeconds(time);
    }
  }
  async function lookup(text: string, segment: Segment) {
    if (!text.trim() || text.length > 300) {
      setNotice("Select between 1 and 300 characters within a single line.");
      return;
    }
    const selected = {
      text: text.trim(),
      context: segment.text,
      start: segment.start,
      lessonId: lesson.id,
    };
    setSelection(selected);
    setMeaning("");
    setPronunciation(pinyin(selected.text));
    setLookupError("");
    const version = ++lookupVersion.current;
    if (!cloud || !features.lookup) {
      setMeaning(sampleMeanings[selected.text] || "");
      setLookupError(
        sampleMeanings[selected.text]
          ? ""
          : "Enter a meaning below. Automatic lookup is available when the translation service is connected.",
      );
      return;
    }
    setLookupBusy(true);
    try {
      const result = await api<{ meaning: string; pinyin: string }>(
        "lookup",
        selected,
      );
      if (version === lookupVersion.current) {
        setMeaning(result.meaning);
        setPronunciation(result.pinyin);
      }
    } catch (error) {
      if (version === lookupVersion.current) setLookupError(message(error));
    } finally {
      if (version === lookupVersion.current) setLookupBusy(false);
    }
  }
  function capture(segment: Segment, element: HTMLElement) {
    const selection = window.getSelection();
    if (
      !selection ||
      selection.isCollapsed ||
      !selection.anchorNode ||
      !selection.focusNode
    )
      return;
    if (
      element.contains(selection.anchorNode) &&
      element.contains(selection.focusNode)
    ) {
      void lookup(selection.toString(), segment);
    }
  }
  async function saveWord(event: FormEvent) {
    event.preventDefault();
    if (!selection || saving) return;
    setSaving(true);
    setLookupError("");
    try {
      const payload = wordSchema.parse({
        ...selection,
        meaning,
        pinyin: pronunciation,
        bankId: saveBank,
      });
      let word: Word;
      if (cloud) word = await api<Word>("words", payload);
      else
        word = library.words.find(
          (w) =>
            w.bankId === saveBank &&
            w.text === payload.text &&
            w.meaning === payload.meaning,
        ) || {
          ...payload,
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
        };
      setLibrary((current) => ({
        ...current,
        words: [word, ...current.words.filter((w) => w.id !== word.id)],
      }));
      setSelection(null);
      setNotice(
        cloud
          ? "Phrase saved to your word bank."
          : "Phrase saved in this browser’s demo word bank.",
      );
    } catch (error) {
      setLookupError(message(error));
    } finally {
      setSaving(false);
    }
  }
  async function createBank(event: FormEvent) {
    event.preventDefault();
    if (!bankName.trim() || creatingBank) return;
    setCreatingBank(true);
    try {
      const result = cloud
        ? await api<Bank>("banks", { name: bankName.trim() })
        : library.banks.find((b) => b.name === bankName.trim()) || {
            id: crypto.randomUUID(),
            name: bankName.trim(),
          };
      setLibrary((current) => ({
        ...current,
        banks: [...current.banks.filter((b) => b.id !== result.id), result],
      }));
      setSaveBank(result.id);
      setBank(result.id);
      setNewBank(false);
      setBankName("");
    } catch (error) {
      setNotice(message(error));
    } finally {
      setCreatingBank(false);
    }
  }
  async function remove() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      if (cloud)
        await api(
          `${deleteTarget.type === "word" ? "words" : "lessons"}/${deleteTarget.id}`,
          undefined,
          "DELETE",
        );
      setLibrary((current) => ({
        ...current,
        words:
          deleteTarget.type === "word"
            ? current.words.filter((w) => w.id !== deleteTarget.id)
            : current.words,
        lessons:
          deleteTarget.type === "lesson"
            ? current.lessons.filter((l) => l.id !== deleteTarget.id)
            : current.lessons,
      }));
      setDeleteTarget(null);
      setNotice("Deleted.");
    } catch (error) {
      setNotice(message(error));
    } finally {
      setDeleting(false);
    }
  }
  async function beginUpload(event: FormEvent) {
    event.preventDefault();
    if (!file || uploading) return;
    setUploading(true);
    setUploadError("");
    setUploadProgress(0);
    try {
      if (!extension(file.name) || file.size > MAX_BYTES)
        throw new Error("Choose an MP3, WAV, or M4A file under 50 MB.");
      const duration = await new Promise<number>((resolve, reject) => {
        const el = document.createElement("audio");
        const url = URL.createObjectURL(file);
        const done = () => {
          URL.revokeObjectURL(url);
          el.removeAttribute("src");
          el.load();
        };
        const timer = setTimeout(() => {
          done();
          reject(new Error("Could not read audio duration."));
        }, 15000);
        el.onloadedmetadata = () => {
          clearTimeout(timer);
          const length = el.duration;
          done();
          resolve(length);
        };
        el.onerror = () => {
          clearTimeout(timer);
          done();
          reject(
            new Error("This file cannot be played. Try another recording."),
          );
        };
        el.src = url;
      });
      if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_SECONDS)
        throw new Error(
          "Choose a playable recording no longer than 30 minutes.",
        );
      const created = await api<Lesson & { uploadPath: string }>("lessons", {
        name: file.name,
        size: file.size,
        duration,
        consent,
      });
      setLibrary((current) => ({
        ...current,
        lessons: [created, ...current.lessons],
      }));
      const mime =
        file.type ||
        { mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4" }[
          extension(file.name)!
        ];
      await upload(created.uploadPath, file, {
        access: "private",
        handleUploadUrl: "/api/upload",
        contentType: mime,
        multipart: true,
        onUploadProgress: ({ percentage }) => setUploadProgress(percentage),
      });
      const started = await api<Lesson>(`lessons/${created.id}/start`, {});
      setLibrary((current) => ({
        ...current,
        lessons: current.lessons.map((l) =>
          l.id === started.id ? started : l,
        ),
      }));
      setUploadOpen(false);
      setFile(null);
      setConsent(false);
      openLesson(started);
    } catch (error) {
      setUploadError(message(error));
    } finally {
      setUploading(false);
    }
  }
  async function resumeStart() {
    try {
      const updated = await api<Lesson>(`lessons/${lesson.id}/start`, {});
      setLesson(updated);
      setLibrary((current) => ({
        ...current,
        lessons: current.lessons.map((l) =>
          l.id === updated.id ? updated : l,
        ),
      }));
    } catch (error) {
      setNotice(message(error));
    }
  }
  function startReview() {
    const eligible = library.words.filter(
      (w) => reviewBank === "all" || w.bankId === reviewBank,
    );
    if (!eligible.length) {
      setNotice("Save a phrase in this bank first.");
      return;
    }
    if (!promptChars && !promptPinyin && !promptAudio) {
      setNotice("Choose at least one prompt type.");
      return;
    }
    setCards(eligible.slice(0, Math.max(1, count)));
    setCardIndex(0);
    setResults([]);
    setRevealed(false);
    sessionId.current = crypto.randomUUID();
    setReviewSettings(false);
    navigate("review");
  }
  async function answer(correct: boolean) {
    if (answerLock.current || !revealed || !cards[cardIndex]) return;
    answerLock.current = true;
    setAnswerBusy(true);
    try {
      const storageKey = `convocab-attempt-${identity}-${sessionId.current}-${cardIndex}`;
      let id = sessionStorage.getItem(storageKey);
      if (!id) {
        id = crypto.randomUUID();
        sessionStorage.setItem(storageKey, id);
      }
      const payload = { id, wordId: cards[cardIndex].id, correct };
      const result = cloud
        ? await api<Library["reviews"][number]>("reviews", payload)
        : { ...payload, createdAt: new Date().toISOString() };
      setLibrary((current) => ({
        ...current,
        reviews: [...current.reviews.filter((r) => r.id !== result.id), result],
      }));
      setResults((current) => [...current, result.correct]);
      setRevealed(false);
      setCardIndex((index) => index + 1);
    } catch (error) {
      setNotice(message(error));
    } finally {
      answerLock.current = false;
      setAnswerBusy(false);
    }
  }
  function download() {
    const items = library.words.filter(
      (w) => bank === "all" || w.bankId === bank,
    );
    const link = document.createElement("a");
    const url = URL.createObjectURL(
      new Blob([exportBank(items)], { type: "text/plain;charset=utf-8" }),
    );
    link.href = url;
    link.download = "convocab-word-bank.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const filtered = library.words.filter(
    (w) =>
      (bank === "all" || w.bankId === bank) &&
      `${w.text} ${w.pinyin} ${w.meaning}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const current = cards[cardIndex];
  const complete = cards.length > 0 && cardIndex >= cards.length;
  const nav = [
    { id: "learn" as const, label: "Learn", icon: Headphones },
    { id: "bank" as const, label: "Word banks", icon: BookOpen },
    { id: "review" as const, label: "Flashcards", icon: Layers },
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a
          href="#"
          className="brand"
          onClick={(e) => {
            e.preventDefault();
            navigate("learn");
          }}
        >
          <span className="brand-mark">文</span>convocab
          <span className="brand-dot">.</span>
        </a>
        <p className="nav-label">YOUR WORKSPACE</p>
        <nav aria-label="Main navigation">
          {nav.map((item) => (
            <button
              key={item.id}
              className={cn(
                "nav-item",
                (view === item.id ||
                  (view === "listen" && item.id === "learn")) &&
                  "active",
              )}
              onClick={() => {
                if (item.id === "review") {
                  setReviewSettings(true);
                } else navigate(item.id);
              }}
            >
              <item.icon size={19} />
              {item.label}
              {item.id === "bank" && (
                <span className="count-badge">{library.words.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-note">
          <Leaf size={23} />
          <h3>A little, often.</h3>
          <p>
            A phrase you hear today.
            <br />A conversation tomorrow.
          </p>
          <div className="note-rule" />
          <small>{library.reviews.length} review answers recorded</small>
        </div>
        <div className="sidebar-bottom">
          <button className="help-button" onClick={() => setSetup(true)}>
            <CircleHelp size={17} /> Workspace setup <ChevronRight size={15} />
          </button>
          <div className="account">
            {features.auth ? (
              signedIn ? (
                <>
                  <UserButton />
                  <span>
                    Your workspace<small>Personal account</small>
                  </span>
                </>
              ) : (
                <SignInButton mode="modal">
                  <Button variant="outline">Sign in to sync</Button>
                </SignInButton>
              )
            ) : (
              <>
                <span className="demo-avatar">文</span>
                <span>
                  Demo workspace<small>Saved on this device</small>
                </span>
              </>
            )}
          </div>
        </div>
      </aside>
      <main>
        <header className="topbar">
          <span className="breadcrumb">
            Your workspace <ChevronRight size={14} />{" "}
            <strong>
              {view === "learn"
                ? "Learn"
                : view === "listen"
                  ? "Listening studio"
                  : view === "bank"
                    ? "Word banks"
                    : "Flashcards"}
            </strong>
          </span>
          <div className="topbar-right">
            <span className="language-pill">
              <span className="status-dot" /> Mandarin{" "}
              <span className="muted">繁體</span>
            </span>
            <span className="mode-pill">
              {cloud ? <Cloud size={14} /> : <span className="tiny-dot" />}
              {cloud ? "Cloud workspace" : "Local demo"}
            </span>
          </div>
        </header>
        <div className="mobile-nav">
          {nav.map((item) => (
            <button
              key={item.id}
              onClick={() =>
                item.id === "review"
                  ? setReviewSettings(true)
                  : navigate(item.id)
              }
            >
              <item.icon size={16} />
              {item.label}
            </button>
          ))}
          {features.auth && !signedIn && (
            <SignInButton mode="modal">
              <button>Sign in</button>
            </SignInButton>
          )}
        </div>
        {loadError && (
          <div className="error-banner" role="alert">
            {loadError}
            <Button variant="outline" onClick={() => void load()}>
              <RefreshCw size={14} />
              Retry
            </Button>
          </div>
        )}
        {!loaded && !loadError && (
          <div className="loading-screen">
            <LoaderCircle className="spin" />
            Loading your library…
          </div>
        )}
        {loaded && (
          <div className="page-content">
            {view === "learn" && (
              <>
                <div className="page-heading">
                  <div>
                    <p className="eyebrow">MAKE IT PART OF YOUR EVERYDAY</p>
                    <h1>
                      Real conversations.
                      <br />
                      <span>Words that stay.</span>
                    </h1>
                    <p className="subheading">
                      Listen to Mandarin. Find your phrases. Make them yours.
                    </p>
                  </div>
                  <div className="intro-graphic" aria-hidden="true">
                    <span className="graphic-circle" />
                    <span className="graphic-hanzi">聽</span>
                    <span className="graphic-caption">tīng · to listen</span>
                    <AudioLines className="graphic-wave" size={44} />
                  </div>
                </div>
                <div className="source-grid">
                  <article className="source-card">
                    <div className="card-top">
                      <span className="icon-tile">
                        <Upload size={22} />
                      </span>
                      <span className="tag">YOUR AUDIO</span>
                    </div>
                    <h2>Bring a conversation.</h2>
                    <p>
                      A lecture, a voice note, a moment worth remembering.
                      <br />
                      Turn your recording into a personal lesson.
                    </p>
                    <button
                      className="upload-zone"
                      onClick={() => {
                        if (!cloud || !features.upload) setSetup(true);
                        else setUploadOpen(true);
                      }}
                    >
                      <FileAudio size={23} />
                      <span>
                        <strong>Choose an audio file</strong>
                        <small>MP3, WAV, M4A · up to 30 min · 50 MB</small>
                      </span>
                      <Plus size={20} />
                    </button>
                  </article>
                  <article className="source-card sample-card">
                    <div className="card-top">
                      <span className="icon-tile warm">
                        <Leaf size={22} />
                      </span>
                      <span className="tag">START HERE</span>
                    </div>
                    <h2>A cup of tea in Taipei.</h2>
                    <p>
                      Explore a short conversation and save your first phrase.
                      <br />A simple way to get a feel for Convocab.
                    </p>
                    <div className="sample-card-bottom">
                      <span className="sample-meta">
                        6 lines <span>·</span> Text-only sample
                      </span>
                      <Button onClick={() => openLesson(sample)}>
                        Explore sample <ArrowRight size={16} />
                      </Button>
                    </div>
                  </article>
                </div>
                <div className="section-heading">
                  <h2>
                    Your listening library <span>{library.lessons.length}</span>
                  </h2>
                  <span className="muted small">
                    Pick up where you left off
                  </span>
                </div>
                {library.lessons.length ? (
                  <div className="lesson-list">
                    {library.lessons.map((item) => (
                      <div className="lesson-row" key={item.id}>
                        <button onClick={() => openLesson(item)}>
                          <span className="lesson-thumb">
                            <AudioLines size={23} />
                          </span>
                          <span>
                            <strong>{item.title}</strong>
                            <small>
                              {timestamp(item.duration)} ·{" "}
                              {item.status.replaceAll("_", " ")}
                            </small>
                          </span>
                          <ArrowRight size={17} />
                        </button>
                        <button
                          className="icon-button"
                          aria-label={`Delete ${item.title}`}
                          onClick={() =>
                            setDeleteTarget({
                              type: "lesson",
                              id: item.id,
                              title: item.title,
                            })
                          }
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty-library">
                    <span className="empty-icon">
                      <Headphones size={25} />
                    </span>
                    <div>
                      <strong>
                        Your next lesson starts with something you hear.
                      </strong>
                      <p>
                        Upload your first recording, or explore the sample
                        above.
                      </p>
                    </div>
                  </div>
                )}
                <div className="how-it-works">
                  <div>
                    <span>01</span>
                    <strong>Listen in context</strong>
                    <p>Follow a transcript at your own pace.</p>
                  </div>
                  <div>
                    <span>02</span>
                    <strong>Keep what matters</strong>
                    <p>Select a phrase and save its meaning.</p>
                  </div>
                  <div>
                    <span>03</span>
                    <strong>Make it stick</strong>
                    <p>Turn your own vocabulary into flashcards.</p>
                  </div>
                </div>
              </>
            )}

            {view === "listen" && (
              <>
                <button className="back-link" onClick={() => navigate("learn")}>
                  <ArrowLeft size={15} />
                  Listening library
                </button>
                <div className="section-heading lesson-heading">
                  <div>
                    <p className="eyebrow">LISTENING STUDIO</p>
                    <h1>{lesson.title}</h1>
                  </div>
                  <Button variant="outline" onClick={() => navigate("bank")}>
                    <BookOpen size={16} />
                    Word bank
                  </Button>
                </div>
                {lesson.status !== "ready" ? (
                  <div className="processing-panel">
                    {["processing", "submitting"].includes(lesson.status) ? (
                      <LoaderCircle className="spin" size={36} />
                    ) : (
                      <FileAudio size={36} />
                    )}
                    <h2>
                      {lesson.status === "uploading"
                        ? "Your recording is waiting"
                        : lesson.status === "processing"
                          ? "Finding the words in your audio…"
                          : lesson.status === "submitting"
                            ? "Starting your transcription…"
                            : "This recording needs attention"}
                    </h2>
                    <p>
                      {lesson.error ||
                        (lesson.status === "uploading"
                          ? "If the upload finished, start transcription below. Otherwise delete this lesson and upload the file again."
                          : "You can leave this page. Processing continues, and its status updates when you return.")}
                    </p>
                    {lesson.status === "uploading" && (
                      <Button onClick={() => void resumeStart()}>
                        Start transcription
                      </Button>
                    )}
                    <Button variant="ghost" onClick={() => navigate("learn")}>
                      Back to library
                    </Button>
                  </div>
                ) : (
                  <div className="studio-grid">
                    <section className="player-panel">
                      <div className="audio-art">
                        <div className="orb">
                          <span>語</span>
                        </div>
                        <div className="static-wave" aria-hidden="true">
                          {Array.from({ length: 35 }, (_, i) => (
                            <i
                              key={i}
                              style={{
                                height: `${12 + Math.abs(Math.sin(i * 1.4)) * 45}px`,
                              }}
                            />
                          ))}
                        </div>
                        <span className="art-label">
                          MANDARIN, IN YOUR WORLD
                        </span>
                      </div>
                      <div className="player-controls">
                        {lesson.id === "sample" ? (
                          <>
                            <h3>A conversation at the tea shop</h3>
                            <p className="muted">
                              This is a text-only sample. Use a speaker button
                              to hear a line with your device’s Mandarin voice.
                            </p>
                          </>
                        ) : (
                          <>
                            <audio
                              ref={audio}
                              controls
                              preload="metadata"
                              src={`/api/media/${lesson.id}`}
                              onTimeUpdate={(event) =>
                                setSeconds(event.currentTarget.currentTime)
                              }
                              onError={() =>
                                setNotice(
                                  "Audio could not load. Please check your connection or sign in again.",
                                )
                              }
                            />
                            <label className="speed-control">
                              Playback speed
                              <select
                                value={speed}
                                onChange={(e) => setSpeed(e.target.value)}
                              >
                                {[0.5, 0.75, 1, 1.25, 1.5, 2].map((value) => (
                                  <option key={value} value={value}>
                                    {value}×
                                  </option>
                                ))}
                              </select>
                            </label>
                          </>
                        )}
                        <div className="listening-tip">
                          <Sparkles size={18} />
                          <p>
                            <strong>Make a phrase yours.</strong>
                            <br />
                            Highlight characters in a line, or use its lookup
                            button. Your translation stays open while you
                            listen.
                          </p>
                        </div>
                      </div>
                    </section>
                    <section className="transcript-panel">
                      <div className="transcript-header">
                        <h2>
                          Transcript <span>繁體</span>
                        </h2>
                        <label className="switch-label">
                          <input
                            type="checkbox"
                            checked={showPinyin}
                            onChange={(e) => setShowPinyin(e.target.checked)}
                          />
                          Pinyin
                        </label>
                      </div>
                      <div className="transcript-status">
                        <span>
                          {lesson.id === "sample"
                            ? "Sample dialogue"
                            : "Automatic transcript · may contain errors"}
                        </span>
                        {!follow && (
                          <button onClick={() => setFollow(true)}>
                            Follow audio
                          </button>
                        )}
                      </div>
                      <div
                        className="transcript-lines"
                        ref={transcript}
                        onWheel={() => setFollow(false)}
                        onTouchMove={() => setFollow(false)}
                      >
                        {lesson.segments.map((segment, index) => (
                          <article
                            key={segment.id}
                            data-index={index}
                            className={cn(
                              "transcript-line",
                              active === index &&
                                lesson.id !== "sample" &&
                                "is-current",
                            )}
                          >
                            <button
                              className="timestamp"
                              disabled={lesson.id === "sample"}
                              onClick={() => seek(segment.start)}
                              aria-label={`Seek to ${timestamp(segment.start)}`}
                            >
                              {timestamp(segment.start)}
                            </button>
                            <div className="segment-copy">
                              {showPinyin && (
                                <p className="segment-pinyin">
                                  {segment.pinyin}
                                </p>
                              )}
                              <p
                                className="segment-text"
                                lang="zh-Hant"
                                onMouseUp={(e) =>
                                  capture(segment, e.currentTarget)
                                }
                                onTouchEnd={(e) =>
                                  capture(segment, e.currentTarget)
                                }
                              >
                                {segment.text}
                              </p>
                            </div>
                            <div className="segment-actions">
                              <button
                                aria-label={`Look up line ${index + 1}`}
                                title="Look up this line"
                                onClick={() =>
                                  void lookup(segment.text, segment)
                                }
                              >
                                <Plus size={17} />
                              </button>
                              <button
                                aria-label={`Read line ${index + 1}`}
                                title="Read this line"
                                onClick={() => speak(segment.text)}
                              >
                                <Volume2 size={16} />
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                      <div className="transcript-footer">
                        <span className="tiny-dot" />
                        Select a word, a phrase, or a whole sentence.
                      </div>
                    </section>
                  </div>
                )}
              </>
            )}

            {view === "bank" && (
              <>
                <div className="page-heading smaller">
                  <div>
                    <p className="eyebrow">YOUR PERSONAL VOCABULARY</p>
                    <h1>Words with a story.</h1>
                    <p className="subheading">
                      Every phrase comes from something you chose to hear.
                    </p>
                  </div>
                  <Button
                    disabled={!library.words.length}
                    onClick={() => setReviewSettings(true)}
                  >
                    <Layers size={17} />
                    Practice flashcards
                  </Button>
                </div>
                <div className="bank-toolbar">
                  <div className="search-field">
                    <Search size={17} />
                    <input
                      aria-label="Search saved phrases"
                      placeholder="Search characters, pinyin, or meaning"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </div>
                  <select
                    aria-label="Filter by word bank"
                    value={bank}
                    onChange={(e) => setBank(e.target.value)}
                  >
                    <option value="all">All word banks</option>
                    {library.banks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                  <Button variant="outline" onClick={() => setNewBank(true)}>
                    <Plus size={16} />
                    New bank
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={!filtered.length}
                    onClick={download}
                  >
                    <Download size={16} />
                    Export
                  </Button>
                </div>
                <p className="muted small">
                  {filtered.length} saved{" "}
                  {filtered.length === 1 ? "phrase" : "phrases"}
                  {!cloud && " · stored only in this browser"}
                </p>
                {!filtered.length ? (
                  <div className="empty-state">
                    <BookOpen size={35} />
                    <h2>
                      {library.words.length
                        ? "No matching phrases"
                        : "A word bank that sounds like you."}
                    </h2>
                    <p>
                      {library.words.length
                        ? "Try another search or word bank."
                        : "Explore a transcript and save a phrase. You’ll find its meaning and original context here."}
                    </p>
                    <Button onClick={() => openLesson(sample)}>
                      Explore sample <ArrowRight size={16} />
                    </Button>
                  </div>
                ) : (
                  <div className="word-list">
                    {filtered.map((word) => (
                      <article className="word-row" key={word.id}>
                        <button
                          className="speaker"
                          aria-label={`Pronounce ${word.text}`}
                          onClick={() => speak(word.text)}
                        >
                          <Volume2 size={19} />
                        </button>
                        <div className="word-main">
                          <small>{word.pinyin}</small>
                          <h3 lang="zh-Hant">{word.text}</h3>
                          <p className="word-context" lang="zh-Hant">
                            {word.context}
                          </p>
                        </div>
                        <div className="word-meaning">
                          <p>{word.meaning}</p>
                          <span className="bank-tag">
                            {
                              library.banks.find((b) => b.id === word.bankId)
                                ?.name
                            }
                          </span>
                        </div>
                        <button
                          className="icon-button"
                          aria-label={`Delete ${word.text}`}
                          onClick={() =>
                            setDeleteTarget({
                              type: "word",
                              id: word.id,
                              title: word.text,
                            })
                          }
                        >
                          <Trash2 size={16} />
                        </button>
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}

            {view === "review" && (
              <>
                <div className="page-heading smaller">
                  <div>
                    <p className="eyebrow">A LITTLE PRACTICE GOES A LONG WAY</p>
                    <h1>Let it come back to you.</h1>
                    <p className="subheading">
                      Recall the meaning. Then turn the card.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => setReviewSettings(true)}
                  >
                    New session
                  </Button>
                </div>
                {complete ? (
                  <div className="review-summary">
                    <span className="summary-icon">
                      <Check size={32} />
                    </span>
                    <p className="eyebrow">SESSION COMPLETE</p>
                    <h2>A little more familiar.</h2>
                    <p>
                      You marked{" "}
                      <strong>
                        {results.filter(Boolean).length} of {results.length}
                      </strong>{" "}
                      phrases correct.
                    </p>
                    <div className="summary-stats">
                      <div>
                        <strong>{results.filter(Boolean).length}</strong>
                        <span>Remembered</span>
                      </div>
                      <div>
                        <strong>{results.filter((r) => !r).length}</strong>
                        <span>To revisit</span>
                      </div>
                    </div>
                    <div className="button-row">
                      <Button
                        variant="outline"
                        onClick={() => navigate("bank")}
                      >
                        Back to word banks
                      </Button>
                      {results.some((r) => !r) && (
                        <Button
                          onClick={() => {
                            setCards(cards.filter((_, i) => !results[i]));
                            setCardIndex(0);
                            setResults([]);
                            setRevealed(false);
                            sessionId.current = crypto.randomUUID();
                          }}
                        >
                          Retry missed phrases
                        </Button>
                      )}
                    </div>
                    <small className="muted">
                      Self-assessment saved{" "}
                      {cloud ? "to your account" : "in this browser"}.
                    </small>
                  </div>
                ) : current ? (
                  <div className="flashcard-wrap">
                    <div className="flashcard-meta">
                      <span>YOUR SAVED PHRASES</span>
                      <span>
                        {cardIndex + 1} / {cards.length}
                      </span>
                    </div>
                    <div className="review-progress">
                      <i
                        style={{
                          width: `${(cardIndex / cards.length) * 100}%`,
                        }}
                      />
                    </div>
                    <button
                      className={cn("flashcard", revealed && "revealed")}
                      onClick={() => setRevealed((value) => !value)}
                      aria-label={
                        revealed ? "Hide translation" : "Reveal translation"
                      }
                    >
                      <span className="card-label">
                        {revealed ? "THE MEANING" : "CAN YOU REMEMBER?"}
                      </span>
                      {revealed ? (
                        <>
                          <h2>{current.meaning}</h2>
                          <p className="card-context">{current.context}</p>
                        </>
                      ) : (
                        <>
                          {promptPinyin && (
                            <p className="card-pinyin">{current.pinyin}</p>
                          )}
                          {promptChars && (
                            <h2 className="card-hanzi" lang="zh-Hant">
                              {current.text}
                            </h2>
                          )}
                          {!promptChars && !promptPinyin && (
                            <>
                              <Headphones size={48} />
                              <p>Listen, then recall the meaning.</p>
                            </>
                          )}
                        </>
                      )}
                      <span className="tap-hint">
                        {revealed ? "Click to hide" : "Click to reveal"}
                      </span>
                    </button>
                    <div className="review-actions">
                      <Button
                        variant="outline"
                        disabled={!revealed || answerBusy}
                        onClick={() => void answer(false)}
                      >
                        <X size={18} />
                        Still learning
                      </Button>
                      <button
                        className="speaker"
                        aria-label="Hear flashcard"
                        onClick={() => speak(current.text)}
                      >
                        <Volume2 size={20} />
                      </button>
                      <Button
                        disabled={!revealed || answerBusy}
                        onClick={() => void answer(true)}
                      >
                        <Check size={18} />
                        Remembered
                      </Button>
                    </div>
                    <p className="center muted small">
                      {answerBusy
                        ? "Saving your answer…"
                        : "Take your time. Recognition comes with repetition."}
                    </p>
                  </div>
                ) : (
                  <div className="empty-state">
                    <Layers size={32} />
                    <h2>Your next practice starts here.</h2>
                    <Button onClick={() => setReviewSettings(true)}>
                      Choose your cards
                    </Button>
                  </div>
                )}
              </>
            )}
            <footer className="page-footer">
              <span>
                convocab<span className="brand-dot">.</span>
              </span>
              <p>Built around the language you actually hear.</p>
              <button onClick={() => setSetup(true)}>
                {cloud ? "Workspace details" : "About this demo"}
                <ArrowRight size={13} />
              </button>
            </footer>
          </div>
        )}
      </main>
      <Dialog
        open={!!selection}
        onOpenChange={(open) => {
          if (!open) {
            lookupVersion.current++;
            setLookupBusy(false);
            setSelection(null);
          }
        }}
        title="Make this phrase yours"
        description="Keep the meaning and the moment together."
      >
        <form onSubmit={saveWord} className="form-stack">
          <div className="selected-phrase">
            <p lang="zh-Hant">{selection?.text}</p>
            <button
              type="button"
              className="speaker"
              aria-label="Hear selected phrase"
              onClick={() => selection && speak(selection.text)}
            >
              <Volume2 size={20} />
            </button>
          </div>
          <label>
            Pinyin
            <input
              value={pronunciation}
              onChange={(e) => setPronunciation(e.target.value)}
              required
              maxLength={2000}
            />
          </label>
          <label>
            English meaning
            <textarea
              value={meaning}
              onChange={(e) => setMeaning(e.target.value)}
              placeholder={
                lookupBusy
                  ? "Finding the contextual meaning…"
                  : "Enter or edit the meaning"
              }
              required
              maxLength={2000}
            />
          </label>
          {lookupBusy && (
            <p className="muted small">
              <LoaderCircle className="inline spin" size={14} /> Looking up your
              phrase…
            </p>
          )}
          {lookupError && (
            <p className="inline-error" role="alert">
              {lookupError}
            </p>
          )}
          <label>
            Save to
            <select
              value={saveBank}
              onChange={(e) => setSaveBank(e.target.value)}
            >
              {library.banks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <p className="small muted">
            Automatic meanings and pronunciation may need correction. You can
            edit both before saving.
          </p>
          <Button
            disabled={saving || lookupBusy || !meaning.trim() || !saveBank}
          >
            {saving ? (
              <LoaderCircle className="spin" size={17} />
            ) : (
              <Plus size={17} />
            )}
            Save phrase
          </Button>
        </form>
      </Dialog>
      <Dialog
        open={newBank}
        onOpenChange={setNewBank}
        title="A place for your phrases"
        description="Organize by interest, situation, or whatever makes sense to you."
      >
        <form onSubmit={createBank} className="form-stack">
          <label>
            Word bank name
            <input
              autoFocus
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder="At the night market"
              required
              maxLength={60}
            />
          </label>
          <Button disabled={creatingBank || !bankName.trim()}>
            Create word bank
          </Button>
        </form>
      </Dialog>
      <Dialog
        open={uploadOpen}
        onOpenChange={(open) => {
          if (!uploading) setUploadOpen(open);
        }}
        title="Bring your own audio"
        description="A Mandarin recording up to 30 minutes and 50 MB."
      >
        <form onSubmit={beginUpload} className="form-stack">
          <label>
            Recording
            <input
              type="file"
              accept=".mp3,.wav,.m4a"
              disabled={uploading}
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              required
            />
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={consent}
              disabled={uploading}
              onChange={(e) => setConsent(e.target.checked)}
              required
            />
            <span>I have permission to upload and process this recording.</span>
          </label>
          <p className="small muted">
            Your audio is stored privately and sent to AssemblyAI for
            transcription. Selected text and its sentence are sent to Gemini
            when you request a translation. Delete a recording from your library
            when you no longer need it.
          </p>
          {uploadError && (
            <p role="alert" className="inline-error">
              {uploadError}
            </p>
          )}
          {uploading && (
            <>
              <progress value={uploadProgress} max={100} />
              <p className="small muted">
                {uploadProgress < 100
                  ? `Uploading ${Math.round(uploadProgress)}%`
                  : "Checking your recording and starting transcription…"}
              </p>
            </>
          )}
          <Button disabled={uploading || !consent || !file}>
            {uploading ? (
              <LoaderCircle className="spin" size={16} />
            ) : (
              <Upload size={16} />
            )}
            Upload and transcribe
          </Button>
        </form>
      </Dialog>
      <Dialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
        title={`Delete ${deleteTarget?.type === "lesson" ? "recording" : "phrase"}?`}
        description={
          deleteTarget?.type === "lesson"
            ? "Audio and its transcript will be removed from storage and the speech service. Saved vocabulary keeps its text context."
            : "This phrase will be removed from your word bank. Previous review results are retained."
        }
      >
        <p className="delete-name">{deleteTarget?.title}</p>
        <div className="button-row">
          <Button
            variant="outline"
            disabled={deleting}
            onClick={() => setDeleteTarget(null)}
          >
            Keep it
          </Button>
          <Button disabled={deleting} onClick={() => void remove()}>
            {deleting ? "Deleting…" : "Delete"}
          </Button>
        </div>
      </Dialog>
      <Dialog
        open={reviewSettings}
        onOpenChange={setReviewSettings}
        title="A few words for today"
        description="Build a short practice session from your own vocabulary."
      >
        <div className="form-stack">
          <label>
            Word bank
            <select
              value={reviewBank}
              onChange={(e) => setReviewBank(e.target.value)}
            >
              <option value="all">All word banks</option>
              {library.banks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Number of cards
            <input
              type="number"
              min={1}
              max={100}
              value={count}
              onChange={(e) =>
                setCount(Math.min(100, Math.max(1, Number(e.target.value))))
              }
            />
          </label>
          <fieldset>
            <legend>Show on the front</legend>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={promptChars}
                onChange={(e) => setPromptChars(e.target.checked)}
              />
              Characters
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={promptPinyin}
                onChange={(e) => setPromptPinyin(e.target.checked)}
              />
              Pinyin
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={promptAudio}
                onChange={(e) => setPromptAudio(e.target.checked)}
              />
              Read aloud with a device voice
            </label>
          </fieldset>
          {!promptChars && !promptPinyin && (
            <p className="small muted">
              Audio-only practice needs an installed Mandarin voice. Enable a
              text prompt if audio is unavailable.
            </p>
          )}
          <p className="muted small">
            {
              library.words.filter(
                (w) => reviewBank === "all" || w.bankId === reviewBank,
              ).length
            }{" "}
            phrases available. Smaller banks use all available cards.
          </p>
          <Button
            disabled={
              !library.words.length ||
              (!promptChars && !promptPinyin && !promptAudio)
            }
            onClick={startReview}
          >
            Start practice
            <ArrowRight size={17} />
          </Button>
        </div>
      </Dialog>
      <Dialog
        open={setup}
        onOpenChange={setSetup}
        title={cloud ? "Your connected workspace" : "Welcome to the local demo"}
        description={
          cloud
            ? "Your account owns its recordings and vocabulary."
            : "Explore the sample, save phrases, and practice flashcards. Demo vocabulary stays in this browser."
        }
      >
        <div className="setup-list">
          <p>
            <span>Account and MongoDB</span>
            <strong>{cloud ? "Connected" : "Not connected"}</strong>
          </p>
          <p>
            <span>Private audio and transcription</span>
            <strong>{features.upload ? "Configured" : "Setup needed"}</strong>
          </p>
          <p>
            <span>Contextual translation</span>
            <strong>
              {features.lookup ? "Configured" : "Manual meanings available"}
            </strong>
          </p>
        </div>
        {!cloud && (
          <p className="muted">
            {features.auth && !signedIn
              ? "Sign in to open your cloud library. Demo vocabulary stays separate."
              : "To enable your cloud workspace, follow the environment setup in the project README. No service keys are needed to try the sample."}
          </p>
        )}
        <p className="small muted">
          This MVP focuses on uploaded audio. YouTube, live microphone capture,
          and AI conversation practice are planned for later.
        </p>
        <Button
          onClick={() => {
            setSetup(false);
            openLesson(sample);
          }}
        >
          Explore sample
          <ArrowRight size={16} />
        </Button>
      </Dialog>
      {notice && (
        <div className="toast" role="status">
          <span>{notice}</span>
          <button
            onClick={() => setNotice("")}
            aria-label="Dismiss notification"
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
