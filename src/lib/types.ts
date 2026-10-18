import type { VocabularyUsage } from "./vocabulary-labels";
export type Segment = {
  id: string;
  start: number;
  end: number;
  text: string;
  pinyin: string;
};
export type Lesson = {
  id: string;
  source?: "youtube";
  youtubeId?: string;
  captionProvider?: "open-source" | "supadata";
  captionLanguage?: string;
  title: string;
  status:
    | "uploading"
    | "submitting"
    | "processing"
    | "ready"
    | "failed"
    | "submission_unknown";
  duration: number;
  segments: Segment[];
  createdAt: string;
  error?: string;
};
export type Bank = { id: string; name: string };
export type Word = VocabularyUsage & {
  id: string;
  bankId: string;
  text: string;
  pinyin: string;
  meaning: string;
  context: string;
  lessonId: string;
  start: number;
  createdAt: string;
};
export type Review = {
  id: string;
  wordId: string;
  correct: boolean;
  createdAt: string;
};
export type Library = {
  banks: Bank[];
  words: Word[];
  lessons: Lesson[];
  reviews: Review[];
};
export type Features = {
  guest?: boolean;
  cloud: boolean;
  auth: boolean;
  upload: boolean;
  lookup: boolean;
};
