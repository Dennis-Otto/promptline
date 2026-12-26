/**
 * What the tools of several subjects share: the names and the ids that a call may give, the
 * steps that a call makes in the history, and where a new object goes.
 */

import { z } from "zod";
import { bedOnPlate } from "../../shared/document/bed.ts";
import { selectAll } from "../../shared/document/copies.ts";
import type { History, Transaction } from "../../shared/document/history.ts";
import {
  agentLayers,
  emptiedLayers,
} from "../../shared/document/layer-removal.ts";
import { boxOfIds, boxReport } from "../../shared/document/measure.ts";
import {
  bedPlate,
  type Document,
  DocumentError,
  type DrawObject,
  type Group,
  type Layer,
  MAX_PLATE_NAME,
  noSuchLayer,
  openCutLayer,
  plateLeft,
  plateNameOf,
  plateTop,
  topOpenLayer,
} from "../../shared/document/model.ts";
import { applyAll, type Operation } from "../../shared/document/operations.ts";
import { valuesOf } from "../../shared/document/parametric.ts";
import { platesOf } from "../../shared/document/plates.ts";
import { memberIds, namedOf } from "../../shared/document/refs.ts";
import { singleLineFont } from "../../shared/document/single-line.ts";
import {
  FONT_FAMILY,
  type OutlineFont,
  type TextLayout,
  textOutline,
} from "../../shared/document/text.ts";
import { variantsOf } from "../../shared/document/variants.ts";
import { whyNothing } from "../../shared/document/why-nothing.ts";
import type { GeometryRequest, Traced } from "../../shared/geometry-request.ts";
import { keptFont, mainFont, parsedOnce } from "../font.ts";
import { inProcessThread, Nesting } from "../nesting.ts";
import { PPI_EXPORT_WAIT } from "../picture-ppi.ts";
import { stillAsked, stillAsRead } from "./asked.ts";
import { refusedWhite } from "./pass-tools.ts";
import type { Workspace } from "./workspace.ts";

/** The plate that the window shows, counted from 0, which a new photo of the bed lies under. */
export function shownPlate(workspace: Workspace): number {
  return Math.min(
    workspace.shownPlate?.() ?? 0,
    platesOf(workspace.history.document) - 1,
  );
}

/**
 * The plate, counted from 0, that the agent names: by its number, counted from 1, or
 * by its name, as the user or name_plate gave it, case aside. A DocumentError that
 * lists the plates where the drawing has none of that number or name, or several of
 * that name.
 */
export function plateNamed(document: Document, plate: number | string): number {
  const plates = platesOf(document);
  const names = Array.from({ length: plates }, (_, at) =>
    plateNameOf(document, at),
  );
  const given = typeof plate === "number" ? String(plate) : plate.trim();
  let at = /^\d+$/.test(given) ? Number(given) - 1 : -1;
  if (typeof plate === "string") {
    // By its name first, as a plate may be named 200 after the size of its sheet.
    const key = given.toLocaleLowerCase();
    const found = names.flatMap((name, index) =>
      name.toLocaleLowerCase() === key ? [index] : [],
    );
    if (found.length > 1) {
      throw new DocumentError(
        `${found.length} plates are named ${given}: plates ${found.map((index) => index + 1).join(", ")}. Name one by its number.`,
      );
    }
    at = found[0] ?? at;
  }
  if (at >= 0 && at < plates) {
    return at;
  }
  const list = names
    .map((name, index) => (name ? `${index + 1} (${name})` : `${index + 1}`))
    .join(", ");
  const variants =
    variantsOf(document).length > 0
      ? " The drafts of the variants beside the artboard are no plates: pick_variant keeps one."
      : "";
  throw new DocumentError(
    `There is no plate ${/^\d+$/.test(given) ? given : `named ${given}`}: the drawing takes ${plates}, ${list}.${variants}`,
  );
}

/**
 * Shows a plate, counted from 0, as the user's click on it in the bar of the plates
 * does: the photo of the bed moves under it, as the material for it lies in the laser,
 * and the window glides to it and marks it, which the phone follows.
 */
export function showPlateIn(workspace: Workspace, at: number): void {
  const document = workspace.history.document;
  if (document.bed && bedPlate(document) !== at) {
    step(workspace, `Move the bed photo to plate ${at + 1}`, [
      { type: "set-bed", bed: bedOnPlate(document.bed, at) },
    ]);
  }
  workspace.showPlate?.(at);
}

