/**
 * The print passes of a picture on the O1 in the inspector: "Print 1, Print 2 …", each
 * a print of its own on the same object at the same place, with its eye, its ink and,
 * for the pass being edited, the tools of its mask: what it starts from, colours picked
 * on the canvas to take off or on, a brush, invert, holes filled, specks taken away,
 * grown or shrunk, its edge smoothed. Above them the presets, such as acrylic printed
 * from behind, and below them aligning to the print before, the look on the material
 * and opening a print in xTool Studio. Plain functions, so that the tests run them
 * without a page; the page keeps which pass is being edited and its tools (PassUi).
 */
import { ArrowDown, ArrowUp, Eye, EyeOff, X } from "lucide";
import type { MarkStates } from "../shared/device-tests.ts";
import type { Picture } from "../shared/document/model.ts";
import type { Point } from "../shared/document/path-data.ts";
import { onO1Plate } from "../shared/document/plate-passes.ts";
import {
  type BrushStroke,
  type ColorPick,
  EVEN_INKS,
  FINISHES,
  HIGH_INKS,
  inkedPass,
  MASK_LIMITS,
  MASK_STARTS,
  MAX_CHOKE,
  MAX_PASSES,
  MAX_PICKS,
  MAX_STROKE_POINTS,
  MAX_STROKES,
  mirrored,
  movedPass,
  newPass,
  PASS_INKS,
  PASS_PRESETS,
  type PassMask,
  type PassPreset,
  PICK_TOLERANCE,
  type PrintPass,
  type PrintPasses,
  passesStep,
  presetPasses,
  THICKNESS_LIMITS,
  tidyPass,
  VARNISH_INKS,
  WHITE_INKS,
  withoutPass,
  withPass,
} from "../shared/document/print-passes.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { markWords } from "./device-mark.ts";
import { escapeHtml } from "./html.ts";
import { iconSvg } from "./layers.ts";
import type { Edit } from "./tools/shapes.ts";

/** What a click on the canvas does to the mask of the pass being edited. */
export const PASS_TOOLS = ["pick", "pick-keep", "brush", "brush-off"] as const;
export type PassTool = (typeof PASS_TOOLS)[number];

/** How the canvas shows the prints on the scan of the board: with the white, or without. */
export const PASS_LOOKS = ["white", "bare"] as const;
export type PassLook = (typeof PASS_LOOKS)[number];

/** What the page keeps of the stack: the pass being edited, its tool and the look on the material. */
export interface PassUi {
  readonly active: number;
  readonly tool: PassTool | null;
  /** How far a picked colour may lie from the one clicked, in %. */
  readonly tolerance: number;
  /** Whether a pick takes only the area that it reaches without a gap. */
  readonly connected: boolean;
  /** How wide the brush is, in mm. */
  readonly brush: number;
  readonly look: PassLook | null;
  /** What the last alignment or opening said. */
  readonly note: string;
  /** What the user's tests of their O1 said of the prints; none tested without it. */
  readonly marks?: MarkStates;
}

export const PASS_UI: PassUi = {
  active: 0,
  tool: null,
  tolerance: PICK_TOLERANCE,
  connected: true,
  brush: 3,
  look: null,
  note: "",
};

/** The stack of a picture on a plate of the O1, as the inspector shows it. */
export interface PassStack {
  readonly passes: PrintPasses | null;
  /** Whether the board has a scan, which aligning and the look on the material need. */
  readonly scan: boolean;
  readonly ui: PassUi;
}

/** The stack of a picture, where it lies on a plate of the O1; null elsewhere. */
export function passStackOf(
  document: Parameters<typeof onO1Plate>[0],
  picture: Picture,
): PassStack | null {
  return onO1Plate(document, picture)
    ? {
        passes: picture.passes ?? null,
        scan: document.bed?.photo?.camera === "board",
        ui: PASS_UI,
      }
    : null;
}

/** The pass being edited, within the stack. */
export function activeOf(passes: PrintPasses, ui: PassUi): number {
  return Math.min(Math.max(0, ui.active), passes.passes.length - 1);
}

/** A number with a decimal comma in German. */
function shown(locale: Locale, value: number | undefined): string {
  return value === undefined ? "" : formatNumber(locale, String(value));
}

