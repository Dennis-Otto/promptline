// The page of the phone, Promptline Lite, wired to the server of the app: pairing by
// the code in the address or by the six digits typed, the chat and the canvas as they
// come, a message with photos, the answers that the agent offers, and the fingers on
// the canvas. What decides is in view.ts.
import type { StepAnswer } from "../../shared/device-tests.ts";
import {
  type Locale,
  type MessageKey,
  plateTitle,
  textOf,
} from "../../shared/i18n.ts";
import {
  canvasPictureAddress,
  changedLines,
  guideAddress,
  guidePictureAddress,
  PHONE_ENTRIES,
  PHONE_FILES,
  type PhoneActed,
  type PhoneAction,
  type PhoneCanvas,
  type PhoneCanvasChange,
  type PhoneChat,
  type PhoneEntry,
  type PhoneExtras,
  type PhoneGuide,
  type PhoneMedia,
  type PhoneOlder,
  type PhonePictures,
  type PhoneShortcut,
  type PhoneSize,
  type PhoneState,
  pictureAddress,
  pictureSaveAddress,
  shrunk,
  turnNote,
} from "../../shared/phone.ts";
import { padSize, type SketchFrame } from "../../shared/sketch.ts";
import { packedModel } from "../../shared/solid/packed.ts";
import { awayFromEnd, toEndBehavior } from "../chat-end.ts";
import { pictureStyleOptions, styleMenuHtml } from "../chat-models.ts";
import { parseGif } from "../gif-player.ts";
import { gifTempo, shownStill } from "../gif-tempo/index.ts";
import { escapeHtml } from "../html.ts";
import { PHONE_PIXELS } from "../model3d/controls.ts";
import type { ModelView } from "../model3d/index.ts";
import type { MeshWorker } from "../model3d/mesher.ts";
import { jobTime } from "../page.ts";
import { openRegionPad, type RegionPad } from "../region/index.ts";
import { regionSheetHtml } from "../region-sheet.ts";
import { openPad, type PadGround, type SketchPad } from "../sketch/index.ts";
import { type SketchPlace, sketchSheetHtml } from "../sketch-sheet.ts";
import { CanvasFingers } from "./canvas-fingers.ts";
import {
  type Draft,
  type DraftFile,
  emptyDraft,
  returnedDraft,
  sameDraft,
  unsentKey,
} from "./draft.ts";
import {
  type GuideProgress,
  needHtml,
  progressFrom,
  progressHtml,
  progressKey,
  stepHtml,
  steppedTo,
  thumbsHtml,
  tickedHere,
} from "./guide.ts";
import { phoneJobLine } from "./job/index.ts";
import {
  ANSWER_WITHIN,
  AppLink,
  type LinkState,
  type LinkStream,
  TAP_WITHIN,
  tapWithin,
} from "./link.ts";
import { phoneLiveView } from "./live/index.ts";
import { handoverCodeOf } from "./live/safari.ts";
import { PNG_MOST, packedAs } from "./photo.ts";
import {
  type Box,
  canvasPictureAt,
  canvasSvg,
  drawnTooFar,
  fitView,
  installHint,
  linePatch,
  lookSvg,
  mediaAwayHtml,
  movedBy,
  objectChipsHtml,
  pairCodeOf,
  phoneChatRows,
  phoneMediaHtml,
  phoneRepliesHtml,
  photoPlate,
  photosHtml,
  pickAt,
  pickSizeText,
  picksSvg,
  picturesToLoad,
  plateFrame,
  plateInView,
  plateNamePlaces,
  plateNamesHtml,
  plateView,
  projectsHtml,
  type Spot,
  savedPictureName,
  shortcutFieldsHtml,
  shortcutsHtml,
  sketchPictures,
  sketchSvg,
  staleBuild,
  stepViewed,
  testCardHtml,
  toggled,
  typedCode,
  type View,
  type Viewed,
  viewBetween,
  viewBoxOf,
  WRITING_ROW,
  waitingPictures,
  withPictureData,
  writingRowHtml,
  zoomView,
} from "./view.ts";
import { type Point, type Size, swipeDirection, ZoomGesture } from "./zoom.ts";

const $ = <T extends Element>(selector: string) =>
  document.querySelector(selector) as T;
const messages = $<HTMLOListElement>("#messages");
// The arrow over the end of the chat, shown while the chat is read further up.
const toEndRow = $<HTMLElement>(".to-end-row");
const composer = $<HTMLFormElement>("#composer");
const input = $<HTMLTextAreaElement>('#composer textarea[name="prompt"]');
const photoInput = $<HTMLInputElement>('#composer input[type="file"]');
const photoList = $<HTMLUListElement>("#photos");
const stopButton = $<HTMLButtonElement>("#composer .stop");
const working = $<HTMLElement>(".working");
const link = $<HTMLElement>(".link");
const drawing = $<SVGSVGElement>("#drawing");
const plateNames = $<HTMLElement>("#canvas .plate-names");
/** The canvas whose plates the names over it are of, which they stand over as it zooms. */
let named: PhoneCanvas | null = null;
/** The plate, counted from 0, that the window shows, whose name the phone marks. */
let platePicked = 0;
/** Counts the glides of the view, so that a newer one, or a finger, ends the one before. */
let gliding = 0;
const replies = $<HTMLElement>("#replies");
const pairSection = $<HTMLElement>("#pair");
const pairForm = $<HTMLFormElement>("#pair-form");
const pairInput = $<HTMLInputElement>('#pair-form input[name="code"]');
const pairWrong = $<HTMLElement>(".pair-wrong");
const pairExpired = $<HTMLElement>(".pair-expired");
const install = $<HTMLElement>(".install");
const bell = $<HTMLButtonElement>(".bell");
const away = $<HTMLElement>(".away");
/** Where the page keeps that the user closed the tip of the home screen. */
const INSTALL_CLOSED = "promptline-install-closed";
/** Where the page keeps that the user turned the sound off. */
const SOUND_OFF = "promptline-sound-off";
const TITLE = "Promptline Lite";
/** The build of this page, as the app wrote it into the page that the phone keeps. */
const BUILD =
  document.querySelector<HTMLMetaElement>('meta[name="promptline-build"]')
    ?.content ?? "";
/** Where the page keeps the newer build that it loaded already, so that it loads each once. */
const BUILD_LOADED = "promptline-build-loaded";

let locale: Locale = navigator.language.toLowerCase().startsWith("de")
  ? "de"
  : "en";
let text = textOf(locale);
let chat: PhoneChat | null = null;
/** The picture that Show in Chat marked, and until when: the chat drawn anew keeps the mark. */
let marked: { key: string; until: number } | null = null;
let canvas: PhoneCanvas | null = null;
let extras: PhoneExtras | null = null;
let view: View | null = null;
/** The size of the canvas when it last showed, which a sketch measures its view by from the chat. */
let shownBox: { width: number; height: number } | null = null;
const turnBar = $<HTMLElement>(".turn-bar");
/** The photos for the next message, shrunk, as base64 of JPEG, and the sketches as PNG with their notes. */
let photos: readonly DraftFile[] = [];
/** How many photos were chosen for it that are still being made small. */
let coming = 0;
/** Whether the user sent the message while photos were on their way, which it waits for. */
let sendOnceReady = false;
/** The objects of the drawing that the next message points at, by their ids. */
let picked: readonly string[] = [];
const ask = $<HTMLButtonElement>(".ask");

/** The texts of the page in the language of the app. */
function localize() {
  document.documentElement.lang = locale;
  for (const [selector, key] of [
    ['[data-tab="chat"]', "phone.chat"],
    ['[data-tab="canvas"]', "phone.canvas"],
    [".working-text", "chat.thinking"],
    [".away-text", "phone.away"],
    [".away-retry", "phone.awayRetry"],
  ] as const) {
    $<HTMLElement>(selector).textContent = text(key);
  }
  for (const [selector, key] of [
    [".photo-button", "phone.photo"],
    [".sketch-open", "chat.sketch"],
    [".library", "phone.library"],
    ['#pair-form input[name="code"]', "phone.codeLabel"],
    [".projects select", "phone.project"],
    [".install-close", "phone.installClose"],
    [".ask", "phone.askHint"],
    [".bell", "phone.sound"],
    ["#replies", "phone.replies"],
    [".send", "phone.send"],
    [".stop", "phone.stop"],
    [".to-end", "chat.toEnd"],
    ['[data-act="undo"]', "phone.undo"],
    ['[data-act="redo"]', "phone.redo"],
    ['[data-act="fit"]', "phone.fit"],
    ['[data-act="bed-photo"]', "phone.bedPhoto"],
    ['[data-act="look"]', "phone.look"],
    [".viewer-close", "phone.close"],
    [".media-open", "chat.media"],
    [".media-close", "phone.close"],
    [".model3d-close", "phone.close"],
    ['.viewer-step[data-step="-1"]', "chat.slidePrevious"],
    ['.viewer-step[data-step="1"]', "chat.slideNext"],
    [".guide-close", "phone.close"],
    [".guide-need-close", "phone.close"],
    ["#drawing", "phone.canvas"],
  ] as const) {
    $<HTMLElement>(selector).setAttribute("aria-label", text(key));
  }
  for (const [selector, key] of [
    [".turn-bar .before", "chat.before"],
    [".turn-bar .keep", "chat.keep"],
    [".turn-bar .discard", "chat.discard"],
    [".library-back", "phone.back"],
    [".library-close", "phone.close"],
    [".library-run", "phone.run"],
    [".media-title", "chat.mediaTitle"],
    [".viewer-find", "chat.showInChat"],
    [".viewer-draw", "chat.drawOn"],
    [".viewer-save span", "chat.download"],
    [".viewer-region", "chat.regionEdit"],
    [".viewer-style", "chat.styleReferenceSet"],
    [".picture-clear", "chat.pictureClear"],
    [".region-title", "region.title"],
    [".style-sheet-close", "phone.close"],
    [".guide-need-open", "guide.need"],
    [".guide-need-title", "guide.need"],
    [".guide-back span", "guide.back"],
    [".guide-tick span", "guide.ticked"],
  ] as const) {
    $<HTMLElement>(selector).textContent = text(key);
  }
  for (const [selector, key] of [
    [".picture-style", "chat.pictureStyle"],
    [".style-reference", "chat.styleReference"],
  ] as const) {
    $<HTMLElement>(selector).setAttribute("aria-label", text(key));
  }
  $<HTMLElement>(".picture-clear").title = text("chat.pictureClearHint");
  showPictureOptions();
  showMedia(true);
  showGuide();
  $<HTMLElement>(".turn-bar .before").title = text("chat.beforeHint");
  showTurn();
  input.placeholder = text("phone.prompt");
  $<HTMLElement>(".pair-text").textContent = text("phone.pairHint");
  $<HTMLElement>(".pair-button").textContent = text("phone.pairButton");
  pairWrong.textContent = text("phone.pairWrong");
  pairExpired.textContent = text("phone.handoverExpired");
  showInstall();
  showLink();
  liveView.localize();
  jobLine.localize();
}

/** What the dot in the bar says by its colour, for a screen reader too. */
const LINK_KEYS = {
  connecting: "phone.linkConnecting",
  on: "phone.linkOn",
  off: "phone.linkOff",
} as const;
function showLink() {
  link.setAttribute(
    "aria-label",
    text(LINK_KEYS[link.dataset.state as LinkState]),
  );
}

// The tabs: the chat, the canvas, or the X1's live video.
for (const tab of document.querySelectorAll<HTMLButtonElement>("[data-tab]")) {
  tab.addEventListener("click", () => {
    for (const each of document.querySelectorAll<HTMLButtonElement>(
      "[data-tab]",
    )) {
      const chosen = each === tab;
      each.setAttribute("aria-selected", String(chosen));
      $<HTMLElement>(`#${each.dataset.tab}`).hidden = !chosen;
    }
    document.body.dataset.shown = tab.dataset.tab;
    liveView.shown(tab.dataset.tab === "live");
    jobLine.shown(tab.dataset.tab === "live");
    loadNewer();
    if (tab.dataset.tab === "canvas") {
      openCanvas();
    }
  });
}

/**
 * The older entries of the chat that the phone loaded, or kept as newer ones came while
 * it was read further up, before those that the app sends; from the place of the first.
 */
let older: PhoneEntry[] = [];
let olderStart = 0;
/** The place in the chat of the first entry that the phone has. */
const firstHeld = () => (older.length > 0 ? olderStart : (chat?.start ?? 0));
/** Whether the app has older entries than those that the phone has. */
const olderWaiting = () => chat !== null && firstHeld() > chat.first;

/** The words that the agent writes now, as they stream; "" for none. */
let writing = "";
/** The rows of the chat as the page drew them last, each one element of #messages. */
let drawnRows: readonly string[] = [];
/** The message whose offered answer was sent: its buttons go at once, so that a second tap sends none. */
let replied: PhoneEntry | null = null;
/** The messages that take a while to Promptline, which the end of the chat shows until they are there. */
let slow: readonly Draft[] = [];

/**
 * Draws the rows of the chat: only those between the first and the last that changed,
 * so that a new entry or a few new words cost the same in a chat of thousands.
 */
function drawRows(rows: readonly string[]) {
  const most = Math.min(rows.length, drawnRows.length);
  let head = 0;
  while (head < most && rows[head] === drawnRows[head]) {
    head += 1;
  }
  let tail = 0;
  while (
    tail < most - head &&
    rows[rows.length - 1 - tail] === drawnRows[drawnRows.length - 1 - tail]
  ) {
    tail += 1;
  }
  for (let at = drawnRows.length - tail - 1; at >= head; at -= 1) {
    messages.children[at]?.remove();
  }
  const html = rows.slice(head, rows.length - tail).join("");
  if (html) {
    const after = messages.children[head];
    if (after) {
      after.insertAdjacentHTML("beforebegin", html);
    } else {
      messages.insertAdjacentHTML("beforeend", html);
    }
  }
  drawnRows = rows;
}

