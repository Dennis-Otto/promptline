/**
 * Plates: a drawing that takes more material than one artboard holds lies on several
 * plates of the size of the artboard, in rows of PLATE_COLUMNS from the artboard to the
 * right and down (plateCorner). An object belongs to the plate that the middle of its
 * box lies on, and each plate is a job of its own: the laser runs one after the other, and each
 * becomes a file of its own for xTool Studio. Nesting fills each plate with as much of
 * the parts as it takes, from all of them still to lay, and lays the rest onto the
 * next. Plain functions, so that the window, the chat and the phone count the plates
 * alike.
 */
import type { Box } from "./align.ts";
import { boxesOf, boxOf, boxSeen } from "./check.ts";
import { type JobTime, jobTime, seedJobTime } from "./job.ts";
import { lengthsOf, seedLength } from "./length.ts";
import { isO1, MACHINES } from "./machines.ts";
import {
  type Artboard,
  backAt,
  bedPlate,
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  layerHolding,
  layoutInputs,
  MAX_PLATES,
  ownPlateMachine,
  PLATE_MACHINES,
  plateArtboard,
  plateAt,
  plateCornerOf,
  plateLeft,
  plateNameOf,
  platesOf,
  plateTop,
  tidyPlateName,
  withOnly,
} from "./model.ts";
import { laidFormulas } from "./nest.ts";
import { applyAll, type ObjectPatch, type Operation } from "./operations.ts";
import { renumbered, without } from "./plate-numbers.ts";
import {
  plateCount,
  plateIndex,
  plateObjects,
  plateOf,
  same,
} from "./plate-objects.ts";
import { isTwoSided, sideJob } from "./sides.ts";
import { variantShift, variantsOf } from "./variants.ts";

export { plateAt, plateLeft, plateObjects, plateOf, platesOf, plateTop };

/**
 * The middle of what the laser makes on a plate, in mm on the plate as the laser takes
 * it: of the box around its objects on layers that show, helpers left out; null for a
 * plate with none, as an empty one.
 */
export function plateMiddle(
  document: Document,
  at: number,
): [number, number] | null {
  const boxes = plateObjects(document, at).flatMap((id) => {
    const object = document.objects[id] as DrawObject;
    const shows = layerHolding(document, id).visible && !object.helper;
    const box = shows ? boxOf(object) : null;
    return box ? [box] : [];
  });
  if (boxes.length === 0) {
    return null;
  }
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  const tidy = (value: number) => Math.round(value * 100) / 100 + 0;
  return [
    tidy((left + right) / 2 - plateLeft(document, at)),
    tidy((top + bottom) / 2 - plateTop(document, at)),
  ];
}

/**
 * Whether an object stays in the way of a nesting that doesn't lay it: what the laser
 * makes on the plate, and what keeps a place of the material free. That is each object
 * on a layer that shows, and a helper on any layer, as a reserved area marks the
 * material that no part may take; not the drafts B and C of variants, which are
 * choices, not parts to make. The window, the chat and the count of what fits ask this
 * one function, so that they keep clear of the same objects.
 */
export function blocksNesting(document: Document, id: Id): boolean {
  const object = document.objects[id];
  if (!object || (object.variant && object.variant !== "A")) {
    return false;
  }
  return (
    object.helper === true ||
    document.layers.some((layer) => layer.visible && layer.objects.includes(id))
  );
}

/** A length moved by a distance, without the noise of adding. */
function plus(at: number, by: number): number {
  return Math.round((at + by) * 10_000) / 10_000 + 0;
}

/**
 * An object moved across and down, without its formulas of x and y, which would put
 * it back.
 */
function movedPatch(object: DrawObject, by: number, down: number): ObjectPatch {
  const [a, b, c, d, e, f] = object.transform;
  return {
    transform: [a, b, c, d, plus(e, by), plus(f, down)],
    ...laidFormulas(object),
  };
}

