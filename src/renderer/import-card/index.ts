/**
 * The card over the canvas after files came in: what the machine does with each kind of
 * shape, each to be changed there. It takes no focus, F6 leads to it, and it goes with its
 * button, with Escape, with a press on the canvas and once its layers are gone. The
 * end-to-end test runs it.
 */
import { X } from "lucide";
import type { Document, Process } from "../../shared/document/model.ts";
import { type ImportedFile, importHtml, importSaid } from "../import-view.ts";
import { locale } from "../language.ts";
import { iconSvg } from "../layers.ts";

/** What the card needs of the window. */
export interface ImportHost {
  /** Selects what lies on a layer. */
  readonly select: (layer: string) => void;
  readonly process: (layer: string, process: Process) => void;
  /** Leads to the list of the materials. */
  readonly material: () => void;
  readonly say: (words: string) => void;
}

/** The card, and what of the window it needs. */
export class ImportCard {
  readonly #card: HTMLElement;
  readonly #host: ImportHost;
  #files: ImportedFile[] = [];
  /** The files whose layers the document hasn't shown yet: the word of them can come first. */
  #waiting: ImportedFile[] = [];

  constructor(card: HTMLElement, host: ImportHost) {
    this.#card = card;
    this.#host = host;
    card.addEventListener("click", (event) => {
      const target = event.target as Element;
      if (target.closest(".import-close")) {
        this.close();
      } else if (target.closest(".import-material")) {
        host.material();
      } else if (target.closest(".import-name")) {
        host.select(this.#layerOf(target));
      }
    });
    card.addEventListener("change", (event) => {
      const chosen = event.target as HTMLSelectElement;
      host.process(this.#layerOf(chosen), chosen.value as Process);
    });
    card.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        this.close();
      }
    });
  }

  #layerOf(target: Element): string {
    return target.closest<HTMLElement>("[data-import]")?.dataset
      .import as string;
  }

  /** A file came in; more of them share the card while it shows. */
  add(file: ImportedFile, document: Document | undefined): void {
    this.#waiting.push(file);
    if (document) {
      this.show(document);
    }
  }

  /** Draws the card for the document as it is now, and closes it once its layers are gone. */
  show(document: Document): void {
    const come = this.#waiting.filter(({ layers }) =>
      document.layers.some(({ id }) => layers.includes(id)),
    );
    if (come.length > 0) {
      this.#waiting = this.#waiting.filter((file) => !come.includes(file));
      this.#files.push(...come);
      for (const file of come) {
        this.#host.say(importSaid(document, file, locale));
      }
    }
    if (this.#files.length === 0) {
      return;
    }
    const html = importHtml(document, this.#files, locale);
    if (!html) {
      this.close();
      return;
    }
    // A list that was just used keeps the focus while the card is drawn anew.
    const held = this.#card.contains(globalThis.document.activeElement)
      ? globalThis.document.activeElement
      : null;
    const [row, kind] = [
      held?.closest<HTMLElement>("[data-import]")?.dataset.import,
      held?.localName,
    ];
    this.#card.innerHTML = html;
    const close = this.#card.querySelector(".import-close") as HTMLElement;
    close.innerHTML = iconSvg(X).replace(
      'width="24" height="24"',
      'width="14" height="14"',
    );
    this.#card.hidden = false;
    if (held) {
      const again = [
        ...this.#card.querySelectorAll<HTMLElement>("[data-import]"),
      ].find((each) => each.dataset.import === row);
      (again?.querySelector<HTMLElement>(kind as string) ?? close).focus();
    }
  }

  close(): void {
    this.#files = [];
    this.#waiting = [];
    this.#card.hidden = true;
    this.#card.replaceChildren();
  }
}
