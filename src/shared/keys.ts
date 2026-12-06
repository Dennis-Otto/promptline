/**
 * The providers of pictures whose keys the settings take, as the main process keeps
 * them in the keychain of the system and the page shows whether one is saved.
 */

/** The providers whose keys the settings take. */
export const KEY_PROVIDERS = ["openai"] as const;
export type KeyProvider = (typeof KEY_PROVIDERS)[number];

/** Which providers have a key saved, and whether the system keeps keys at all. */
export type KeysListed = { readonly available: boolean } & Readonly<
  Record<KeyProvider, boolean>
>;

/** What saving a key came to. */
export type KeySaved = "saved" | "empty" | "no-keychain";

/** The longest key that the settings take. */
export const KEY_LIMIT = 400;
