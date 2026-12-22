/**
 * A kit of parts of three sheets for the tests of parts of several thicknesses: a base of
 * 5 mm on a plate of its own, walls of 3 mm, as the material of the drawing, and a front
 * of 2 mm as of acrylic on a third plate. The walls and the front stand on the base by
 * tabs as long as the base is thick, in slots as wide as each of them is; the back holds
 * the two sides by fingers at the corners.
 */
import type { Placement } from "../src/shared/document/assembly.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Id,
  plateLeft,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";

export const BASE = 5;
export const WALL = 3;
export const FRONT = 2;

const rect = (x: number, y: number, w: number, h: number) =>
  `M${x} ${y} H${x + w} V${y + h} H${x} Z`;

/** A part of the kit: its outline, the plate that it is cut from and where it stands. */
interface ThickPart {
  readonly id: string;
  readonly plate: number;
  readonly d: string;
  readonly placement: Placement;
}

/**
 * The kit: a base of 120 × 90 mm and 5 mm; a back of 100 mm, two sides of 60 mm and a
 * front of 100 mm, all 40 mm high above it. The back lies at y = 75 to 78, the sides
 * between it and the front, which stands before them at y = 10 to 12.
 */
export const THICK_KIT: readonly ThickPart[] = [
  {
    id: "base",
    plate: 1,
    // Seen from above, its top edge at the back: the slots of the back at the top.
    d: [
      rect(0, 0, 120, 90),
      rect(25, 12, 20, WALL),
      rect(75, 12, 20, WALL),
      rect(10, 38, WALL, 20),
      rect(107, 38, WALL, 20),
      rect(25, 78, 20, FRONT),
      rect(75, 78, 20, FRONT),
    ].join(" "),
    placement: { at: [0, 90, BASE], facing: "up", turn: 0, thickness: BASE },
  },
  {
    id: "back",
    plate: 0,
    // Its ends hold the sides by a gap as deep as they are thick.
    d: `M0 0 H100 V10 H97 V25 H100 V40 H85 V45 H65 V40 H35 V45 H15 V40 H0 V25 H3 V10 H0 Z`,
    placement: { at: [110, 78, BASE + 40], facing: "back", turn: 0 },
  },
  {
    id: "left",
    plate: 0,
    // Its finger at the back fills the gap of the back.
    d: "M3 0 H66 V40 H46 V45 H26 V40 H3 V25 H0 V10 H3 Z",
    placement: { at: [10, 78, BASE + 40], facing: "left", turn: 0 },
  },
  {
    id: "right",
    plate: 0,
    d: "M0 0 H63 V10 H66 V25 H63 V40 H40 V45 H20 V40 H0 Z",
    placement: { at: [110, 12, BASE + 40], facing: "right", turn: 0 },
  },
  {
    id: "front",
    plate: 2,
    d: "M0 0 H100 V40 H85 V45 H65 V40 H35 V45 H15 V40 H0 Z",
    placement: {
      at: [10, 10, BASE + 40],
      facing: "front",
      turn: 0,
      thickness: FRONT,
    },
  },
];

/**
 * What draws the parts of the kit on a layer of a drawing, which then cuts, one below the
 * other on three plates, in plywood of 3 mm.
 */
export function thickOperations(document: Document, layer: Id): Operation[] {
  const plated = applyAll(document, [
    { type: "set-plates", plates: 3 },
  ]).document;
  const rows = new Map<number, number>();
  return [
    { type: "update-layer", id: layer, patch: { process: "cut" } },
    { type: "set-plates", plates: 3 },
    { type: "set-material", material: { id: "own", name: "Plywood 3 mm" } },
    ...THICK_KIT.map(({ id, plate, d }, index): Operation => {
      const y = rows.get(plate) ?? 10;
      rows.set(plate, y + 60);
      return {
        type: "add-object",
        layer,
        index,
        object: {
          id,
          kind: "path",
          name: id,
          d,
          transform: [1, 0, 0, 1, plateLeft(plated, plate) + 10, y],
          style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
          process: "cut",
        } as DrawObject,
      };
    }),
  ];
}

/** The drawing of the kit, none of its parts placed. */
export function thickDrawing(): Document {
  const document = createDocument();
  const layer = (document.layers[0] as { id: Id }).id;
  return applyAll(document, thickOperations(document, layer)).document;
}

/** The kit put together, each part as thick as its sheet. */
export function thickKit(): Document {
  return applyAll(thickDrawing(), [
    {
      type: "set-assembly",
      assembly: {
        parts: Object.fromEntries(
          THICK_KIT.map(({ id, placement }) => [id, placement]),
        ),
      },
    },
  ]).document;
}
