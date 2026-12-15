/**
 * Keeps what a function gives for a string, so that the next call with the same string
 * takes it at once: up to `most` strings, beyond which the one asked for longest ago
 * goes. For work that the page and the check do again and again on the same data, such
 * as reading path data, which a move or a turn of an object leaves as it was. Letting
 * only the oldest go, rather than all at once, keeps a drawing of a few more paths than
 * `most` from reading every one of them again each time.
 */
export function kept<T>(
  compute: (key: string) => T,
  most: number,
): (key: string) => T {
  const values = new Map<string, T>();
  return (key) => {
    if (values.has(key)) {
      const value = values.get(key) as T;
      // Asked again: the newest now, the last to go.
      values.delete(key);
      values.set(key, value);
      return value;
    }
    if (values.size >= most) {
      values.delete(values.keys().next().value as string);
    }
    const value = compute(key);
    values.set(key, value);
    return value;
  };
}
