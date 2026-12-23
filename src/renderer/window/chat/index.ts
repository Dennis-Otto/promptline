/**
 * The chat as it grows: what the agent writes, how a message is sent, and what a limit
 * of the plan stops.
 */

import type {
  ChatAgent,
  ChatEntry,
  ChatLog,
} from "../../../shared/chat-log.ts";
import { ChatStream } from "../../../shared/chat-patch.ts";
import type { LimitStop } from "../../../shared/limit-stop.ts";
import { shownWords } from "../../../shared/replies.ts";
import { askPage } from "../../alerts/index.ts";
import { awayFromEnd, followsEnd, toEndBehavior } from "../../chat-end.ts";
import { workingText } from "../../chat-models.ts";
import { ChatRows } from "../../chat-rows.ts";
import { chatSaid } from "../../chat-said.ts";
import { type Grown, grownStep } from "../../chat-stream.ts";
import { escapeHtml } from "../../html.ts";
import { locale, text } from "../../language.ts";
import { endsBadly } from "../../message-run.ts";
import {
  type ChatChip,
  type ChatEvent,
  type ChosenSlide,
  chatEventHtml,
  jobTime,
  limitRowHtml,
  limitTimeText,
  offeredReplies,
  slideshowHtml,
  steerHtml,
  thoughtHtml,
  toolRowHtml,
  toolStateText,
  userMessageHtml,
  writingHtml,
} from "../../page.ts";
import { quickActions } from "../../quick-actions.ts";
import { readFiles, wordsBack } from "../../sent-files.ts";
import { stillThere } from "../../tools/select.ts";
import {
  chatReplies,
  chipOf,
  offerReplies,
  type Pending,
  pending,
  referenceOf,
  selectionItems,
  setPending,
  showPending,
  showReplies,
  steerList,
} from "../attachments/index.ts";
import { choiceChip, showSlide } from "../chat-pictures/index.ts";
import {
  chatEnd,
  drawnFrom,
  fillChat,
  findChat,
  findInput,
  foldRows,
  foldSteps,
  keepPinned,
  markTurns,
  pinned,
  setChatRows,
  setDrawnFrom,
  setPinned,
  setTurnStates,
  setUndrawn,
  showWholeViews,
  undrawnRows,
} from "../chat-rows/index.ts";
import { documents } from "../documents/index.ts";
import {
  announcer,
  composer,
  input,
  messages,
  note,
} from "../elements/index.ts";
import { pictureJobs } from "../kit/index.ts";
import { painted } from "../nesting/index.ts";
import {
  type ChatMediaRow,
  current,
  quickBox,
  selection,
  settings,
} from "../state/index.ts";
import { draw } from "../view/index.ts";

/**
 * The pictures and files of the whole chat, the newest row first, its pictures in their
 * order: those of the part not drawn yet from its log, whose row is drawn as one is
 * shown in the chat.
 */
export function chatMedia(): ChatMediaRow[] {
  const kinds = ".slideshow, .message.download, .message.views";
  const rows = [
    ...undrawnRows().filter((row) => row.matches(kinds)),
    ...messages.querySelectorAll<HTMLElement>(
      ":scope > .slideshow, :scope > .message.download, :scope > .message.views",
    ),
  ].reverse();
  return rows.flatMap((row): ChatMediaRow[] => {
    if (row.classList.contains("views")) {
      return [...row.querySelectorAll<HTMLImageElement>("img.view")].map(
        (view, slide) => ({
          item: {
            kind: "picture",
            file: view.dataset.path ?? "",
            src: view.src,
          },
          row,
          slide,
        }),
      );
    }
    if (row.classList.contains("slideshow")) {
      return [
        ...row.querySelectorAll<HTMLElement>(".slide-files [data-path]"),
      ].map((file, slide) => ({
        item: {
          kind: "picture",
          file: file.dataset.path ?? "",
          src: file.dataset.url ?? "",
        },
        row,
        slide,
      }));
    }
    const save = row.querySelector<HTMLElement>(".download-save");
    const made = Number(row.dataset.made);
    return [
      {
        item: {
          kind: "file",
          file: save?.dataset.file ?? "",
          name: save?.dataset.name ?? "",
          size: Number(row.dataset.size) || 0,
          made: row.dataset.made && Number.isFinite(made) ? made : null,
        },
        row,
        slide: 0,
      },
    ];
  });
}

