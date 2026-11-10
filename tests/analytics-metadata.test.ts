import { expect, it } from "vitest";
import {
  saveMetadata,
  lookupFailure,
  lookupLatency,
} from "../src/lib/analytics-metadata";
import { analyticsEventSchema } from "../src/lib/analytics-schema";
it("reduces private selections to coarse categories", () => {
  expect(saveMetadata("每 天", { id: "sample" })).toEqual({
    source: "sample",
    selectionLength: "1–4",
  });
  expect(
    saveMetadata("一二三四五", { id: "private", source: "youtube" }),
  ).toEqual({ source: "youtube", selectionLength: "5–15" });
  expect(saveMetadata("一".repeat(16), { id: "private" })).toEqual({
    source: "audio",
    selectionLength: "16+",
  });
});
it("classifies timing and failures without retaining messages", () => {
  expect([999, 1000, 3000, 10000].map(lookupLatency)).toEqual([
    "under 1s",
    "1–3s",
    "3–10s",
    "10s+",
  ]);
  expect(lookupFailure({ status: 429 })).toBe("limit");
  expect(lookupFailure({ status: 401 })).toBe("session");
  expect(lookupFailure({ status: 503 })).toBe("service");
  expect(lookupFailure(new TypeError("private URL"))).toBe("network");
});
it("requires consent IDs and event-appropriate metadata and rejects private fields", () => {
  const base = {
    eventId: crypto.randomUUID(),
    page: "/learn",
    name: "phrase_saved",
    source: "sample",
    selectionLength: "1–4",
  };
  expect(analyticsEventSchema.safeParse(base).success).toBe(false);
  const linked = {
    ...base,
    visitorId: crypto.randomUUID(),
    sessionId: crypto.randomUUID(),
  };
  expect(analyticsEventSchema.safeParse(linked).success).toBe(true);
  for (const extra of [
    { source: "private filename" },
    { text: "私密" },
    { latency: "1–3s" },
    { failure: "service" },
    { funnelStep: 6 },
  ])
    expect(
      analyticsEventSchema.safeParse({ ...linked, ...extra }).success,
    ).toBe(false);
  expect(
    analyticsEventSchema.safeParse({
      eventId: base.eventId,
      page: "/",
      name: "page_view",
      funnelStep: 1,
    }).success,
  ).toBe(false);
});
