import { afterEach, beforeEach, expect, it, vi } from "vitest";
const session = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: session.auth }));
import { analyticsAccess } from "../src/lib/analytics-access";

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("LOCAL_PREVIEW", "false");
  vi.stubEnv("ANALYTICS_STORAGE", "mongodb");
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "configured");
  vi.stubEnv("CLERK_SECRET_KEY", "configured");
  vi.stubEnv("ANALYTICS_OWNER_USER_ID", "user_owner");
  vi.stubEnv("ANALYTICS_ADMIN_TOKEN", "legacy-token-no-longer-authorizes");
  session.auth.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

it("allows only the configured Clerk identity", async () => {
  session.auth.mockResolvedValue({ userId: "user_owner" });
  expect(await analyticsAccess("convocab.example")).toBe(200);
  session.auth.mockResolvedValue({ userId: "user_other" });
  expect(await analyticsAccess("convocab.example")).toBe(403);
  session.auth.mockResolvedValue({ userId: null });
  expect(await analyticsAccess("convocab.example")).toBe(401);
  expect(await analyticsAccess("localhost:3003")).toBe(401);
});
it("fails closed for missing/invalid configuration and auth errors", async () => {
  session.auth.mockResolvedValue({ userId: "user_owner" });
  for (const owner of ["", "test_user", "user_one,user_two"]) {
    vi.stubEnv("ANALYTICS_OWNER_USER_ID", owner);
    expect(await analyticsAccess("localhost:3003")).toBe(503);
  }
  vi.stubEnv("ANALYTICS_OWNER_USER_ID", "user_owner");
  session.auth.mockRejectedValue(new Error("Auth unavailable"));
  expect(await analyticsAccess("convocab.example")).toBe(503);
  vi.stubEnv("LOCAL_PREVIEW", "true");
  expect(await analyticsAccess("localhost:3003")).toBe(503);
  vi.stubEnv("LOCAL_PREVIEW", "false");
  vi.stubEnv("CLERK_SECRET_KEY", "");
  expect(await analyticsAccess("convocab.example")).toBe(503);
});
it("permits the development preview only explicitly, on loopback and local storage", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("LOCAL_PREVIEW", "true");
  vi.stubEnv("ANALYTICS_STORAGE", "");
  for (const host of ["localhost:3003", "127.0.0.1:3003", "[::1]:3003"])
    expect(await analyticsAccess(host)).toBe(200);
  expect(await analyticsAccess("localhost.evil.test")).toBe(503);
  expect(await analyticsAccess("public.example")).toBe(503);
  vi.stubEnv("ANALYTICS_STORAGE", "mongodb");
  expect(await analyticsAccess("localhost:3003")).toBe(503);
  expect(session.auth).not.toHaveBeenCalled();
});
