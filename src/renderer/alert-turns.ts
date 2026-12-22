/**
 * The questions and the notes that share the one alert of the page, those of the main
 * process, such as whether to save the changes, and those of the page itself: one after
 * the other, each until it is answered. A note that took the place of a question left
 * the main process without an answer, and the window that it asked to close open.
 */
import type { AlertRequest } from "../shared/alert.ts";

/** An alert that waits for its answer, and who hears it. */
interface Turn {
  readonly request: AlertRequest;
  readonly answer: (response: number) => void;
  /** Whether a newer alert of the same kind takes its place, which answers it with its Cancel. */
  readonly replaced: boolean;
}

export class AlertTurns {
  /** Shows an alert in the sheet, or closes the sheet for null. */
  readonly #show: (request: AlertRequest | null) => void;
  #shown: Turn | null = null;
  readonly #waiting: Turn[] = [];

  constructor(show: (request: AlertRequest | null) => void) {
    this.#show = show;
  }

  /**
   * Shows an alert, at once or once those before it are answered; `answer` hears the
   * number of the button. One that is `replaced` ends one before it that is too, as the
   * main process asks anew where the user closes the window a second time.
   */
  ask(
    request: AlertRequest,
    answer: (response: number) => void,
    replaced = false,
  ): void {
    const turn = { request, answer, replaced };
    if (replaced) {
      for (const old of this.#waiting.filter((each) => each.replaced)) {
        this.#waiting.splice(this.#waiting.indexOf(old), 1);
        old.answer(old.request.cancelId);
      }
    }
    if (!this.#shown) {
      this.#next(turn);
    } else if (replaced && this.#shown.replaced) {
      const old = this.#shown;
      this.#next(turn);
      old.answer(old.request.cancelId);
    } else {
      this.#waiting.push(turn);
    }
  }

  /** The alert shown was answered by the button of a number, or by Escape, which is its Cancel. */
  answered(response: number | null = null): void {
    const done = this.#shown;
    if (done) {
      this.#next(this.#waiting.shift() ?? null);
      done.answer(response ?? done.request.cancelId);
    }
  }

  #next(turn: Turn | null): void {
    this.#shown = turn;
    this.#show(turn?.request ?? null);
  }
}
