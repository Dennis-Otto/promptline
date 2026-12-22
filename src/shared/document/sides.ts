/**
 * Both sides of the material in two jobs, as decision 0476 says: a plate holds the
 * front, the plate after it the back, and between the two jobs the user turns the
 * blank over about its middle. The plate of the back is drawn as the back reads once
 * turned over, which is also where it lies in the laser then; the parts of the front
 * show there turned over, so that the back's engravings land on them.
 *
 * The front's job engraves and scores the front and finds the blank for the back's job:
 * with a jig it cuts the blank out of the sheet last, and the sheet, which stays where
 * it lies, holds the blank turned over in its hole; with a frame it scores four corners
 * round the blank onto what it lies on. The back's job engraves the back and cuts the
 * front's parts, turned over too, as they can only come out once both sides are done.
 * Plain functions, so that the window, the chat, the export and the tests take the
 * same jobs.
 * docs/decisions/0476-each-plate-is-made-on-a-machine-of-its-own-and-turns-over-for-its-back-in-two-jobs.md
 */
import { boxOf } from "./check.ts";
import { polylines } from "./dxf.ts";
import {
  type Blank,
  backAt,
  type Document,
  type DrawObject,
  type Id,
  type Layer,
  layerHolding,
  type Matrix,
  type PlateBack,
  type Process,
  plateArtboard,
  plateCornerOf,
  plateLeft,
  plateNameOf,
  platesOf,
  plateTop,
  type SideAlign,
  type SideFlip,
} from "./model.ts";
import type { Point } from "./path-data.ts";
import { plateIndex, plateObjects, same } from "./plate-objects.ts";

/** Two matrices one after the other: b first, then a. */
function multiply(a: Matrix, b: Matrix): Matrix {
  const [a0, a1, a2, a3, a4, a5] = a;
  const [b0, b1, b2, b3, b4, b5] = b;
  return [
    a0 * b0 + a2 * b1,
    a1 * b0 + a3 * b1,
    a0 * b2 + a2 * b3,
    a1 * b2 + a3 * b3,
    a0 * b4 + a2 * b5 + a4,
    a1 * b4 + a3 * b5 + a5,
  ];
}

/** The margin round what the front makes where none is given, in mm. */
export const DEFAULT_BLANK_MARGIN = 5;

/** How far the corners of a frame reach along each edge of the blank, in mm. */
export const FRAME_CORNER = 10;

/** How far outside the blank the corners of a frame lie, in mm, so that they mark what it lies on. */
export const FRAME_GAP = 1;

/** The back that the plate after a plate holds, counted from 0; undefined for a plate of one side. */
export function backOf(document: Document, at: number): PlateBack | undefined {
  return backAt(document, at + 1);
}

/** The plate of the front whose back a plate holds, counted from 0; null for a plate that is no back. */
export function frontOf(document: Document, at: number): number | null {
  return backAt(document, at) ? at - 1 : null;
}

/** Whether a plate has two sides: it has a back, or it is one. */
export function isTwoSided(document: Document, at: number): boolean {
  return (
    backOf(document, at) !== undefined || backAt(document, at) !== undefined
  );
}

/**
 * The names of the plates as the window, the phone and the files for xTool Studio give
 * them: each its own, and the side in words for a plate of two sides, such as "Oak
 * (front)" or "back"; the names as they are where every plate has one side.
 */
export function sidedNames(
  document: Document,
  front: string,
  back: string,
): string[] | undefined {
  if (!document.plateBacks) {
    return document.plateNames ? [...document.plateNames] : undefined;
  }
  return Array.from({ length: platesOf(document) }, (_, at) => {
    const name = plateNameOf(document, at);
    const side = backOf(document, at)
      ? front
      : backAt(document, at)
        ? back
        : "";
    return side ? (name ? `${name} (${side})` : side) : name;
  });
}

/** The process that a machine applies to an object on a layer: its own, or the layer's. */
function processIn(layer: Layer, object: DrawObject): Process {
  return object.process ?? layer.process;
}

/**
 * What a plate makes, by the ids of its objects: on a layer that shows, of a process,
 * and no helper, from the bottom layer to the top.
 */
export function madeOn(document: Document, at: number): Id[] {
  return plateObjects(document, at).filter((id) => {
    const object = document.objects[id] as DrawObject;
    const layer = layerHolding(document, id);
    return (
      layer.visible && !object.helper && processIn(layer, object) !== "none"
    );
  });
}

