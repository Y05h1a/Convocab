import "server-only";
import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import { GUEST_LIFETIME, guestExpiry } from "./guest-limits";
export const GUEST_COOKIE = "convocab-guest";
function signature(id: string, secret: string) {
  return createHmac("sha256", secret)
    .update(`guest-session:${id}`)
    .digest("hex");
}
export function createGuestToken(secret: string, now = Date.now()) {
  if (secret.length < 32)
    throw new Error("Guest sessions need a signing secret.");
  const id = `guest-${randomUUID()}-${now + GUEST_LIFETIME}`;
  return `${id}.${signature(id, secret)}`;
}
export function readGuestToken(
  token: string,
  secret: string,
  now = Date.now(),
) {
  if (secret.length < 32 || token.length > 160) return null;
  const [id, mac, extra] = token.split(".");
  if (
    extra ||
    !/^guest-[0-9a-f-]{36}-\d{13}$/.test(id || "") ||
    !/^[0-9a-f]{64}$/.test(mac || "")
  )
    return null;
  const expires = guestExpiry(id)?.getTime() || 0;
  if (expires <= now || expires > now + GUEST_LIFETIME) return null;
  return timingSafeEqual(
    Buffer.from(mac, "hex"),
    Buffer.from(signature(id, secret), "hex"),
  )
    ? id
    : null;
}
export function guestFromRequest(request: Request) {
  const token =
    request.headers
      .get("cookie")
      ?.split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${GUEST_COOKIE}=`))
      ?.slice(GUEST_COOKIE.length + 1) || "";
  return readGuestToken(token, process.env.MEDIA_SIGNING_SECRET || "");
}