/**
 * Adds a message at the end of the chat and scrolls to the very end, the space below
 * the message too, so that it doesn't touch the dots of the agent at work.
 */
export function show(html: string) {
  showPendingChat();
  messages.insertAdjacentHTML("beforeend", html);
  messages.scrollTop = messages.scrollHeight;
  setPinned(true);
  showToEnd();
}

// Read further up, an arrow over the end of the chat jumps back to the newest message.
function showToEnd() {
  chatEnd.toggleAttribute("data-shown", awayFromEnd(messages));
}

// Where the list stood at its last scroll: only a scroll up leaves the end, never a
// list that got shorter before the event of a scroll to its end came.
let scrolledTo = 0;

// Near the top of what is drawn, the older block of the chat comes, once a frame.
let olderAsked = false;

function askOlder() {
  if (olderAsked || drawnFrom === 0) {
    return;
  }
  olderAsked = true;
  requestAnimationFrame(() => {
    olderAsked = false;
    fillChat();
  });
}

/**
 * Words of a thought or of the answer as the agent writes them: onto the one that
 * grows at the end of the chat, or a new one.
 */
function showDelta(kind: "thinking" | "text", words: string) {
  // The pieces of a frame go together, as an answer streams in hundreds of them.
  const last = undrawnWords.at(-1);
  if (last?.kind === kind) {
    last.words += words;
  } else {
    undrawnWords.push({ kind, words });
  }
  if (wordsFrame === 0) {
    wordsFrame = requestAnimationFrame(drawWords);
    // A hidden window draws no frames: its words come all the same.
    wordsTimer = setTimeout(drawWords, WORDS_LATEST);
  }
}

/** The longest that words wait for a frame of the window, in ms. */
const WORDS_LATEST = 100;

/** The words of the agent that came since the chat drew them, in their order. */
let undrawnWords: { kind: "thinking" | "text"; words: string }[] = [];

let wordsFrame = 0;

let wordsTimer: ReturnType<typeof setTimeout> | undefined;

/** What each growing thought or message shows already, so that only its newest block is drawn again. */
const grownWords = new WeakMap<Element, Grown>();

/** Draws the words that came since the last frame, before anything else of the agent shows. */
function drawWords() {
  cancelAnimationFrame(wordsFrame);
  clearTimeout(wordsTimer);
  wordsFrame = 0;
  const pieces = undrawnWords;
  undrawnWords = [];
  for (const { kind, words } of pieces) {
    growWords(kind, words);
  }
  if (pieces.length > 0) {
    keepPinned();
  }
}

/** Words onto the thought or the message that grows at the end of the chat, or a new one. */
function growWords(kind: "thinking" | "text", words: string) {
  const last = messages.lastElementChild as HTMLElement | null;
  const growing =
    last?.dataset.live &&
    last.matches(kind === "thinking" ? ".thought" : ".message.agent")
      ? last
      : null;
  const said = (growing?.dataset.text ?? "") + words;
  if (!growing) {
    show(
      kind === "thinking" ? thoughtHtml(said, true, text) : writingHtml(said),
    );
    return;
  }
  // Only the words change, so that a thought that the user closed stays closed.
  growing.dataset.text = said;
  const place = growing.querySelector(".thought-text") ?? growing;
  const source = kind === "text" ? shownWords(said) : said;
  const step = grownStep(grownWords.get(place), source);
  if (step.whole) {
    place.innerHTML = step.finished;
  } else {
    while (place.children.length > step.kept) {
      place.lastElementChild?.remove();
    }
    place.insertAdjacentHTML("beforeend", step.finished);
  }
  const blocks = place.children.length;
  place.insertAdjacentHTML("beforeend", step.tail);
  grownWords.set(place, { source, cut: step.cut, blocks });
}

