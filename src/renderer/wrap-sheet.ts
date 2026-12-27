/**
 * The sheet of a picture that goes all the way round a cup: how round and how high the
 * cup is, what the picture shows or which picture of the user's has its ends joined, and
 * what comes of it. As plain functions, so that the tests run them without a page.
 */
import {
  cupOf,
  isRotary,
  ROTARIES,
  type Rotary,
} from "../shared/document/cup.ts";
import { isLaserMachine } from "../shared/document/machines.ts";
import type { Artboard, Cup, Id } from "../shared/document/model.ts";
import {
  formatNumber,
  type Locale,
  type MessageKey,
  textOf,
} from "../shared/i18n.ts";
import type { WrapLook, WrapMade } from "../shared/wrap/look.ts";
import {
  WRAP_EDGES,
  WRAP_JOINS,
  type WrapEdge,
  type WrapJoin,
  type WrapStage,
} from "../shared/wrap/plan.ts";
import type { CupShape } from "./cup-view.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";

/** How the user measures a cup: across it, or round it with a tape. */
export const WRAP_MEASURES = ["across", "round"] as const;
/** What the picture is made of: a wish, or a picture that the user has. */
export const WRAP_SOURCES = ["new", "own"] as const;

/** A picture that the user has, small enough to be joined: its name, its data URL, and its id where it lies in the drawing. */
export interface OwnPicture {
  readonly name: string;
  readonly src: string;
  readonly id?: Id;
}

/** What the sheet shows: each field as typed, and the picture that is made or was. */
export interface WrapSheetState {
  readonly machine: Rotary;
  readonly measure: (typeof WRAP_MEASURES)[number];
  readonly top: string;
  readonly tapers: boolean;
  readonly bottom: string;
  readonly length: string;
  readonly handle: boolean;
  /** How wide what the handle keeps free is, round the cup, in mm. */
  readonly gap: string;
  readonly source: (typeof WRAP_SOURCES)[number];
  readonly own: OwnPicture | null;
  readonly prompt: string;
  readonly edge: WrapEdge;
  readonly join: WrapJoin;
  /** The job that makes a picture now, and what it is at. */
  readonly job: string | null;
  readonly stage: WrapStage | null;
  readonly made: WrapMade | null;
  /** Why the last job made none. */
  readonly why: string | null;
}

/** A mug of 330 ml, as most have one, and how high a print on it is. */
const MUG = { across: 82, length: 90, gap: 45 } as const;

/** The sizes of the sheet, in mm, that it takes: those that the cup of a drawing may have. */
const LIMITS = {
  across: [10, 300],
  length: [5, 400],
  gap: [1, 450],
} as const;

/** The number of a field as it is typed. */
const typed = (value: number, locale: Locale) =>
  formatNumber(locale, Math.round(value * 100) / 100);

/** The sheet as it opens the first time: with the cup of the artboard, else a mug, on the device of the drawing. */
export function wrapSheetStart(
  artboard: Artboard,
  locale: Locale = "en",
): WrapSheetState {
  return withCup(
    {
      machine: isLaserMachine(artboard.machine) ? "x1-rotary" : "o1-rotary",
      measure: "across",
      top: typed(MUG.across, locale),
      tapers: false,
      bottom: typed(MUG.across, locale),
      length: typed(MUG.length, locale),
      handle: false,
      gap: typed(MUG.gap, locale),
      source: "new",
      own: null,
      prompt: "",
      edge: "full",
      join: "auto",
      job: null,
      stage: null,
      made: null,
      why: null,
    },
    artboard,
    locale,
  );
}

/** The sheet with the cup that the artboard lies round, where it lies round one. */
export function withCup(
  state: WrapSheetState,
  artboard: Artboard,
  locale: Locale = "en",
): WrapSheetState {
  if (!isRotary(artboard.machine)) {
    return state;
  }
  const { top, bottom, handle } = cupOf(artboard);
  const as = (across: number) =>
    typed(state.measure === "round" ? across * Math.PI : across, locale);
  return {
    ...state,
    machine: artboard.machine,
    top: as(top),
    tapers: top !== bottom,
    bottom: as(bottom),
    length: typed(artboard.height, locale),
    handle: handle > 0,
    gap:
      handle > 0
        ? typed((handle / 360) * Math.PI * Math.max(top, bottom), locale)
        : state.gap,
  };
}

