/**
 * The updates in the window: a button in the title bar while there is one to get or
 * to restart into, and the sheet that says what is new, downloads it with a bar of
 * progress and offers the restart. Plain functions, so that the tests run them.
 */
import type { UpdateState } from "../main/updates.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { markdownHtml } from "./page.ts";

/** The label of the button in the title bar, or null where it hides. */
export function updateBadge(
  state: UpdateState,
  locale: Locale = "en",
): string | null {
  const text = textOf(locale);
  switch (state.state) {
    case "available":
      return text("update.button");
    case "downloading":
      return `${Math.round(state.percent)} %`;
    case "ready":
      return text("update.restart");
    case "error":
      return state.version ? text("update.button") : null;
    default:
      return null;
  }
}

/** A number of bytes as people read it, such as "84.2 MB". */
export function megabytes(bytes: number, locale: Locale = "en"): string {
  return `${formatNumber(locale, (bytes / 1_000_000).toFixed(1))} MB`;
}

/**
 * What the sheet says of a download: its line and how far its bar is, in percent. Each
 * second brings another, which goes into the sheet as it is, so that the notes stay
 * where they are scrolled to and the button keeps the focus.
 */
export function downloadShown(
  state: Extract<UpdateState, { state: "downloading" }>,
  locale: Locale = "en",
): { readonly line: string; readonly percent: string } {
  return {
    line: textOf(locale)("update.downloading", {
      percent: Math.round(state.percent),
      total: megabytes(state.total, locale),
    }),
    percent: state.percent.toFixed(1),
  };
}

const button = (action: string, label: string, primary = false) =>
  `<button type="button" data-update="${action}"${primary ? ' class="primary"' : ""}>${escapeHtml(label)}</button>`;

/** The sheet of the update as HTML: what it found, what is new, the progress and the buttons. */
export function updateSheetHtml(
  state: UpdateState,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const notes =
    "notes" in state && state.notes
      ? `<h3 class="update-heading">${escapeHtml(text("update.notes"))}</h3><div class="update-notes">${markdownHtml(state.notes)}</div>`
      : "";
  const close = button("close", text("update.close"));
  const line = (words: string) =>
    `<p class="update-status">${escapeHtml(words)}</p>`;
  switch (state.state) {
    case "off":
      return `${line(text("update.off"))}<div class="sheet-buttons">${close}</div>`;
    case "idle":
    case "checking":
      return (
        line(text("update.checking")) +
        `<progress aria-label="${escapeHtml(text("update.checking"))}"></progress>`
      );
    case "current":
      return (
        line(text("update.current", { version: state.version })) +
        `<div class="sheet-buttons">${close}</div>`
      );
    case "available":
      return (
        line(text("update.available", { version: state.version })) +
        notes +
        `<div class="sheet-buttons">${button("later", text("update.later"))}${button("download", text("update.download"), true)}</div>`
      );
    case "downloading": {
      const shown = downloadShown(state, locale);
      return (
        line(shown.line) +
        `<progress max="100" value="${shown.percent}" aria-label="${escapeHtml(text("update.title"))}"></progress>` +
        notes +
        `<div class="sheet-buttons">${button("later", text("update.later"))}</div>`
      );
    }
    case "ready":
      return (
        line(text("update.ready", { version: state.version })) +
        `<progress max="100" value="100" aria-label="${escapeHtml(text("update.title"))}"></progress>` +
        notes +
        `<div class="sheet-buttons">${button("later", text("update.later"))}${button("install", text("update.restart"), true)}</div>`
      );
    case "error":
      return (
        line(text("update.error", { message: state.message })) +
        notes +
        `<div class="sheet-buttons">${close}${state.version ? button("download", text("update.download")) : ""}${button("page", text("update.page"), true)}</div>`
      );
  }
}
