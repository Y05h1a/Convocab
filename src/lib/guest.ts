import "server-only";
import { auth } from "@clerk/nextjs/server";
import { features } from "./config";
import { HttpError, limited } from "./http";
import { guestFromRequest } from "./guest-token";
import { isGuest } from "./guest-limits";

// Only import, playback and lookup routes opt in. Account routes still use owner().
export async function learningOwner(request: Request) {
  if (!features().cloud)
    throw new HttpError(
      503,
      "Online imports are not configured on this installation. You can still explore the sample transcript.",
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
  const limits = { uploads: [1, 10], youtube: [3, 30], lookups: [10, 200] };
  try {
    await limited(userId, `guest-${action}`, limits[action][0]);
    await limited("guest-shared-budget", `guest-${action}`, limits[action][1]);
  } catch (error) {
    if (error instanceof HttpError && error.status === 429)
      throw new HttpError(
        429,
        `${action === "uploads" ? "AssemblyAI audio" : action === "lookups" ? "Gemini translation" : "YouTube caption"} guest allowance used. Try tomorrow (Pacific time) or study saved material.`,
      );
    throw error;
  }
}
