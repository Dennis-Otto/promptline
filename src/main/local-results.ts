/**
 * How a job came out, said in the chat, which needs no agent where the words are plain:
 * "Ist gut geworden", "Gravur zu dunkel" or "Nicht durch" right after a file ran, and
 * "Beim nächsten Mal so" for the values suggested then. Plain functions, so that the
 * tests run them without the chat.
 */
import { type Locale, textOf } from "../shared/i18n.ts";
import { valuesText, type WorkValues } from "../shared/orders/job-values.ts";
import type { OrderHere } from "../shared/orders/page.ts";
import type { Verdict } from "../shared/results/result.ts";
import type { ToldWork } from "../shared/results/tried.ts";
import { changeText, resultText, whyText } from "../shared/results/words.ts";
import type { LocalRequest } from "./local-turn.ts";
import { asksOnly, MOST_WORDS, wordsOf } from "./local-words.ts";
import { type ResultEntry, suggestionIn } from "./mcp/result-entry.ts";

/** What a message may have round its words, which says nothing of its own. */
const ROUND = new Set(
  "ist sind war waren wurde das die der es sie dabei leider noch etwas ein bisschen wenig viel mir geworden geraten rausgekommen the that this it is are was were came turned out bit little unfortunately a".split(
    " ",
  ),
);

/** What of the job a message speaks of. */
const WORKS: Readonly<Record<string, ToldWork>> = {
  gravur: "engrave",
  gravierung: "engrave",
  engraving: "engrave",
  schnitt: "cut",
  cut: "cut",
  druck: "print",
  print: "print",
};

/** What says how it came out, as its words in their order; `of` where that alone says of what. */
const SAID: readonly {
  readonly words: string;
  readonly verdict: Verdict;
  readonly of?: ToldWork;
}[] = [
  { words: "zu hell", verdict: "weak" },
  { words: "too light", verdict: "weak" },
  { words: "zu blass", verdict: "weak" },
  { words: "too pale", verdict: "weak" },
  { words: "zu schwach", verdict: "weak" },
  { words: "too faint", verdict: "weak" },
  { words: "zu dunkel", verdict: "strong" },
  { words: "too dark", verdict: "strong" },
  { words: "zu stark", verdict: "strong" },
  { words: "too strong", verdict: "strong" },
  { words: "nicht durch", verdict: "weak", of: "cut" },
  { words: "nicht durchgeschnitten", verdict: "weak", of: "cut" },
  { words: "nicht durchgegangen", verdict: "weak", of: "cut" },
  { words: "not through", verdict: "weak", of: "cut" },
  { words: "not cut through", verdict: "weak", of: "cut" },
  { words: "kanten verbrannt", verdict: "strong", of: "cut" },
  { words: "burnt edges", verdict: "strong", of: "cut" },
  { words: "edges burnt", verdict: "strong", of: "cut" },
];

/** Messages that say that all of it came out well, each as its words. */
const GOOD = new Set([
  "ist gut geworden",
  "das ist gut geworden",
  "ist super geworden",
  "das ist super geworden",
  "ist perfekt geworden",
  "das ist perfekt geworden",
  "gut geworden",
  "it came out well",
  "that came out well",
  "it came out good",
  "that came out good",
  "came out well",
]);

/** Messages that take the values suggested, each as its words. */
const NEXT = new Set([
  "beim nächsten mal so",
  "nächstes mal so",
  "so beim nächsten mal",
  "ja beim nächsten mal so",
  "next time like this",
  "yes next time like this",
  "like this next time",
]);

/**
 * What a message says of the job that ran last, or that its material takes the values
 * suggested for `waiting`, the id of the result that suggests them; null for anything
 * else, such as a question, and where no job waits for a word.
 */
export function resultRequestOf(
  prompt: string,
  here: OrderHere | null,
  waiting: string | undefined,
): LocalRequest | null {
  const words = wordsOf(prompt);
  if (words.length > MOST_WORDS || asksOnly(prompt)) {
    return null;
  }
  const said = words.join(" ");
  if (NEXT.has(said)) {
    return waiting
      ? {
          tool: "keep_values",
          input: { result: waiting, drawing: false },
          picture: null,
        }
      : null;
  }
  const run = here?.untold;
  if (!run) {
    return null;
  }
  const told = (verdict: Verdict, process?: ToldWork): LocalRequest => ({
    tool: "add_result",
    input: {
      verdict,
      order: here.id,
      run: run.id,
      note: "",
      ...(process ? { process } : {}),
    },
    picture: null,
  });
  if (GOOD.has(said)) {
    return told("good");
  }
  const found = SAID.find((each) => ` ${said} `.includes(` ${each.words} `));
  if (!found) {
    return null;
  }
  const rest = ` ${said} `
    .replace(` ${found.words} `, " ")
    .split(" ")
    .filter((word) => word !== "" && !ROUND.has(word));
  const of = [...new Set(rest.map((word) => WORKS[word]))];
  const process = of[0] ?? found.of;
  // "Too dark" alone could mean the picture on the canvas; with a word for the job, it is the job.
  return of.length <= 1 && process && (rest.length === 0 || of[0])
    ? told(found.verdict, process)
    : null;
}

/** What the chat says of a word on a job that it kept here, or of the values that the material took. */
export function resultAnswer(locale: Locale, answer: unknown): string {
  const text = textOf(locale);
  const say = ({ materialName, ...told }: ResultEntry): string => {
    const { device, verdict, suggestion, materialTook } = told;
    const work: WorkValues = { ...told, layer: "" };
    const material = { id: told.material, name: materialName };
    if (materialTook) {
      return text("results.local.kept", {
        material: materialName,
        values: valuesText({ ...work, laser: materialTook.laser }, locale),
      });
    }
    const what = resultText({ work, device, material, verdict }, locale);
    if (!suggestion) {
      return text("results.local.noted", { what });
    }
    const next = suggestionIn(suggestion);
    const change = changeText(next, work, locale);
    return [
      text("results.local.noted", { what }),
      ...(change ? [text("results.local.next", change)] : []),
      whyText(next, work, verdict, locale),
      ...(suggestion.keepValues
        ? [text("results.local.say", { material: materialName })]
        : []),
    ].join(" ");
  };
  const { results, ...one } = answer as {
    results?: readonly ResultEntry[];
  } & ResultEntry;
  const lines = (results ?? [one]).map(say);
  return lines.length === 1
    ? (lines[0] as string)
    : lines.map((line) => `- ${line}`).join("\n");
}
