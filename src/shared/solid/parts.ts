/**
 * The parts of a design as the laser cuts them out, for SolidCraft to build them in 3D
 * as decision 0384 hands them over. A part is each closed outline that a shown layer
 * cuts on a plate, with the closed outlines right inside it as its holes, by the rule
 * of even and odd. It doesn't matter whether they are parts of one path or objects of
 * their own, as the walls of a box and the holes for its axles are.
 *
 * Each part keeps its outline, its curves as curves, a run of short straight lines as
 * fewer within 0.01 mm, as a curve flattened into hundreds of them, which SolidCraft
 * takes seconds to press into the wood: SVG in mm, its top left corner at 0, 0. What
 * is engraved, scored or printed on it comes as a picture of the same size, which lies
 * on the face that the laser worked on. These are plain functions, so that the window,
 * the chat and the tests take the same parts.
 */
import {
  frameOf,
  type Placement,
  pointsBox,
  type Vector,
  worldBox,
} from "../document/assembly.ts";
import { inZone } from "../document/bed.ts";
import { closedOutlines } from "../document/clip-part.ts";
import { blankOn } from "../document/document-blank.ts";
import { linesBytes } from "../document/dxf.ts";
import { anchorArea, fewerLines } from "../document/fewer-lines.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  type Layer,
  type Process,
  platesOf,
} from "../document/model.ts";
import {
  type Draft,
  type Point,
  parsePath,
  toPathData,
} from "../document/path-data.ts";
import { plateObjects } from "../document/plate-objects.ts";
import {
  type Bounds,
  boundsOf,
  outlinesOf,
  pieceLoops,
} from "../document/region.ts";
import { elementOf, svgNumber } from "../document/svg.ts";
import { keptBy, objectKey } from "../kept.ts";
import { layerOfObjects, madeBy } from "./marks.ts";

/**
 * The processes whose closed outlines cut a part out of the plate: the laser's cut
 * alone. What a layer prints, as the O1 does it or the C1 with its cut round a print,
 * is a picture on a sheet or a sticker, never a part of the 3D model; on a part, it is
 * a mark of its face (marks.ts).
 */
const CUTTING: readonly Process[] = ["cut"];

/** A part that the laser cuts out, as SolidCraft builds it. */
export interface SolidPart {
  /** Its id: that of the object of its outline, with the place of its outline where the object gives several parts. */
  readonly id: string;
  readonly name: string;
  /** The plate that it is cut from, counted from 0. */
  readonly plate: number;
  /** Its box on the artboard, in mm. */
  readonly box: Bounds;
  /** The area of its material, its holes left out, in mm². */
  readonly area: number;
  /** How many holes it has. */
  readonly holes: number;
  /** A point of its material on the artboard: inside its outline and in none of its holes. */
  readonly inside: Point;
  /**
   * Its outline and its holes as SVG elements in mm on the artboard, as SolidCraft builds
   * them: each run of short straight lines within MODEL_TOLERANCE of fewer as those.
   * Made where they are first asked for, as only a build in SolidCraft takes them.
   */
  readonly elements: readonly string[];
  /** Its outline on the artboard, as short lines. */
  readonly outline: readonly Point[];
  /** Its holes on the artboard, as short lines. */
  readonly holeLines: readonly (readonly Point[])[];
  /** The middle of its material on the artboard, its holes left out: where it balances. */
  readonly centroid: Point;
  /**
   * The objects of its outline and its holes, the outline first, each with the place of
   * the loop in its path; null for a rectangle or an ellipse.
   */
  readonly sources: readonly {
    readonly object: Id;
    readonly index: number | null;
  }[];
}

/**
 * How far a point of a run of straight lines of an outline may lie off the fewer lines
 * that SolidCraft builds in their place, in mm: far finer than the laser cuts.
 */
export const MODEL_TOLERANCE = 0.01;

/**
 * How much the area of a part may change by its fewer lines, of its area; one that would
 * change more, SolidCraft builds exactly, as its check of the volume allows 1 %.
 */
export const MODEL_AREA = 0.001;

/** A closed outline that a layer cuts: where it comes from, its line and its element. */
interface CutLoop {
  readonly object: DrawObject;
  /** Its place among the closed outlines of its path; null for a rectangle or an ellipse. */
  readonly index: number | null;
  readonly points: readonly Point[];
  /** Its elements, made once where a build in SolidCraft asks for them. */
  readonly elements: () => LoopElements;
}

