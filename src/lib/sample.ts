import type { Lesson, Library } from "./types";
export const sample: Lesson = {
  id: "sample",
  title: "A little tea, a little conversation",
  status: "ready",
  duration: 29,
  createdAt: "2026-10-09T00:00:00.000Z",
  segments: [
    {
      id: "s1",
      start: 0,
      end: 5,
      text: "你好，我想點一杯茶。",
      pinyin: "nǐ hǎo, wǒ xiǎng diǎn yì bēi chá.",
    },
    {
      id: "s2",
      start: 5,
      end: 10,
      text: "你喜歡喝熱的還是冰的？",
      pinyin: "nǐ xǐ huān hē rè de hái shì bīng de?",
    },
    {
      id: "s3",
      start: 10,
      end: 15,
      text: "冰的，謝謝。可以少一點糖嗎？",
      pinyin: "bīng de, xiè xie. kě yǐ shǎo yì diǎn táng ma?",
    },
    {
      id: "s4",
      start: 15,
      end: 20,
      text: "當然可以！你要不要試試烏龍茶？",
      pinyin: "dāng rán kě yǐ! nǐ yào bu yào shì shi wū lóng chá?",
    },
    {
      id: "s5",
      start: 20,
      end: 25,
      text: "聽起來不錯。這樣一共多少錢？",
      pinyin: "tīng qǐ lái bú cuò. zhè yàng yí gòng duō shǎo qián?",
    },
    {
      id: "s6",
      start: 25,
      end: 29,
      text: "一共五十元。請稍等一下。",
      pinyin: "yí gòng wǔ shí yuán. qǐng shāo děng yí xià.",
    },
  ],
};
export const sampleMeanings: Record<string, string> = {
  你好: "Hello",
  一杯茶: "A cup of tea",
  少一點糖: "A little less sugar",
  烏龍茶: "Oolong tea",
  聽起來不錯: "That sounds good",
  多少錢: "How much does it cost?",
  "你好，我想點一杯茶。": "Hello, I would like to order a cup of tea.",
  "你喜歡喝熱的還是冰的？": "Would you like it hot or iced?",
  "冰的，謝謝。可以少一點糖嗎？":
    "Iced, thank you. Could you make it a little less sweet?",
  "當然可以！你要不要試試烏龍茶？":
    "Of course! Would you like to try some oolong tea?",
  "聽起來不錯。這樣一共多少錢？":
    "That sounds good. How much is it altogether?",
  "一共五十元。請稍等一下。": "Fifty dollars altogether. Please wait a moment.",
};
export const demoLibrary: Library = {
  banks: [{ id: "everyday", name: "Everyday Mandarin" }],
  lessons: [],
  reviews: [],
  words: [],
};
