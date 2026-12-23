/**
 * The design as SolidCraft has it now, read back against the plates, as decision 0384
 * says: each part that the build made, from the face of its laser side, and each body
 * that the user made there, from its largest flat face. Each read is a dry run, so that
 * the design in SolidCraft stays as it is.
 */

import { type Frame, frameOf } from "../../shared/document/assembly.ts";
import type { Point } from "../../shared/document/bed.ts";
import { type Document, DocumentError } from "../../shared/document/model.ts";
import {
  type BodyFace,
  type FlatFace,
  flatFaces,
  laserFace,
  newFrame,
  type PartRead,
  partRead,
  readLoops,
  readSteps,
  type ShapeSize,
  shapeSize,
  startIn,
} from "../../shared/solid/back.ts";
import { buildParts } from "../../shared/solid/build.ts";
import type { MeasuredBody } from "../../shared/solid/check.ts";
import { solidParts } from "../../shared/solid/parts.ts";
import type { Solidcraft } from "./link.ts";

/** A part that the user made in SolidCraft, which the plates don't have. */
export interface AddedPart {
  readonly name: string;
  /** How thick it is, in mm: across its largest flat face. */
  readonly thickness: number;
  /** Its outline and holes, from the top left corner of its box, in mm. */
  readonly loops: readonly (readonly Point[])[];
  readonly size: ShapeSize;
}

/** The design as SolidCraft has it now, against the plates. */
export interface ReadBack {
  readonly parts: readonly PartRead[];
  readonly added: readonly AddedPart[];
  /** The thickness of the material, in mm, as the build took it. */
  readonly thickness: number;
}

type Link = Pick<Solidcraft, "call" | "command">;

/** The outline of a face of a body, read in a dry run, from where the body starts in the frame. */
async function faceLoops(
  link: Link,
  frame: Frame,
  body: MeasuredBody,
  point: Frame["origin"],
): Promise<Point[][]> {
  const reply = await link.call("batch", {
    commands: readSteps(frame, body.name, point),
    dry_run: true,
    verbose: false,
  });
  const results = (reply.data as { results?: unknown[] } | null)?.results;
  const svg = (results?.[2] as { svg?: unknown } | undefined)?.svg;
  return typeof svg === "string" ? readLoops(svg, startIn(frame, body)) : [];
}

/** The faces of a body, as SolidCraft lists them. */
async function facesOf(link: Link, body: string): Promise<BodyFace[]> {
  const reply = await link.command("model.faces", { body });
  return (reply.data as { faces?: BodyFace[] } | null)?.faces ?? [];
}

/**
 * How thick a body is across its largest flat face, in mm: as its box is where that face
 * looks along an axis of the world. The box of one that leans is far thicker than it, so
 * it is as thick as its volume over that face, as a plate cut to its outline is.
 */
function thicknessOf(body: MeasuredBody, { normal, area }: FlatFace): number {
  const { min, max } = body.bbox;
  const upright = normal.some((value) => Math.abs(value) > 1 - 1e-6);
  const thick =
    upright || !body.volume_mm3 || !area
      ? ([0, 1, 2] as const).reduce<number>(
          (sum, axis) => sum + Math.abs(normal[axis]) * (max[axis] - min[axis]),
          0,
        )
      : body.volume_mm3 / area;
  return Math.round(thick * 100) / 100;
}

/**
 * The design in SolidCraft's open tab against the plates: each part as the build placed
 * it, and each body that the build didn't make. SolidCraft must have the design open,
 * which the caller makes sure of.
 */
export async function readBack(
  link: Link,
  document: Document,
  thickness: number,
): Promise<ReadBack> {
  const measured = await link.command("inspect.measure");
  const bodies =
    (measured.data as { bodies?: MeasuredBody[] } | null)?.bodies ?? [];
  const chosen = buildParts(solidParts(document), document.assembly, thickness);
  if (chosen.length === 0) {
    throw new DocumentError(
      "The design has no part that the laser cuts out: nothing to read back.",
    );
  }
  const parts: PartRead[] = [];
  for (const each of chosen) {
    const body = bodies.find((one) => one.name === each.name);
    if (!body) {
      parts.push({ id: each.part.id, name: each.name, change: "gone" });
      continue;
    }
    const frame = frameOf(each.placement);
    const face = laserFace(await facesOf(link, body.name), frame.normal);
    parts.push(
      partRead(
        each.part,
        face ? await faceLoops(link, frame, body, face.point) : [],
      ),
    );
  }
  const names = new Set(chosen.map((each) => each.name));
  const added: AddedPart[] = [];
  for (const body of bodies.filter((one) => !names.has(one.name))) {
    const face = flatFaces(await facesOf(link, body.name))[0];
    if (!face) {
      continue;
    }
    const frame = newFrame(face);
    const read = await faceLoops(link, frame, body, face.point);
    if (read.length > 0) {
      const start = startIn(frame, body);
      const loops = read.map((loop) =>
        loop.map(([x, y]): Point => [x - start[0], y - start[1]]),
      );
      added.push({
        name: body.name,
        thickness: thicknessOf(body, face),
        loops,
        size: shapeSize(loops),
      });
    }
  }
  return { parts, added, thickness };
}
