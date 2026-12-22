/**
 * How many bytes the strings and what is kept for them may take, about, beyond which
 * the one asked for longest ago goes as well. A drawing keeps what it had for the path
 * data of every step before, so that scaling 200 paths of 2,000 points took 70 MB more
 * with each step, and never gave them back. Three times what a project of 20,000 objects
 * takes, so that no drawing of such a size is read again and again.
 */
export const KEPT_BYTES = 128 * 1024 * 1024;

/** About how many bytes a point of an outline takes, as a list of its two numbers in a list. */
export const POINT_BYTES = 56;

/**
 * Keeps what a function gives for a string, so that the next call with the same string
 * takes it at once: up to `most` strings, beyond which the one asked for longest ago
 * goes. For work that the page and the check do again and again on the same data, such
 * as reading path data, which a move or a turn of an object leaves as it was. Letting
 * only the oldest go, rather than all at once, keeps a drawing of a few more paths than
 * `most` from reading every one of them again each time. Where what is kept is large,
 * `bytesOf` says about how large, so that all of it stays within KEPT_BYTES.
 */
export function kept<T>(
  compute: (key: string) => T,
  most: number,
  bytesOf?: (value: T) => number,
): (key: string) => T {
  const keep = keeper<T>(most, bytesOf);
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
  bytesOf?: (value: T) => number,
): (arg: A) => T {
  const keep = keeper<T>(most, bytesOf);
  return (arg) => keep(keyOf(arg), () => compute(arg));
}

/** The values of up to `most` strings and KEPT_BYTES, the one asked for longest ago going first. */
function keeper<T>(
  most: number,
  bytesOf: (value: T) => number = () => 0,
): (key: string, compute: () => T) => T {
  const values = new Map<
    string,
    { readonly value: T; readonly bytes: number }
  >();
  let held = 0;
  return (key, compute) => {
    const known = values.get(key);
    if (known) {
      // Asked again: the newest now, the last to go.
      values.delete(key);
      values.set(key, known);
      return known.value;
    }
    const value = compute();
    const bytes = key.length + bytesOf(value);
    values.set(key, { value, bytes });
    held += bytes;
    for (const [oldest, entry] of values) {
      // The newest stays, however large it is.
      if ((values.size <= most && held <= KEPT_BYTES) || oldest === key) {
        break;
      }
      values.delete(oldest);
      held -= entry.bytes;
    }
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
