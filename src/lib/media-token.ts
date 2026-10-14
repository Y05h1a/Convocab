import { createHmac, timingSafeEqual } from "node:crypto";
export function mediaToken(id: string, expires: number, secret: string) {
  return createHmac("sha256", secret).update(`${id}:${expires}`).digest("hex");
}
export function validMediaToken(
  id: string,
  expires: number,
  token: string,
  secret: string,
  now = Date.now(),
) {
  if (
    !secret ||
    !Number.isSafeInteger(expires) ||
    expires < now ||
    expires > now + 2 * 3600_000 ||
    !/^[a-f0-9]{64}$/.test(token)
  )
    return false;
  return timingSafeEqual(
    Buffer.from(token, "hex"),
    Buffer.from(mediaToken(id, expires, secret), "hex"),
  );
}
