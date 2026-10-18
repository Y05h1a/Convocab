import { describe, it, expect } from "vitest";
import {
  preferencePatchSchema,
  periodStarts,
  localProgress,
  encouragement,
  validateBackdropDimensions,
} from "../src/lib/preferences";

describe("account preference validation and calendar progress", () => {
  it.each([
    {},
    { theme: "unknown" },
    { userId: "other", theme: "jade" },
    { backdrop: { url: "https://other" } },
    { goal: { target: 0, period: "day" } },
    { goal: { target: 1.5, period: "week" } },
    { goal: { target: 10001, period: "month" } },
    { timeZone: "Not/AZone" },
    { pauseOnLookup: "false" },
    { chineseScript: "pinyin" },
  ])("rejects invalid or protected fields: %j", (patch) => {
    expect(preferencePatchSchema.safeParse(patch).success).toBe(false);
  });
  it("supports weekly goals and a stable account time zone", () => {
    expect(
      preferencePatchSchema.parse({
        goal: { target: 35, period: "week" },
        timeZone: "America/Los_Angeles",
      }),
    ).toEqual({
      goal: { target: 35, period: "week" },
      timeZone: "America/Los_Angeles",
    });
  });
  it.each(["traditional", "simplified"])(
    "accepts the %s display script",
    (chineseScript) => {
      expect(preferencePatchSchema.parse({ chineseScript })).toEqual({
        chineseScript,
      });
    },
  );
  it("accepts the new default theme and a disabled pause preference", () => {
    expect(
      preferencePatchSchema.parse({ theme: "studio", pauseOnLookup: false }),
    ).toEqual({ theme: "studio", pauseOnLookup: false });
  });
  it("uses local calendar boundaries across a year boundary", () => {
    expect(
      periodStarts(new Date("2026-01-01T02:00:00Z"), "America/Los_Angeles"),
    ).toEqual({ day: "2025-12-31", week: "2025-12-29", month: "2025-12-01" });
  });
  it("counts calendar days correctly through the repeated DST hour", () => {
    const words = [
      "2026-11-01T06:59:00Z",
      "2026-11-01T07:00:00Z",
      "2026-11-01T08:30:00Z",
      "2026-11-01T09:30:00Z",
      "2026-10-25T12:00:00Z",
      "invalid",
      "2026-11-02T12:00:00Z",
    ].map((createdAt) => ({ createdAt }));
    expect(
      localProgress(
        words,
        new Date("2026-11-01T12:00:00Z"),
        "America/Los_Angeles",
      ),
    ).toEqual({ day: 3, week: 4, month: 3 });
  });
  it("compares ambition per day rather than raw weekly/monthly totals", () => {
    expect(encouragement({ target: 35, period: "week" })).toBe(
      encouragement({ target: 5, period: "day" }),
    );
    expect(encouragement({ target: 600, period: "month" })).toContain(
      "ambitious",
    );
  });
  it("limits both image edges and total decoded pixels", () => {
    expect(validateBackdropDimensions(800, 450)).toBe(true);
    expect(validateBackdropDimensions(799, 450)).toBe(false);
    expect(validateBackdropDimensions(6000, 4000)).toBe(true);
    expect(validateBackdropDimensions(6000, 4500)).toBe(false);
    expect(validateBackdropDimensions(6001, 450)).toBe(false);
  });
});
