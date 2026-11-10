/** Per-workspace memory only; never persists private selections between accounts. */
export function createLookupCache<T>(capacity = 100, ttlMs = 15 * 60_000) {
  const values = new Map<string, { value: T; expires: number }>();
  const pending = new Map<string, Promise<T>>();
  const peek = (key: string) => {
    const entry = values.get(key);
    if (!entry) return undefined;
    if (entry.expires <= Date.now()) {
      values.delete(key);
      return undefined;
    }
    return entry.value;
  };
  return {
    cached: (key: string) => peek(key) !== undefined,
    has: (key: string) => peek(key) !== undefined || pending.has(key),
    get(key: string, load: () => Promise<T>): Promise<T> {
      const cached = peek(key);
      if (cached !== undefined) return Promise.resolve(cached);
      const existing = pending.get(key);
      if (existing) return existing;
      const request = Promise.resolve()
        .then(load)
        .then((value) => {
          if (values.size >= capacity)
            values.delete(values.keys().next().value!);
          values.set(key, { value, expires: Date.now() + ttlMs });
          return value;
        })
        .finally(() => pending.delete(key));
      pending.set(key, request);
      return request;
    },
  };
}
