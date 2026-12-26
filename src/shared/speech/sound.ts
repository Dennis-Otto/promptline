/**
 * What of a recording is speech: how loud it is, where someone speaks, and where a long
 * one is cut between two words. Whisper writes words that nobody said where it hears
 * only silence or noise, so it never hears any: what isn't speech goes before. Plain
 * functions, for the page, its worker and the tests.
 */
import { SPEECH_RATE } from "./mel.ts";

/** The samples of a frame, 20 ms, whose loudness is one number. */
const FRAME = SPEECH_RATE / 50;
const SECOND = SPEECH_RATE / FRAME;

/** The quietest that a frame is, in decibels under the loudest that a sample can be. */
const SILENT = -80;

/** The loudness of samples in decibels, from SILENT to 0. */
export function loudness(samples: Float32Array): number {
  let sum = 0;
  for (const sample of samples) {
    sum += sample * sample;
  }
  return Math.max(
    SILENT,
    10 * Math.log10(sum / Math.max(1, samples.length) + 1e-12),
  );
}

/** The loudness of each whole frame of a sound. */
function framesOf(sound: Float32Array): number[] {
  return Array.from({ length: Math.floor(sound.length / FRAME) }, (_, at) =>
    loudness(sound.subarray(at * FRAME, (at + 1) * FRAME)),
  );
}

/** How much louder than the noise of the room speech is at least, in decibels, and how loud in any room. */
const ABOVE_NOISE = 7;
const LEAST_LOUD = -55;

/** The share of the frames of a recording that are quieter than its noise is taken for, as between two words. */
const NOISE_SHARE = 0.1;

/** Fewer frames of speech together than this are a click or a knock; the pause kept around speech; both in frames. */
const LEAST_SPEECH = 8;
const AROUND = 15;

/**
 * The stretches of a sound in which someone speaks, in samples, each with a short pause
 * around it, so that no word loses its start or its end; none in silence, in an even
 * noise such as a fan's, or where there is only a click.
 */
export function speechIn(sound: Float32Array): { from: number; to: number }[] {
  const frames = framesOf(sound);
  const sorted = [...frames].sort((a, b) => a - b);
  const noise = sorted[Math.floor(sorted.length * NOISE_SHARE)] ?? SILENT;
  const least = Math.max(LEAST_LOUD, noise + ABOVE_NOISE);
  const spoken: { from: number; to: number; loud: number }[] = [];
  frames.forEach((loud, at) => {
    if (loud < least) {
      return;
    }
    const last = spoken.at(-1);
    if (last && at - AROUND <= last.to) {
      last.to = at + 1 + AROUND;
      last.loud += 1;
    } else {
      spoken.push({
        from: Math.max(0, at - AROUND),
        to: at + 1 + AROUND,
        loud: 1,
      });
    }
  });
  return spoken
    .filter(({ loud }) => loud >= LEAST_SPEECH)
    .map(({ from, to }) => ({
      from: from * FRAME,
      to: Math.min(sound.length, to * FRAME),
    }));
}

/** What someone says in a sound, without the pauses and the noise between; null where nobody speaks. */
export function spokenOf(sound: Float32Array): Float32Array | null {
  const stretches = speechIn(sound);
  if (stretches.length === 0) {
    return null;
  }
  const spoken = new Float32Array(
    stretches.reduce((sum, { from, to }) => sum + to - from, 0),
  );
  let at = 0;
  for (const { from, to } of stretches) {
    spoken.set(sound.subarray(from, to), at);
    at += to - from;
  }
  return spoken;
}

/** The most seconds of a recording that go to Whisper at once, a little under what it hears, and the fewest. */
export const PART_MOST = 29;
const PART_LEAST = 12;

/** Over how many frames a pause is quiet, 0.3 s: longer than between the sounds of a word. */
const PAUSE = 15;

/**
 * Where a recording longer than PART_MOST seconds is cut, in samples: in the quietest
 * pause after PART_LEAST seconds, the last of equals, so that no word is cut in two and
 * none is heard twice; null for a recording that goes to Whisper whole.
 */
export function cutOf(sound: Float32Array): number | null {
  if (sound.length <= PART_MOST * SPEECH_RATE) {
    return null;
  }
  const frames = framesOf(sound.subarray(0, PART_MOST * SPEECH_RATE));
  let quietest = Number.POSITIVE_INFINITY;
  let cut = 0;
  for (let at = PART_LEAST * SECOND; at + PAUSE <= frames.length; at += 1) {
    const loud = frames
      .slice(at, at + PAUSE)
      .reduce((sum, frame) => sum + frame, 0);
    if (loud <= quietest) {
      quietest = loud;
      cut = at + Math.floor(PAUSE / 2);
    }
  }
  return cut * FRAME;
}