/** The steps that move objects across and down by distances, in mm. */
export function movedBy(
  document: Document,
  ids: readonly Id[],
  by: number,
  down: number,
): Operation[] {
  return ids.flatMap((id) => {
    const object = document.objects[id];
    return object
      ? [
          {
            type: "update-object" as const,
            id,
            patch: movedPatch(object, by, down),
          },
        ]
      : [];
  });
}

/** A place of the drawing: a plate, or that of a draft of the variants beside the artboard. */
interface Place {
  /** What lies there. */
  readonly ids: readonly Id[];
  /** Its left and top edge in mm, in this document or in one whose plates have another size. */
  readonly corner: (of: Document) => readonly [number, number];
  /** Whether it is as large as the artboard, rather than the working area of a machine of its own. */
  readonly artboard: boolean;
}

/** The places of a drawing, in their order: its plates, then the drafts B and C of its variants, which lie on none. */
export function placesOf(document: Document): Place[] {
  return [
    ...Array.from(
      { length: platesOf(document) },
      (_, at): Place => ({
        ids: plateObjects(document, at),
        corner: (of) => plateCornerOf(of, at),
        artboard: ownPlateMachine(document, at) === "",
      }),
    ),
    ...variantsOf(document)
      .filter(({ name }) => name !== "A")
      .map(
        ({ name, ids }): Place => ({
          ids,
          corner: (of) => [variantShift(of, name), 0],
          artboard: true,
        }),
      ),
  ];
}

/**
 * The steps that move each place of a drawing with what lies on it to where it is in
 * another document of it, whose plates have another size, so that each plate and each
 * draft keeps its parts; none for one that stays where it is, as the first plate does.
 */
function placesMoved(document: Document, after: Document): Operation[] {
  return placesOf(document).flatMap(({ ids, corner }) => {
    const [left, top] = corner(document);
    const [newLeft, newTop] = corner(after);
    return left === newLeft && top === newTop
      ? []
      : movedBy(document, ids, newLeft - left, newTop - top);
  });
}

/**
 * The operations that make the artboard another one, such as the working area of another
 * machine. The plates after the first and the drafts of variants lie beside it by its
 * size, so they move with what lies on them: left where they were, the parts of plate 2
 * would lie on plate 3 of a smaller artboard, or between two plates.
 */
export function artboardOperations(
  document: Document,
  artboard: Artboard,
): Operation[] {
  return [
    ...placesMoved(document, { ...document, artboard }),
    { type: "set-artboard", artboard },
  ];
}

/**
 * A plate alone, as the laser runs it and xTool Studio opens it: its objects moved onto
 * the artboard, in a document of one plate. Only the plate that the photo of the bed
 * lies under keeps it, as the material on the bed is that plate's; each other plate
 * goes onto fresh material.
 */
export function plateDocument(document: Document, at: number): Document {
  const made = plateDocuments.get(document) ?? new Map<number, Document>();
  plateDocuments.set(document, made);
  const known = made.get(at);
  if (known) {
    return known;
  }
  // The plate as made for a drawing before, where all that it is made of is the same:
  // a step changes a plate or two of a drawing of many, and what was worked out of the
  // others, such as the time of their jobs, stays known for them.
  // A back's job cuts what its front does, so it is made of both plates.
  const of = [
    ...(backAt(document, at) ? plateInputs(document, at - 1) : []),
    ...plateInputs(document, at),
  ];
  const last = lastPlates.get(at) ?? [];
  const kept = last.find((one) => same(one.of, of));
  const plate = kept?.plate ?? plateAlone(document, at);
  // The newest first, the one asked for longest ago going first.
  lastPlates.set(
    at,
    [kept ?? { of, plate }, ...last.filter((one) => one !== kept)].slice(
      0,
      KEPT_PLATES,
    ),
  );
  made.set(at, plate);
  return plate;
}

/**
 * The plates made last of each plate, the newest first, each with all that it was made
 * of: the plates of the drawing, and those of the jobs of its steps, which are made of
 * a part of the drawing.
 */
const lastPlates = new Map<
  number,
  readonly { readonly of: readonly unknown[]; readonly plate: Document }[]
>();

