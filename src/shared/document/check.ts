/**
 * The check of a design before it goes to the machine: what xTool Studio would cut
 * twice, could not cut out, would not get, or would get without a process. Each
 * finding names its objects, so that the window selects them and the chat fixes
 * them. Plain functions over the document, without CanvasKit, so that the main
 * process checks for the chat as the window does for the user.
 */

import { inZone, type Point } from "./bed.ts";
import { polylines } from "./dxf.ts";
import type { Document, DrawObject, Id, Layer, Process } from "./model.ts";
import { withoutHelpers } from "./model.ts";

export type Severity = "error" | "warning" | "info";

export const FINDINGS = [
  "outside",
  "off-material",
  "open-cut",
  "duplicate",
  "tiny",
  "text",
  "no-process",
  "hidden",
] as const;
export type FindingKind = (typeof FINDINGS)[number];

export interface Finding {
  readonly kind: FindingKind;
  readonly severity: Severity;
  /** The objects that it is about, or the layer's objects for a layer. */
  readonly ids: readonly Id[];
  /** The layer that it is about, where it is about one. */
  readonly layer?: Id;
}

const SEVERITY: Record<FindingKind, Severity> = {
  outside: "error",
  "off-material": "warning",
  "open-cut": "warning",
  duplicate: "warning",
  tiny: "warning",
  text: "warning",
  "no-process": "info",
  hidden: "info",
};

/** The smallest size of a part that a laser cuts out cleanly, in mm. */
export const TINY = 0.5;

/** The processes that follow the lines of a shape, where a shape that isn't closed matters. */
const CUTTING: readonly Process[] = ["cut", "print-and-cut"];

/** The numbers of the commands of path data, and how many numbers each takes. */
const ARGUMENTS: Record<string, number> = {
  m: 2,
  l: 2,
  h: 1,
  v: 1,
  c: 6,
  s: 4,
  q: 4,
  t: 2,
  a: 7,
  z: 0,
};

interface Outline {
  /** The points of the path and its handles, which hold the whole curve between them. */
  readonly points: readonly (readonly [number, number])[];
  /** Whether every part of the path closes. */
  readonly closed: boolean;
}

/**
 * The points of path data, absolute, with the handles of its curves, and whether
 * each part of it closes; null for data that isn't a path of SVG.
 */
