/**
 * Letters that hold together when the laser cuts them, as steps of the history: a
 * stencil, its islands held by bridges; letters welded into one piece; and a cake
 * topper, a name on stakes, which its group keeps the numbers of and draws anew when
 * they change. The plan comes from letters.ts; CanvasKit unites and subtracts. Plain
 * functions, so that the tests run them with CanvasKit and without a page.
 */
import { inZone } from "../../shared/document/bed.ts";
import {
  barOf,
  baselineOf,
  bridgesOf,
  connectorsOf,
  joinWidth,
  lettersWidth,
  MAX_PIECES,
  oriented,
  type Piece,
  piecesOf,
  polygonData,
  scaleOf,
  stakesOf,
  type Topper,
  type TopperText,
} from "../../shared/document/letters.ts";
import {
  type Document,
  type DrawObject,
  IDENTITY,
  type Id,
  newId,
} from "../../shared/document/model.ts";
import type { Operation } from "../../shared/document/operations.ts";
import {
  type Draft,
  parsePath,
  toPathData,
} from "../../shared/document/path-data.ts";
import {
  type Bounds,
  boundsOf,
  outlinesOf,
  outlinesOfData,
  type Point,
  pieceLoops,
} from "../../shared/document/region.ts";
import type { GeometryRequest } from "../../shared/geometry-request.ts";
import { type BooleanOp, type Geometry, keptOf } from "./boolean.ts";
import type { Edit } from "./shapes.ts";

/** How many of the bridges of an island are tried before it is given up. */
const TRIES = 8;

/** Two outlines combined by CanvasKit, each part turned for the winding; null where nothing is left. */
function combined(
  geometry: Geometry,
  a: string,
  b: string,
  op: BooleanOp,
): string | null {
  const d = geometry.combine(a, b, op);
  return d ? oriented(d) : null;
}

/** The loops of path data that CanvasKit gave, each closed. */
function loopsOf(d: string): Point[][] {
  return outlinesOfData(d, IDENTITY, true).loops as Point[][];
}

/** The pieces of path data. */
function piecesOfData(d: string): Piece[] {
  return piecesOf(loopsOf(d));
}

/** How many holes path data has: the islands that would fall out. */
function holesOf(d: string): number {
  return piecesOfData(d).reduce((sum, piece) => sum + piece.holes.length, 0);
}

/** A piece of a shape by itself: the path data of its outline and its holes, and its box. */
interface OwnPiece {
  readonly d: string;
  readonly box: Bounds;
}

/** The pieces of path data that CanvasKit gave, each by itself. */
function ownPieces(d: string): OwnPiece[] {
  const parts = parsePath(d) as Draft[];
  const loops = loopsOf(d);
  return pieceLoops(loops).map(({ outline, holes }) => ({
    d: toPathData([outline, ...holes].map((at) => parts[at] as Draft)),
    box: boundsOf([loops[outline] as Point[]]) as Bounds,
  }));
}

/** Whether two boxes meet. */
function meet(one: Bounds, two: Bounds): boolean {
  return (
    one.x <= two.x + two.width &&
    two.x <= one.x + one.width &&
    one.y <= two.y + two.height &&
    two.y <= one.y + one.height
  );
}

/** The outline of a text or a path in its own coordinates, its overlaps united; null for others. */
function ownOutline(object: DrawObject, geometry: Geometry): string | null {
  if (object.kind !== "text" && object.kind !== "path") {
    return null;
  }
  const local = geometry.outline({ ...object, transform: IDENTITY });
  return local ? combined(geometry, local, local, "union") : null;
}

/**
 * The operations that give an object a new outline in its own coordinates: a path
 * takes it, as a drawing of its own, and a text becomes a path of it under its id.
 */
function outlined(
  document: Document,
  object: DrawObject,
  d: string,
): Operation[] {
  if (object.kind === "path") {
    return [
      {
        type: "update-object",
        id: object.id,
        patch: {
          d,
          ...(object.generator ? { generator: undefined } : {}),
        },
      },
    ];
  }
  const layer = document.layers.find((each) =>
    each.objects.includes(object.id),
  ) as Document["layers"][number];
  return [
    { type: "remove-object", id: object.id },
    {
      type: "add-object",
      layer: layer.id,
      index: layer.objects.indexOf(object.id),
      object: {
        id: object.id,
        kind: "path",
        name: object.name,
        transform: object.transform,
        style: object.style,
        process: object.process,
        ...(object.group ? { group: object.group } : {}),
        ...keptOf(object),
        ...(object.follows ? { follows: object.follows } : {}),
        ...(object.centres ? { centres: object.centres } : {}),
        d,
      } as DrawObject,
    },
  ];
}

/**
 * The outline of a text or a path with a bridge for each island in it that one holds, as
 * wide as asked where it lies, however its transform scales it:
 * each cut out of the pieces that it reaches alone, as a long text has hundreds, which
 * CanvasKit took half a minute to cut anew with each bridge. Null where it holds none.
 */
