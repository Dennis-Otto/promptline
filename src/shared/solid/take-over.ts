/**
 * The changes that the user made in SolidCraft, taken into the plates, as decision 0384
 * says: the outline and holes of each changed part in place of its old ones, where they lie
 * on its plate, its engravings as they are; each new part, as thick as the material, on a
 * new plate; the placements and joints of the 3D assembly following the new outlines.
 */
import {
  type Assembly,
  frameOf,
  type Placement,
  worldPoint,
} from "../document/assembly.ts";
import type { Point } from "../document/bed.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  type Layer,
  plateArtboard,
  plateLeft,
  plateTop,
} from "../document/model.ts";
import type { Operation } from "../document/operations.ts";
import { addPlateEdit, namePlateEdit, platesOf } from "../document/plates.ts";
import { type Bounds, boundsOf } from "../document/region.ts";
import { running } from "../document/running.ts";
import { loopsData, type PartRead, type ShapeSize } from "./back.ts";
import { solidParts } from "./parts.ts";

/** How far a new part may be thicker or thinner than the material, in mm. */
export const THICKNESS_TOLERANCE = 0.1;

/** The room round the new parts on their plate, and between them, in mm. */
export const NEW_PART_ROOM = 10;

/** A part that the user made in SolidCraft, as the take-over needs it. */
export interface NewPart {
  readonly name: string;
  readonly thickness: number;
  readonly loops: readonly (readonly Point[])[];
  readonly size: ShapeSize;
}

/** What the take-over does: its operations, and which parts it replaced, added and kept. */
export interface TakeOver {
  readonly operations: readonly Operation[];
  /** Each changed part with the id of its new outline. */
  readonly replaced: readonly { id: string; name: string; now: Id }[];
  readonly added: readonly { name: string; id: Id }[];
  /** What stays as it was, and why. */
  readonly kept: readonly {
    name: string;
    why: "shared" | "thickness" | "plates" | "layer";
  }[];
  /** The plate of the new parts, counted from 0; null without any. */
  readonly plate: number | null;
}

/** The style of a new part's outline: a hairline, as the laser cuts it. */
const HAIRLINE = { fill: null, stroke: "#000000", strokeWidth: 0.1 } as const;

/** A part with a new outline: its new id, its box before, and its box now from the corner of that. */
interface Renewed {
  readonly id: Id;
  readonly before: Bounds;
  readonly now: Bounds;
}

/**
 * The placement of a part whose outline changed, which stays where it was: its corner
 * where the box of the new outline starts, as one made longer to its left starts before
 * the old one, and so the corner of its back, turned over.
 */
function renewedPlacement(
  placement: Placement,
  { before, now }: Renewed,
): Placement {
  const { back } = placement;
  const from = (
    at: number,
    start: number,
    turnedOver: boolean,
    side: "width" | "height",
  ) => at + (turnedOver ? before[side] - now[side] - start : start);
  return {
    ...placement,
    at: worldPoint(frameOf(placement), [now.x, now.y]),
    ...(back
      ? {
          back: {
            ...back,
            at: [
              from(back.at[0], now.x, back.flip === "sideways", "width"),
              from(back.at[1], now.y, back.flip === "upside-down", "height"),
            ],
          },
        }
      : {}),
  };
}

/**
 * The placements, the parts that they are glued on, joints and parts left out of an
 * assembly under the new ids of their parts, each part where it was.
 */
function renamedAssembly(
  assembly: Assembly,
  renewed: ReadonlyMap<string, Renewed>,
): Assembly {
  const named = (id: string) => renewed.get(id)?.id ?? id;
  return {
    ...assembly,
    parts: Object.fromEntries(
      Object.entries(assembly.parts).map(([id, before]) => {
        const change = renewed.get(id);
        const placement = change ? renewedPlacement(before, change) : before;
        return [
          named(id),
          placement.on === undefined
            ? placement
            : { ...placement, on: named(placement.on) },
        ];
      }),
    ),
    ...(assembly.joints
      ? {
          joints: Object.fromEntries(
            Object.entries(assembly.joints).map(([name, joint]) => [
              name,
              {
                ...joint,
                part: named(joint.part),
                base: joint.base === null ? null : named(joint.base),
              },
            ]),
          ),
        }
      : {}),
    ...(assembly.left
      ? {
          left: Object.fromEntries(
            Object.entries(assembly.left).map(([id, why]) => [named(id), why]),
          ),
        }
      : {}),
  };
}

/**
 * The step that takes the changes from SolidCraft into the plates. A part whose objects
 * hold other parts too stays as it is, as does a new part not as thick as the material,
 * or all new parts where no plate can be added or no layer cuts.
 */
