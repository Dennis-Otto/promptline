/**
 * The length of the paths that the machine follows: the outlines of the objects that
 * it cuts, scores or engraves as lines, by process, in mm on the artboard, without the
 * gaps of holding tabs. What a job takes depends on it, with the speed that xTool
 * Studio sets. Plain functions, for the window and the chat alike.
 */
import { kept } from "../kept.ts";
import { polylines } from "./dxf.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  objectOf,
  type Process,
  withoutHelpers,
} from "./model.ts";
import { tabbedPolylines } from "./tabs.ts";

/** The processes whose machine follows outlines, which have a length. */
export const LINE_PROCESSES = [
  "cut",
  "score",
  "engrave-vector",
  "print-and-cut",
] as const satisfies readonly Process[];
export type LineProcess = (typeof LINE_PROCESSES)[number];

/** The lengths measured, by the object, which stays the same value as long as it is unchanged. */
const measured = new WeakMap<DrawObject, number | null>();

/**
 * The lengths of path data without holding tabs, by the turn and the scale of its
 * transform: a move leaves them as they were, so that moving thousands of paths
 * measures none of them again. As many as a large drawing has paths.
 */
const pathLengths = kept(() => new Map<string, number | null>(), 20_000);

/** The length of the outlines of an object on the artboard, in mm; null for one without, such as a picture. */
export function outlineLength(object: DrawObject): number | null {
  if (measured.has(object)) {
    return measured.get(object) as number | null;
  }
  const length =
    object.kind === "path" && !object.tabs
      ? pathLength(object)
      : measure(object);
  measured.set(object, length);
  return length;
}

/**
 * The lengths of the outlines of all objects of a document, in the order of its objects,
 * NaN for one without: worked out by the thread that read it (OpenedAhead).
 */
export function lengthsOf(document: Document): Float64Array {
  return Float64Array.from(
    Object.values(document.objects),
    (object) => outlineLength(object) ?? Number.NaN,
  );
}

/**
 * Takes the length of an object as lengthsOf gave it for the same one, for its path data
 * too, so that a move measures it no more; what is known already stays.
 */
export function seedLength(object: DrawObject, length: number): void {
  if (measured.has(object)) {
    return;
  }
  const own = Number.isNaN(length) ? null : length;
  measured.set(object, own);
  if (object.kind === "path" && !object.tabs) {
    pathLengths(object.d).set(turnOf(object), own);
  }
}

/** The turn and the scale of an object, by which the lengths of its path data are kept. */
const turnOf = ({ transform: [a, b, c, d] }: DrawObject) =>
  `${a} ${b} ${c} ${d}`;

function pathLength(object: DrawObject & { d: string }): number | null {
  const lengths = pathLengths(object.d);
  const turned = turnOf(object);
  if (lengths.has(turned)) {
    return lengths.get(turned) as number | null;
  }
  const length = measure(object);
  lengths.set(turned, length);
  return length;
}

function measure(object: DrawObject): number | null {
  const lines = object.tabs
    ? tabbedPolylines(object, object.tabs)
    : polylines(object);
  if (!lines) {
    return null;
  }
  const [a, b, c, d, e, f] = object.transform;
  let total = 0;
  for (const line of lines) {
    const points = line.points.map(
      ([x, y]) => [a * x + c * y + e, b * x + d * y + f] as const,
    );
    const ends = line.closed ? points.length : points.length - 1;
    for (let at = 0; at < ends; at += 1) {
      const [x0, y0] = points[at] as readonly [number, number];
      const [x1, y1] = points[(at + 1) % points.length] as readonly [
        number,
        number,
      ];
      total += Math.hypot(x1 - x0, y1 - y0);
    }
  }
  return total;
}

/**
 * The lengths of the outlines by process, of the objects named or of all on the
 * visible layers, each process once, in the order of LINE_PROCESSES.
 */
export function processLengths(
  document: Document,
  ids?: readonly Id[],
): { process: LineProcess; length: number }[] {
  const chosen = ids ? new Set(ids) : null;
  const totals = new Map<LineProcess, number>();
  // Helpers aren't cut.
  const cut = withoutHelpers(document);
  for (const layer of cut.layers.filter((each) => each.visible)) {
    for (const id of layer.objects) {
      // The object's own process, or that of the layer that holds it: this one, which
      // spares looking for it among the layers, thousands of times for a large drawing.
      const process = (objectOf(document, id).process ??
        layer.process) as LineProcess;
      const length =
        (chosen === null || chosen.has(id)) && LINE_PROCESSES.includes(process)
          ? outlineLength(document.objects[id] as DrawObject)
          : null;
      if (length !== null) {
        totals.set(process, (totals.get(process) ?? 0) + length);
      }
    }
  }
  return LINE_PROCESSES.flatMap((process) => {
    const length = totals.get(process);
    return length === undefined ? [] : [{ process, length }];
  });
}
