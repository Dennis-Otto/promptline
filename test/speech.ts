/** Sound and a Whisper made up, for the tests of the dictation. */
import { SPEECH_RATE } from "../src/shared/speech/mel.ts";
import type { Whisper } from "../src/shared/speech/whisper.ts";
import { speechTokens } from "../src/shared/speech/words.ts";

/** Sound of stretches, each of so many seconds and so loud: a tone that swells as syllables do, above a quiet room. */
export function soundOf(
  ...stretches: readonly (readonly [seconds: number, loud: number])[]
): Float32Array<ArrayBuffer> {
  return Float32Array.from(
    stretches.flatMap(([seconds, loud]) =>
      Array.from({ length: Math.round(seconds * SPEECH_RATE) }, (_, at) => {
        const syllable = Math.sin((Math.PI * at * 4) / SPEECH_RATE) ** 2;
        return (
          loud * syllable * Math.sin((2 * Math.PI * 220 * at) / SPEECH_RATE) +
          0.0005 * Math.sin(at * 1.7)
        );
      }),
    ),
  );
}

/** The tokens of the Whisper made up, as the smaller one has them. */
export const TOKENS = 51_865;
export const SPECIAL = speechTokens(TOKENS);

/** The words of its vocabulary; "Ġ" is the space before a word. */
export const VOCABULARY = JSON.stringify({
  Hallo: 300,
  ĠWelt: 301,
  Ġdrei: 302,
  ĠMillimeter: 303,
  Untertitel: 304,
  Ġim: 305,
  Auftrag: 306,
  "Ã¼": 307,
  Ġ: 220,
  ĠLa: 308,
  ser: 309,
  ĠL: 310,
  a: 311,
});

/** Scores in which one token is far likelier than all others, or none is. */
export function scores(token: number, sure = true): Float32Array {
  const made = new Float32Array(TOKENS).fill(sure ? -20 : 0);
  made[token] = sure ? 10 : 1;
  return made;
}

/** A Whisper that hears a language and says tokens, the end after them, and what it was asked. */
export function fakeWhisper(
  texts: readonly (readonly number[])[],
  { language = 2, sure = true, certain = true } = {},
): Whisper & { readonly asked: number[][]; readonly heard: number[] } {
  const asked: number[][] = [];
  const heard: number[] = [];
  let left: number[] = [];
  const waiting = [...texts];
  return {
    bands: 80,
    tokens: TOKENS,
    asked,
    heard,
    hear: async (mel) => {
      heard.push(mel.length);
    },
    say: async (tokens, first) => {
      asked.push([...tokens]);
      if (tokens.length === 1 && tokens[0] === SPECIAL.start) {
        return scores(SPECIAL.language + language, certain);
      }
      if (first) {
        left = [...(waiting.shift() ?? []), SPECIAL.end];
        // A row for each token of the prompt, of which only the last one counts.
        const rows = new Float32Array(TOKENS * tokens.length);
        rows.set(
          scores(left.shift() as number, sure),
          TOKENS * (tokens.length - 1),
        );
        return rows;
      }
      return scores(left.shift() ?? SPECIAL.end, sure);
    },
  };
}
