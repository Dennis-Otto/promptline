/**
 * The section of the settings for a library that several computers of the user share: how
 * to begin, or its folder, how it stands and what it holds, with the versions that a
 * later one of another computer took the place of. Plain functions, so that the tests
 * run them without a page.
 */
import { FolderOpen, FolderSync, RefreshCw, Trash2, Undo2 } from "lucide";
import {
  type Locale,
  type MessageKey,
  type Text,
  textOf,
} from "../shared/i18n.ts";
import { SHELVES } from "../shared/library/entries.ts";
import type {
  AsideEntry,
  SharedLibraryState,
} from "../shared/library/shared-library.ts";
import { isSharedSetting } from "../shared/settings.ts";
import { escapeHtml } from "./html.ts";
import { iconSvg } from "./layers.ts";

/** The day and the time of a moment, short, such as 27.12., 05:38. */
function moment(at: number, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "de" ? "de-DE" : "en-GB", {
    day: "numeric",
    month: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(at);
}

/** What the library holds, such as 14 materials, 1 template; shelves with nothing left out. */
function holds(state: SharedLibraryState, locale: Locale, text: Text): string {
  return SHELVES.flatMap((shelf) => {
    const count = state.counts[shelf] ?? 0;
    if (count === 1) {
      const one = text(`sharing.shelf.${shelf}` as MessageKey);
      return [`1 ${locale === "de" ? one : one.toLowerCase()}`];
    }
    return count > 0
      ? [text(`sharing.count.${shelf}` as MessageKey, { count })]
      : [];
  }).join(" · ");
}

/** The name of a version kept aside, with its shelf: a setting by its label. */
function asideName({ shelf, name }: AsideEntry, locale: Locale, text: Text) {
  const label =
    shelf === "settings" && isSharedSetting(name.en)
      ? text(`settings.${name.en}`)
      : name[locale];
  return `${text(`sharing.shelf.${shelf}` as MessageKey)}: ${label}`;
}

const button = (act: string, icon: string, label: string, extra = "") =>
  `<button type="button" class="sharing-act" data-sharing="${act}"${extra}>${icon}<span>${escapeHtml(label)}</span></button>`;

export function sharingHtml(
  state: SharedLibraryState,
  locale: Locale = "en",
  busy = false,
): string {
  const text = textOf(locale);
  const head = `<h3>${escapeHtml(text("sharing.title"))}</h3>`;
  const disabled = busy ? " disabled" : "";
  if (!state.folder) {
    return `${head}<div class="setting sharing"><p class="hint">${escapeHtml(text("sharing.intro"))}</p>${
      state.state === "refused"
        ? `<p class="refusal" role="alert">${escapeHtml(text("sharing.state.refused"))}</p>`
        : ""
    }<div class="sharing-acts">${button("choose", iconSvg(FolderSync), text("sharing.choose"), disabled)}</div></div>`;
  }
  const good = state.state === "ready" || state.state === "waiting";
  const said =
    state.state === "ready" && state.at !== null
      ? text("sharing.state.ready", { time: moment(state.at, locale) })
      : text(
          `sharing.state.${state.state === "ready" ? "waiting" : state.state}` as MessageKey,
        );
  const inside = holds(state, locale, text);
  const asides = state.aside
    .map(
      (each) =>
        `<li><span class="sharing-name">${escapeHtml(asideName(each, locale, text))}<small class="sharing-time">${escapeHtml(moment(each.changed, locale))}</small></span>` +
        `<button type="button" class="sharing-act icon" data-sharing="back" data-file="${escapeHtml(each.file)}" title="${escapeHtml(text("sharing.back"))}" aria-label="${escapeHtml(text("sharing.back"))}"${disabled}>${iconSvg(Undo2)}</button>` +
        `<button type="button" class="sharing-act icon" data-sharing="forget" data-file="${escapeHtml(each.file)}" title="${escapeHtml(text("sharing.forget"))}" aria-label="${escapeHtml(text("sharing.forget"))}"${disabled}>${iconSvg(Trash2)}</button></li>`,
    )
    .join("");
  return (
    `${head}<div class="setting sharing">` +
    `<p class="sharing-folder" title="${escapeHtml(state.folder)}">${escapeHtml(state.folder)}</p>` +
    `<p class="${good ? "hint" : "refusal"}" role="status">${escapeHtml(said)}</p>` +
    (inside ? `<p class="hint">${escapeHtml(inside)}</p>` : "") +
    `<div class="sharing-acts">${button("now", iconSvg(RefreshCw), text("sharing.now"), disabled)}${button("show", iconSvg(FolderOpen), text("sharing.show"))}${button("choose", iconSvg(FolderSync), text("sharing.other"), disabled)}<button type="button" class="sharing-act" data-sharing="leave"${disabled}>${escapeHtml(text("sharing.leave"))}</button></div>` +
    (asides
      ? `<details class="sharing-aside"><summary>${escapeHtml(text("sharing.aside", { count: state.aside.length }))}</summary><p class="hint">${escapeHtml(text("sharing.aside.hint"))}</p><ul class="sharing-list">${asides}</ul></details>`
      : "") +
    "</div>"
  );
}