/**
 * Whether the chat is read at its end, where it stays as rows come, as their pictures
 * load, and as the bars or the keyboard take room from it.
 */
let atEnd = true;
/** Where the chat was scrolled to as it last moved. */
let readAt = 0;
function toChatEnd() {
  messages.scrollTop = messages.scrollHeight;
}

/**
 * The words that the agent writes, a few more each moment: their row alone drawn
 * anew, ten times a second at most, the rest of the chat as it is. Each drawing lays
 * out the chat again, which a phone of a few years ago can't do for every word.
 */
let writingSoon = false;
let writingDrawn = 0;
const WRITING_EVERY = 100;
function showWriting() {
  if (writingSoon) {
    return;
  }
  writingSoon = true;
  const wait = Math.max(0, writingDrawn + WRITING_EVERY - performance.now());
  window.setTimeout(() => requestAnimationFrame(drawWriting), wait);
}
function drawWriting() {
  writingSoon = false;
  writingDrawn = performance.now();
  const at = drawnRows.findIndex((row) => row.startsWith(WRITING_ROW));
  const row = messages.children[at];
  if (at < 0 || !row || !writing.trim()) {
    showChat();
    return;
  }
  const html = writingRowHtml(writing);
  row.outerHTML = html;
  const rows = [...drawnRows];
  rows[at] = html;
  drawnRows = rows;
  if (atEnd) {
    toChatEnd();
  }
}

/**
 * The chat drawn: the older entries, then those that the app sends, then the words
 * that the agent writes now. At its end it stays at its end; read further up, the row
 * at the top of the view stays where it is.
 */
function showChat() {
  if (!chat) {
    return;
  }
  const top = messages.getBoundingClientRect().top;
  const anchor = atEnd
    ? undefined
    : [...messages.querySelectorAll<HTMLElement>(":scope > [data-entry]")].find(
        (row) => row.getBoundingClientRect().bottom > top,
      );
  const place = anchor?.getBoundingClientRect().top ?? 0;
  drawRows(
    phoneChatRows(
      [...older, ...chat.entries],
      text,
      chat.waiting,
      {
        start: firstHeld(),
        older: olderWaiting(),
        working: chat.working,
        ...(extras?.turns ? { turns: extras.turns } : {}),
        writing,
        sending: slow.map(({ prompt, files }) => ({
          prompt,
          files: files.map((file) => file.name),
        })),
      },
      extras?.jobs,
      Date.now(),
    ),
  );
  if (marked && Date.now() < marked.until) {
    pictureInChat(marked.key)?.classList.add("found");
  }
  replies.innerHTML =
    replied && replied === chat.entries.at(-1) ? "" : phoneRepliesHtml(chat);
  // The rows of the tools pulse only while the agent works.
  messages.toggleAttribute("data-working", chat.working);
  working.hidden = !chat.working;
  stopButton.hidden = !chat.working;
  const again = anchor
    ? // The row that holds it now, where the steps of the answer folded meanwhile.
      [...messages.querySelectorAll<HTMLElement>(":scope > [data-entry]")]
        .reverse()
        .find(
          (row) => Number(row.dataset.entry) <= Number(anchor.dataset.entry),
        )
    : undefined;
  if (atEnd) {
    toChatEnd();
  } else if (again) {
    messages.scrollTop += again.getBoundingClientRect().top - place;
  }
  showToEnd();
}

/**
 * The chat that the app sends: the entries that went past its newest ones stay as older
 * ones where the phone loaded older ones or is read further up, so that nothing above
 * the place read moves; another chat, as of another tab, starts anew. A patch carries
 * only the entries from its place on, which take the place of those the phone has.
 */
function takeChat(next: PhoneChat) {
  if (next.patch) {
    if (chat?.chat === next.chat) {
      // The phone has the entries from where the patch starts, as the app sent them:
      // those from there on change; at the end of the chat, it keeps as many as the
      // app sends, the oldest of them to load again as older ones.
      let entries = [
        ...chat.entries.slice(0, Math.max(0, next.start - chat.start)),
        ...next.entries,
      ];
      let start = chat.start;
      if (atEnd && older.length === 0 && entries.length > PHONE_ENTRIES) {
        start += entries.length - PHONE_ENTRIES;
        entries = entries.slice(-PHONE_ENTRIES);
      }
      const { patch: _patch, ...rest } = next;
      chat = { ...rest, start, entries };
    }
    return;
  }
  if (chat?.chat !== next.chat) {
    older = [];
    // Another chat opens at its newest message.
    atEnd = true;
  } else if (older.length > 0 || !atEnd) {
    const held = [...older, ...chat.entries];
    const from = firstHeld();
    older = held.slice(0, Math.max(0, next.start - from));
    olderStart = from;
  }
  chat = next;
}

/**
 * Loads the block of the chat before what the phone has, and draws the chat anew where
 * `draw` says so; whether it loaded any.
 */
let olderLoading: Promise<boolean> | null = null;
function loadOlder(draw = true): Promise<boolean> {
  if (!olderLoading && olderWaiting() && chat) {
    const { chat: id } = chat;
    const before = firstHeld();
    olderLoading = fetch(`/api/older?chat=${id}&before=${before}`)
      .then((answer) =>
        answer.ok ? (answer.json() as Promise<PhoneOlder>) : null,
      )
      .then(
        (block) => {
          // Only where the chat is still the one it was asked of.
          if (
            !block ||
            block.chat !== chat?.chat ||
            firstHeld() !== before ||
            block.start + block.entries.length !== before ||
            block.entries.length === 0
          ) {
            return false;
          }
          older = [...block.entries, ...older];
          olderStart = block.start;
          if (draw) {
            showChat();
          }
          return true;
        },
        () => false,
      )
      .finally(() => {
        olderLoading = null;
      });
  }
  return olderLoading ?? Promise.resolve(false);
}

// Read further up, an arrow over the end of the chat jumps back to the newest message.
function showToEnd() {
  toEndRow.toggleAttribute("data-shown", awayFromEnd(messages));
}
// Near the top of what the phone has, the block before it loads.
messages.addEventListener(
  "scroll",
  () => {
    // Hidden behind another tab, the chat keeps the place that it had.
    if (messages.clientHeight === 0) {
      return;
    }
    // Only a move up leaves the end: where the chat grows or its room shrinks, it lies
    // further down all the same, and this may hear of a move from before.
    const { scrollTop, scrollHeight, clientHeight } = messages;
    if (scrollHeight - scrollTop - clientHeight < 80) {
      atEnd = true;
    } else if (scrollTop < readAt) {
      atEnd = false;
    }
    readAt = scrollTop;
    showToEnd();
    if (messages.scrollTop < messages.clientHeight / 2) {
      void loadOlder();
    }
  },
  { passive: true },
);
// Its room changes, as the keyboard opens, a bar comes or the phone turns, or a picture
// loads: read at its end, the chat stays there.
function keepAtEnd() {
  if (atEnd && messages.clientHeight > 0) {
    toChatEnd();
  }
  showToEnd();
}
new ResizeObserver(keepAtEnd).observe(messages);
messages.addEventListener("load", keepAtEnd, true);
toEndRow.addEventListener("click", () => {
  messages.scrollTo({
    top: messages.scrollHeight,
    behavior: toEndBehavior(
      matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
  });
});

/** The panel of the canvas, which the drawing fills and which stays while the drawing moves. */
const canvasPanel = $<HTMLElement>("#canvas");
function box() {
  const rect = canvasPanel.getBoundingClientRect();
  return { width: rect.width, height: rect.height };
}

/** Whether the canvas shows the drawing as it looks lasered, and the version of its picture. */
let looking = false;
let lookVersion = 0;
let lookTimer: number | undefined;

/**
 * What the page last drew: a canvas in a language, or its look by its version; null for
 * nothing of it, as while it shows the drawing of before.
 */
let drawn: {
  readonly canvas: PhoneCanvas;
  readonly locale: Locale;
  readonly look: number | null;
} | null = null;
/** Whether the view fits the canvas, as it does until the user moves or zooms it. */
let fitted = true;

/**
 * The tab of the canvas opens where the user left it, as after a message to the agent. A
 * drawing of thousands of paths is drawn anew only where it changed meanwhile.
 */
function openCanvas() {
  if (fitted) {
    // The phone may have been turned meanwhile.
    view = null;
  }
  if (
    drawn?.canvas === canvas &&
    drawn?.locale === locale &&
    drawn.look === (looking ? lookVersion : null)
  ) {
    placeCanvas();
    showPicks();
  } else {
    showCanvas();
  }
}

function showCanvas() {
  // The drawing of before the turn stays while it is held.
  if (!canvas || holding || $<HTMLElement>("#canvas").hidden) {
    return;
  }
  drawn = { canvas, locale, look: looking ? lookVersion : null };
  drawing.innerHTML = `${looking ? lookSvg(canvas, lookVersion) : waitingPictures(canvasSvg(canvas))}<g class="picks"></g>`;
  if (looking) {
    lookButton.setAttribute("aria-busy", "true");
  } else {
    lookButton.removeAttribute("aria-busy");
  }
  showPlateNames(looking ? null : canvas);
  placeCanvas();
  showPicks();
}

/** The lines of the SVG of the canvas, split once a change of them comes. */
let canvasLines: string[] | null = null;
const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * A change of the canvas: the objects that changed drawn alone, the rest as it is, so
 * that a step of the agent in a drawing of thousands costs what the step does. One
 * that is not of the canvas that the page has listens anew, which brings the canvas.
 */
function takeCanvasChange(change: PhoneCanvasChange) {
  if (!canvas || canvas.version !== change.base) {
    appLink.listen();
    return;
  }
  const before = canvasLines ?? canvas.svg.split("\n");
  const lines = changedLines(before, change);
  const { svg: _svg, version: _version, ...frame } = canvas;
  // Drawn alone only into the drawing that it changes: another tab may have hidden that
  // while it changed before, or the drawing of before the turn shows.
  const same =
    drawn?.canvas === canvas &&
    JSON.stringify(frame) === JSON.stringify(change.canvas);
  canvasLines = lines;
  canvas = { ...change.canvas, svg: lines.join("\n"), version: change.version };
  if (looking) {
    lookSoon();
  } else if (!same || !drawChange(before, change)) {
    showCanvas();
  } else {
    drawn = { canvas, locale, look: null };
    if (picked.length > 0) {
      showPicks();
    }
    // A picture of a changed object comes back at once, in the size that it had: the
    // browser keeps it, and the object never shows without it.
    if (
      change.hunks.some((hunk) =>
        hunk.lines.some((line) => line.includes("<image")),
      )
    ) {
      loadPictures();
    }
  }
}

/** The objects of a change drawn in their places; false where the canvas is drawn whole. */
function drawChange(before: readonly string[], change: PhoneCanvasChange) {
  const group = drawing.querySelector(":scope > g.drawing");
  if (!group) {
    return false;
  }
  const find = (id: string) => [
    ...group.querySelectorAll(`[id="${CSS.escape(id)}"]`),
  ];
  // Each run in its place, found before any changes: else the canvas whole.
  const places = change.hunks.map((hunk) => {
    const plan = linePatch(before, hunk);
    if (!plan) {
      return null;
    }
    const anchor =
      "before" in plan
        ? find(plan.before)[0]
        : "after" in plan
          ? find(plan.after).at(-1)
          : find(plan.into)[0];
    const parent = "into" in plan ? anchor : anchor?.parentNode;
    if (!(anchor && parent)) {
      return null;
    }
    // Where the new ones go, once those that go are gone.
    const next = () =>
      "before" in plan
        ? anchor
        : "after" in plan
          ? anchor.nextSibling
          : anchor.firstChild;
    return { hunk, remove: plan.remove, parent, next };
  });
  if (places.some((place) => place === null)) {
    return false;
  }
  const found = places as NonNullable<(typeof places)[number]>[];
  // All that goes first, as an object that moved comes again elsewhere by its id.
  for (const element of found.flatMap(({ remove }) => remove.flatMap(find))) {
    element.remove();
  }
  for (const { hunk, parent, next } of found) {
    const holder = document.createElementNS(SVG_NS, "g");
    holder.innerHTML = waitingPictures(hunk.lines.join("\n"));
    const fragment = document.createDocumentFragment();
    fragment.append(...holder.childNodes);
    parent.insertBefore(fragment, next());
  }
  return true;
}

/**
 * The pictures of the canvas, each as large as it shows on this screen and those in
 * view first, a moment after the view rests: a canvas of many pictures loads a few
 * small ones at first, and a picture zoomed into comes larger. A size loaded once
 * stays in the browser, which takes it at once where the canvas is drawn anew.
 */
const loadedSizes = new Map<string, number>();
let picturesTimer: number | undefined;
function picturesSoon() {
  window.clearTimeout(picturesTimer);
  picturesTimer = window.setTimeout(loadPictures, 30);
}
function loadPictures() {
  const images = [
    ...drawing.querySelectorAll<SVGImageElement>("image[data-picture]"),
  ];
  if (images.length === 0) {
    return;
  }
  const corner = drawing.getBoundingClientRect();
  const shown = images.map((image) => {
    const address = image.getAttribute("data-picture") as string;
    let size = Number(image.getAttribute("data-size")) || 0;
    const loaded = loadedSizes.get(address) ?? 0;
    const known = canvasPictureAt(address, loaded);
    if (loaded > size && known) {
      image.setAttribute("href", known);
      image.setAttribute("data-size", String(loaded));
      size = loaded;
    }
    const rect = image.getBoundingClientRect();
    return {
      address,
      box: {
        left: rect.left - corner.left,
        top: rect.top - corner.top,
        width: rect.width,
        height: rect.height,
      },
      size,
    };
  });
  for (const { address, size, at } of picturesToLoad(
    shown,
    corner,
    devicePixelRatio,
  )) {
    const image = images[at] as SVGImageElement;
    const key = shown[at]?.address as string;
    const shownBefore = image.hasAttribute("href");
    image.setAttribute("data-size", String(size));
    const done = () => {
      loadedSizes.set(key, Math.max(size, loadedSizes.get(key) ?? 0));
      image.setAttribute("href", address);
    };
    if (shownBefore) {
      // A larger one in place of the smaller once it is there, without a gap.
      const loading = new Image();
      loading.src = address;
      void loading.decode().then(done, done);
    } else {
      done();
    }
  }
}

/** The elements of the drawing that a tap may point at: its objects and groups, not its layers. */
function pickable(): Element[] {
  return [
    ...drawing.querySelectorAll(
      ".drawing [id][data-name]:not(g[data-process])",
    ),
  ];
}

/** The boxes of the elements on the screen, from the corner of the canvas. */
function boxesOf(elements: readonly Element[]): Box[] {
  const corner = drawing.getBoundingClientRect();
  return elements.map((element) => {
    const rect = element.getBoundingClientRect();
    return {
      id: element.id,
      left: rect.left - corner.left,
      top: rect.top - corner.top,
      width: rect.width,
      height: rect.height,
    };
  });
}

/** The frames around the objects pointed at, and their chips over the field of the chat. */
function showPicks() {
  // The look has no objects to frame: they wait for the drawing.
  if (canvas && !$<HTMLElement>("#canvas").hidden && !looking) {
    // An object that the drawing has no more points at nothing.
    const there = pickable().filter((element) => picked.includes(element.id));
    picked = picked.filter((id) => there.some((element) => element.id === id));
    const frames = drawing.querySelector(".picks");
    if (frames && view) {
      frames.innerHTML = picksSvg(boxesOf(there), view);
    }
  }
  ask.hidden = picked.length === 0;
  ask.textContent = text("phone.ask", { count: picked.length });
  void showPickSize();
  showPhotos();
}

/**
 * The size of what is pointed at, over the button that goes on to the chat, as the
 * window says it of its selection: the app measures it, of the drawing as it is now.
 */
const pickSize = $<HTMLElement>(".pick-size");
/** The objects measured last with the version of their canvas, "" for none, and the ask on its way. */
let measured = "";
let measuring: AbortController | null = null;
async function showPickSize() {
  const now =
    picked.length > 0 ? `${canvas?.version} ${picked.join("\n")}` : "";
  if (now === measured) {
    return;
  }
  measured = now;
  measuring?.abort();
  measuring = null;
  if (!now) {
    pickSize.hidden = true;
    return;
  }
  const asked = new AbortController();
  measuring = asked;
  let size: PhoneSize | null = null;
  try {
    const answer = await fetch(
      `/api/size?${new URLSearchParams(picked.map((id) => ["id", id]))}`,
      { signal: asked.signal },
    );
    size = answer.ok ? ((await answer.json()) as PhoneSize) : null;
  } catch {
    // Without the app, no size: the next look at what is pointed at asks again.
    if (measuring === asked) {
      measured = "";
    }
  }
  if (measuring === asked) {
    pickSize.hidden = size === null;
    pickSize.textContent = size ? pickSizeText(size, text) : "";
  }
}

/** The chips of the next message: the objects pointed at, then the photos. */
function showPhotos() {
  const named = picked.map((id) => ({
    id,
    name:
      drawing
        .querySelector(`[id="${CSS.escape(id)}"]`)
        ?.getAttribute("data-name") ?? id,
  }));
  photoList.innerHTML =
    objectChipsHtml(named, text) +
    photosHtml(
      photos.map((photo) => photo.name),
      text,
      coming,
    );
}

/**
 * The view that the canvas draws, by its viewBox: while fingers move and zoom it, the
 * drawing as drawn moves by a transform, on a layer of its own, which costs no drawing
 * of its thousands of paths, until the gesture ends or zooms too far and it draws the
 * view anew; the pictures fit to the view once the gesture ends. A glide to a plate
 * draws each of its few views, as it shows what lay outside of the first.
 */
let placed: View | null = null;
/** The wheel that zooms, which draws the view once it rests. */
let wheelTimer: number | undefined;

/** The canvas in its view; `moving` while fingers or a glide move it. */
function placeCanvas(moving: "fingers" | "glide" | null = null) {
  const size = box();
  // A tab that is hidden has no size: its view waits until it shows.
  if (!canvas || size.width === 0 || size.height === 0) {
    return;
  }
  if (!view) {
    view = fitView(size, canvas);
    fitted = true;
  }
  if (
    moving &&
    placed &&
    shownBox?.width === size.width &&
    shownBox.height === size.height
  ) {
    drawing.classList.add("moving");
    if (moving === "fingers" && !drawnTooFar(placed, view)) {
      drawing.classList.add("panning");
      drawing.style.transform = movedBy(placed, view);
    } else {
      placed = view;
      drawing.classList.remove("panning");
      drawing.style.transform = "";
      drawing.setAttribute("viewBox", viewBoxOf(view, size));
    }
  } else {
    shownBox = size;
    placed = view;
    drawing.classList.remove("moving", "panning");
    drawing.style.transform = "";
    drawing.setAttribute("viewBox", viewBoxOf(view, size));
    picturesSoon();
  }
  // The names of the plates over their corners, as large on the screen as the canvas
  // zooms.
  if (named) {
    const places = plateNamePlaces(named, view);
    plateNames
      .querySelectorAll<HTMLElement>(".plate-tag")
      .forEach((tag, at) => {
        const place = places[at];
        if (place) {
          tag.style.left = `${place.left}px`;
          tag.style.top = `${place.top}px`;
          tag.style.maxWidth = `${Math.max(96, place.width - 8)}px`;
        }
      });
  }
}

/** The whole artboard with its plates in the view, as a double tap and its button show it. */
function fitCanvas() {
  view = null;
  placeCanvas();
}

/** The names of the plates of a canvas over it, or none, as while it shows how it looks lasered. */
function showPlateNames(shown: PhoneCanvas | null) {
  named = shown;
  plateNames.innerHTML = shown ? plateNamesHtml(shown, text, platePicked) : "";
}

/**
 * The view glides to the plate that the window shows, as it does in the window when
 * the user or the agent chooses another, so that the user watches it on the phone too.
 */
function glideToPlate(at: number) {
  const size = box();
  if (!canvas || !view || size.width === 0 || (canvas.plates ?? 1) <= at) {
    return;
  }
  const from = view;
  const to = plateView(size, canvas, at);
  fitted = false;
  gliding += 1;
  const mine = gliding;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    view = to;
    placeCanvas();
    showPicks();
    return;
  }
  const start = performance.now();
  const step = (now: number) => {
    if (mine !== gliding) {
      return;
    }
    const share = Math.min(1, (now - start) / 260);
    view = viewBetween(from, to, share);
    placeCanvas(share < 1 ? "glide" : null);
    if (share < 1) {
      requestAnimationFrame(step);
    } else {
      showPicks();
    }
  };
  requestAnimationFrame(step);
}

