// Ignore old clock samples while the player catches up with an explicit seek.
// Expire the guard so a failed seek cannot freeze the transcript indefinitely.
export function createPlaybackSeekGuard() {
  let pending: { target: number; deadline: number } | null = null;
  return {
    seek(target: number, now = Date.now()) {
      pending = { target, deadline: now + 5000 };
    },
    accept(time: number, now = Date.now()) {
      if (!Number.isFinite(time)) return false;
      if (pending && now < pending.deadline) {
        if (time < pending.target || time > pending.target + 1) return false;
      }
      pending = null;
      return true;
    },
    reset() {
      pending = null;
    },
  };
}

