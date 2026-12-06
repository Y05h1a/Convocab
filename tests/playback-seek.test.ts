import { describe, expect, it } from "vitest";
import { createPlaybackSeekGuard } from "../src/lib/playback-seek";

describe("seek clock synchronization", () => {
  it("rejects stale time samples until a forward or backward seek arrives", () => {
    const clock = createPlaybackSeekGuard();
    clock.seek(20, 0);
    expect(clock.accept(3, 250)).toBe(false);
    expect(clock.accept(19.9, 500)).toBe(false);
    expect(clock.accept(20, 750)).toBe(true);
    expect(clock.accept(22, 1000)).toBe(true);
    clock.seek(5, 1100);
    expect(clock.accept(22, 1200)).toBe(false);
    expect(clock.accept(5.2, 1400)).toBe(true);
  });
  it("honors the most recent click and recovers from failed seeks", () => {
    const clock = createPlaybackSeekGuard();
    clock.seek(10, 0);
    clock.seek(25, 100);
    expect(clock.accept(10, 500)).toBe(false);
    expect(clock.accept(10, 5100)).toBe(true);
    clock.seek(30, 5200);
    clock.reset();
    expect(clock.accept(0, 5300)).toBe(true);
    expect(clock.accept(NaN)).toBe(false);
  });
});