function take(part: Partial<PhoneState>) {
  if (part.build) {
    renew(part.build);
  }
  if (part.locale && part.locale !== locale) {
    locale = part.locale;
    text = textOf(locale);
    localize();
  }
  if (part.build !== undefined) {
    // The first part of a stream: the words that the page has are of the one before.
    writing = "";
  }
  if (part.writing !== undefined) {
    writing = part.writing
      ? writing.slice(0, part.writing.at) + part.writing.text
      : "";
  }
  if (part.chat) {
    const was = chat?.working === true;
    takeChat(part.chat);
    showChat();
    if (mediaSheet.open) {
      void loadMedia();
    }
    if (was && !part.chat.working) {
      signal();
    }
  } else if (part.writing !== undefined) {
    showWriting();
  }
  if (part.extras) {
    const first = extras === null;
    const jobsBefore = JSON.stringify(extras?.jobs ?? []);
    const turns = JSON.stringify(extras?.turns);
    extras = part.extras;
    // A job of pictures that started, grew or ended shows in the chat at once.
    if (JSON.stringify(extras.jobs ?? []) !== jobsBefore) {
      showChat();
      clockJobs();
    }
    showPictureOptions();
    showTurn();
    // The rows under the answers follow where their steps stand.
    if (JSON.stringify(extras.turns) !== turns) {
      showChat();
    }
    liveView.take(extras.live);
    // Another plate shown in the window: its name marked, and the view glides to it.
    const plate = extras.plate ?? 0;
    if (plate !== platePicked) {
      platePicked = plate;
      showPlateNames(named);
      placeCanvas();
      if (!first) {
        glideToPlate(plate);
      }
    }
  }
  if ((part.canvas || part.canvasChange) && modelView) {
    // The 3D view follows the design, once it settles.
    window.clearTimeout(modelTimer);
    modelTimer = window.setTimeout(() => void refreshModel(), 300);
  }
  if (part.canvas) {
    const resized =
      !canvas ||
      canvas.width !== part.canvas.width ||
      canvas.height !== part.canvas.height;
    canvas = part.canvas;
    canvasLines = null;
    if (resized) {
      view = null;
    }
    if (looking) {
      lookSoon();
      return;
    }
    showCanvas();
  } else if (part.canvasChange) {
    takeCanvasChange(part.canvasChange);
  }
}

const lookButton = $<HTMLButtonElement>('[data-act="look"]');
/** The canvas as the drawing looks lasered, whose picture the window draws, or plain. */
function setLooking(on: boolean) {
  looking = on;
  lookVersion += 1;
  lookButton.setAttribute("aria-pressed", String(on));
  showCanvas();
}
// Its button pulses until the picture is there; where none comes, the drawing shows again.
drawing.addEventListener(
  "load",
  (event) => {
    if ((event.target as Element).matches(".look")) {
      lookButton.removeAttribute("aria-busy");
    }
  },
  true,
);
drawing.addEventListener(
  "error",
  (event) => {
    if ((event.target as Element).matches(".look")) {
      setLooking(false);
      toast(text("phone.lookFailed"));
    }
  },
  true,
);

/** The window draws the look anew a moment after the drawing stops changing. */
function lookSoon() {
  window.clearTimeout(lookTimer);
  lookTimer = window.setTimeout(() => {
    lookVersion += 1;
    showCanvas();
  }, 800);
}

// The steps of the last turn of the agent: kept, taken back, or, while Before is held
// on the canvas, the drawing as it was before them.
// The projects in the tabs of the window, where there is more than one: another is
// chosen as the tab bar of the window chooses it, unless the agent works.
const projects = $<HTMLSelectElement>(".projects select");
function showProjects() {
  const tabs = extras?.tabs;
  $<HTMLElement>(".projects").hidden = !tabs || tabs.list.length < 2;
  // Not while the user chooses.
  if (tabs && document.activeElement !== projects) {
    projects.innerHTML = projectsHtml(tabs);
  }
}
projects.addEventListener("change", () => {
  void act({ type: "tab", id: Number(projects.value) }).then(() => {
    // The project that is open, which is the one of before where it wasn't changed.
    projects.blur();
    showProjects();
  });
});

// The recipes of the chat and the user's templates, run with a tap: one that asks for
// something shows its fields first.
const library = $<HTMLDialogElement>("#library");
const libraryButton = $<HTMLButtonElement>("#composer .library");
const shortcutList = $<HTMLUListElement>("#library .shortcuts");
const shortcutFields = $<HTMLElement>("#library .shortcut-fields");
const libraryRun = $<HTMLButtonElement>("#library .library-run");
let shortcut: PhoneShortcut | null = null;
function showLibrary() {
  const shortcuts = extras?.shortcuts ?? [];
  libraryButton.hidden = shortcuts.length === 0;
  if (library.open && !shortcut) {
    shortcutList.innerHTML = shortcutsHtml(shortcuts, text);
  }
}
function chooseShortcut(chosen: PhoneShortcut | null) {
  shortcut = chosen;
  shortcutList.hidden = chosen !== null;
  shortcutFields.hidden = chosen === null;
  for (const button of [".library-back", ".library-run"]) {
    $<HTMLElement>(`#library ${button}`).hidden = chosen === null;
  }
  $<HTMLElement>(".library-title").textContent = chosen
    ? chosen.name
    : text("phone.library");
  shortcutFields.innerHTML = chosen ? shortcutFieldsHtml(chosen) : "";
  showLibrary();
  shortcutFields.querySelector("input")?.focus();
}
function runShortcut(chosen: PhoneShortcut) {
  const values = Object.fromEntries(
    [...shortcutFields.querySelectorAll<HTMLInputElement>("input")].map(
      (field) => [field.dataset.field, field.value],
    ),
  );
  // What was typed stays in the sheet until Promptline took it.
  const typed = chosen.fields.length > 0;
  libraryRun.disabled = typed;
  if (!typed) {
    library.close();
  }
  void act({
    type: "run",
    kind: chosen.kind,
    shortcut: chosen.id,
    values,
  }).then((acted) => {
    libraryRun.disabled = false;
    if (!acted.ok) {
      return;
    }
    if (shortcut === chosen) {
      library.close();
    }
    // A recipe goes on in the chat, a template lies on the canvas.
    if (chosen.kind === "template") {
      toast(text("phone.templatePlaced", { name: chosen.name }));
    }
    $<HTMLButtonElement>(
      `[data-tab="${chosen.kind === "recipe" ? "chat" : "canvas"}"]`,
    ).click();
  });
}
libraryButton.addEventListener("click", () => {
  library.showModal();
  chooseShortcut(null);
});
shortcutList.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLElement>(
    "[data-shortcut]",
  );
  const chosen = extras?.shortcuts.find(
    (each) =>
      each.kind === button?.dataset.kind && each.id === button.dataset.shortcut,
  );
  if (chosen && chosen.fields.length === 0) {
    runShortcut(chosen);
  } else if (chosen) {
    chooseShortcut(chosen);
  }
});
$<HTMLFormElement>("#library .library-form").addEventListener(
  "submit",
  (event) => {
    event.preventDefault();
    if (shortcut) {
      runShortcut(shortcut);
    }
  },
);
$<HTMLButtonElement>("#library .library-back").addEventListener("click", () =>
  chooseShortcut(null),
);
$<HTMLButtonElement>("#library .library-close").addEventListener("click", () =>
  library.close(),
);