/** A pop-up button of choices, its value chosen. */
function choices(
  field: string,
  label: string,
  options: readonly { value: string; label: string }[],
  value: string,
): string {
  return (
    `<label class="field pass-field"><span class="label">${escapeHtml(label)}</span>` +
    `<select class="pass-value" data-pass-field="${field}" aria-label="${escapeHtml(label)}">` +
    options
      .map(
        (option) =>
          `<option value="${option.value}"${option.value === value ? " selected" : ""}>${escapeHtml(option.label)}</option>`,
      )
      .join("") +
    "</select></label>"
  );
}

/** A field of a number. */
function number(field: string, label: string, value: string): string {
  return (
    `<label class="field pass-field"><span class="label">${escapeHtml(label)}</span>` +
    `<input class="pass-value" data-pass-field="${field}" value="${escapeHtml(value)}" inputmode="decimal" spellcheck="false" autocomplete="off" aria-label="${escapeHtml(label)}"></label>`
  );
}

/** A button of the stack, by what it does. */
function button(made: {
  readonly act: string;
  readonly label: string;
  readonly pressed?: boolean;
  readonly disabled?: boolean;
  readonly icon?: string;
  readonly kind?: string;
}): string {
  const pressed =
    made.pressed === undefined ? "" : ` aria-pressed="${made.pressed}"`;
  const body = made.icon ?? escapeHtml(made.label);
  const named = made.icon
    ? ` aria-label="${escapeHtml(made.label)}" title="${escapeHtml(made.label)}"`
    : "";
  const kind = made.kind ? ` class="${made.kind}"` : "";
  return `<button type="button"${kind} data-act="${made.act}"${pressed}${named}${made.disabled ? " disabled" : ""}>${body}</button>`;
}

