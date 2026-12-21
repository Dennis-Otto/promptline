/**
 * The providers of pictures and of models of 3D whose keys the settings take, as the main process keeps
 * them in the keychain of the system and the page shows whether one is saved.
 */

/** The providers whose keys the settings take. */
export const KEY_PROVIDERS = ["openai", "google", "fal"] as const;
export type KeyProvider = (typeof KEY_PROVIDERS)[number];

/** The page of each provider where the user makes a key, which the settings open. */
export const KEY_PAGES: Readonly<Record<KeyProvider, string>> = {
  openai: "https://platform.openai.com/api-keys",
  google: "https://aistudio.google.com/apikey",
  fal: "https://fal.ai/dashboard/keys",
};

/**
 * What the keychain keeps besides: the token of Home Assistant, which the push to the
 * phone takes, and which the sheet of the phone sets.
 */
export const SEALED_KEYS = [...KEY_PROVIDERS, "homeassistant"] as const;
export type SealedKey = (typeof SEALED_KEYS)[number];

/** Which providers have a key saved, and whether the system keeps keys at all. */
export type KeysListed = { readonly available: boolean } & Readonly<
  Record<KeyProvider, boolean>
>;

/** What saving a key came to: saved, or refused as empty, without a keychain, or by its provider. */
export type KeySaved = "saved" | "empty" | "no-keychain" | "invalid";

/** How the month of the pictures of the user's own keys stands, in US dollars, as the settings show it. */
export interface PictureSpendLook {
  readonly spent: number;
  readonly budget: number | null;
}

/** The longest key that the settings take. */
export const KEY_LIMIT = 400;
