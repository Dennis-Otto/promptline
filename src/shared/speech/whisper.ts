/**
 * What someone says in a recording, as text: Whisper hears a part of it and gives, after
 * each token, how likely every other one is; the likeliest makes the text. It writes
 * words that nobody said where it hears none, so it only hears speech, and what still
 * looks invented goes. Plain functions, for the worker and the tests.
 */
import { logMel, SPEECH_RATE } from "./mel.ts";
import { spokenOf } from "./sound.ts";
import {
  SPACE,
  SPEECH_LANGUAGES,
  type SpeechLanguage,
  speechTokens,
  TRADE_WORDS,
  textOfTokens,
  tokensOfText,
  UNSAID,
  type Vocabulary,
} from "./words.ts";

/** Whisper as the worker runs it. */
export interface Whisper {
  /** The bands of the spectrogram that it hears. */
  readonly bands: number;
  /** How many tokens it knows. */
  readonly tokens: number;
  /** Hears a spectrogram, which the tokens that follow are of. */
  hear(mel: Float32Array): Promise<void>;
  /**
   * The scores of every token after each of these, a row for each: the first of a text,
   * or those that go on from the ones before.
   */
  say(tokens: readonly number[], first: boolean): Promise<Float32Array>;
}

/** How likely another language than the window's has to be, for the text to be written in it. */
const SURE = 0.8;

/**
 * How unsure Whisper is of a text that it invented, in the mean logarithm of how likely
 * its tokens are: speech, a quiet one or one beside a fan as well, stays above -0.1, and
 * what it makes of knocks, of typing or of a tune lies below -1.4.
 */
const UNSURE = -1;

/** The most tokens of a text, half of what Whisper has room for, and by the second of speech, faster than anyone speaks. */
const MOST_TOKENS = 224;
const TOKENS_PER_SECOND = 12;

/** The tokens of the words that it may expect, and of the text before, that Whisper goes on from: half of its room at most. */
const MOST_WORDS = 160;
const MOST_BEFORE = 40;

/** The logarithm of the sum of the exponentials of scores. */
function logSum(scores: Float32Array): number {
  let most = Number.NEGATIVE_INFINITY;
  for (const score of scores) {
    most = Math.max(most, score);
  }
  let sum = 0;
  for (const score of scores) {
    sum += Math.exp(score - most);
  }
  return most + Math.log(sum);
}

/** The place of the highest score. */
function highest(scores: Float32Array): number {
  let best = 0;
  for (let at = 1; at < scores.length; at += 1) {
    if ((scores[at] as number) > (scores[best] as number)) {
      best = at;
    }
  }
  return best;
}

/** How many times the same words come one after the other before they are taken for a loop, and the most tokens of such words. */
const LOOP_TIMES = 4;
const LOOP_LONGEST = 16;

/**
 * Tokens without the loop that they end in, the same few again and again, as Whisper
 * writes where it lost its way: the words of the loop once; null where there is none.
 */
export function withoutLoop(tokens: readonly number[]): number[] | null {
  for (let size = 1; size <= LOOP_LONGEST; size += 1) {
    const looped = size * LOOP_TIMES;
    if (looped > tokens.length) {
      return null;
    }
    const from = tokens.length - looped;
    if (
      tokens
        .slice(from + size)
        .every((token, at) => token === tokens[from + at])
    ) {
      return tokens.slice(0, from + size);
    }
  }
  return null;
}

/**
 * What Whisper is known to write where nobody speaks, from the subtitles of the films
 * that it learned from: a whole text of it was never said to Promptline.
 */
const INVENTED =
  /^(?:(?:untertitel(?:ung)?|subtitles?)\b.*|.*\bamara\.org.*|copyright wdr.*|vielen dank fürs zuschauen|thanks for watching|thank you for watching)[.!\s]*$/iu;

/** What one part of a recording says: its text, and its tokens, from which the next goes on. */
export interface Said {
  readonly text: string;
  readonly tokens: readonly number[];
}

/** Nothing was said. */
export const NOTHING_SAID: Said = { text: "", tokens: [] };

/** How a part of a recording is written. */
export interface Dictated {
  readonly language: SpeechLanguage;
  /** Names that it may say, such as those of the drawing. */
  readonly names?: string;
  /** The part before, from which the text goes on. */
  readonly before?: Said | null;
}

/** The place among the languages of Whisper of the one to write in: the window's, or another that Whisper is sure to hear. */
function languageOf(languages: Float32Array, window: SpeechLanguage): number {
  const heard = highest(languages);
  return Math.exp((languages[heard] as number) - logSum(languages)) >= SURE
    ? heard
    : SPEECH_LANGUAGES[window];
}

/** The words that Whisper may expect in a language: those of the trade, where it is one of the window's, and the names. */
function expected(language: number, names: string | undefined): string {
  const own = (Object.keys(SPEECH_LANGUAGES) as SpeechLanguage[]).find(
    (each) => SPEECH_LANGUAGES[each] === language,
  );
  return [own ? TRADE_WORDS[own] : "", names ?? ""]
    .filter(Boolean)
    .map((words) => ` ${words}`)
    .join("");
}

/**
 * The text of a part of a recording, in the language of the window, or in another that
 * Whisper is sure to hear; nothing where nobody speaks.
 */
export async function saidIn(
  sound: Float32Array,
  whisper: Whisper,
  vocabulary: Vocabulary,
  { language, names, before }: Dictated,
): Promise<Said> {
  const spoken = spokenOf(sound);
  if (!spoken) {
    return NOTHING_SAID;
  }
  await whisper.hear(logMel(spoken, whisper.bands));
  const special = speechTokens(whisper.tokens);
  // After the start alone, Whisper says how likely each language is.
  const start = await whisper.say([special.start], true);
  const heard = languageOf(
    start.subarray(special.language, special.language + special.languages),
    language,
  );
  const first = [
    special.before,
    ...tokensOfText(expected(heard, names), vocabulary).slice(0, MOST_WORDS),
    ...(before?.tokens.slice(-MOST_BEFORE) ?? []),
    special.start,
    special.language + heard,
    special.transcribe,
    special.timeless,
  ];
  let next = (await whisper.say(first, true)).slice(-whisper.tokens);
  let tokens: number[] = [];
  let sureness = 0;
  const most = Math.min(
    MOST_TOKENS,
    Math.ceil((spoken.length / SPEECH_RATE + 1) * TOKENS_PER_SECOND),
  );
  while (tokens.length < most) {
    // No sign that isn't said, no special token but the end, and no text of nothing.
    for (const token of UNSAID) {
      next[token] = Number.NEGATIVE_INFINITY;
    }
    next.fill(Number.NEGATIVE_INFINITY, special.start);
    if (tokens.length === 0) {
      next[SPACE] = Number.NEGATIVE_INFINITY;
      next[special.end] = Number.NEGATIVE_INFINITY;
    }
    const token = highest(next);
    sureness += (next[token] as number) - logSum(next);
    if (token === special.end) {
      break;
    }
    tokens.push(token);
    const unlooped = withoutLoop(tokens);
    if (unlooped) {
      tokens = unlooped;
      break;
    }
    next = (await whisper.say([token], false)).slice();
  }
  const text = textOfTokens(tokens, vocabulary).trim();
  if (sureness / (tokens.length + 1) < UNSURE || INVENTED.test(text)) {
    return NOTHING_SAID;
  }
  return { text, tokens };
}
