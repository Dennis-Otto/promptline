/**
 * The commands that build parts in SolidCraft, as its batch takes them: for each part a
 * component of its own, its outline drawn as a sketch on its laser side where it lies,
 * pressed into the material as thick as the material or its own sheet, coloured as wood,
 * and what is marked on its faces as pictures on them, each turned with the part. Plain
 * functions, so that the tests read the commands without SolidCraft, and the check of a
 * build knows where each picture must be.
 */
import {
  type Assembly,
  decalAngle,
  type Frame,
  frameOf,
  laidFlat,
  type Placement,
  thickOf,
  type Vector,
  worldPoint,
} from "../document/assembly.ts";
import type { Document } from "../document/model.ts";
import type { Point } from "../document/path-data.ts";
import {
  backArea,
  backPoint,
  type FaceArea,
  faceMarks,
  frontArea,
  type MarkRun,
} from "./marks.ts";
import type { SolidPart } from "./parts.ts";

/** A command of SolidCraft with its parameters, a step of its batch. */
export interface SolidStep {
  readonly command: string;
  readonly params: Readonly<Record<string, unknown>>;
}

/** The colour of the wood of a part, as plywood looks. */
export const WOOD = "#d8b98b";

/** How many pixels the longer side of drawings on a part takes at most. */
export const MARK_PIXELS = 4096;

/** How many pixels a mm of drawings on a part takes. */
export const MARK_DENSITY = 10;

/** A part that a build takes: where it lies, and the name of its component. */
export interface ChosenPart {
  readonly part: SolidPart;
  readonly placement: Placement;
  /** The name of its component and its body, which no other part of the build has. */
  readonly name: string;
}

/**
 * A picture on a face of a part, as SolidCraft lays it there: its file, where its
 * middle lies in the world, which way its right and its up go, and its size.
 */
export interface DecalPlan {
  /** Its name in SolidCraft, which no other picture of the build has. */
  readonly name: string;
  /** The face that it lies on: the laser side, or the back. */
  readonly side: "front" | "back";
  /** What it shows: drawings as SVG, or a picture as its data URL with the kind of its file. */
  readonly source:
    | { readonly kind: "svg"; readonly svg: string }
    | {
        readonly kind: "picture";
        readonly src: string;
        readonly type: "png" | "jpeg" | null;
      };
  /** A point of the face, on the material, where SolidCraft finds the face. */
  readonly pick: Vector;
  /** Where its middle lies. */
  readonly centre: Vector;
  /** The direction of its right, and that of its up, as the face reads from outside. */
  readonly right: Vector;
  readonly up: Vector;
  /** The normal of the face, out of the material. */
  readonly normal: Vector;
  /** Its size in mm. */
  readonly width: number;
  readonly height: number;
  /** Whether it is mirrored, its left and right swapped. */
  readonly mirrored: boolean;
  /** How many pixels SVG takes on its longer side; null for a picture, which keeps its own. */
  readonly resolution: number | null;
}

/** A part as it goes to SolidCraft: where it lies, the file of its outline and its pictures. */
export interface PartBuild extends ChosenPart {
  /** The file of the SVG of its outline and holes. */
  readonly outline: string;
  /** Its pictures, each with its file. */
  readonly decals: readonly (DecalPlan & { readonly file: string })[];
}

/**
 * The parts that a build takes, each where it lies: those that the assembly places, or,
 * while it places none, all of them flat, as on their plates. A name that two parts share
 * takes a number, as SolidCraft names each component once.
 */
