/**
 * The kerf of the laser, made up for in the export: a cut burns away a width of the
 * material, half of it on each side of its line, so that a part comes out smaller and a
 * hole larger by the kerf. Where a layer names its kerf, each closed outline that it
 * cuts moves half the kerf outwards and each hole half the kerf inwards, so that the
 * laser burns only what is waste. What is a hole tells the rule of even and odd, as the
 * parts of the 3D view have it: whichever way its line runs, and whether it is a part of
 * the path of its outline or an object of its own, such as the bore of a wheel. The
 * holding tabs of a shape stay, each where it is drawn. The document keeps its sizes;
 * only the copy for the file changes. Open lines, and what the layer scores or engraves,
 * stay as they are, and so do the panels of a box and the parts of a hinge, a latch or a
 * lock with a kerf of their own, and the pockets and inserts of an inlay, which make up
 * for the kerf in their own outlines, not to do it twice; and a comb that tells the
 * kerf, whose slots measure it only where they are cut as drawn. What the C1 cuts stays
 * too, though its layer has the kerf of its material: that is a laser's, and a blade
 * burns nothing away.
 */
import { zoneTestOf } from "../../shared/document/bed.ts";
import { madeBy } from "../../shared/document/device-route.ts";
import { polylines } from "../../shared/document/dxf.ts";
import {
  type Document,
  type DrawObject,
  IDENTITY,
  type Id,
} from "../../shared/document/model.ts";
import type { Operation } from "../../shared/document/operations.ts";
import {
  type Anchor,
  type Draft,
  type Point,
  parsePath,
  toPathData,
  transformedPath,
} from "../../shared/document/path-data.ts";
import { plateOf } from "../../shared/document/plate-objects.ts";
import {
  aroundOf,
  boundsOf,
  moved,
  outlinesOf,
} from "../../shared/document/region.ts";
import { isSingleLine } from "../../shared/document/single-line.ts";
import {
  evenOdd,
  evenOddParts,
  turningOf,
} from "../../shared/document/winding.ts";
import type { Geometry } from "./boolean.ts";
import { insertPoint } from "./points.ts";

/** Whether an object is closed all round: a shape, a text of outlined letters, or a path of closed parts only. */
function closed(object: DrawObject): boolean {
  if (object.kind === "text") {
    return !isSingleLine(object.fontFamily);
  }
  if (object.kind !== "path") {
    return object.kind !== "image";
  }
  const parts = parsePath(object.d);
  return !!parts && parts.length > 0 && parts.every((part) => part.closed);
}

/** A closed outline that the drawing cuts: the object that it is of, its place among the parts of its path, and its points on the artboard. */
interface CutLoop {
  readonly object: DrawObject;
  readonly part: number;
  readonly points: readonly Point[];
}

/** The closed outlines of an object that is cut. */
function loopsOf(object: DrawObject): CutLoop[] {
  return (polylines(object) ?? []).flatMap(
    ({ points, closed: closes }, part) =>
      points.length > 2 &&
      (closes ||
        Math.hypot(
          (points.at(-1) as Point)[0] - (points[0] as Point)[0],
          (points.at(-1) as Point)[1] - (points[0] as Point)[1],
        ) < 1e-6)
        ? [
            {
              object,
              part,
              points: points.map((point) => moved(object.transform, point)),
            },
          ]
        : [],
  );
}

/** How many points of an outline tell whether it lies in another. */
const WITHIN_POINTS = 16;

/**
 * Whether an outline lies wholly inside another: its box in the other's, and most of its
 * points, as those of a hole that touches the edge may lie on it. Not a part beside
 * another that shares a line with it, whose first point may count as inside.
 */
function within(inner: CutLoop, outer: CutLoop): boolean {
  const [a, b] = [inner, outer].map(
    (loop) =>
      boundsOf([loop.points]) as NonNullable<ReturnType<typeof boundsOf>>,
  ) as [
    NonNullable<ReturnType<typeof boundsOf>>,
    NonNullable<ReturnType<typeof boundsOf>>,
  ];
  if (
    a.x < b.x - 1e-6 ||
    a.y < b.y - 1e-6 ||
    a.x + a.width > b.x + b.width + 1e-6 ||
    a.y + a.height > b.y + b.height + 1e-6
  ) {
    return false;
  }
  const holds = zoneTestOf(zoneOf(outer));
  const every = Math.ceil(inner.points.length / WITHIN_POINTS);
  const asked = inner.points.filter((_, at) => at % every === 0);
  return 2 * asked.filter(holds).length > asked.length;
}

