/**
 * The document of the window as the messages of the main process make it, each a
 * whole document or a patch on the last one of its tab that the window got. A patch on
 * a document that the window doesn't have, as after its page loaded again, asks for
 * the whole one; the patches that come meanwhile are in it already.
 */
import type { Document } from "../shared/document/model.ts";
import {
  type DocumentMessage,
  type DocumentPatch,
  KeptDocuments,
  patched,
} from "../shared/document/patch.ts";

export class DocumentStream {
  readonly #whole: () => Promise<DocumentMessage>;
  readonly #show: (document: Document, message: DocumentMessage) => void;
  readonly #same: ((message: DocumentMessage) => void) | undefined;
  readonly #kept = new KeptDocuments();
  #asking = false;
  /** The document shown last, and its tab. */
  #shown: { document: Document; tab: number | undefined } | null = null;

  /**
   * @param whole asks the main process for the document whole.
   * @param show shows a document as it came, with its message.
   * @param same takes the message of the very document of the tab shown last, as after
   * a save, which changes the title but nothing of the drawing: a large drawing isn't
   * drawn again for it. Without it, show shows that too.
   */
  constructor(
    whole: () => Promise<DocumentMessage>,
    show: (document: Document, message: DocumentMessage) => void,
    same?: (message: DocumentMessage) => void,
  ) {
    this.#whole = whole;
    this.#show = show;
    this.#same = same;
  }

  /** Takes a message of the main process, and shows its document. */
  take(message: DocumentMessage): void {
    // Each document has a number of its own, so that a patch applies only to the very
    // document that it was made from.
    if ("document" in message) {
      this.#take(message.document, message);
      return;
    }
    const base = this.#kept.of(message.tab);
    if (base && base.number === message.base) {
      this.#take(patched(base.document, message.patch), message);
    } else if (!this.#asking) {
      this.#asking = true;
      this.#whole().then(
        (answer) => {
          this.#asking = false;
          this.take(answer);
        },
        () => {
          // The next step asks again.
          this.#asking = false;
        },
      );
    }
  }

  /**
   * A drawing that the main process sent as what it changes in a document of a tab, such
   * as a try of a nesting: made from that document where the window has it, by its
   * number; null where it hasn't. Kept nowhere, as no step made it.
   */
  patchedOf(
    tab: number | undefined,
    base: number,
    patch: DocumentPatch,
  ): Document | null {
    const kept = this.#kept.of(tab);
    return kept?.number === base ? patched(kept.document, patch) : null;
  }

  /** Forgets the document of a tab that closed; a patch of it asks for it whole. */
  forget(tab: number): void {
    this.#kept.forget(tab);
  }

  #take(document: Document, message: DocumentMessage): void {
    this.#kept.keep(message.tab, document, message.number);
    const shown = this.#shown;
    this.#shown = { document, tab: message.tab };
    if (
      this.#same &&
      shown?.document === document &&
      shown.tab === message.tab
    ) {
      this.#same(message);
      return;
    }
    this.#show(document, message);
  }
}