/**
 * A layer of the document by its id or its name, as the panel of the layers shows it, case
 * aside: a later call of run_tools names a layer that an earlier one
 * made, whose id it can't know yet. A DocumentError where it has none, or several, such as
 * a new Gravur beside the Gravur of a new document: the call names one by its id.
 */
export function layerNamed(document: Document, ref: string): Layer {
  const { layers } = document;
  const byId = layers.find((each) => each.id === ref);
  if (byId) {
    return byId;
  }
  const key = ref.trim().toLowerCase();
  const [layer, ...more] = layers.filter(
    (each) => each.name.trim().toLowerCase() === key,
  );
  if (!layer) {
    throw noSuchLayer(document, ref);
  }
  if (more.length > 0) {
    throw new DocumentError(
      `${more.length + 1} layers have the name ${ref}: ${[layer, ...more].map((each) => `${each.id} (${each.process})`).join(", ")}; name one by its id.`,
    );
  }
  return layer;
}

/**
 * Waits for the pictures that are being brought to 500 pixels per inch, as an export
 * does; null where none is, so that a tool that only reads answers at once.
 */
export function settledPictures(workspace: Workspace): Promise<boolean> | null {
  return workspace.ppi?.busy() ? workspace.ppi.settled(PPI_EXPORT_WAIT) : null;
}

export const tenth = (value: number) => Math.round(value * 10) / 10;

/** The nestings of the workspace, or of the tool alone, which shows each way that it tries. */
export function nestingOf(workspace: Workspace): Nesting {
  return workspace.nesting ?? new Nesting(() => inProcessThread(25, 0));
}

/** A number to a hundredth, as an answer says it. */
export const hundredth = (value: number) => Math.round(value * 100) / 100;

export const fontFamily = z
  .string()
  .min(1)
  .optional()
  .describe(
    "The font of a text: Inter or a single-line font, which Promptline brings, a font of the document or one of this computer, as list_fonts names them",
  );

export const mm = (what: string) => z.number().describe(`${what}, in mm`);

/** A plate that a call names: by its number, counted from 1, or by its name. */
export const plateInput = z.union([
  z.number().int().min(1),
  z
    .string()
    .min(1)
    .max(MAX_PLATE_NAME * 2),
]);

/** How far a new thing lies from the edges of its plate unless a call gives its place, in mm. */
const NEW_INSET = 10;

/**
 * Where a new thing goes: the place that a call gives on the canvas, else this far from
 * the top left corner of the plate that the window shows, which tools take unless told.
 */
export function newPlace(
  workspace: Workspace,
  { x, y }: { x?: number | undefined; y?: number | undefined },
  inset = NEW_INSET,
): { x: number; y: number } {
  const { document } = workspace.history;
  const at = shownPlate(workspace);
  return {
    x: x ?? plateLeft(document, at) + inset,
    y: y ?? plateTop(document, at) + inset,
  };
}

/** What the place of a new thing says of the one that it takes unless given. */
export const unlessGiven = (inset = NEW_INSET) =>
  `on the canvas; ${inset} from that of the plate shown unless given`;

/** The parameters with their expressions and values, or why they have none. */
export function parameterList(document: Document) {
  let values: Map<string, number> | null = null;
  try {
    values = valuesOf(document);
  } catch {
    values = null;
  }
  return Object.values(document.parameters ?? {}).map((parameter) => ({
    ...parameter,
    value: values?.get(parameter.name) ?? null,
  }));
}

/**
 * The id of an object that a call names by its id or by its name, which is an alias, or
 * by a group that holds that one object alone: a DocumentError where none or more than
 * one has it, which lists what there is, or where the group holds several.
 */
export function objectId(document: Document, ref: string): string {
  const named = namedOf(document, ref);
  if (named.ids.length !== 1) {
    throw new DocumentError(
      `${named.name} is a group of ${named.ids.length} objects, and this takes one: name one of ${named.ids.join(", ")}.`,
    );
  }
  return named.ids[0] as string;
}

/** The objects that a call names, as idsOf, none where what it names holds none. */
export function idsNamed(
  document: Document,
  refs: readonly string[],
): string[] {
  return memberIds(document, refs, { layers: true });
}

/**
 * The objects that a call names by their ids or names, each once: a group stands for
 * all its objects, and a layer, by its id or its name, for all of its objects, as the
 * agent names one where it means them all. A DocumentError where it names only layers or
 * groups that hold nothing, as no objects named are all of them for some tools.
 */
