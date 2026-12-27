/** What the window shows of the library that the computers of one user share. */
import type { ShelfName } from "./entries.ts";

/** A version of an entry that was kept aside, as a later one of another computer took its place. */
export interface AsideEntry {
  /** The file that holds it, by which it is taken back or thrown away. */
  readonly file: string;
  readonly shelf: ShelfName;
  readonly name: { readonly en: string; readonly de: string };
  readonly changed: number;
}

export interface SharedLibraryState {
  /**
   * Off, waiting for the first look, both the same, the folder not there, of a newer
   * Promptline, or a folder that takes or gives no file.
   */
  readonly state: "off" | "waiting" | "ready" | "missing" | "newer" | "refused";
  readonly folder: string | null;
  /** When both were last brought together, in ms; null for not yet since the start. */
  readonly at: number | null;
  /** How many entries of each shelf this computer has. */
  readonly counts: Readonly<Partial<Record<ShelfName, number>>>;
  readonly aside: readonly AsideEntry[];
}

/** The name of the folder of the library, in the language of the app that makes it. */
export function sharedFolderName(locale: "en" | "de"): string {
  return locale === "de" ? "Promptline-Bibliothek" : "Promptline Library";
}