/** How many plates made of each plate are kept, the drawing's and its steps' jobs. */
const KEPT_PLATES = 4;

/**
 * What a plate is made of alone: every field of the drawing but its layers
 * and objects, which name its machine, its place and its bed; each layer but its
 * objects, with those of the plate on it; and the objects of the plate in the order of
 * the drawing's. The plate of a back takes its front's too.
 */
function plateInputs(document: Document, at: number): unknown[] {
  const index = plateIndex(document);
  const onLayers = index.layers.get(at);
  const inputs = layoutInputs(document);
  document.layers.forEach((_, place) => {
    const mine = onLayers?.[place] ?? [];
    inputs.push(mine.length, ...mine);
  });
  const keyed = index.keyed.get(at) ?? [];
  inputs.push(keyed.length);
  for (const id of keyed) {
    inputs.push(id, document.objects[id]);
  }
  return inputs;
}

/**
 * The plates made alone of each document, by the document and the plate: the price,
 * the plates and the check ask for each plate of the same document again and again.
 */
const plateDocuments = new WeakMap<Document, Map<number, Document>>();

/**
 * The objects moved onto the artboard of their plate, by the object as it lies on the
 * drawing and how far it moved: the same object moved alike is the same object moved,
 * so that what was worked out of it, such as its box and its length, stays known for
 * the plate of the next document, in which most objects are as they were.
 */
const movedObjects = new WeakMap<
  DrawObject,
  { readonly by: number; readonly down: number; readonly moved: DrawObject }
>();

/** An object moved across and down, as the step of movedBy moves it. */
function movedObject(object: DrawObject, by: number, down: number): DrawObject {
  const known = movedObjects.get(object);
  if (known && known.by === by && known.down === down) {
    return known.moved;
  }
  const moved = { ...object, ...movedPatch(object, by, down) } as DrawObject;
  movedObjects.set(object, { by, down, moved });
  return moved;
}

function plateAlone(document: Document, at: number): Document {
  // The plate's objects alone on their layers, as withOnly keeps them, from the index
  // of the plates rather than a look at every object of the drawing for each plate.
  const index = plateIndex(document);
  const onLayers = index.layers.get(at);
  const by = -plateLeft(document, at);
  const down = -plateTop(document, at);
  // Each object moved as the steps of movedBy would move it, in the same order, without
  // checking it again: the drawing checked it, and a move leaves it as good as it was.
  const objects: Record<Id, DrawObject> = Object.fromEntries(
    (index.keyed.get(at) ?? []).map((id) => [
      id,
      movedObject(document.objects[id] as DrawObject, by, down),
    ]),
  );
  const moved: Document = {
    ...document,
    layers: document.layers.map((layer, place) => ({
      ...layer,
      objects: [...(onLayers?.[place] ?? [])],
    })),
    objects,
  };
  const {
    plates: _plates,
    plateNames: _names,
    plateMachines: _machines,
    plateBacks: _backs,
    bed,
    ...rest
  } = moved;
  // The plate on its own machine, and on two sides the job of its side.
  const alone = sideJob(document, at, {
    ...rest,
    artboard: plateArtboard(document, at),
  });
  if (!bed || at !== bedPlate(document)) {
    return alone;
  }
  const { plate: _plate, ...lying } = bed;
  return { ...alone, bed: lying };
}

/** A plate as the bar of plates and the chat tell of it. */
export interface PlateSummary {
  /** The plate, counted from 0. */
  readonly at: number;
  /** How many objects lie on it. */
  readonly objects: number;
  /** How long the laser runs it, in seconds. */
  readonly seconds: number;
  /** The name that the user or the agent gave it; "" for none. */
  readonly name: string;
  /** The machine that it is made on, by its id; undefined for paper or a size of the user's. */
  readonly machine?: string | undefined;
  /** Whether it is the front of a back, or the back of a front; undefined for one of one side. */
  readonly side?: "front" | "back" | undefined;
}

const summaries = new WeakMap<Document, PlateSummary[]>();