// The step of the guided test of the devices that the window shows: read here beside the
// machine and answered; its command runs on the computer, where the question before a
// device moves is asked.
const testCard = $<HTMLDetailsElement>(".test-card");
let testStep = "";
function showTest() {
  const step = extras?.test;
  const shown = step ? JSON.stringify(step) : "";
  testCard.hidden = !step;
  // Another step alone: the words typed stay while the rest of the app changes.
  if (step && shown !== testStep) {
    testCard.innerHTML = testCardHtml(step, text);
    testCard.open = true;
  }
  testStep = shown;
}
testCard.addEventListener("click", (event) => {
  const answer = (event.target as Element).closest<HTMLElement>("[data-answer]")
    ?.dataset.answer;
  const step = extras?.test;
  if (answer && step) {
    void act({
      type: "device-test",
      test: step.test,
      at: step.at,
      answer: answer as StepAnswer,
      note: testCard.querySelector<HTMLInputElement>(".test-note")?.value ?? "",
    });
  }
});

function showTurn() {
  showProjects();
  showTest();
  showLibrary();
  $<HTMLElement>('[data-act="bed-photo"]').hidden = !extras?.laser;
  const turn = extras?.turn ?? null;
  turnBar.hidden = turn === null;
  if (turn) {
    $<HTMLElement>(".turn-text").textContent = text("chat.turnSteps", {
      count: turn.count,
    });
  }
}
$<HTMLButtonElement>(".turn-bar .keep").addEventListener("click", () => {
  turnBar.hidden = true;
  void act({ type: "keep" }).then((acted) => {
    if (acted.away) {
      showTurn();
    }
  });
});
$<HTMLButtonElement>(".turn-bar .discard").addEventListener("click", () => {
  const turn = extras?.turn?.turn;
  if (turn) {
    void undoAnswer(turn);
  }
});
/** What came of an action, and whether Promptline couldn't be reached for it. */
type Acted = PhoneActed & { readonly away?: true };
/**
 * Has the app do what a tap asks for, and says so in a line where it didn't: why, as the
 * app said it or as `failed` says where it said nothing, or that it can't be reached.
 */
async function act(
  action: PhoneAction,
  failed: MessageKey | null = null,
): Promise<Acted> {
  const acted: Acted = await post(
    "/api/act",
    action,
    AbortSignal.timeout(tapWithin(action.type)),
  )
    .then((answer) => {
      if (!answer.ok) {
        throw new Error(`${answer.status}`);
      }
      return answer.json() as Promise<PhoneActed>;
    })
    .catch(() => ({ ok: false, away: true }));
  const why = acted.away
    ? text("phone.failed")
    : acted.message || (failed ? text(failed) : "");
  if (!acted.ok && why) {
    toast(why);
  }
  return acted;
}
/** Asks the app for a step that needs no answer, such as Undo; a line says where it can't be reached. */
async function step(path: string) {
  await post(path, null, AbortSignal.timeout(TAP_WITHIN)).catch(() =>
    toast(text("phone.failed")),
  );
}
/**
 * Takes back the steps of an answer as one step, as in the window: where steps came
 * after it, once the user said that they go too.
 */
async function undoAnswer(turn: string) {
  const acted = await act({ type: "undo-answer", turn, all: false });
  if (
    !acted.ok &&
    acted.later &&
    window.confirm(
      `${text("chat.undoLaterTitle")}\n\n${text("chat.undoLater", { count: acted.later })}`,
    )
  ) {
    await act({ type: "undo-answer", turn, all: true });
  }
}
// The row under an answer: its steps taken back as one, or brought back; the row at
// the top loads the older entries.
messages.addEventListener("click", (event) => {
  const target = event.target as Element;
  const turn = target.closest<HTMLElement>(".turn-row")?.dataset.turn;
  if (turn && target.closest(".undo-answer")) {
    void undoAnswer(turn);
  } else if (turn && target.closest(".redo-answer")) {
    void act({ type: "redo-answer", turn });
  } else if (target.closest(".older")) {
    void loadOlder();
  }
});
const beforeButton = $<HTMLButtonElement>(".turn-bar .before");
let holding = false;
beforeButton.addEventListener("pointerdown", (event) => {
  holding = true;
  beforeButton.setPointerCapture(event.pointerId);
  beforeButton.setAttribute("aria-pressed", "true");
  void fetch("/api/before")
    .then((answer) => (answer.ok ? answer.json() : null))
    .then((before: PhoneCanvas | null) => {
      if (holding && before) {
        drawn = null;
        drawing.innerHTML = waitingPictures(canvasSvg(before));
        showPlateNames(before);
        placeCanvas();
      }
    })
    .catch(() => toast(text("phone.failed")));
});
for (const name of ["pointerup", "pointercancel"] as const) {
  beforeButton.addEventListener(name, () => {
    holding = false;
    beforeButton.setAttribute("aria-pressed", "false");
    showCanvas();
  });
}
// A press, not a menu of the text of the button.
beforeButton.addEventListener("contextmenu", (event) => event.preventDefault());

// A line over the canvas that says what came of a tap, for a few seconds.
const toastLine = $<HTMLElement>(".toast");
let toastTimer: number | undefined;
function toast(message: string) {
  // An open sheet and the whole screen lie over everything outside of them.
  const sheets = document.querySelectorAll("dialog[open]");
  (
    document.fullscreenElement ??
    sheets[sheets.length - 1] ??
    document.body
  ).append(toastLine);
  toastLine.textContent = message;
  toastLine.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastLine.hidden = true;
  }, 4000);
}

// A line said over a sheet stays as the sheet closes.
for (const sheet of document.querySelectorAll("dialog")) {
  sheet.addEventListener("close", () => {
    if (toastLine.parentElement === sheet) {
      document.body.append(toastLine);
    }
    loadNewer();
  });
}

/** Whether the page is paired: the chat and the canvas, or the pairing alone. */
function showPaired(paired: boolean) {
  document.body.dataset.paired = String(paired);
  pairSection.hidden = paired;
  if (paired) {
    pairExpired.hidden = true;
    pairWrong.hidden = true;
  }
  showInstall();
}

/** The tip that puts the page on the home screen, where it helps and wasn't closed. */
function showInstall() {
  const hint =
    document.body.dataset.paired === "true"
      ? installHint({
          agent: navigator.userAgent,
          touch: navigator.maxTouchPoints > 1,
          standalone:
            matchMedia("(display-mode: standalone)").matches ||
            (navigator as { standalone?: boolean }).standalone === true,
          closed: localStorage.getItem(INSTALL_CLOSED) === "true",
        })
      : null;
  install.hidden = hint === null;
  if (hint) {
    $<HTMLElement>(".install-text").textContent = text(
      hint === "ios" ? "phone.installIos" : "phone.installAndroid",
    );
  }
}
$<HTMLButtonElement>(".install-close").addEventListener("click", () => {
  localStorage.setItem(INSTALL_CLOSED, "true");
  showInstall();
});

// The agent is done or asks: a sound and a buzz where the page is in front, else a
// dot in its title until it is again. The push of Home Assistant tells a phone whose
// page is closed or behind another app, as the app on the computer sends it.
let audio: AudioContext | null = null;
// A browser lets a page sound only after a tap: of a finger, its end counts, of a mouse
// or a key, its start. A call or the sleep of the phone ends the sound until the next one.
for (const name of ["pointerup", "pointerdown", "keydown"] as const) {
  document.addEventListener(name, () => {
    audio ??= new AudioContext();
    if (audio.state !== "running") {
      void audio.resume().catch(() => undefined);
    }
  });
}
function showBell() {
  bell.setAttribute(
    "aria-pressed",
    String(localStorage.getItem(SOUND_OFF) !== "true"),
  );
}
bell.addEventListener("click", () => {
  localStorage.setItem(
    SOUND_OFF,
    String(localStorage.getItem(SOUND_OFF) !== "true"),
  );
  showBell();
});
function beep() {
  if (!audio) {
    return;
  }
  const now = audio.currentTime;
  for (const [at, pitch] of [
    [0, 880],
    [0.16, 1320],
  ] as const) {
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = pitch;
    volume.gain.setValueAtTime(0.0001, now + at);
    volume.gain.exponentialRampToValueAtTime(0.25, now + at + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.14);
    tone.connect(volume).connect(audio.destination);
    tone.start(now + at);
    tone.stop(now + at + 0.15);
  }
}
function signal() {
  const note = turnNote(chat?.entries ?? [], text);
  if (document.hidden) {
    document.title = `● ${note.title}`;
    return;
  }
  if (localStorage.getItem(SOUND_OFF) !== "true") {
    beep();
    navigator.vibrate?.(note.kind === "done" ? 120 : [80, 60, 80]);
  }
}
/** Tells the app whether the page is in front, so that it sends a push only while it isn't. */
function seen() {
  void post("/api/seen", { visible: !document.hidden, at: Date.now() }).catch(
    () => undefined,
  );
}
// The network back, as after the phone changed it: the page listens anew at once.
window.addEventListener("online", () => appLink.listen());
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    document.title = TITLE;
    appLink.front();
  }
  seen();
});

/**
 * The app serves a newer page than the one that the phone kept: the phone fetches it
 * anew and loads it, once for each build, so that a page can't load again and again.
 */
function renew(build: string) {
  if (staleBuild(BUILD, build, sessionStorage.getItem(BUILD_LOADED))) {
    newer = build;
    loadNewer();
  }
}
/** The newer build that the page loads once nothing of the user's is in its way. */
let newer: string | null = null;
/** Where the page keeps the message that waits while it loads anew. */
const DRAFT = "promptline-draft";
/** Keeps the message that waits over a load of the page; whether the browser had room for it. */
function keepDraft(): boolean {
  try {
    sessionStorage.setItem(DRAFT, JSON.stringify(draftNow()));
    return true;
  } catch {
    // Its photos are more than the browser keeps: the page waits until it is sent.
    return false;
  }
}
/**
 * Loads the newer page, but not under the fingers of the user: while a sheet is open,
 * such as a sketch, while a message is written or on its way, or the live video shows, it
 * waits. The message that waits comes along.
 */
function loadNewer() {
  if (
    newer === null ||
    coming > 0 ||
    sending > 0 ||
    document.activeElement === input ||
    document.body.dataset.shown === "live" ||
    document.querySelector("dialog[open]") ||
    !keepDraft()
  ) {
    return;
  }
  sessionStorage.setItem(BUILD_LOADED, newer);
  newer = null;
  void fetch("/", { cache: "reload" })
    .catch(() => undefined)
    .finally(() => location.reload());
}

/**
 * The address of the events, with the version of the canvas that the phone has, which
 * the app sends not again where it is the same.
 */
const eventsAddress = () =>
  canvas?.version === undefined
    ? "/api/events"
    : `/api/events?canvas=${canvas.version}`;
/** Listens to the app; a phone that isn't paired is asked to scan the QR code or type the code. */
const appLink = new AppLink({
  address: eventsAddress,
  open(address): LinkStream {
    const source = new EventSource(address);
    source.addEventListener("open", seen);
    source.addEventListener("message", (event) =>
      take(JSON.parse((event as MessageEvent<string>).data)),
    );
    return source;
  },
  hello: async () =>
    (await fetch("/api/hello", { signal: AbortSignal.timeout(ANSWER_WITHIN) }))
      .status,
  show(state) {
    link.dataset.state = state;
    showLink();
  },
  away(on) {
    away.hidden = !on;
  },
  paired: showPaired,
  front: () => !document.hidden,
  now: () => Date.now(),
  later(run, ms) {
    const timer = window.setTimeout(run, ms);
    return () => window.clearTimeout(timer);
  },
});
$<HTMLButtonElement>(".away-retry").addEventListener("click", () =>
  appLink.again(),
);

async function pair() {
  // A link that the app on the home screen of an iPhone opened in Safari: it pairs this
  // browser, or it is paired already; either way the page opens on the live video, and
  // its address loses the code. A link used or run out says so above the pairing.
  const handover = handoverCodeOf(location.pathname, location.search);
  if (handover !== null) {
    history.replaceState(null, "", "/");
    liveView.open();
    const answer = await post("/api/handover/take", { code: handover }).catch(
      () => null,
    );
    pairExpired.hidden = answer?.ok === true;
  }
  const code = pairCodeOf(location.hash);
  if (code) {
    history.replaceState(null, "", "/");
    await pairBy(code);
  }
  appLink.listen();
}
/** Pairs the phone by a code; where that fails, a line under the field says why. */
async function pairBy(code: string): Promise<boolean> {
  // What the try before said is no word about this one.
  pairWrong.hidden = true;
  const answer = await post(
    "/api/pair",
    { code },
    AbortSignal.timeout(TAP_WITHIN),
  ).catch(() => null);
  const paired = answer?.ok === true;
  pairWrong.textContent = text(answer ? "phone.pairWrong" : "phone.failed");
  pairWrong.hidden = paired;
  return paired;
}

