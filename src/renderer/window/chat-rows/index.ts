/**
 * The rows of the chat: the older ones drawn as they are needed, steps folded, and a
 * search through all of them.
 */

import type { TurnState } from "../../../shared/document/history.ts";
import {
  countIn,
  findIn,
  foldCase,
  foundText,
  searchWords,
  withoutPictureData,
} from "../../chat-find.ts";
import { foldRowHtml, foldsOf, type RowKind } from "../../chat-fold.ts";
import type { ChatRows } from "../../chat-rows.ts";
import { text } from "../../language.ts";
import { turnStateHtml } from "../../page.ts";
import { messages } from "../elements/index.ts";
import { showPanel } from "../panels/index.ts";

// The arrow over the end of the chat, shown while the chat is read further up.
export const chatEnd = document.querySelector(
  "#panel-chat .chat-end",
) as HTMLElement;

// The search of the chat: the places that it finds marked, the one that it shows now
// stronger, from the newest; Enter and the arrows go to the one before or after, Shift
// with Enter to the one after, and Escape ends it.
export const chatTools = document.querySelector(
  "#panel-chat .chat-tools",
) as HTMLElement;

export const findInput = chatTools.querySelector(
  ".chat-find-input",
) as HTMLInputElement;

const findCount = chatTools.querySelector(".chat-find-count") as HTMLElement;

/**
 * A place that the search of the chat found: its range in a row drawn, or, in a part
 * of the chat not drawn yet, the place of its entry in the log, whose part the search
 * draws as it goes there.
 */
interface ChatHit {
  readonly range: Range | null;
  readonly entry: number;
  /** Which place of its entry it is, for one not drawn yet. */
  readonly nth: number;
}

/** The places that the search of the chat found, in their order, and the one shown. */
let found: ChatHit[] = [];

let foundAt = -1;

/**
 * The rows of the chat as the window draws them from its log: the newest first, the
 * older ones a block at a time as the user scrolls up (chat-rows.ts), from the place of
 * the first entry drawn.
 */
export let chatRows: ChatRows | null = null;
export function setChatRows(value: ChatRows | null): void {
  chatRows = value;
}

export let drawnFrom = 0;
export function setDrawnFrom(value: typeof drawnFrom): void {
  drawnFrom = value;
}

/**
 * The rows that aren't drawn yet, read once the search or the sheet of the pictures
 * asks for them, in a template, where nothing of them loads or lays out.
 */
export let undrawn: { rows: ChatRows; list: DocumentFragment } | null = null;
export function setUndrawn(
  value: { rows: ChatRows; list: DocumentFragment } | null,
): void {
  undrawn = value;
}

/** The rows of the chat that aren't drawn yet, the oldest first, each with data-entry. */
export function undrawnRows(): HTMLElement[] {
  if (!chatRows || drawnFrom === 0) {
    return [];
  }
  if (undrawn?.rows !== chatRows) {
    const template = document.createElement("template");
    template.innerHTML = chatRows.html(0, drawnFrom, text);
    undrawn = { rows: chatRows, list: template.content };
  }
  return [...undrawn.list.children].filter(
    (row): row is HTMLElement =>
      row instanceof HTMLElement && Number(row.dataset.entry) < drawnFrom,
  );
}

/**
 * Draws the block of the chat before the rows drawn, or all blocks back to a place at
 * once, the row in view staying where it is.
 */
function drawOlder(to?: number) {
  if (!chatRows || drawnFrom === 0) {
    return;
  }
  const from = to ?? chatRows.blockStart(drawnFrom);
  // A row that no fold takes, as the first of those drawn may join a run above it.
  const anchor =
    messages.querySelector(`:scope > ${UNFOLDABLE}`) ??
    messages.lastElementChild;
  const top = anchor?.getBoundingClientRect().top ?? 0;
  messages.insertAdjacentHTML(
    "afterbegin",
    chatRows.html(from, drawnFrom, text),
  );
  drawnFrom = from;
  foldRows();
  if (anchor) {
    messages.scrollTop += anchor.getBoundingClientRect().top - top;
  }
}

/** A row of the chat that the fold of the steps leaves as it is. */
const UNFOLDABLE = ":not(.tool, .thought, .step-fold)";

