/**
 * Keeps what a function gives for a string, so that the next call with the same string
 * takes it at once: up to `most` strings, then it starts afresh. For work that the page
 * and the check do again and again on the same data, such as reading path data, which
 * a move or a turn of an object leaves as it was.
 */
export function kept<T>(
  compute: (key: string) => T,
  most: number,
): (key: string) => T {
  const values = new Map<string, T>();
  return (key) => {
    if (values.has(key)) {
      return values.get(key) as T;
    }
    if (values.size >= most) {
      values.clear();
    }
    const value = compute(key);
    values.set(key, value);
    return value;
  };
}