/** A whole thought: in place of the one that grew, closed, or a new one where none did. */
function showThought(thought: string) {
  const growing = messages.querySelector<HTMLElement>(".thought[data-live]");
  const said = thought || growing?.dataset.text || "";
  if (growing) {
    growing.outerHTML = thoughtHtml(said, false, text);
  } else if (said) {
    show(thoughtHtml(said, false, text));
  }
}

/** A turn that ended leaves what still grew as it was: a thought closed, words kept. */
function endLive() {
  for (const growing of messages.querySelectorAll<HTMLElement>("[data-live]")) {
    if (growing.matches(".thought")) {
      growing.outerHTML = thoughtHtml(growing.dataset.text ?? "", false, text);
    } else {
      delete growing.dataset.live;
    }
  }
}

/** Shows an entry of the chat: a message of the user, or an event of the agent. */
function showEntry(entry: ChatEntry | ChatEvent) {
  showPendingChat();
  announcer.say(chatSaid(entry, text));
  // Whatever the agent does next ends the word that it says nothing.
  for (const row of messages.querySelectorAll(".stall-row")) {
    row.remove();
  }
  offerReplies(entry);
  // The words that came before anything else show first, in their place.
  if (entry.type !== "delta") {
    drawWords();
  }
  if (entry.type === "user") {
    show(userMessageHtml(entry.prompt, entry.chips, text, entry.steered));
    return;
  }
  // A message that waited over the field goes into the chat where the agent read it.
  if (entry.type === "steered") {
    steerList.querySelector(`[data-steer="${CSS.escape(entry.id)}"]`)?.remove();
    steerItems.delete(entry.id);
  }
  if (entry.type === "delta") {
    showDelta(entry.kind, entry.text);
    return;
  }
  if (entry.type === "thinking") {
    showThought(entry.text ?? "");
    return;
  }
  // The whole message takes the place of its words as they came.
  if (entry.type === "text") {
    messages.querySelector(".message.agent[data-live]")?.remove();
  }
  // A tool whose call started has its row already, which now says what run_tools
  // does, as its input came.
  const started =
    entry.type === "tool" &&
    messages.querySelector(`[data-call="${CSS.escape(entry.id)}"]`);
  if (started) {
    if (entry.name === "run_tools" && !started.hasAttribute("data-ok")) {
      started.outerHTML = toolRowHtml(
        entry.id,
        entry.name,
        undefined,
        text,
        entry.input,
      );
    }
    return;
  }
  if (entry.type === "done" || entry.type === "error") {
    endLive();
  }
  if (entry.type === "tool-result") {
    const row = messages.querySelector(`[data-call="${CSS.escape(entry.id)}"]`);
    row?.setAttribute("data-ok", String(entry.ok));
    row
      ?.querySelector(".state")
      ?.setAttribute("aria-label", toolStateText(entry.ok, text));
    return;
  }
  // Each event of a job of pictures, or of a build in SolidCraft, takes the place of
  // the one before.
  if (entry.type === "picture-job" || entry.type === "solidcraft-job") {
    messages.querySelector(`[data-job="${CSS.escape(entry.id)}"]`)?.remove();
  }
  // The new pictures of a job whose slideshow shows already join it, which grows as
  // each comes, at the picture that it shows.
  if (entry.type === "pictures" && entry.job) {
    const selector = `[data-slides-job="${CSS.escape(entry.job)}"]`;
    const grown = messages.querySelector<HTMLElement>(selector);
    if (grown) {
      const had = [
        ...grown.querySelectorAll<HTMLElement>(".slide-files [data-path]"),
      ].map((each) => ({
        path: each.dataset.path ?? "",
        url: each.dataset.url,
      }));
      const at = Number(grown.dataset.index);
      const focused = grown.contains(document.activeElement);
      grown.outerHTML = slideshowHtml(
        [...had, ...entry.pictures],
        text,
        undefined,
        entry.job,
      );
      const fresh = messages.querySelector<HTMLElement>(selector);
      if (fresh) {
        showSlide(fresh, at);
        if (focused) {
          fresh.focus({ preventScroll: true });
        }
      }
      return;
    }
  }
  const html = chatEventHtml(entry, text);
  if (html) {
    show(html);
  }
  if (entry.type === "changes") {
    markTurns();
  }
}