/** What a row of the chat is to the fold of the steps (chat-fold.ts). */
function rowKind(row: Element): RowKind {
  if (row.classList.contains("step-fold")) {
    return "fold";
  }
  if (row.classList.contains("thought")) {
    return row.hasAttribute("data-live") ? "other" : "thought";
  }
  return row.matches('.tool[data-call][data-ok="true"]') ? "step" : "other";
}

/** Shows the steps of a run or folds them, by the row that stands before them. */
export function openFold(fold: Element, open: boolean) {
  fold.querySelector("button")?.setAttribute("aria-expanded", String(open));
  for (
    let row = fold.nextElementSibling;
    row && ["step", "thought"].includes(rowKind(row));
    row = row.nextElementSibling
  ) {
    row.classList.toggle("folded", !open);
  }
}

/**
 * Folds the runs of steps of the answers that ended, each behind one row; a run that the
 * user opened stays open, and so does one that holds the focus. The rows stay in the
 * page, as the search and the results of the tools look for them there.
 */
export function foldRows() {
  const rows = [...messages.children];
  const kept = new Set<Element>();
  // What the agent does now stays in sight until its answer ended.
  const end = document.body.classList.contains("thinking")
    ? rows.findLastIndex((row) => row.matches(".message.user"))
    : rows.length;
  for (const { from, to, steps } of foldsOf(rows.map(rowKind), end)) {
    const run = rows.slice(from, to + 1);
    const before = run.filter((row) => rowKind(row) === "fold");
    const inside = run.filter((row) => rowKind(row) !== "fold");
    const open =
      before.some((row) => row.querySelector('[aria-expanded="true"]')) ||
      inside.some((row) => row.contains(document.activeElement));
    let fold = before.find(
      (row) =>
        row === run[0] && (row as HTMLElement).dataset.steps === String(steps),
    );
    if (!fold) {
      const names = inside.flatMap((row) =>
        row.matches(".tool") ? [row.textContent?.trim() ?? ""] : [],
      );
      run[0]?.insertAdjacentHTML(
        "beforebegin",
        foldRowHtml(steps, names, text),
      );
      fold = run[0]?.previousElementSibling as Element;
    }
    kept.add(fold);
    for (const row of before) {
      if (row !== fold) {
        row.remove();
      }
    }
    openFold(fold, open);
  }
  for (const row of rows) {
    if (row.matches(".step-fold") && !kept.has(row)) {
      openFold(row, true);
      row.remove();
    }
  }
}

/** Folds the steps of the answers that ended, while what the user reads stays where it is. */
export function foldSteps() {
  const frame = messages.getBoundingClientRect().top;
  const anchor = pinned
    ? undefined
    : [...messages.querySelectorAll(`:scope > ${UNFOLDABLE}`)].find(
        (row) => row.getBoundingClientRect().bottom > frame,
      );
  const top = anchor?.getBoundingClientRect().top ?? 0;
  foldRows();
  if (anchor) {
    messages.scrollTop += anchor.getBoundingClientRect().top - top;
  }
  keepPinned();
}

/** What follows rows drawn: the views whole, the steps of each answer, and the search. */
function drawn() {
  showWholeViews();
  markTurns();
  if (findInput.value.trim()) {
    findChat(false, false);
  }
}

/** Draws older blocks while less than a screen of the chat lies above what it shows. */
export function fillChat() {
  const before = drawnFrom;
  while (drawnFrom > 0 && messages.scrollTop < messages.clientHeight) {
    drawOlder();
  }
  if (drawnFrom !== before) {
    drawn();
  }
}

/** The row of the entry at a place of the log, its part of the chat drawn first. */
export function rowOfEntry(at: number): HTMLElement | null {
  if (chatRows && drawnFrom > at) {
    // The blocks back to it in one go, which the page lays out once.
    let from = drawnFrom;
    while (from > at) {
      from = chatRows.blockStart(from);
    }
    drawOlder(from);
    drawn();
  }
  return messages.querySelector<HTMLElement>(`:scope > [data-entry="${at}"]`);
}

/** What the search of the chat doesn't read: buttons, icons, fields, what is hidden, the files of a slideshow, the tempo under an animation, and the state of a turn. */
const UNFINDABLE =
  "button, svg, select, textarea, [hidden], .slide-files, .gif-tempo, .turn-state";

