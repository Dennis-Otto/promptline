/**
 * The documents that the main process sent each window, so that a step sends a window
 * only what it changed: the first document whole, every later one as a patch on the
 * last one of its tab that the window got, and whole again where the window asks for
 * it, as after its page loaded again and forgot what it had.
 */

import {
  type CarriedDocument,
  carriedDocument,
} from "../shared/document/carried.ts";
import type { Document } from "../shared/document/model.ts";
import {
  type DocumentMessage,
  documentPatch,
  KeptDocuments,
  type OpenedJson,
} from "../shared/document/patch.ts";

/** What a message says of the document besides itself. */
export interface DocumentAbout {
  /** The tab worked on, whose document it is. */
  readonly tab?: number | undefined;
  /** The revision of its history. */
  readonly revision?: number | undefined;
}

export class DocumentFeed {
  /** The documents sent to each window, by its contents. */
  readonly #sent = new WeakMap<object, KeptDocuments>();
  /** The projects opened that no window was sent yet, as the thread that read them gave them. */
  readonly #opened = new WeakMap<Document, OpenedJson>();
  #count = 0;

  /**
   * Keeps a project that was just opened as the thread that read it gave it, which the
   * next message of its document then sends rather than all its objects.
   */
  opened(document: Document, json: OpenedJson): void {
    this.#opened.set(document, json);
  }

  /**
   * The message that shows a window the document: a project that was just opened as its
   * JSON, a patch on the last of its tab that the window got, else the whole.
   */
  message(
    window: object,
    document: Document,
    about: DocumentAbout = {},
  ): DocumentMessage {
    let sent = this.#sent.get(window);
    if (!sent) {
      sent = new KeptDocuments();
      this.#sent.set(window, sent);
    }
    const last = sent.of(about.tab);
    this.#count += 1;
    sent.keep(about.tab, document, this.#count);
    const opened = this.#opened.get(document);
    if (opened) {
      // Once, as it holds the texts of all pictures a second time.
      this.#opened.delete(document);
      return { number: this.#count, ...about, opened };
    }
    return last
      ? {
          number: this.#count,
          ...about,
          base: last.number,
          patch: documentPatch(last.document, document),
        }
      : { number: this.#count, ...about, document };
  }

  /**
   * The document for a request to a window, such as for a picture: a patch on the last
   * one of its tab that the window got, else whole, as without a window. The feed
   * sends nothing by it.
   */
  carried(
    window: object | undefined,
    document: Document,
    tab: number | undefined,
  ): CarriedDocument {
    const sent = window === undefined ? undefined : this.#sent.get(window);
    return carriedDocument(document, sent?.of(tab), tab);
  }

  /**
   * A drawing that isn't a step of the history, such as a try of a nesting, for a window:
   * what it changes in the last document of its tab that the window got, by that one's
   * number, else whole. Nothing is kept of it: the next step patches the last document
   * sent, as before.
   */
  shown(
    window: object,
    document: Document,
    about: DocumentAbout = {},
  ): CarriedDocument {
    return this.carried(window, document, about.tab);
  }

  /**
   * The document whole, for a window that asks for it, which forgets all it had: the
   * next steps patch this one.
   */
  whole(
    window: object,
    document: Document,
    about: DocumentAbout = {},
  ): DocumentMessage {
    this.#sent.delete(window);
    return this.message(window, document, about);
  }
}
