"use client";
import { createPlaybackSeekGuard } from "@/lib/playback-seek";
import { transcriptPinyin, selectionPinyin } from "@/lib/pronunciation";
import { Social } from "./social";
import { StudioWordBank } from "./studio-word-bank";
import { WordFileImport } from "./word-file-import";
import { DemoUsage, useDemoUsage } from "./demo-usage";
import { SourceIllustration } from "./source-illustration";
import { AudioVisualizer } from "./audio-visualizer";
import { SeekableTranscriptLine } from "./seekable-transcript-line";
import { MobileTranscript } from "./mobile-transcript";
import { TranscriptCopy } from "./transcript-copy";
import { LookupPanel } from "./lookup-panel";
import type { LookupAnchor } from "@/lib/lookup-position";
import { VocabularyUsageEditor, VocabularyUsageTags } from "./vocabulary-usage";
import {
  registers,
  domains,
  usageNames,
  usageText,
  type VocabularyUsage,
} from "@/lib/vocabulary-labels";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAuth } from "@clerk/nextjs";
import { AccountControl } from "./account-control";
import { GuestWordImport } from "./guest-word-import";
import { blobErrorMessage } from "@/lib/blob-errors";
import { serviceMessages } from "@/lib/service-messages";
import { ChineseScriptProvider } from "./chinese-script";
import { chineseText, type ChineseScript } from "@/lib/chinese-script";
import { GUEST_BYTES, GUEST_SECONDS } from "@/lib/guest-limits";
import { upload } from "@vercel/blob/client";
import dynamic from "next/dynamic";
import { createLookupCache } from "@/lib/lookup-cache";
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
  Pencil,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  X,
  Download,
  RefreshCw,
  Target,
  Play,
  Captions,
  Users,
} from "lucide-react";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { YouTubePlayer, type YouTubeControls } from "./youtube-player";
import { LessonTitle } from "./lesson-title";
import { Appearance } from "./appearance";
import { usePreferences, useGoalProgress } from "./use-preferences";
import { GoalCard, GoalsView, GoalOnboarding } from "./goals";
import { ListeningLibrary } from "./listening-library";
import { youtubeId } from "@/lib/youtube-url";
import { sample, sampleMeanings, demoLibrary } from "@/lib/sample";
import {
  activeSegment,
  exportBank,
  extension,
  MAX_BYTES,
  MAX_SECONDS,
  wordSchema,
  wordEditSchema,
} from "@/lib/domain";
import { timestamp, cn } from "@/lib/utils";
import { readTranscriptSelection } from "@/lib/transcript-selection";
import { api } from "@/lib/api-client";
import { trackAnalytics } from "@/lib/analytics-client";
import {
  saveMetadata,
  lookupLatency,
  lookupFailure,
} from "@/lib/analytics-metadata";
import { HelpWalkthrough } from "./help-walkthrough";
import { mergeAutomaticLabels } from "@/lib/auto-labels";
import type {
  Bank,
  Features,
  Lesson,
  Library,
  Segment,
  Word,
} from "@/lib/types";

const UsageLabelGenerator = dynamic(() =>
  import("./usage-label-generator").then(
    (module) => module.UsageLabelGenerator,
  ),
);
const CustomLessons = dynamic(
  () => import("./custom-lessons").then((module) => module.CustomLessons),
  { loading: () => <p role="status">Opening lessons…</p> },
);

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