/**
 * The chat of a project, from its start: that of the tab chosen or the file opened, or
 * none for a new one. A long chat takes the page a moment to lay out, so it comes once
 * the canvas showed the document; anything new in the chat shows it first.
 */
let pendingChat: ChatLog | null = null;

function showChat(log: ChatLog) {
  if (pendingChat === null) {
    void painted().then(showPendingChat);
  }
  pendingChat = log;
}

function showPendingChat() {
  const log = pendingChat;
  if (log === null) {
    return;
  }
  pendingChat = null;
  // Words not drawn yet were of the chat shown before, as its growing row was.
  undrawnWords = [];
  // The newest block first, the older ones as the chat is read further up.
  const rows = new ChatRows(log.entries);
  setChatRows(rows);
  setUndrawn(null);
  setDrawnFrom(rows.blockStart(rows.count));
  messages.innerHTML = rows.html(drawnFrom, rows.count, text);
  foldRows();
  // A task that a limit stopped, which the chat ends with, goes on as its row says.
  awaitLimit(
    rows.limit >= 0 ? (log.entries[rows.limit] as LimitStop) : null,
    true,
  );
  showWholeViews();
  markTurns();
  messages.scrollTop = messages.scrollHeight;
  setPinned(true);
  // Where the chat before stood says nothing of whether this one was moved up.
  scrolledTo = 0;
  fillChat();
  // The search goes on in the chat shown now, as the media of its sheet.
  if (findInput.value.trim()) {
    findChat(true);
  }
  showReplies(
    log.entries.reduce<readonly string[]>(
      (offered, entry) => offeredReplies(entry, offered),
      [],
    ),
  );
}

/**
 * A task that a limit of the plan stopped, as the row that the chat ends with offers it:
 * the stop, when the task goes on by itself, as counted down, and the other agent that
 * takes over at once where the settings say so; none once the user writes.
 */
export let limitStop: LimitStop | null = null;
export function setLimitStop(value: LimitStop | null): void {
  limitStop = value;
}

let goingOnAt: number | null = null;

let takingOver: ChatAgent | null = null;

/**
 * How long a task waits whose time to go on passed while the app was closed or the
 * chat of another tab showed, in ms: the user sees the countdown and may cancel it.
 */
const LATE_RESUME = 30_000;

/** Takes up the stop of a chat shown or of a task just ended (`loaded` where shown anew), or none. */
function awaitLimit(stop: LimitStop | null, loaded: boolean) {
  limitStop = stop;
  const now = Date.now();
  goingOnAt =
    stop?.resume && stop.resets !== null
      ? loaded && stop.resets <= now
        ? now + LATE_RESUME
        : stop.resets
      : null;
  takingOver =
    !loaded && settings.limitSwitch && stop?.other ? stop.other : null;
  goOnIfDue();
}

/** The row of the stop as the chat shows it once the task went on, or it no longer does by itself. */
export function closeLimit(open = false) {
  const row = messages.querySelector<HTMLElement>(".limit-row.open");
  if (row && limitStop) {
    row.outerHTML = limitRowHtml(limitStop, open, text);
  }
  if (!open) {
    limitStop = null;
  }
  goingOnAt = null;
  takingOver = null;
}

/** Goes on with the task once it is time, or with the other agent at once, when no turn runs. */
function goOnIfDue() {
  if (document.body.classList.contains("thinking")) {
    return;
  }
  if (takingOver) {
    void continueWith(takingOver);
    return;
  }
  if (goingOnAt !== null && Date.now() >= goingOnAt) {
    void send(text("limit.goOn"), []);
  }
}

/** Goes on with the task with an agent: the other one takes over, with what it reads of the chat. */
export async function continueWith(agent: ChatAgent) {
  closeLimit();
  if (settings.chatAgent !== agent) {
    await window.app.setSettings({ chatAgent: agent });
  }
  await send(text("limit.goOn"), []);
}