export function idsOf(document: Document, refs: readonly string[]): string[] {
  const ids = idsNamed(document, refs);
  if (ids.length === 0 && refs.length > 0) {
    const names = refs.map(
      (ref) => namedOf(document, ref, { layers: true }).name,
    );
    throw new DocumentError(
      `${names.join(", ")} ${names.length === 1 ? "has" : "have"} no objects.`,
    );
  }
  return ids;
}

/**
 * The group that a call names by its id or its name, where no object has it: undefined
 * for none, and a DocumentError where several have the name, as an import may bring them.
 */
export function groupNamed(document: Document, ref: string): Group | undefined {
  return document.objects[ref] === undefined
    ? oneGroup(ref, Object.values(document.groups ?? {}))
    : undefined;
}

/** The one of the groups by its id, else by its name; undefined for none, and a DocumentError for several of the name. */
function oneGroup<Of extends Group>(
  ref: string,
  groups: readonly Of[],
): Of | undefined {
  const byId = groups.find((each) => each.id === ref);
  if (byId) {
    return byId;
  }
  const named = groups.filter((each) => each.name === ref);
  if (named.length > 1) {
    throw new DocumentError(
      `${named.length} groups are named ${ref}: ${named.map((each) => each.id).join(", ")}; name one by its id.`,
    );
  }
  return named[0];
}

/** The groups that keep the numbers they are drawn from: what each is, and the tool that makes one. */
const MADE_GROUPS = {
  box: ["box", "add_finger_box"],
  topper: ["cake topper", "add_cake_topper"],
  mechanism: ["hinge, latch or lock", "add_mechanism"],
  folding: ["folding box, card or envelope", "add_folding"],
} as const;

/** A group with its numbers of a kind. */
type MadeGroup<Kind extends keyof typeof MADE_GROUPS> = Group &
  Required<Pick<Group, Kind>>;

/**
 * The group with numbers of a kind, such as a box, that a call names by its id or its
 * name: a DocumentError where none is one, or several of them have the name.
 */
export function madeGroup<Kind extends keyof typeof MADE_GROUPS>(
  document: Document,
  ref: string,
  kind: Kind,
): MadeGroup<Kind> {
  const group = oneGroup(
    ref,
    Object.values(document.groups ?? {}).filter(
      (each): each is MadeGroup<Kind> => each[kind] !== undefined,
    ),
  );
  if (!group) {
    const [what, maker] = MADE_GROUPS[kind];
    throw new DocumentError(
      `The document has no ${what} ${ref}; ${maker} makes one.`,
    );
  }
  return group;
}

/** How a list of ids describes itself, for the tools that take groups. */
export const GROUPED =
  "Ids or names of objects, or of groups or layers, which stand for all their objects";

/** Refuses a name that another object or group has, as names are aliases. */
export function checkFreeName(
  document: Document,
  name: string,
  id: string,
): void {
  const taken =
    Object.values(document.objects).some(
      (object) => object.id !== id && object.name === name,
    ) ||
    Object.values(document.groups ?? {}).some(
      (group) => group.id !== id && group.name === name,
    );
  if (taken) {
    throw new DocumentError(
      `The name ${name} belongs to another object or group; names are aliases, one each.`,
    );
  }
}

/**
 * The first of a name, the name with 2, with 3 … that no object has, nor a group that
 * holds any: one that holds nothing, as an older file may have it, takes no name.
 */
export function firstFreeName(document: Document, base: string): string {
  const taken = new Set<string>();
  for (const object of Object.values(document.objects)) {
    taken.add(object.name);
    const group = object.group && document.groups?.[object.group];
    if (group) {
      taken.add(group.name);
    }
  }
  let number = 1;
  while (taken.has(number === 1 ? base : `${base} ${number}`)) {
    number += 1;
  }
  return number === 1 ? base : `${base} ${number}`;
}

/** Commits one step of the agent, tells the window, and returns the document after it. */
export function step(
  workspace: Workspace,
  label: string,
  operations: Operation[],
): Document {
  stillAsked(workspace);
  const transaction: Transaction = {
    label,
    author: { kind: "agent", client: workspace.client },
    operations,
  };
  // White on the O1 is a print of its own on a picture, never a shape filled white.
  const white = refusedWhite(workspace.history.document, operations);
  if (white) {
    throw new DocumentError(white);
  }
  const emptied = emptiedByStep(workspace.history, transaction);
  for (const id of emptied) {
    workspace.emptied?.add(id);
  }
  const document = workspace.history.commit({
    ...transaction,
    operations: [
      ...operations,
      ...(workspace.emptied
        ? []
        : emptied.map((id): Operation => ({ type: "remove-layer", id }))),
    ],
  });
  workspace.changed(document);
  return document;
}