/** The form of the sheet as HTML, in the language; with why the picture model makes none where it is off. */
export function wrapSheetHtml(
  state: WrapSheetState,
  models: boolean,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const row = (label: MessageKey, control: string, hint?: MessageKey) =>
    `<label class="setting"${hint ? ` title="${escapeHtml(text(hint))}"` : ""}><span>${escapeHtml(text(label))}</span>${control}</label>`;
  const select = (
    name: "machine" | "measure" | "source" | "edge" | "join",
    values: readonly string[],
    hint?: MessageKey,
  ) =>
    row(
      `wrap.${name}`,
      `<select name="${name}">${values
        .map(
          (value) =>
            `<option value="${value}"${value === state[name] ? " selected" : ""}>${escapeHtml(text(`${name === "machine" ? "" : "wrap."}${name}.${value}` as MessageKey))}</option>`,
        )
        .join("")}</select>`,
      hint,
    );
  const check = (name: "tapers" | "handle") =>
    row(
      `wrap.${name}`,
      `<input type="checkbox" role="switch" name="${name}"${state[name] ? " checked" : ""}>`,
    );
  const mm = (name: "top" | "bottom" | "length" | "gap", label: MessageKey) =>
    row(
      label,
      `<span class="with-unit"><input name="${name}" value="${escapeHtml(state[name])}" inputmode="decimal" autocomplete="off"><span class="unit">mm</span></span>`,
    );
  const busy = state.job !== null;
  const own = state.source === "own";
  const wish = `<label class="wrap-wish"><span>${escapeHtml(text(own ? "wrap.scene" : "wrap.prompt"))}</span><textarea name="prompt" rows="4" maxlength="3000" placeholder="${escapeHtml(text(own ? "wrap.sceneHint" : "wrap.promptHint"))}">${escapeHtml(state.prompt)}</textarea></label>`;
  const picture = own
    ? `<div class="setting"><span>${escapeHtml(text("wrap.own"))}</span><span class="papercraft-pick"><span class="papercraft-file">${escapeHtml(state.own?.name ?? text("wrap.noFile"))}</span><button type="button" data-wrap="file">${escapeHtml(text("papercraft.choose"))}</button></span></div>`
    : "";
  return (
    `<div class="settings-group">${select("machine", ROTARIES)}${select("measure", WRAP_MEASURES)}` +
    mm("top", state.tapers ? "wrap.top" : `wrap.wide.${state.measure}`) +
    check("tapers") +
    (state.tapers ? mm("bottom", "wrap.bottom") : "") +
    mm("length", "wrap.length") +
    check("handle") +
    (state.handle ? mm("gap", "wrap.gap") : "") +
    "</div>" +
    `<div class="settings-group">${select("source", WRAP_SOURCES)}${picture}${wish}` +
    `${select("edge", WRAP_EDGES)}${select("join", WRAP_JOINS, "wrap.joinHint")}</div>` +
    // Joined here alone, a picture is there at once.
    (models && own && state.join === "here"
      ? ""
      : `<p class="hint">${escapeHtml(text(models ? "wrap.hint" : "wrap.off"))}</p>`) +
    '<p class="refusal" role="alert" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-wrap="${busy ? "stop" : "close"}">${escapeHtml(text(busy ? "wrap.stop" : "wrap.close"))}</button>` +
    `<button type="submit" class="${state.made ? "" : "default"}"${busy ? " disabled" : ""}>${escapeHtml(text(state.made ? "wrap.again" : own ? "wrap.joinEnds" : "wrap.make"))}</button></div>`
  );
}

/** The state of the sheet from the values of its form, as typed. */
export function wrapSheetState(
  before: WrapSheetState,
  values: Readonly<Record<string, string>>,
  locale: Locale = "en",
): WrapSheetState {
  const among = <T extends string>(
    list: readonly T[],
    value: string | undefined,
    or: T,
  ): T => (list.includes(value as T) ? (value as T) : or);
  const measure = among(WRAP_MEASURES, values.measure, before.measure);
  const flag = (value: string | undefined, or: boolean) =>
    value === undefined ? or : value === "true";
  // The same cup measured the other way.
  const size = (value: string) => {
    const read = measure === before.measure ? null : parseMm(value);
    return read === null
      ? value
      : typed(measure === "round" ? read * Math.PI : read / Math.PI, locale);
  };
  return {
    ...before,
    machine: among(ROTARIES, values.machine, before.machine),
    measure,
    top: size(values.top ?? before.top),
    tapers: flag(values.tapers, before.tapers),
    bottom: size(values.bottom ?? before.bottom),
    length: values.length ?? before.length,
    handle: flag(values.handle, before.handle),
    gap: values.gap ?? before.gap,
    source: among(WRAP_SOURCES, values.source, before.source),
    prompt: values.prompt ?? before.prompt,
    edge: among(WRAP_EDGES, values.edge, before.edge),
    join: among(WRAP_JOINS, values.join, before.join),
  };
}