/** What the front of a plate cuts, by the ids of its objects, which its back's job cuts turned over. */
export function frontCuts(document: Document, front: number): Id[] {
  return madeOn(document, front).filter(
    (id) =>
      processIn(
        layerHolding(document, id),
        document.objects[id] as DrawObject,
      ) === "cut",
  );
}

/** A length rounded to a hundredth of a mm. */
function tidy(value: number): number {
  return Math.round(value * 100) / 100 + 0;
}

/**
 * The blank of a back, in mm from the corner of the front's plate: the one given, else
 * the box of what the front makes with the margin round it, kept on the plate; null
 * where the front makes nothing and no blank is given.
 */
export function blankOf(document: Document, back: PlateBack): Blank | null {
  if (back.blank) {
    return back.blank;
  }
  const front = back.plate - 1;
  const boxes = madeOn(document, front).flatMap((id) => {
    const box = boxOf(document.objects[id] as DrawObject);
    return box ? [box] : [];
  });
  if (boxes.length === 0) {
    return null;
  }
  const margin = back.margin ?? DEFAULT_BLANK_MARGIN;
  const { width, height } = plateArtboard(document, front);
  const left = plateLeft(document, front);
  const top = plateTop(document, front);
  const x0 = Math.max(
    0,
    Math.min(...boxes.map((box) => box.x)) - left - margin,
  );
  const y0 = Math.max(0, Math.min(...boxes.map((box) => box.y)) - top - margin);
  const x1 = Math.min(
    width,
    Math.max(...boxes.map((box) => box.x + box.width)) - left + margin,
  );
  const y1 = Math.min(
    height,
    Math.max(...boxes.map((box) => box.y + box.height)) - top + margin,
  );
  return {
    x: tidy(x0),
    y: tidy(y0),
    width: tidy(x1 - x0),
    height: tidy(y1 - y0),
  };
}

/**
 * The matrix that turns a place of the front over onto the back, both in mm from the
 * corner of their plates: about the upright line through the middle of the blank
 * sideways, about the level one upside-down.
 */
export function turnMatrix(blank: Blank, flip: SideFlip): Matrix {
  return flip === "sideways"
    ? [-1, 0, 0, 1, 2 * blank.x + blank.width, 0]
    : [1, 0, 0, -1, 0, 2 * blank.y + blank.height];
}

/** The line that the blank turns over about, in mm from the corner of its plate. */
export function axisOf(blank: Blank, flip: SideFlip): [Point, Point] {
  if (flip === "sideways") {
    const x = tidy(blank.x + blank.width / 2);
    return [
      [x, blank.y],
      [x, tidy(blank.y + blank.height)],
    ];
  }
  const y = tidy(blank.y + blank.height / 2);
  return [
    [blank.x, y],
    [tidy(blank.x + blank.width), y],
  ];
}

/**
 * The transform of an object of the front as the back's job cuts it: moved from the
 * front's plate onto the corner of the job, then turned over.
 */
function turnedTransform(
  document: Document,
  back: PlateBack,
  blank: Blank,
  object: DrawObject,
): Matrix {
  const front = back.plate - 1;
  return multiply(
    turnMatrix(blank, back.flip),
    multiply(
      [1, 0, 0, 1, -plateLeft(document, front), -plateTop(document, front)],
      object.transform,
    ),
  );
}

/** What the plate of a back shows of the front, turned over: the blank, its axis, and the outlines of the front's parts. */
export interface Turned {
  /** The blank on the canvas, in mm. */
  readonly blank: Blank;
  /** The line that the blank turns over about, on the canvas. */
  readonly axis: [Point, Point];
  /** The outlines of what the front cuts, turned over, on the canvas, as polylines. */
  readonly outlines: readonly (readonly Point[])[];
}

/**
 * What the front of a back turned over is made of: the back, the places and the size of
 * the plates, and the objects of the front on the layers that show, with their processes.
 */
