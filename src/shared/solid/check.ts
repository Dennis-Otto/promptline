/**
 * The check of a build against the plates, as decision 0000 says: after each build,
 * Promptline reads back what SolidCraft made, its bodies as it measures them and its
 * pictures as its design file keeps them, and compares each with what the plates say.
 * So a part that is missing, too thin, in the wrong place or mirrored, a picture that is
 * missing, turned, on the wrong face or stretched, marks that lie on no part, a laser
 * side that faces in where its plate says outside, and parts that run into each other
 * show at once, to the chat and to the user, before anyone looks.
 *
 * Plain functions, so that the window, the chat and the tests check alike.
 */

import { strFromU8, unzipSync } from "fflate";
import {
  frameOf,
  pointsBox,
  type Vector,
  worldBox,
  worldPoint,
} from "../document/assembly.ts";
import { boxOf } from "../document/check.ts";
import type { Transaction } from "../document/history.ts";
import {
  type Document,
  type DrawObject,
  type Layer,
  plateCornerOf,
} from "../document/model.ts";
import type { Point } from "../document/path-data.ts";
import { plateObjects } from "../document/plates.ts";
import type { MessageKey, Text } from "../i18n.ts";
import type { ChosenPart, DecalPlan, SolidStep } from "./build.ts";
import { FIT_LENGTH, FIT_SHARE, fitsWrong, partFits, pinFits } from "./fit.ts";
import { backArea, faceObjects, frontArea, looseMarks } from "./marks.ts";
import { moveProblems } from "./moves.ts";
import type { SolidPart } from "./parts.ts";

/** How far a body or a picture may lie from where it should, in mm. */
export const PLACE_TOLERANCE = 0.2;

/** How far the middle of a body's material may lie from where it should, in mm. */
export const SHAPE_TOLERANCE = 0.5;

/** How far a picture may turn from where it should, in degrees. */
export const TURN_TOLERANCE = 0.5;

/** The smallest overlap of two parts that counts, in mm³. */
export const OVERLAP_VOLUME = 1;

/** A body as SolidCraft measures it. */
export interface MeasuredBody {
  readonly name: string;
  readonly bbox: { readonly min: Vector; readonly max: Vector };
  readonly volume_mm3?: number;
  readonly center_of_mass?: Vector;
}

/** A picture as SolidCraft's design file keeps it. */
export interface StoredCanvas {
  readonly name: string;
  /** Its middle on its plane, in mm from the plane's origin. */
  readonly center: readonly [number, number];
  /** How far it turns on its plane, in radians. */
  readonly angle: number;
  readonly width: number;
  readonly pixels: readonly [number, number];
  readonly flip?: boolean;
  readonly plane: {
    readonly plane: {
      readonly origin: Vector;
      readonly x_dir: Vector;
      readonly y_dir: Vector;
    };
  };
}

/** Two parts that run into each other, as SolidCraft finds them. */
export interface Overlap {
  readonly a: string;
  readonly b: string;
  readonly volume_mm3: number;
}