/** The cup of the sheet and how high the print is along it, or why its sizes are none. */
export function wrapCup(
  state: WrapSheetState,
  locale: Locale = "en",
): { readonly cup: Cup; readonly length: number } | string {
  const text = textOf(locale);
  const factor = state.measure === "round" ? Math.PI : 1;
  const read = (
    name: "top" | "bottom" | "length" | "gap",
    [least, most]: readonly [number, number],
    label: MessageKey,
  ) => {
    const value = parseMm(state[name]);
    return value === null || value < least || value > most
      ? text("papercraft.refused", {
          field: text(label),
          least: typed(least, locale),
          most: typed(most, locale),
        })
      : value;
  };
  const across = [
    LIMITS.across[0] * factor,
    LIMITS.across[1] * factor,
  ] as const;
  const top = read(
    "top",
    across,
    state.tapers ? "wrap.top" : `wrap.wide.${state.measure}`,
  );
  const bottom = state.tapers ? read("bottom", across, "wrap.bottom") : top;
  const length = read("length", LIMITS.length, "wrap.length");
  const gap = state.handle ? read("gap", LIMITS.gap, "wrap.gap") : 0;
  for (const each of [top, bottom, length, gap]) {
    if (typeof each === "string") {
      return each;
    }
  }
  const cup = {
    top: (top as number) / factor,
    bottom: (bottom as number) / factor,
  };
  const round = Math.PI * Math.max(cup.top, cup.bottom);
  const handle = Math.round(((gap as number) / round) * 3600) / 10;
  return handle > 180
    ? text("wrap.wideHandle")
    : { cup: { ...cup, handle }, length: length as number };
}

/** The cup that the sheet shows while its sizes are typed; the one before where they are none. */
export function wrapShape(state: WrapSheetState, before: CupShape): CupShape {
  const read = wrapCup(state);
  return typeof read === "string"
    ? before
    : { ...read.cup, length: read.length };
}

/** What the sheet asks of the main process, or why it can't. */
export function wrapSheetAsk(
  state: WrapSheetState,
  locale: Locale = "en",
): Record<string, unknown> | string {
  const text = textOf(locale);
  const read = wrapCup(state, locale);
  if (typeof read === "string") {
    return read;
  }
  const prompt = state.prompt.trim();
  const own = state.source === "own" ? state.own : null;
  if (state.source === "own" ? own === null : prompt === "") {
    return text(state.source === "own" ? "wrap.noOwn" : "wrap.noPrompt");
  }
  return {
    ...read,
    machine: state.machine,
    prompt,
    edge: state.edge,
    join: state.join,
    ...(own ? { picture: own.src, instead: own.id } : {}),
  };
}

/**
 * The sheet once the main process told of a picture: what its own job is at, and what it
 * made or why not; and a picture that the agent had made, while the sheet makes none.
 */
export function wrapHeard(
  state: WrapSheetState,
  look: WrapLook,
): WrapSheetState {
  const mine = state.job === look.job;
  if (state.job !== null && !mine) {
    return state;
  }
  if ("made" in look) {
    return { ...state, job: null, stage: null, why: null, made: look.made };
  }
  if (!mine) {
    return state;
  }
  return "stage" in look
    ? { ...state, stage: look.stage }
    : { ...state, job: null, stage: null, why: look.why };
}

/** The way round that lies in front as the sheet shows a new picture: the join, or, where a handle keeps the ends apart, its middle. */
export function wrapFront(shape: Pick<CupShape, "handle">): number {
  return shape.handle > 0 ? 0.5 : 0;
}

/** The way round that lies in front after the pointer moved so far over a view so wide, or a key was pressed. */
export function wrapTurned(front: number, by: number): number {
  const turned = (front + by) % 1;
  return turned < 0 ? turned + 1 : turned;
}
