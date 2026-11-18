import "server-only";

/** Call only with the user ID resolved by server-side authentication. */
export function isAdmin(userId: string) {
  const owner = process.env.ANALYTICS_OWNER_USER_ID?.trim();
  return !!owner && /^user_[a-zA-Z0-9]+$/.test(owner) && userId === owner;
}
