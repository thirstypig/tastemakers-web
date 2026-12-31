import { AsyncLocalStorage } from "node:async_hooks";

const failures = new AsyncLocalStorage<string[]>();

/** Notes a failed read so `failLoudly` can act on it. The response is passed on untouched. */
export const watchedFetch: typeof fetch = async (input, init) => {
  try {
    const res = await fetch(input, init);
    // 406 is how `.single()` says "no such row": an answer, not a failure.
    if (!res.ok && res.status !== 406) failures.getStore()?.push(`HTTP ${res.status}`);
    return res;
  } catch (err) {
    failures.getStore()?.push(err instanceof Error ? err.message : String(err));
    throw err;
  }
};

/**
 * Throw if any database read inside `fn` failed.
 *
 * The queries here read `data` and ignore `error`, so an unreachable database
 * looks the same as "no rows" and a real restaurant renders as Not Found. Public
 * pages are kept for 30 days (`public-cache.ts`), so one bad minute could keep
 * that page wrong for a month. Throwing makes Next keep the last good copy.
 */
export function failLoudly<A extends unknown[], R>(
  fn: (...args: A) => Promise<R>,
): (...args: A) => Promise<R> {
  return (...args) => {
    const seen: string[] = [];
    return failures.run(seen, async () => {
      const result = await fn(...args);
      if (seen.length > 0) {
        throw new Error(`Database read failed (${seen.length}): ${seen[0]}`);
      }
      return result;
    });
  };
}
