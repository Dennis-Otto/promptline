/**
 * The document of the window as the messages of the main process make it, each a
 * whole document or a patch on the last one of its tab that the window got. A patch on
 * a document that the window doesn't have, as after its page loaded again, asks for
 * the whole one; the patches that come meanwhile are in it already. Where showing a
 * document takes long and the next comes right after it, as the steps of run_tools
 * come, the newest shows with the next frame, once for all that came meanwhile. A
 * command or a hand of the user shows it at once, so that it acts on the newest.
 */
import { fromJson } from "../shared/as-json.ts";
import {
  type CarriedDocument,
  documentCarried,
} from "../shared/document/carried.ts";
import type { Document } from "../shared/document/model.ts";
import {
  type DocumentMessage,
  type DocumentPatch,
  KeptDocuments,
  patched,
} from "../shared/document/patch.ts";

/** When a stream shows a document that comes during a run of steps. */
export interface Pace {
  /** The time now, in ms. */
  now(): number;
  /** Runs `show` with the next frame of the window. */
  frame(show: () => void): void;
}

/** A document that comes sooner than this after the last showed is one of a run, in ms. */
export const RUN_GAP = 50;

/** A document that took longer than this to show makes the next of a run wait, in ms. */
export const SLOW_SHOW = 50;

/** The longest that a document waits for a frame, as a hidden window draws none, in ms. */
export const FRAME_LATEST = 100;

/** The pace of the page: its next frame, or FRAME_LATEST where none comes sooner. */
export function framePace(): Pace {
  return {
    now: () => performance.now(),
    frame: (show) => {
      let done = false;
      const once = () => {
        if (!done) {
          done = true;
          show();
        }
      };
      requestAnimationFrame(once);
      setTimeout(once, FRAME_LATEST);
    },
  };
}

/** A key or a pointer of the user, as the page hears it; a pointer has no key. */
export interface Hand {
  readonly key?: string | undefined;
  readonly ctrlKey?: boolean | undefined;
  readonly metaKey?: boolean | undefined;
  readonly altKey?: boolean | undefined;
}

/** The keys that act beyond the field of text that has them: done, on, given up. */
const LEAVING_KEYS: ReadonlySet<string> = new Set(["Enter", "Tab", "Escape"]);

/**
 * Whether a key only edits the text of the field that has it, as typing into the chat
 * while the agent's steps come: the newest document then waits for its frame, as a
 * large drawing would otherwise be drawn again for each key. Enter, Tab, Escape and the
 * shortcuts with Ctrl or ⌘, every key outside a field and every pointer may act on the
 * drawing. AltGr, which types @ on many keyboards, comes as Ctrl and Alt.
 */
export function typesInField(hand: Hand, field: boolean): boolean {
  return (
    field &&
    hand.key !== undefined &&
    !LEAVING_KEYS.has(hand.key) &&
    !hand.metaKey &&
    !(hand.ctrlKey && !hand.altKey)
  );
}

export class DocumentStream {
  readonly #whole: () => Promise<DocumentMessage>;
  readonly #show: (document: Document, message: DocumentMessage) => void;
  readonly #same: ((message: DocumentMessage) => void) | undefined;
  readonly #pace: Pace | undefined;
  readonly #kept = new KeptDocuments();
  #asking = false;
  /** The document shown last, and its tab. */
  #shown: { document: Document; tab: number | undefined } | null = null;
  /** The newest document of a run, which shows with the next frame. */
  #waiting: { document: Document; message: DocumentMessage } | null = null;
  /** The parts of the page that follow each document that shows. */
  readonly #followers: (() => void)[] = [];
  /** When the last document showed, and how long that took, in ms. */
  #showed = { at: Number.NEGATIVE_INFINITY, took: 0 };

  /**
   * @param whole asks the main process for the document whole.
   * @param show shows a document as it came, with its message.
   * @param same takes the message of the very document of the tab shown last, as after
   * a save, which changes the title but nothing of the drawing: a large drawing isn't
   * drawn again for it. Without it, show shows that too.
   * @param pace when a document of a run shows; without it, each at once.
   */
  constructor(
    whole: () => Promise<DocumentMessage>,
    show: (document: Document, message: DocumentMessage) => void,
    same?: (message: DocumentMessage) => void,
    pace?: Pace,
  ) {
    this.#whole = whole;
    this.#show = show;
    this.#same = same;
    this.#pace = pace;
  }

  /**
   * Calls a part of the page after each document that shows, such as the sheet of the
   * devices, which a message of the main process alone would call too early: its
   * document may wait for a frame, or have to be asked for whole.
   */
  follow(follower: () => void): void {
    this.#followers.push(follower);
  }

  /** Takes a message of the main process, and shows its document. */
  take(message: DocumentMessage): void {
    // Each document has a number of its own, so that a patch applies only to the very
    // document that it was made from.
    if ("document" in message) {
      this.#take(message.document, message);
      return;
    }
    if ("opened" in message) {
      this.#take(fromJson<Document>(message.opened), message);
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
   * The document that a request of the main process carries, by those that the window
   * got; null where it hasn't the one patched, so that the main process sends it whole.
   */
  carried(carried: CarriedDocument): Document | null {
    return documentCarried(carried, this.#kept);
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
    return this.carried({ tab, base, patch });
  }

  /**
   * Shows the document that waits for its frame at once, where one waits: a command, a
   * shortcut, a click or the agent's view acts on the newest document, not on the one
   * before a step that came a moment ago. Its frame then shows nothing again.
   */
  flush(): void {
    this.#showWaiting();
  }

  /** Forgets the document of a tab that closed; a patch of it asks for it whole. */
  forget(tab: number): void {
    this.#kept.forget(tab);
    if (this.#waiting?.message.tab === tab) {
      this.#waiting = null;
    }
  }

  #take(document: Document, message: DocumentMessage): void {
    this.#kept.keep(message.tab, document, message.number);
    // Each document of a run shown in turn, each as long as the last, the window fell
    // ever further behind the steps: 8.4 s for the ten steps of a run_tools at M.
    const pace = this.#pace;
    if (
      pace &&
      (this.#waiting ||
        (pace.now() - this.#showed.at < RUN_GAP &&
          this.#showed.took > SLOW_SHOW))
    ) {
      if (!this.#waiting) {
        pace.frame(() => this.#showWaiting());
      }
      this.#waiting = { document, message };
      return;
    }
    this.#showNow(document, message);
  }

  #showWaiting(): void {
    const waiting = this.#waiting;
    this.#waiting = null;
    if (waiting) {
      this.#showNow(waiting.document, waiting.message);
    }
  }

  #showNow(document: Document, message: DocumentMessage): void {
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
    const started = this.#pace?.now() ?? 0;
    try {
      this.#show(document, message);
      for (const follower of this.#followers) {
        follower();
      }
    } finally {
      const at = this.#pace?.now() ?? 0;
      this.#showed = { at, took: at - started };
    }
  }
}