/**
 * Takes back the steps of an answer as one step: where steps came after it, once the
 * user said that they go too.
 */
export async function undoAnswer(turn: string) {
  const { undone, later } = await window.app.undoTurn(turn, false);
  if (
    undone === 0 &&
    later > 0 &&
    (await askPage(
      text("chat.undoLaterTitle"),
      text("chat.undoLater", { count: later }),
      text("chat.undoLaterButton"),
    ))
  ) {
    await window.app.undoTurn(turn, true);
  }
}

// While Before is held, the canvas shows the drawing as taking the answer back would.
let showingBefore = false;

// The chat of each tab as it shows: whole, or the entries that came since the window
// got it last, on the chat it kept of the tab.
export const chats = new ChatStream(() => window.app.chatLog(), showChat);

/** The last message, which a turn that failed sends again with what went with it. */
export let lastMessage: {
  prompt: string;
  items: Pending[];
  choice?: ChosenSlide | undefined;
} | null = null;

/** Sends a message with its files and the objects that are still there, by their names now. */
export async function send(
  prompt: string,
  waiting: readonly Pending[],
  choice?: ChosenSlide,
) {
  // A message of the palette, a quick action, a recipe or the phone steers the agent
  // at work too.
  if (document.body.classList.contains("thinking")) {
    if (prompt.trim() || waiting.some((item) => "file" in item)) {
      void steer(prompt.trim(), waiting, choice);
    }
    return;
  }
  const items = waiting.filter(
    (item) => "file" in item || referenceOf(item.object.id),
  );
  turnFailed = false;
  lastMessage = { prompt, items, choice };
  // The agent likely works on a picture of the drawing, or on one it is sent: the
  // worker of the pictures loads CanvasKit while it thinks.
  if (
    items.some((item) => "file" in item) ||
    Object.values(current?.objects ?? {}).some(
      (object) => object.kind === "image",
    )
  ) {
    pictureJobs.warm();
  }
  const chips = items.map(chipOf);
  const references = items.flatMap((item, at) =>
    "object" in item
      ? [{ ...item.object, name: (chips[at] as ChatChip).name }]
      : [],
  );
  show(
    userMessageHtml(
      prompt,
      choice ? [...chips, choiceChip(choice)] : chips,
      text,
    ),
  );
  const shown = messages.lastElementChild;
  // The answers offered to the message before are answered now.
  offerReplies({ type: "user", prompt, chips: [] });
  document.body.classList.add("thinking");
  showWorking(true);
  announcer.say(workingText(settings, locale));
  let unreadIds: readonly string[] | undefined;
  try {
    const { files, gone } = await sentFiles(items);
    if (gone.length > 0) {
      shown?.remove();
      giveBack(prompt, items, gone);
      return;
    }
    // The message goes on with a task that a limit stopped, which no longer waits.
    closeLimit();
    unreadIds = await window.app.chat(prompt, files, references, choice);
  } finally {
    document.body.classList.remove("thinking");
    showWorking(false);
    foldSteps();
    // What the agent didn't read, as the turn was stopped, goes back into the field:
    // those that the end of the turn names, as what the agent read just before may
    // reach the window only after it.
    const rows = [...steerList.querySelectorAll<HTMLElement>(".steer")].filter(
      (row) => !unreadIds || unreadIds.includes(row.dataset.steer ?? ""),
    );
    const unread = rows.map(
      (row) => row.querySelector(".steer-text")?.textContent ?? "",
    );
    // Their files and objects wait again for the next message.
    const back = rows.flatMap(
      (row) => steerItems.get(row.dataset.steer ?? "") ?? [],
    );
    steerList.replaceChildren();
    steerItems.clear();
    if (unread.length > 0) {
      input.value = wordsBack(unread.filter(Boolean).join("\n"), input.value);
    }
    if (back.length > 0) {
      setPending([...back, ...pending]);
      showPending();
    }
    // A limit that stopped the task: the other agent may take over now.
    goOnIfDue();
  }
}

