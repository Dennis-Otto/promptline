/**
 * A large design for the tests and the measurements of the 3D view: wheels with many
 * teeth, each of more than 2,000 points with a hole for its axle, cut on plates, a few
 * of them engraved, all of them placed in a stack, as a clock of many wheels in eight
 * copies makes it. Only numbers, nothing of a user.
 */
import type { Assembly, Placement } from "../src/shared/document/assembly.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  plateCornerOf,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { layer } from "./solid-geometry-fixtures.ts";

/** The size of a wheel's box, in mm, and the room of each on its plate. */
const WHEEL = 40;
const CELL = 44;
/** The size of a plate of the tests, in mm, which takes 9 by 6 wheels. */
const PLATE = { width: 400, height: 270 } as const;

/** A number of mm as a path writes it. */
function mm(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

/**
 * The outline of a wheel of the given teeth round its middle, from its top left corner,
 * its teeth each of as many straight lines: 100 teeth of 21 points make 2,100.
 */
export function wheelPath(teeth = 100, steps = 21): string {
  const radius = WHEEL / 2;
  const points: string[] = [];
  for (let tooth = 0; tooth < teeth; tooth += 1) {
    for (let step = 0; step < steps; step += 1) {
      const turn = (tooth + step / steps) / teeth;
      const angle = turn * Math.PI * 2;
      // Up on the tooth for the middle third of each, down in its gap.
      const along = step / steps;
      const r = radius - (along > 1 / 3 && along < 2 / 3 ? 0 : 1.5);
      points.push(
        `${mm(radius + Math.cos(angle) * r)} ${mm(radius + Math.sin(angle) * r)}`,
      );
    }
  }
  return `M${points.join(" L")} Z`;
}

/** The id of the wheel of a number, counted from 0. */
export function wheelId(at: number): string {
  return `wheel-${at + 1}`;
}

/**
 * The steps that draw as many wheels as given on a document, each with a hole for its
 * axle, on as many plates of its size as they take, every tenth with a mark engraved on
 * it: the same wheel again and again, as a design of a kit eight times over has it.
 */
export function wheelOperations(
  document: Document,
  count: number,
): Operation[] {
  const across = Math.floor(document.artboard.width / CELL);
  const down = Math.floor(document.artboard.height / CELL);
  const plates = Math.ceil(count / (across * down));
  const sized = applyAll(document, [
    { type: "set-plates", plates } as const,
  ]).document;
  const cut = layer("wheels-cut", "cut");
  const engrave = layer("wheels-engrave", "engrave-vector");
  const d = wheelPath();
  const operations: Operation[] = [
    { type: "set-plates", plates },
    { type: "add-layer", layer: cut, index: 0 },
    { type: "add-layer", layer: engrave, index: 1 },
  ];
  let cuts = 0;
  let marks = 0;
  for (let at = 0; at < count; at += 1) {
    const plate = Math.floor(at / (across * down));
    const place = at % (across * down);
    const [left, top] = plateCornerOf(sized, plate);
    const x = left + 2 + (place % across) * CELL;
    const y = top + 2 + Math.floor(place / across) * CELL;
    const wheel: DrawObject = {
      id: wheelId(at),
      kind: "path",
      name: `Wheel ${at + 1}`,
      transform: [1, 0, 0, 1, x, y],
      style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
      process: null,
      d,
    };
    const axle: DrawObject = {
      id: `axle-${at + 1}`,
      kind: "ellipse",
      name: `Axle ${at + 1}`,
      transform: [1, 0, 0, 1, x + WHEEL / 2, y + WHEEL / 2],
      style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
      process: null,
      radiusX: 2,
      radiusY: 2,
    };
    for (const object of [wheel, axle]) {
      operations.push({
        type: "add-object",
        layer: cut.id,
        index: cuts,
        object,
      });
      cuts += 1;
    }
    if (at % 10 === 0) {
      operations.push({
        type: "add-object",
        layer: engrave.id,
        index: marks,
        object: {
          id: `mark-${at + 1}`,
          kind: "rect",
          name: `Mark ${at + 1}`,
          transform: [1, 0, 0, 1, x + 8, y + 8],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          width: 6,
          height: 3,
          cornerRadius: 0,
        },
      });
      marks += 1;
    }
  }
  return operations;
}

/** A design of as many wheels as given, on plates of their own; with copies, the same wheels again. */
export function largeDesign(wheels: number, copies = 1): Document {
  const empty = { ...createDocument(PLATE), layers: [] };
  return applyAll(empty, wheelOperations(empty, wheels * copies)).document;
}

/** Where each wheel lies: in stacks of twelve on their axles, a row of stacks. */
export function stackedPlacement(at: number): Placement {
  const stack = Math.floor(at / 12);
  return {
    at: [(stack % 13) * 50, Math.floor(stack / 13) * 50, (at % 12) * 4 + 3],
    facing: "up",
    turn: 0,
  };
}

/** The wheels of a design placed in their stacks, 3 mm thick. */
export function largeAssembly(count: number): Assembly {
  return {
    thickness: 3,
    parts: Object.fromEntries(
      Array.from({ length: count }, (_, at) => [
        wheelId(at),
        stackedPlacement(at),
      ]),
    ),
  };
}

/** A design with its wheels placed. */
export function assembledDesign(wheels: number, copies = 1): Document {
  const design = largeDesign(wheels, copies);
  return applyAll(design, [
    { type: "set-assembly", assembly: largeAssembly(wheels * copies) },
  ]).document;
}
