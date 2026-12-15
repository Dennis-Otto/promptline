/**
 * Drawings and scans of the O1's board for the tests of the series on loose blanks, the
 * print onto parts that the X1 cut, the jig and the shared sheet: all made up here,
 * shapes laid by hand where a scan would find them.
 */
import type { O1Board } from "../src/shared/camera/board.ts";
import type { BedShape } from "../src/shared/document/bed.ts";
import type { BoardScanOf } from "../src/shared/document/board-plate.ts";
import type { Document, DrawObject } from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import type { Point } from "../src/shared/document/region.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** A rectangle of points from a corner. */
export function rectangle(
  x: number,
  y: number,
  width: number,
  height: number,
): Point[] {
  return [
    [x, y],
    [x + width, y],
    [x + width, y + height],
    [x, y + height],
  ];
}

/** A circle of points about a middle. */
export function circle(
  x: number,
  y: number,
  radius: number,
  count = 48,
): Point[] {
  return Array.from(
    { length: count },
    (_, at): Point => [
      x + radius * Math.cos((at / count) * 2 * Math.PI),
      y + radius * Math.sin((at / count) * 2 * Math.PI),
    ],
  );
}

/** Loops turned over first where flipped, turned by degrees about a point, then moved. */
export function laid(
  loops: readonly (readonly Point[])[],
  turn: number,
  flip: boolean,
  dx: number,
  dy: number,
  about: Point = [0, 0],
): Point[][] {
  const angle = (turn * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const side = flip ? -1 : 1;
  return loops.map((loop) =>
    loop.map(([px, py]): Point => {
      const [x, y] = [px - about[0], py - about[1]];
      return [
        cos * side * x - sin * y + dx + about[0],
        sin * side * x + cos * y + dy + about[1],
      ];
    }),
  );
}

/** The data of a path through loops. */
export function dataOf(loops: readonly (readonly Point[])[]): string {
  return loops
    .map((loop) => `M${loop.map(([x, y]) => `${x} ${y}`).join(" L")} Z`)
    .join(" ");
}

/** A path of a drawing through loops, on the canvas. */
export function pathOf(
  id: string,
  loops: readonly (readonly Point[])[],
  process: DrawObject["process"] = null,
): DrawObject {
  return {
    id,
    kind: "path",
    name: id,
    transform: [1, 0, 0, 1, 0, 0],
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process,
    d: dataOf(loops),
  };
}

/** A rectangle of a drawing from a corner. */
export function rectOf(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  process: DrawObject["process"] = null,
): DrawObject {
  return {
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: { fill: "#336699", stroke: null, strokeWidth: 0 },
    process,
    width,
    height,
    cornerRadius: 0,
  };
}

/**
 * An empty drawing on the X1, 615 × 320 mm, with a layer that cuts and one that the O1
 * prints, and the objects given on them by their processes: those that cut on the first.
 */
export function drawing(
  objects: readonly DrawObject[] = [],
  more: readonly Operation[] = [],
): Document {
  const welcome = welcomeDocument();
  const operations: Operation[] = [
    {
      type: "set-artboard",
      artboard: { width: 615, height: 320, machine: "x1" },
    },
    ...Object.keys(welcome.objects).map(
      (id) => ({ type: "remove-object", id }) as Operation,
    ),
    {
      type: "update-layer",
      id: "engrave",
      patch: { name: "Print", process: "print-and-cut" },
    } as Operation,
  ];
  let cut = 0;
  let print = 0;
  for (const object of objects) {
    const cuts = object.process === "cut";
    operations.push({
      type: "add-object",
      layer: cuts ? "layer-1" : "engrave",
      index: cuts ? cut : print,
      object: cuts ? { ...object, process: null } : object,
    });
    if (cuts) {
      cut += 1;
    } else {
      print += 1;
    }
  }
  return applyAll(welcome, [...operations, ...more]).document;
}

/** A scan of the O1's board that found shapes, each its outline and holes, on the board. */
export function scanOf(
  shapes: readonly BedShape[],
  board: O1Board = "o1",
  taken = "2026-12-15T10:00:00.000Z",
): BoardScanOf {
  return {
    board,
    photo: {
      src: "data:image/jpeg;base64,AAAA",
      x: 0,
      y: 0,
      width: 330,
      height: board === "o1" ? 420 : 122,
      taken,
      camera: "board",
      thickness: 0,
    },
    zone: shapes.map((shape) => shape[0] as Point[]),
    outlines: { pieces: shapes, holders: [] },
  };
}

/** A point moved by a matrix. */
export function moved(
  [a, b, c, d, e, f]: readonly number[],
  [x, y]: Point,
): Point {
  return [
    (a as number) * x + (c as number) * y + (e as number),
    (b as number) * x + (d as number) * y + (f as number),
  ];
}