/** Each plate of the drawing: how many objects lie on it and how long the laser runs it. */
export function plateSummaries(document: Document): PlateSummary[] {
  const known = summaries.get(document);
  if (known) {
    return known;
  }
  const all = Array.from({ length: platesOf(document) }, (_, at) => {
    const plate = plateDocument(document, at);
    const side: PlateSummary["side"] = backAt(document, at + 1)
      ? "front"
      : backAt(document, at)
        ? "back"
        : undefined;
    return {
      at,
      objects: plateCount(document, at),
      seconds: jobTime(plate).seconds,
      name: plateNameOf(document, at),
      ...(plate.artboard.machine === undefined
        ? {}
        : { machine: plate.artboard.machine }),
      ...(side ? { side } : {}),
    };
  });
  summaries.set(document, all);
  return all;
}

/**
 * What the panels ask first of a drawing that was just opened, worked out by the thread
 * that read it: the lengths of the outlines of its objects, as lengthsOf gives them, and
 * how long the laser runs each of its plates. The boxes of its objects come before it, as
 * boxesOf gives them, since a click asks for them.
 */
export interface OpenedAhead {
  readonly lengths: Float64Array;
  readonly times: readonly JobTime[];
}

/** What is asked first of a drawing, worked out ahead; its boxes told as soon as they are known. */
export function workedAhead(
  document: Document,
  told: (boxes: Float64Array) => void,
): OpenedAhead {
  told(boxesOf(document));
  return {
    lengths: lengthsOf(document),
    times: Array.from({ length: platesOf(document) }, (_, at) =>
      jobTime(plateDocument(document, at)),
    ),
  };
}

/**
 * Takes what the thread worked out ahead of the same drawing, whose paths the window and
 * the main process read for it half a second each at 10,000 objects: the lengths first,
 * then the plates, one after each step of what it returns, so that the window goes on
 * between them.
 */
export function* takeAhead(
  document: Document,
  ahead: OpenedAhead,
): Generator<undefined, void> {
  for (const [at, object] of Object.values(document.objects).entries()) {
    seedLength(object, ahead.lengths[at] as number);
  }
  for (const [at, time] of ahead.times.entries()) {
    yield;
    seedJobTime(plateDocument(document, at), time);
  }
}

/** An edit of the drawing: its label for the history and its steps. */
export interface PlatesEdit {
  readonly label: string;
  readonly operations: Operation[];
}

/**
 * The step that adds an empty plate after the last one; null where MAX_PLATES lie
 * already, and while the drawing has variants, whose drafts lie where the plates would.
 */
export function addPlateEdit(document: Document): PlatesEdit | null {
  const plates = platesOf(document);
  return plates >= MAX_PLATES || variantsOf(document).length > 0
    ? null
    : {
        label: `Add plate ${plates + 1}`,
        operations: [{ type: "set-plates", plates: plates + 1 }],
      };
}

/**
 * The step that takes an empty plate away, the plates after it moving one place back
 * with what lies on them, the first of a row to the end of the row above; null for a
 * plate that holds objects, for the only plate and for one that doesn't exist.
 */
export function removePlateEdit(
  document: Document,
  at: number,
): PlatesEdit | null {
  const plates = platesOf(document);
  if (
    plates === 1 ||
    !Number.isInteger(at) ||
    at < 0 ||
    at >= plates ||
    plateObjects(document, at).length > 0
  ) {
    return null;
  }
  const after = Array.from({ length: plates - at - 1 }, (_, k) => at + 1 + k);
  // The names and the machines of the plates after it move along with them, and the backs
  // with their plates: a back whose front or whose own plate goes, goes too.
  const names = document.plateNames;
  const machines = document.plateMachines?.filter((_, each) => each !== at);
  const backs = document.plateBacks
    ?.filter((back) => back.plate !== at && back.plate !== at + 1)
    .map((back) =>
      back.plate > at ? { ...back, plate: back.plate - 1 } : back,
    );
  return {
    label: `Remove plate ${at + 1}`,
    operations: [
      ...after.flatMap((each) =>
        movedBy(
          document,
          plateObjects(document, each),
          plateLeft(document, each - 1) - plateLeft(document, each),
          plateTop(document, each - 1) - plateTop(document, each),
        ),
      ),
      ...renumbered(document, without(at)),
      {
        type: "set-plates",
        plates: plates - 1,
        ...(names ? { names: names.filter((_, each) => each !== at) } : {}),
        ...(machines ? { machines } : {}),
        ...(backs ? { backs } : {}),
      },
    ],
  };
}

