/**
 * A document or a chat as one text of JSON, with its data URLs beside it, as a project
 * that opens goes from the thread that read it to the main process and on to the window.
 * Each of these ways copied every object of a drawing of 10,000 paths, and the bridge
 * into the page once more, and each copied the pictures, megabytes each, as often as the
 * chat showed them: a text of JSON goes as it is and is made objects again several times
 * as fast, and each data URL goes once.
 */

/** The fewest characters of a data URL that goes beside the JSON. */
export const BESIDE_LEAST = 4096;

/** A value as its JSON, and the data URLs that the JSON leaves empty. */
export interface AsJson<Beside = string> {
  readonly json: string;
  /** The data URLs, each once. */
  readonly beside: readonly Beside[];
  /** Where each stands in the value: the keys that lead to it, and which it is. */
  readonly places: readonly (readonly [keys: readonly string[], at: number])[];
}

type Holder = Record<string, unknown>;

/** A value that JSON can say, such as the document of a project file, as its JSON. */
export function asJson(value: object): AsJson {
  const beside: string[] = [];
  const known = new Map<string, number>();
  const places: [string[], number][] = [];
  /** The value without its long data URLs: itself where it holds none. */
  const lean = (holder: Holder, keys: readonly string[]): Holder => {
    let copy: Holder | null = null;
    for (const key of Object.keys(holder)) {
      const each = holder[key];
      let now = each;
      if (typeof each === "string") {
        if (each.length >= BESIDE_LEAST && each.startsWith("data:")) {
          let at = known.get(each);
          if (at === undefined) {
            at = beside.push(each) - 1;
            known.set(each, at);
          }
          places.push([[...keys, key], at]);
          now = "";
        }
      } else if (typeof each === "object" && each !== null) {
        now = lean(each as Holder, [...keys, key]);
      }
      if (now !== each) {
        copy ??= (
          Array.isArray(holder) ? [...holder] : { ...holder }
        ) as Holder;
        copy[key] = now;
      }
    }
    return copy ?? holder;
  };
  const json = JSON.stringify(lean(value as Holder, []));
  return { json, beside, places };
}

/** The value of its JSON, with its data URLs in their places, the same text wherever one stands. */
export function fromJson<Value>({ json, beside, places }: AsJson): Value {
  const value = JSON.parse(json) as Holder;
  for (const [keys, at] of places) {
    let holder = value;
    for (const key of keys.slice(0, -1)) {
      holder = holder[key] as Holder;
    }
    holder[keys.at(-1) as string] = beside[at];
  }
  return value as Value;
}

/** The same with its data URLs as bytes, which a thread hands over rather than copies. */
export function inBytes(value: AsJson): AsJson<Uint8Array> {
  const encoder = new TextEncoder();
  return { ...value, beside: value.beside.map((url) => encoder.encode(url)) };
}

/** What inBytes made of a value, with its data URLs as texts again. */
export function inTexts(value: AsJson<Uint8Array>): AsJson {
  const decoder = new TextDecoder();
  return { ...value, beside: value.beside.map((url) => decoder.decode(url)) };
}