/** The zone of each outline, the same one each time, which zoneTestOf keeps its test with. */
const zones = new WeakMap<CutLoop, readonly (readonly Point[])[]>();
function zoneOf(loop: CutLoop): readonly (readonly Point[])[] {
  let zone = zones.get(loop);
  if (!zone) {
    zone = [loop.points];
    zones.set(loop, zone);
  }
  return zone;
}

/**
 * For each closed outline that a drawing cuts, by its object and its place in the path,
 * whether it lies in an odd number of outlines of other objects, as the bore of a wheel
 * lies in the wheel: such an outline is a hole where it would be a part by itself, and
 * the other way round. A frame without tabs round parts with holding tabs, as the card
 * of a kit that they break out of, counts for none of them.
 */
function insideOthers(
  document: Document,
): ReadonlyMap<Id, ReadonlyMap<number, boolean>> {
  const loops = document.layers
    .filter((layer) => layer.visible)
    .flatMap((layer) =>
      layer.objects.flatMap((id) => {
        const object = document.objects[id] as DrawObject;
        return (object.process ?? layer.process) === "cut"
          ? loopsOf(object)
          : [];
      }),
    );
  const at = (index: number) => loops[index] as CutLoop;
  const around = aroundOf(loops.map((loop) => loop.points)).map((list, index) =>
    list.filter((other) => within(at(index), at(other))),
  );
  const found = new Map<Id, Map<number, boolean>>();
  for (const [index, { object, part }] of loops.entries()) {
    const list = around[index] as number[];
    const held = [index, ...list].filter((each) => at(each).object.tabs);
    const others = list.filter(
      (other) =>
        at(other).object !== object &&
        (at(other).object.tabs ||
          !held.some((each) => (around[each] as number[]).includes(other))),
    );
    const parts = found.get(object.id) ?? new Map<number, boolean>();
    parts.set(part, others.length % 2 === 1);
    found.set(object.id, parts);
  }
  return found;
}

/** How many parts path data has. */
const partsIn = (d: string) => d.split(/m/i).length - 1;

/** Path data whose parts start where the outlines of an object start, as its tabs lie along each outline from there. */
function startedAs(d: string, object: DrawObject): string {
  const starts = outlinesOf(object).loops.map((loop) => loop[0] as Point);
  return toPathData(
    (parsePath(d) as Draft[]).map((part) => {
      let best = { distance: Number.POSITIVE_INFINITY, part };
      for (const start of starts) {
        const added = insertPoint([part], start, best.distance);
        if (added) {
          const { anchors } = added.parts[0] as Draft;
          const { index } = added.ref;
          const [x, y] = (anchors[index] as Anchor).at;
          best = {
            distance: Math.hypot(x - start[0], y - start[1]),
            part: {
              closed: part.closed,
              anchors: [...anchors.slice(index), ...anchors.slice(0, index)],
            },
          };
        }
      }
      return best.part;
    }),
  );
}

/**
 * The outline of a shape that a laser follows whose cut is wider by twice `half`: what
 * encloses material moves outwards by it, what is a hole inwards. `inside` says of each
 * part of its path whether it lies in an odd number of outlines of other objects, and
 * none is missing of what a laser cut before: a hole narrower than the cut, which would
 * close, stays as it is drawn. Null where nothing is left of a shape.
 */