/**
 * The step that names a plate, counted from 0, to tell it apart from the others, or
 * takes its name away with ""; the name on one line and at most MAX_PLATE_NAME long.
 * Null for a plate that doesn't exist and for the name that it has already.
 */
export function namePlateEdit(
  document: Document,
  at: number,
  name: string,
): PlatesEdit | null {
  const plates = platesOf(document);
  const tidy = tidyPlateName(name);
  if (
    !Number.isInteger(at) ||
    at < 0 ||
    at >= plates ||
    tidy === plateNameOf(document, at)
  ) {
    return null;
  }
  return {
    label: tidy ? `Name plate ${at + 1}` : `Take the name of plate ${at + 1}`,
    operations: [
      {
        type: "set-plates",
        plates,
        names: Array.from({ length: plates }, (_, each) =>
          each === at ? tidy : plateNameOf(document, each),
        ),
      },
    ],
  };
}

/**
 * What a nesting lays: its steps, how many parts didn't fit and how many turned, and the
 * largest rectangle of material that it leaves free, as a share of the room for parts
 * and in mm on its artboard, where the nesting measures it.
 */
export interface Nested {
  readonly operations: Operation[];
  readonly left: number;
  readonly turned: number;
  readonly remnant?: number;
  readonly rest?: Box | null;
}

/**
 * How a nesting lays parts onto the artboard of a document: the window's nesting by
 * the boxes or by the shapes, with its gap and its turns, clear of the objects that
 * lie there already (`around`); the plate, counted from 0, says which material it lays
 * them on, as the zone that the camera found belongs to the plate of the bed only.
 */
export type Nest = (
  document: Document,
  ids: readonly Id[],
  at: number,
  around: readonly Id[],
) => Nested | null;

/**
 * A nesting as it searches: each way that it tries as it lays it, and the best at the
 * end; `onward` where what the plate doesn't take goes on onto a plate after it, so
 * that the way that lays the most of the parts by their area is the best.
 */
export type NestSteps<T extends Nested = Nested> = (
  document: Document,
  ids: readonly Id[],
  at: number,
  around: readonly Id[],
  onward: boolean,
) => Generator<T, Nested | null>;

/** A nesting onto the plates. */
export interface PlatesNest extends PlatesEdit {
  /** How many plates the drawing takes after it. */
  readonly plates: number;
  /** How many parts no plate takes, as they are larger than the artboard or past MAX_PLATES. */
  readonly left: number;
  readonly turned: number;
  /**
   * The largest rectangle of material that the last plate it laid leaves free, as a
   * share of its room for parts, and in mm on the drawing; null where it measured none.
   */
  readonly remnant: number | null;
  readonly rest: Box | null;
}

/**
 * A way that the nesting onto the plates tries: the steps of all that it laid so far,
 * on the drawing, and the way of the plate that it lays now, as the nesting tells it.
 */
export interface PlatesTry<T extends Nested = Nested> {
  /** The plate that it lays now, counted from 0. */
  readonly at: number;
  readonly operations: Operation[];
  /** The way of laying the plate, as the nesting of the plate tells it. */
  readonly nested: T;
}

/**
 * The parts that a nesting lays, each the ids that move together, as the nesting
 * groups them: a group as one, the panels of a box each alone, and where all is one
 * group, its members each alone, unless the group is named in `whole`, as the chat
 * names a group to move as one.
 */
