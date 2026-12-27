/**
 * The sheet of a list of names for a design with a marked name: the names as they are
 * typed or read from a table, what drawing them takes, each name in the design once it
 * is drawn, with its letters written out above it, and the buttons that draw them, lay
 * the pieces onto the plates and prepare an order of them. As plain functions, so that
 * the tests run them without a page.
 */
import { MAX_LETTERING } from "../shared/document/lettering.ts";
import { outlineBox } from "../shared/document/lettering-edit.ts";
import type { NameList } from "../shared/document/name-list.ts";
import type { Bounds } from "../shared/document/region.ts";
import { MAX_SERIES } from "../shared/document/series.ts";
import { type Locale, type Text, textOf } from "../shared/i18n.ts";
import {
  NAME_DRAFTS,
  type NameLook,
  type NameTile,
  nameTakes,
  nameTakesText,
  readyNames,
} from "../shared/name-look.ts";
import { pictureWhy } from "../shared/picture-why.ts";
import type { PictureModel } from "../shared/settings.ts";
import { resetText } from "../shared/usage-text.ts";
import { escapeHtml } from "./html.ts";

/** How long the sheet waits after a key before it reads the list anew, in milliseconds. */
export const LIST_DELAY = 250;

/** The room round the outline in the picture of a name, as a share of its longer side. */
const MARGIN = 0.03;

const tidy = (value: number) => Math.round(value * 100) / 100;

/** The parts of the sheet that stay as its list changes: the field of the names, its options, and the places of the rest. */
export function namesSheetHtml(
  look: NameLook,
  template: string | null,
  drafts: number,
  locale: Locale,
): string {
  const text = textOf(locale);
  const say = (words: string) => escapeHtml(words);
  const about = template
    ? text("names.template", { template, name: look.base })
    : text("names.design", { name: look.base });
  const fields =
    look.fields.length > 0
      ? ` ${text("names.fields", { fields: look.fields.map((field) => `{${field}}`).join(", ") })}`
      : "";
  const choices = Array.from({ length: NAME_DRAFTS }, (_, at) => at + 1)
    .map(
      (count) =>
        `<option value="${count}"${count === drafts ? " selected" : ""}>${count}</option>`,
    )
    .join("");
  return (
    `<p class="names-about">${say(about)}</p>` +
    `<p class="hint">${say(`${text("names.hint")}${fields}`)}</p>` +
    `<textarea name="names-rows" rows="5" spellcheck="false" aria-label="${say(text("series.rows"))}">${say(look.rows)}</textarea>` +
    `<div class="names-options"><button type="button" data-names="load">${say(text("order.load"))}</button>` +
    '<input type="file" name="names-file" accept=".csv,.tsv,.txt,text/csv,text/plain" hidden>' +
    `<label><span>${say(text("order.each"))}</span><input name="names-each" type="number" min="1" max="${MAX_SERIES}" step="1" value="${look.each}"></label>` +
    `<label title="${say(text("names.draftsHint"))}"><span>${say(text("names.drafts"))}</span><select name="names-drafts">${choices}</select></label></div>` +
    '<div class="names-plan" role="status" aria-live="polite"></div>' +
    '<div class="names-run" hidden></div>' +
    '<p class="refusal" role="alert" hidden></p>' +
    `<p class="hint names-check" hidden>${say(text("names.check"))}</p>` +
    `<ul class="names-grid" aria-label="${say(text("names.list"))}" hidden></ul>` +
    '<div class="sheet-buttons"></div>'
  );
}

/** The rows that a list leaves out, as a line for each reason. */
function skippedText(
  skipped: NameList["skipped"],
  why: "empty" | "long",
  text: Text,
): string[] {
  const rows = skipped
    .filter((each) => each.why === why)
    .map((each) => each.row);
  return rows.length === 0
    ? []
    : [
        text(why === "empty" ? "names.skippedEmpty" : "names.skippedLong", {
          count: rows.length,
          rows: rows.join(", "),
          max: MAX_LETTERING,
        }),
      ];
}

/** What a list makes and what drawing it takes, as HTML, or what is missing for it. */
export function namesPlanHtml(
  look: NameLook,
  model: PictureModel,
  now: number,
  locale: Locale,
): string {
  const text = textOf(locale);
  const { plan, tiles, stopped, run, skipped, tooMany, cut } = look;
  const line = (words: string, warns = false) =>
    `<p class="names-line${warns ? " warn" : ""}">${escapeHtml(words)}</p>`;
  if (tiles.length === 0 && skipped.length === 0 && !tooMany) {
    return line(text("names.empty"));
  }
  const stops = stopped
    ? [
        text("names.stopped", { why: pictureWhy(stopped.why, text) }),
        ...(stopped.resets !== null && stopped.resets > now
          ? [
              text("names.resets", {
                time: resetText(stopped.resets, now, text),
              }),
            ]
          : []),
      ].join(" ")
    : null;
  return [
    line(
      text("names.pieces", { pieces: plan.pieces, names: plan.names }) +
        (run
          ? ""
          : ` ${
              model === "off" && plan.fresh.length > 0
                ? text("pictures.off")
                : nameTakesText(plan.names, nameTakes(plan, model), text)
            }`),
    ),
    ...(stops ? [line(stops, true)] : []),
    ...(cut ? [line(text("names.cut", { max: MAX_SERIES }), true)] : []),
    ...(tooMany
      ? [line(text("order.tooMany", { max: MAX_SERIES }), true)]
      : []),
    ...[
      ...skippedText(skipped, "empty", text),
      ...skippedText(skipped, "long", text),
    ].map((words) => line(words, true)),
  ].join("");
}