function frontInputs(document: Document, back: PlateBack): unknown[] {
  const front = back.plate - 1;
  const { width, height } = plateArtboard(document, front);
  const inputs: unknown[] = [
    back,
    width,
    height,
    ...[front, back.plate].flatMap((plate) => plateCornerOf(document, plate)),
  ];
  const onLayers = plateIndex(document).layers.get(front) ?? [];
  document.layers.forEach(({ visible, process }, place) => {
    inputs.push(visible, process);
    for (const id of onLayers[place] ?? []) {
      inputs.push(document.objects[id]);
    }
  });
  return inputs;
}

/**
 * The front turned over last for each plate of a back, with what it was made of: the
 * canvas asks for it at each frame, and a frame of a drag changes the drawing, but
 * seldom the front.
 */
const turnedLast = new Map<
  number,
  { readonly of: readonly unknown[]; readonly turned: Turned | null }
>();

/**
 * The front of a back as its plate shows it, turned over onto the back's plate, so
 * that the user or the agent draws the back's engravings onto the parts; null for a
 * plate that is no back, or whose front makes nothing.
 */
export function turnedFront(document: Document, at: number): Turned | null {
  const back = backAt(document, at);
  if (!back) {
    return null;
  }
  const of = frontInputs(document, back);
  const last = turnedLast.get(at);
  if (last && same(last.of, of)) {
    return last.turned;
  }
  const turned = turnedAnew(document, at, back);
  turnedLast.set(at, { of, turned });
  return turned;
}

/** The front of the back that a plate holds turned over onto it, worked out. */
function turnedAnew(
  document: Document,
  at: number,
  back: PlateBack,
): Turned | null {
  const blank = blankOf(document, back);
  if (!blank) {
    return null;
  }
  const left = plateLeft(document, at);
  const top = plateTop(document, at);
  const onCanvas = ([x, y]: readonly [number, number]): Point => [
    tidy(x + left),
    tidy(y + top),
  ];
  const outlines = frontCuts(document, at - 1).flatMap((id) => {
    const object = document.objects[id] as DrawObject;
    const [a, b, c, d, e, f] = turnedTransform(document, back, blank, object);
    return (polylines(object) ?? []).map(({ points, closed }) =>
      (closed ? [...points, points[0] as Point] : points).map(([x, y]) =>
        onCanvas([a * x + c * y + e, b * x + d * y + f]),
      ),
    );
  });
  const [from, to] = axisOf(blank, back.flip);
  return {
    blank: { ...blank, x: tidy(blank.x + left), y: tidy(blank.y + top) },
    axis: [onCanvas(from), onCanvas(to)],
    outlines,
  };
}

/** An id for an object or a layer of a job that the document doesn't take yet. */
function freeId(
  job: Pick<Document, "objects" | "layers">,
  wanted: string,
): string {
  let id = wanted;
  for (
    let count = 2;
    job.objects[id] || job.layers.some((each) => each.id === id);
    count += 1
  ) {
    id = `${wanted}-${count}`;
  }
  return id;
}

/**
 * A path of the outline of a rectangle, or of the corners of a frame round it, which
 * keep on the plate: round a blank at its edge, they lie on the edge of the blank, as
 * the machine reaches nothing beyond the plate.
 */
function framePath(
  blank: Blank,
  align: SideAlign,
  plate: { readonly width: number; readonly height: number },
): string {
  const n = (value: number) => tidy(value);
  if (align === "jig") {
    return `M${n(blank.x)} ${n(blank.y)}H${n(blank.x + blank.width)}V${n(blank.y + blank.height)}H${n(blank.x)}Z`;
  }
  const g = FRAME_GAP;
  const l = Math.min(FRAME_CORNER, blank.width / 2, blank.height / 2);
  const [right, bottom] = [blank.x + blank.width, blank.y + blank.height];
  const x0 = Math.max(blank.x - g, Math.min(blank.x, 0));
  const y0 = Math.max(blank.y - g, Math.min(blank.y, 0));
  const x1 = Math.min(right + g, Math.max(right, plate.width));
  const y1 = Math.min(bottom + g, Math.max(bottom, plate.height));
  return [
    `M${n(x0)} ${n(y0 + l)}V${n(y0)}H${n(x0 + l)}`,
    `M${n(x1 - l)} ${n(y0)}H${n(x1)}V${n(y0 + l)}`,
    `M${n(x1)} ${n(y1 - l)}V${n(y1)}H${n(x1 - l)}`,
    `M${n(x0 + l)} ${n(y1)}H${n(x0)}V${n(y1 - l)}`,
  ].join("");
}

