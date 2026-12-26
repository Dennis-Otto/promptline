/**
 * The tokens of Whisper: which of its numbers begin a text, name its language and end
 * it, and the text that the others stand for, by the vocabulary that comes with the
 * model. Plain functions, for the worker and the tests.
 */

/** The special tokens of a Whisper of many languages, by how many tokens it knows. */
export interface SpeechTokens {
  /** The text ends. */
  readonly end: number;
  readonly start: number;
  /** The first language, English, and how many there are, in the order of Whisper. */
  readonly language: number;
  readonly languages: number;
  readonly transcribe: number;
  /** What was said before follows, for the model to go on from. */
  readonly before: number;
  /** The text comes without the times of its words. */
  readonly timeless: number;
}

/** The tokens of text that every Whisper of many languages has, and those of times, every 0.02 s up to 30 s. */
const TEXT_TOKENS = 50_257;
const TIMES = 1501;

/** The special tokens of a model of `count` tokens, whose languages differ from one Whisper to the next. */
export function speechTokens(count: number): SpeechTokens {
  const language = TEXT_TOKENS + 2;
  // Beside the languages: the end, the start, and the six after the languages.
  const languages = count - TIMES - TEXT_TOKENS - 8;
  const after = language + languages;
  return {
    end: TEXT_TOKENS,
    start: TEXT_TOKENS + 1,
    language,
    languages,
    transcribe: after + 1,
    before: after + 3,
    timeless: after + 5,
  };
}

/** The place of a language of the window among those of Whisper. */
export const SPEECH_LANGUAGES = { en: 0, de: 2 } as const;
export type SpeechLanguage = keyof typeof SPEECH_LANGUAGES;

/**
 * The tokens that no text takes, as Whisper itself leaves them out: brackets, notes and
 * other signs in which it puts what isn't said, such as "[Music]".
 */
export const UNSAID: readonly number[] = [
  1, 2, 7, 8, 9, 10, 14, 25, 26, 27, 28, 29, 31, 58, 59, 60, 61, 62, 63, 90, 91,
  92, 93, 359, 503, 522, 542, 873, 893, 902, 918, 922, 931, 1350, 1853, 1982,
  2460, 2627, 3246, 3253, 3268, 3536, 3846, 3961, 4183, 4667, 6585, 6647, 7273,
  9061, 9383, 10428, 10929, 11938, 12033, 12331, 12562, 13793, 14157, 14635,
  15265, 15618, 16553, 16604, 18362, 18956, 20075, 21675, 22520, 26130, 26161,
  26435, 28279, 29464, 31650, 32302, 32470, 36865, 42863, 47425, 49870, 50254,
];

/** The token of a space alone, with which no text begins. */
export const SPACE = 220;

/**
 * The byte that each character of the vocabulary stands for: the printable ones for
 * themselves, the others for the bytes that have no sign of their own, in their order.
 */
const BYTE_OF: ReadonlyMap<string, number> = (() => {
  const printable = (byte: number) =>
    (byte >= 33 && byte <= 126) ||
    (byte >= 161 && byte <= 172) ||
    (byte >= 174 && byte <= 255);
  const bytes = new Map<string, number>();
  let next = 256;
  for (let byte = 0; byte < 256; byte += 1) {
    if (printable(byte)) {
      bytes.set(String.fromCharCode(byte), byte);
    } else {
      bytes.set(String.fromCharCode(next), byte);
      next += 1;
    }
  }
  return bytes;
})();

/** The bytes that each token of a model stands for, and the token of each run of bytes. */
export interface Vocabulary {
  readonly bytes: ReadonlyMap<number, Uint8Array>;
  readonly tokens: ReadonlyMap<string, number>;
}

/** Bytes as a string of a character each, to look them up by. */
const keyOf = (bytes: Uint8Array) => String.fromCharCode(...bytes);

/** A vocabulary from its file, the number of each token by its characters, as vocab.json of Whisper holds it. */
export function vocabularyOf(json: string): Vocabulary {
  const bytes = new Map<number, Uint8Array>();
  const tokens = new Map<string, number>();
  for (const [characters, token] of Object.entries(
    JSON.parse(json) as Record<string, number>,
  )) {
    const own = Uint8Array.from(
      [...characters].flatMap((character) => BYTE_OF.get(character) ?? []),
    );
    bytes.set(token, own);
    tokens.set(keyOf(own), token);
  }
  return { bytes, tokens };
}

/** The text that tokens stand for; a token that the vocabulary doesn't know stands for nothing. */
export function textOfTokens(
  tokens: readonly number[],
  { bytes }: Vocabulary,
): string {
  return new TextDecoder().decode(
    Uint8Array.from(tokens.flatMap((token) => [...(bytes.get(token) ?? [])])),
  );
}

/** The most bytes of a token that a text is looked through for. */
const LONGEST_TOKEN = 24;

/**
 * The tokens of a text, each the longest that the vocabulary knows of what is left: not
 * always those that Whisper would take, but ones that say the same.
 */
export function tokensOfText(text: string, { tokens }: Vocabulary): number[] {
  const bytes = new TextEncoder().encode(text);
  const made: number[] = [];
  let at = 0;
  while (at < bytes.length) {
    let size = Math.min(LONGEST_TOKEN, bytes.length - at);
    while (size > 1 && !tokens.has(keyOf(bytes.subarray(at, at + size)))) {
      size -= 1;
    }
    const token = tokens.get(keyOf(bytes.subarray(at, at + size)));
    if (token !== undefined) {
      made.push(token);
    }
    at += size;
  }
  return made;
}

/**
 * Words of the trade, which Whisper reads as said before the dictation, so that it
 * writes them as they are written: without them it hears "Akrül" and "easyL".
 */
export const TRADE_WORDS: Readonly<Record<SpeechLanguage, string>> = {
  en: "Vectorize the picture. Laser, acrylic, engraving, plywood, kerf, finger joints, xTool Studio, Promptline, outline, layer, millimeters.",
  de: "Vektorisiere das Bild. Laser, gravieren, Gravur, Acryl, Sperrholz, Fingerzinken, xTool Studio, Promptline, Kontur, Ebene, Millimeter.",
};