/** What the check found, each with what the chat and the user need to mend it. */
export type BuildProblem =
  | { readonly kind: "body-missing"; readonly part: string }
  | {
      readonly kind: "body-volume";
      readonly part: string;
      readonly expected: number;
      readonly actual: number;
    }
  | { readonly kind: "body-place"; readonly part: string }
  | { readonly kind: "body-shape"; readonly part: string }
  | {
      readonly kind:
        | "picture-missing"
        | "picture-type"
        | "picture-place"
        | "picture-side"
        | "picture-size";
      readonly part: string;
      readonly picture: string;
    }
  | {
      readonly kind: "picture-turned";
      readonly part: string;
      readonly picture: string;
      readonly degrees: number;
    }
  | {
      readonly kind: "loose-marks";
      readonly plate: number;
      readonly plateName: string;
      readonly count: number;
    }
  | {
      readonly kind: "loose-back";
      readonly plate: number;
      readonly plateName: string;
      readonly count: number;
      /** The part whose back the plate's name says, by its name and its id. */
      readonly part: string;
      readonly id: string;
      /** Where the corner of its box lies on the plate, turned over sideways, its middle under the marks. */
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly kind: "parts-missing";
      readonly plate: number;
      readonly plateName: string;
      readonly count: number;
      /** The names of the parts, the first few. */
      readonly parts: string;
    }
  | {
      readonly kind: "layer-hidden";
      readonly layer: string;
      readonly count: number;
    }
  | {
      readonly kind: "side-in" | "side-out" | "side-odd";
      readonly part: string;
      readonly plateName: string;
    }
  | {
      readonly kind: "fit-empty" | "fit-inside" | "below-floor";
      readonly part: string;
      readonly length: number;
    }
  | { readonly kind: "floating"; readonly part: string }
  /** A pin larger than its hole in a part, by how far it reaches into the material, in mm. */
  | {
      readonly kind: "pin-tight";
      readonly part: string;
      readonly pin: string;
      readonly length: number;
    }
  /** A pin loose in its hole in a part, by the share of the hole that it fills, in %. */
  | {
      readonly kind: "pin-loose";
      readonly part: string;
      readonly pin: string;
      readonly share: number;
    }
  | {
      readonly kind: "mark-upside-down" | "mark-sideways";
      readonly part: string;
      /** The names of the marks, the first few. */
      readonly marks: string;
    }
  | { readonly kind: "joint-left"; readonly joint: string }
  /** A part that turns in a round hole of another, or slides in its slot, without a joint. */
  | {
      readonly kind: "turns-free";
      readonly part: string;
      readonly base: string;
    }
  | {
      readonly kind: "slides-free";
      readonly part: string;
      readonly base: string;
      /** How far it slides, in mm. */
      readonly length: number;
    }
  /** A joint that moves its part only part of the way that its hole gives, each with its unit. */
  | {
      readonly kind: "joint-short";
      readonly joint: string;
      readonly part: string;
      readonly base: string;
      readonly range: string;
      readonly length: string;
    }
  | {
      readonly kind: "joint-failed";
      readonly joint: string;
      readonly why: string;
    }
  | {
      readonly kind: "joint-blocked";
      readonly joint: string;
      readonly reached: number;
      readonly wanted: number;
      /** The part that it runs into. */
      readonly by: string;
    }
  | {
      readonly kind: "joint-unchecked";
      readonly joint: string;
      /** How far SolidCraft checked it before its time ran out. */
      readonly reached: number;
    }
  | {
      readonly kind: "overlap";
      readonly a: string;
      readonly b: string;
      readonly volume: number;
    };

/** What a build made, as the check compares it. */
export interface BuiltDesign {
  readonly bodies: readonly MeasuredBody[];
  readonly canvases: readonly StoredCanvas[];
  readonly overlaps: readonly Overlap[];
}

/** A built part with its pictures, as the build planned them. */
export interface PlannedPart extends ChosenPart {
  readonly decals: readonly DecalPlan[];
}

function dot(a: Vector, b: Vector): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross([a, b, c]: Vector, [d, e, f]: Vector): Vector {
  return [b * f - c * e, c * d - a * f, a * e - b * d];
}

function along(origin: Vector, ...steps: [Vector, number][]): Vector {
  return steps.reduce<Vector>(
    (point, [direction, length]) => [
      point[0] + direction[0] * length,
      point[1] + direction[1] * length,
      point[2] + direction[2] * length,
    ],
    origin,
  );
}

function distance(a: Vector, b: Vector): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** Where a picture lies in the world, and which way it reads, as SolidCraft keeps it. */
export function canvasPlace(canvas: StoredCanvas): {
  centre: Vector;
  right: Vector;
  normal: Vector;
  height: number;
} {
  const { origin, x_dir, y_dir } = canvas.plane.plane;
  return {
    centre: along(origin, [x_dir, canvas.center[0]], [y_dir, canvas.center[1]]),
    right: along(
      [0, 0, 0],
      [x_dir, Math.cos(canvas.angle)],
      [y_dir, Math.sin(canvas.angle)],
    ),
    normal: cross(x_dir, y_dir),
    height: (canvas.width * canvas.pixels[1]) / canvas.pixels[0],
  };
}

