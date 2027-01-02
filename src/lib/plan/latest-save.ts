/**
 * Saves of several things that can overlap. When one fails, what's shown goes back to what is really saved, unless she has
 * changed that same thing again since: then the newer save decides.
 */
export function latestSaves<T>() {
  const going = new Map<string, { n: number; kept: T }>();
  let count = 0;
  /** `now` is what was shown before this change. True when it saved. */
  return async (key: string, now: T, next: T, send: () => Promise<unknown>, back: (kept: T) => void): Promise<boolean> => {
    const n = ++count;
    going.set(key, { n, kept: going.has(key) ? going.get(key)!.kept : now });
    const done = (saved: boolean) => {
      const last = going.get(key);
      if (!last) return;
      if (saved) last.kept = next;
      if (last.n !== n) return;
      going.delete(key);
      if (!saved) back(last.kept);
    };
    try {
      await send();
    } catch {
      done(false);
      return false;
    }
    done(true);
    return true;
  };
}