/** The elements of a closed outline. */
interface LoopElements {
  readonly element: string;
  /** Its element with fewer straight lines, as SolidCraft builds it, and how much larger that is, in mm². */
  readonly model: string;
  readonly grown: number;
}

/** What a function gives, worked out where it is first asked for. */
function once<T>(make: () => T): () => T {
  let made: { readonly value: T } | null = null;
  return () => {
    made ??= { value: make() };
    return made.value;
  };
}

/** The area and the middle of a closed line. */
function middleOf(points: readonly Point[]): { area: number; at: Point } {
  let twice = 0;
  let x = 0;
  let y = 0;
  for (let at = 0; at < points.length; at += 1) {
    const [x0, y0] = points[at] as Point;
    const [x1, y1] = points[(at + 1) % points.length] as Point;
    const cross = x0 * y1 - x1 * y0;
    twice += cross;
    x += (x0 + x1) * cross;
    y += (y0 + y1) * cross;
  }
  return { area: Math.abs(twice) / 2, at: [x / (3 * twice), y / (3 * twice)] };
}

/** The middle of the material of a part, each hole taken out of its outline. */
function centroidOf(
  outline: readonly Point[],
  holes: readonly (readonly Point[])[],
): Point {
  const loops = [middleOf(outline), ...holes.map(middleOf)];
  const signs = loops.map((_, at) => (at === 0 ? 1 : -1));
  const area = loops.reduce(
    (sum, loop, at) => sum + (signs[at] as number) * loop.area,
    0,
  );
  const sum = (axis: 0 | 1) =>
    loops.reduce(
      (total, loop, at) =>
        total + (signs[at] as number) * loop.area * loop.at[axis],
      0,
    ) / area;
  return [sum(0), sum(1)];
}

/** The closed outlines that each object cuts, kept by the object, which an edit elsewhere leaves as it is. */
const cutLoops = new WeakMap<DrawObject, readonly CutLoop[]>();

/**
 * How many objects keep their closed outlines by all that they come from: a check in a
 * worker gets a copy of the document after each change, whose objects are new but for
 * the most part the same as before. Each keeps the same outlines then, so its plate the
 * same parts, and all that was worked out for them, such as the material of each part.
 * As many as a large drawing has objects to cut.
 */
const KEPT_LOOPS = 20_000;

/**
 * The closed outlines of an object by all that they come from, its id and its name too,
 * as its objectKey; each names the object that they were first read from, which is the
 * same as this one but for its identity.
 */
const keptLoops = keptBy(objectKey, readLoops, KEPT_LOOPS, linesBytes);

/** The closed outlines that an object cuts, in mm on the artboard; none for a picture. */
function loopsOf(object: DrawObject): readonly CutLoop[] {
  let loops = cutLoops.get(object);
  if (!loops) {
    // A picture, whose data may be large, has no outline to cut.
    loops = object.kind === "image" ? [] : keptLoops(object);
    cutLoops.set(object, loops);
  }
  return loops;
}

/** The closed outlines that an object cuts, read from its shape. */
function readLoops(object: DrawObject): CutLoop[] {
  if (object.kind === "rect" || object.kind === "ellipse") {
    const points = outlinesOf(object).loops[0] as readonly Point[];
    const elements = once(() => {
      // Its line whole, as that of a path is: with its holding tabs it would be a row of
      // open lines, which encloses nothing.
      const { tabs: _tabs, ...whole } = object;
      const element = elementOf(whole, "cut") as string;
      return { element, model: element, grown: 0 };
    });
    return [{ object, index: null, points, elements }];
  }
  return closedOutlines(object).map(({ index, data, points }) => ({
    object,
    index,
    points,
    elements: once(() => {
      const d = data();
      const [drawn] = parsePath(d) as [Draft];
      const fewer = fewerLines(drawn, MODEL_TOLERANCE);
      return {
        element: `<path d="${d}"/>`,
        model: `<path d="${toPathData([fewer])}"/>`,
        grown: Math.abs(anchorArea(fewer)) - Math.abs(anchorArea(drawn)),
      };
    }),
  }));
}

/** The objects of a plate on shown layers, each with the process of its layer. */
function plateMade(
  document: Document,
  plate: number,
  processes: readonly Process[],
): DrawObject[] {
  // The objects of the plate in the order of the layers, as the canvas draws them.
  const layers = layerOfObjects(document);
  return plateObjects(document, plate).flatMap((id) => {
    const layer = layers.get(id) as Layer;
    const object = document.objects[id] as DrawObject;
    return layer.visible && madeBy(object, layer.process, processes)
      ? [object]
      : [];
  });
}