/** What is wrong with a picture, or null where it lies as it should. */
function pictureProblem(
  part: string,
  plan: DecalPlan,
  canvas: StoredCanvas | undefined,
): BuildProblem | null {
  const picture = plan.name;
  if (plan.source.kind === "picture" && plan.source.type === null) {
    return { kind: "picture-type", part, picture };
  }
  if (!canvas) {
    return { kind: "picture-missing", part, picture };
  }
  const place = canvasPlace(canvas);
  const { origin } = canvas.plane.plane;
  if (
    dot(place.normal, plan.normal) < 0.999 ||
    Math.abs(
      dot(
        [
          origin[0] - plan.centre[0],
          origin[1] - plan.centre[1],
          origin[2] - plan.centre[2],
        ],
        plan.normal,
      ),
    ) > PLACE_TOLERANCE
  ) {
    return { kind: "picture-side", part, picture };
  }
  const turned =
    (Math.atan2(
      dot(cross(plan.right, place.right), plan.normal),
      dot(plan.right, place.right),
    ) *
      180) /
    Math.PI;
  if (
    Math.abs(turned) > TURN_TOLERANCE ||
    Boolean(canvas.flip) !== plan.mirrored
  ) {
    return {
      kind: "picture-turned",
      part,
      picture,
      degrees: Math.round(turned),
    };
  }
  if (distance(place.centre, plan.centre) > PLACE_TOLERANCE) {
    return { kind: "picture-place", part, picture };
  }
  return Math.abs(canvas.width - plan.width) > PLACE_TOLERANCE ||
    Math.abs(place.height - plan.height) >
      Math.max(PLACE_TOLERANCE, plan.height * 0.01)
    ? { kind: "picture-size", part, picture }
    : null;
}

/** What is wrong with a body, or null where it is as the plate says. */
function bodyProblem(
  chosen: ChosenPart,
  body: MeasuredBody | undefined,
  thickness: number,
): BuildProblem | null {
  const part = chosen.name;
  if (!body) {
    return { kind: "body-missing", part };
  }
  const expected = chosen.part.area * thickness;
  const actual = body.volume_mm3 ?? 0;
  if (Math.abs(actual - expected) > Math.max(1, expected * 0.01)) {
    return {
      kind: "body-volume",
      part,
      expected: Math.round(expected),
      actual: Math.round(actual),
    };
  }
  // The box of its outline, which SolidCraft measures: that of the box of a part turned
  // or tilted by other than right angles is larger.
  const { x, y } = chosen.part.box;
  const box = pointsBox(
    chosen.placement,
    chosen.part.outline.map(([u, v]): Point => [u - x, v - y]),
    thickness,
  );
  const off = (a: Vector, b: Vector) =>
    a.some(
      (value, at) => Math.abs(value - (b[at] as number)) > PLACE_TOLERANCE,
    );
  if (off(box.min, body.bbox.min) || off(box.max, body.bbox.max)) {
    return { kind: "body-place", part };
  }
  const { centroid, box: plate } = chosen.part;
  const middle = worldPoint(
    frameOf(chosen.placement),
    [centroid[0] - plate.x, centroid[1] - plate.y],
    thickness / 2,
  );
  return body.center_of_mass &&
    distance(middle, body.center_of_mass) > SHAPE_TOLERANCE
    ? { kind: "body-shape", part }
    : null;
}

/** What a plate's name says of the face it holds: inside, outside, or nothing. */
export function namedSide(name: string): "in" | "out" | null {
  return /(au(ß|ss)en|outside|outer|exterior)/i.test(name)
    ? "out"
    : /(innen|inside|inner|interior)/i.test(name)
      ? "in"
      : null;
}

/** The words of a name that say something, in small letters: three letters and more. */
function wordsOf(name: string): Set<string> {
  return new Set(
    name
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => word.length >= 3),
  );
}

/**
 * The part whose back the loose marks of a plate are, where the plate's name names
 * exactly one built part without a back that is large enough for them, as "Deckel außen
 * (gewendet)" names the part "Deckel": by its name and id, and where the corner of its
 * box lies on that plate, turned over sideways, its middle under the middle of the
 * marks; null where none or several fit.
 */
