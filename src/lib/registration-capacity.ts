import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { features } from "./config";
import type { RegistrationStatus } from "./registration-policy";

// Clerk's development limit applies to registered accounts, not login attempts.
// The provider remains authoritative if simultaneous registrations fill a slot.
let cached: { status: RegistrationStatus; until: number } | undefined;
let pending: Promise<RegistrationStatus> | undefined;
export async function registrationCapacity(
  fresh = false,
): Promise<RegistrationStatus> {
  if (!features().auth) return "unavailable";
  if (process.env.CLERK_SECRET_KEY?.startsWith("sk_live_")) return "available";
  if (!process.env.CLERK_SECRET_KEY?.startsWith("sk_test_"))
    return "unavailable";
  if (!fresh && cached && cached.until > Date.now()) return cached.status;
  if (pending) return pending;
  pending = (async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const count = await Promise.race([
        clerkClient().then((client) => client.users.getCount()),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("Capacity timeout")), 3000);
        }),
      ]);
      if (!Number.isInteger(count) || count < 0)
        throw new Error("Invalid count");
      const status = count >= 100 ? "full" : "available";
      cached = { status, until: Date.now() + 10000 };
      return status;
    } catch {
      // Do not offer registration when its availability cannot be verified.
      return "unavailable";
    } finally {
      clearTimeout(timer);
      pending = undefined;
    }
  })();
  return pending;
}