/**
 * The pieces of text of a row of the chat that its search reads: not those of its
 * buttons, its icons, what it hides, the tempo under an animation, or a thought that
 * is folded. One walk that passes over what it doesn't read, rather than a look up
 * from each piece.
 */
function findableText(row: Element): globalThis.Text[] {
  const pieces: globalThis.Text[] = [];
  const read = (element: Element) => {
    if (element.matches(UNFINDABLE)) {
      return;
    }
    // Of a folded thought only its summary.
    const folded =
      element.localName === "details" && !element.hasAttribute("open");
    for (let node = element.firstChild; node; node = node.nextSibling) {
      if (node.nodeType === Node.TEXT_NODE) {
        pieces.push(node as globalThis.Text);
      } else if (
        node.nodeType === Node.ELEMENT_NODE &&
        !(folded && (node as Element).localName !== "summary")
      ) {
        read(node as Element);
      }
    }
  };
  read(row);
  return pieces;
}

/**
 * What the search read of the part of the chat not drawn yet: the text of each entry's
 * row without regard to case, from its HTML without the data of its pictures, read a
 * slice at a time once the field of the search has the focus or words, so that the
 * page stays free. That part of a chat never changes, so it is read once per chat.
 */
let chatIndex: {
  readonly rows: ChatRows;
  readonly texts: string[];
  /** The entries from here up to the rows drawn are read. */
  readFrom: number;
} | null = null;

/** How long a slice of the reading takes at most, in ms, before the page has its turn. */
const INDEX_SLICE = 8;

/** How many entries a slice reads at a time. */
const INDEX_ENTRIES = 8;

let indexing = false;

/** Whether the search has read all of the chat not drawn yet. */
function chatIndexed(): boolean {
  return (
    !chatRows ||
    drawnFrom === 0 ||
    (chatIndex?.rows === chatRows && chatIndex.readFrom === 0)
  );
}

/** Reads the entries of the chat from one place to another into its index. */
function readEntries(
  index: NonNullable<typeof chatIndex>,
  from: number,
  to: number,
) {
  const template = document.createElement("template");
  template.innerHTML = withoutPictureData(index.rows.html(from, to, text));
  for (const row of template.content.children) {
    const entry = Number((row as HTMLElement).dataset.entry);
    if (entry >= from && entry < to) {
      index.texts[entry] = foldCase(
        findableText(row)
          .map((piece) => piece.data)
          .join(""),
      );
    }
  }
}

/**
 * Reads the part of the chat not drawn yet, a slice at a time, and then finds the words
 * of the field in all of it, the place shown staying where one was.
 */
async function indexChat() {
  if (indexing || chatIndexed()) {
    return;
  }
  indexing = true;
  try {
    while (!chatIndexed()) {
      const rows = chatRows as ChatRows;
      if (chatIndex?.rows !== rows) {
        chatIndex = {
          rows,
          texts: new Array(drawnFrom).fill(""),
          readFrom: drawnFrom,
        };
      }
      const index = chatIndex;
      const started = performance.now();
      let to = Math.min(index.readFrom, drawnFrom);
      while (to > 0 && performance.now() - started < INDEX_SLICE) {
        const from = Math.max(0, to - INDEX_ENTRIES);
        readEntries(index, from, to);
        to = from;
      }
      index.readFrom = to;
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  } finally {
    indexing = false;
  }
  if (findInput.value.trim()) {
    // Where nothing was shown yet, the newest place, drawn and shown.
    const shown = foundAt >= 0;
    findChat(!shown, !shown);
  }
}

/** The text of each row drawn that the search read, while the row stays as it was. */
let rowTexts = new WeakMap<
  Element,
  { readonly pieces: globalThis.Text[]; readonly whole: string }
>();

/** Whether the rows drawn changed since the search last read them. */
let rowsChanged = true;

/** Forgets the text of each row that changed. */
function forgetRows(records: readonly MutationRecord[]) {
  for (const record of records) {
    rowsChanged = true;
    let node: Node | null = record.target;
    while (node && node.parentNode !== messages) {
      node = node.parentNode;
    }
    if (node) {
      rowTexts.delete(node as Element);
    }
  }
}

const rowWatch = new MutationObserver(forgetRows);

let watchingRows = false;

/** Watches the rows drawn for changes while the search goes on, and only then. */
function watchRows(on: boolean) {
  if (on && !watchingRows) {
    rowTexts = new WeakMap();
    rowsChanged = true;
    rowWatch.observe(messages, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["hidden", "open", "class"],
    });
  } else if (!on && watchingRows) {
    rowWatch.disconnect();
  }
  watchingRows = on;
}