async function post(
  path: string,
  body: unknown = null,
  signal: AbortSignal | null = null,
) {
  return fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === null ? null : JSON.stringify(body),
    signal,
  });
}

// The six digits of the window, typed where the page has no cookie of the browser,
// as an app on the home screen of an iPhone.
pairForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const code = typedCode(pairInput.value);
  if (!code) {
    pairWrong.textContent = text("phone.pairWrong");
    pairWrong.hidden = false;
    return;
  }
  void pairBy(code).then((paired) => {
    if (paired) {
      pairInput.value = "";
      appLink.listen();
    }
  });
});

// An answer that the agent offered goes as a message, as if it were typed.
replies.addEventListener("click", (event) => {
  const reply = (event.target as Element).closest<HTMLElement>("[data-reply]");
  if (reply?.textContent) {
    const prompt = reply.textContent;
    replied = chat?.entries.at(-1) ?? null;
    replies.innerHTML = "";
    void send({ prompt, files: [], objects: [] });
  }
});

// A picture of the chat, whole, as a tap on it shows it: the pictures of its slideshow
// beside it, which the arrows and a swipe go through.
const viewer = $<HTMLDialogElement>("#viewer");
const viewerPicture = $<HTMLImageElement>(".viewer-picture");
let viewed: Viewed | null = null;
// Whether the viewer shows the pictures of a slideshow, which Use This One chooses from.
let choosing = false;
// Whether it shows the pictures of Pictures and PDFs, which Show in Chat finds in the chat.
let fromMedia = false;
const viewerChoose = $<HTMLButtonElement>(".viewer-choose");
const viewerRegion = $<HTMLButtonElement>(".viewer-region");
const viewerStyle = $<HTMLButtonElement>(".viewer-style");
// The picture chosen of the slideshow that the viewer shows, which can change in one spot.
let viewedChosen: string | null = null;
const viewerFind = $<HTMLButtonElement>(".viewer-find");
const viewerSave = $<HTMLAnchorElement>(".viewer-save");
/** The newest place in the chat that shows a picture; none for one older than the chat of the phone. */
/** Whether the entries that the phone has show a picture, drawn or not. */
function holdsPicture(key: string): boolean {
  return [...older, ...(chat?.entries ?? [])].some((entry) =>
    entry.type === "picture"
      ? entry.key === key
      : (entry.type === "pictures" || entry.type === "views") &&
        entry.keys.includes(key),
  );
}
function pictureInChat(key: string): HTMLElement | undefined {
  return [...messages.querySelectorAll<HTMLElement>("[data-picture]")]
    .filter((tile) => tile.dataset.picture === key)
    .at(-1);
}
function showViewed() {
  if (!viewed) {
    return;
  }
  const { keys, at } = viewed;
  const key = keys[at] as string;
  // A new picture comes whole.
  zoomGesture.reset();
  viewerPicture.src = pictureAddress(key, false);
  // Older than the chat of the phone holds, it loads the chat until it is there.
  viewerFind.hidden = !(fromMedia && (pictureInChat(key) || olderWaiting()));
  viewerSave.href = pictureSaveAddress(key, savedPictureName(key, text));
  viewerPicture.alt =
    keys.length > 1
      ? text("chat.picture", { number: at + 1, count: keys.length })
      : text("chat.chosenPicture");
  $<HTMLElement>(".viewer-count").textContent =
    keys.length > 1 ? `${at + 1} / ${keys.length}` : "";
  for (const step of viewer.querySelectorAll<HTMLElement>(".viewer-step")) {
    step.hidden = keys.length < 2;
  }
  viewerChoose.hidden = !choosing;
  viewerChoose.textContent = text("chat.choosePicture");
  // Under the chosen picture: one spot of it changed, or its style for the project.
  const chosen = choosing && key === viewedChosen;
  viewerRegion.hidden = !chosen;
  viewerStyle.hidden = !chosen;
  viewerStyle.disabled = false;
  viewerStyle.textContent = text("chat.styleReferenceSet");
}
// A link of an answer opens once the user has seen where it leads, as in the window.
messages.addEventListener("click", (event) => {
  const link = (event.target as Element).closest<HTMLAnchorElement>(
    "a.web-link",
  );
  if (
    link &&
    !confirm(
      `${text("chat.link.ask", { site: link.hostname })}\n\n${link.href}`,
    )
  ) {
    event.preventDefault();
  }
});
messages.addEventListener("click", (event) => {
  const tile = (event.target as Element).closest<HTMLElement>("[data-picture]");
  if (!tile?.dataset.picture) {
    return;
  }
  const slides = tile.closest<HTMLElement>("[data-slides]");
  choosing = Boolean(slides);
  fromMedia = false;
  const keys = slides?.dataset.slides?.split(" ") ?? [tile.dataset.picture];
  const chosenAt = slides?.dataset.chosen;
  viewedChosen =
    chosenAt === undefined ? null : (keys[Number(chosenAt)] ?? null);
  viewed = { keys, at: Math.max(0, keys.indexOf(tile.dataset.picture)) };
  showViewed();
  viewer.showModal();
});
for (const step of viewer.querySelectorAll<HTMLButtonElement>(".viewer-step")) {
  step.addEventListener("click", () => {
    if (viewed) {
      viewed = stepViewed(viewed, Number(step.dataset.step));
      showViewed();
    }
  });
}
$<HTMLButtonElement>(".viewer-close").addEventListener("click", () =>
  viewer.close(),
);
// The design as a 3D model to turn, from its entry in the chat or the button under a
// view: one finger turns it, two fingers zoom and move it, and the sliders take it
// apart and move its joints. Its code, model3d.js, loads only when it opens.
const modelSheet = $<HTMLDialogElement>("#model3d");
const modelStage = $<HTMLElement>("#model3d .model3d-stage");
const modelControls = $<HTMLElement>("#model3d .model3d-controls");
let modelView: ModelView | null = null;
/** Counts the openings, so that a slow one that the user closed meanwhile shows nothing. */
let modelOpening = 0;
let modelTimer = 0;
/** The design as a 3D model, from the app, its outlines packed as the view takes them. */
async function fetchModel() {
  const response = await fetch("/api/model");
  if (!response.ok) {
    throw new Error(`${response.status}`);
  }
  return packedModel(await response.json());
}
async function openModel(title: string) {
  modelOpening += 1;
  const mine = modelOpening;
  $<HTMLElement>("#model3d .model3d-title").textContent =
    title || text("model3d.title");
  modelControls.innerHTML = `<p class="model3d-note">${escapeHtml(text("model3d.loading"))}</p>`;
  if (!modelSheet.open) {
    modelSheet.showModal();
  }
  try {
    // An address of its own, not bundled into phone.js: the same build as the page.
    const address = `/model3d.js?v=${BUILD}`;
    const [viewer, model] = await Promise.all([
      import(address) as Promise<typeof import("../model3d/index.ts")>,
      fetchModel(),
    ]);
    if (mine !== modelOpening || !modelSheet.open) {
      return;
    }
    modelView?.dispose();
    modelView = viewer.mountModel(modelStage, modelControls, model, {
      text,
      locale,
      touch: true,
      most: PHONE_PIXELS,
      // The meshes of the parts made off the page, by the same build as the page.
      worker: () =>
        new Worker(`/mesher.js?v=${BUILD}`) as unknown as MeshWorker,
      // Each picture on a face by its key, made small by the app, as the canvas loads it.
      pictureSource: (layer) => canvasPictureAddress(layer.key),
    });
  } catch (error) {
    if (mine === modelOpening) {
      modelControls.innerHTML = `<p class="model3d-note">${escapeHtml(text("model3d.failed", { reason: error instanceof Error ? error.message : String(error) }))}</p>`;
    }
  }
}
async function refreshModel() {
  const view = modelView;
  if (view) {
    try {
      view.update(await fetchModel());
    } catch {
      // The app is away a moment: the view keeps the model that it has.
    }
  }
}
function closeModel() {
  modelOpening += 1;
  window.clearTimeout(modelTimer);
  modelView?.dispose();
  modelView = null;
  modelStage.replaceChildren();
  if (modelSheet.open) {
    modelSheet.close();
  }
}
messages.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLElement>(
    ".model3d-open",
  );
  if (button) {
    void openModel(button.dataset.title ?? "");
  }
});
$<HTMLButtonElement>("#model3d .model3d-close").addEventListener(
  "click",
  closeModel,
);
modelSheet.addEventListener("cancel", (event) => {
  event.preventDefault();
  closeModel();
});
/** How long Show in Chat marks the picture, in ms. */
const MARKED_FOR = 2000;
// Show in Chat: the chat, where the picture is, marked a moment; a picture older than
// the chat of the phone holds loads the chat back to it first.
viewerFind.addEventListener("click", async () => {
  const key = viewed?.keys[viewed.at];
  if (key === undefined) {
    return;
  }
  viewerFind.disabled = true;
  // The blocks back to the picture first, then the chat drawn once.
  if (!pictureInChat(key)) {
    let loaded = false;
    while (!holdsPicture(key) && (await loadOlder(false))) {
      loaded = true;
    }
    if (loaded) {
      showChat();
    }
  }
  const tile = pictureInChat(key);
  viewerFind.disabled = false;
  if (!tile) {
    return;
  }
  viewer.close();
  mediaSheet.close();
  $<HTMLButtonElement>('[data-tab="chat"]').click();
  atEnd = false;
  tile.scrollIntoView({
    block: "center",
    behavior: toEndBehavior(
      matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
  });
  marked = { key, until: Date.now() + MARKED_FOR };
  tile.classList.add("found");
  window.setTimeout(() => {
    marked = null;
    pictureInChat(key)?.classList.remove("found");
  }, MARKED_FOR);
});
// The picture shown chosen, as Use This One does in the window: the chat goes on with it.
viewerChoose.addEventListener("click", () => {
  const key = viewed?.keys[viewed.at];
  if (!key) {
    return;
  }
  viewerChoose.disabled = true;
  void act({ type: "choose", key }, "phone.chooseFailed").then((acted) => {
    if (acted.ok) {
      viewer.close();
    }
    viewerChoose.disabled = false;
  });
});
// A job of pictures in the chat: the time it runs, every second while one runs, and its
// button that cancels it, as in the window. No timer wakes the phone while none runs.
let jobClock: number | undefined;
function clockJobs() {
  const running = (extras?.jobs?.length ?? 0) > 0;
  if (running && jobClock === undefined) {
    jobClock = window.setInterval(() => {
      for (const time of messages.querySelectorAll<HTMLElement>(
        ".picture-job .job-time",
      )) {
        const row = time.closest<HTMLElement>(".picture-job");
        time.textContent = jobTime(
          Math.max(0, Date.now() - Number(row?.dataset.started)),
        );
      }
    }, 1000);
  } else if (!running && jobClock !== undefined) {
    window.clearInterval(jobClock);
    jobClock = undefined;
  }
}
messages.addEventListener("click", (event) => {
  const cancel = (event.target as Element).closest<HTMLButtonElement>(
    "[data-cancel-job]",
  );
  if (!cancel?.dataset.cancelJob) {
    return;
  }
  cancel.disabled = true;
  void act({ type: "cancel-pictures", id: cancel.dataset.cancelJob }).then(
    (acted) => {
      cancel.disabled = !acted.away;
    },
  );
});

// How new pictures come, under the field as in the window: a style for the laser,
// with or without background, and the style of the project, its picture small.
const pictureOptions = $<HTMLElement>(".picture-options");
const pictureStyle = $<HTMLSelectElement>(".picture-style");
const pictureClear = $<HTMLButtonElement>(".picture-clear");
const styleButton = $<HTMLButtonElement>(".style-reference");
const styleSheet = $<HTMLDialogElement>("#style-sheet");
const styleBody = $<HTMLElement>(".style-sheet-body");
function showPictureOptions() {
  const pictures = extras?.pictures;
  pictureOptions.hidden = !pictures;
  if (!pictures) {
    return;
  }
  // Not while the user chooses.
  if (document.activeElement !== pictureStyle) {
    pictureStyle.innerHTML = pictureStyleOptions(
      { pictureStyle: pictures.style },
      locale,
    );
  }
  pictureClear.setAttribute("aria-pressed", String(pictures.clear));
  const reference = pictures.reference;
  styleButton.hidden = !reference;
  styleButton.classList.toggle("off", reference?.on === false);
  const image = styleButton.querySelector("img") as HTMLImageElement;
  if (reference && image.getAttribute("src") !== reference.src) {
    image.src = reference.src;
  }
  if (styleSheet.open) {
    if (reference) {
      showStyleSheet();
    } else {
      styleSheet.close();
    }
  }
}
function pictureChoice(changes: { style?: string; clear?: boolean }) {
  const pictures = extras?.pictures;
  if (!pictures) {
    return;
  }
  void act({
    type: "picture-style",
    style: (changes.style ?? pictures.style) as PhonePictures["style"],
    clear: changes.clear ?? pictures.clear,
  }).then((acted) => {
    if (!acted.ok) {
      pictureStyle.blur();
      showPictureOptions();
    }
  });
}
pictureStyle.addEventListener("change", () =>
  pictureChoice({ style: pictureStyle.value }),
);
pictureClear.addEventListener("click", () => {
  const clear = pictureClear.getAttribute("aria-pressed") !== "true";
  pictureClear.setAttribute("aria-pressed", String(clear));
  pictureChoice({ clear });
});
function showStyleSheet() {
  const reference = extras?.pictures?.reference;
  styleBody.innerHTML = styleMenuHtml(
    reference
      ? { src: reference.src, ...(reference.on ? {} : { off: true as const }) }
      : undefined,
    locale,
  );
}
styleButton.addEventListener("click", () => {
  showStyleSheet();
  styleSheet.showModal();
});
$<HTMLButtonElement>(".style-sheet-close").addEventListener("click", () =>
  styleSheet.close(),
);
styleBody.addEventListener("change", (event) => {
  const use = (event.target as Element).closest<HTMLInputElement>(
    "[data-style-use]",
  );
  if (use) {
    void act({ type: "style-reference", use: use.checked }).then((acted) => {
      use.checked = acted.ok ? use.checked : !use.checked;
    });
  }
});
styleBody.addEventListener("click", (event) => {
  if ((event.target as Element).closest("[data-style-remove]")) {
    styleSheet.close();
    void act({ type: "style-reference", remove: true });
  }
});

// The chosen picture as the style of the project, from the viewer.
viewerStyle.addEventListener("click", () => {
  const key = viewed?.keys[viewed.at];
  if (!key) {
    return;
  }
  viewerStyle.disabled = true;
  void act({ type: "style-reference", key }).then((acted) => {
    if (acted.ok) {
      viewerStyle.textContent = text("chat.styleReference");
    } else {
      viewerStyle.disabled = false;
    }
  });
});

// Change only this, from the viewer: the picture with the spot marked by finger, and
// what changes there; a job of the picture model remakes the spot alone.
const regionSheet = $<HTMLDialogElement>("#region");
const regionForm = $<HTMLFormElement>("#region-form");
let regionPad: RegionPad | null = null;
let regionKey = "";
/** The longest side of the marks that the phone sends, in pixels; the app scales them up. */
const REGION_SIDE = 1024;
viewerRegion.addEventListener("click", async () => {
  const key = viewed?.keys[viewed.at];
  if (!key) {
    return;
  }
  const image = new Image();
  image.src = pictureAddress(key, false);
  try {
    await image.decode();
  } catch {
    toast(text("phone.failed"));
    return;
  }
  regionKey = key;
  regionForm.innerHTML = regionSheetHtml(text);
  const send = regionForm.querySelector(
    '[data-region="send"]',
  ) as HTMLButtonElement;
  const field = regionForm.querySelector(
    ".region-prompt",
  ) as HTMLTextAreaElement;
  const ready = () => {
    send.disabled = !regionPad || regionPad.empty() || !field.value.trim();
  };
  const scale = Math.min(
    1,
    REGION_SIDE / Math.max(image.naturalWidth, image.naturalHeight),
  );
  regionPad?.close();
  regionPad = null;
  regionPad = openRegionPad(regionForm, {
    picture: image,
    width: Math.max(1, Math.round(image.naturalWidth * scale)),
    height: Math.max(1, Math.round(image.naturalHeight * scale)),
    room: { width: innerWidth - 24, height: Math.max(160, innerHeight - 300) },
    changed: ready,
  });
  field.addEventListener("input", ready);
  viewer.close();
  regionSheet.showModal();
});
function closeRegion() {
  regionPad?.close();
  regionPad = null;
  regionSheet.close();
}
regionForm.addEventListener("click", (event) => {
  if ((event.target as Element).closest('[data-region="cancel"]')) {
    closeRegion();
  }
});
regionForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const send = regionForm.querySelector(
    '[data-region="send"]',
  ) as HTMLButtonElement | null;
  const field = regionForm.querySelector(
    ".region-prompt",
  ) as HTMLTextAreaElement | null;
  const problem = regionForm.querySelector(
    ".region-problem",
  ) as HTMLElement | null;
  if (!(regionPad && send && field && problem)) {
    return;
  }
  send.disabled = true;
  const say = (message: string) => {
    problem.textContent = message;
    problem.hidden = false;
    send.disabled = false;
  };
  const mask = await regionPad.mask();
  if (!mask) {
    say(text("region.empty"));
    return;
  }
  try {
    const answer = await post(
      "/api/act",
      {
        type: "region-edit",
        key: regionKey,
        mask: base64Of(mask),
        prompt: field.value,
      },
      AbortSignal.timeout(tapWithin("region-edit")),
    );
    const acted = (await answer.json()) as PhoneActed;
    if (acted.ok) {
      closeRegion();
    } else {
      say(acted.message || text("region.mask"));
    }
  } catch {
    say(text("phone.chooseFailed"));
  }
});
regionSheet.addEventListener("close", () => {
  regionPad?.close();
  regionPad = null;
});