/** A point of the material of a part: inside its outline and in none of its holes. */
function insideOf(loops: readonly (readonly Point[])[], box: Bounds): Point {
  for (let steps = 2; steps <= 256; steps *= 2) {
    for (let row = 1; row < steps; row += 1) {
      for (let column = 1; column < steps; column += 1) {
        const point: Point = [
          box.x + (box.width * column) / steps,
          box.y + (box.height * row) / steps,
        ];
        if (inZone(loops, point)) {
          return point;
        }
      }
    }
  }
  // A part thinner than the finest grid: a point of its outline.
  return loops[0]?.[0] as Point;
}

/**
 * The parts of a design that the laser cuts out, plate by plate, each in the order of
 * its outline on the layers. A path that gives several parts gives each a number after
 * its name; a part keeps its id while the design changes elsewhere.
 */
export function solidParts(document: Document): SolidPart[] {
  let parts = kept.get(document);
  if (!parts) {
    parts = Array.from({ length: platesOf(document) }, (_, plate) =>
      partsOfPlate(plate, plateMade(document, plate, CUTTING).flatMap(loopsOf)),
    ).flat();
    kept.set(document, parts);
  }
  return [...parts];
}

/** The parts of each document, as worked out once for it. */
const kept = new WeakMap<Document, readonly SolidPart[]>();

/**
 * The parts of each plate as last worked out, by the outlines that they came from: a
 * plate whose outlines are the same as then, the same objects in the same order, has
 * the same parts, so that an edit on one plate works out the parts of that one alone.
 */
const lastOfPlate = new Map<
  number,
  { readonly loops: readonly CutLoop[]; readonly parts: readonly SolidPart[] }
>();

/** The parts of a plate from the closed outlines that it cuts, in the order of the layers. */
function partsOfPlate(
  plate: number,
  loops: readonly CutLoop[],
): readonly SolidPart[] {
  const last = lastOfPlate.get(plate);
  if (
    last &&
    last.loops.length === loops.length &&
    last.loops.every((loop, at) => loop === loops[at])
  ) {
    return last.parts;
  }
  const parts = readParts(plate, loops);
  lastOfPlate.set(plate, { loops, parts });
  return parts;
}

/** The parts of a plate worked out from its outlines. */
function readParts(plate: number, loops: readonly CutLoop[]): SolidPart[] {
  const parts: SolidPart[] = [];
  const pieces = pieceLoops(loops.map((loop) => loop.points));
  // How many parts each object gives, which says whether a name needs a number.
  const counts = new Map<Id, number>();
  for (const piece of pieces) {
    const object = (loops[piece.outline] as CutLoop).object.id;
    counts.set(object, (counts.get(object) ?? 0) + 1);
  }
  const numbered = new Map<Id, number>();
  for (const piece of pieces) {
    const outline = loops[piece.outline] as CutLoop;
    const holes = piece.holes.map((at) => loops[at] as CutLoop);
    const several = (counts.get(outline.object.id) as number) > 1;
    const number = (numbered.get(outline.object.id) ?? 0) + 1;
    numbered.set(outline.object.id, number);
    const id = several
      ? `${outline.object.id}:${outline.index}`
      : outline.object.id;
    const name = several
      ? `${outline.object.name} ${number}`
      : outline.object.name;
    // The same outline with the same holes, id and name is the same part as before.
    const last = partsByOutline.get(outline);
    if (
      last &&
      last.part.plate === plate &&
      last.part.id === id &&
      last.part.name === name &&
      last.holes.length === holes.length &&
      last.holes.every((hole, at) => hole === holes[at])
    ) {
      parts.push(last.part);
      continue;
    }
    const lines = [outline.points, ...holes.map((hole) => hole.points)];
    const box = boundsOf([outline.points]) as Bounds;
    const area =
      middleOf(outline.points).area -
      holes.reduce((sum, hole) => sum + middleOf(hole.points).area, 0);
    const elements = once(() => {
      const [own, ...others] = [outline, ...holes].map((loop) =>
        loop.elements(),
      ) as [LoopElements, ...LoopElements[]];
      // The fewer lines, unless they change the area of its material by more than a little.
      const grown =
        own.grown - others.reduce((sum, hole) => sum + hole.grown, 0);
      const exact = Math.abs(grown) > area * MODEL_AREA;
      return [own, ...others].map((each) =>
        exact ? each.element : each.model,
      );
    });
    const part: SolidPart = {
      id,
      name,
      plate,
      box,
      area,
      holes: holes.length,
      inside: insideOf(lines, box),
      get elements() {
        return elements();
      },
      outline: outline.points,
      holeLines: holes.map((hole) => hole.points),
      centroid: centroidOf(
        outline.points,
        holes.map((hole) => hole.points),
      ),
      sources: [outline, ...holes].map((loop) => ({
        object: loop.object.id,
        index: loop.index,
      })),
    };
    partsByOutline.set(outline, { holes, part });
    parts.push(part);
  }
  return parts;
}