export function backOf(
  document: Document,
  planned: readonly ChosenPart[],
  backs: ReadonlyMap<string, unknown>,
  loose: { readonly plate: number; readonly ids: readonly string[] },
): { part: string; id: string; x: number; y: number } | null {
  const boxes = loose.ids
    .map((id) => boxOf(document.objects[id] as DrawObject))
    .filter((box) => box !== null);
  if (boxes.length === 0) {
    return null;
  }
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const width = Math.max(...boxes.map((box) => box.x + box.width)) - left;
  const height = Math.max(...boxes.map((box) => box.y + box.height)) - top;
  const named = wordsOf(document.plateNames?.[loose.plate] ?? "");
  const fitting = planned.filter(
    ({ part }) =>
      part.plate !== loose.plate &&
      !backs.has(part.id) &&
      part.box.width >= width - 0.5 &&
      part.box.height >= height - 0.5 &&
      [...wordsOf(part.name)].some((word) => named.has(word)),
  );
  if (fitting.length !== 1) {
    return null;
  }
  const { part } = fitting[0] as ChosenPart;
  const [x0, y0] = plateCornerOf(document, loose.plate);
  const round = (value: number) => Math.round(value * 10) / 10;
  return {
    part: part.name,
    id: part.id,
    x: round(left + width / 2 - part.box.width / 2 - x0),
    y: round(top + height / 2 - part.box.height / 2 - y0),
  };
}

/** The name of a plate, counted from 0, or its number counted from 1. */
function plateName(document: Document, plate: number): string {
  return document.plateNames?.[plate] || `${plate + 1}`;
}

/** The middle value of numbers, the mean of the two middle ones for an even count. */
function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[half] as number)
    : ((sorted[half - 1] as number) + (sorted[half] as number)) / 2;
}

/**
 * Which way the faces of the assembled parts look: out of the assembly, or into it, by
 * whether their normal points away from its middle. Null while the parts lie flat.
 */
export function faceSides(
  planned: readonly PlannedPart[],
  thickness: number,
  assembled: boolean,
): Map<string, "in" | "out"> | null {
  if (!assembled || planned.length < 2) {
    return null;
  }
  const centres = planned.map((each) => {
    const box = worldBox(each.placement, each.part.box, thickness);
    return [0, 1, 2].map(
      (axis) => ((box.min[axis] as number) + (box.max[axis] as number)) / 2,
    ) as unknown as Vector;
  });
  // The middle of the assembly, as the middle of the parts' middles on each axis, which
  // a part in a wrong place doesn't move, as it would the middle of their box.
  const middle = [0, 1, 2].map((axis) =>
    median(centres.map((centre) => centre[axis] as number)),
  ) as unknown as Vector;
  return new Map(
    planned.map((each, at) => {
      const centre = centres[at] as Vector;
      const outward = dot(frameOf(each.placement).normal, [
        centre[0] - middle[0],
        centre[1] - middle[1],
        centre[2] - middle[2],
      ]);
      return [each.name, outward < 0 ? "in" : "out"];
    }),
  );
}

/** Checks a build against the plates; an empty list where all is as the plates say. */
export function checkBuild(
  document: Document,
  parts: readonly SolidPart[],
  planned: readonly PlannedPart[],
  thickness: number,
  assembled: boolean,
  built: BuiltDesign,
): BuildProblem[] {
  const problems: BuildProblem[] = [];
  const canvases = new Map(built.canvases.map((each) => [each.name, each]));
  for (const each of planned) {
    const body = bodyProblem(
      each,
      built.bodies.find((measured) => measured.name === each.name),
      thickness,
    );
    if (body) {
      problems.push(body);
    }
    for (const decal of each.decals) {
      const problem = pictureProblem(
        each.name,
        decal,
        canvases.get(decal.name),
      );
      if (problem) {
        problems.push(problem);
      }
    }
  }
  const backs = new Map(
    planned.flatMap((each) =>
      each.placement.back ? [[each.part.id, each.placement.back] as const] : [],
    ),
  );
  for (const loose of looseMarks(document, parts, backs)) {
    const back = backOf(document, planned, backs, loose);
    problems.push({
      ...(back ? { kind: "loose-back", ...back } : { kind: "loose-marks" }),
      plate: loose.plate,
      plateName: plateName(document, loose.plate),
      count: loose.ids.length,
    } as BuildProblem);
  }
  problems.push(
    ...missingParts(document, parts, planned, assembled),
    ...hiddenLayers(document, planned),
  );
  const sides = faceSides(planned, thickness, assembled);
  // The engraved parts whose plates say no side, each by the way its laser side faces,
  // as a back faces the other way by design: where most face out, one that faces in is
  // likely turned over, and the other way round.
  const unnamed: { part: string; side: "in" | "out"; plateName: string }[] = [];
  const turned: BuildProblem[] = [];
  for (const each of sides ? planned : []) {
    const front = sides?.get(each.name) as "in" | "out";
    const back: "in" | "out" = front === "in" ? "out" : "in";
    const faces: { side: "in" | "out"; plate: number; marked: string }[] = [
      { side: front, plate: each.part.plate, marked: "front" },
      ...(each.placement.back
        ? [{ side: back, plate: each.placement.back.plate, marked: "back" }]
        : []),
    ];
    let vote: string | null = null;
    let wrong = false;
    for (const face of faces) {
      const name = plateName(document, face.plate);
      const named = namedSide(name);
      const marked = each.decals.some((decal) => decal.side === face.marked);
      if (marked && named === null) {
        vote ??= name;
      } else if (marked && named !== face.side) {
        wrong = true;
        turned.push({
          kind: face.side === "in" ? "side-in" : "side-out",
          part: each.name,
          plateName: name,
        });
      }
    }
    if (vote !== null && !wrong) {
      unnamed.push({ part: each.name, side: front, plateName: vote });
    }
  }
  problems.push(
    ...culprits([
      ...turned,
      ...oddSides(unnamed),
      ...uprightProblems(document, planned, assembled),
      ...fitProblems(planned, thickness, assembled, document),
      ...(assembled
        ? moveProblems(planned, thickness, document.assembly?.joints ?? {})
        : []),
    ]),
  );
  for (const overlap of built.overlaps) {
    if (overlap.volume_mm3 >= OVERLAP_VOLUME) {
      problems.push({
        kind: "overlap",
        a: overlap.a,
        b: overlap.b,
        volume: Math.round(overlap.volume_mm3),
      });
    }
  }
  return problems;
}