let steers = 0;

/** What goes with the messages written meanwhile by their ids, until the agent read them. */
const steerItems = new Map<string, Pending[]>();

/** The files of the items, as a message takes them, a sketch with its note, and those that are gone. */
function sentFiles(items: readonly Pending[]) {
  return readFiles(items.flatMap((item) => ("file" in item ? [item] : [])));
}

/** Puts a message back into the field, without the files that are gone, and says so. */
function giveBack(
  prompt: string,
  items: readonly Pending[],
  gone: readonly Pending[],
) {
  input.value = wordsBack(prompt, input.value);
  setPending([...items.filter((item) => !gone.includes(item)), ...pending]);
  showPending();
  input.focus();
  note(
    text("chat.fileGone", {
      files: gone.map((item) => chipOf(item).name).join(", "),
    }),
  );
}

/** The field while the agent works, which says that a message now steers it, or as it was. */
function showWorking(working: boolean) {
  const key = working ? "chat.steerPlaceholder" : "chat.placeholder";
  input.dataset.i18nPlaceholder = key;
  input.placeholder = text(key);
}

/**
 * Gives the turn that runs a message, with its files and the objects of the items that
 * are still there. Where the turn ended just then, it goes as a message of its own;
 * where it can't go, it comes back into the field, its files and objects with it.
 */
async function steer(
  prompt: string,
  items: readonly Pending[],
  choice?: ChosenSlide,
) {
  steers += 1;
  const id = `steer-${steers}`;
  const kept = items.filter(
    (item) => "file" in item || referenceOf(item.object.id),
  );
  const references = kept.flatMap((item) =>
    "object" in item ? [{ ...item.object, name: chipOf(item).name }] : [],
  );
  steerList.insertAdjacentHTML(
    "beforeend",
    steerHtml(id, prompt, text, kept.map(chipOf)),
  );
  steerItems.set(id, kept);
  const { files, gone } = await sentFiles(kept);
  // The turn that ended meanwhile gave the message back itself, with its files.
  if (gone.length > 0 && !steerItems.has(id)) {
    return;
  }
  const taken =
    gone.length === 0 &&
    (await window.app.steerChat(id, prompt, references, choice, files));
  if (!taken) {
    steerItems.delete(id);
    steerList.querySelector(`[data-steer="${id}"]`)?.remove();
    if (gone.length > 0) {
      giveBack(prompt, kept, gone);
    } else if (document.body.classList.contains("thinking")) {
      input.value = wordsBack(prompt, input.value);
      setPending([...kept, ...pending]);
      showPending();
    } else {
      void send(prompt, kept, choice);
    }
  }
}

/** Whether the turn that ended last was stopped, failed or ran into a limit. */
export let turnFailed = false;