export function stencilOutline(
  object: DrawObject,
  width: number,
  geometry: Geometry,
): string | null {
  const shape = ownOutline(object, geometry);
  if (!shape) {
    return null;
  }
  const loops = loopsOf(shape);
  const wide = width / scaleOf(object);
  let pieces = ownPieces(shape);
  let held = 0;
  for (const piece of piecesOf(loops)) {
    for (const hole of piece.holes) {
      // What lies inside the island: the loops inside its edge.
      const inside = loops.filter(
        (loop) => loop !== hole && inZone([hole], loop[0] as Point),
      );
      for (const bridge of bridgesOf(piece, hole, inside, wide).slice(
        0,
        TRIES,
      )) {
        const reach = boundsOf([bridge.polygon]) as Bounds;
        const reached = pieces.filter((each) => meet(each.box, reach));
        const before = reached.map((each) => each.d).join(" ");
        const next = combined(
          geometry,
          before,
          polygonData([bridge.polygon]),
          "subtract",
        );
        if (next && holesOf(next) < holesOf(before)) {
          const first = pieces.indexOf(reached[0] as OwnPiece);
          pieces = [
            ...pieces.slice(0, first),
            ...ownPieces(next),
            ...pieces.slice(first).filter((each) => !reached.includes(each)),
          ];
          held += 1;
          break;
        }
      }
    }
  }
  return held > 0 ? pieces.map((each) => each.d).join(" ") : null;
}

/**
 * How the outlines of letters are made, as stencilOutline and weldOutline make them: by
 * the workers off the page, or at once.
 */
export interface LettersMaker {
  stencil(
    object: DrawObject,
    width: number,
  ): string | null | Promise<string | null>;
  weld(
    object: DrawObject,
    options: WeldOptions,
  ): string | null | Promise<string | null>;
}

/**
 * Bridges for the islands of the letters of texts and paths, as a stencil needs them,
 * as one step: each island inside a letter, such as the middle of an O, joined to the
 * sheet by one bridge of the width across the stroke, the shortest one where the
 * island isn't thin; a bridge that leaves the island loose all the same gives way to
 * the next. A text becomes a path of its letters. Why not where none has an island.
 */
export async function stencilEdit(
  document: Document,
  ids: readonly Id[],
  width: number,
  maker: Pick<LettersMaker, "stencil">,
): Promise<Edit | string> {
  const objects = ids.flatMap((id) => document.objects[id] ?? []);
  const outlines = await Promise.all(
    objects.map((object) => maker.stencil(object, width)),
  );
  const operations: Operation[] = [];
  const changed: string[] = [];
  objects.forEach((object, at) => {
    const d = outlines[at];
    if (d) {
      operations.push(...outlined(document, object, d));
      changed.push(object.name);
    }
  });
  if (changed.length === 0) {
    return "None of the letters has an island inside it to hold.";
  }
  return {
    label:
      changed.length === 1
        ? `Add bridges to ${changed[0]}`
        : `Add bridges to ${changed.length} objects`,
    operations,
  };
}

/**
 * Joins pieces into one with connectors, a few times over where a connector misses:
 * the united outline, and how many pieces it still has.
 */
function joined(
  shape: string,
  baseline: number,
  width: number,
  geometry: Geometry,
): { d: string; pieces: number } {
  let d = shape;
  let pieces = piecesOfData(d);
  for (let round = 0; round < 3 && pieces.length > 1; round += 1) {
    const connectors = connectorsOf(pieces, baseline, width);
    d = combined(geometry, d, polygonData(connectors), "union") as string;
    pieces = piecesOfData(d);
  }
  return { d, pieces: pieces.length };
}

/** How letters are welded: with a bar along the line they stand on, and how wide the connectors are. */
export interface WeldOptions {
  readonly bar?: boolean | undefined;
  readonly width?: number | undefined;
}

/**
 * The outline of a text or a path whose letters are welded into one piece: united where
 * they touch, each joined to its nearest neighbour by a connector just above their
 * line where they don't, the dot of an i to its stem, or along a bar where asked. Null
 * where it is neither, or of more than MAX_PIECES pieces.
 */
export function weldOutline(
  object: DrawObject,
  options: WeldOptions,
  geometry: Geometry,
): string | null {
  const shape = ownOutline(object, geometry);
  const pieces = shape ? piecesOfData(shape) : [];
  if (!shape || pieces.length > MAX_PIECES) {
    return null;
  }
  const baseline = baselineOf(pieces);
  // As wide as asked where the letters lie, however their transform scales them.
  const scale = scaleOf(object);
  const width =
    (options.width ?? joinWidth(capHeightOf(pieces, baseline) * scale)) / scale;
  const barred = options.bar
    ? (combined(
        geometry,
        shape,
        polygonData([barOf(pieces, baseline, width)]),
        "union",
      ) as string)
    : shape;
  return joined(barred, baseline, width, geometry).d;
}

/**
 * The letters of a text or a path welded into one piece, as one step, as weldOutline
 * joins them. A text becomes a path of its letters. Why not where it is neither, or of
 * too many pieces.
 */
