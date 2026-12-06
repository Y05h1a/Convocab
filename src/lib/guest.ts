import "server-only";
import { auth } from "@clerk/nextjs/server";
import { features } from "./config";
import {
  allowanceMessage,
  guestSharedLimits,
  usagePolicy,
} from "./usage-policy";
import { HttpError, limited } from "./http";
import { guestFromRequest } from "./guest-token";
import { isGuest } from "./guest-limits";

// Only import, playback and lookup routes opt in. Account routes still use owner().
export async function learningOwner(request: Request) {
  if (!features().cloud)
    throw new HttpError(
      503,
      "Online learning is temporarily unavailable. Please try again later.",
    );
  const { userId } = await auth();
  if (userId) return userId;
  const guest = features().guest ? guestFromRequest(request) : null;
  if (!guest)
    throw new HttpError(
      401,
      "Your demo session has expired. Refresh the page to start again, or sign in to keep your learning.",
    );
  return guest;
}
export async function guestLimited(
  userId: string,
  action: "uploads" | "youtube" | "lookups",
) {
  if (!isGuest(userId)) return;
  const limits = {
    uploads: [usagePolicy.uploads.guest, guestSharedLimits.uploads],
    youtube: [usagePolicy["youtube-imports"].guest, guestSharedLimits.youtube],
    lookups: [usagePolicy.lookups.guest, guestSharedLimits.lookups],
  };
  for (const [subject, cap, scope] of [
    [userId, limits[action][0], "personal"],
    ["guest-shared-budget", limits[action][1], "shared"],
  ] as const) {
    try {
      await limited(subject, "guest-" + action, cap);
    } catch (error) {
      if (error instanceof HttpError && error.status === 429)
        throw new HttpError(429, allowanceMessage("guest-" + action, scope));
      throw error;
    }
  }
}

