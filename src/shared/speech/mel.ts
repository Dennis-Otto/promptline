/**
 * The log-mel spectrogram that Whisper hears: 30 seconds of sound at 16,000 samples per
 * second as 3,000 columns of 80 or 128 bands, each column the loudness of its bands
 * over 25 ms, one every 10 ms, as the feature extractor of Whisper makes them. Plain
 * functions, for the worker and the tests.
 */

/** The samples per second that Whisper hears. */
export const SPEECH_RATE = 16_000;

/** The seconds of sound that Whisper hears at once. */
export const HEARD_SECONDS = 30;

/** The columns of the spectrogram of that sound, one every 10 ms. */
export const MEL_FRAMES = 3000;

/** The samples from one column to the next, and those that each column hears. */
const HOP = 160;
const WINDOW = 400;

/** The bins of the spectrum of a column, from 0 to half the samples per second. */
const BINS = WINDOW / 2 + 1;

/** The window of Hann over the samples of a column. */
const HANN = Float64Array.from(
  { length: WINDOW },
  (_, at) => 0.5 - 0.5 * Math.cos((2 * Math.PI * at) / WINDOW),
);

/** The cosines and the sines of a whole turn in WINDOW steps. */
const COS = Float64Array.from({ length: WINDOW }, (_, at) =>
  Math.cos((2 * Math.PI * at) / WINDOW),
);
const SIN = Float64Array.from({ length: WINDOW }, (_, at) =>
  Math.sin((2 * Math.PI * at) / WINDOW),
);

/** The frequency in Hz of a place on the scale of Slaney's mels, linear up to 1,000 Hz and then by its logarithm. */
const LINEAR = 200 / 3;
const BREAK_MEL = 1000 / LINEAR;
const LOG_STEP = Math.log(6.4) / 27;
const hertzOf = (mel: number) =>
  mel < BREAK_MEL
    ? mel * LINEAR
    : 1000 * Math.exp(LOG_STEP * (mel - BREAK_MEL));

/** The place there of the highest frequency that the sound holds, half its samples per second. */
const HIGHEST_MEL = BREAK_MEL + Math.log(SPEECH_RATE / 2 / 1000) / LOG_STEP;

/** A band of the spectrogram: the first bin of the spectrum that it hears, and the weight of each from there. */
interface Band {
  readonly from: number;
  readonly weights: Float64Array;
}

/**
 * The bands of a spectrogram, as librosa makes them for Whisper: triangles evenly apart
 * on the scale of mels, each with the same area.
 */
export function melBands(count: number): Band[] {
  const edges = Array.from({ length: count + 2 }, (_, at) =>
    hertzOf((HIGHEST_MEL * at) / (count + 1)),
  );
  return Array.from({ length: count }, (_, band) => {
    const [low, middle, high] = edges.slice(band, band + 3) as [
      number,
      number,
      number,
    ];
    const weights: number[] = [];
    let from = 0;
    for (let bin = 0; bin < BINS; bin += 1) {
      const hertz = (bin * SPEECH_RATE) / WINDOW;
      const weight = Math.min(
        (hertz - low) / (middle - low),
        (high - hertz) / (high - middle),
      );
      if (weight > 0) {
        from = weights.length === 0 ? bin : from;
        weights.push((weight * 2) / (high - low));
      }
    }
    return { from, weights: Float64Array.from(weights) };
  });
}

/**
 * The spectrum of real samples, its real parts and its imaginary ones, by halving them
 * into the even and the odd ones until their count is odd.
 */
function spectrum(samples: Float64Array): Float64Array {
  const count = samples.length;
  const out = new Float64Array(count * 2);
  const step = WINDOW / count;
  if (count % 2 === 1) {
    for (let bin = 0; bin < count; bin += 1) {
      let real = 0;
      let imaginary = 0;
      for (let at = 0; at < count; at += 1) {
        const turn = (bin * at * step) % WINDOW;
        real += (samples[at] as number) * (COS[turn] as number);
        imaginary -= (samples[at] as number) * (SIN[turn] as number);
      }
      out[bin * 2] = real;
      out[bin * 2 + 1] = imaginary;
    }
    return out;
  }
  const half = count / 2;
  const even = new Float64Array(half);
  const odd = new Float64Array(half);
  for (let at = 0; at < half; at += 1) {
    even[at] = samples[at * 2] as number;
    odd[at] = samples[at * 2 + 1] as number;
  }
  const evens = spectrum(even);
  const odds = spectrum(odd);
  for (let bin = 0; bin < half; bin += 1) {
    const cos = COS[bin * step] as number;
    const sin = -(SIN[bin * step] as number);
    const [er, ei] = [evens[bin * 2] as number, evens[bin * 2 + 1] as number];
    const [or, oi] = [odds[bin * 2] as number, odds[bin * 2 + 1] as number];
    const real = cos * or - sin * oi;
    const imaginary = cos * oi + sin * or;
    out[bin * 2] = er + real;
    out[bin * 2 + 1] = ei + imaginary;
    out[(bin + half) * 2] = er - real;
    out[(bin + half) * 2 + 1] = ei - imaginary;
  }
  return out;
}

/** The quietest that a band is, as the logarithm of its power, and how much quieter than the loudest one it may be. */
const QUIETEST = -10;
const RANGE = 8;

/**
 * The spectrogram of sound of up to 30 seconds, silent after its end: a row of
 * MEL_FRAMES columns for each of a count of bands, from about -1 to 1.
 */
export function logMel(sound: Float32Array, count: number): Float32Array {
  const bands = melBands(count);
  const logs = new Float64Array(count * MEL_FRAMES).fill(QUIETEST);
  const length = Math.min(sound.length, HEARD_SECONDS * SPEECH_RATE);
  // A sample of the sound, mirrored at its start; nothing after its end.
  const sampleAt = (at: number) => {
    const place = Math.abs(at);
    return place < length ? (sound[place] as number) : 0;
  };
  let loudest = QUIETEST;
  const samples = new Float64Array(WINDOW);
  // The columns that hear any of the sound; those after it stay silent.
  const heard = Math.min(MEL_FRAMES, Math.ceil((length + WINDOW / 2) / HOP));
  for (let frame = 0; frame < heard; frame += 1) {
    const start = frame * HOP - WINDOW / 2;
    for (let at = 0; at < WINDOW; at += 1) {
      samples[at] = sampleAt(start + at) * (HANN[at] as number);
    }
    const seen = spectrum(samples);
    bands.forEach(({ from, weights }, band) => {
      let power = 0;
      for (let at = 0; at < weights.length; at += 1) {
        const bin = (from + at) * 2;
        const [real, imaginary] = [
          seen[bin] as number,
          seen[bin + 1] as number,
        ];
        power +=
          (weights[at] as number) * (real * real + imaginary * imaginary);
      }
      const log = Math.max(QUIETEST, Math.log10(power));
      logs[band * MEL_FRAMES + frame] = log;
      loudest = Math.max(loudest, log);
    });
  }
  return Float32Array.from(
    logs,
    (log) => (Math.max(log, loudest - RANGE) + 4) / 4,
  );
}