export function takeOver(
  document: Document,
  reads: readonly PartRead[],
  added: readonly NewPart[],
  thickness: number,
  plateName: string,
): TakeOver {
  const steps = running(document);
  const parts = solidParts(document);
  // Which parts each object gives, so that a shared one stays.
  const users = new Map<Id, Set<string>>();
  for (const part of parts) {
    for (const source of part.sources) {
      users.set(
        source.object,
        (users.get(source.object) ?? new Set()).add(part.id),
      );
    }
  }
  const replaced: { id: string; name: string; now: Id }[] = [];
  const kept: TakeOver["kept"][number][] = [];
  const renewed = new Map<string, Renewed>();
  for (const read of reads) {
    const part = parts.find((each) => each.id === read.id);
    if (read.change !== "changed" || !read.loops || !part) {
      continue;
    }
    const objects = [...new Set(part.sources.map((source) => source.object))];
    if (objects.some((object) => (users.get(object) as Set<string>).size > 1)) {
      kept.push({ name: read.name, why: "shared" });
      continue;
    }
    // The new outline takes the place of the old in its layer, as every object lies in one.
    const outline = document.objects[objects[0] as Id] as DrawObject;
    const layer = steps
      .layers()
      .find((each) => each.objects.includes(outline.id)) as Layer;
    const index = layer.objects.indexOf(outline.id);
    for (const object of objects) {
      steps.run({ type: "remove-object", id: object });
    }
    const id = steps.newId("path");
    steps.run({
      type: "add-object",
      layer: layer.id,
      index,
      object: {
        id,
        name: outline.name,
        kind: "path",
        d: loopsData(read.loops, [part.box.x, part.box.y]),
        transform: [1, 0, 0, 1, 0, 0],
        style: outline.style,
        process: outline.process,
        ...(outline.group ? { group: outline.group } : {}),
        ...(outline.locked ? { locked: true } : {}),
        ...(outline.tabs ? { tabs: outline.tabs } : {}),
      },
    });
    replaced.push({ id: read.id, name: read.name, now: id });
    renewed.set(read.id, {
      id,
      before: part.box,
      now: boundsOf(read.loops) as Bounds,
    });
  }
  const fitting = added.filter((part) => {
    const fits = Math.abs(part.thickness - thickness) <= THICKNESS_TOLERANCE;
    if (!fits) {
      kept.push({ name: part.name, why: "thickness" });
    }
    return fits;
  });
  const madeIds: { name: string; id: Id }[] = [];
  let plate: number | null = null;
  // The layer that cuts the parts already there, by where they lay before one of them took
  // its new outline, else the first that cuts.
  const first = parts[0]?.sources[0]?.object;
  const cutting =
    document.layers.find((layer) => first && layer.objects.includes(first)) ??
    document.layers.find((layer) => layer.process === "cut");
  const plates = fitting.length > 0 ? addPlateEdit(steps.document()) : null;
  if (fitting.length > 0 && (!plates || !cutting)) {
    for (const part of fitting) {
      kept.push({ name: part.name, why: plates ? "layer" : "plates" });
    }
  } else if (plates && cutting) {
    for (const operation of plates.operations) {
      steps.run(operation);
    }
    const laid = steps.document();
    plate = platesOf(laid) - 1;
    for (const operation of namePlateEdit(laid, plate, plateName)?.operations ??
      []) {
      steps.run(operation);
    }
    // In rows, so that no part lies on the plate beside it, which the laser cuts as well.
    const start = plateLeft(laid, plate) + NEW_PART_ROOM;
    const end = plateLeft(laid, plate) + plateArtboard(laid, plate).width;
    let [left, top] = [start, plateTop(laid, plate) + NEW_PART_ROOM];
    let row = 0;
    for (const part of fitting) {
      const { width, height } = part.size.box;
      if (left > start && left + width > end) {
        [left, top] = [start, top + row + NEW_PART_ROOM];
        row = 0;
      }
      row = Math.max(row, height);
      const id = steps.newId("path");
      steps.run({
        type: "add-object",
        layer: cutting.id,
        index: steps.end(cutting.id),
        object: {
          id,
          name: part.name,
          kind: "path",
          d: loopsData(part.loops, [left, top]),
          transform: [1, 0, 0, 1, 0, 0],
          style: HAIRLINE,
          process: null,
        },
      });
      madeIds.push({ name: part.name, id });
      left += width + NEW_PART_ROOM;
    }
  }
  if (renewed.size > 0 && document.assembly) {
    steps.run({
      type: "set-assembly",
      assembly: renamedAssembly(document.assembly, renewed),
    });
  }
  return {
    operations: steps.operations,
    replaced,
    added: madeIds,
    kept,
    plate,
  };
}