/** The stack in the inspector. */
export function passStackHtml(stack: PassStack, locale: Locale = "en"): string {
  const text = textOf(locale);
  const presets = PASS_PRESETS.map((preset) =>
    button({
      act: `pass:preset:${preset}`,
      label: text(`pass.preset.${preset}`),
    }),
  ).join("");
  const { passes, ui } = stack;
  const mark = markWords(
    "o1-passes",
    ui.marks ?? {},
    text("laser.experimentalO1Hint"),
    locale,
  );
  const title =
    `<span class="title">${escapeHtml(text("pass.title"))}` +
    (mark
      ? ` <em class="pass-experimental" title="${escapeHtml(mark.hint)}">${escapeHtml(mark.label)}</em>`
      : "") +
    "</span>";
  if (!passes) {
    return (
      `<div class="passes">${title}<p class="hint">${escapeHtml(text("pass.none"))}</p>` +
      `<div class="actions">${presets}${button({ act: "pass:add", label: text("pass.add") })}</div></div>`
    );
  }
  const active = activeOf(passes, ui);
  const inks = PASS_INKS.map((ink) => ({
    value: ink,
    label: text(`pass.ink.${ink}`),
  }));
  const rows = passes.passes
    .map((pass, at) => {
      const name = pass.name ?? text("pass.print", { at: at + 1 });
      const extra = [
        VARNISH_INKS.includes(pass.ink)
          ? choices(
              "finish",
              text("pass.finish"),
              FINISHES.filter(
                (finish) => pass.ink === "varnish" || finish !== "gold",
              ).map((finish) => ({
                value: finish,
                label: text(`pass.finish.${finish}`),
              })),
              pass.finish ?? "matte",
            )
          : "",
        WHITE_INKS.includes(pass.ink)
          ? number("choke", text("pass.choke"), shown(locale, pass.choke ?? 0))
          : "",
        HIGH_INKS.includes(pass.ink)
          ? number(
              "thickness",
              text("pass.thickness"),
              shown(locale, pass.thickness),
            )
          : "",
      ].join("");
      return (
        `<div class="pass" data-pass-at="${at}"${at === active ? ' aria-current="true"' : ""}>` +
        `<div class="pass-head">` +
        button({
          act: `pass:select:${at}`,
          label: name,
          pressed: at === active,
          kind: "pass-name",
        }) +
        button({
          act: `pass:eye:${at}`,
          label: text(pass.hidden ? "pass.show" : "pass.hide", { name }),
          pressed: !pass.hidden,
          icon: iconSvg(pass.hidden ? EyeOff : Eye),
        }) +
        button({
          act: `pass:up:${at}`,
          label: text("pass.up"),
          disabled: at === 0,
          icon: iconSvg(ArrowUp),
        }) +
        button({
          act: `pass:down:${at}`,
          label: text("pass.down"),
          disabled: at === passes.passes.length - 1,
          icon: iconSvg(ArrowDown),
        }) +
        button({
          act: `pass:remove:${at}`,
          label: text("pass.remove", { name }),
          icon: iconSvg(X),
        }) +
        "</div>" +
        choices("ink", text("pass.ink"), inks, pass.ink) +
        extra +
        button({ act: `pass:open:${at}`, label: text("pass.open") }) +
        "</div>"
      );
    })
    .join("");
  const pass = passes.passes[active] as PrintPass;
  const mask = pass.mask;
  const tools = PASS_TOOLS.map((tool) =>
    button({
      act: `pass:tool:${tool}`,
      label: text(`pass.tool.${tool}`),
      pressed: ui.tool === tool,
    }),
  ).join("");
  const maskTools =
    `<div class="pass-mask"><span class="title">${escapeHtml(text("pass.mask", { name: pass.name ?? text("pass.print", { at: active + 1 }) }))}</span>` +
    choices(
      "start",
      text("pass.start"),
      MASK_STARTS.map((start) => ({
        value: start,
        label: text(`pass.start.${start}`),
      })),
      mask.start,
    ) +
    `<div class="actions">${tools}</div>` +
    // What a tool chosen does on the canvas.
    (ui.tool
      ? `<p class="hint">${escapeHtml(text(ui.tool.startsWith("pick") ? "pass.hint.pick" : "pass.hint.brush"))}</p>`
      : "") +
    number("tolerance", text("pass.tolerance"), shown(locale, ui.tolerance)) +
    `<label class="action-check"><input type="checkbox" data-pass-field="connected"${ui.connected ? " checked" : ""}> ${escapeHtml(text("pass.connected"))}</label>` +
    number("brush", text("pass.brush"), shown(locale, ui.brush)) +
    number(
      "fillHoles",
      text("pass.fillHoles"),
      shown(locale, mask.fillHoles ?? 0),
    ) +
    number("specks", text("pass.specks"), shown(locale, mask.specks ?? 0)) +
    number("grow", text("pass.grow"), shown(locale, mask.grow ?? 0)) +
    number("smooth", text("pass.smooth"), shown(locale, mask.smooth ?? 0)) +
    `<div class="actions">` +
    button({
      act: "pass:invert",
      label: text("pass.invert"),
      pressed: mask.invert === true,
    }) +
    button({ act: "pass:clear-mask", label: text("pass.clearMask") }) +
    "</div></div>";
  const note = ui.note
    ? `<p class="hint pass-note" role="status">${escapeHtml(ui.note)}</p>`
    : "";
  return (
    `<div class="passes">${title}` +
    `<div class="actions">${presets}</div>` +
    `<div class="actions">${button({ act: "pass:mirror", label: text("pass.mirror"), pressed: passes.mirror === true })}</div>` +
    rows +
    `<div class="actions">${button({ act: "pass:add", label: text("pass.add"), disabled: passes.passes.length >= MAX_PASSES })}</div>` +
    maskTools +
    `<div class="actions">` +
    button({
      act: "pass:align",
      label: text("pass.align"),
      disabled: !stack.scan,
    }) +
    PASS_LOOKS.map((look) =>
      button({
        act: `pass:look:${look}`,
        label: text(`pass.look.${look}`),
        // Without a scan of the board, on grey.
        pressed: ui.look === look,
      }),
    ).join("") +
    button({ act: "pass:open-all", label: text("pass.openAll") }) +
    `</div>${note}</div>`
  );
}

/** What a button or a field of the stack does. */
export type PassAction =
  /** A step of the drawing, and the stack's state after it. */
  | { readonly kind: "edit"; readonly edit: Edit; readonly ui: PassUi }
  /** Only the stack's state changes. */
  | { readonly kind: "ui"; readonly ui: PassUi }
  /** Opens a print in xTool Studio, or all of them, counted from 0. */
  | { readonly kind: "open"; readonly pass?: number }
  /** Lays the picture onto its print on the scan of the board. */
  | { readonly kind: "align" };

const LABEL = "Change the print passes";

/** The step that gives the picture these passes, the stack's state after it. */
function edited(
  picture: Picture,
  passes: PrintPasses | undefined,
  ui: PassUi,
): PassAction {
  return {
    kind: "edit",
    edit: { label: LABEL, operations: [passesStep(picture, passes)] },
    ui,
  };
}

/** A mask with fields that are undefined taken away. */
function tidyMask(
  mask: {
    readonly [key in keyof PassMask]: PassMask[key] | undefined;
  },
): PassMask {
  return Object.fromEntries(
    Object.entries(mask).filter(([, each]) => each !== undefined),
  ) as unknown as PassMask;
}