/** A problem of a build in words, in the language of a text. */
export function problemText(problem: BuildProblem, text: Text): string {
  const { kind, ...values } = problem;
  return text(
    `solidcraft.problem.${kind}` as MessageKey,
    Object.fromEntries(
      Object.entries(values).map(([key, value]) => [
        key,
        key === "plate" ? (value as number) + 1 : (value as string | number),
      ]),
    ),
  );
}

/** How far a picture may turn from its way before a step turns it back, in degrees. */
const TURN_BACK = 0.01;

/**
 * The steps that put each picture's middle where the plate has it, and turn it the way
 * that the plate reads: SolidCraft puts it on the point where it finds the face, which
 * lies on the material, where the middle may lie over a hole, and on a tilted face it
 * may read another way than the plate.
 */
export function centreMoves(
  planned: readonly PlannedPart[],
  canvases: readonly StoredCanvas[],
): SolidStep[] {
  const kept = new Map(canvases.map((each) => [each.name, each]));
  return planned.flatMap((each) =>
    each.decals.flatMap((decal) => {
      const canvas = kept.get(decal.name);
      if (!canvas) {
        return [];
      }
      const place = canvasPlace(canvas);
      const { origin, x_dir, y_dir } = canvas.plane.plane;
      const moves = distance(place.centre, decal.centre) >= 0.01;
      const off =
        (Math.atan2(
          dot(cross(decal.right, place.right), place.normal),
          dot(decal.right, place.right),
        ) *
          180) /
        Math.PI;
      const turns = Math.abs(off) > TURN_BACK;
      if (!(moves || turns)) {
        return [];
      }
      const offset: Vector = [
        decal.centre[0] - origin[0],
        decal.centre[1] - origin[1],
        decal.centre[2] - origin[2],
      ];
      const angle =
        (Math.atan2(dot(decal.right, y_dir), dot(decal.right, x_dir)) * 180) /
        Math.PI;
      return [
        {
          command: "canvas.edit",
          params: {
            canvas: decal.name,
            ...(moves
              ? { center: [dot(offset, x_dir), dot(offset, y_dir)] }
              : {}),
            ...(turns ? { angle: Math.round(angle * 1e6) / 1e6 + 0 } : {}),
          },
        },
      ];
    }),
  );
}

/** The pictures that a design file of SolidCraft keeps, as the check reads them. */
export function designCanvases(file: Uint8Array): StoredCanvas[] {
  const data = unzipSync(file, {
    filter: (entry) => entry.name === "document.json",
  })["document.json"];
  const design = data
    ? (JSON.parse(strFromU8(data)) as { canvases?: unknown })
    : {};
  return Array.isArray(design.canvases)
    ? (design.canvases as StoredCanvas[]).filter(
        (each) =>
          typeof each?.name === "string" &&
          Array.isArray(each.plane?.plane?.origin),
      )
    : [];
}

