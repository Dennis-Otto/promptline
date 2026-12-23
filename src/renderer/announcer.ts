/**
 * What a screen reader says of the window besides what has the focus: each message whole,
 * one after the other, as a line of its own in a log of the page. Words put in place of
 * the last ones would be lost before they are said, as the limit of the plan that comes
 * right after an answer, and a bar that comes and goes over the canvas is no status by
 * itself: a reader hears little of what was hidden a moment ago, and all of it again with
 * each second that the bar counts.
 */

/** How many lines the log keeps, as one that reads on through the page finds them. */
export const LINES_KEPT = 5;

/** What the announcer needs of the log and of its lines. */
export interface SaidLog<Line extends { textContent: string | null }> {
  readonly children: ArrayLike<{ remove(): void }>;
  append(line: Line): void;
}

export class Announcer<Line extends { textContent: string | null }> {
  readonly #log: SaidLog<Line>;
  readonly #line: () => Line;
  /** What each bar said last, by its name. */
  readonly #bars = new Map<string, string>();

  /**
   * @param log the log of the page, whose new lines a screen reader says.
   * @param line makes an empty line for it.
   */
  constructor(log: SaidLog<Line>, line: () => Line) {
    this.#log = log;
    this.#line = line;
  }

  /** Says words, after those that it still says; nothing for none. */
  say(words: string | null): void {
    if (!words) {
      return;
    }
    const line = this.#line();
    line.textContent = words;
    this.#log.append(line);
    while (this.#log.children.length > LINES_KEPT) {
      this.#log.children[0]?.remove();
    }
  }

  /** Says what a bar over the canvas shows now, once for as long as it shows it; null once it is gone. */
  bar(name: string, words: string | null): void {
    if (this.#bars.get(name) !== words) {
      this.say(words);
    }
    this.#bars.set(name, words ?? "");
  }
}
