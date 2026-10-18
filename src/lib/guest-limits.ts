export const GUEST_SECONDS = 5 * 60;
export const GUEST_BYTES = 10 * 1024 * 1024;
export const GUEST_LIFETIME = 24 * 60 * 60 * 1000;
export function isGuest(userId: string) {
  return userId.startsWith("guest-");
}
export function guestExpiry(userId: string): Date | undefined {
  if (!isGuest(userId)) return undefined;
  const value = Number(userId.split("-").at(-1));
  return Number.isSafeInteger(value) && value > 0 ? new Date(value) : undefined;
}