/**
 * What the fit of the assembled parts shows, without SolidCraft: slots that stay empty,
 * fingers inside other parts, parts below the floor or touching nothing, and pins larger
 * than their holes or loose in them. None while the parts lie flat.
 */
export function fitProblems(
  planned: readonly ChosenPart[],
  thickness: number,
  assembled: boolean,
  document?: Document,
): BuildProblem[] {
  if (!assembled || planned.length < 2) {
    return [];
  }
  const fitted = pinFits(planned, thickness, document);
  const pins = fitted.flatMap(({ fit, tight, loose }): BuildProblem[] => {
    const names = { part: fit.part.name, pin: fit.pin.name };
    return tight
      ? [
          {
            kind: "pin-tight",
            ...names,
            length: Math.round(fit.reach * 10) / 10,
          },
        ]
      : loose
        ? [{ kind: "pin-loose", ...names, share: Math.round(fit.filled * 100) }]
        : [];
  });
  const fits = partFits(planned, thickness)
    .filter(fitsWrong)
    .flatMap((fit): BuildProblem[] => [
      ...(fit.below > 0.2
        ? [
            {
              kind: "below-floor" as const,
              part: fit.name,
              length: Math.round(fit.below),
            },
          ]
        : []),
      ...(fit.touches ? [] : [{ kind: "floating" as const, part: fit.name }]),
      ...(fit.empty > fit.slots * FIT_SHARE && fit.empty >= FIT_LENGTH
        ? [
            {
              kind: "fit-empty" as const,
              part: fit.name,
              length: Math.round(fit.empty),
            },
          ]
        : []),
      ...(fit.inside >= FIT_LENGTH
        ? [
            {
              kind: "fit-inside" as const,
              part: fit.name,
              length: Math.round(fit.inside),
            },
          ]
        : []),
    ]);
  return [...fits, ...pins];
}

/** How far a face may lean from upright and still count as a wall, as the z of its normal. */
const WALL_LEAN = 0.5;

/**
 * Where the top of a text or a picture points on its plate, x to the right and y down;
 * null for other marks, whose top means nothing.
 */
function markTop(object: DrawObject): readonly [number, number] | null {
  if (object.kind !== "text" && object.kind !== "image") {
    return null;
  }
  const [, , c, d] = object.transform;
  return [-c, -d];
}

/** How close to the way from the middle of a face a mark's top points, to read as a dial's: within 30°. */
const DIAL_ALIGN = Math.cos(Math.PI / 6);

/**
 * The marks of a face that go round its middle as on a dial, such as the digits of a
 * number wheel: three or more on a ring about the middle whose tops point away from
 * it, or towards it, and not all the same way. Those stand on their heads or on their sides
 * by design, as the wheel turns.
 */
export function dialMarks(
  document: Document,
  ids: readonly string[],
  box: { x: number; y: number; width: number; height: number },
): ReadonlySet<string> {
  const middle = [box.x + box.width / 2, box.y + box.height / 2];
  const near = Math.min(box.width, box.height) / 10;
  const round: {
    id: string;
    top: readonly [number, number];
    far: number;
  }[] = [];
  for (const id of ids) {
    const object = document.objects[id] as DrawObject;
    const top = markTop(object);
    const at = boxOf(object);
    if (!top || !at) {
      continue;
    }
    const out = [
      at.x + at.width / 2 - (middle[0] as number),
      at.y + at.height / 2 - (middle[1] as number),
    ] as const;
    const far = Math.hypot(out[0], out[1]);
    const along =
      (top[0] * out[0] + top[1] * out[1]) / (Math.hypot(...top) * far);
    if (far > near && Math.abs(along) >= DIAL_ALIGN) {
      round.push({ id, top, far });
    }
  }
  // On a ring: about as far from the middle as the middle one of them.
  const ring = median(round.map(({ far }) => far));
  const on = round.filter(({ far }) => Math.abs(far - ring) <= ring / 4);
  const apart = on.some(({ top: a }) =>
    on.some(({ top: b }) => a[0] * b[0] + a[1] * b[1] < 0),
  );
  return new Set(on.length >= 3 && apart ? on.map(({ id }) => id) : []);
}

