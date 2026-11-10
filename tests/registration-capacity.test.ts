import { beforeEach, afterEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ count: vi.fn(), auth: true }));
vi.mock("@clerk/nextjs/server", () => ({
  clerkClient: async () => ({ users: { getCount: mock.count } }),
}));
vi.mock("../src/lib/config", () => ({ features: () => ({ auth: mock.auth }) }));
beforeEach(() => {
  vi.resetModules();
  mock.count.mockReset();
  mock.auth = true;
  vi.stubEnv("CLERK_SECRET_KEY", "sk_test_fixture");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});
it("stops offering new registrations at 100, and rechecks on signup page entry", async () => {
  mock.count.mockResolvedValueOnce(99).mockResolvedValueOnce(100);
  const { registrationCapacity } =
    await import("../src/lib/registration-capacity");
  expect(await registrationCapacity()).toBe("available");
  expect(await registrationCapacity()).toBe("available");
  expect(mock.count).toHaveBeenCalledTimes(1);
  expect(await registrationCapacity(true)).toBe("full");
});
it("fails closed on count errors without exposing the error", async () => {
  mock.count.mockRejectedValue(new Error("secret backend information"));
  const { registrationCapacity } =
    await import("../src/lib/registration-capacity");
  expect(await registrationCapacity()).toBe("unavailable");
});
it("avoids provider access for local previews and does not apply the dev cap to live instances", async () => {
  const { registrationCapacity } =
    await import("../src/lib/registration-capacity");
  mock.auth = false;
  expect(await registrationCapacity()).toBe("unavailable");
  mock.auth = true;
  vi.stubEnv("CLERK_SECRET_KEY", "sk_live_fixture");
  expect(await registrationCapacity()).toBe("available");
  expect(mock.count).not.toHaveBeenCalled();
});
it("bounds capacity checks so stalled Clerk requests do not hold the page indefinitely", async () => {
  vi.useFakeTimers();
  mock.count.mockReturnValue(new Promise(() => {}));
  const { registrationCapacity } =
    await import("../src/lib/registration-capacity");
  const result = registrationCapacity();
  await vi.advanceTimersByTimeAsync(3000);
  expect(await result).toBe("unavailable");
});