// Two fingers zoom the picture, a double tap takes it in close and back whole, one finger
// moves it while it is large, a wheel zooms; unzoomed, a swipe goes to the next one. The
// zoom belongs to the stage, so an animation plays on under it: src/renderer/phone/zoom.ts.
const viewerStage = $<HTMLElement>(".viewer-stage");
/** The picture that the stage shows now: the canvas of an animation, or the picture. */
function stagePicture(): Size {
  const frame = viewerStage.querySelector<HTMLCanvasElement>(
    "canvas.viewer-picture",
  );
  return frame
    ? { width: frame.width, height: frame.height }
    : {
        width: viewerPicture.naturalWidth,
        height: viewerPicture.naturalHeight,
      };
}
const zoomGesture = new ZoomGesture({
  stage: () => ({
    width: viewerStage.clientWidth,
    height: viewerStage.clientHeight,
  }),
  picture: stagePicture,
  show: (zoom) => {
    viewerStage.style.setProperty("--zoom", String(zoom.scale));
    viewerStage.style.setProperty("--zoom-x", `${zoom.x}px`);
    viewerStage.style.setProperty("--zoom-y", `${zoom.y}px`);
    viewerStage.classList.toggle("zoomed", zoom.scale > 1);
  },
  step: (direction) => {
    if (viewed && viewed.keys.length > 1) {
      viewed = stepViewed(viewed, direction);
      showViewed();
    }
  },
  now: () => performance.now(),
});
/** A pointer of an event, from the top left of the stage. */
function onStage(event: PointerEvent | WheelEvent): Point {
  const box = viewerStage.getBoundingClientRect();
  return { x: event.clientX - box.left, y: event.clientY - box.top };
}
viewerStage.addEventListener("pointerdown", (event) => {
  // The arrows are buttons of their own.
  if ((event.target as Element).closest("button")) {
    return;
  }
  zoomGesture.down(event.pointerId, onStage(event));
});
window.addEventListener("pointermove", (event) => {
  if (zoomGesture.active) {
    zoomGesture.move(event.pointerId, onStage(event));
  }
});
window.addEventListener("pointerup", (event) =>
  zoomGesture.up(event.pointerId, onStage(event)),
);
window.addEventListener("pointercancel", (event) =>
  zoomGesture.cancel(event.pointerId),
);
viewerStage.addEventListener(
  "wheel",
  (event) => {
    event.preventDefault();
    zoomGesture.wheel(
      event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1),
      onStage(event),
    );
  },
  { passive: false },
);
// Neither the browser's own zoom of the page nor the drag of a picture take the fingers.
viewerStage.addEventListener("dragstart", (event) => event.preventDefault());
viewer.addEventListener("gesturestart", (event) => event.preventDefault());
viewer.addEventListener("close", () => zoomGesture.reset());
window.addEventListener("resize", () => zoomGesture.fit());
// An animation of the chat plays at the tempo of the slider under it, and large in the
// viewer at the same tempo: docs/phone.md.
const gifTexts = { text: () => text, locale: () => locale };
gifTempo(
  messages,
  {
    pictures: ".chat-picture.view img",
    key: (picture) =>
      picture.closest<HTMLElement>("[data-picture]")?.dataset.picture,
    bar: (bar, canvas) => canvas.closest(".chat-picture")?.after(bar),
  },
  gifTexts,
);
gifTempo(
  viewer,
  {
    pictures: ".viewer-picture",
    key: () => (viewed && !choosing ? viewed.keys[viewed.at] : undefined),
    bar: (bar, canvas) => canvas.closest(".viewer-stage")?.after(bar),
  },
  gifTexts,
);

// Pictures and PDFs of the whole chat, as in the window: the server lists them, as the
// chat of the phone holds only its newest entries. A picture shows large on a tap,
// with the others beside it; the list follows the chat while it is open.
const mediaSheet = $<HTMLDialogElement>("#media");
const mediaList = $<HTMLElement>("#media .media-list");
let media: PhoneMedia | null = null;
/** The list as it shows, so that the same list doesn't fold the older versions again. */
let mediaShown = "";
/** Whether the list loads, and whether the chat changed meanwhile, which loads it again. */
let mediaLoading = false;
let mediaAgain = false;
function showMedia(always = false) {
  const shown = JSON.stringify(media);
  if (media && (always || shown !== mediaShown)) {
    mediaList.innerHTML = phoneMediaHtml(media, text);
    mediaShown = shown;
  }
}
async function loadMedia() {
  if (mediaLoading) {
    mediaAgain = true;
    return;
  }
  mediaLoading = true;
  try {
    const answer = await fetch("/api/media");
    if (!answer.ok) {
      throw new Error(`${answer.status}`);
    }
    media = (await answer.json()) as PhoneMedia;
    showMedia();
  } catch {
    if (media) {
      toast(text("phone.away"));
    } else {
      mediaList.innerHTML = mediaAwayHtml(text);
    }
  } finally {
    mediaLoading = false;
    if (mediaAgain && mediaSheet.open) {
      mediaAgain = false;
      void loadMedia();
    }
  }
}
$<HTMLButtonElement>(".media-open").addEventListener("click", () => {
  mediaSheet.showModal();
  void loadMedia();
});
$<HTMLButtonElement>(".media-close").addEventListener("click", () =>
  mediaSheet.close(),
);
mediaList.addEventListener("click", (event) => {
  if ((event.target as Element).closest(".media-retry")) {
    void loadMedia();
  }
  const key = (event.target as Element).closest<HTMLElement>("[data-picture]")
    ?.dataset.picture;
  if (!(key && media)) {
    return;
  }
  choosing = false;
  fromMedia = true;
  viewed = {
    keys: media.pictures,
    at: Math.max(0, media.pictures.indexOf(key)),
  };
  showViewed();
  viewer.showModal();
});