/**
 * The texts and pictures on the walls of the assembly that don't stand upright: each
 * one whose top points down, or to the side, shows a wall turned or upside down, as
 * the plates have them upright. None while the parts lie flat.
 */
export function uprightProblems(
  document: Document,
  planned: readonly ChosenPart[],
  assembled: boolean,
): BuildProblem[] {
  if (!assembled) {
    return [];
  }
  return planned.flatMap((each) => {
    const frame = frameOf(each.placement);
    if (Math.abs(frame.normal[2]) > WALL_LEAN) {
      return [];
    }
    const { back } = each.placement;
    const faces = [
      { area: frontArea(each.part), turn: (x: number, y: number) => [x, y] },
      ...(back
        ? [
            {
              area: backArea(document, each.part, back),
              turn: (x: number, y: number) =>
                back.flip === "sideways" ? [-x, y] : [x, -y],
            },
          ]
        : []),
    ];
    const wrong = {
      "mark-upside-down": [] as string[],
      "mark-sideways": [] as string[],
    };
    for (const { area, turn } of faces) {
      const ids = faceObjects(document, area);
      const dial = dialMarks(document, ids, area.box);
      for (const id of ids) {
        const object = document.objects[id] as DrawObject;
        const top = markTop(object);
        if (!top || dial.has(id)) {
          continue;
        }
        const [x, y] = turn(top[0], top[1]) as [number, number];
        // Up in the world, as the plate's right and down lie there.
        const up = (x * frame.x[2] + y * frame.down[2]) / Math.hypot(x, y);
        if (up < WALL_LEAN) {
          wrong[up <= -WALL_LEAN ? "mark-upside-down" : "mark-sideways"].push(
            object.name,
          );
        }
      }
    }
    return (["mark-upside-down", "mark-sideways"] as const).flatMap(
      (kind): BuildProblem[] =>
        wrong[kind].length === 0
          ? []
          : [
              {
                kind,
                part: each.name,
                marks:
                  wrong[kind].slice(0, MARKS_NAMED).join(", ") +
                  (wrong[kind].length > MARKS_NAMED ? ", …" : ""),
              },
            ],
    );
  });
}

/** How many marks a problem names, before it says that there are more. */
const MARKS_NAMED = 3;

/** How many parts a problem names, before it says that there are more. */
const PARTS_NAMED = 16;

/**
 * The words of a plate or a part that the laser cuts for itself, not for the build:
 * tests and samples, spares and jigs, in English and German.
 */
const OUT_OF_BUILD =
  /test|probe|prüf|pruef|muster|sample|versuch|kalibr|calibr|kerf|ersatz|spare|reserve|schablone|template|jig/i;

/** Whether a plate or a part says by its name that it stays out of the build, as a test. */
export function outOfBuild(name: string): boolean {
  return OUT_OF_BUILD.test(name);
}

/**
 * The parts that the laser cuts but the assembly leaves out, plate by plate: none while
 * no part is placed, as then all lie flat. A part that the assembly leaves out with why,
 * or whose plate or own name says a test, a sample, a spare or a jig, stays out rightly.
 */
export function missingParts(
  document: Document,
  parts: readonly SolidPart[],
  planned: readonly { readonly part: { readonly id: string } }[],
  assembled: boolean,
): BuildProblem[] {
  if (!assembled) {
    return [];
  }
  const built = new Set(planned.map((each) => each.part.id));
  const left = document.assembly?.left ?? {};
  const missing = new Map<number, string[]>();
  for (const part of parts) {
    if (
      built.has(part.id) ||
      left[part.id] !== undefined ||
      outOfBuild(document.plateNames?.[part.plate] ?? "") ||
      outOfBuild(part.name)
    ) {
      continue;
    }
    missing.set(part.plate, [
      ...(missing.get(part.plate) ?? []),
      part.name.trim() || part.id,
    ]);
  }
  return [...missing.entries()]
    .sort(([a], [b]) => a - b)
    .map(([plate, names]) => ({
      kind: "parts-missing",
      plate,
      plateName: plateName(document, plate),
      count: names.length,
      parts:
        names.slice(0, PARTS_NAMED).join(", ") +
        (names.length > PARTS_NAMED ? ", …" : ""),
    }));
}

/**
 * The parts that the laser cuts but that the assembly of the design neither places nor
 * leaves out with why, as the check of a build names them, without a build: none while
 * no part is placed.
 */
