import { z } from "zod";

export const themes = [
  {
    id: "studio",
    name: "Studio Red",
    description: "Default · crisp white, ink black, bold red actions",
    colors: ["#d71930", "#17191e", "#ffffff"],
    dark: false,
  },
  {
    id: "white",
    name: "White",
    description: "Pure white, simple gray accents",
    colors: ["#171717", "#f5f5f5", "#ffffff"],
    dark: false,
  },
  {
    id: "black",
    name: "Black",
    description: "True black, neutral surfaces",
    colors: ["#f5f5f5", "#080808", "#111111"],
    dark: true,
  },
  {
    id: "jade",
    name: "Jade",
    description: "Emerald actions, soft botanical surfaces",
    colors: ["#00795e", "#dcebe2", "#fbfefc"],
    dark: false,
  },
  {
    id: "ocean",
    name: "Ocean",
    description: "Clear blue actions, cool white surfaces",
    colors: ["#225de0", "#dce6f6", "#fcfdff"],
    dark: false,
  },
  {
    id: "plum",
    name: "Plum",
    description: "Violet actions, pale lavender surfaces",
    colors: ["#7c3ac6", "#e5dcf1", "#fefcff"],
    dark: false,
  },
  {
    id: "ember",
    name: "Ember",
    description: "Terracotta actions, warm ivory surfaces",
    colors: ["#bd4524", "#f1dfd2", "#fffcfa"],
    dark: false,
  },
  {
    id: "lagoon",
    name: "Lagoon",
    description: "Teal actions, fresh mint surfaces",
    colors: ["#007c78", "#cbe9e1", "#fafffe"],
    dark: false,
  },
  {
    id: "sunflower",
    name: "Sunflower",
    description: "Golden actions, soft cream surfaces",
    colors: ["#9c6b00", "#f1e8bc", "#fffef8"],
    dark: false,
  },
  {
    id: "rose",
    name: "Rose",
    description: "Berry actions, pale rose surfaces",
    colors: ["#bd2464", "#efd9e3", "#fffcfd"],
    dark: false,
  },
  {
    id: "terrace",
    name: "Terrace",
    description: "Olive actions, quiet natural surfaces",
    colors: ["#526e28", "#e1e7cc", "#fdfef9"],
    dark: false,
  },
  {
    id: "paper",
    name: "Paper",
    description: "Warm ink actions, ivory surfaces",
    colors: ["#625949", "#e8e3d9", "#fdfbf7"],
    dark: false,
  },
  {
    id: "midnight",
    name: "Midnight",
    description: "Mint actions, deep navy surfaces",
    colors: ["#55dac0", "#131e28", "#1b2732"],
    dark: true,
  },
  {
    id: "cobalt",
    name: "Cobalt",
    description: "Electric blue actions, dark blue surfaces",
    colors: ["#79adff", "#142136", "#1a2941"],
    dark: true,
  },
  {
    id: "aurora",
    name: "Aurora",
    description: "Violet actions, quiet dusk surfaces",
    colors: ["#c797ff", "#211b2d", "#2a2337"],
    dark: true,
  },
  {
    id: "sienna",
    name: "Sienna",
    description: "Copper actions, cocoa surfaces",
    colors: ["#f2a777", "#271e1b", "#302621"],
    dark: true,
  },
  {
    id: "graphite",
    name: "Graphite",
    description: "Bright silver actions, charcoal surfaces",
    colors: ["#d5d8df", "#202125", "#27292e"],
    dark: true,
  },
] as const;
export type ThemeId = (typeof themes)[number]["id"];
export const periods = ["day", "week", "month"] as const;
export type Period = (typeof periods)[number];
export const goalSchema = z
  .object({
    target: z.number().int().min(1).max(10000),
    period: z.enum(periods),
  })
  .strict();
export type Goal = z.infer<typeof goalSchema>;
export const timeZoneSchema = z
  .string()
  .max(100)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "Choose a valid time zone.");
export const preferencePatchSchema = z
  .object({
    theme: z
      .enum(themes.map((theme) => theme.id) as [ThemeId, ...ThemeId[]])
      .optional(),
    name: z.string().trim().min(1).max(40).optional(),
    goal: goalSchema.optional(),
    timeZone: timeZoneSchema.optional(),
    goalPromptDismissed: z.boolean().optional(),
    pauseOnLookup: z.boolean().optional(),
    chineseScript: z.enum(["traditional", "simplified"]).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "No preferences provided.");
export type PreferencePatch = z.infer<typeof preferencePatchSchema>;
export type Preferences = {
  name: string;
  theme: ThemeId;
  goal: Goal | null;
  timeZone: string;
  goalPromptDismissed: boolean;
  pauseOnLookup: boolean;
  chineseScript: "traditional" | "simplified";
  backdrop: { url: string; width: number; height: number } | null;
  configured: boolean;
};
export const defaultPreferences: Preferences = {
  name: "",
  theme: "studio",
  goal: null,
  timeZone: "UTC",
  goalPromptDismissed: false,
  pauseOnLookup: true,
  chineseScript: "traditional",
  backdrop: null,
  configured: false,
};
export const MAX_BACKDROP_BYTES = 4 * 1024 * 1024;
export const backdropHelp =
  "JPG, PNG or WebP · up to 4 MB · at least 800 × 450 px · at most 6000 px per side and 24 megapixels.";
export function validateBackdropDimensions(width: number, height: number) {
  return (
    width >= 800 &&
    height >= 450 &&
    width <= 6000 &&
    height <= 6000 &&
    width * height <= 24_000_000
  );
}
export function encouragement(goal: Goal) {
  const daily =
    goal.target / (goal.period === "day" ? 1 : goal.period === "week" ? 7 : 30);
  return daily <= 5
    ? "Small steps make a lasting habit. Give each new word a little attention."
    : daily <= 15
      ? "A steady rhythm builds confidence. Make room to revisit yesterday’s words."
      : "An ambitious goal! Spread your practice out and leave time to review. You can adjust your pace anytime.";
}
export function calendarKey(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
export function periodStarts(now: Date, timeZone: string) {
  const day = calendarKey(now, timeZone);
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return {
    day,
    week: date.toISOString().slice(0, 10),
    month: `${day.slice(0, 7)}-01`,
  };
}
export type Progress = { day: number; week: number; month: number };
export function localProgress(
  words: { createdAt: string }[],
  now: Date,
  timeZone: string,
): Progress {
  const starts = periodStarts(now, timeZone);
  const result = { day: 0, week: 0, month: 0 };
  for (const word of words) {
    const date = new Date(word.createdAt);
    if (!Number.isFinite(date.getTime()) || date > now) continue;
    const key = calendarKey(date, timeZone);
    for (const period of periods)
      if (key >= starts[period] && key <= starts.day) result[period]++;
  }
  return result;
}