/**
 * The layer of the job that cuts the blank or scores its frame: with the values of the
 * first layer of the drawing that shows and does the same, so that the laser cuts or
 * scores as there, else with xTool Studio's own.
 */
function frameLayer(
  document: Document,
  job: Document,
  align: SideAlign,
): Layer {
  const process: Process = align === "jig" ? "cut" : "score";
  const like = document.layers.find(
    (layer) => layer.visible && layer.process === process,
  );
  return {
    id: freeId(job, align === "jig" ? "blank" : "frame"),
    name: align === "jig" ? "Blank" : "Frame",
    visible: true,
    locked: false,
    process,
    ...(like?.laser ? { laser: like.laser } : {}),
    ...(like?.module ? { module: like.module } : {}),
    objects: [],
  };
}

/**
 * The job of a plate of two sides, from the plate alone as plateDocument lays it onto
 * its artboard: the front's without its cuts, the blank cut out or its frame scored
 * last; the back's with the front's cuts turned over. A plate of one side, and the
 * front of a back that makes nothing, stay as they are.
 */
export function sideJob(
  document: Document,
  at: number,
  alone: Document,
): Document {
  const back = backOf(document, at);
  const blank = back ? blankOf(document, back) : null;
  if (back && blank) {
    const cuts = new Set(frontCuts(document, at));
    const objects = Object.fromEntries(
      Object.entries(alone.objects).filter(([id]) => !cuts.has(id)),
    );
    const without = {
      ...alone,
      layers: alone.layers.map((layer) => ({
        ...layer,
        objects: layer.objects.filter((id) => !cuts.has(id)),
      })),
      objects,
    };
    const layer = frameLayer(document, without, back.align);
    const id = freeId(without, `${layer.id}-line`);
    const frame: DrawObject = {
      id,
      kind: "path",
      name: layer.name,
      transform: [1, 0, 0, 1, 0, 0],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
      d: framePath(blank, back.align, plateArtboard(document, at)),
    };
    return {
      ...without,
      layers: [...without.layers, { ...layer, objects: [id] }],
      objects: { ...without.objects, [id]: frame },
    };
  }
  const turned = backAt(document, at);
  const front = turned ? blankOf(document, turned) : null;
  if (!turned || !front) {
    return alone;
  }
  // All the cuts into one record and one list for each layer: a job made anew for each of
  // them took a second for 2,000 cuts, at each step of the drawing.
  const objects: Record<Id, DrawObject> = { ...alone.objects };
  const lists = new Map(
    alone.layers.map((layer): [Id, Id[]] => [layer.id, [...layer.objects]]),
  );
  for (const id of frontCuts(document, at - 1)) {
    const object = document.objects[id] as DrawObject;
    const {
      formulas: _formulas,
      follows: _follows,
      centres: _centres,
      ...plain
    } = object;
    const copy = freeId({ objects, layers: alone.layers }, `${id}-turned`);
    (lists.get(layerHolding(document, id).id) as Id[]).push(copy);
    objects[copy] = {
      ...plain,
      id: copy,
      transform: turnedTransform(document, turned, front, object),
    } as DrawObject;
  }
  return {
    ...alone,
    layers: alone.layers.map((layer) => ({
      ...layer,
      objects: lists.get(layer.id) as Id[],
    })),
    objects,
  };
}

/**
 * The objects of a back that lie off its blank, which the back's job would engrave on
 * the sheet round it or on what the blank lies on; and of a front with a blank given,
 * what it makes off that blank. Empty where every plate has one side.
 */
export function offBlank(document: Document): Id[] {
  return (document.plateBacks ?? []).flatMap((back) => {
    const blank = blankOf(document, back);
    if (!blank) {
      return [];
    }
    const off = (at: number) => {
      const left = plateLeft(document, at);
      const top = plateTop(document, at);
      return madeOn(document, at).filter((id) => {
        const box = boxOf(document.objects[id] as DrawObject);
        return (
          box !== null &&
          (box.x - left < blank.x - 1e-6 ||
            box.y - top < blank.y - 1e-6 ||
            box.x - left + box.width > blank.x + blank.width + 1e-6 ||
            box.y - top + box.height > blank.y + blank.height + 1e-6)
        );
      });
    };
    return [...(back.blank ? off(back.plate - 1) : []), ...off(back.plate)];
  });
}