/**
 * The layers that an agent made, in this step or before, and that the step leaves
 * empty, as a layer of a picture that was vectorized: they go with the step, which
 * undo brings back with them. Only a step that takes objects away or moves them can.
 */
function emptiedByStep(history: History, transaction: Transaction): string[] {
  const { operations } = transaction;
  if (
    !operations.some(
      (operation) =>
        operation.type === "remove-object" || operation.type === "move-object",
    )
  ) {
    return [];
  }
  const made = agentLayers([...history.steps, transaction]);
  if (made.size === 0) {
    return [];
  }
  const before = history.document;
  // A step that doesn't apply changes nothing here: the commit says why.
  let after: Document;
  try {
    after = applyAll(before, operations).document;
  } catch {
    return [];
  }
  return emptiedLayers(before, after, made);
}

/**
 * What the thread of the work makes of the drawing, which takes seconds for thousands of
 * paths: made again where the drawing changed meanwhile, as its step would take that
 * change back, and refused where it changed each time.
 */
export async function madeFor<T>(
  workspace: Workspace,
  make: (document: Document) => Promise<T>,
  tries = 3,
): Promise<T> {
  for (let tried = 0; tried < tries; tried += 1) {
    const { document } = workspace.history;
    const made = await make(document);
    if (workspace.history.document === document) {
      return made;
    }
  }
  throw new DocumentError(
    "The drawing changed while this was worked out, so nothing was done: call it again.",
  );
}

/**
 * The layer that a call names, else the top one that is neither locked nor hidden, where a
 * new object goes; what is to be cut out goes onto the one that cuts instead, as from the
 * + menu, since the power, the speed and the kerf that the user set for cutting hold there
 * alone.
 */
export function targetLayer(
  document: Document,
  ref: string | undefined,
  cuts = false,
): string {
  if (ref) {
    return layerNamed(document, ref).id;
  }
  const open = cuts ? openCutLayer(document) : topOpenLayer(document);
  if (!open) {
    throw new DocumentError(
      "Every layer is locked; name a layer, or unlock one first.",
    );
  }
  return open.id;
}

/** The layer of each object, by the list of the layers of a document, which no step changes in place. */
const holders = new WeakMap<Document["layers"], Map<string, Layer>>();

/**
 * The layer that holds an object, which every object has, from one pass over the layers
 * for all of them: a search for each of 5,000 objects took stack_objects two seconds.
 */
export function layerHolding(document: Document, id: string): Layer {
  const known = holders.get(document.layers);
  const holding =
    known ??
    new Map(
      document.layers.flatMap((layer) =>
        layer.objects.map((each) => [each, layer] as const),
      ),
    );
  if (!known) {
    holders.set(document.layers, holding);
  }
  return holding.get(id) as Layer;
}

/**
 * Why a click can't select each of the objects: its layer hidden or locked, or it
 * locked itself; empty where the window can select them all.
 */
export function unselectable(
  document: Document,
  ids: readonly string[],
): string[] {
  const open = new Set(selectAll(document));
  return ids
    .filter((id) => !open.has(id))
    .map((id) => {
      const object = document.objects[id] as DrawObject;
      const layer = layerHolding(document, id);
      return !layer.visible
        ? `${object.name} lies on the hidden layer ${layer.name}`
        : layer.locked
          ? `${object.name} lies on the locked layer ${layer.name}`
          : `${object.name} is locked`;
    });
}

/** The names of objects for a message, the first few and how many more. */
export function namesOf(document: Document, ids: readonly string[]): string {
  const names = ids
    .slice(0, 5)
    .map((id) => (document.objects[id] as DrawObject).name);
  return ids.length > 5
    ? `${names.join(", ")} and ${ids.length - 5} more`
    : names.join(", ");
}

/**
 * Refuses a call that would change, move or take away locked objects: the canvas leaves
 * them alone too, such as the outline of the material that the user locked.
 */
export function noLocked(document: Document, ids: readonly string[]): void {
  const locked = ids.filter((id) => document.objects[id]?.locked === true);
  if (locked.length > 0) {
    throw new DocumentError(
      `${namesOf(document, locked)} ${locked.length === 1 ? "is" : "are"} locked, so nothing changed: leave what is locked out, or unlock it first with update_object and locked false where the user wants it changed.`,
    );
  }
}

