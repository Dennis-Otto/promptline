/**
 * The document that a request of the main process carries to the page, such as a
 * picture for render_preview or the shapes to combine: a patch on the last document of
 * its tab that the window got through the feed, where it got one, else whole. The page
 * has the document already, and the whole one with its pictures was 29 MB at M and
 * 67 MB at L for each picture of the agent.
 */
import type { Document } from "./model.ts";
import {
  type DocumentPatch,
  documentPatch,
  type KeptDocuments,
  patched,
} from "./patch.ts";

/** A document as a request carries it: whole, or as a patch on one that the window has. */
export type CarriedDocument =
  | { readonly document: Document }
  | {
      readonly tab?: number | undefined;
      readonly base: number;
      readonly patch: DocumentPatch;
    };

/** What the page answers where it hasn't the document that a patch is on. */
export const MISSED_BASE =
  "the window hadn't the document that the request is on";

/** The document for a request: a patch on the last one of its tab that the window got, else whole. */
export function carriedDocument(
  document: Document,
  last: { readonly document: Document; readonly number: number } | undefined,
  tab: number | undefined,
): CarriedDocument {
  return last
    ? { tab, base: last.number, patch: documentPatch(last.document, document) }
    : { document };
}

/** The document that a request carries, by those that the window keeps; null where it hasn't the one patched. */
export function documentCarried(
  carried: CarriedDocument,
  kept: KeptDocuments,
): Document | null {
  if ("document" in carried) {
    return carried.document;
  }
  const base = kept.of(carried.tab);
  return base?.number === carried.base
    ? patched(base.document, carried.patch)
    : null;
}