/** The passes with the mask of the pass being edited changed. */
function masked(
  passes: PrintPasses,
  ui: PassUi,
  change: (mask: PassMask) => {
    readonly [key in keyof PassMask]: PassMask[key] | undefined;
  },
): PrintPasses {
  return withPass(passes, activeOf(passes, ui), (pass) => ({
    ...pass,
    mask: tidyMask(change(pass.mask)),
  }));
}

/** What a button of the stack does, by its act; null for one that isn't the stack's. */
export function passAct(
  picture: Picture,
  act: string,
  ui: PassUi,
): PassAction | null {
  const [, what, arg = ""] = act.split(":");
  const at = Number(arg);
  const passes = picture.passes;
  if (what === "preset") {
    const made = presetPasses(arg as PassPreset);
    return edited(picture, made, {
      ...ui,
      active: made.passes.length - 1,
      tool: null,
    });
  }
  if (what === "add") {
    const next = passes
      ? { ...passes, passes: [...passes.passes, newPass("white")] }
      : { passes: [newPass("color-white")] };
    return edited(picture, next, { ...ui, active: next.passes.length - 1 });
  }
  if (what === "open-all") {
    return { kind: "open" };
  }
  if (what === "align") {
    return { kind: "align" };
  }
  if (what === "look") {
    return {
      kind: "ui",
      ui: { ...ui, look: ui.look === arg ? null : (arg as PassLook) },
    };
  }
  if (what === "tool") {
    return {
      kind: "ui",
      ui: { ...ui, tool: ui.tool === arg ? null : (arg as PassTool) },
    };
  }
  if (!passes) {
    return null;
  }
  switch (what) {
    case "select":
      return { kind: "ui", ui: { ...ui, active: at } };
    case "open":
      return { kind: "open", pass: at };
    case "eye":
      return edited(
        picture,
        withPass(passes, at, (pass) =>
          tidyPass({ ...pass, hidden: pass.hidden ? undefined : true }),
        ),
        ui,
      );
    case "up":
    case "down": {
      const to = what === "up" ? at - 1 : at + 1;
      return edited(picture, movedPass(passes, at, to), { ...ui, active: to });
    }
    case "remove":
      return edited(picture, withoutPass(passes, at), {
        ...ui,
        // The pass being edited stays it, also where one before it goes.
        active: Math.max(
          0,
          Math.min(
            at < ui.active ? ui.active - 1 : ui.active,
            passes.passes.length - 2,
          ),
        ),
        tool: passes.passes.length > 1 ? ui.tool : null,
      });
    case "mirror":
      return edited(picture, mirrored(passes, !passes.mirror), ui);
    case "invert":
      return edited(
        picture,
        masked(passes, ui, (mask) => ({
          ...mask,
          invert: mask.invert ? undefined : true,
        })),
        ui,
      );
    case "clear-mask":
      return edited(
        picture,
        masked(
          passes,
          ui,
          () =>
            newPass((passes.passes[activeOf(passes, ui)] as PrintPass).ink)
              .mask,
        ),
        ui,
      );
    default:
      return null;
  }
}

/** A number typed into a field, with a decimal comma or point; null for none. */
function typedNumber(value: string): number | null {
  const parsed = Number(value.trim().replace(",", "."));
  return value.trim() !== "" && Number.isFinite(parsed) ? parsed : null;
}

/** Whether a number lies within limits. */
function within(value: number | null, [low, high]: readonly [number, number]) {
  return value !== null && value >= low && value <= high;
}

/**
 * What a field of the stack does with what was typed or chosen in it, in the row of a
 * pass where it lies there; null for a value that it can't take.
 */