export function Studio({
  features,
  signedIn,
  identity,
  socialPreview = false,
}: {
  features: Features;
  signedIn: boolean;
  identity: string;
  socialPreview?: boolean;
}) {
  const previewSocial = process.env.NODE_ENV === "development" && socialPreview;
  const cloud = features.cloud && signedIn;
  const online = cloud || !!features.guest;
  const [library, setLibrary] = useState<Library>(() =>
    structuredClone(demoLibrary),
  );
  const [loaded, setLoaded] = useState(false);
  const allowance = useDemoUsage(online, loaded);
  const [loadError, setLoadError] = useState("");
  const [view, setView] = useState<
    "learn" | "listen" | "bank" | "review" | "goals" | "custom" | "social"
  >(previewSocial ? "social" : "learn");
  const [lesson, setLesson] = useState<Lesson>(sample);
  const [notice, setNotice] = useState("");
  const [setup, setSetup] = useState(false);
  const [query, setQuery] = useState("");
  const [bank, setBank] = useState("all");
  const [registerFilter, setRegisterFilter] = useState("all");
  const [domainFilter, setDomainFilter] = useState("all");
  const [newBank, setNewBank] = useState(false);
  const [bankName, setBankName] = useState("");
  const [creatingBank, setCreatingBank] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const seekGuard = useRef(createPlaybackSeekGuard());
  useEffect(() => {
    seekGuard.current.reset();
  }, [lesson.id]);
  function receiveTime(time: number) {
    if (seekGuard.current.accept(time)) setSeconds(time);
  }
  const [speed, setSpeed] = useState("1");
  const [showPinyin, setShowPinyin] = useState(true);
  const [follow, setFollow] = useState(true);
  const [mobileView, setMobileView] = useState(false);
  const mobileEntry = useRef<HTMLButtonElement>(null);
  function closeLookup() {
    lookupVersion.current++;
    setLookupBusy(false);
    setSelection(null);
  }
  function exitMobileView() {
    setMobileView(false);
    closeLookup();
    requestAnimationFrame(() => mobileEntry.current?.focus());
  }
  useEffect(() => {
    if (!mobileView) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") exitMobileView();
    };
    window.addEventListener("keydown", escape);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", escape);
    };
  }, [mobileView]);
  const audio = useRef<HTMLAudioElement>(null);
  const youtube = useRef<YouTubeControls>(null);
  const [youtubeOpen, setYoutubeOpen] = useState(false);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [youtubeTitle, setYoutubeTitle] = useState("");
  const [youtubeBusy, setYoutubeBusy] = useState(false);
  const [youtubeError, setYoutubeError] = useState("");
  const transcript = useRef<HTMLDivElement>(null);
  const [lookupAnchor, setLookupAnchor] = useState<LookupAnchor | null>(null);
  const [selection, setSelection] = useState<{
    text: string;
    context: string;
    start: number;
    lessonId: string;
  } | null>(null);
  const [meaning, setMeaning] = useState("");
  const [pronunciation, setPronunciation] = useState("");
  const [usage, setUsage] = useState<VocabularyUsage>({});
  const [saveBank, setSaveBank] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<Word | null>(null);
  const [editDraft, setEditDraft] = useState<
    VocabularyUsage & {
      bankId: string;
      text: string;
      pinyin: string;
      meaning: string;
    }
  >({
    bankId: "",
    text: "",
    pinyin: "",
    meaning: "",
  });
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState("");
  const [lookupError, setLookupError] = useState("");
  const lookupVersion = useRef(0);
  const lookupCache =
    useRef(
      createLookupCache<
        { meaning: string; pinyin: string } & VocabularyUsage
      >(),
    );
  const [uploadOpen, setUploadOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState("");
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
  const [requestedCount, setCount] = useState<number | null>(null);
  const availableCards = library.words.filter(
    (w) => reviewBank === "all" || w.bankId === reviewBank,
  ).length;
  const count = Math.min(requestedCount ?? availableCards, availableCards);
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
  const preferences = usePreferences(cloud, identity, signedIn);
  const script = preferences.preferences.chineseScript;
  const displayChinese = (text: string) => chineseText(text, script);
  const chineseLang = script === "simplified" ? "zh-Hans" : "zh-Hant";
  const goalStats = useGoalProgress(preferences, library.words);
  const guestSessionRequest = useRef<Promise<unknown> | null>(null);
  const guestSessionExpires = useRef(0);
  const observedTranscriptions = useRef(new Set<string>());
  function observeTranscription(item: Lesson) {
    if (
      item.source === "youtube" ||
      item.id === "sample" ||
      !["ready", "failed"].includes(item.status) ||
      observedTranscriptions.current.has(item.id)
    )
      return;
    observedTranscriptions.current.add(item.id);
    trackAnalytics(
      item.status === "ready"
        ? "transcription_completed"
        : "transcription_failed",
    );
  }
  async function ensureGuest() {
    if (cloud || guestSessionExpires.current > Date.now() + 60_000) return;
    if (!guestSessionRequest.current)
      guestSessionRequest.current = api<{ expiresAt: string }>(
        "guest/session",
        {},
      )
        .then((session) => {
          guestSessionExpires.current = Date.parse(session.expiresAt) || 0;
        })
        .finally(() => {
          guestSessionRequest.current = null;
        });
    await guestSessionRequest.current;
  }

  async function load() {
    setLoadError("");
    try {
      if (cloud) setLibrary(await api<Library>("library"));
      else {
        const saved = previewSocial
          ? null
          : localStorage.getItem("convocab-demo-v2");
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
        if (features.guest) {
          try {
            await ensureGuest();
            const lessons = await api<Lesson[]>("guest-library");
            setLibrary((current) => ({ ...current, lessons }));
          } catch (error) {
            setNotice(message(error));
          }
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
    if (loaded && !cloud && !previewSocial) {
      try {
        localStorage.setItem(
          "convocab-demo-v2",
          JSON.stringify({ ...library, lessons: [] }),
        );
      } catch {
        setNotice(
          "Browser storage is full or blocked. Export your word bank before leaving.",
        );
      }
    }
  }, [library, loaded, cloud, previewSocial]);
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(""), 6500);
    return () => clearTimeout(timeout);
  }, [notice]);
  useEffect(() => {
    if (!library.banks.some((item) => item.id === saveBank))
      setSaveBank(library.banks[0]?.id || "");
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
      !online ||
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
          observeTranscription(updated);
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
  }, [online, lesson.id, lesson.status, view]);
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
    youtube.current?.pause();
    setNotice("");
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
    utterance.onerror = (event) => {
      // Starting another pronunciation (or leaving the view) cancels this one.
      // Browsers report that expected interruption through the error callback.
      if (event.error === "interrupted" || event.error === "canceled") return;
      setNotice(
        "Pronunciation audio could not play. Try again or use text review.",
      );
    };
    window.speechSynthesis.speak(utterance);
  }
  function navigate(next: typeof view) {
    if (next === "social" && !signedIn) {
      window.location.assign("/sign-in?redirect_url=%2Flearn");
      return;
    }
    trackAnalytics("workspace_view", next);
    if (next !== "listen") {
      setMobileView(false);
      lookupVersion.current++;
      setSelection(null);
      setLookupBusy(false);
    }
    setView(next);
    if (next !== "listen") audio.current?.pause();
    if (next !== "listen") youtube.current?.pause();
    window.speechSynthesis?.cancel();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  async function openLesson(item: Lesson) {
    try {
      const full =
        online && item.id !== "sample" && item.status === "ready"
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
    seekGuard.current.seek(time);
    if (lesson.source === "youtube") {
      youtube.current?.seek(time);
      setSeconds(time);
      return;
    }
    if (audio.current) {
      audio.current.currentTime = time;
      setSeconds(time);
    }
  }
  async function lookup(
    text: string,
    segment: Pick<Segment, "text" | "start">,
    anchor: LookupAnchor | null = null,
    selectionOffset?: number,
    sourceId?: string,
  ) {
    const lookupStarted = performance.now();
    if (!text.trim() || text.length > 300) {
      setNotice(
        "Select between 1 and 300 characters across consecutive lines.",
      );
      return;
    }
    if (segment.text.length > 1200) {
      setNotice(
        "Select fewer transcript lines so the context stays under 1,200 characters.",
      );
      return;
    }
    const selected = {
      text: text.trim(),
      context: segment.text,
      start: segment.start,
      lessonId: sourceId ?? lesson.id,
    };
    if (preferences.preferences.pauseOnLookup) {
      audio.current?.pause();
      youtube.current?.pause();
    }
    setFollow(false);
    setLookupAnchor(
      anchor
        ? {
            left: anchor.left,
            top: anchor.top,
            width: anchor.width,
            height: anchor.height,
          }
        : null,
    );
    setSelection(selected);
    trackAnalytics("lookup_requested");
    setMeaning("");
    setUsage({});
    setPronunciation("");
    setLookupError("");
    setLookupBusy(false);
    const version = ++lookupVersion.current;
    setPronunciation(
      selectionPinyin(selected.text, segment.text, selectionOffset),
    );
    const cacheKey = JSON.stringify(selected);
    if (!online || !features.lookup) {
      setMeaning(sampleMeanings[selected.text] || "");
      if (sampleMeanings[selected.text])
        trackAnalytics("translation_received", undefined, undefined, {
          delivery: "sample",
          latency: lookupLatency(performance.now() - lookupStarted),
        });
      setLookupError(
        sampleMeanings[selected.text]
          ? ""
          : "Enter a meaning below. Automatic lookup is available when the translation service is connected.",
      );
      return;
    }
    if (allowance.blocked("lookups") && !lookupCache.current.has(cacheKey)) {
      trackAnalytics("limit_reached", "lookup");
      trackAnalytics("lookup_failed", undefined, undefined, {
        failure: "limit",
        latency: lookupLatency(performance.now() - lookupStarted),
      });
      setLookupError(
        allowance.reason("lookups") ||
          "Translation is currently limited. Enter your own meaning.",
      );
      return;
    }
    setLookupBusy(true);
    const delivery = lookupCache.current.cached(cacheKey) ? "cache" : "request";
    try {
      const result = await lookupCache.current.get(cacheKey, async () => {
        await ensureGuest();
        return api<{ meaning: string; pinyin: string } & VocabularyUsage>(
          "lookup",
          selected,
        );
      });
      if (version === lookupVersion.current) {
        trackAnalytics("translation_received", undefined, undefined, {
          delivery,
          latency: lookupLatency(performance.now() - lookupStarted),
        });
        setMeaning(result.meaning);
        setUsage({
          registers: result.registers || [],
          domains: result.domains || [],
        });
      }
    } catch (error) {
      if (version === lookupVersion.current) {
        setLookupError(message(error));
        trackAnalytics("lookup_failed", undefined, undefined, {
          failure: lookupFailure(error),
          latency: lookupLatency(performance.now() - lookupStarted),
        });
      }
    } finally {
      if (version === lookupVersion.current) setLookupBusy(false);
    }
  }
  function capture() {
    if (!transcript.current) return;
    const browserSelection = window.getSelection();
    const selected = readTranscriptSelection(
      transcript.current,
      browserSelection,
      lesson.segments,
    );
    if (selected)
      void lookup(
        selected.text,
        {
          text: selected.context,
          start: selected.start,
        },
        browserSelection?.rangeCount
          ? browserSelection.getRangeAt(0).getBoundingClientRect()
          : null,
        selected.offset,
      );
  }
  async function saveWord(event: FormEvent) {
    event.preventDefault();
    if (!selection || saving) return;
    setSaving(true);
    setLookupError("");
    try {
      const payload = wordSchema.parse({
        ...usage,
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
      setSelection((current) => (current === selection ? null : current));
      trackAnalytics(
        "phrase_saved",
        undefined,
        undefined,
        saveMetadata(
          selection.text,
          selection.lessonId === "sample"
            ? sample
            : library.lessons.find((item) => item.id === selection.lessonId),
        ),
      );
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
  function editWord(word: Word) {
    setEditing(word);
    setEditDraft({
      bankId: word.bankId,
      text: word.text,
      pinyin: word.pinyin,
      meaning: word.meaning,
      registers: word.registers || [],
      domains: word.domains || [],
    });
    setEditError("");
  }
  async function saveEdits(event: FormEvent) {
    event.preventDefault();
    if (!editing || editBusy) return;
    setEditBusy(true);
    setEditError("");
    try {
      const changes = wordEditSchema.parse(editDraft);
      let updated: Word;
      if (cloud)
        updated = await api<Word>(`words/${editing.id}`, changes, "PATCH");
      else {
        if (!library.banks.some((bank) => bank.id === changes.bankId))
          throw new Error("Destination word bank not found.");
        if (
          library.words.some(
            (word) =>
              word.id !== editing.id &&
              word.bankId === changes.bankId &&
              word.text === changes.text &&
              word.meaning === changes.meaning,
          )
        )
          throw new Error(
            "Another entry in this word bank already has that text and translation.",
          );
        updated = { ...editing, ...changes };
      }
      setLibrary((current) => ({
        ...current,
        words: current.words.map((word) =>
          word.id === updated.id ? updated : word,
        ),
      }));
      setCards((current) =>
        current.map((word) => (word.id === updated.id ? updated : word)),
      );
      setEditing(null);
      setNotice(
        updated.bankId !== editing.bankId
          ? `Saved phrase moved to ${library.banks.find((bank) => bank.id === updated.bankId)?.name || "the selected word bank"}.`
          : cloud
            ? "Saved phrase updated."
            : "Saved phrase updated in this browser’s demo word bank.",
      );
    } catch (error) {
      setEditError(message(error));
    } finally {
      setEditBusy(false);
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
      if (cloud || (online && deleteTarget.type === "lesson"))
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
  async function importYoutube(event: FormEvent) {
    event.preventDefault();
    if (youtubeBusy) return;
    setYoutubeError("");
    setYoutubeBusy(true);
    try {
      youtubeId(youtubeUrl.trim());
      await ensureGuest();
      const imported = await api<Lesson>("youtube", {
        url: youtubeUrl.trim(),
        title: youtubeTitle.trim(),
      });
      setLibrary((current) => ({
        ...current,
        lessons: [
          imported,
          ...current.lessons.filter((item) => item.id !== imported.id),
        ],
      }));
      setYoutubeOpen(false);
      setYoutubeUrl("");
      setYoutubeTitle("");
      setLesson(imported);
      setSeconds(0);
      setFollow(true);
      setSelection(null);
      navigate("listen");
    } catch (error) {
      setYoutubeError(message(error));
    } finally {
      setYoutubeBusy(false);
    }
  }
  async function beginUpload(event: FormEvent) {
    event.preventDefault();
    if (!file || uploading) return;
    setUploading(true);
    setUploadError("");
    setUploadProgress(0);
    try {
      if (!cloud && file.size > GUEST_BYTES)
        throw new Error(
          "File too large. Guests can upload up to 10 MB; sign in for 50 MB.",
        );
      if (file.size > MAX_BYTES)
        throw new Error("File too large. Choose audio up to 50 MB.");
      if (!extension(file.name))
        throw new Error("Choose an MP3, WAV, or M4A file.");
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
          "Choose a playable recording no longer than 15 minutes.",
        );
      if (!cloud && duration > GUEST_SECONDS)
        throw new Error(
          "Demo recordings can be up to 5 minutes. Sign in for recordings up to 15 minutes.",
        );
      await ensureGuest();
      const created = await api<Lesson & { uploadPath: string }>("lessons", {
        name: file.name,
        title: uploadTitle.trim() || undefined,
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
      }).catch((error: unknown) => {
        throw new Error(
          blobErrorMessage(error, !cloud) || serviceMessages.uploadUnavailable,
        );
      });
      const started = await api<Lesson>(`lessons/${created.id}/start`, {});
      trackAnalytics("audio_submitted");
      observeTranscription(started);
      setLibrary((current) => ({
        ...current,
        lessons: current.lessons.map((l) =>
          l.id === started.id ? started : l,
        ),
      }));
      setUploadOpen(false);
      setFile(null);
      setUploadTitle("");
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
      observeTranscription(updated);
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
      trackAnalytics("review_answered");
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
    const items = filtered;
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
      (registerFilter === "all" ||
        (registerFilter === "unknown"
          ? !w.registers?.length
          : w.registers?.some((label) => label === registerFilter))) &&
      (domainFilter === "all" ||
        (domainFilter === "unknown"
          ? !w.domains?.length
          : w.domains?.some((label) => label === domainFilter))) &&
      `${w.text} ${displayChinese(w.text)} ${w.pinyin} ${w.meaning} ${usageText(w)}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const current = cards[cardIndex];
  const complete = cards.length > 0 && cardIndex >= cards.length;
  const nav = [
    { id: "learn" as const, label: "Learn", icon: Headphones },
    { id: "bank" as const, label: "Word banks", icon: BookOpen },
    { id: "review" as const, label: "Flashcards", icon: Layers },
    { id: "custom" as const, label: "Lessons", icon: Sparkles },
    { id: "social" as const, label: "Social", icon: Users },
    { id: "goals" as const, label: "My goals", icon: Target },
  ];

  const content = (
    <div className={cn("app-shell", view === "social" && "social-workspace")}>
      {preferences.preferences.backdrop && (
        <div
          className="workspace-backdrop"
          aria-hidden="true"
          style={{
            backgroundImage: `url(${JSON.stringify(preferences.preferences.backdrop.url)})`,
          }}
        />
      )}
      <aside className="sidebar">
        <a href="/" className="brand">
          <span className="brand-mark">文</span>convocab
          <span className="brand-dot">.</span>
        </a>
        <p className="nav-label">YOUR WORKSPACE</p>
        <nav aria-label="Main navigation">
          {nav
            .filter((item) => item.id !== "goals")
            .map((item) => (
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
        <div className="sidebar-progress">
          <GoalCard settings={preferences} stats={goalStats} />
          <button
            className={cn(
              "nav-item sidebar-goals",
              view === "goals" && "active",
            )}
            onClick={() => navigate("goals")}
          >
            <Target size={19} />
            My goals
          </button>
        </div>
      </aside>
      <div className="sidebar-bottom workspace-support">
        <button className="help-button" onClick={() => setSetup(true)}>
          <CircleHelp size={17} /> Help <ChevronRight size={15} />
        </button>
        <div data-analytics-slot />
        <span className="mode-pill sidebar-mode">
          {cloud ? <Cloud size={14} /> : <span className="tiny-dot" />}
          {cloud ? "Cloud workspace" : "Local demo"}
        </span>
      </div>

      <main>
        <header className={cn("topbar", features.auth && "has-sign-in")}>
          <span className="breadcrumb">
            <span className="breadcrumb-parent">Your workspace</span>{" "}
            <ChevronRight size={14} />{" "}
            <strong>
              {view === "learn"
                ? "Learn"
                : view === "listen"
                  ? "Listening studio"
                  : view === "bank"
                    ? "Word banks"
                    : view === "custom"
                      ? "Lessons"
                      : view === "social"
                        ? "Social"
                        : view === "goals"
                          ? "My goals"
                          : "Flashcards"}
            </strong>
          </span>
          <div className="topbar-right">
            <Appearance settings={preferences} />
            <label
              className="language-pill script-control"
              title="Choose Traditional or Simplified Chinese. No translation requests needed."
            >
              <span className="script-language">Mandarin</span>
              <select
                aria-label="Chinese script"
                value={script}
                disabled={!preferences.ready || preferences.saving}
                onChange={async (event) => {
                  const next = event.target.value as ChineseScript;
                  try {
                    await preferences.save({ chineseScript: next });
                  } catch (error) {
                    setNotice(message(error));
                  }
                }}
              >
                <option value="traditional">繁體 · Traditional</option>
                <option value="simplified">简体 · Simplified</option>
              </select>
            </label>
            {features.auth && <AccountControl enabled label="Sign in" />}
          </div>
        </header>
        {cloud && loaded && (
          <GuestWordImport
            identity={identity}
            onImported={({ bank, word }) => {
              setLibrary((current) => ({
                ...current,
                banks: [
                  ...current.banks.filter((item) => item.id !== bank.id),
                  bank,
                ],
                words: [
                  word,
                  ...current.words.filter((item) => item.id !== word.id),
                ],
              }));
            }}
          />
        )}
        <DemoUsage
          signedIn={cloud}
          rows={allowance.rows}
          online={online}
          unavailable={allowance.unavailable}
        />
        <div className="mobile-nav">
          {nav.map((item) => (
            <button
              key={item.id}
              aria-current={
                view === item.id || (view === "listen" && item.id === "learn")
                  ? "page"
                  : undefined
              }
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
              <div className="page-heading">
                <div>
                  <h1>Learn</h1>
                  <p className="subheading">
                    Start with a video or audio file. Keep the words you want to
                    use.
                  </p>
                </div>
              </div>
            )}
            <div
              className={cn(
                "workspace-columns",
                (view === "learn" || view === "listen") && "has-library",
              )}
            >
              <div className="workspace-primary">
                {view === "social" && signedIn && (
                  <Social
                    preview={previewSocial}
                    cloud={cloud}
                    identity={identity}
                    library={library}
                    onLookup={(text, context, offset, messageId) =>
                      void lookup(
                        text,
                        { text: context, start: 0 },
                        null,
                        offset,
                        `social:${messageId}`,
                      )
                    }
                  />
                )}
                {view === "custom" && (
                  <CustomLessons
                    cloud={cloud}
                    online={online}
                    ensureGuest={ensureGuest}
                    blockedReason={allowance.reason("custom-lessons")}
                    canGenerate={
                      features.lookup && !allowance.blocked("custom-lessons")
                    }
                    library={library}
                  />
                )}
                {view === "goals" && (
                  <GoalsView settings={preferences} stats={goalStats} />
                )}
                {view === "learn" && (
                  <>
                    <div className="source-grid learn-sources">
                      <article className="source-card">
                        <div
                          className="source-visual video-visual"
                          aria-hidden="true"
                        >
                          <SourceIllustration kind="video" />
                        </div>
                        <h2>Watch a YouTube video</h2>
                        <Button
                          onClick={() => {
                            setYoutubeError(
                              online
                                ? ""
                                : "Guest imports are not enabled on this installation yet. Sign in to import.",
                            );
                            setYoutubeOpen(true);
                          }}
                        >
                          Import YouTube video <ArrowRight size={16} />
                        </Button>
                        <p>
                          Follow Chinese captions and save useful expressions.
                        </p>
                        <small className="source-detail">
                          <Captions size={14} />
                          Existing Chinese captions required
                        </small>
                      </article>
                      <article className="source-card">
                        <div
                          className="source-visual audio-visual"
                          aria-hidden="true"
                        >
                          <SourceIllustration kind="audio" />
                        </div>
                        <h2>Review your own recording</h2>
                        <Button
                          onClick={() => {
                            setUploadError(
                              online && features.upload
                                ? ""
                                : "Audio uploads are unavailable here. Sign in or try again later.",
                            );
                            setUploadOpen(true);
                          }}
                        >
                          <Upload size={16} />
                          Import audio recording
                        </Button>
                        <p>
                          Turn a lecture or voice note into a transcript you can
                          explore.
                        </p>
                        <small className="source-detail">
                          {cloud
                            ? "MP3, WAV, M4A · up to 15 min · 50 MB"
                            : "MP3, WAV, M4A · demo: 5 min · 10 MB"}
                        </small>
                      </article>
                    </div>
                  </>
                )}

                {view === "listen" && (
                  <>
                    <button
                      className="back-link"
                      onClick={() => navigate("learn")}
                    >
                      <ArrowLeft size={15} />
                      Listening library
                    </button>
                    {!mobileView &&
                      lesson.source === "youtube" &&
                      lesson.status === "ready" && (
                        <button
                          ref={mobileEntry}
                          className="mobile-view-entry button button-primary"
                          onClick={() => {
                            closeLookup();
                            setFollow(true);
                            setMobileView(true);
                          }}
                        >
                          Enter mobile view
                        </button>
                      )}
                    <div className="section-heading lesson-heading">
                      <div>
                        <p className="eyebrow">LISTENING STUDIO</p>
                        <LessonTitle
                          key={lesson.id}
                          title={lesson.title}
                          onSave={
                            online && lesson.id !== "sample"
                              ? async (title) => {
                                  const updated = await api<Lesson>(
                                    `lessons/${lesson.id}`,
                                    { title },
                                    "PATCH",
                                  );
                                  setLesson((current) =>
                                    current.id === updated.id
                                      ? { ...current, title: updated.title }
                                      : current,
                                  );
                                  setLibrary((current) => ({
                                    ...current,
                                    lessons: current.lessons.map((item) =>
                                      item.id === updated.id
                                        ? { ...item, title: updated.title }
                                        : item,
                                    ),
                                  }));
                                }
                              : undefined
                          }
                        />
                      </div>
                      <StudioWordBank
                        key={lesson.id}
                        words={library.words}
                        lessonId={lesson.id}
                      />
                    </div>
                    {lesson.status !== "ready" ? (
                      <div className="processing-panel">
                        {["processing", "submitting"].includes(
                          lesson.status,
                        ) ? (
                          <LoaderCircle className="spin" size={36} />
                        ) : (
                          <FileAudio size={36} />
                        )}
                        <h2>
                          {lesson.source === "youtube"
                            ? lesson.status === "processing"
                              ? "Retrieving Chinese captions…"
                              : "These captions need attention"
                            : lesson.status === "uploading"
                              ? "Your recording is waiting"
                              : lesson.status === "processing"
                                ? "Finding the words in your audio…"
                                : lesson.status === "submitting"
                                  ? "Starting your transcription…"
                                  : "This recording needs attention"}
                        </h2>
                        <p>
                          {lesson.error ||
                            (lesson.source === "youtube"
                              ? "Caption import usually takes less than a minute. If it was interrupted, import this link again."
                              : lesson.status === "uploading"
                                ? "If the upload finished, start transcription below. Otherwise delete this lesson and upload the file again."
                                : "You can leave this page. Processing continues, and its status updates when you return.")}
                        </p>
                        {lesson.status === "uploading" && (
                          <Button onClick={() => void resumeStart()}>
                            Start transcription
                          </Button>
                        )}
                        {lesson.source === "youtube" && (
                          <Button
                            onClick={() => {
                              setYoutubeUrl(
                                `https://www.youtube.com/watch?v=${lesson.youtubeId}`,
                              );
                              setYoutubeTitle(lesson.title);
                              setYoutubeError("");
                              setYoutubeOpen(true);
                            }}
                          >
                            Retry caption import
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          onClick={() => navigate("learn")}
                        >
                          Back to library
                        </Button>
                      </div>
                    ) : (
                      <div
                        className={cn(
                          "studio-grid",
                          mobileView && "studio-mobile-view",
                        )}
                      >
                        {mobileView && (
                          <button
                            autoFocus
                            className="mobile-view-exit"
                            aria-label="Exit mobile view"
                            onClick={exitMobileView}
                          >
                            <X size={22} />
                          </button>
                        )}
                        <section
                          className={cn(
                            "player-panel",
                            lesson.source === "youtube" && "youtube-panel",
                          )}
                        >
                          {lesson.source === "youtube" && lesson.youtubeId ? (
                            <YouTubePlayer
                              key={lesson.id}
                              ref={youtube}
                              videoId={lesson.youtubeId}
                              onTime={receiveTime}
                            />
                          ) : lesson.id !== "sample" ? (
                            <AudioVisualizer key={lesson.id} audioRef={audio} />
                          ) : (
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
                          )}
                          <div className="player-controls">
                            {lesson.source === "youtube" ? (
                              <p className="muted">
                                Use the video controls for playback and speed.
                                Click a transcript timestamp to jump to that
                                phrase.
                              </p>
                            ) : lesson.id === "sample" ? (
                              <>
                                <h3>A conversation at the tea shop</h3>
                                <p className="muted">
                                  This is a text-only sample. Use a speaker
                                  button to hear a line with your device’s
                                  Mandarin voice.
                                </p>
                              </>
                            ) : (
                              <>
                                <audio
                                  key={lesson.id}
                                  ref={audio}
                                  controls
                                  preload="metadata"
                                  src={`/api/media/${lesson.id}`}
                                  onLoadedMetadata={(event) => {
                                    event.currentTarget.playbackRate =
                                      Number(speed);
                                  }}
                                  onTimeUpdate={(event) =>
                                    receiveTime(event.currentTarget.currentTime)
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
                                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map(
                                      (value) => (
                                        <option key={value} value={value}>
                                          {value}×
                                        </option>
                                      ),
                                    )}
                                  </select>
                                </label>
                              </>
                            )}
                            {lesson.id !== "sample" && (
                              <div className="playback-lookup-setting">
                                <label>
                                  <input
                                    type="checkbox"
                                    checked={
                                      preferences.preferences.pauseOnLookup
                                    }
                                    disabled={
                                      !preferences.ready || preferences.saving
                                    }
                                    onChange={async (event) => {
                                      try {
                                        await preferences.save({
                                          pauseOnLookup: event.target.checked,
                                        });
                                      } catch (error) {
                                        setNotice(message(error));
                                      }
                                    }}
                                  />
                                  Pause playback when selecting text
                                </label>
                                <p>
                                  Turn off to keep listening while you translate
                                  and save.
                                </p>
                              </div>
                            )}
                            <div className="listening-tip">
                              <Sparkles size={18} />
                              <p>
                                <strong>Translate and save.</strong>
                                <br />
                                Highlight words across lines, or use a line's
                                lookup button. Your translation stays open while
                                you listen.
                              </p>
                            </div>
                          </div>
                        </section>
                        <section className="transcript-panel">
                          <div className="transcript-header">
                            <h2>
                              Transcript{" "}
                              <span>
                                {script === "simplified" ? "简体" : "繁體"}
                              </span>
                            </h2>
                            <label className="switch-label">
                              <input
                                type="checkbox"
                                checked={showPinyin}
                                onChange={(e) =>
                                  setShowPinyin(e.target.checked)
                                }
                              />
                              Pinyin
                            </label>
                          </div>
                          <div className="transcript-status">
                            <span>
                              {lesson.id === "sample"
                                ? "Sample dialogue"
                                : lesson.source === "youtube"
                                  ? "Imported Chinese captions · may contain errors"
                                  : "Automatic transcript · may contain errors"}
                            </span>
                            {!follow && (
                              <button onClick={() => setFollow(true)}>
                                Follow audio
                              </button>
                            )}
                          </div>
                          {mobileView ? (
                            <MobileTranscript
                              segments={lesson.segments}
                              onSeek={seek}
                              active={active}
                              showPinyin={showPinyin}
                              onShowPinyin={setShowPinyin}
                              follow={follow}
                              onFollow={setFollow}
                              onDismiss={closeLookup}
                              onSelect={(text, segment, anchor, offset) =>
                                void lookup(text, segment, anchor, offset)
                              }
                            />
                          ) : (
                            <div
                              className="transcript-lines"
                              ref={transcript}
                              onMouseUp={capture}
                              onTouchEnd={capture}
                              onWheel={() => setFollow(false)}
                              onTouchMove={() => setFollow(false)}
                            >
                              {lesson.segments.map((segment, index) => (
                                <SeekableTranscriptLine
                                  key={segment.id}
                                  index={index}
                                  onSeek={() => {
                                    if (
                                      lesson.id !== "sample" ||
                                      lesson.source === "youtube"
                                    )
                                      seek(segment.start);
                                  }}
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
                                  <TranscriptCopy
                                    text={segment.text}
                                    pronunciation={transcriptPinyin(
                                      segment.text,
                                    )}
                                    showPinyin={showPinyin}
                                  />
                                  <div className="segment-actions">
                                    <button
                                      aria-label={`Look up line ${index + 1}`}
                                      title="Look up this line"
                                      onClick={(event) =>
                                        void lookup(
                                          segment.text,
                                          segment,
                                          event.currentTarget
                                            .closest(".transcript-line")
                                            ?.querySelector(".segment-text")
                                            ?.getBoundingClientRect() ?? null,
                                        )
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
                                </SeekableTranscriptLine>
                              ))}
                            </div>
                          )}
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
                        <h1>Word banks</h1>
                        <p className="subheading">
                          Manage saved words, translations, and usage labels.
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
                      <Button
                        variant="outline"
                        onClick={() => setNewBank(true)}
                      >
                        <Plus size={16} />
                        New bank
                      </Button>
                      <WordFileImport
                        banks={library.banks}
                        words={library.words}
                        selectedBank={bank}
                        cloud={cloud}
                        identity={identity}
                        onSaved={(word) =>
                          setLibrary((current) => ({
                            ...current,
                            words: [
                              word,
                              ...current.words.filter(
                                (item) => item.id !== word.id,
                              ),
                            ],
                          }))
                        }
                      />
                      <Button
                        variant="ghost"
                        disabled={!filtered.length}
                        onClick={download}
                      >
                        <Download size={16} />
                        Export
                      </Button>
                    </div>
                    <div className="usage-filters">
                      <UsageLabelGenerator
                        identity={identity}
                        words={filtered}
                        enabled={
                          cloud &&
                          features.lookup &&
                          !allowance.blocked("usage-label batches")
                        }
                        onSaved={(words) =>
                          setLibrary((old) => ({
                            ...old,
                            words: old.words.map((word) =>
                              mergeAutomaticLabels(
                                word,
                                words.find((updated) => updated.id === word.id),
                              ),
                            ),
                          }))
                        }
                      />
                      <label>
                        Speech style
                        <select
                          value={registerFilter}
                          onChange={(e) => setRegisterFilter(e.target.value)}
                        >
                          <option value="all">All speech styles</option>
                          <option value="unknown">Unknown / unlabeled</option>
                          {registers.map((key) => (
                            <option key={key} value={key}>
                              {usageNames[key]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Topic
                        <select
                          value={domainFilter}
                          onChange={(e) => setDomainFilter(e.target.value)}
                        >
                          <option value="all">All topics</option>
                          <option value="unknown">Unknown / unlabeled</option>
                          {domains.map((key) => (
                            <option key={key} value={key}>
                              {usageNames[key]}
                            </option>
                          ))}
                        </select>
                      </label>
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
                            : "No saved vocabulary yet"}
                        </h2>
                        <p>
                          {library.words.length
                            ? "Try another search or word bank."
                            : "Explore a transcript and save a phrase. You’ll find its meaning and original context here."}
                        </p>
                      </div>
                    ) : (
                      <div className="word-list">
                        {filtered.map((word) => (
                          <article className="word-row" key={word.id}>
                            <button
                              className="speaker"
                              aria-label={`Pronounce ${displayChinese(word.text)}`}
                              onClick={() => speak(word.text)}
                            >
                              <Volume2 size={19} />
                            </button>
                            <div className="word-main">
                              <small>{word.pinyin}</small>
                              <h3 lang={chineseLang}>
                                {displayChinese(word.text)}
                              </h3>
                              <p className="word-context" lang={chineseLang}>
                                {displayChinese(word.context)}
                              </p>
                            </div>
                            <div className="word-meaning">
                              <p>{word.meaning}</p>
                              <VocabularyUsageTags value={word} />
                              <span className="bank-tag">
                                {
                                  library.banks.find(
                                    (b) => b.id === word.bankId,
                                  )?.name
                                }
                              </span>
                            </div>
                            <div className="word-actions">
                              <button
                                className="icon-button"
                                aria-label={`Edit ${displayChinese(word.text)}`}
                                title="Edit saved phrase"
                                onClick={() => editWord(word)}
                              >
                                <Pencil size={16} />
                              </button>
                              <button
                                className="icon-button"
                                aria-label={`Delete ${displayChinese(word.text)}`}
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
                            </div>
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
                        <p className="eyebrow">
                          A LITTLE PRACTICE GOES A LONG WAY
                        </p>
                        <h1>Flashcards</h1>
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
                        <h2>Practice complete</h2>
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
                              <p className="card-context">
                                {displayChinese(current.context)}
                              </p>
                            </>
                          ) : (
                            <>
                              {promptPinyin && (
                                <p className="card-pinyin">{current.pinyin}</p>
                              )}
                              {promptChars && (
                                <h2 className="card-hanzi" lang={chineseLang}>
                                  {displayChinese(current.text)}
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
                        <h2>Start a review</h2>
                        <Button onClick={() => setReviewSettings(true)}>
                          Choose your cards
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </div>
              {(view === "learn" || view === "listen") && (
                <div className="workspace-library">
                  <ListeningLibrary
                    lessons={library.lessons}
                    activeId={view === "listen" ? lesson.id : undefined}
                    onOpen={(item) => void openLesson(item)}
                    onDelete={(item) =>
                      setDeleteTarget({
                        type: "lesson",
                        id: item.id,
                        title: item.title,
                      })
                    }
                  />
                  {view === "learn" && (
                    <article className="learn-sample">
                      <Sparkles size={20} aria-hidden="true" />
                      <div>
                        <h2>Practice your saved vocabulary</h2>
                        <p>Create a lesson from 5–10 words or phrases.</p>
                      </div>
                      <Button
                        variant="ghost"
                        onClick={() => navigate("custom")}
                      >
                        Create a lesson <ArrowRight size={16} />
                      </Button>
                    </article>
                  )}
                </div>
              )}
            </div>
            {view !== "social" && (
              <footer className="page-footer">
                <div className="footer-brand-row">
                  <span>
                    convocab<span className="brand-dot">.</span>
                  </span>
                  <p>Built around the language you actually hear.</p>
                </div>
                <div className="footer-guide">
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
                <span className="mobile-workspace-mode">
                  {cloud ? "Cloud workspace" : "Local demo"}
                </span>
              </footer>
            )}
          </div>
        )}
      </main>
      {!previewSocial && <GoalOnboarding settings={preferences} />}
      <Dialog
        open={!!editing}
        onOpenChange={(open) => {
          if (!open && !editBusy) setEditing(null);
        }}
        title="Edit saved phrase"
        description="Update this phrase or move it to another word bank."
      >
        <form onSubmit={saveEdits} className="form-stack">
          <label>
            Word bank
            <select
              aria-label="Word bank"
              value={editDraft.bankId}
              onChange={(event) =>
                setEditDraft((draft) => ({
                  ...draft,
                  bankId: event.target.value,
                }))
              }
              required
              disabled={editBusy}
            >
              {library.banks.map((bank) => (
                <option key={bank.id} value={bank.id}>
                  {bank.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Chinese text
            <textarea
              lang="zh"
              value={editDraft.text}
              onChange={(event) =>
                setEditDraft((draft) => ({
                  ...draft,
                  text: event.target.value,
                }))
              }
              required
              maxLength={300}
              disabled={editBusy}
            />
          </label>
          <p className="small muted">
            Edits use the original saved text. Your script preference changes
            how it appears during study.
          </p>
          <label>
            Pinyin
            <input
              value={editDraft.pinyin}
              onChange={(event) =>
                setEditDraft((draft) => ({
                  ...draft,
                  pinyin: event.target.value,
                }))
              }
              required
              maxLength={2000}
              disabled={editBusy}
            />
          </label>
          <label>
            English meaning
            <textarea
              value={editDraft.meaning}
              onChange={(event) =>
                setEditDraft((draft) => ({
                  ...draft,
                  meaning: event.target.value,
                }))
              }
              required
              maxLength={2000}
              disabled={editBusy}
            />
          </label>
          <VocabularyUsageEditor
            value={editDraft}
            disabled={editBusy}
            onChange={(labels) =>
              setEditDraft((draft) => ({ ...draft, ...labels }))
            }
          />
          <div className="small muted">
            Original transcript context
            <p lang={chineseLang}>{displayChinese(editing?.context || "")}</p>
          </div>
          {editError && (
            <p className="inline-error" role="alert">
              {editError}
            </p>
          )}
          <div className="edit-actions">
            <Button
              type="button"
              variant="outline"
              disabled={editBusy}
              onClick={() => setEditing(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={editBusy}>
              {editBusy ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </form>
      </Dialog>
      <LookupPanel
        compact={mobileView}
        identity={identity}
        open={!!selection}
        anchor={lookupAnchor}
        onClose={() => {
          lookupVersion.current++;
          setLookupBusy(false);
          setSelection(null);
        }}
      >
        <form onSubmit={saveWord} className="form-stack">
          {!mobileView && (
            <div className="lookup-copy-fields">
              <div className="selected-phrase">
                <TranscriptCopy
                  text={selection?.text ?? ""}
                  pronunciation={pronunciation}
                />
                <button
                  type="button"
                  className="speaker"
                  aria-label="Hear selected phrase"
                  onClick={() => selection && speak(selection.text)}
                >
                  <Volume2 size={20} />
                </button>
              </div>
              <details className="lookup-pronunciation-editor">
                <summary>Edit pinyin</summary>
                <textarea
                  aria-label="Pinyin"
                  value={pronunciation}
                  onChange={(event) => setPronunciation(event.target.value)}
                  maxLength={2000}
                  rows={2}
                />
              </details>
            </div>
          )}
          <label className="lookup-meaning-field">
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
          {!mobileView && (
            <VocabularyUsageEditor
              value={usage}
              onChange={setUsage}
              disabled={lookupBusy || saving}
            />
          )}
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
          <div className="lookup-save-row">
            <label>
              Save to
              <select
                aria-label="Save to"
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
            <Button
              disabled={
                saving ||
                lookupBusy ||
                !meaning.trim() ||
                !pronunciation.trim() ||
                !saveBank
              }
            >
              {saving ? (
                <LoaderCircle className="spin" size={17} />
              ) : (
                <Plus size={17} />
              )}
              Save phrase
            </Button>
          </div>
          {!mobileView && (
            <p className="small muted lookup-footnote">
              Review the meaning and pinyin before saving.
            </p>
          )}
        </form>
      </LookupPanel>
      <Dialog
        open={newBank}
        onOpenChange={setNewBank}
        title="New word bank"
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
        open={youtubeOpen}
        onOpenChange={(open) => {
          if (!youtubeBusy) setYoutubeOpen(open);
        }}
        title="Import a YouTube video"
        description="Bring existing Chinese captions into your listening library."
      >
        {!cloud && (
          <p className="guest-notice">
            Try up to 3 video imports per day, subject to shared demo
            availability. Transcripts expire with your 24-hour demo session;
            saved words stay only in this browser. Imports may use Supadata, and
            translations use Gemini.
          </p>
        )}
        <form onSubmit={importYoutube} className="form-stack">
          <label>
            YouTube video URL
            <input
              type="url"
              value={youtubeUrl}
              onChange={(event) => setYoutubeUrl(event.target.value)}
              placeholder="https://www.youtube.com/watch?v=…"
              required
              maxLength={500}
              disabled={youtubeBusy}
            />
          </label>
          <label>
            Lesson title (optional)
            <input
              value={youtubeTitle}
              onChange={(event) => setYoutubeTitle(event.target.value)}
              maxLength={180}
              disabled={youtubeBusy}
            />
          </label>
          <p className="small muted">
            Use a public video with Chinese captions. Captions may be uploaded
            by the creator or generated by YouTube. Videos without accessible
            captions cannot be imported.
          </p>
          {allowance.reason("youtube-imports") && (
            <p role="status" className="inline-error">
              {allowance.reason("youtube-imports")}
            </p>
          )}
          {youtubeError && (
            <p className="inline-error" role="alert">
              {youtubeError}
            </p>
          )}
          <Button
            disabled={
              youtubeBusy || !online || allowance.blocked("youtube-imports")
            }
          >
            {youtubeBusy ? (
              <>
                <LoaderCircle className="spin" size={16} />
                Retrieving captions…
              </>
            ) : (
              "Import captions"
            )}
          </Button>
        </form>
      </Dialog>
      <Dialog
        open={uploadOpen}
        onOpenChange={(open) => {
          if (!uploading) setUploadOpen(open);
        }}
        title="Upload your own audio"
        description={
          cloud
            ? "A Mandarin recording up to 15 minutes and 50 MB."
            : "Try one Mandarin recording per day, up to 5 minutes and 10 MB."
        }
      >
        {!cloud && (
          <p className="guest-notice">
            Demo recordings and transcripts expire with your 24-hour demo
            session and are queued for deletion. Saved words stay only in this
            browser. Shared demo availability is limited.
          </p>
        )}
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
          <label>
            Recording title (optional)
            <input
              value={uploadTitle}
              onChange={(event) => setUploadTitle(event.target.value)}
              maxLength={180}
              placeholder={
                file?.name.replace(/\.[^.]+$/, "") || "Defaults to the filename"
              }
              disabled={uploading}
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
          {allowance.reason("uploads") && (
            <p role="status" className="inline-error">
              {allowance.reason("uploads")}
            </p>
          )}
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
          <Button
            disabled={
              uploading ||
              !consent ||
              !file ||
              !online ||
              !features.upload ||
              allowance.blocked("uploads")
            }
          >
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
        title={`Delete ${deleteTarget?.type === "lesson" ? "lesson" : "phrase"}?`}
        description={
          deleteTarget?.type === "lesson"
            ? "This lesson and its stored transcript will be removed. Uploaded audio is also deleted from storage and the speech service; YouTube videos remain on YouTube. Saved vocabulary keeps its text context."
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
              onChange={(e) => {
                setReviewBank(e.target.value);
                setCount(null);
              }}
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
              max={availableCards}
              step={1}
              disabled={!availableCards}
              value={count}
              onChange={(e) =>
                setCount(
                  Math.min(
                    availableCards,
                    Math.max(1, Math.floor(Number(e.target.value))),
                  ),
                )
              }
            />
          </label>
          <div className="button-row" aria-label="Card count presets">
            {[5, 10, 50, 100, "All"].map((preset) => (
              <Button
                key={preset}
                variant="outline"
                disabled={!availableCards}
                onClick={() =>
                  setCount(
                    preset === "All"
                      ? null
                      : Math.min(Number(preset), availableCards),
                  )
                }
              >
                {preset}
              </Button>
            ))}
          </div>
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
        title="Using Convocab"
        description="From listening to remembering, one small step at a time."
        className="help-dialog"
      >
        <HelpWalkthrough cloud={cloud} onDone={() => setSetup(false)} />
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
  return (
    <ChineseScriptProvider script={script}>{content}</ChineseScriptProvider>
  );
}