export function wireChat(): void {
  chatEnd.addEventListener("click", () => {
    setPinned(true);
    messages.scrollTo({
      top: messages.scrollHeight,
      behavior: toEndBehavior(
        matchMedia("(prefers-reduced-motion: reduce)").matches,
      ),
    });
  });
  messages.addEventListener("scroll", () => {
    setPinned(followsEnd(messages, scrolledTo, pinned));
    scrolledTo = messages.scrollTop;
    showToEnd();
    if (messages.scrollTop < messages.clientHeight) {
      askOlder();
    }
  });
  new ResizeObserver(() => {
    if (pinned) {
      messages.scrollTop = messages.scrollHeight;
    }
    showToEnd();
    askOlder();
  }).observe(messages);
  // A picture makes its row higher once it loaded, which the observer of the list doesn't
  // see: the end stays in view all the same.
  messages.addEventListener("load", keepPinned, true);
  // The time that each job of pictures runs, and until a task goes on, every second.
  setInterval(() => {
    for (const time of messages.querySelectorAll<HTMLElement>(
      ".picture-job .job-time",
    )) {
      const row = time.closest<HTMLElement>(".picture-job");
      time.textContent = jobTime(Date.now() - Number(row?.dataset.started));
    }
    if (goingOnAt !== null) {
      const left = messages.querySelector(".limit-row.open .limit-time");
      if (left) {
        left.textContent = limitTimeText(goingOnAt - Date.now(), text);
      }
      goOnIfDue();
    }
  }, 1000);
  window.app.onChatEvent((event) => {
    showEntry(event);
    if (event.type === "done" || endsBadly(event)) {
      turnFailed = endsBadly(event);
    }
    // The last events of an answer may come a moment after its end.
    if (!document.body.classList.contains("thinking")) {
      foldSteps();
    }
    // A task that a limit stopped: no Try again, which the limit would stop again.
    if (event.type === "limit") {
      for (const row of messages.querySelectorAll(".retry-row")) {
        row.remove();
      }
      awaitLimit(event, false);
      return;
    }
    // A turn that failed or was stopped may go again, with what went with it.
    if (
      lastMessage &&
      (event.type === "error" || (event.type === "done" && !event.ok))
    ) {
      show(
        `<li class="retry-row"><button type="button" class="retry">${escapeHtml(text("chat.retry"))}</button></li>`,
      );
    }
  });
  window.app.onTurnsChanged((turns) => {
    setTurnStates(turns);
    markTurns();
  });
  // Held by the pointer, or by Space or Enter on the button.
  const holdsBefore = (event: PointerEvent | KeyboardEvent) => {
    const button = (event.target as Element).closest<HTMLElement>(".before");
    const row = button?.closest<HTMLElement>(".turn-row");
    if (!(button && row)) {
      return;
    }
    if ("key" in event) {
      if (event.key !== " " && event.key !== "Enter") {
        return;
      }
      event.preventDefault();
      if (event.repeat) {
        return;
      }
    } else {
      button.setPointerCapture(event.pointerId);
    }
    showingBefore = true;
    button.setAttribute("aria-pressed", "true");
    void window.app.turnBefore(row.dataset.turn ?? "").then((sent) => {
      const before = documents.carried(sent);
      if (showingBefore && before) {
        draw(before);
      }
    });
  };
  messages.addEventListener("pointerdown", holdsBefore);
  messages.addEventListener("keydown", holdsBefore);
  for (const name of [
    "pointerup",
    "pointercancel",
    "keyup",
    "focusout",
  ] as const) {
    messages.addEventListener(name, (event) => {
      if (!showingBefore) {
        return;
      }
      showingBefore = false;
      (event.target as Element)
        .closest(".before")
        ?.setAttribute("aria-pressed", "false");
      if (current) {
        draw(current);
      }
    });
  }
  window.app.onChatReplaced((message) => chats.take(message));
  void window.app.chatLog().then(showChat);
  (composer.querySelector(".stop") as HTMLElement).addEventListener(
    "click",
    () => void window.app.stopChat(),
  );
  composer.addEventListener("submit", (event) => {
    event.preventDefault();
    const prompt = input.value.trim();
    // While the agent works, a message steers it, read at its next step, with the files
    // and the objects that go with it, as a message takes them.
    if (document.body.classList.contains("thinking")) {
      if (prompt || pending.length > 0) {
        const items = pending;
        setPending([]);
        showPending();
        input.value = "";
        void steer(prompt, items);
      }
      return;
    }
    if (!prompt && pending.length === 0) {
      return;
    }
    const items = pending;
    setPending([]);
    showPending();
    input.value = "";
    void send(prompt, items);
  });
  quickBox.addEventListener("click", (event) => {
    const reply = (event.target as Element).closest<HTMLElement>(
      "[data-reply]",
    );
    const answer = reply ? chatReplies[Number(reply.dataset.reply)] : undefined;
    if (answer) {
      void send(answer, []);
      return;
    }
    const chosen = (event.target as Element).closest<HTMLElement>(
      "[data-quick]",
    );
    if (!(chosen && current)) {
      return;
    }
    const action = quickActions(
      current,
      stillThere(current, selection),
      locale,
      settings.machines,
    ).find((each) => each.id === chosen.dataset.quick);
    if (action) {
      void send(action.prompt, action.withSelection ? selectionItems() : []);
    }
  });
}
