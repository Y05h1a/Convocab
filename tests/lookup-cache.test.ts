import { afterEach, expect, it, vi } from "vitest";
import { createLookupCache } from "../src/lib/lookup-cache";
afterEach(() => vi.useRealTimers());
it("shares pending calls and reuses a successful selection without another request", async () => {
  const cache = createLookupCache<string>();
  const load = vi.fn(async () => "tea");
  expect(
    await Promise.all([
      cache.get("lesson/context/茶", load),
      cache.get("lesson/context/茶", load),
    ]),
  ).toEqual(["tea", "tea"]);
  expect(await cache.get("lesson/context/茶", load)).toBe("tea");
  expect(load).toHaveBeenCalledTimes(1);
  await cache.get("different-context/茶", load);
  expect(load).toHaveBeenCalledTimes(2);
});
it("does not cache failures or share data between workspace instances", async () => {
  const cache = createLookupCache<string>();
  const load = vi
    .fn()
    .mockRejectedValueOnce(new Error("quota"))
    .mockResolvedValue("tea");
  await expect(cache.get("key", load)).rejects.toThrow("quota");
  expect(cache.has("key")).toBe(false);
  expect(await cache.get("key", load)).toBe("tea");
  expect(createLookupCache<string>().has("key")).toBe(false);
});
it("bounds memory and expires old meanings", async () => {
  vi.useFakeTimers();
  const cache = createLookupCache<string>(2, 1000);
  for (const key of ["a", "b", "c"]) await cache.get(key, async () => key);
  expect(cache.has("a")).toBe(false);
  expect(cache.has("b")).toBe(true);
  vi.advanceTimersByTime(1000);
  expect(cache.has("b")).toBe(false);
});