/** How far the names are that are drawn now, with its button Stop; empty where none is. */
export function namesRunHtml(look: NameLook, locale: Locale): string {
  const { run, tiles } = look;
  if (!run) {
    return "";
  }
  const text = textOf(locale);
  const of = tiles.filter((tile) => !tile.out).length;
  const at = Math.max(1, of - run.waiting.length);
  const says =
    run.drawing === null
      ? text("names.starting")
      : text("names.running", { at, of, name: run.drawing });
  return (
    `<div><p class="names-says">${escapeHtml(says)}</p>` +
    `<progress class="names-bar" max="${of}" value="${at - 1}" aria-label="${escapeHtml(says)}"></progress>` +
    `<p class="hint">${escapeHtml(text("names.meanwhile"))}</p></div>` +
    `<button type="button" data-names="stop">${escapeHtml(text("names.stop"))}</button>`
  );
}

/** The design with a name in it, as a picture. */
function pictureHtml(d: string): string {
  const box = outlineBox(d) as Bounds;
  const margin = MARGIN * Math.max(box.width, box.height);
  const view = [
    box.x - margin,
    box.y - margin,
    box.width + 2 * margin,
    box.height + 2 * margin,
  ]
    .map(tidy)
    .join(" ");
  return `<svg viewBox="${view}" aria-hidden="true"><path d="${escapeHtml(d)}" fill-rule="evenodd"></path></svg>`;
}

/** How a name stands, in words. */
function stateText({ state, out, own, pieces }: NameTile, text: Text): string {
  if (out) {
    return text("names.state.out");
  }
  if (own) {
    return text("names.state.own");
  }
  return text(`names.state.${state}`, { count: pieces ?? 1 });
}

/**
 * A name of the list as a tile: the name spelled out, how many pieces of it, the design
 * with it, how it stands, and what the user can do with it. `busy` while names are
 * drawn, `large` where the user looks at it closely.
 */
export function nameTileHtml(
  tile: NameTile,
  large: boolean,
  locale: Locale,
): string {
  const text = textOf(locale);
  const { text: name, count, state, d, drafts, draft, why, own, out } = tile;
  const say = (words: string) => escapeHtml(words);
  const act = (kind: string, words: string, title = "") =>
    `<button type="button" data-name-act="${kind}" data-name="${say(name)}" aria-label="${say(text("names.act", { act: title || words, name }))}"${title ? ` title="${say(title)}"` : ""}>${say(words)}</button>`;
  const waits = state === "waiting" || state === "drawing";
  const hint =
    state === "look"
      ? text("names.state.lookHint")
      : why === undefined
        ? ""
        : pictureWhy(why, text);
  return (
    `<li class="names-tile${large ? " large" : ""}" data-state="${out ? "out" : state}">` +
    `<p class="names-name"><strong>${say(name)}</strong>${count > 1 ? `<span>× ${count}</span>` : ""}</p>` +
    (d === undefined
      ? '<div class="names-picture"></div>'
      : `<button type="button" class="names-picture" data-name-act="large" data-name="${say(name)}" aria-expanded="${large}" aria-label="${say(text("names.act", { act: text("names.larger"), name }))}">${pictureHtml(d)}</button>`) +
    `<p class="names-state"${hint ? ` title="${say(hint)}"` : ""}>${say(stateText(tile, text))}${why === undefined ? "" : `<span>${say(hint)}</span>`}</p>` +
    '<div class="names-acts">' +
    (drafts > 1 && !waits
      ? act(
          "next",
          text("names.draft", { at: draft, of: drafts }),
          text("names.next"),
        )
      : "") +
    (own || waits || (d === undefined && state === "new")
      ? ""
      : act("again", text("names.again"))) +
    act(out ? "in" : "out", text(out ? "names.in" : "names.out")) +
    "</div></li>"
  );
}

/** The names that a click on the button draws now: neither drawn, left out nor on their way. */
export function namesToDraw({ tiles }: NameLook): number {
  return tiles.filter(
    (tile) =>
      tile.d === undefined &&
      !tile.out &&
      (tile.state === "new" || tile.state === "failed"),
  ).length;
}

/** The buttons of the sheet: the next step of the list is the blue one. */
export function namesButtonsHtml(
  look: NameLook,
  model: PictureModel,
  locale: Locale,
): string {
  const text = textOf(locale);
  const say = (words: string) => escapeHtml(words);
  const { pieces, missing } = readyNames(look);
  const draw = look.tooMany ? 0 : namesToDraw(look);
  const lay = pieces > 0 && draw === 0 && !look.run;
  return (
    (pieces > 0 && missing > 0
      ? `<p class="hint names-missing">${say(text("names.missing", { count: missing }))}</p>`
      : "") +
    `<button type="button" data-names="close">${say(text("order.close"))}</button>` +
    `<button type="button" data-names="order"${pieces > 0 ? "" : " disabled"}>${say(text("order.menu"))}</button>` +
    `<button type="button" data-names="lay"${lay ? ' class="default"' : ""}${pieces > 0 ? "" : " disabled"}>${say(pieces > 0 ? text("names.lay", { count: pieces }) : text("names.layNone"))}</button>` +
    (draw > 0
      ? `<button type="button" class="default" data-names="draw"${model === "off" ? " disabled" : ""}>${say(text(look.stopped ? "names.goOn" : "names.draw", { count: draw }))}</button>`
      : "")
  );
}
