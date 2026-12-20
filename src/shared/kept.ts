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
  const keep = keeper<T>(most);
  return (key) => keep(key, () => compute(key));
}

/**
 * Keeps what a function gives for a thing by a string that says all that it depends
 * on, as kept does for a string: for a copy of the thing, such as an object of a
 * document that came to a worker as a copy, which the same string tells is the same.
 */
export function keptBy<A, T>(
  keyOf: (arg: A) => string,
  compute: (arg: A) => T,
  most: number,
): (arg: A) => T {
  const keep = keeper<T>(most);
  return (arg) => keep(keyOf(arg), () => compute(arg));
}

/** The values of up to `most` strings, the one asked for longest ago going first. */
function keeper<T>(most: number): (key: string, compute: () => T) => T {
  const values = new Map<string, T>();
  return (key, compute) => {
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
    const value = compute();
    values.set(key, value);
    return value;
  };
}

/**
 * A value as a string that tells it apart from any other value of its shape, as a key
 * of what was worked out from it: as JSON, with -0 apart from 0.
 */
export function contentKey(value: unknown): string {
  return JSON.stringify(value, (_, each: unknown) =>
    Object.is(each, -0) ? "-0" : each,
  );
}

/** The contentKey of each object, worked out once for it: an object is never changed, only replaced. */
const objectKeys = new WeakMap<object, string>();

/**
 * The contentKey of an object, such as an object of a document, kept with it: the check
 * keys what it keeps of an object by it several times, and a map tells a string that it
 * met before at once, where a new one of the same text is read again.
 */
export function objectKey(value: object): string {
  let key = objectKeys.get(value);
  if (key === undefined) {
    key = contentKey(value);
    objectKeys.set(value, key);
  }
  return key;
}