// An assembly guide step by step, from the button of its card in the chat or in
// Pictures and PDFs: a step a screen, which Back and Next or a swipe go through, its
// pictures large to zoom with two fingers, as the viewer does, a tick per step, and
// what you need one tap away. Where the user is and the ticks stay on the phone for
// each version of a guide, which opens there again; the screen stays on meanwhile,
// where the browser can keep it on. docs/phone.md
const guideSheet = $<HTMLDialogElement>("#guide");
const guideStage = $<HTMLElement>(".guide-stage");
const guidePicture = $<HTMLImageElement>(".guide-picture");
const guideNeed = $<HTMLElement>(".guide-need");
/** The guide shown, the key of its PDF, where the user is, and which picture of the step shows large. */
let guide: {
  readonly key: string;
  readonly shown: PhoneGuide;
  progress: GuideProgress;
  picture: number;
} | null = null;
/** The lock that keeps the screen on while a guide shows, where the browser gave one. */
let awake: WakeLockSentinel | null = null;
async function keepAwake() {
  if (
    !(guideSheet.open && "wakeLock" in navigator) ||
    document.visibilityState !== "visible" ||
    (awake && !awake.released)
  ) {
    return;
  }
  try {
    const lock = await navigator.wakeLock.request("screen");
    if (guideSheet.open) {
      awake = lock;
    } else {
      // The guide closed while the browser made up its mind.
      void lock.release();
    }
  } catch {
    // The browser keeps the screen on for no page now, such as with the battery low.
    awake = null;
  }
}
function letSleep() {
  void awake?.release().catch(() => {});
  awake = null;
}
document.addEventListener("visibilitychange", () => void keepAwake());
function showGuide() {
  if (!guide) {
    return;
  }
  const { key, shown, progress } = guide;
  const steps = shown.steps.length;
  const step = shown.steps[progress.at];
  const pictures = step?.pictures ?? [];
  guide.picture = Math.min(guide.picture, Math.max(0, pictures.length - 1));
  const name = pictures[guide.picture];
  $<HTMLElement>(".guide-title").textContent = shown.title;
  $<HTMLElement>(".guide-progress").innerHTML = progressHtml(
    progress,
    steps,
    text,
  );
  // A step without a picture shows none, not that of the step before.
  guideStage.hidden = !name;
  if (name && guidePicture.dataset.name !== `${key}/${name}`) {
    zoomGuide.reset();
    guidePicture.src = guidePictureAddress(key, name);
    guidePicture.dataset.name = `${key}/${name}`;
  }
  guidePicture.alt = text("guide.picture", {
    number: guide.picture + 1,
    count: pictures.length,
  });
  $<HTMLElement>(".guide-thumbs").innerHTML = thumbsHtml(
    shown,
    key,
    progress.at,
    guide.picture,
    text,
  );
  $<HTMLElement>(".guide-step").innerHTML = stepHtml(
    shown,
    key,
    progress.at,
    text,
  );
  guideSheet.dataset.step = String(progress.at + 1);
  const ticked = progress.ticks.includes(progress.at);
  const tick = $<HTMLButtonElement>(".guide-tick");
  tick.setAttribute("aria-pressed", String(ticked));
  $<HTMLButtonElement>(".guide-back").disabled = progress.at === 0;
  const last = progress.at === steps - 1;
  $<HTMLElement>(".guide-next span").textContent = text(
    last ? "guide.finish" : "guide.next",
  );
  $<HTMLElement>(".guide-need-list").innerHTML = needHtml(shown, key, text);
}
/** The progress of the guide shown, kept on the phone and shown. */
function guideMoved(progress: GuideProgress) {
  if (!guide) {
    return;
  }
  if (progress.at !== guide.progress.at) {
    guide.picture = 0;
    // Its words from their start, which scroll by themselves on a low screen.
    $<HTMLElement>(".guide-body").scrollTop = 0;
    guideWords.scrollTop = 0;
  }
  guide.progress = progress;
  try {
    localStorage.setItem(progressKey(guide.key), JSON.stringify(progress));
  } catch {
    // A phone that keeps nothing, such as in private browsing, still shows the guide.
  }
  showGuide();
}
function guideStep(direction: 1 | -1) {
  if (!guide) {
    return;
  }
  if (direction === 1 && guide.progress.at === guide.shown.steps.length - 1) {
    guideSheet.close();
    return;
  }
  guideMoved(steppedTo(guide.progress, direction, guide.shown.steps.length));
}
async function openGuide(key: string) {
  let shown: PhoneGuide;
  try {
    const answer = await fetch(guideAddress(key));
    if (!answer.ok) {
      toast(text("guide.gone"));
      return;
    }
    shown = (await answer.json()) as PhoneGuide;
  } catch {
    toast(text("phone.failed"));
    return;
  }
  let kept: string | null = null;
  try {
    kept = localStorage.getItem(progressKey(key));
  } catch {
    // Without a store of its own, the guide starts at its first step.
  }
  guide = {
    key,
    shown,
    progress: progressFrom(kept, shown.steps.length),
    picture: 0,
  };
  guidePicture.removeAttribute("data-name");
  guideNeed.hidden = true;
  showGuide();
  guideSheet.showModal();
  void keepAwake();
}
for (const list of [messages, mediaList]) {
  list.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>(
      ".download-steps",
    );
    if (button?.dataset.guide) {
      void openGuide(button.dataset.guide);
    }
  });
}
$<HTMLButtonElement>(".guide-close").addEventListener("click", () =>
  guideSheet.close(),
);
guideSheet.addEventListener("close", () => {
  letSleep();
  zoomGuide.reset();
});
$<HTMLButtonElement>(".guide-back").addEventListener("click", () =>
  guideStep(-1),
);
$<HTMLButtonElement>(".guide-next").addEventListener("click", () =>
  guideStep(1),
);
$<HTMLButtonElement>(".guide-tick").addEventListener("click", () => {
  if (guide) {
    guideMoved(tickedHere(guide.progress));
  }
});
$<HTMLElement>(".guide-thumbs").addEventListener("click", (event) => {
  const thumb = (event.target as Element).closest<HTMLElement>(
    "[data-picture]",
  );
  if (guide && thumb) {
    guide.picture = Number(thumb.dataset.picture);
    showGuide();
  }
});
$<HTMLButtonElement>(".guide-need-open").addEventListener("click", () => {
  guideNeed.hidden = false;
});
$<HTMLButtonElement>(".guide-need-close").addEventListener("click", () => {
  guideNeed.hidden = true;
});
// The picture of the step zooms as the viewer's does; unzoomed, a swipe on it goes
// to the next step or back, as one on the words under it does.
const zoomGuide = new ZoomGesture({
  stage: () => ({
    width: guideStage.clientWidth,
    height: guideStage.clientHeight,
  }),
  picture: () => ({
    width: guidePicture.naturalWidth,
    height: guidePicture.naturalHeight,
  }),
  show: (zoom) => {
    guideStage.style.setProperty("--zoom", String(zoom.scale));
    guideStage.style.setProperty("--zoom-x", `${zoom.x}px`);
    guideStage.style.setProperty("--zoom-y", `${zoom.y}px`);
    guideStage.classList.toggle("zoomed", zoom.scale > 1);
  },
  step: guideStep,
  now: () => performance.now(),
});
function onGuideStage(event: PointerEvent | WheelEvent): Point {
  const box = guideStage.getBoundingClientRect();
  return { x: event.clientX - box.left, y: event.clientY - box.top };
}
guideStage.addEventListener("pointerdown", (event) =>
  zoomGuide.down(event.pointerId, onGuideStage(event)),
);
window.addEventListener("pointermove", (event) => {
  if (zoomGuide.active) {
    zoomGuide.move(event.pointerId, onGuideStage(event));
  }
});
window.addEventListener("pointerup", (event) =>
  zoomGuide.up(event.pointerId, onGuideStage(event)),
);
window.addEventListener("pointercancel", (event) =>
  zoomGuide.cancel(event.pointerId),
);
guideStage.addEventListener(
  "wheel",
  (event) => {
    event.preventDefault();
    zoomGuide.wheel(
      event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1),
      onGuideStage(event),
    );
  },
  { passive: false },
);
guideStage.addEventListener("dragstart", (event) => event.preventDefault());
guideSheet.addEventListener("gesturestart", (event) => event.preventDefault());
window.addEventListener("resize", () => zoomGuide.fit());
// A swipe across the words of a step goes to the next one or back, as on its picture.
const guideWords = $<HTMLElement>(".guide-step");
let swipeFrom: Point | null = null;
guideWords.addEventListener("pointerdown", (event) => {
  swipeFrom = { x: event.clientX, y: event.clientY };
});
guideWords.addEventListener("pointerup", (event) => {
  const from = swipeFrom;
  swipeFrom = null;
  const direction = from
    ? swipeDirection(from, { x: event.clientX, y: event.clientY })
    : 0;
  if (direction !== 0) {
    guideStep(direction);
  }
});
guideWords.addEventListener("pointercancel", () => {
  swipeFrom = null;
});

/** The line that says why the last message wasn't sent. */
const unsentLine = $<HTMLElement>(".unsent");
/** The last message that came back unsent, with the id that it goes by again. */
let unsent: { readonly id: string; readonly draft: Draft } | null = null;
/** An id of chance for a message; the page over plain HTTP has no crypto.randomUUID. */
const messageId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
/** How many messages are on their way. */
let sending = 0;
/** How long a message with its photos may take to Promptline, in ms. */
const SEND_WITHIN = 60_000;
/** How long one takes before the chat shows that it is on its way, in ms. */
const SHOWN_AFTER = 500;
/**
 * Sends a message. One that didn't go, as Promptline answered with a no or not at all,
 * comes back into the field with its photos and its objects, and a line says why. Sent
 * again, it goes by the id that it had, so that Promptline takes it once where only its
 * answer was lost.
 */
async function send(draft: Draft) {
  const id = unsent && sameDraft(unsent.draft, draft) ? unsent.id : messageId();
  unsentLine.hidden = true;
  sending += 1;
  // One that takes a while, as large photos in a poor Wi-Fi do, shows that it is on its way.
  const soon = window.setTimeout(() => {
    slow = [...slow, draft];
    showChat();
  }, SHOWN_AFTER);
  const answer = await post(
    "/api/chat",
    { ...draft, id },
    AbortSignal.timeout(SEND_WITHIN),
  ).catch(() => null);
  sending -= 1;
  window.clearTimeout(soon);
  if (slow.includes(draft)) {
    slow = slow.filter((each) => each !== draft);
    showChat();
  }
  if (answer?.ok) {
    unsent = null;
    loadNewer();
    return;
  }
  unsent = { id, draft };
  if (replied) {
    // The answers offered come back with it.
    replied = null;
    showChat();
  }
  setDraft(returnedDraft(draft, draftNow()));
  unsentLine.textContent = text(unsentKey(answer?.status ?? null));
  unsentLine.hidden = false;
}
/** The field as high as its lines with its border, so that one line shows no scroll bar. */
function growInput() {
  input.style.height = "";
  if (input.value) {
    input.style.height = `${input.scrollHeight + input.offsetHeight - input.clientHeight}px`;
  }
}
/** The message that waits now, and the one that waits next. */
const draftNow = (): Draft => ({
  prompt: input.value.trim(),
  files: photos,
  objects: picked,
});
function setDraft(draft: Draft) {
  input.value = draft.prompt;
  photos = draft.files;
  picked = draft.objects;
  growInput();
  showPicks();
}
// A message, with the photos chosen; Enter sends it, as Shift+Enter makes a new line.
composer.addEventListener("submit", (event) => {
  event.preventDefault();
  const draft = draftNow();
  sendOnceReady = coming > 0;
  if (sendOnceReady || emptyDraft(draft)) {
    return;
  }
  if (photos.length > PHONE_FILES) {
    toast(text("phone.filesFull", { count: PHONE_FILES }));
    return;
  }
  setDraft({ prompt: "", files: [], objects: [] });
  void send(draft);
});
input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    composer.requestSubmit();
  }
});
input.addEventListener("input", growInput);
input.addEventListener("blur", loadNewer);
stopButton.addEventListener("click", () => void step("/api/stop"));

/** The picture of a canvas packed as a file; null where the browser can't. */
const packed = (paper: HTMLCanvasElement, type: string) =>
  new Promise<Blob | null>((done) => paper.toBlob(done, type, 0.85));
/**
 * A photo of the phone, shrunk to at most 2048 pixels, as JPEG; a picture that is clear
 * somewhere, such as a logo, as PNG, so that it stays clear there and not black.
 */
async function shrink(file: File): Promise<{ name: string; data: string }> {
  // Decoded, packed and turned to text by the browser beside the page, which stays
  // free to scroll and type meanwhile.
  const bitmap = await createImageBitmap(file);
  const size = shrunk(bitmap.width, bitmap.height);
  const paper = document.createElement("canvas");
  paper.width = size.width;
  paper.height = size.height;
  const pen = paper.getContext("2d") as CanvasRenderingContext2D;
  pen.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();
  let type = packedAs(file.type, () => ({
    ...size,
    rgba: new Uint8Array(
      pen.getImageData(0, 0, size.width, size.height).data.buffer,
    ),
  }));
  let picture = await packed(paper, type);
  if (type === "image/png" && (picture?.size ?? PNG_MOST) >= PNG_MOST) {
    // Too large to send clear: on white paper instead.
    pen.globalCompositeOperation = "destination-over";
    pen.fillStyle = "#ffffff";
    pen.fillRect(0, 0, size.width, size.height);
    type = "image/jpeg";
    picture = await packed(paper, type);
  }
  if (!picture) {
    throw new Error("The browser packed no picture.");
  }
  const file64 = picture;
  const url = await new Promise<string>((done, failed) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result as string);
    reader.onerror = () => failed(reader.error);
    reader.readAsDataURL(file64);
  });
  return {
    name: `${file.name.replace(/\.[^.]*$/, "") || "photo"}.${type === "image/png" ? "png" : "jpg"}`,
    data: url.slice(url.indexOf(",") + 1),
  };
}
/** Whether the message has room for one more file; a line says so where it has none. */
function roomForFile(): boolean {
  const room = photos.length + coming < PHONE_FILES;
  if (!room) {
    toast(text("phone.filesFull", { count: PHONE_FILES }));
  }
  return room;
}
// One photo after the other, as several large ones at once take more memory than an
// older phone gives a page.
photoInput.addEventListener("change", async () => {
  const chosen = [...(photoInput.files ?? [])];
  photoInput.value = "";
  const taken = chosen.slice(
    0,
    Math.max(0, PHONE_FILES - photos.length - coming),
  );
  const left = chosen.length - taken.length;
  if (left > 0) {
    toast(text("phone.filesLeft", { left, count: PHONE_FILES }));
  }
  coming += taken.length;
  showPhotos();
  let unread = 0;
  for (const file of taken) {
    const photo = await shrink(file).catch(() => null);
    coming -= 1;
    if (photo) {
      photos = [...photos, photo];
    } else {
      unread += 1;
    }
    showPhotos();
  }
  if (unread > 0) {
    // The message waits for the user, who sent it with these.
    sendOnceReady = false;
    toast(text("phone.filesUnread", { count: unread }));
  }
  if (sendOnceReady && coming === 0) {
    composer.requestSubmit();
  }
});
photoList.addEventListener("click", (event) => {
  const drop = (event.target as Element).closest<HTMLElement>("[data-drop]");
  if (drop) {
    photos = photos.filter((_, at) => at !== Number(drop.dataset.drop));
    showPhotos();
  }
  const unpick = (event.target as Element).closest<HTMLElement>(
    "[data-unpick]",
  );
  if (unpick) {
    picked = picked.filter((id) => id !== unpick.dataset.unpick);
    showPicks();
  }
});
// A sketch by finger: the pad over the whole page, the drawing of the artboard faint
// behind it, or blank paper; its picture goes with the next message as a photo
// does, with the part of the artboard that it lies over.
const sketchSheet = $<HTMLDialogElement>("#sketch");
const sketchForm = $<HTMLFormElement>("#sketch-form");
const sketchOpen = $<HTMLButtonElement>(".sketch-open");
/** What the pad shows behind the strokes, as its list names it. */
let sketchShown = "";
let sketchPad: SketchPad | null = null;
/** A plate of the drawing as the phone shows it, drawn as large as the pad; null where it can't be. */
async function drawingPicture(
  size: { width: number; height: number },
  frame: SketchFrame,
): Promise<HTMLImageElement | null> {
  if (!canvas) {
    return null;
  }
  // An SVG drawn as a picture loads nothing of its own: the pictures of the canvas go
  // into it with their data, those in the frame alone, each as large as it shows on
  // the pad, as the phone got them, which it kept.
  const svg = sketchSvg(canvas, size.width, size.height, frame);
  const urls = new Map<string, string>();
  const wanted = sketchPictures(
    canvas.svg,
    frame,
    size.width * devicePixelRatio,
  );
  await Promise.all(
    [...wanted].map(async ([address, px]) => {
      try {
        const blob = await (await fetch(`${address}&px=${px}`)).blob();
        urls.set(
          address,
          await new Promise<string>((done, failed) => {
            const reader = new FileReader();
            reader.onload = () => done(reader.result as string);
            reader.onerror = () => failed(reader.error);
            reader.readAsDataURL(blob);
          }),
        );
      } catch {
        // Without its data, the picture is left out of the background of the sketch.
      }
    }),
  );
  // As a file of the page, not as an address of its text, which a drawing of thousands
  // of objects makes long.
  const address = URL.createObjectURL(
    new Blob([withPictureData(svg, urls)], { type: "image/svg+xml" }),
  );
  const picture = new Image();
  picture.src = address;
  try {
    await picture.decode();
    return picture;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(address);
  }
}
/** Bytes as base64, as a message of the phone carries its files. */
function base64Of(bytes: Uint8Array): string {
  let binary = "";
  for (let at = 0; at < bytes.length; at += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  }
  return btoa(binary);
}
/** The pad's size on this screen for a frame of the drawing. */
function sketchSize(frame: { width: number; height: number }) {
  return padSize(frame, {
    width: Math.max(200, innerWidth - 24),
    height: Math.max(200, innerHeight - 200),
  });
}
/** The most pictures of the chat that the list of the pad offers, the newest. */
const SKETCH_PICTURES = 8;
/** The pictures of the chat that the list of the pad offers, by their keys, the newest first. */
let sketchKeys: string[] = [];
/** The frame of an animation as it showed when the pad was opened on it, with its number. */
interface SketchStill {
  readonly key: string;
  readonly bitmap: ImageBitmap;
  readonly at: number;
  readonly of: number;
}
let sketchStill: SketchStill | null = null;
/** A picture by its address, loaded; null where the page can't read it. */
async function sketchImage(src: string): Promise<HTMLImageElement | null> {
  const image = new Image();
  image.src = src;
  try {
    await image.decode();
    return image;
  } catch {
    return null;
  }
}
/**
 * The frame that an animation of the chat shows now, copied with its number: large in
 * the viewer, else in the chat; null where none plays.
 */
