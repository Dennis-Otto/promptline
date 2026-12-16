/**
 * The words of the agent as they stream into the chat, drawn at the cost of what is new
 * rather than of all that came: a long answer comes in hundreds of pieces, and each
 * piece drew the whole message again, Markdown and layout, 5 to 6 ms of the page at a
 * time. The blocks that a blank line closed stay as they were drawn; only the last
 * block, which still grows, is drawn again, and that once a frame. What shows is the
 * HTML of markdownHtml for all the words, block by block.
 */
import { BLANK_LINE, markdownBlockHtml } from "./page.ts";

/** What a growing message shows already: its words, and how far its finished blocks reach. */
export interface Grown {
  /** The words drawn, as Markdown. */
  readonly source: string;
  /** Where the words of the last block start, after the blank line that closed the one before. */
  readonly cut: number;
  /** How many elements the finished blocks before `cut` are, the first of the message. */
  readonly blocks: number;
}

/** How the message changes for new words: what to draw, and what it shows then. */
export interface GrownStep {
  /** Whether everything is drawn anew, as the words before changed; else the tail is. */
  readonly whole: boolean;
  /** How many elements of the finished blocks stay, the first of the message. */
  readonly kept: number;
  /** The blocks that a blank line closed since, which follow those kept. */
  readonly finished: string;
  /** The last block, which still grows, after them. */
  readonly tail: string;
  /** Where the words of the last block start. */
  readonly cut: number;
}

/** Every blank line between blocks, as markdownHtml splits a message at them. */
const BLANKS = new RegExp(BLANK_LINE.source, "g");

/**
 * The last blank line between words: where it starts and where the last block starts
 * after it; both 0 where there is none. Blank lines before the first word and after the
 * last don't count, as markdownHtml leaves them out.
 */
export function lastBlank(source: string): {
  readonly start: number;
  readonly cut: number;
} {
  const lead = source.length - source.trimStart().length;
  let start = 0;
  let cut = 0;
  for (const match of source.trimEnd().matchAll(BLANKS)) {
    if (match.index < lead) {
      continue;
    }
    start = match.index;
    cut = match.index + match[0].length;
  }
  return { start, cut };
}

/**
 * The HTML of the blocks of words between two blank lines, or from the start of the
 * message, whose spaces at its start markdownHtml leaves out.
 */
function finishedHtml(words: string, first: boolean): string {
  return (first ? words.trimStart() : words)
    .split(BLANK_LINE)
    .filter((block) => block !== "")
    .map(markdownBlockHtml)
    .join("");
}

/** The HTML of the last block, which ends the words, so its spaces at the end go. */
function tailHtml(words: string, first: boolean): string {
  const block = first ? words.trim() : words.trimEnd();
  return block === "" ? "" : markdownBlockHtml(block);
}

/**
 * What to draw of a message that shows `before` (none for a new one) now that its words
 * are `source`: only the blocks that closed since and the last one, where the words
 * before are still the same; all of it where they changed, as where the answers at the
 * end of a message went out of it.
 */
export function grownStep(
  before: Grown | undefined,
  source: string,
): GrownStep {
  const { start, cut } = lastBlank(source);
  const same =
    before !== undefined &&
    cut >= before.cut &&
    source.startsWith(before.source.slice(0, before.cut));
  const from = same ? before.cut : 0;
  return {
    whole: !same,
    kept: same ? before.blocks : 0,
    finished:
      start > from ? finishedHtml(source.slice(from, start), from === 0) : "",
    tail: tailHtml(source.slice(cut), cut === 0),
    cut,
  };
}
