/**
 * The two Whispers that write down what someone says: the larger one, "turbo", for a
 * graphics card that takes numbers of 16 bits, the smaller one for the processor of any
 * computer. For the main process, which downloads them, the page and its worker.
 */

export const SPEECH_KINDS = ["turbo", "small"] as const;
export type SpeechKind = (typeof SPEECH_KINDS)[number];

/** The files of a Whisper: what hears, what speaks, and the words that its tokens stand for. */
export const SPEECH_PARTS = ["encoder", "decoder", "vocabulary"] as const;
export type SpeechPart = (typeof SPEECH_PARTS)[number];

/** The addresses of a Whisper's files, as the app serves them from its folder of models. */
export type SpeechFiles = Readonly<Record<SpeechPart, string>>;

/** The bands of the spectrogram that each of them hears. */
export const SPEECH_BANDS: Readonly<Record<SpeechKind, number>> = {
  turbo: 128,
  small: 80,
};

/** Which of them it is, where it is one. */
export function speechKind(asked: unknown): SpeechKind | null {
  return SPEECH_KINDS.find((kind) => kind === asked) ?? null;
}