/** What the places found were found for, so that a step finds nothing again. */
let foundFor: {
  readonly words: string;
  readonly rows: ChatRows | null;
  readonly drawnFrom: number;
  readonly readFrom: number;
} | null = null;

/**
 * Finds the words of the field in the chat where it changed since: in the index of the
 * part not drawn yet, then in the rows drawn, each read once while it stays as it was.
 * Whether the places found changed.
 */
function searchChat(): boolean {
  forgetRows(rowWatch.takeRecords());
  const query = findInput.value;
  const words = searchWords(query);
  const index = chatIndex?.rows === chatRows ? chatIndex : null;
  const readFrom = index ? index.readFrom : -1;
  if (
    !rowsChanged &&
    foundFor?.words === words &&
    foundFor.rows === chatRows &&
    foundFor.drawnFrom === drawnFrom &&
    foundFor.readFrom === readFrom
  ) {
    return false;
  }
  const hits: ChatHit[] = [];
  if (words) {
    // The part of the chat not drawn yet, as far as it was read, then the rows drawn.
    for (let entry = 0; index && entry < drawnFrom; entry += 1) {
      const count = countIn(index.texts[entry] ?? "", words);
      for (let nth = 0; nth < count; nth += 1) {
        hits.push({ range: null, entry, nth });
      }
    }
    for (const row of messages.children) {
      let read = rowTexts.get(row);
      if (!read) {
        const pieces = findableText(row);
        read = {
          pieces,
          whole: foldCase(pieces.map((piece) => piece.data).join("")),
        };
        rowTexts.set(row, read);
      }
      if (!read.whole.includes(words)) {
        continue;
      }
      const { pieces } = read;
      for (const place of findIn(
        pieces.map((piece) => piece.data),
        query,
        read.whole,
      )) {
        const range = document.createRange();
        range.setStart(
          pieces[place.start.part] as globalThis.Text,
          place.start.offset,
        );
        range.setEnd(
          pieces[place.end.part] as globalThis.Text,
          place.end.offset,
        );
        hits.push({ range, entry: -1, nth: 0 });
      }
    }
  }
  found = hits;
  rowsChanged = false;
  foundFor = { words, rows: chatRows, drawnFrom, readFrom };
  CSS.highlights.set(
    "chat-find",
    new Highlight(...hits.flatMap((hit) => (hit.range ? [hit.range] : []))),
  );
  return true;
}

/** Whether two places found are the same place. */
function sameHit(one: ChatHit, other: ChatHit): boolean {
  return one.range && other.range
    ? one.range.startContainer === other.range.startContainer &&
        one.range.startOffset === other.range.startOffset
    : !one.range &&
        !other.range &&
        one.entry === other.entry &&
        one.nth === other.nth;
}

/**
 * Finds the words of the field in the chat, where the chat changed since: from the
 * newest place, or the one shown before, else near it.
 */
export function findChat(fromNewest: boolean, scroll = true) {
  const searching = findInput.value.trim() !== "";
  watchRows(searching);
  if (searching) {
    void indexChat();
  }
  const was = found[foundAt];
  const changed = searchChat();
  const same =
    changed && was ? found.findIndex((hit) => sameHit(hit, was)) : -1;
  foundAt =
    found.length === 0
      ? -1
      : fromNewest
        ? found.length - 1
        : same >= 0
          ? same
          : Math.min(Math.max(foundAt, 0), found.length - 1);
  showFound(scroll);
}

/**
 * Marks the place shown now and scrolls the chat to it, and says which it is: a place
 * in a part of the chat not drawn yet draws it first.
 */
