/**
 * The job of the laser: how long it runs, and in which order it cuts. The time is
 * an estimate from the laser of each layer: lines at their speed as often as they
 * run, an engraved area line by line at the lines per mm of its picture or of the
 * machine, and the moves between the objects at the speed the head travels without
 * burning. A cut goes inside out, the holes of a part before the part, which would
 * fall and move once cut free; and from each part to the nearest next, which keeps
 * the moves short.
 */
import { boxOf } from "./check.ts";
import { DOTS_PER_MM, linesOf } from "./dither.ts";
import { outlineLength } from "./length.ts";
import { type Machine, machineOf } from "./machines.ts";
import type { Laser } from "./materials.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  type Process,
  withoutHelpers,
} from "./model.ts";
import type { Operation } from "./operations.ts";

/** How fast the head moves without burning, in mm/s. */
export const TRAVEL_SPEED = 400;

/** The space between the lines of an engraved area, in mm, where nothing names the lines per mm. */
export const LINE_SPACING = 1 / DOTS_PER_MM;

/** The laser of a process where its layer has none, as a material starts. */
const START: Record<Process, Laser> = {
  cut: { power: 60, speed: 10, passes: 1 },
  score: { power: 15, speed: 150, passes: 1 },
  "engrave-vector": { power: 20, speed: 300, passes: 1 },
  "engrave-raster": { power: 25, speed: 350, passes: 1 },
  "print-and-cut": { power: 60, speed: 10, passes: 1 },
  none: { power: 0, speed: 1, passes: 0 },
};

/** The time of a job in seconds, of each process, and of the moves between the objects. */
export interface JobTime {
  readonly seconds: number;
  readonly processes: readonly {
    readonly process: Process;
    readonly seconds: number;
  }[];
  readonly travel: number;
}

const middle = (box: { x: number; y: number; width: number; height: number }) =>
  [box.x + box.width / 2, box.y + box.height / 2] as const;

/** The times and the orders found, by document, which never changes once made. */
const times = new WeakMap<
  Document,
  { readonly own: readonly Machine[]; readonly time: JobTime }
>();
/** No machines of the user's own, one list for all, so that the times found are kept. */
const NONE: readonly Machine[] = [];
const orders = new WeakMap<
  Document,
  { label: string; operations: Operation[] } | null
>();

/**
 * How long the laser runs the document, by the laser of each layer: an engraved area
 * at the lines per mm of its picture, else at those of the machine of the artboard,
 * one of xTool's or of the user's own.
 */
export function jobTime(
  document: Document,
  own: readonly Machine[] = NONE,
): JobTime {
  const known = times.get(document);
  if (known?.own === own) {
    return known.time;
  }
  const time = timeOf(document, own);
  times.set(document, { own, time });
  return time;
}

function timeOf(document: Document, own: readonly Machine[]): JobTime {
  const machine = machineOf(document.artboard, own);
  const shown = withoutHelpers(document);
  const byProcess = new Map<Process, number>();
  let travel = 0;
  let at: readonly [number, number] = [0, 0];
  for (const layer of shown.layers.filter((each) => each.visible)) {
    for (const id of layer.objects) {
      const object = shown.objects[id] as DrawObject;
      const process = object.process ?? layer.process;
      const box = boxOf(object);
      if (process === "none" || !box) {
        continue;
      }
      const laser = layer.laser ?? START[process];
      // An area is engraved line by line; a line is run along.
      const area =
        process === "engrave-raster" ||
        (process === "engrave-vector" && object.style.fill !== null);
      // A picture at its own lines, as it is engraved; a filled shape at the machine's.
      const lines =
        object.kind === "image" && object.raster
          ? linesOf(object.raster, machine)
          : (machine?.linesPerMm ?? DOTS_PER_MM);
      const length = area
        ? (box.width + 2) * Math.ceil(box.height * lines - 1e-9)
        : (outlineLength(object) ?? 0);
      const seconds = (length / laser.speed) * laser.passes;
      byProcess.set(process, (byProcess.get(process) ?? 0) + seconds);
      const next = middle(box);
      travel += Math.hypot(next[0] - at[0], next[1] - at[1]);
      at = next;
    }
  }
  const processes = [...byProcess].map(([process, seconds]) => ({
    process,
    seconds,
  }));
  const moves = travel / TRAVEL_SPEED;
  return {
    seconds: processes.reduce((sum, each) => sum + each.seconds, 0) + moves,
    processes,
    travel,
  };
}

/** A time as people say it: 45 s, 3 min 20 s, 1 h 5 min. */
export function spokenTime(seconds: number): string {
  const whole = Math.max(1, Math.round(seconds));
  if (whole < 60) {
    return `${whole} s`;
  }
  const minutes = Math.floor(whole / 60);
  if (minutes < 60) {
    return `${minutes} min ${whole % 60} s`;
  }
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** Whether one box lies within another, as a hole lies in its part. */
function within(
  inner: { x: number; y: number; width: number; height: number },
  outer: { x: number; y: number; width: number; height: number },
): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height &&
    inner.width * inner.height < outer.width * outer.height
  );
}

/**
 * The order of the objects of a layer that cuts: those inside others first, the
 * deepest first, and among each depth from the nearest to the next.
 */
export function cutOrder(document: Document, ids: readonly Id[]): Id[] {
  const found = ids.flatMap((id) => {
    const box = boxOf(document.objects[id] as DrawObject);
    return box ? [{ id, box }] : [];
  });
  // How many others each lies in, which stays as the others are taken.
  const boxes = found.map((one) => ({
    ...one,
    depth: found.filter((other) => other !== one && within(one.box, other.box))
      .length,
  }));
  const left = [...boxes];
  const order: Id[] = [];
  let at: readonly [number, number] = [0, 0];
  while (left.length > 0) {
    const deepest = Math.max(...left.map((each) => each.depth));
    const level = left.filter((each) => each.depth === deepest);
    const next = level.reduce((best, each) => {
      const [bx, by] = middle(best.box);
      const [ex, ey] = middle(each.box);
      return Math.hypot(ex - at[0], ey - at[1]) <
        Math.hypot(bx - at[0], by - at[1])
        ? each
        : best;
    });
    order.push(next.id);
    at = middle(next.box);
    left.splice(left.indexOf(next), 1);
  }
  // Those without a box keep their place, after the others.
  return [...order, ...ids.filter((id) => !order.includes(id))];
}

/** The step that puts each layer that cuts in its order; null where it is in it already. */
export function cutOrderEdit(
  document: Document,
): { label: string; operations: Operation[] } | null {
  if (orders.has(document)) {
    return orders.get(document) as {
      label: string;
      operations: Operation[];
    } | null;
  }
  const edit = orderOf(document);
  orders.set(document, edit);
  return edit;
}

function orderOf(
  document: Document,
): { label: string; operations: Operation[] } | null {
  const operations: Operation[] = document.layers
    .filter((layer) => layer.process === "cut")
    .flatMap((layer) => {
      // Each move takes the next object to its place; those before it are in theirs.
      const now = [...layer.objects];
      return cutOrder(document, layer.objects).flatMap((id, index) => {
        if (now[index] === id) {
          return [];
        }
        now.splice(now.indexOf(id), 1);
        now.splice(index, 0, id);
        return [{ type: "move-object" as const, id, layer: layer.id, index }];
      });
    });
  return operations.length > 0
    ? { label: "Order the cuts inside out", operations }
    : null;
}