export function kerfOutline(
  object: DrawObject,
  inside: readonly boolean[],
  half: number,
  geometry: Geometry,
): string | null {
  const outline = geometry.outline(object);
  if (outline === null) {
    return null;
  }
  // A path means a part inside another as a hole, whichever way it runs; the letters of
  // a font are turned already, and may overlap.
  const shape = object.kind === "path" ? evenOdd(outline) : outline;
  const grown = (d: string, hole: boolean) =>
    geometry.offset(d, hole ? -half : half);
  const started = (d: string | null) =>
    d !== null && object.tabs ? startedAs(d, object) : d;
  /** Each part by itself, where they can't move together: a hole inwards, the others outwards. */
  const each = (d: string, insideOf: (at: number) => boolean) =>
    evenOddParts(parsePath(d) as Draft[])
      .parts.map((part, at) => {
        const d = toPathData([{ ...part, closed: true }]);
        const [loop = []] = outlinesOf({ ...object, ...PLAIN, d }).loops;
        return grown(d, turningOf(loop) < 0 !== insideOf(at)) ?? d;
      })
      .join("");
  const hole = inside[0] === true;
  if (inside.some((other) => other !== hole)) {
    // Some of its parts lie in other shapes and some don't.
    const placed = transformedPath(
      (object as { d: string }).d,
      object.transform,
    ) as string;
    return started(each(placed, (at) => inside[at] === true));
  }
  // Parts cut out of another shape shrink together only once united, as the line of a
  // letter that lies in the next one would cut that one too.
  const whole =
    hole && partsIn(shape) > 1
      ? (geometry.combine(shape, shape, "union") ?? shape)
      : shape;
  const made = grown(whole, hole);
  if (made === null || partsIn(made) >= partsIn(shape)) {
    return started(made);
  }
  // Fewer parts than before: as many as letters that touch have once united, or a hole
  // that the cut closed.
  const united = geometry.combine(shape, shape, "union");
  return started(
    united === null || partsIn(made) >= partsIn(united)
      ? made
      : each(united, () => hole),
  );
}

/** What makes the path of a part of a shape an object that outlinesOf reads as it lies. */
const PLAIN = {
  kind: "path",
  transform: IDENTITY,
  style: { fill: null, stroke: null, strokeWidth: 0 },
} as const;

/**
 * How the outlines of the shapes for a kerf are made, as kerfOutline makes them: by the
 * workers off the page, or at once.
 */
export interface KerfMaker {
  kerf(
    object: DrawObject,
    inside: readonly boolean[],
    half: number,
  ): string | null | Promise<string | null>;
}

/**
 * The step that makes up for the kerf in a copy of the document for the export: each
 * closed outline that a layer with a kerf cuts as a path half the kerf further out, and
 * each hole half the kerf further in, in its place; null where nothing changes. Those of
 * the objects named alone, where an export takes some, among all that lie round them.
 * `alive` hears of each outline made, as those of many detailed parts take a while.
 */
export async function kerfEdit(
  document: Document,
  maker: KerfMaker,
  only: readonly Id[] = [],
  alive: () => void = () => {},
): Promise<{ label: string; operations: Operation[] } | null> {
  const asked = only.length > 0 ? new Set(only) : null;
  let holes: ReturnType<typeof insideOthers> | null = null;
  const made: Promise<Operation[]>[] = [];
  for (const layer of document.layers) {
    const kerf = layer.kerf ?? 0;
    layer.objects.forEach((id, index) => {
      const object = document.objects[id] as DrawObject;
      const group = object.group ? document.groups?.[object.group] : undefined;
      if (
        asked?.has(id) === false ||
        !(kerf > 0 && (object.process ?? layer.process) === "cut") ||
        (group?.box?.kerf ??
          group?.mechanism?.kerf ??
          group?.piece?.kerf ??
          0) > 0 ||
        group?.inlay ||
        group?.test?.kind === "kerf" ||
        (object.kind === "path" && object.generator?.type === "comb") ||
        !closed(object) ||
        madeBy(document, plateOf(document, id), "cut")[0]?.device === "c1"
      ) {
        return;
      }
      holes ??= insideOthers(document);
      const parts = holes.get(id);
      const inside = (polylines(object) ?? []).map(
        (_, part) => parts?.get(part) === true,
      );
      made.push(
        (async () => {
          const d = await maker.kerf(object, inside, kerf / 2);
          alive();
          return d === null
            ? []
            : [
                { type: "remove-object", id },
                {
                  type: "add-object",
                  layer: layer.id,
                  index,
                  object: {
                    id,
                    kind: "path",
                    name: object.name,
                    transform: IDENTITY,
                    style: {
                      fill: null,
                      stroke: object.style.stroke ?? "#000000",
                      strokeWidth: object.style.stroke
                        ? object.style.strokeWidth
                        : 0.1,
                    },
                    process: object.process,
                    ...(object.group ? { group: object.group } : {}),
                    ...(object.tabs ? { tabs: object.tabs } : {}),
                    d,
                  },
                },
              ];
        })(),
      );
    });
  }
  const operations = (await Promise.all(made)).flat();
  return operations.length > 0
    ? { label: "Make up for the kerf", operations }
    : null;
}
