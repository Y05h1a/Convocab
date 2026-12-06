import { afterEach, expect, it, vi } from "vitest";
import { sameOrigin } from "../src/lib/http";
afterEach(() => vi.unstubAllEnvs());
it("accepts only the current deployment and branch origins in Preview", () => {
  vi.stubEnv("APP_URL", "https://live.example.com");
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_URL", "convocab-build.vercel.app");
  vi.stubEnv("VERCEL_BRANCH_URL", "convocab-social.vercel.app");
  for (const origin of [
    "https://convocab-build.vercel.app",
    "https://convocab-social.vercel.app",
  ]) {
    expect(() =>
      sameOrigin(new Request(`${origin}/api/social`, { headers: { origin } })),
    ).not.toThrow();
  }
  for (const origin of [
    "https://live.example.com",
    "https://other.vercel.app",
    "https://convocab-social.vercel.app.evil.test",
  ]) {
    expect(() =>
      sameOrigin(
        new Request("https://convocab-build.vercel.app/api/social", {
          headers: { origin },
        }),
      ),
    ).toThrow();
  }
});
it("keeps production restricted to APP_URL", () => {
  vi.stubEnv("APP_URL", "https://live.example.com");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("VERCEL_URL", "convocab-build.vercel.app");
  expect(() =>
    sameOrigin(
      new Request("https://live.example.com/api/social", {
        headers: { origin: "https://live.example.com" },
      }),
    ),
  ).not.toThrow();
  expect(() =>
    sameOrigin(
      new Request("https://live.example.com/api/social", {
        headers: { origin: "https://convocab-build.vercel.app" },
      }),
    ),
  ).toThrow();
});