export function unplacedParts(
  document: Document,
  parts: readonly SolidPart[],
): BuildProblem[] {
  const placed = document.assembly?.parts ?? {};
  return missingParts(
    document,
    parts,
    parts
      .filter((part) => placed[part.id] !== undefined)
      .map((part) => ({ part })),
    Object.keys(placed).length > 0,
  );
}

/**
 * The hidden layers that hold what the laser makes and that the agent hid itself: the
 * last change of whether each shows, among the steps that undo can take back, is the
 * agent's. The agent hid the layers of the engraved pictures for clearer views of the
 * model, which then showed none of them; a layer that the user hid stays the user's.
 */
export function hiddenByAgent(
  document: Document,
  steps: readonly Transaction[],
): Layer[] {
  return document.layers.filter((layer) => {
    const makes = layer.objects.some((id) => {
      const object = document.objects[id];
      return (
        object !== undefined &&
        !object.helper &&
        (object.process ?? layer.process) !== "none"
      );
    });
    if (layer.visible || layer.process === "none" || !makes) {
      return false;
    }
    for (const step of [...steps].reverse()) {
      const shown = step.operations.findLast(
        (operation) =>
          operation.type === "update-layer" &&
          operation.id === layer.id &&
          operation.patch.visible !== undefined,
      );
      if (shown) {
        return step.author.kind === "agent";
      }
    }
    return false;
  });
}

/**
 * The hidden layers that hold what the laser would make on the plates of the build,
 * each with how many objects: as the laser's job, the model leaves them out, so the
 * engravings of a hidden layer miss on the parts, and the parts of a hidden layer
 * that cuts miss altogether.
 */
export function hiddenLayers(
  document: Document,
  planned: readonly ChosenPart[],
): BuildProblem[] {
  const plates = new Set(
    planned.flatMap((each) => [
      each.part.plate,
      ...(each.placement.back ? [each.placement.back.plate] : []),
    ]),
  );
  const on = new Set(
    [...plates].flatMap((plate) => plateObjects(document, plate)),
  );
  return document.layers.flatMap((layer): BuildProblem[] => {
    if (layer.visible || layer.process === "none") {
      return [];
    }
    const count = layer.objects.filter((id) => {
      const object = document.objects[id];
      return (
        object !== undefined &&
        on.has(id) &&
        !object.helper &&
        (object.process ?? layer.process) !== "none"
      );
    }).length;
    return count === 0
      ? []
      : [{ kind: "layer-hidden", layer: layer.name, count }];
  });
}

/**
 * The problems of the fit and of upright marks, the parts that lie wrong first: where
 * some part shows by itself that it lies wrong, as its marks aren't upright, or it
 * reaches below the floor or touches nothing, the empty slots of the parts beside it
 * follow from it, so only its own problems stay, and the next build shows what is left.
 */
export function culprits(problems: readonly BuildProblem[]): BuildProblem[] {
  const own = new Set(
    problems.flatMap((problem) =>
      problem.kind === "mark-upside-down" ||
      problem.kind === "mark-sideways" ||
      problem.kind === "side-in" ||
      problem.kind === "side-out" ||
      problem.kind === "side-odd" ||
      problem.kind === "below-floor" ||
      problem.kind === "floating"
        ? [problem.part]
        : [],
    ),
  );
  return own.size === 0
    ? [...problems]
    : problems.filter(
        (problem) =>
          !(problem.kind === "fit-empty" || problem.kind === "fit-inside") ||
          own.has(problem.part),
      );
}

/**
 * The engraved parts whose laser side faces the other way than most, where the plates
 * don't say a side: of a box whose engravings face out, a wall whose laser side faces in
 * is likely turned over. None where as many face in as out, or fewer than two face the
 * usual way.
 */
export function oddSides(
  faces: readonly {
    readonly part: string;
    readonly side: "in" | "out";
    readonly plateName: string;
  }[],
): BuildProblem[] {
  const out = faces.filter((face) => face.side === "out").length;
  const usual =
    out * 2 > faces.length ? "out" : out * 2 < faces.length ? "in" : null;
  const count = usual === "out" ? out : faces.length - out;
  return usual === null || count < 2
    ? []
    : faces
        .filter((face) => face.side !== usual)
        .map((face) => ({
          kind: "side-odd" as const,
          part: face.part,
          plateName: face.plateName,
        }));
}