export function nestParts(
  document: Document,
  ids: readonly Id[],
  whole: ReadonlySet<Id> = new Set(),
): Id[][] {
  const groups = new Map<Id, Id[]>();
  for (const id of ids) {
    const object = document.objects[id];
    if (object) {
      const key =
        object.group && !document.groups?.[object.group]?.box
          ? object.group
          : id;
      const members = groups.get(key);
      if (members) {
        members.push(id);
      } else {
        groups.set(key, [id]);
      }
    }
  }
  const all = [...groups.values()];
  const [only] = [...groups.keys()];
  return all.length === 1 &&
    (all[0] as Id[]).length > 1 &&
    !whole.has(only as Id)
    ? (all[0] as Id[]).map((id) => [id])
    : all;
}

/**
 * Whether an object lies on the sheet of a plate of two sides, rather than beside the
 * plates, where a part waits for its place.
 */
function onTwoSides(document: Document, id: Id): boolean {
  const at = plateOf(document, id);
  const box = isTwoSided(document, at)
    ? boxSeen(document.objects[id] as DrawObject)
    : null;
  if (!box) {
    return false;
  }
  const { width, height } = plateArtboard(document, at);
  const x = box.x + box.width / 2 - plateLeft(document, at);
  const y = box.y + box.height / 2 - plateTop(document, at);
  return x >= 0 && x <= width && y >= 0 && y <= height;
}

/**
 * The parts of a drawing that a nesting may move, and how many stay: those that lie on a
 * plate of two sides, as its back is drawn onto them. Moved, they would be cut on another
 * plate without their back, and the back engraved where they no longer lie.
 */
export function looseParts(
  document: Document,
  parts: readonly Id[][],
): { parts: Id[][]; kept: number } {
  const loose = parts.filter(
    (part) => !part.some((id) => onTwoSides(document, id)),
  );
  return { parts: loose, kept: parts.length - loose.length };
}

/** Of a nesting of a plate's view, the ids that it laid and the steps that put them onto the plate at its corner. */
function placed(
  view: Document,
  nested: Nested,
  [left, top]: readonly [number, number],
): { moved: Set<Id>; step: Operation[] } {
  const updates = nested.operations.filter(
    (operation) => operation.type === "update-object",
  );
  const moved = new Set(updates.map((operation) => operation.id));
  const laid = applyAll(view, updates).document;
  return { moved, step: movedBy(laid, [...moved], left, top) };
}

/**
 * The nesting of parts onto the plates: as much of them as fits onto the first plate,
 * beside what lies there already, then those left over onto the next, and so on, with
 * as many new plates as they take. Each plate is nested alone, as its own artboard,
 * clear of what lies on it, from all the parts still to lay, whichever plate they lay
 * on before; where a plate comes after it, the way that lays the most of them by their
 * area beats one that lays more of them, so that a plate takes the large parts and the
 * small ones that it leaves fill the gaps of the next: the fuller the first plates, the
 * fewer it takes, and the larger the rest of the last. Plates at the end that the
 * nesting emptied go, those that were empty before stay. A part that no plate takes
 * stays where it is. The parts are the ids that nest together, as a group does, each a
 * list of its own (nestParts). Each way that the nesting tries comes as it is laid, so
 * that the window can show the search.
 * It lays onto no more than `limit` plates, as the chat may keep to the first, and
 * from the plate `from` on, counted from 0, as the inserts of an inlay go onto a plate
 * of their own material after those of the base.
 */