/**
 * A step of geometry that the window computes, as the main process has no CanvasKit:
 * the shapes named by ids or names, the step committed as one of the agent. Where
 * nothing would change, the error says why: the message given, or for shapes combined
 * or a contour what the document shows, such as shapes that don't overlap.
 */
export async function geometryStep(
  workspace: Workspace,
  request: GeometryRequest,
  nothing?: string,
  more?: (after: Document, added: string[]) => readonly Operation[],
): Promise<{ added: string[]; box?: BoxReport; traced?: Traced }> {
  const document = workspace.history.document;
  const ids = idsOf(document, request.ids);
  if (!workspace.geometry) {
    throw new DocumentError(
      "This takes the window of Promptline, which computes the geometry.",
    );
  }
  const answer = await workspace.geometry({ ...request, ids }, document);
  stillAsked(workspace);
  stillAsRead(workspace, document, ids);
  if (answer && "unavailable" in answer) {
    throw new DocumentError(
      `The geometry can't be computed: ${answer.unavailable}.`,
    );
  }
  if (!answer) {
    throw new DocumentError(
      nothing ??
        (request.kind === "combine" || request.kind === "contour"
          ? whyNothing(document, { ...request, ids })
          : "Nothing would change: nothing is left of the shapes, or none has an outline."),
    );
  }
  const added = answer.operations.flatMap((operation) =>
    operation.type === "add-object" ? [operation.object.id] : [],
  );
  // What the call adds to the window's answer, in the same step.
  const extra = more
    ? more(
        applyAll(workspace.history.document, [...answer.operations]).document,
        added,
      )
    : [];
  if (answer.operations.length + extra.length === 0) {
    // Nothing to change, as a picture whose background is clear already: no step.
    return { added };
  }
  const after = step(workspace, answer.label, [...answer.operations, ...extra]);
  return {
    added,
    ...boxAfter(after, added),
    ...(answer.traced ? { traced: answer.traced } : {}),
  };
}

/** A box as the chat reads it, in mm to a hundredth. */
type BoxReport = ReturnType<typeof boxReport>;

/**
 * The box of what objects draw together after a step, in mm, as the answer of a tool
 * that adds or moves them gives it, so that the agent places the next object without
 * measuring first; nothing where none of them draws.
 */
export function boxAfter(
  document: Document,
  ids: readonly string[],
): { box?: BoxReport } {
  const box = boxOfIds(document, ids);
  return box ? { box: boxReport(box) } : {};
}

/** The fields of an object that are given, without those left out. */
export function definedOf<T extends object>(
  fields: T,
): { [K in keyof T]?: Exclude<T[K], undefined> } {
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  ) as { [K in keyof T]?: Exclude<T[K], undefined> };
}

/** The outline of a text in a font; a DocumentError where no glyph draws. */
export function outlineOf(
  font: OutlineFont,
  text: string,
  fontSize: number,
  layout: TextLayout = {},
): string {
  const d = textOutline(font, text, fontSize, layout);
  if (!d) {
    throw new DocumentError(
      "The text has no letter that draws, such as only spaces.",
    );
  }
  return d;
}

/**
 * The font of a family for the outline of a text: Inter, which Promptline brings, a
 * font that the document keeps, or one of this computer, read from its file, which
 * takes a promise; a DocumentError for a family there is none of.
 */
export function fontFor(
  workspace: Workspace,
  document: Document,
  family: string,
): OutlineFont | Promise<OutlineFont> {
  if (family === FONT_FAMILY) {
    return mainFont();
  }
  const single = singleLineFont(family);
  if (single) {
    return single;
  }
  const kept = document.fonts?.[family];
  if (kept) {
    return keptFont(kept);
  }
  const missing = () =>
    new DocumentError(
      `There is no font ${family}: Inter, the fonts of the document and those of this computer are, as list_fonts names them.`,
    );
  if (!workspace.fonts) {
    throw missing();
  }
  return workspace.fonts.bytes(family).then((bytes) => {
    if (!bytes) {
      throw missing();
    }
    // Where the history finds it too, for the texts along a curve.
    return parsedOnce(`system:${family}`, () => bytes);
  });
}

/** A value, or that of a promise, passed on: at once where it is there. */
export function then<T, U>(
  value: T | Promise<T>,
  next: (value: T) => U,
): U | Promise<U> {
  return value instanceof Promise ? value.then(next) : next(value);
}