export function outlineOf(d: string): Outline | null {
  const tokens =
    d.match(/[a-zA-Z]|[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/g) ?? [];
  const points: [number, number][] = [];
  let index = 0;
  let command = "";
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  let parts = 0;
  let closedParts = 0;
  let open = false;
  while (index < tokens.length) {
    const token = tokens[index] as string;
    if (/[a-zA-Z]/.test(token)) {
      command = token;
      index += 1;
      if (!(command.toLowerCase() in ARGUMENTS)) {
        return null;
      }
      if (command.toLowerCase() === "z") {
        if (open) {
          closedParts += 1;
          open = false;
        }
        x = startX;
        y = startY;
        continue;
      }
    } else if (command === "" || command.toLowerCase() === "z") {
      return null;
    }
    const lower = command.toLowerCase();
    const relative = command !== command.toUpperCase();
    const count = ARGUMENTS[lower] as number;
    const values = tokens.slice(index, index + count).map(Number);
    if (values.length < count || values.some(Number.isNaN)) {
      return null;
    }
    index += count;
    const at = (px: number, py: number): [number, number] =>
      relative ? [x + px, y + py] : [px, py];
    let end: [number, number];
    switch (lower) {
      case "h":
        end = [relative ? x + (values[0] as number) : (values[0] as number), y];
        break;
      case "v":
        end = [x, relative ? y + (values[0] as number) : (values[0] as number)];
        break;
      case "a": {
        end = at(values[5] as number, values[6] as number);
        // The arc stays within its radii of both its ends.
        const radius = Math.max(
          Math.abs(values[0] as number),
          Math.abs(values[1] as number),
        );
        points.push(
          [Math.min(x, end[0]) - radius, Math.min(y, end[1]) - radius],
          [Math.max(x, end[0]) + radius, Math.max(y, end[1]) + radius],
        );
        break;
      }
      default:
        for (let pair = 0; pair + 2 < count; pair += 2) {
          points.push(at(values[pair] as number, values[pair + 1] as number));
        }
        end = at(values[count - 2] as number, values[count - 1] as number);
    }
    if (lower === "m") {
      // Each move starts a part, which a close ends.
      open = true;
      startX = end[0];
      startY = end[1];
      parts += 1;
      // More pairs after a move are lines.
      command = relative ? "l" : "L";
    }
    points.push(end);
    [x, y] = end;
  }
  return { points, closed: parts > 0 && closedParts >= parts };
}

/** The box of an object on the artboard, in mm; null for text, which has none yet. */
export function boxOf(
  object: DrawObject,
): { x: number; y: number; width: number; height: number } | null {
  let local: (readonly [number, number])[];
  switch (object.kind) {
    case "rect":
    case "image":
      local = [
        [0, 0],
        [object.width, object.height],
        [object.width, 0],
        [0, object.height],
      ];
      break;
    case "ellipse":
      local = [
        [-object.radiusX, -object.radiusY],
        [object.radiusX, object.radiusY],
        [object.radiusX, -object.radiusY],
        [-object.radiusX, object.radiusY],
      ];
      break;
    case "path":
    case "text": {
      const outline = object.d ? outlineOf(object.d) : null;
      if (!outline || outline.points.length === 0) {
        return null;
      }
      local = [...outline.points];
      break;
    }
  }
  const [a, b, c, d, e, f] = object.transform;
  const xs = local.map(([px, py]) => a * px + c * py + e);
  const ys = local.map(([px, py]) => b * px + d * py + f);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** How far apart the points are, in mm, at which a line is tested against the zone of the material. */
const ZONE_STEP = 1;

/**
 * Whether an object reaches beyond the zone where material lies: a point of its outline,
 * every mm along it, outside the zone; the corners of a picture.
 */
export function offZone(
  object: DrawObject,
  zone: readonly (readonly Point[])[],
): boolean {
  const [a, b, c, d, e, f] = object.transform;
  const apply = ([x, y]: Point): Point => [
    a * x + c * y + e,
    b * x + d * y + f,
  ];
  const outlines =
    object.kind === "image"
      ? [
          {
            points: [
              [0, 0],
              [object.width, 0],
              [object.width, object.height],
              [0, object.height],
            ] as Point[],
            closed: true,
          },
        ]
      : (polylines(object) ?? []);
  return outlines.some(({ points: own, closed }) => {
    const points = own.map(apply);
    return points.some((from, at) => {
      const to = points[(at + 1) % points.length] as Point;
      const last = at === points.length - 1 && !closed;
      const steps = last
        ? 1
        : Math.max(
            1,
            Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / ZONE_STEP),
          );
      for (let step = 0; step < steps; step += 1) {
        const share = step / steps;
        if (
          !inZone(zone, [
            from[0] + (to[0] - from[0]) * share,
            from[1] + (to[1] - from[1]) * share,
          ])
        ) {
          return true;
        }
      }
      return false;
    });
  });
}

/** What makes two objects the same shape in the same place, whatever their names. */
function geometryKey(object: DrawObject): string {
  const {
    id: _id,
    name: _name,
    style: _style,
    process: _process,
    ...shape
  } = object;
  return JSON.stringify(shape);
}

/** The findings of the check, the errors first. */
export function checkDocument(drawn: Document): Finding[] {
  // Helpers aren't made.
  const document = withoutHelpers(drawn);
  const findings: Finding[] = [];
  const add = (kind: FindingKind, ids: readonly Id[], layer?: Id) => {
    if (ids.length > 0) {
      findings.push({
        kind,
        severity: SEVERITY[kind],
        ids,
        ...(layer ? { layer } : {}),
      });
    }
  };
  const { width, height } = document.artboard;
  const outside: Id[] = [];
  const offMaterial: Id[] = [];
  const zone = document.bed?.zone;
  const open: Id[] = [];
  const tiny: Id[] = [];
  const texts: Id[] = [];
  const seen = new Map<string, Id>();
  const duplicates = new Set<Id>();
  const processOf = (layer: Layer, object: DrawObject) =>
    object.process ?? layer.process;
  for (const layer of document.layers) {
    const objects = layer.objects.map(
      (id) => document.objects[id] as DrawObject,
    );
    if (!layer.visible) {
      if (objects.length > 0 && layer.process !== "none") {
        add("hidden", layer.objects, layer.id);
      }
      continue;
    }
    if (layer.process === "none" && objects.length > 0) {
      add(
        "no-process",
        objects.filter((object) => object.process === null).map((o) => o.id),
        layer.id,
      );
    }
    for (const object of objects) {
      const process = processOf(layer, object);
      if (process === "none") {
        continue;
      }
      if (object.kind === "text" && !object.d) {
        texts.push(object.id);
        continue;
      }
      const box = boxOf(object);
      if (
        box &&
        (box.x < -1e-6 ||
          box.y < -1e-6 ||
          box.x + box.width > width + 1e-6 ||
          box.y + box.height > height + 1e-6)
      ) {
        outside.push(object.id);
      }
      if (zone && offZone(object, zone)) {
        offMaterial.push(object.id);
      }
      if (CUTTING.includes(process)) {
        // A living hinge is open lines by its nature.
        if (
          object.kind === "path" &&
          object.generator?.type !== "hinge" &&
          outlineOf(object.d)?.closed === false
        ) {
          open.push(object.id);
        }
        if (box && (box.width < TINY || box.height < TINY)) {
          tiny.push(object.id);
        }
      }
      if (process === "cut" || process === "score") {
        const key = `${process}:${geometryKey(object)}`;
        const first = seen.get(key);
        if (first) {
          duplicates.add(first);
          duplicates.add(object.id);
        } else {
          seen.set(key, object.id);
        }
      }
    }
  }
  add("outside", outside);
  add("off-material", offMaterial);
  add("open-cut", open);
  add("duplicate", [...duplicates]);
  add("tiny", tiny);
  add("text", texts);
  const order: Severity[] = ["error", "warning", "info"];
  return findings.sort(
    (a, b) => order.indexOf(a.severity) - order.indexOf(b.severity),
  );
}