function showFound(scroll = true) {
  const now = found[foundAt];
  if (now && !now.range && scroll) {
    const at = foundAt;
    rowOfEntry(now.entry);
    foundAt = at;
    findChat(false);
    return;
  }
  if (now?.range) {
    CSS.highlights.set("chat-find-now", new Highlight(now.range));
    if (scroll) {
      showFolded(now.range.startContainer);
      const box = now.range.getBoundingClientRect();
      const frame = messages.getBoundingClientRect();
      messages.scrollTop += box.top - frame.top - messages.clientHeight / 2;
    }
  } else {
    CSS.highlights.delete("chat-find-now");
  }
  // While the part not drawn yet is still being read, what it found so far, or … .
  findCount.textContent = !findInput.value.trim()
    ? ""
    : found.length === 0 && !chatIndexed()
      ? "…"
      : foundText(foundAt, found.length, text);
}

/** Opens the run of steps that a place of the chat is folded in. */
function showFolded(place: Node) {
  let row = place.parentElement;
  while (row && row.parentElement !== messages) {
    row = row.parentElement;
  }
  if (!row?.classList.contains("folded")) {
    return;
  }
  let fold: Element | null = row;
  while (fold && !fold.classList.contains("step-fold")) {
    fold = fold.previousElementSibling;
  }
  if (fold) {
    openFold(fold, true);
  }
}

/** Goes to the place before, -1, or after, 1, round at the ends. */
export function stepFound(step: number) {
  // Found anew only where the chat changed; shown once, at the place it goes to.
  findChat(false, false);
  if (found.length > 0) {
    foundAt = (foundAt + step + found.length) % found.length;
    showFound();
  }
}

/** Ends the search: the field empty, nothing marked. */
function endFind() {
  findInput.value = "";
  found = [];
  foundAt = -1;
  foundFor = null;
  watchRows(false);
  CSS.highlights.delete("chat-find");
  CSS.highlights.delete("chat-find-now");
  findCount.textContent = "";
}

/** Shows the chat with the field of its search, its words selected to type over. */
export function openChatFind() {
  showPanel("chat");
  findInput.focus();
  findInput.select();
}

findInput.addEventListener("input", () => findChat(true));

// The part of the chat not drawn yet is read once the search may need it.
findInput.addEventListener("focus", () => void indexChat());

findInput.addEventListener("keydown", (event) => {
  if (
    event.key === "Enter" ||
    event.key === "ArrowUp" ||
    event.key === "ArrowDown"
  ) {
    event.preventDefault();
    stepFound(
      event.key === "ArrowDown" || (event.key === "Enter" && event.shiftKey)
        ? 1
        : -1,
    );
  } else if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    endFind();
    findInput.blur();
  }
});

/**
 * The views of the 3D model in the chat whole, as their files are: the chat keeps a small
 * still of each, where an animation moves.
 */
export function showWholeViews() {
  for (const view of messages.querySelectorAll<HTMLImageElement>(
    "img.view[data-path]:not([data-whole])",
  )) {
    view.dataset.whole = "";
    void window.app.chatPicture(view.dataset.path ?? "").then((whole) => {
      if (whole) {
        view.src = whole;
      }
    });
  }
}

// The newest message stays in view where the list was at its end, as the field grows
// by a line or the window gets smaller; read further up, it stays where it is.
export let pinned = true;
export function setPinned(value: typeof pinned): void {
  pinned = value;
}

/** Keeps the newest message in view as one grows, where the list was at its end. */
export function keepPinned() {
  if (pinned) {
    messages.scrollTop = messages.scrollHeight;
  }
}

// The row under each answer that changed the drawing follows the history: what it
// offers as its steps are done, taken back, or gone, here or on a phone.
export let turnStates: Readonly<Record<string, TurnState>> = {};
export function setTurnStates(
  value: Readonly<Record<string, TurnState>>,
): void {
  turnStates = value;
}

export function markTurns() {
  for (const row of messages.querySelectorAll<HTMLElement>(
    ":scope > .turn-row[data-turn]",
  )) {
    const state = turnStates[row.dataset.turn as string];
    const shown = JSON.stringify(state ?? null);
    const place = row.querySelector(".turn-state");
    if (place && row.dataset.state !== shown) {
      row.dataset.state = shown;
      place.innerHTML = turnStateHtml(state, text);
    }
  }
  // The buttons make a row higher, which the observer of the list doesn't see.
  keepPinned();
}
