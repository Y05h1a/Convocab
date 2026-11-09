/** App allowances, not guarantees of provider availability. */
export const usagePolicy = {
  lookups: {
    label: "Translations",
    provider: "Gemini",
    daily: 50,
    guest: 10,
    sharedDaily: 600,
    monthly: 12000,
  },
  uploads: {
    label: "Audio uploads",
    provider: "AssemblyAI",
    daily: 2,
    guest: 1,
    sharedDaily: 20,
    monthly: 400,
  },
  "custom-lessons": {
    label: "New lessons",
    provider: "Gemini",
    daily: 2,
    guest: 0,
    sharedDaily: 20,
    monthly: 400,
  },
  "usage-label batches": {
    label: "Label batches",
    provider: "Gemini",
    daily: 2,
    guest: 0,
    sharedDaily: 20,
    monthly: 400,
  },
  "youtube-imports": {
    label: "Video imports",
    provider: "YouTube captions",
    daily: 3,
    guest: 3,
    sharedDaily: 100,
    monthly: 2000,
  },
} as const;
export type UsageAction = keyof typeof usagePolicy;
export type UsageStatus = {
  action: UsageAction;
  label: string;
  remaining: number;
  limit: number;
  blocked: boolean;
  message?: string;
};
export function usageDay(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