/**
 * The part last made of each outline, with its holes: an edit of one part of a plate
 * of many works out that one again, and keeps the others, the very same parts, so that
 * what was made of them, such as their shapes in 3D, is known to be the same.
 */
const partsByOutline = new WeakMap<
  CutLoop,
  { readonly holes: readonly CutLoop[]; readonly part: SolidPart }
>();

/** Whether a direction runs along an axis of the world. */
function alongAxis(way: Vector): boolean {
  return way.every((value) => value === 0 || Math.abs(value) === 1);
}

/**
 * The box in the world of a part where it lies, as thick as worldBox takes it: that of its
 * outline, not of its box on the plate, whose corners a wheel doesn't fill, so that one
 * that is turned reaches no lower and no farther than it does.
 */
export function placedBox(
  part: SolidPart,
  placement: Placement,
  material: number,
): { readonly min: Vector; readonly max: Vector } {
  const { x, down } = frameOf(placement);
  // Unturned or turned by right angles, the two boxes are the same.
  return alongAxis(x) && alongAxis(down)
    ? worldBox(placement, part.box, material)
    : pointsBox(
        placement,
        part.outline.map(([u, v]): Point => [u - part.box.x, v - part.box.y]),
        material,
      );
}

/** The outline and the holes of a part as SVG in mm, its top left corner that of its box. */
export function partSvg(part: SolidPart): string {
  const { x, y, width, height } = part.box;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${svgNumber(width)}mm" height="${svgNumber(height)}mm" viewBox="0 0 ${svgNumber(width)} ${svgNumber(height)}"><g transform="translate(${svgNumber(-x)} ${svgNumber(-y)})"><g fill="#000000" fill-rule="evenodd" stroke="none">${part.elements.join("")}</g></g></svg>`;
}

/** The size of a sheet in the name of a material, such as 600 x 400 mm or 600 × 400 × 3 mm. */
const SHEET_SIZE =
  /\d+(?:[.,]\d+)?(?:\s*mm)?(?:\s*[x×*]\s*\d+(?:[.,]\d+)?(?:\s*mm\b)?)+/gi;

/** A number as people write it, with a point or a comma. */
const numberOf = (text: string) => Number(text.replace(",", "."));

/** The shortest side of a sheet, in mm: a number below is none, as in 2 x 3 mm glued. */
const LEAST_SIDE = 50;

/**
 * The thickness that the name of a material says, in mm, or null: the first number of
 * mm that isn't of the size of its sheet; of a sheet of three numbers the least.
 */
function namedThickness(name: string): number | null {
  const said = name
    .replace(SHEET_SIZE, (size) => {
      const sides = (size.match(/\d+(?:[.,]\d+)?/g) as string[]).map(numberOf);
      const least = Math.min(...sides);
      return sides.length > 2
        ? ` ${least} mm `
        : least >= LEAST_SIDE
          ? " "
          : size;
    })
    .match(/(\d+(?:[.,]\d+)?)\s*mm\b/i);
  return said ? numberOf(said[1] as string) : null;
}

/**
 * The thickness of the material in mm: that of the blank that the drawing lies on, else as
 * the user's library has the material of the drawing, or as its name says it, as in
 * "Poplar plywood 6 mm"; null where none does.
 */
export function materialThickness(
  document: Document,
  library: readonly { readonly id: string; readonly thickness: number }[],
): number | null {
  const blank = blankOn(document)?.thickness;
  if (blank !== undefined) {
    return blank;
  }
  const material = document.material;
  if (!material) {
    return null;
  }
  const own = library.find((each) => each.id === material.id);
  return own ? own.thickness : namedThickness(material.name);
}