export function* plateNestSteps<T extends Nested = Nested>(
  document: Document,
  parts: readonly (readonly Id[])[],
  nest: NestSteps<T>,
  limit = MAX_PLATES,
  from = 0,
): Generator<PlatesTry<T>, PlatesNest | null> {
  if (parts.length === 0) {
    return null;
  }
  const nesting = new Set(parts.flat());
  // While the drawing has variants, their drafts lie where further plates would.
  const most =
    variantsOf(document).length > 0
      ? Math.min(limit, platesOf(document))
      : limit;
  let working = document;
  let remaining = [...parts];
  const operations: Operation[] = [];
  let turned = 0;
  let used = 0;
  let last: Nested | null = null;
  for (let at = from; remaining.length > 0 && at < most; at += 1) {
    // A plate of two sides takes none, as its back is drawn onto the parts that it has.
    if (isTwoSided(working, at)) {
      continue;
    }
    const corner = [plateLeft(document, at), plateTop(document, at)] as const;
    // The plate as an artboard of its own: what lies on it and isn't nested, and the
    // parts still to lay, all of them moved by as much as the plate lies away.
    const staying =
      at < platesOf(working)
        ? plateObjects(working, at).filter(
            (id) => !nesting.has(id) && blocksNesting(working, id),
          )
        : [];
    const ids = remaining.flat();
    const laid = applyAll(
      withOnly(working, [...staying, ...ids]),
      movedBy(working, staying, -corner[0], -corner[1]),
    ).document;
    // Each plate as large as the working area of the machine that it is made on.
    const artboard = plateArtboard(working, at);
    const view = artboard === laid.artboard ? laid : { ...laid, artboard };
    const steps = nest(view, ids, at, staying, at + 1 < most);
    let next = steps.next();
    while (!next.done) {
      yield {
        at,
        nested: next.value,
        operations: [
          ...operations,
          ...placed(view, next.value, corner).step,
          // A plate that the drawing takes only now shows as the nesting fills it.
          ...(at >= platesOf(document)
            ? [{ type: "set-plates" as const, plates: at + 1 }]
            : []),
        ],
      };
      next = steps.next();
    }
    const nested = next.value;
    const { moved, step } = nested
      ? placed(view, nested, corner)
      : { moved: new Set<Id>(), step: [] };
    const onPlate = remaining.filter((part) =>
      part.some((id) => moved.has(id)),
    );
    if (onPlate.length === 0) {
      // A plate that takes nothing of what is left takes nothing on the next one either,
      // unless what lies on it already is in the way, or the next one has more room.
      if (staying.length > 0 || roomLater(document, at, most)) {
        continue;
      }
      break;
    }
    operations.push(...step);
    working = applyAll(working, step).document;
    turned += (nested as Nested).turned;
    used = at + 1;
    last = { ...(nested as Nested), rest: moveRest(nested as Nested, corner) };
    remaining = remaining.filter((part) => !onPlate.includes(part));
  }
  let plates = Math.max(platesOf(document), used);
  // A plate at the end that the nesting emptied goes; one that was empty before stays.
  while (
    plates > Math.max(used, 1) &&
    plateObjects(working, plates - 1).length === 0 &&
    plateObjects(document, plates - 1).length > 0
  ) {
    plates -= 1;
  }
  if (plates !== platesOf(document)) {
    operations.push({ type: "set-plates", plates });
  }
  return {
    label:
      plates > 1
        ? `Nest ${parts.length} part(s) onto ${plates} plates`
        : `Nest ${parts.length} part(s)`,
    operations,
    plates,
    left: remaining.length,
    turned,
    remnant: last?.remnant ?? null,
    rest: last?.rest ?? null,
  };
}

/**
 * Whether a plate after one, counted from 0, may take a part that this one doesn't, both
 * empty: this one is the piece of material that the camera found on the bed, which the
 * others aren't, or one of them is made on a machine with a larger working area. Plates
 * beyond the last are made on the artboard's machine, so the first of them stands for all.
 */
function roomLater(document: Document, at: number, most: number): boolean {
  if (at + 1 >= most) {
    return false;
  }
  if (at === bedPlate(document) && document.bed?.zone) {
    return true;
  }
  const own = plateArtboard(document, at);
  const last = Math.min(most - 1, Math.max(at + 1, platesOf(document)));
  return Array.from({ length: last - at }, (_, k) => at + 1 + k).some(
    (later) => {
      const { width, height } = plateArtboard(document, later);
      return (
        !isTwoSided(document, later) &&
        (width > own.width || height > own.height)
      );
    },
  );
}

/** The free rectangle of a nesting of a plate's view, moved onto the plate at its corner. */
function moveRest(
  nested: Nested,
  [left, top]: readonly [number, number],
): Box | null {
  const rest = nested.rest;
  return rest
    ? {
        ...rest,
        x: Math.round((rest.x + left) * 1000) / 1000,
        y: Math.round((rest.y + top) * 1000) / 1000,
      }
    : null;
}

