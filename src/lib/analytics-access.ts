import "server-only";
import { auth } from "@clerk/nextjs/server";
import { features } from "./config";

/** Only an explicit, loopback-only development preview may skip Clerk. */
export async function analyticsAccess(
  host: string,
): Promise<200 | 401 | 403 | 503> {
  if (
    process.env.NODE_ENV === "development" &&
    process.env.LOCAL_PREVIEW === "true" &&
    process.env.ANALYTICS_STORAGE !== "mongodb" &&
    /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host)
  )
    return 200;
  const owner = process.env.ANALYTICS_OWNER_USER_ID?.trim();
  if (!owner || !/^user_[a-zA-Z0-9]+$/.test(owner) || !features().auth)
    return 503;
  try {
    const { userId } = await auth();
    if (!userId) return 401;
    return userId === owner ? 200 : 403;
  } catch {
    // A missing middleware/session or unavailable auth must never grant access.
    return 503;
  }
}