export async function weldEdit(
  document: Document,
  id: Id,
  options: WeldOptions,
  maker: Pick<LettersMaker, "weld">,
): Promise<Edit | string> {
  const object = document.objects[id];
  const d = object ? await maker.weld(object, options) : null;
  if (!object || d === null) {
    // Letters that touch are fewer pieces once united, so only more than the most of
    // them can be too many.
    return object && piecesOf(outlinesOf(object).loops).length > MAX_PIECES
      ? `${object.name} has more than ${MAX_PIECES} pieces to weld.`
      : `${object?.name ?? id} is no text or path to weld.`;
  }
  return {
    label: `Join the letters of ${object.name}`,
    operations: outlined(document, object, d),
  };
}

/** The height of letters above their line: that of the tallest of the pieces. */
function capHeightOf(pieces: readonly Piece[], baseline: number): number {
  return Math.max(
    ...pieces.map((piece) => {
      const box = boundsOf([piece.outline]) as NonNullable<
        ReturnType<typeof boundsOf>
      >;
      return baseline - box.y;
    }),
  );
}

/** The outline of a topper from its letters: welded, on its bar where it has one, on its stakes. */
export function topperOutline(
  topper: Topper,
  text: TopperText,
  geometry: Geometry,
): string | null {
  const letters = combined(geometry, text.d, text.d, "union");
  if (!letters) {
    return null;
  }
  const pieces = piecesOfData(letters);
  const width = joinWidth(text.capHeight);
  const box = boundsOf(pieces.map((piece) => piece.outline)) as NonNullable<
    ReturnType<typeof boundsOf>
  >;
  const parts = [
    ...(topper.bar ? [barOf(pieces, text.baseline, width)] : []),
    ...stakesOf(box.x, box.width, text.baseline, topper, width),
  ];
  const whole = combined(
    geometry,
    letters,
    polygonData(parts),
    "union",
  ) as string;
  return joined(whole, text.baseline, width, geometry).d;
}

/** Where a new topper goes: the top left corner of its box, and its layer. */
export interface TopperPlace {
  readonly x: number;
  readonly y: number;
  readonly layer: Id;
}

/**
 * A cake topper as one step, a group that keeps its numbers with its one path: a new
 * one with its top left corner where given, or the one of a group drawn anew where it
 * stands. Why not where none of its letters draws.
 */
export function topperEdit(
  document: Document,
  topper: Topper,
  text: TopperText,
  geometry: Geometry,
  where: TopperPlace | { readonly group: Id },
): (Edit & { readonly group: Id; readonly path: Id }) | string {
  const d = topperOutline(topper, text, geometry);
  if (!d) {
    return "None of the letters of the topper draws.";
  }
  if ("group" in where) {
    const group = document.groups?.[where.group];
    const path = Object.values(document.objects).find(
      (object) => object.group === where.group && object.kind === "path",
    );
    if (!(group?.topper && path)) {
      return `${where.group} is no cake topper.`;
    }
    return {
      label: `Change ${group.name}`,
      operations: [
        { type: "update-group", id: group.id, patch: { topper } },
        { type: "update-object", id: path.id, patch: { d } },
      ],
      group: group.id,
      path: path.id,
    };
  }
  let number = 1;
  while (
    Object.values(document.groups ?? {}).some(
      (group) => group.name === `Topper ${number}`,
    )
  ) {
    number += 1;
  }
  const name = `Topper ${number}`;
  const group = newId(document, "group");
  const path = newId(document, "path");
  const box = boundsOf(loopsOf(d)) as NonNullable<ReturnType<typeof boundsOf>>;
  const layer = document.layers.find((each) => each.id === where.layer);
  return {
    label: `Add ${name}`,
    operations: [
      { type: "add-group", group: { id: group, name, topper } },
      {
        type: "add-object",
        layer: where.layer,
        index: layer?.objects.length ?? 0,
        object: {
          id: path,
          kind: "path",
          name,
          transform: [1, 0, 0, 1, where.x - box.x, where.y - box.y],
          style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
          process: "cut",
          group,
          d,
        },
      },
    ],
    group,
    path,
  };
}

/** The width of bridges for objects, as the first of them starts it; 1 mm without one. */
function stencilWidth(document: Document, ids: readonly Id[]): number {
  const first = document.objects[ids[0] as Id];
  return first ? lettersWidth(first) : 1;
}

/**
 * The step of the letters that the chat asks the window for: bridges, welded letters
 * or a topper; null where nothing would change, as the window answers the main process.
 */
export async function lettersAnswer(
  document: Document,
  request: GeometryRequest,
  geometry: Geometry,
  maker: LettersMaker,
): Promise<Edit | null> {
  const made =
    request.kind === "stencil"
      ? await stencilEdit(
          document,
          request.ids,
          request.width ?? stencilWidth(document, request.ids),
          maker,
        )
      : request.kind === "weld"
        ? await weldEdit(
            document,
            request.ids[0] as Id,
            { bar: request.bar, width: request.width },
            maker,
          )
        : request.kind === "topper"
          ? topperEdit(
              document,
              request.topper,
              request.text,
              geometry,
              request.place,
            )
          : null;
  return made && typeof made !== "string"
    ? { label: made.label, operations: made.operations }
    : null;
}
