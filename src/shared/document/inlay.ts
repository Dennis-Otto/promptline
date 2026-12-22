/**
 * An inlay (Intarsie): shapes of a design cut as pockets out of a base plate, and as
 * inserts of a second material that fill them. The laser burns away its kerf, half of
 * it on each side of its line, so each pocket is cut half the kerf of the base inside
 * its shape and each insert half the kerf of its own material outside, and both come
 * out at the size of the shape; the fit takes a little more off each insert where it
 * should go in loosely, or leaves a little more on where it is pressed in. A laser
 * can't cut a pocket's corner sharper than its beam: where an insert has a sharp tip
 * that its pocket's round corner would not take, the shape is rounded by the radius of
 * the beam first, on the pocket and the insert alike. Small numbers, engraved beside
 * each pocket and on its insert, tell which goes where. The inserts lie on a plate of
 * their own, as they are of the other material. Plain functions, as the window, the
 * chat and the tests make the same inlay; the offsets come from CanvasKit (Geometry).
 */
import { kept } from "../kept.ts";
import { inZone } from "./bed.ts";
import { boxOf } from "./check.ts";
import { MAX_FIT } from "./inlay-part.ts";
import type { Laser, Material } from "./materials.ts";
import {
  type Document,
  type DocumentMaterial,
  type DrawObject,
  IDENTITY,
  type Id,
  type Layer,
  MAX_PLATES,
  newId,
  platesOf,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import { parsePath } from "./path-data.ts";
import { plateLeft, plateOf, plateTop } from "./plates.ts";
import { emptiedGroups } from "./refs.ts";
import {
  type Bounds,
  boundsOf,
  outlinesOf,
  outlinesOfData,
  type Point,
  segmentsOf,
  toSegment,
} from "./region.ts";
import {
  isSingleLine,
  SINGLE_LINE_STROKE,
  singleLineFont,
} from "./single-line.ts";
import { type OutlineFont, textOutline } from "./text.ts";
import { variantsOf } from "./variants.ts";

export { MAX_FIT };

/** How deep, in mm, an insert's tip may reach past the round corner of its pocket before it counts as sharp. */
export const CORNER_TOLERANCE = 0.05;

/** The step of the fit, in mm. */
export const FIT_STEP = 0.01;

/** The single-line font of the numbers, which the laser engraves as lines. */
const NUMBER_FONT = "Hershey Sans";

/** The highest number, and the lowest below which a pocket and its insert go without one, in mm. */
const NUMBER_SIZE = { most: 3, least: 1.2 } as const;

/** The distance of a pocket's number from its pocket, and of an insert's from its edge, in mm. */
const NUMBER_GAP = 1;
const NUMBER_MARGIN = 0.3;

/** The colours of the outlines of the pockets and of the inserts. */
const POCKET_STROKE = "#e03131";
const INSERT_STROKE = "#1c7ed6";

/** One of the two materials of an inlay: which it is, its kerf, and what the laser does on it. */
export interface InlaySide {
  /** The material of the library, by its id and its name in the language of the window. */
  readonly material: DocumentMaterial;
  /** The width in mm that the laser burns away where it cuts this material. */
  readonly kerf: number;
  /** What the laser does where it cuts this material, and where it engraves its numbers. */
  readonly cut?: Laser | undefined;
  readonly engrave?: Laser | undefined;
}

/** What an inlay is made of. */
export interface Inlay {
  /** The plate that the pockets are cut out of, and the material of the inserts. */
  readonly base: InlaySide;
  readonly insert: InlaySide;
  /** How much smaller each insert is on each side, in mm: loose above 0, tight below. */
  readonly fit: number;
  /** Whether the shapes with corners too sharp for the beam are rounded by its radius first. */
  readonly round: boolean;
  /** Whether each pocket and its insert get a number, where there are two or more. */
  readonly numbers: boolean;
}

/** The fit, the rounding and the numbers as an inlay starts. */
export const INLAY_DEFAULTS = { fit: 0, round: true, numbers: true } as const;

/** Why an inlay can't be made: no shape to make it of, variants, all plates taken, or nothing left of the shapes. */
export type InlayRefusal = "shapes" | "variants" | "plates" | "thin";

/** The names of what an inlay adds, in the language of the window. */
export interface InlayNames {
  /** The layers that cut the pockets and the inserts, and that engrave their numbers. */
  readonly base: string;
  readonly insert: string;
  readonly baseNumbers: string;
  readonly insertNumbers: string;
  /** The name of a pocket and of an insert, by its number. */
  readonly pocket: (number: number) => string;
  readonly insertPart: (number: number) => string;
}

/** The pocket and the insert of a shape as the laser cuts them, path data in mm on the artboard where the shape lies. */
export interface InlayCut {
  readonly id: Id;
  readonly pocket: string;
  readonly insert: string;
}

/** The side of a material as an inlay takes it: its kerf, unless another is given, and its values to cut and engrave. */
export function inlaySide(
  material: Material,
  locale: "en" | "de" = "en",
  kerf: number = material.kerf ?? 0,
): InlaySide {
  return {
    material: { id: material.id, name: material.name[locale] },
    kerf,
    cut: material.laser.cut,
    engrave: material.laser["engrave-vector"],
  };
}

/** The materials that an inlay can be made of: those that the laser cuts. */
export function inlayMaterials(library: readonly Material[]): Material[] {
  return library.filter((material) => material.laser.cut !== undefined);
}

/**
 * The materials that an inlay starts with: the base of the drawing's material where it
 * cuts, else the first; the insert another of the same thickness, else any other, else
 * the same. Null where the library has none that cuts.
 */
export function inlayStart(
  library: readonly Material[],
  chosen: string | null,
): { base: Material; insert: Material } | null {
  const cutting = inlayMaterials(library);
  const base = cutting.find((each) => each.id === chosen) ?? cutting[0];
  if (!base) {
    return null;
  }
  const others = cutting.filter((each) => each.id !== base.id);
  const insert =
    others.find((each) => each.thickness === base.thickness) ??
    others[0] ??
    base;
  return { base, insert };
}

/** How many paths inlayShapes keeps it known of whether they are closed all round. */
export const KEPT_CLOSED = 10_000;

/**
 * Whether path data is closed all round, kept for the data: the inspector asks it of
 * each selected path at each drawing, thousands of them in a traced picture.
 */
const closedAllRound = kept((d) => {
  const parts = parsePath(d);
  return !!parts && parts.length > 0 && parts.every((part) => part.closed);
}, KEPT_CLOSED);

/** Whether a group is a pocket or an insert of an inlay already. */
function inInlay(document: Document, object: DrawObject): boolean {
  return !!(object.group && document.groups?.[object.group]?.inlay);
}

/**
 * Of objects, the shapes that an inlay can be made of, in their order: rectangles,
 * ellipses, paths closed all round and texts of a font with outlines; not a picture,
 * an open line, the single strokes of a font to engrave, a helper, nor a pocket or an
 * insert of an inlay already.
 */
export function inlayShapes(document: Document, ids: readonly Id[]): Id[] {
  return ids.filter((id) => isInlayShape(document, id));
}

/**
 * Whether any of the objects is a shape that an inlay can be made of, as the inspector
 * asks it: the first that is one answers, of a selection of thousands of paths.
 */
export function hasInlayShape(document: Document, ids: readonly Id[]): boolean {
  return ids.some((id) => isInlayShape(document, id));
}

function isInlayShape(document: Document, id: Id): boolean {
  const object = document.objects[id];
  if (!object || object.helper === true || inInlay(document, object)) {
    return false;
  }
  switch (object.kind) {
    case "rect":
    case "ellipse":
      return true;
    case "path":
      return closedAllRound(object.d);
    case "text":
      return !!object.d && !isSingleLine(object.fontFamily);
    default:
      return false;
  }
}

/** Why an inlay of shapes can't be made, or null where it can. */
export function inlayRefusal(
  document: Document,
  shapes: readonly Id[],
): InlayRefusal | null {
  if (shapes.length === 0) {
    return "shapes";
  }
  if (variantsOf(document).length > 0) {
    return "variants";
  }
  return platesOf(document) >= MAX_PLATES ? "plates" : null;
}

/**
 * How deep in mm the tip of an insert reaches past the round corner of its pocket, at a
 * corner of an angle in radians: the beam of a radius rounds the pocket's corner by
 * itself, or by the corner's own radius where that is larger; the insert keeps the
 * corner's own radius, and a loose fit takes its tip back. 0 where it fits.
 */
export function cornerDepth(
  angle: number,
  radius: number,
  fit: number,
  own = 0,
): number {
  const sine = Math.max(Math.sin(angle / 2), 0.01);
  const pocket = Math.max(radius, own);
  const reach = pocket / sine - pocket;
  const loose = Math.max(fit, 0);
  const tip = loose <= own ? own / sine - own + loose : loose / sine;
  return Math.max(0, reach - tip);
}

/** A sharp corner of a shape: where it lies on the artboard, and how deep its tip reaches past the pocket. */
export interface SharpCorner {
  readonly at: Point;
  readonly depth: number;
}

/** A point of an outline with the directions of the lines that come in and go out, and its own radius. */
interface Vertex {
  readonly at: Point;
  readonly into: Point;
  readonly out: Point;
  readonly own: number;
  /** The shorter of its two sides, in mm. */
  readonly side: number;
}

const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const length = ([x, y]: Point) => Math.hypot(x, y);

/** The first of the points that lies apart from a point, as a handle that isn't on it. */
function apart(at: Point, ...candidates: (Point | undefined)[]): Point {
  return candidates.find(
    (candidate) => candidate && length(minus(candidate, at)) > 1e-9,
  ) as Point;
}

/** The corners of an object's outline on the artboard: none for an ellipse. */
function verticesOf(object: DrawObject): Vertex[] {
  const [a, b, c, d, e, f] = object.transform;
  const turn = ([x, y]: Point): Point => [a * x + c * y, b * x + d * y];
  const place = ([x, y]: Point): Point => [
    a * x + c * y + e,
    b * x + d * y + f,
  ];
  let loops: { at: Point; from: Point; to: Point; own: number }[][] = [];
  if (object.kind === "rect") {
    const { width, height } = object;
    const corners: Point[] = [
      [0, 0],
      [width, 0],
      [width, height],
      [0, height],
    ];
    // The corner's own radius, by the lesser scale of the transform.
    const own = object.cornerRadius * Math.min(length([a, b]), length([c, d]));
    loops = [
      corners.map((at, index) => ({
        at,
        from: corners[(index + 3) % 4] as Point,
        to: corners[(index + 1) % 4] as Point,
        own,
      })),
    ];
  } else if (object.kind === "path" || object.kind === "text") {
    loops = (parsePath(object.d as string) ?? []).map((part) =>
      part.anchors.map((anchor, index, anchors) => {
        const before = anchors[
          (index + anchors.length - 1) % anchors.length
        ] as (typeof anchors)[number];
        const after = anchors[
          (index + 1) % anchors.length
        ] as (typeof anchors)[number];
        return {
          at: anchor.at,
          from: apart(anchor.at, anchor.in, before.out, before.at),
          to: apart(anchor.at, anchor.out, after.in, after.at),
          own: 0,
        };
      }),
    );
  }
  // A point whose lines have no direction, as all of a part on one point, has no corner.
  return loops.flat().flatMap((corner) => {
    if (!(corner.from && corner.to)) {
      return [];
    }
    const into = turn(minus(corner.at, corner.from));
    const out = turn(minus(corner.to, corner.at));
    return [
      {
        at: place(corner.at),
        into,
        out,
        own: corner.own,
        side: Math.min(length(into), length(out)),
      },
    ];
  });
}

/**
 * The corners of a shape that are too sharp for the pocket: those where the shape
 * comes to a tip, so that the insert has it and the pocket rounds it, and the tip
 * reaches deeper past the pocket's corner than the tolerance.
 */
export function sharpCorners(
  object: DrawObject,
  radius: number,
  fit: number,
): SharpCorner[] {
  const vertices = verticesOf(object);
  let loops: readonly (readonly Point[])[] | null = null;
  return vertices.flatMap((vertex) => {
    const [ix, iy] = vertex.into;
    const [ox, oy] = vertex.out;
    const [inLength, outLength] = [length(vertex.into), length(vertex.out)];
    // The direction back along the line that comes in, and on along the one that goes out.
    const back: Point = [-ix / inLength, -iy / inLength];
    const on: Point = [ox / outLength, oy / outLength];
    const cosine = Math.max(-1, Math.min(1, back[0] * on[0] + back[1] * on[1]));
    const angle = Math.acos(cosine);
    const depth = cornerDepth(angle, radius, fit, vertex.own);
    if (depth <= CORNER_TOLERANCE) {
      return [];
    }
    // The tip is the shape's own where a point a little way into the angle lies inside it.
    const middle: Point = [back[0] + on[0], back[1] + on[1]];
    const step = Math.min(0.05, vertex.side / 4) / length(middle);
    loops ??= outlinesOf(object).loops;
    const inside = inZone(loops, [
      vertex.at[0] + middle[0] * step,
      vertex.at[1] + middle[1] * step,
    ]);
    return inside ? [{ at: vertex.at, depth }] : [];
  });
}

/** The sharp corners of the shapes of an inlay: how many, the deepest, and the shapes that have them. */
export interface InlayCorners {
  readonly count: number;
  readonly deepest: number;
  readonly shapes: Id[];
}

/** The sharp corners of the shapes of an inlay, as the kerf of its base rounds its pockets. */
export function inlayCorners(
  document: Document,
  shapes: readonly Id[],
  inlay: Pick<Inlay, "base" | "fit">,
): InlayCorners {
  let count = 0;
  let deepest = 0;
  const having: Id[] = [];
  for (const id of shapes) {
    const corners = sharpCorners(
      document.objects[id] as DrawObject,
      inlay.base.kerf / 2,
      inlay.fit,
    );
    if (corners.length > 0) {
      having.push(id);
      count += corners.length;
      deepest = Math.max(deepest, ...corners.map((corner) => corner.depth));
    }
  }
  return { count, deepest: Math.round(deepest * 1000) / 1000, shapes: having };
}

/**
 * The point inside loops that lies farthest from their edges, and how far: a grid over
 * their box, then finer grids around the best point so far.
 */
export function innerSpot(loops: readonly (readonly Point[])[]): {
  at: Point;
  room: number;
} {
  const box = boundsOf(loops) as Bounds;
  const segments = segmentsOf({ loops, lines: [] });
  // How far a point lies from the edges, -1 outside; no further than `enough` looked at,
  // as a point no better than the best so far is none.
  const room = (point: Point, enough: number) => {
    if (!inZone(loops, point)) {
      return -1;
    }
    let nearest = Number.POSITIVE_INFINITY;
    for (const [one, two] of segments) {
      nearest = Math.min(nearest, toSegment(point, one, two));
      if (nearest <= enough) {
        break;
      }
    }
    return nearest;
  };
  let best: Point = [box.x + box.width / 2, box.y + box.height / 2];
  let most = room(best, -1);
  let step = Math.max(box.width, box.height) / 20;
  let [left, top, count] = [box.x, box.y, 21];
  for (let round = 0; round < 4; round += 1) {
    for (let i = 0; i < count; i += 1) {
      for (let j = 0; j < count; j += 1) {
        const point: Point = [left + i * step, top + j * step];
        const here = room(point, most);
        if (here > most) {
          [best, most] = [point, here];
        }
      }
    }
    // A finer grid around the best point.
    [left, top, count] = [best[0] - step, best[1] - step, 9];
    step /= 4;
  }
  return { at: best, room: Math.max(most, 0) };
}

/** The outline of a number at a size, and its box as the outline lies. */
function numberOutline(
  number: number,
  size: number,
): { d: string; box: Bounds } {
  // Promptline brings the font, whose digits all draw.
  const font = singleLineFont(NUMBER_FONT) as OutlineFont;
  const d = textOutline(font, String(number), size) as string;
  const box = boxOf({
    id: "",
    kind: "path",
    name: "",
    d,
    transform: IDENTITY,
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
  }) as Bounds;
  return { d, box };
}

/** A number as an engraved text object, its box centred on a point. */
function numberText(
  id: Id,
  name: string,
  number: number,
  size: number,
  centre: Point,
  group: Id,
): DrawObject {
  const { d, box } = numberOutline(number, size);
  return {
    id,
    kind: "text",
    name,
    transform: [
      1,
      0,
      0,
      1,
      centre[0] - box.x - box.width / 2,
      centre[1] - box.y - box.height / 2,
    ],
    style: { fill: null, stroke: "#000000", strokeWidth: SINGLE_LINE_STROKE },
    process: null,
    group,
    text: String(number),
    fontFamily: NUMBER_FONT,
    fontSize: size,
    d,
  };
}

/** Whether two boxes overlap. */
function overlap(one: Bounds, two: Bounds): boolean {
  return (
    one.x < two.x + two.width &&
    two.x < one.x + one.width &&
    one.y < two.y + two.height &&
    two.y < one.y + one.height
  );
}

/** A box grown by half a gap on each side, which another keeps clear of. */
function cleared(box: Bounds, gap = NUMBER_GAP): Bounds {
  return {
    x: box.x - gap / 2,
    y: box.y - gap / 2,
    width: box.width + gap,
    height: box.height + gap,
  };
}

/**
 * Where a box of a size goes beside another, a gap apart: above, below, to the left or
 * to the right, the first that stays on the area and clear of the boxes taken; above
 * where none is free. The middle of the box.
 */
export function besideSpot(
  around: Bounds,
  width: number,
  height: number,
  area: Bounds,
  taken: readonly Bounds[],
  gap = NUMBER_GAP,
): Point {
  const middle: Point = [
    around.x + around.width / 2,
    around.y + around.height / 2,
  ];
  const spots: Point[] = [
    [middle[0], around.y - gap - height / 2],
    [middle[0], around.y + around.height + gap + height / 2],
    [around.x - gap - width / 2, middle[1]],
    [around.x + around.width + gap + width / 2, middle[1]],
  ];
  const free = spots.find(([x, y]) => {
    const box = { x: x - width / 2, y: y - height / 2, width, height };
    return (
      box.x >= area.x &&
      box.y >= area.y &&
      box.x + box.width <= area.x + area.width &&
      box.y + box.height <= area.y + area.height &&
      !taken.some((other) => overlap(box, other))
    );
  });
  return free ?? (spots[0] as Point);
}

/** What an inlay adds: its step, its pockets and inserts by their groups, and the plate of the inserts, counted from 0. */
export interface InlayMade {
  readonly label: string;
  readonly operations: Operation[];
  readonly pockets: Id[];
  readonly inserts: Id[];
  readonly plate: number;
}

/** Whether two values of a laser are the same, or both none. */
function sameLaser(one: Laser | undefined, two: Laser | undefined): boolean {
  return JSON.stringify(one ?? null) === JSON.stringify(two ?? null);
}

/** The objects of an inlay, by the layer that they go on: the pockets, the inserts, and the numbers of each. */
interface InlayObjects {
  readonly pockets: DrawObject[];
  readonly inserts: DrawObject[];
  readonly pocketNumbers: DrawObject[];
  readonly insertNumbers: DrawObject[];
}

/**
 * The step that makes an inlay of cuts: for each shape a group of its pocket, cut out
 * of the base where the shape lay, with its number beside it, and a group of its
 * insert, with its number on it, on a new plate after the last, where it lay on its
 * own plate. The pockets and the inserts each on a layer that cuts with the values of
 * their material, the numbers on layers that engrave, each a layer of that name where
 * the drawing has one with the same values, else a new one on top. A pocket and its
 * insert go without numbers where the insert has no room for one, and all of them
 * where there is but one. The shapes go, and the groups that they leave empty, all in
 * one step.
 */
export function inlayOperations(
  document: Document,
  cuts: readonly InlayCut[],
  inlay: Inlay,
  names: InlayNames,
): InlayMade {
  // Ids that neither the document nor this step has yet: the number to go on from by
  // the prefix, as counting from 1 again for each took seconds for 2,000 shapes.
  const numbers = new Map<string, number>();
  const fresh = (prefix: string) => {
    let n = numbers.get(prefix) ?? 1;
    while (
      document.objects[`${prefix}-${n}`] ||
      document.groups?.[`${prefix}-${n}`]
    ) {
      n += 1;
    }
    numbers.set(prefix, n + 1);
    return `${prefix}-${n}`;
  };
  const plate = platesOf(document);
  const boxes = cuts.map(
    (cut) => boundsOf(outlinesOfData(cut.pocket).loops) as Bounds,
  );
  const clear = boxes.map((box) => cleared(box));
  const groups: Operation[] = [];
  const made: InlayObjects = {
    pockets: [],
    inserts: [],
    pocketNumbers: [],
    insertNumbers: [],
  };
  const labels: Bounds[] = [];
  const pockets: Id[] = [];
  const inserts: Id[] = [];
  cuts.forEach((cut, at) => {
    const number = at + 1;
    const from = plateOf(document, cut.id);
    const shift = plateLeft(document, plate) - plateLeft(document, from);
    const drop = plateTop(document, plate) - plateTop(document, from);
    const [pocketGroup, insertGroup] = [fresh("group"), fresh("group")];
    pockets.push(pocketGroup);
    inserts.push(insertGroup);
    groups.push(
      {
        type: "add-group",
        group: {
          id: pocketGroup,
          name: names.pocket(number),
          inlay: { part: "pocket", number, kerf: inlay.base.kerf },
        },
      },
      {
        type: "add-group",
        group: {
          id: insertGroup,
          name: names.insertPart(number),
          inlay: {
            part: "insert",
            number,
            kerf: inlay.insert.kerf,
            fit: inlay.fit,
          },
        },
      },
    );
    const outline = (
      name: string,
      d: string,
      stroke: string,
      group: Id,
      x: number,
      y: number,
    ): DrawObject => ({
      id: fresh("path"),
      kind: "path",
      name,
      transform: [1, 0, 0, 1, x, y],
      style: { fill: null, stroke, strokeWidth: 0.1 },
      process: null,
      group,
      d,
    });
    made.pockets.push(
      outline(
        names.pocket(number),
        cut.pocket,
        POCKET_STROKE,
        pocketGroup,
        0,
        0,
      ),
    );
    made.inserts.push(
      outline(
        names.insertPart(number),
        cut.insert,
        INSERT_STROKE,
        insertGroup,
        shift,
        drop,
      ),
    );
    if (!(inlay.numbers && cuts.length > 1)) {
      return;
    }
    // The number as large as fits inside the insert, by the half of its diagonal, at
    // most NUMBER_SIZE.most.
    const inner = innerSpot(outlinesOfData(cut.insert).loops);
    const unit = numberOutline(number, 1).box;
    const size = Math.min(
      NUMBER_SIZE.most,
      (inner.room - NUMBER_MARGIN) / (Math.hypot(unit.width, unit.height) / 2),
    );
    if (size < NUMBER_SIZE.least) {
      return;
    }
    const [width, height] = [unit.width * size, unit.height * size];
    const spot = besideSpot(
      boxes[at] as Bounds,
      width,
      height,
      {
        x: plateLeft(document, from),
        y: plateTop(document, from),
        width: document.artboard.width,
        height: document.artboard.height,
      },
      [...clear.slice(0, at), ...clear.slice(at + 1), ...labels],
    );
    labels.push(
      cleared({
        x: spot[0] - width / 2,
        y: spot[1] - height / 2,
        width,
        height,
      }),
    );
    made.pocketNumbers.push(
      numberText(
        fresh("text"),
        `${names.pocket(number)} · ${number}`,
        number,
        size,
        spot,
        pocketGroup,
      ),
    );
    made.insertNumbers.push(
      numberText(
        fresh("text"),
        `${names.insertPart(number)} · ${number}`,
        number,
        size,
        [inner.at[0] + shift, inner.at[1] + drop],
        insertGroup,
      ),
    );
  });
  const operations: Operation[] = [];
  const layers: Layer[] = [];
  // Each kind of object onto its layer: one of the drawing's of that name, process and
  // values, else a new one on top; none for numbers where there are none.
  const onto = (
    objects: readonly DrawObject[],
    name: string,
    process: "cut" | "engrave-vector",
    laser: Laser | undefined,
  ) => {
    if (objects.length === 0) {
      return;
    }
    const running = { ...document, layers: [...document.layers, ...layers] };
    let layer = running.layers.find(
      (each) =>
        each.name === name &&
        each.process === process &&
        !each.locked &&
        sameLaser(each.laser, laser),
    );
    if (!layer) {
      layer = {
        id: newId(running, "layer"),
        name,
        visible: true,
        locked: false,
        process,
        ...(laser ? { laser } : {}),
        objects: [],
      };
      layers.push(layer);
      operations.push({
        type: "add-layer",
        layer,
        index: running.layers.length,
      });
    }
    const { id, objects: there } = layer;
    objects.forEach((object, at) => {
      operations.push({
        type: "add-object",
        layer: id,
        index: there.length + at,
        object,
      });
    });
  };
  onto(made.pockets, names.base, "cut", inlay.base.cut);
  onto(made.inserts, names.insert, "cut", inlay.insert.cut);
  onto(
    made.pocketNumbers,
    names.baseNumbers,
    "engrave-vector",
    inlay.base.engrave,
  );
  onto(
    made.insertNumbers,
    names.insertNumbers,
    "engrave-vector",
    inlay.insert.engrave,
  );
  // The shapes go last, so that no new id is one of theirs.
  const gone = cuts.map((cut) => cut.id);
  return {
    label: `Make an inlay of ${cuts.length} shape(s)`,
    operations: [
      ...groups,
      ...operations,
      ...gone.map((id): Operation => ({ type: "remove-object", id })),
      ...emptiedGroups(document, gone).map(
        (id): Operation => ({ type: "remove-group", id }),
      ),
      { type: "set-plates", plates: plate + 1 },
    ],
    pockets,
    inserts,
    plate,
  };
}
