/**
 * The parts of a model on the plates: an outline for each on the layer that cuts, with
 * what is carved into it and where the next layer stands as lines of its own beside it,
 * and, once they are nested, where each lies in 3D, however the nesting turned it. Plain
 * functions, for the main process and the tests alike.
 */
import type { Assembly, Placement } from "../document/assembly.ts";
import type {
  Document,
  DrawObject,
  Id,
  Matrix,
  Process,
  Style,
} from "../document/model.ts";
import type { Operation } from "../document/operations.ts";
import { membersOf } from "../document/refs.ts";
import { running } from "../document/running.ts";
import { ASSEMBLY_GAP, asCut } from "../solid/assemble.ts";
import { placedBox, type SolidPart, solidParts } from "../solid/parts.ts";
import type { Kit, KitPart } from "./kit.ts";

/** What the drawing calls what a kit adds, in the language of the window. */
export interface KitNames {
  /** The step, with {name} for the model. */
  readonly step: string;
  /** A layer of a body, with its number after it. */
  readonly layer: string;
  readonly cutLayer: string;
  readonly engraveLayer: string;
  readonly scoreLayer: string;
  /** What is carved into a part, after its name. */
  readonly carved: string;
  /** Where the next layer stands on a part, after its name. */
  readonly stands: string;
  /** Why a part stays out of the 3D view, with {thickness} for its own. */
  readonly other: string;
}

export const KIT_NAMES: KitNames = {
  step: "Take {name} apart into flat parts",
  layer: "layer",
  cutLayer: "Cut",
  engraveLayer: "Engrave",
  scoreLayer: "Score",
  carved: "engraving",
  stands: "next layer",
  other: "Cut from a sheet of {thickness} mm",
};

/** The keys of the names, which the window gives in its language. */
export const KIT_NAME_KEYS = Object.keys(KIT_NAMES) as (keyof KitNames)[];

const CUT: Style = { fill: null, stroke: "#000000", strokeWidth: 0.1 };
const ENGRAVED: Style = { fill: "#000000", stroke: null, strokeWidth: 0 };

/** How far apart the parts lie before they are nested, in mm. */
const ROW_GAP = 5;

/** The parts of a kit in the drawing, before they are nested. */
export interface KitEdit {
  readonly operations: Operation[];
  /** The outline of each part, in the order of the kit. */
  readonly outlines: readonly Id[];
  /** The objects of each part, which move together. */
  readonly parts: readonly (readonly Id[])[];
}

/** Parts of a kit in the drawing with what is carved into them, which lies in a group of the name of its part. */
export function kitObjects(document: Document, parts: readonly Id[]): Id[] {
  return [
    ...new Set(
      parts.flatMap((id) => {
        const { group, name } = document.objects[id] as DrawObject;
        return group && document.groups?.[group]?.name === name
          ? membersOf(document, group)
          : [id];
      }),
    ),
  ];
}

/** The step that draws the parts of a kit in a row. */
export function kitEdit(
  document: Document,
  kit: Kit,
  names: KitNames,
): KitEdit {
  const steps = running(document);
  const layers = new Map<Process, Id>();
  const layerFor = (process: Process, name: string): Id => {
    // One that shows and takes objects, the topmost first.
    const found =
      layers.get(process) ??
      steps
        .layers()
        .findLast(
          (layer) =>
            layer.process === process && layer.visible && !layer.locked,
        )?.id;
    const id = found ?? steps.newId("layer");
    if (found === undefined) {
      steps.run({
        type: "add-layer",
        layer: { id, name, visible: true, locked: false, process, objects: [] },
        index: steps.layers().length,
      });
    }
    layers.set(process, id);
    return id;
  };
  const outlines: Id[] = [];
  const parts: Id[][] = [];
  let x = 0;
  for (const part of kit.parts) {
    let group: Id | null = null;
    if (part.marks.length > 0) {
      group = steps.newId("group");
      steps.run({ type: "add-group", group: { id: group, name: part.name } });
    }
    const add = (
      process: Process,
      layer: string,
      name: string,
      d: string,
      style: Style,
    ) => {
      const id = steps.newId("path");
      const to = layerFor(process, layer);
      steps.run({
        type: "add-object",
        layer: to,
        index: steps.end(to),
        object: {
          id,
          name,
          kind: "path",
          d,
          transform: [1, 0, 0, 1, Math.round(x * 1000) / 1000, 0],
          style,
          process: null,
          ...(group === null ? {} : { group }),
        },
      });
      return id;
    };
    const outline = add("cut", names.cutLayer, part.name, part.d, CUT);
    outlines.push(outline);
    parts.push([
      outline,
      ...part.marks.map(({ kind, d }) =>
        kind === "engrave"
          ? add(
              "engrave-vector",
              names.engraveLayer,
              `${part.name} ${names.carved}`,
              d,
              ENGRAVED,
            )
          : add(
              "score",
              names.scoreLayer,
              `${part.name} ${names.stands}`,
              d,
              CUT,
            ),
      ),
    ]);
    x += part.width + ROW_GAP;
  }
  return { operations: steps.operations, outlines, parts };
}