export function buildParts(
  parts: readonly SolidPart[],
  assembly: Assembly | undefined,
  thickness: number,
): ChosenPart[] {
  const placed = assembly?.parts ?? {};
  const chosen =
    Object.keys(placed).length > 0
      ? parts.flatMap((part) => {
          const placement = placed[part.id];
          return placement ? [{ part, placement }] : [];
        })
      : parts.map((part) => ({
          part,
          placement: laidFlat(part.box, thickness),
        }));
  const names = chosen.map(({ part }) => part.name.trim() || part.id);
  // A number that no other part has in its own name: beside two parts Wall and one
  // Wall (2), the second Wall is Wall (3).
  const own = new Set(names);
  const taken = new Map<string, number>();
  return chosen.map(({ part, placement }, at) => {
    const base = names[at] as string;
    let count = (taken.get(base) ?? 0) + 1;
    while (count > 1 && own.has(`${base} (${count})`)) {
      count += 1;
    }
    taken.set(base, count);
    return { part, placement, name: count > 1 ? `${base} (${count})` : base };
  });
}

function minus([x, y, z]: Vector): Vector {
  return [-x, -y, -z];
}

/** No dust of sines, such as 6e-17 for 0. */
function clean(value: number): number {
  const rounded = Math.round(value * 1e12) / 1e12;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** Two directions within a face turned by an angle, anticlockwise as the face reads. */
function within(
  right: Vector,
  up: Vector,
  degrees: number,
): { right: Vector; up: Vector } {
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const mix = (a: Vector, p: number, b: Vector, q: number): Vector => [
    clean(a[0] * p + b[0] * q),
    clean(a[1] * p + b[1] * q),
    clean(a[2] * p + b[2] * q),
  ];
  return { right: mix(right, cos, up, sin), up: mix(up, cos, right, -sin) };
}

/** A face of a placed part: where its points lie in the world, and its directions. */
interface PlacedFace {
  readonly area: FaceArea;
  readonly side: "front" | "back";
  /** Where a point of the face, from the top left corner of its box, lies in the world. */
  at(point: Point): Vector;
  readonly right: Vector;
  readonly up: Vector;
  readonly normal: Vector;
}

/** The faces of a placed part that carry marks: its laser side, and its back where it has one. */
function facesOf(
  document: Document,
  chosen: ChosenPart,
  frame: Frame,
  thickness: number,
): PlacedFace[] {
  const { part, placement } = chosen;
  const front: PlacedFace = {
    area: frontArea(part),
    side: "front",
    at: (point) => worldPoint(frame, point),
    right: frame.x,
    up: minus(frame.down),
    normal: frame.normal,
  };
  const back = placement.back;
  if (!back) {
    return [front];
  }
  const sideways = back.flip === "sideways";
  return [
    front,
    {
      area: backArea(document, part, back),
      side: "back",
      at: (point) =>
        worldPoint(frame, backPoint(part, back.flip, point), thickness),
      right: sideways ? minus(frame.x) : frame.x,
      up: sideways ? minus(frame.down) : frame.down,
      normal: minus(frame.normal),
    },
  ];
}

/** The picture of a run of marks on a face. */
function decalOf(
  run: MarkRun,
  face: PlacedFace,
  name: string,
  pick: Vector,
): DecalPlan {
  const { width, height } = face.area.box;
  if (run.kind === "svg") {
    return {
      name,
      side: face.side,
      source: { kind: "svg", svg: run.svg },
      pick,
      centre: face.at([width / 2, height / 2]),
      right: face.right,
      up: face.up,
      normal: face.normal,
      width,
      height,
      mirrored: false,
      resolution: Math.min(
        MARK_PIXELS,
        Math.ceil(Math.max(width, height) * MARK_DENSITY),
      ),
    };
  }
  const { picture } = run;
  return {
    name,
    side: face.side,
    source: { kind: "picture", src: picture.src, type: picture.type },
    pick,
    centre: face.at(picture.centre),
    ...within(face.right, face.up, picture.turn),
    normal: face.normal,
    width: picture.width,
    height: picture.height,
    mirrored: picture.mirrored,
    resolution: null,
  };
}

/**
 * The pictures of a placed part: what is marked on its laser side, and on its back where
 * another plate holds it turned over, from the bottom up as the canvas draws them.
 */
export function partDecals(
  document: Document,
  chosen: ChosenPart,
  material: number,
): DecalPlan[] {
  const { part, name } = chosen;
  const thickness = thickOf(chosen.placement, material);
  const frame = frameOf(chosen.placement);
  const inside: Point = [
    part.inside[0] - part.box.x,
    part.inside[1] - part.box.y,
  ];
  return facesOf(document, chosen, frame, thickness).flatMap((face) => {
    const front = face.side === "front";
    const pick = worldPoint(frame, inside, front ? 0 : thickness);
    const runs = faceMarks(document, face.area);
    const label = front ? "marks" : "back marks";
    return runs.map((run, at) =>
      decalOf(
        run,
        face,
        runs.length === 1 ? `${name} ${label}` : `${name} ${label} ${at + 1}`,
        pick,
      ),
    );
  });
}

/** The commands that build one part where it lies, as thick as the material or its own sheet. */
export function partSteps(build: PartBuild, material: number): SolidStep[] {
  const { name } = build;
  const frame = frameOf(build.placement);
  const steps: SolidStep[] = [
    {
      command: "component.create",
      params: { name, parent: "root", activate: true },
    },
    {
      command: "sketch.create",
      params: {
        plane: {
          origin: frame.origin,
          x_dir: frame.x,
          y_dir: minus(frame.down),
        },
        name: `${name} outline`,
      },
    },
    {
      command: "sketch.insert_svg",
      params: { path: build.outline, at: [0, 0], size_from: "viewbox" },
    },
    { command: "sketch.finish", params: {} },
    {
      command: "solid.extrude",
      params: {
        distance: thickOf(build.placement, material),
        direction: "negative",
        operation: "new",
        name,
        body_name: name,
      },
    },
    { command: "appearance.assign", params: { bodies: [name], color: WOOD } },
  ];
  steps.push(...build.decals.flatMap((decal) => decalSteps(name, decal)));
  steps.push({ command: "component.activate", params: { component: "root" } });
  return steps;
}

/**
 * The faces of a part that its pictures lie on, by the index that SolidCraft gives each
 * in its body: a pick by its point alone is refused where the face of another part lies
 * on the same place, as the layers of parts glued on each other do.
 */
export type PartFaces = ReadonlyMap<DecalPlan["side"], number>;

/** The step that lays a picture on its face, and the one that mirrors it where it is mirrored. */
function decalSteps(
  name: string,
  decal: DecalPlan & { readonly file: string },
  faces: PartFaces = new Map(),
): SolidStep[] {
  const index = faces.get(decal.side);
  const steps: SolidStep[] = [
    {
      command: "canvas.decal",
      params: {
        path: decal.file,
        face:
          index === undefined
            ? decal.pick
            : { face: decal.pick, body: name, index },
        width: decal.width,
        angle: decalAngle(decal.right, decal.normal),
        ...(decal.resolution === null ? {} : { resolution: decal.resolution }),
        name: decal.name,
      },
    },
  ];
  if (decal.mirrored) {
    steps.push({
      command: "canvas.edit",
      params: { canvas: decal.name, flip: true },
    });
  }
  return steps;
}

/**
 * The steps that lay the pictures of a part on its body once it is built: in its own
 * component, each on the face of its body that SolidCraft gave for its side, else on
 * the face at its point.
 */
export function pictureSteps(build: PartBuild, faces: PartFaces): SolidStep[] {
  return [
    { command: "component.activate", params: { component: build.name } },
    ...build.decals.flatMap((decal) => decalSteps(build.name, decal, faces)),
    { command: "component.activate", params: { component: "root" } },
  ];
}

/**
 * The step that asks SolidCraft for the face of a part's body that the pictures of a
 * side lie on: its one flat face that looks the way of the side, out of the material.
 */
export function faceStep(build: PartBuild, side: DecalPlan["side"]): SolidStep {
  const decal = build.decals.find((each) => each.side === side) as DecalPlan;
  return {
    command: "model.select",
    params: {
      kind: "face",
      body: build.name,
      type: "plane",
      normal: decal.normal,
      mode: "one",
    },
  };
}