async function stillOf(key: string): Promise<SketchStill | null> {
  const big =
    viewer.open && viewed?.keys[viewed.at] === key ? viewerPicture : null;
  const inChat = [
    ...messages.querySelectorAll<HTMLElement>(".chat-picture[data-picture]"),
  ]
    .filter((tile) => tile.dataset.picture === key)
    .at(-1)
    ?.querySelector("img");
  for (const picture of [big, inChat]) {
    const still = picture ? shownStill(picture) : null;
    if (still) {
      try {
        const bitmap = await createImageBitmap(still.canvas);
        return { key, bitmap, at: still.at, of: still.of };
      } catch {
        return null;
      }
    }
  }
  return null;
}
/** How many frames a picture of the chat has, as its bytes say: 1 for any but an animation. */
async function framesOf(address: string): Promise<number> {
  try {
    const bytes = new Uint8Array(await (await fetch(address)).arrayBuffer());
    return new TextDecoder().decode(bytes.subarray(0, 3)) === "GIF"
      ? (parseGif(bytes)?.frames.length ?? 1)
      : 1;
  } catch {
    return 1;
  }
}
/**
 * What the pad shows behind the strokes for a choice of its list, as large as the
 * phone leaves room for: a plate of the drawing as it looks lasered, the photo of the
 * bed, or a picture of the chat, whole, of an animation the frame that it showed; null
 * where it can't be shown.
 */
async function sketchGround(value: string): Promise<PadGround | null> {
  const plates = canvas?.plates ?? 1;
  if (value.startsWith("picture:")) {
    const key = sketchKeys[Number(value.slice("picture:".length))];
    if (!key) {
      return null;
    }
    const still = sketchStill?.key === key ? sketchStill : await stillOf(key);
    const address = pictureAddress(key, false);
    const image = still ? null : await sketchImage(address);
    const count = image ? await framesOf(address) : 1;
    const background = still?.bitmap ?? image;
    const frames = still
      ? { at: still.at, of: still.of }
      : count > 1
        ? { at: 1, of: count }
        : null;
    if (!background) {
      return null;
    }
    const size = still
      ? { width: still.bitmap.width, height: still.bitmap.height }
      : {
          width: (image as HTMLImageElement).naturalWidth,
          height: (image as HTMLImageElement).naturalHeight,
        };
    return {
      ...sketchSize(size),
      background,
      frame: null,
      picture: { key, ...(frames ? { still: frames } : {}) },
      label: text("sketch.picture"),
    };
  }
  if (value === "bed") {
    const photo = canvas?.photo;
    const image = photo
      ? await sketchImage(`/api/photo?key=${encodeURIComponent(photo.key)}`)
      : null;
    if (!(canvas && photo && image)) {
      return null;
    }
    const frame = {
      x: photo.x,
      y: photo.y,
      width: photo.width,
      height: photo.height,
    };
    return {
      ...sketchSize(frame),
      background: image,
      frame,
      picture: { bed: true },
      ...(plates > 1 ? { plate: photoPlate(canvas) } : {}),
      label: text("sketch.bed"),
    };
  }
  const plate = Number(value);
  const whole = canvas ? plateFrame(canvas, plate) : null;
  const size = sketchSize(whole ?? { width: 3, height: 4 });
  const background = whole ? await drawingPicture(size, whole) : null;
  return {
    ...size,
    background,
    frame: background ? whole : null,
    ...(plates > 1 && background ? { plate } : {}),
    label: text("sketch.drawing"),
  };
}
/**
 * Opens the pad: over the plate in the middle of the phone's canvas, or over a picture
 * of the chat that Draw on It chose, with the frame of an animation as it showed. Its
 * list offers each plate, the photo of the bed, and the newest pictures of the chat.
 */
async function openSketch(start?: { key: string; still: SketchStill | null }) {
  // What the pad shows loads first, which takes a while in a poor Wi-Fi: another tap
  // meanwhile opens no second pad over the first, on which the user may draw already.
  if (sketchOpen.disabled) {
    return;
  }
  sketchOpen.disabled = true;
  try {
    await fillSketch(start);
  } finally {
    sketchOpen.disabled = false;
  }
}
async function fillSketch(start?: { key: string; still: SketchStill | null }) {
  sketchStill = start?.still ?? null;
  // The plate that the canvas shows in its middle, of a drawing of several, which the
  // user may change in the sheet.
  const plates = canvas?.plates ?? 1;
  const plate =
    canvas && view && shownBox ? plateInView(view, shownBox, canvas) : 0;
  sketchKeys = [
    ...new Set(
      [...messages.querySelectorAll<HTMLElement>("[data-picture]")]
        .map((tile) => tile.dataset.picture as string)
        .reverse(),
    ),
  ].slice(0, SKETCH_PICTURES);
  if (start && !sketchKeys.includes(start.key)) {
    sketchKeys.push(start.key);
  }
  const place = start
    ? `picture:${sketchKeys.indexOf(start.key)}`
    : String(plate);
  const ground =
    (await sketchGround(place)) ??
    ((await sketchGround(String(plate))) as PadGround);
  const places: SketchPlace[] = [
    ...Array.from({ length: plates }, (_, at) => ({
      value: String(at),
      label: plateTitle(text, at, canvas?.names?.[at]),
    })),
    ...(canvas?.photo ? [{ value: "bed", label: text("sketch.bed") }] : []),
    ...sketchKeys.map((_, at) => ({
      value: `picture:${at}`,
      label: text("sketch.pictureNumber", { number: at + 1 }),
      group: text("sketch.pictures"),
    })),
  ];
  sketchShown =
    ground.picture && "key" in ground.picture ? place : String(plate);
  sketchForm.innerHTML = sketchSheetHtml(text, {
    drawing: ground.background !== null,
    places,
    place: sketchShown,
    ...(ground.label ? { ground: ground.label } : {}),
  });
  const add = sketchForm.querySelector(
    '[data-sketch="send"]',
  ) as HTMLButtonElement;
  sketchPad?.close();
  sketchPad = openPad(sketchForm, {
    ...ground,
    changed: (empty) => {
      add.disabled = empty;
    },
  });
  sketchSheet.showModal();
}
sketchOpen.addEventListener("click", () => {
  if (roomForFile()) {
    void openSketch();
  }
});
// Draw on It: the pad over the picture that the viewer shows, of an animation the
// frame shown now.
$<HTMLButtonElement>(".viewer-draw").addEventListener("click", () => {
  const key = viewed?.keys[viewed.at];
  if (!(key && roomForFile())) {
    return;
  }
  void stillOf(key).then((still) => {
    viewer.close();
    mediaSheet.close();
    void openSketch({ key, still });
  });
});
// Another plate or another picture behind the sketch: its strokes stay where they are
// on the paper.
sketchForm.addEventListener("change", async (event) => {
  const select = (event.target as Element).closest<HTMLSelectElement>(
    "[data-sketch-place]",
  );
  if (!(select && sketchPad)) {
    return;
  }
  const pad = sketchPad;
  const place = select.value;
  const ground = await sketchGround(place);
  // The last one chosen shows, whichever loads first.
  if (pad !== sketchPad || select.value !== place) {
    return;
  }
  if (ground) {
    sketchShown = place;
    pad.setGround(ground);
  } else {
    select.value = sketchShown;
    toast(text("phone.failed"));
  }
});
/**
 * Closes the pad, whose keys are its own while it is open, then its sheet: at once, as
 * the sheet tells of its close only a moment later, and a key pressed in that moment,
 * such as Enter in the field, belongs to the page again.
 */
function closeSketch() {
  sketchPad?.close();
  sketchPad = null;
  sketchSheet.close();
}
sketchForm.addEventListener("click", (event) => {
  if ((event.target as Element).closest('[data-sketch="cancel"]')) {
    closeSketch();
  }
});
// Add to Chat: the sketch waits as a chip for the message, which the user writes.
sketchForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const pad = sketchPad;
  const made = await pad?.picture();
  // Once, however often it was tapped while the picture was made.
  if (!made || pad !== sketchPad) {
    return;
  }
  closeSketch();
  photos = [
    ...photos,
    {
      name: `${text("sketch.file")}.png`,
      data: base64Of(made.data),
      sketch: made.note,
    },
  ];
  showPhotos();
  input.focus();
});
sketchSheet.addEventListener("close", () => {
  sketchPad?.close();
  sketchPad = null;
});
// The objects pointed at: on to the chat, to write what to do with them.
ask.addEventListener("click", () => {
  $<HTMLButtonElement>('[data-tab="chat"]').click();
  input.focus();
});

// The canvas: one finger moves it, two zoom it, a double tap fits it, and a tap points
// at an object for the next message, or no more; the buttons undo and redo a step,
// and fit it.
/** Where an event is on the canvas, from the corner of its panel. */
const spotOf = (event: MouseEvent): Spot => {
  const rect = canvasPanel.getBoundingClientRect();
  return [event.clientX - rect.left, event.clientY - rect.top];
};
const fingers = new CanvasFingers({
  view: () => view,
  move: (next) => {
    view = next;
    fitted = false;
    placeCanvas("fingers");
  },
  rest: () => {
    placeCanvas();
    showPicks();
  },
  fit: fitCanvas,
  tap: (at) => {
    const id = pickAt(boxesOf(pickable()), at);
    if (id) {
      picked = toggled(picked, id);
      showPicks();
    }
  },
  now: () => performance.now(),
  later: (run, ms) => {
    const timer = window.setTimeout(run, ms);
    return () => window.clearTimeout(timer);
  },
});
drawing.addEventListener("pointerdown", (event) => {
  // A finger takes the view: it ends a glide to a plate.
  gliding += 1;
  drawing.setPointerCapture(event.pointerId);
  fingers.down(event.pointerId, spotOf(event));
});
drawing.addEventListener("pointermove", (event) =>
  fingers.move(event.pointerId, spotOf(event)),
);
drawing.addEventListener("pointerup", (event) =>
  fingers.up(event.pointerId, spotOf(event)),
);
drawing.addEventListener("pointercancel", (event) =>
  fingers.cancel(event.pointerId),
);
drawing.addEventListener(
  "wheel",
  (event) => {
    event.preventDefault();
    gliding += 1;
    if (view) {
      view = zoomView(view, spotOf(event), Math.exp(-event.deltaY / 300));
      fitted = false;
      placeCanvas("fingers");
      window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => {
        placeCanvas();
        showPicks();
      }, 150);
    }
  },
  { passive: false },
);
for (const button of document.querySelectorAll<HTMLButtonElement>(
  "[data-act]",
)) {
  button.addEventListener("click", () => {
    const act = button.dataset.act;
    if (act === "fit") {
      fitCanvas();
    } else if (act === "look") {
      setLooking(!looking);
    } else if (act === "bed-photo") {
      // The X1 takes its photo with the far camera; the canvas shows it once it is there.
      button.disabled = true;
      button.setAttribute("aria-busy", "true");
      toast(text("phone.bedPhotoTaking"));
      void post(
        "/api/act",
        { type: "bed-photo" },
        AbortSignal.timeout(tapWithin("bed-photo")),
      )
        .then((answer) => answer.json() as Promise<PhoneActed>)
        .then(
          (acted) =>
            toast(
              acted.ok
                ? text("phone.bedPhotoTaken")
                : text("phone.bedPhotoFailed", {
                    message: acted.message ?? "",
                  }),
            ),
          () => toast(text("phone.bedPhotoFailed", { message: "" })),
        )
        .finally(() => {
          button.disabled = false;
          button.removeAttribute("aria-busy");
        });
    } else {
      void step(`/api/${act}`);
    }
  });
}
new ResizeObserver(() => placeCanvas()).observe(drawing);

/** The X1's live video, in its own tab. */
const liveView = phoneLiveView({ text: () => text, toast, post });
/** How long the job on the laser takes, under the video. */
const jobLine = phoneJobLine({ text: () => text, toast });

document.body.dataset.shown = "chat";
localize();
// The message that waited as the page loaded a newer one.
const keptDraft = sessionStorage.getItem(DRAFT);
sessionStorage.removeItem(DRAFT);
if (keptDraft) {
  setDraft(JSON.parse(keptDraft) as Draft);
}
showBell();
void pair();