export function passField(
  picture: Picture,
  field: string,
  value: string,
  row: number | null,
  ui: PassUi,
): PassAction | null {
  const typed = typedNumber(value);
  // The fields of the tools of the canvas, which the stack keeps.
  if (field === "tolerance") {
    return within(typed, [0, 100])
      ? { kind: "ui", ui: { ...ui, tolerance: typed as number } }
      : null;
  }
  if (field === "brush") {
    return within(typed, MASK_LIMITS.brush)
      ? { kind: "ui", ui: { ...ui, brush: typed as number } }
      : null;
  }
  if (field === "connected") {
    return { kind: "ui", ui: { ...ui, connected: value === "true" } };
  }
  const passes = picture.passes;
  if (!passes) {
    return null;
  }
  const at = row ?? activeOf(passes, ui);
  const pass = passes.passes[at] as PrintPass;
  const changed = (next: PrintPass) =>
    edited(
      picture,
      withPass(passes, at, () => next),
      ui,
    );
  switch (field) {
    case "ink":
      return PASS_INKS.includes(value as PrintPass["ink"])
        ? changed(inkedPass(pass, value as PrintPass["ink"]))
        : null;
    case "finish":
      return FINISHES.includes(value as never) &&
        (pass.ink === "varnish" || value !== "gold")
        ? changed({ ...pass, finish: value as PrintPass["finish"] & string })
        : null;
    case "choke":
      return within(typed, [0, MAX_CHOKE])
        ? changed(tidyPass({ ...pass, choke: typed || undefined }))
        : null;
    case "thickness":
      return within(typed, THICKNESS_LIMITS)
        ? changed({ ...pass, thickness: typed as number })
        : null;
    case "start":
      return MASK_STARTS.includes(value as never)
        ? changed({
            ...pass,
            mask: { ...pass.mask, start: value as PassMask["start"] },
          })
        : null;
    case "fillHoles":
    case "specks":
    case "grow":
    case "smooth": {
      const limits =
        field === "grow"
          ? MASK_LIMITS.grow
          : field === "smooth"
            ? MASK_LIMITS.smooth
            : MASK_LIMITS.area;
      return within(typed, limits)
        ? changed({
            ...pass,
            mask: tidyMask({ ...pass.mask, [field]: typed || undefined }),
          })
        : null;
    }
    default:
      return null;
  }
}

/**
 * The step that a click of a tool that picks makes: the colour at a point of the
 * picture, as shares of it, taken off the mask of the pass being edited or onto it;
 * null where the mask has as many picks as it takes.
 */
export function pickEdit(
  picture: Picture,
  ui: PassUi,
  [x, y]: Point,
  color: string,
): PassAction | null {
  const passes = picture.passes;
  const pass = passes?.passes[activeOf(passes, ui)];
  if (!passes || !pass || (pass.mask.picks?.length ?? 0) >= MAX_PICKS) {
    return null;
  }
  const pick: ColorPick = {
    x: Math.round(x * 10_000) / 10_000,
    y: Math.round(y * 10_000) / 10_000,
    color,
    tolerance: ui.tolerance,
    connected: ui.connected,
    keep: ui.tool === "pick-keep",
  };
  return edited(
    picture,
    masked(passes, ui, (mask) => ({
      ...mask,
      picks: [...(mask.picks ?? []), pick],
    })),
    ui,
  );
}

/**
 * The step that a stroke of the brush makes: its points, as shares of the picture,
 * at most MAX_STROKE_POINTS of them, onto the mask of the pass being edited or off it;
 * null where the mask has as many strokes as it takes.
 */
export function strokeEdit(
  picture: Picture,
  ui: PassUi,
  points: readonly Point[],
): PassAction | null {
  const passes = picture.passes;
  const pass = passes?.passes[activeOf(passes, ui)];
  if (
    !passes ||
    !pass ||
    points.length === 0 ||
    (pass.mask.strokes?.length ?? 0) >= MAX_STROKES
  ) {
    return null;
  }
  const every = Math.ceil(points.length / MAX_STROKE_POINTS);
  const stroke: BrushStroke = {
    points: points
      .filter((_, at) => at % every === 0)
      .map(([px, py]) => [
        Math.round(Math.min(1, Math.max(0, px)) * 10_000) / 10_000,
        Math.round(Math.min(1, Math.max(0, py)) * 10_000) / 10_000,
      ]),
    width: ui.brush,
    keep: ui.tool === "brush",
  };
  return edited(
    picture,
    masked(passes, ui, (mask) => ({
      ...mask,
      strokes: [...(mask.strokes ?? []), stroke],
    })),
    ui,
  );
}

/**
 * The tool that the canvas has over the picture selected, for its cursor: the one of
 * the stack, as long as the stack is that of this picture, which `of` names, and has
 * passes; none over anything else that is selected since.
 */
export function toolOver(
  ui: PassUi,
  of: string,
  picture: Pick<Picture, "id" | "passes"> | null,
): PassTool | null {
  return picture?.passes && picture.id === of ? ui.tool : null;
}

/**
 * The tint that shows the mask of a pass on the canvas: magenta for white, gold for
 * varnish, blue for colour, each clear against the picture under it.
 */
export function tintOf(pass: PrintPass): readonly [number, number, number] {
  return VARNISH_INKS.includes(pass.ink)
    ? [255, 190, 30]
    : EVEN_INKS.includes(pass.ink)
      ? [255, 0, 170]
      : [0, 150, 255];
}