/** How thick the sheet is that most of a kit is cut from, by the area of its parts, in mm. */
export function mainSheet(kit: Kit): number {
  const areas = new Map<number, number>();
  for (const { thickness, width, height } of kit.parts) {
    const key =
      [...areas.keys()].find((each) => sameSheet(each, thickness)) ?? thickness;
    areas.set(key, (areas.get(key) ?? 0) + width * height);
  }
  return [...areas].reduce(
    (best, each) => (each[1] > best[1] ? each : best),
    [kit.sheet, 0],
  )[0];
}

/**
 * How many times as large the parts of a kit may be for each to fit into a room, turned
 * by a right angle where it takes that; less than 1 where one is too large, with the one
 * that is.
 */
export function roomFor(
  kit: Kit,
  width: number,
  height: number,
): { readonly factor: number; readonly part: KitPart | null } {
  return kit.parts.reduce<{ factor: number; part: KitPart | null }>(
    (least, part) => {
      const factor = Math.max(
        Math.min(width / part.width, height / part.height),
        Math.min(width / part.height, height / part.width),
      );
      return factor < least.factor ? { factor, part } : least;
    },
    { factor: Number.POSITIVE_INFINITY, part: null },
  );
}

/** The parts of a kit by the thickness of their sheet, that of the model's own first, each by its place in the kit. */
export function sheetsOf(kit: Kit, main: number): number[][] {
  const sheets = new Map<number, number[]>();
  kit.parts.forEach(({ thickness }, at) => {
    const key =
      [...sheets.keys()].find((each) => sameSheet(each, thickness)) ??
      thickness;
    sheets.set(key, [...(sheets.get(key) ?? []), at]);
  });
  return [...sheets]
    .sort(
      ([a], [b]) =>
        Number(sameSheet(b, main)) - Number(sameSheet(a, main)) || a - b,
    )
    .map(([, parts]) => parts);
}

/** Whether two parts are cut from one sheet by their thickness. */
export function sameSheet(one: number, other: number): boolean {
  return Math.abs(one - other) <= 0.1;
}

/** The parts of a kit put together in 3D as the model has them, beside what the drawing has together already. */
export function kitAssembly(
  document: Document,
  kit: Kit,
  outlines: readonly Id[],
  main: number,
  names: KitNames,
): Assembly {
  const parts = new Map(
    solidParts(document).map((part) => [part.id, part] as const),
  );
  const placed: Record<string, Placement> = {};
  const left: Record<string, string> = {};
  // Beside what stands there already, on the same floor.
  const before = Object.entries(document.assembly?.parts ?? {}).flatMap(
    ([id, placement]) => {
      const part = parts.get(id);
      return part ? [placedBox(part, placement, main).max[0]] : [];
    },
  );
  const aside = before.length > 0 ? Math.max(...before) + ASSEMBLY_GAP : 0;
  kit.parts.forEach((part: KitPart, at) => {
    const id = outlines[at] as Id;
    // The nesting turns and moves a part and never scales it, so that it has its place.
    const placement = asCut(
      part.placement,
      [0, 0],
      (document.objects[id] as { transform: Matrix }).transform,
      (parts.get(id) as SolidPart).box,
      part.thickness,
    ) as Placement;
    if (sameSheet(part.thickness, main)) {
      const [x, y, z] = placement.at;
      placed[id] = { ...placement, at: [x + aside, y, z] };
    } else {
      left[id] = names.other.replace(
        "{thickness}",
        String(Math.round(part.thickness * 100) / 100),
      );
    }
  });
  const known = document.assembly;
  const reasons = { ...known?.left, ...left };
  return {
    ...known,
    parts: { ...known?.parts, ...placed },
    ...(known?.thickness === undefined ? { thickness: main } : {}),
    ...(Object.keys(reasons).length > 0 ? { left: reasons } : {}),
  };
}