/** The nesting of plateNestSteps at once, with a nesting that lays each plate at once. */
export function plateNestEdit(
  document: Document,
  parts: readonly (readonly Id[])[],
  nest: Nest,
  limit = MAX_PLATES,
): PlatesNest | null {
  const steps = plateNestSteps(
    document,
    parts,
    // biome-ignore lint/correctness/useYield: a nesting at once tries no ways to show.
    function* (view, ids, at, around) {
      return nest(view, ids, at, around);
    },
    limit,
  );
  // A nesting at once tries no ways, so the nesting onto the plates shows none either.
  return (steps.next() as IteratorReturnResult<PlatesNest | null>).value;
}

/** The device whose photo of the bed a machine takes: the C1 its scan, the O1 its board, the X1 its camera's. */
function bedDevice(machine: string | undefined): string {
  return machine === "c1" ? "c1" : isO1(machine) ? "o1" : "x1";
}

/**
 * The step that makes a plate after the first, counted from 0, on a machine of its
 * own, X1, C1, O1 or O1 on its small board, or on the artboard's again with "" or the
 * artboard's machine, as each plate is a job of its own: the plate takes the working
 * area of the machine, and where that makes the place of the plates larger or smaller,
 * every plate moves with what lies on it, so that each keeps its parts; the photo of
 * the bed under it goes where it came from another device. A back is made on its
 * front's machine, which it follows. A DocumentError where it can't, and null where
 * the plate is made on that machine already.
 */
export function plateMachineEdit(
  document: Document,
  at: number,
  machine: string,
): PlatesEdit | null {
  const plates = platesOf(document);
  if (!Number.isInteger(at) || at < 0 || at >= plates) {
    throw new DocumentError(
      `There is no plate ${at + 1}: the drawing takes ${plates}.`,
    );
  }
  if (
    machine !== "" &&
    !(PLATE_MACHINES as readonly string[]).includes(machine)
  ) {
    throw new DocumentError(
      `A plate is made on ${PLATE_MACHINES.join(", ")}, or "" for the artboard's machine; ${machine} is none of them.`,
    );
  }
  if (at === 0) {
    throw new DocumentError(
      "The first plate is the artboard: set_artboard chooses its machine, which every plate without one of its own follows.",
    );
  }
  if (backAt(document, at)) {
    throw new DocumentError(
      `Plate ${at + 1} is the back of plate ${at}, which it is made on the machine of: choose the machine of plate ${at}.`,
    );
  }
  const own = machine === document.artboard.machine ? "" : machine;
  if (own === ownPlateMachine(document, at)) {
    return null;
  }
  if (backAt(document, at + 1) && isO1(machine || document.artboard.machine)) {
    throw new DocumentError(
      `Plate ${at + 1} is engraved on both sides, which the O1 doesn't do: make it one of one side first.`,
    );
  }
  const machines = Array.from({ length: plates }, (_, each) =>
    each === at ? own : (document.plateMachines?.[each] ?? ""),
  );
  const after = applyAll(document, [
    { type: "set-plates", plates, machines },
  ]).document;
  // Every plate moves from its place to its place in the new size of the places.
  const moves = placesMoved(document, after);
  const photo = document.bed?.photo;
  const strange =
    photo !== undefined &&
    bedPlate(document) === at &&
    bedDevice(plateArtboard(after, at).machine) !==
      (photo.camera === "scan" ? "c1" : photo.camera === "board" ? "o1" : "x1");
  const name = MACHINES.find(
    (each) => each.id === (own || document.artboard.machine),
  )?.name;
  return {
    label: name
      ? `Make plate ${at + 1} on the ${name}`
      : `Make plate ${at + 1} on the artboard's machine`,
    operations: [
      ...moves,
      ...(strange ? [{ type: "set-bed" as const, bed: null }] : []),
      { type: "set-plates", plates, machines },
    ],
  };
}
