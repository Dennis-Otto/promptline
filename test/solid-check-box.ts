// The box of the tests of the check of a 3D build: a box of 100 × 60 × 40 mm of 3 mm
// plywood with finger joints and a lid, its panels on the first plate, a text on its
// front, four letters on its left, a picture and a ring on its right, a text on its lid,
// and on the second plate the backs of the lid and the front, turned over. Beside it,
// what SolidCraft replies for a build that is just as the plates say.
import {
  type Assembly,
  decalAngle,
  faceFrame,
  frameOf,
  type Placement,
  pointsBox,
  type Vector,
  worldPoint,
} from "../src/shared/document/assembly.ts";
import { boxPanels } from "../src/shared/document/box.ts";
import {
  type Document,
  type DrawObject,
  FORMAT_VERSION,
  type Matrix,
} from "../src/shared/document/model.ts";
import {
  buildParts,
  type DecalPlan,
  partDecals,
} from "../src/shared/solid/build.ts";
import type {
  BuiltDesign,
  MeasuredBody,
  PlannedPart,
  StoredCanvas,
} from "../src/shared/solid/check.ts";
import { type SolidPart, solidParts } from "../src/shared/solid/parts.ts";

/** The thickness of the plywood, in mm. */
export const T = 3;

/** A tiny PNG as a data URL, which is all the build looks at. */
export const PNG = `data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString("base64")}`;

const STYLE = { fill: null, stroke: "#000000", strokeWidth: 0.1 };

/** Where each panel lies on the first plate. */
const SPOTS = {
  bottom: [10, 10],
  lid: [120, 10],
  front: [10, 80],
  back: [120, 80],
  left: [10, 130],
  right: [80, 130],
} as const;

function moved(x: number, y: number): Matrix {
  return [1, 0, 0, 1, x, y];
}

/** A text whose letters are a rectangle of a size, its top left corner at x, y. */
export function text(
  id: string,
  x: number,
  y: number,
  width = 30,
  height = 6,
  transform: Matrix = moved(x, y),
): DrawObject {
  return {
    id,
    name: id,
    kind: "text",
    text: id,
    fontFamily: "Sans",
    fontSize: height,
    d: `M0 0H${width}V${height}H0Z`,
    transform,
    style: STYLE,
    process: null,
  };
}

/** The objects of the box, its panels named as they are. */
function objects(): Record<string, DrawObject> {
  const panels = boxPanels({
    width: 100,
    depth: 60,
    height: 40,
    thickness: T,
    lid: true,
    outer: true,
  });
  const all: DrawObject[] = [
    ...panels.map(
      (panel): DrawObject => ({
        id: panel.name,
        name: panel.name[0]?.toUpperCase() + panel.name.slice(1),
        kind: "path",
        d: panel.d,
        transform: moved(SPOTS[panel.name][0], SPOTS[panel.name][1]),
        style: STYLE,
        process: null,
      }),
    ),
    // A handle in the middle of the front, so that its middle is no material.
    {
      id: "handle",
      name: "Handle",
      kind: "rect",
      width: 30,
      height: 10,
      cornerRadius: 0,
      transform: moved(45, 95),
      style: STYLE,
      process: null,
    },
    // A hole for a cable beside the middle of the right, which makes it lopsided.
    {
      id: "cable",
      name: "Cable",
      kind: "ellipse",
      radiusX: 4,
      radiusY: 4,
      transform: moved(90, 150),
      style: STYLE,
      process: null,
    },
    text("Hello", 45, 86),
    ...["A", "B", "C", "D"].map((id, at) => text(id, 20 + at * 10, 145, 6, 6)),
    text("Lid", 155, 37),
    // A ring engraved on the right, then a picture beside it, mirrored.
    {
      id: "ring",
      name: "Ring",
      kind: "ellipse",
      radiusX: 3,
      radiusY: 3,
      transform: moved(125, 150),
      style: STYLE,
      process: null,
    },
    {
      id: "photo",
      name: "Photo",
      kind: "image",
      width: 20,
      height: 10,
      src: PNG,
      transform: [-1, 0, 0, 1, 120, 145],
      style: STYLE,
      process: null,
    },
    // The backs, on the second plate, which starts at 330 mm.
    text("Lid back", 375, 37),
    text("Front back", 375, 106),
  ];
  return Object.fromEntries(all.map((object) => [object.id, object]));
}

