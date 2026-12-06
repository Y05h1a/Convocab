/** App allowances, not guarantees of provider availability. */
export const usagePolicy = {
  lookups: {
    label: "Translations",
    provider: "Gemini",
    daily: 100,
    guest: 30,
    sharedDaily: 600,
    monthly: 12000,
  },
  uploads: {
    label: "Audio uploads",
    provider: "AssemblyAI",
    daily: 3,
    guest: 1,
    sharedDaily: 20,
    monthly: 400,
  },
  "custom-lessons": {
    label: "New lessons",
    provider: "Gemini",
    daily: 3,
    guest: 1,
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
    daily: 5,
    guest: 3,
    sharedDaily: 100,
    monthly: 2000,
  },
  "translation-checks": {
    label: "Translation checks",
    provider: "Gemini",
    daily: 10,
    guest: 3,
    sharedDaily: 100,
    monthly: 2000,
  },
} as const;
export type UsageAction = keyof typeof usagePolicy;
export const guestSharedLimits = {
  uploads: 10,
  youtube: 30,
  lookups: 200,
  sessions: 100,
} as const;
export function supadataMonthlyCap() {
  const value = Number(process.env.SUPADATA_MONTHLY_CAP ?? "100");
  return Number.isSafeInteger(value) && value >= 0 ? value : 100;
}
export type UsageStatus = {
  scope?: "shared";
  monthlyLimit?: number;
  monthlyRemaining?: number;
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

export function allowanceMessage(
  action: string,
  scope: "personal" | "shared" | "monthly",
) {
  const names: Record<string, string> = {
    "translation-checks": "translation checking",
    lookups: "translation",
    uploads: "audio upload",
    "youtube-imports": "video import",
    "custom-lessons": "lesson creation",
    "usage-label batches": "vocabulary suggestion",
    saves: "word saving",
    banks: "word bank creation",
    backdrops: "background upload",
    "guest-uploads": "guest audio upload",
    "guest-youtube": "guest video import",
    "guest-lookups": "guest translation",
  };
  if (action === "guest-sessions")
    return "Today's guest places are full. Try after midnight Pacific, or sign in to an existing account.";
  const name = names[action] || "activity";
  if (scope === "monthly")
    return (
      "Demo-wide monthly " +
      name +
      " limit reached (shared by all users). Resets on the 1st (Pacific time)."
    );
  if (scope === "shared")
    return (
      (action.startsWith("guest-") ? "Shared daily " : "Demo-wide daily ") +
      name +
      (action.startsWith("guest-")
        ? " limit reached (all guests)."
        : " limit reached (shared by all users).") +
      " Resets at midnight Pacific."
    );
  return (
    "Your daily " + name + " allowance is used up. Resets at midnight Pacific."
  );
}