/** The box as a document of two plates: cut, engraved and the picture on layers of their own. */
export function boxDocument(
  more: Partial<Document> = {},
  extra: readonly DrawObject[] = [],
): Document {
  const all = objects();
  const layer = (
    id: string,
    process: "cut" | "engrave-vector" | "engrave-raster",
    ids: string[],
  ) => ({
    id,
    name: id,
    visible: true,
    locked: false,
    process,
    objects: ids,
  });
  return {
    version: FORMAT_VERSION,
    units: "mm",
    artboard: { width: 300, height: 200 },
    plates: 2,
    layers: [
      layer("cut", "cut", [
        "bottom",
        "lid",
        "front",
        "back",
        "left",
        "right",
        "handle",
        "cable",
      ]),
      layer("engrave", "engrave-vector", [
        "Hello",
        "A",
        "B",
        "C",
        "D",
        "Lid",
        "ring",
        "Lid back",
        "Front back",
        ...extra.map((object) => object.id),
      ]),
      layer("raster", "engrave-raster", ["photo"]),
    ],
    objects: {
      ...all,
      ...Object.fromEntries(extra.map((object) => [object.id, object])),
    },
    ...more,
  };
}

/** Where the panels of the box lie, assembled as it should be, the lid and the front engraved on their backs. */
export const PLACED = {
  bottom: { at: [0, 60, 3], facing: "up", turn: 0 },
  lid: {
    at: [0, 60, 40],
    facing: "up",
    turn: 0,
    back: { plate: 1, at: [10, 10], flip: "sideways" },
  },
  front: {
    at: [0, 0, 40],
    facing: "front",
    turn: 0,
    back: { plate: 1, at: [10, 100], flip: "sideways" },
  },
  back: { at: [100, 60, 40], facing: "back", turn: 0 },
  left: { at: [0, 60, 40], facing: "left", turn: 0 },
  right: { at: [100, 0, 40], facing: "right", turn: 0 },
} as const satisfies Readonly<Record<string, Placement>>;

/** The box with some panels placed otherwise. */
export function placedWith(
  changed: Readonly<Record<string, Placement>>,
): Assembly {
  return { parts: { ...PLACED, ...changed } };
}

/** The box assembled as it should be. */
export const ASSEMBLED: Assembly = { parts: PLACED };

/**
 * What a build of a document takes: its parts, and each placed one with its pictures;
 * all of them laid flat where no assembly places any.
 */
export function planOf(
  document: Document,
  assembly: Assembly | undefined,
): { parts: SolidPart[]; planned: PlannedPart[] } {
  const parts = solidParts(document);
  const planned = buildParts(parts, assembly, T).map((each) => ({
    ...each,
    decals: partDecals(document, each, T),
  }));
  return { parts, planned };
}

function minus(a: Vector, b: Vector): Vector {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function dot(a: Vector, b: Vector): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/**
 * A picture as SolidCraft keeps it in its design file: on the plane of its face, the
 * plane's origin where SolidCraft found the face, its axes those of SolidCraft's images
 * on a face that faces that way, and its middle where the plan has it.
 */
export function storedCanvas(plan: DecalPlan): StoredCanvas {
  const { right, up } = faceFrame(plan.normal);
  const offset = minus(plan.centre, plan.pick);
  return {
    name: plan.name,
    center: [dot(offset, right), dot(offset, up)],
    angle: (decalAngle(plan.right, plan.normal) * Math.PI) / 180,
    width: plan.width,
    pixels: [plan.width * 10, plan.height * 10],
    ...(plan.mirrored ? { flip: true } : {}),
    plane: { plane: { origin: plan.pick, x_dir: right, y_dir: up } },
  };
}

/**
 * A body as SolidCraft measures it where it built a part as the plate says: its box is
 * that of its material, which is smaller than that of its plate's where it is tilted.
 */
export function measuredBody(each: PlannedPart): MeasuredBody {
  const { centroid, box, outline } = each.part;
  return {
    name: each.name,
    bbox: pointsBox(
      each.placement,
      outline.map(([x, y]): [number, number] => [x - box.x, y - box.y]),
      T,
    ),
    volume_mm3: each.part.area * T,
    center_of_mass: worldPoint(
      frameOf(each.placement),
      [centroid[0] - box.x, centroid[1] - box.y],
      T / 2,
    ),
  };
}

/** What SolidCraft replies for a build just as the plates say. */
export function perfectBuild(planned: readonly PlannedPart[]): BuiltDesign {
  return {
    bodies: planned.map(measuredBody),
    canvases: planned.flatMap((each) => each.decals.map(storedCanvas)),
    overlaps: [],
  };
}
