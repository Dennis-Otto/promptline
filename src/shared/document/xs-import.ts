/**
 * A project of xTool Studio, a file .xs, read into a document of Promptline: each
 * canvas, a tab of xTool Studio, on a plate of its own with its name, and its objects
 * in mm, each where xTool Studio draws it, the paths, lines, rectangles, circles,
 * pictures and the outlines of its texts; a layer for each process with the power,
 * the speed and the passes that the project gives it; its groups, and each component
 * as a group of its parts; and the working area of its machine. What it can't read,
 * it names, such as the models of a canvas in 3D. The reverse of documentXs, as far
 * as xTool Studio writes what Promptline knows. Plain functions, for the main process
 * and the tests.
 */

import { strFromU8, unzipSync } from "fflate";
import { base64Bytes } from "../base64.ts";
import { X1_ORIGIN } from "./bed.ts";
import { C1_PROCESSES, type C1Settings, c1Read } from "./c1-tools.ts";
import { boxOf } from "./check.ts";
import { cupArtboard, X1_ROTARY } from "./cup.ts";
import type { Raster } from "./dither.ts";
import { dataUrlOf, pictureSize } from "./image.ts";
import {
  type Beam,
  DEFAULT_MODULE,
  isModule,
  type Laser,
  type LaserModule,
  laserFields,
  laserKey,
  laserProblem,
} from "./materials.ts";
import {
  type Artboard,
  type Cup,
  type CutMode,
  checkObject,
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
  type Group,
  type Id,
  MAX_PLATES,
  type Matrix,
  PLATE_MACHINES,
  type Process,
  plateCornerOf,
  plateNameOf,
  platesOf,
  type Style,
  tidyPlateName,
} from "./model.ts";
import { newIds } from "./new-ids.ts";
import type { Operation } from "./operations.ts";
import { transformedPath } from "./path-data.ts";
import { plateOf } from "./plate-objects.ts";
import { multiply } from "./transform.ts";
import { variantsOf } from "./variants.ts";
import { evenOdd } from "./winding.ts";
import { readRotary, rotaryUnframe } from "./x1-rotary.ts";
import { type XsMachine, xsMachineFrom } from "./xs.ts";

/**
 * The process of Promptline of each processing type of xTool Studio: those that
 * documentXs writes for the X1, the O1 and the C1, back to what they came from. A
 * print of the C1 is an engraving of Promptline, as documentXs makes it; a print of
 * the O1, of a texture or a relief too, a print, of a bitmap a raster.
 */
export const XS_PROCESSES: Readonly<Record<string, Process>> = {
  VECTOR_CUTTING: "cut",
  VECTOR_ENGRAVING: "score",
  FILL_VECTOR_ENGRAVING: "engrave-vector",
  BITMAP_ENGRAVING: "engrave-raster",
  VECTOR_PRINT: "print-and-cut",
  BITMAP_PRINT: "engrave-raster",
  VECTOR_TEXTURE_PRINT: "print-and-cut",
  VECTOR_RELIEF_PRINT: "print-and-cut",
  BITMAP_TEXTURE_PRINT: "engrave-raster",
  BITMAP_RELIEF_PRINT: "engrave-raster",
  APPAREL_PRINT: "print-and-cut",
  ...C1_PROCESSES,
};

/** How deep the knife of the C1 cuts, as xTool Studio names it: its half cut leaves the backing whole. */
const CUTS: Readonly<Record<string, CutMode>> = {
  halfCut: "kiss",
  fullCut: "through",
};

/** The names of what the import makes, in the language of the window. */
export interface XsNames {
  /** A group without a name of its own, numbered. */
  readonly group: string;
  /** A layer by its process, numbered where two have the same. */
  readonly layer: Readonly<Record<Process, string>>;
}

export const XS_NAMES: XsNames = {
  group: "Group",
  layer: {
    cut: "Cut",
    score: "Score",
    "engrave-vector": "Engrave",
    "engrave-raster": "Engrave picture",
    "print-and-cut": "Print and cut",
    none: "Layer",
  },
};

/** The largest project that Promptline reads, in bytes: 100 MB, its pictures with it. */
export const MAX_XS = 100 * 1024 * 1024;

/** The most that the files of a project unpack to together, in bytes, so that a small file can't fill the memory. */
export const MAX_UNPACKED = 512 * 1024 * 1024;

/** How much of a project is read at most. */
export interface XsLimits {
  /** The bytes that its files unpack to. */
  readonly unpacked: number;
  /** Its displays, the parts of a component each time that one shows them. */
  readonly displays: number;
}

export const XS_LIMITS: XsLimits = {
  unpacked: MAX_UNPACKED,
  displays: 500_000,
};

/** What the canvases of a project share while they are read. */
interface Reading {
  /** The displays that may still come, and how many a project may have. */
  left: number;
  readonly most: number;
  /** The parts of components that lie in files of their own, by the file. */
  readonly parts: Map<string, readonly unknown[]>;
}

/** A project of xTool Studio as a document of Promptline. */
export interface XsRead {
  readonly document: Document;
  /**
   * What it left out, each kind of object once, such as "2 × STAR" or "MODEL_3D", a
   * text by its first line and a component by its name.
   */
  readonly skipped: readonly string[];
}

type Json = Readonly<Record<string, unknown>>;

/** A value as an object of JSON; an empty one for anything else. */
function record(value: unknown): Json {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Json)
    : {};
}

/** A value as a list; an empty one for anything else. */
function list(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

/** A finite number, or the fallback for anything else. */
function number(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

/** A positive number of mm, or undefined. */
function positive(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : undefined;
}

/** A string that isn't empty, or undefined. */
function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

/** The files of the zip; a DocumentError for anything else, and for more than `most` bytes in them. */
function unzipped(bytes: Uint8Array, most: number): Record<string, Uint8Array> {
  let size = 0;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      // Each file unpacks to no more than the size that the zip says of it.
      filter: (file) => {
        size += file.originalSize;
        return size <= most;
      },
    });
  } catch {
    throw new DocumentError(
      "This is no project of xTool Studio: a file .xs is a zip, and this one isn't.",
    );
  }
  if (size > most) {
    throw new DocumentError(
      `This project of xTool Studio would unpack to more than the ${Math.round(most / 1024 / 1024)} MB that Promptline reads.`,
    );
  }
  return files;
}

/** The value of a key of a table, never one that every object has, such as "constructor". */
function own<Value>(
  table: Readonly<Record<string, Value>>,
  key: unknown,
): Value | undefined {
  return Object.hasOwn(table, String(key)) ? table[String(key)] : undefined;
}

/** What a file of JSON of the project holds; undefined where it has none, a DocumentError where it is broken. */
function parsed(files: Record<string, Uint8Array>, name: string): unknown {
  const data = files[name];
  if (!data) {
    return undefined;
  }
  try {
    return JSON.parse(strFromU8(data));
  } catch {
    throw new DocumentError(
      `The project of xTool Studio has a broken file ${name}.`,
    );
  }
}

/** A file of JSON of the project as an object; null where it has none, a DocumentError where it is broken. */
function read(files: Record<string, Uint8Array>, name: string): Json | null {
  const value = parsed(files, name);
  return value === undefined ? null : record(value);
}

/** The bytes of a picture of a data URL in base64; null for anything else. */
export function pictureBytes(url: unknown): Uint8Array | null {
  const data = /^data:image\/[^;,]+;base64,(.*)$/s.exec(String(url))?.[1];
  if (data === undefined) {
    return null;
  }
  try {
    return base64Bytes(data);
  } catch {
    return null;
  }
}

/** The displays that make up a component, and the file that they come from where they lie in one. */
interface Parts {
  readonly displays: readonly unknown[];
  readonly file?: string;
}

/**
 * The displays that make up a component of xTool Studio, from one of its fields, such
 * as childrenJSON: its own, or those in the file that the field …Ref names, where
 * xTool Studio keeps a long list apart, read once for all the components that name it;
 * none from a file that the component itself lies in, which would never end.
 */
function partsOf(
  files: Record<string, Uint8Array>,
  component: Json,
  field: "childrenJSON" | "flattenDisplayJSON",
  within: readonly string[],
  kept: Map<string, readonly unknown[]>,
): Parts {
  const displays = list(component[field]);
  if (displays.length > 0) {
    return { displays };
  }
  const file = String(component[`${field}Ref`]);
  if (within.includes(file)) {
    return { displays: [] };
  }
  const read = kept.get(file) ?? list(parsed(files, file));
  kept.set(file, read);
  return { displays: read, file };
}

/** A display of a canvas in 3D, such as a model, which a drawing in the plane can't hold. */
const IN_3D = /_3D$/;

/**
 * Where a display of xTool Studio lies: its transform, or the one that its place, its
 * turn in degrees, its scale and its skew make, as xTool Studio's canvas composes it.
 */
export function xsMatrix(display: Json): Matrix {
  const given = display.transform;
  if (
    Array.isArray(given) &&
    given.length === 6 &&
    given.every((each) => typeof each === "number" && Number.isFinite(each))
  ) {
    return given as unknown as Matrix;
  }
  const turn = (number(display.angle) * Math.PI) / 180;
  const scale = record(display.scale);
  const skew = record(display.skew);
  const [sx, sy] = [number(scale.x, 1), number(scale.y, 1)];
  const [kx, ky] = [number(skew.x), number(skew.y)];
  return [
    Math.cos(turn + ky) * sx,
    Math.sin(turn + ky) * sx,
    -Math.sin(turn - kx) * sy,
    Math.cos(turn - kx) * sy,
    number(display.offsetX),
    number(display.offsetY),
  ];
}

const apply = ([a, b, c, d, e, f]: Matrix, x: number, y: number) =>
  [a * x + c * y + e, b * x + d * y + f] as const;

/**
 * A matrix taken apart into its turn, which a shape of Promptline keeps in its
 * transform, and the lengths of its axes, which go into its size; null for a skewed
 * one, which only a path keeps.
 */
function turnOf([a, b, c, d, e, f]: Matrix): {
  transform: Matrix;
  kx: number;
  ky: number;
} | null {
  const [kx, ky] = [Math.hypot(a, b), Math.hypot(c, d)];
  if (kx === 0 || ky === 0 || Math.abs(a * c + b * d) > 1e-6 * kx * ky) {
    return null;
  }
  return { transform: [a / kx, b / kx, c / ky, d / ky, e, f], kx, ky };
}

/** A colour of xTool Studio as #rrggbb, black where it is none. */
function colorOf(value: unknown): string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)
    ? value.toLowerCase()
    : "#000000";
}

/** The path data of the points of a polygon, as numbers in a row or as points. */
function pointsData(points: readonly unknown[], closed: boolean): string {
  const pairs: [number, number][] = [];
  if (points.every((each) => typeof each === "number")) {
    for (let at = 0; at + 1 < points.length; at += 2) {
      pairs.push([points[at] as number, points[at + 1] as number]);
    }
  } else {
    for (const each of points) {
      const point = record(each);
      pairs.push([number(point.x), number(point.y)]);
    }
  }
  return pairs.length < 2
    ? ""
    : `M${pairs.map(([x, y]) => `${x} ${y}`).join(" L")}${closed ? " Z" : ""}`;
}

/** What the project says of a display: how it is processed and with which values. */
interface Setting {
  readonly type: string | undefined;
  readonly values: Json;
}

/** The settings of the displays of a canvas, by their ids, from the device's bindings. */
function settingsOf(
  files: Record<string, Uint8Array>,
  device: Json,
  canvasId: string,
): { settings: Map<string, Setting>; ignored: Set<string> } {
  const processing = record(record(device.processing)[canvasId]);
  const modes = record(processing.modes);
  const mode = record(
    modes[String(processing.activeMode)] ?? Object.values(modes)[0],
  );
  // The profiles are in a file of their own, or in the mode in older projects.
  const profiles = {
    ...record(mode.profiles),
    ...record(read(files, "profiles.json")?.profiles),
  };
  const patches = record(mode.patches);
  const settings = new Map<string, Setting>();
  for (const each of list(mode.bindings)) {
    const binding = record(each);
    const profile = record(profiles[String(binding.baseProfileId)]);
    let type = text(profile.processingType);
    let values: Json = record(profile.values);
    // The patches of a binding, such as the values of a material, come on top.
    for (const id of list(binding.patchIds)) {
      const overrides = record(record(patches[String(id)]).overrides);
      values = { ...values, ...overrides };
      type = text(overrides.processingType) ?? type;
    }
    for (const id of list(binding.displayIds)) {
      settings.set(String(id), { type, values });
    }
  }
  return {
    settings,
    ignored: new Set(list(mode.ignoredDisplayIds).map(String)),
  };
}

/**
 * The values of a laser in a profile, or none: where the profile isn't one of a
 * laser, its values are wrong, or they are those that xTool Studio gives every new
 * object, 1 % at 20 mm/s once, which say nothing of the material.
 */
function laserOf(
  values: Json,
  process: Process,
  module: LaserModule,
): Laser | undefined {
  const laser = {
    power: number(values.power, Number.NaN),
    speed: number(values.speed, Number.NaN),
    passes: number(values.repeat, 1),
  };
  const head = values.processHead;
  const placeholder =
    laser.power === 1 && laser.speed === 20 && laser.passes === 1;
  if (
    !(head === undefined || head === "LASER") ||
    placeholder ||
    laserProblem(laser) !== null
  ) {
    return undefined;
  }
  // What the module engraves by, as xTool Studio shows it, each where it is right.
  const beams: Record<string, Beam> = {
    fourAxis: "swing",
    vertical: "vertical",
  };
  const beam = own(beams, values.galvoLightMode);
  const fields = laserFields(process, module, beam);
  const more = {
    lines: values.density,
    dpi: values.dpi,
    dot: values.dotDuration,
    beam,
  };
  const kept = Object.entries(more).filter(
    ([key, value]) =>
      fields.includes(key as keyof typeof more) &&
      value !== undefined &&
      laserProblem({ ...laser, [key]: value }) === null,
  );
  return { ...laser, ...Object.fromEntries(kept) };
}

/** The processing types of the O1 that stand high by a texture or a relief, which a print of Promptline doesn't. */
const HIGH_PRINT = /_(?:TEXTURE|RELIEF)_PRINT$/;

/**
 * What a print of the O1 is besides colour on white, which a document doesn't take over
 * from a project of xTool Studio, in words for the list of what was left out: its inks,
 * such as varnish alone, whether they stand raised, and its texture or relief. Opened in
 * xTool Studio again, the object would print as colour on white.
 */
function inksLeft(type: string, values: Json): string[] {
  const inks = text(values.inkMode);
  return HIGH_PRINT.test(type)
    ? [type]
    : [
        ...(inks && inks !== "WC" ? [`INK "${inks}"`] : []),
        ...(values.isRaised === true ? ["RAISED INK"] : []),
      ];
}

/**
 * What xTool Studio changes in a picture before it engraves or prints it, which Promptline
 * takes over as the picture came: its greys swapped, or made lighter, harder or fewer.
 */
function changesLeft(display: Json): string[] {
  const [low, high] = list(display.grayValue);
  const greys =
    low !== undefined && (number(low) > 0 || number(high, 255) < 255);
  return [
    ...(display.colorInverted === true ? ["BITMAP INVERTED"] : []),
    ...(number(display.brightness) !== 0 ||
    number(display.contrast) !== 0 ||
    greys
      ? ["BITMAP ADJUSTED"]
      : []),
  ];
}

/**
 * How Promptline keeps that xTool Studio engraves a picture in greys, or dot by dot as it
 * is, rather than in its own dots: as an engraving of Promptline of the same picture, which
 * goes back to xTool Studio the same way.
 */
const RASTERS: Readonly<Record<string, Raster>> = {
  grayscale: { mode: "grey" },
  passthrough: { mode: "threshold" },
};

/** An object of any kind without its id, which it gets with its place in a document. */
type Unplaced = DrawObject extends infer Each
  ? Each extends DrawObject
    ? Omit<Each, "id">
    : never
  : never;

/** The processing types that print a shape in the colours of its paints, not in that of its layer. */
const PRINTED: ReadonlySet<string> = new Set([
  "VECTOR_PRINT",
  "VECTOR_TEXTURE_PRINT",
  "VECTOR_RELIEF_PRINT",
  "APPAREL_PRINT",
  "INK_PRINT",
]);

/** The colour of a paint of xTool Studio, a number, as #rrggbb; undefined for a paint that isn't one colour. */
function inkOf({ paintType, color }: Json): string | undefined {
  return (paintType === undefined || paintType === "color") &&
    typeof color === "number" &&
    Number.isInteger(color) &&
    color >= 0 &&
    color <= 0xffffff
    ? `#${color.toString(16).padStart(6, "0")}`
    : undefined;
}

/** The widest line that is taken from a project, in mm. */
const WIDEST_LINE = 100;

/** The style of a shape that is printed: the colour of its fill, or that of its line and how wide it is. */
function printedStyle(style: Style, display: Json): Style {
  if (style.fill !== null) {
    return { ...style, fill: inkOf(record(display.fill)) ?? style.fill };
  }
  const stroke = record(display.stroke);
  const width = positive(stroke.width) ?? style.strokeWidth;
  return {
    fill: null,
    stroke: inkOf(stroke) ?? style.stroke,
    strokeWidth: Math.min(width, WIDEST_LINE),
  };
}

/** Whether an object read is one that a document takes, its numbers within reach. */
function valid(object: Unplaced): boolean {
  try {
    checkObject({ ...object, id: "read" } as DrawObject);
    return true;
  } catch {
    return false;
  }
}

/** An object read from a display, before it has its id and its layer. */
interface Read {
  readonly object: Unplaced;
  readonly process: Process;
  readonly laser: Laser | undefined;
  /** The module of the X1 that runs it where the project names another than the CO2. */
  readonly module: LaserModule | undefined;
  /** How deep the fine-point blade of the C1 cuts it, where the project says it. */
  readonly cutMode: CutMode | undefined;
  /** The tool of the C1 that runs it and its values, where they aren't those of the process. */
  readonly c1: C1Settings | undefined;
  /** The group of xTool Studio, or the component, that it belongs to, by its key. */
  readonly tag: string | undefined;
  /** Whether it is hidden in xTool Studio, alone or with its layer. */
  readonly hidden: boolean;
}

/**
 * What the parts of a component of xTool Studio take over from it: where they lie,
 * relative to it, its group, the settings of its id and the layer of the outermost
 * component, which xTool Studio processes them on.
 */
interface Holder {
  /** The matrix that places the parts on the canvas; none at the top of the canvas. */
  readonly frame?: Matrix | undefined;
  /** The key of the group that the parts go into. */
  readonly group?: string;
  /** The ids of the components around a part, the innermost first. */
  readonly ids: readonly string[];
  /** The files that the parts of the components around it come from. */
  readonly files: readonly string[];
  /** Whether a component around it is hidden. */
  readonly hidden: boolean;
  /** The outermost component. */
  readonly over?: Json;
}

/**
 * Reads a project of xTool Studio, each canvas onto a plate of its own, into a
 * document of Promptline; a DocumentError for a file that is none.
 */
export function readXs(
  bytes: Uint8Array,
  names: XsNames = XS_NAMES,
  limits: XsLimits = XS_LIMITS,
): XsRead {
  return readXsFiles(unzipped(bytes, limits.unpacked), names, limits);
}

/**
 * The paths that xTool Studio keeps apart from their displays, the long ones, by their
 * hashes, from the buckets of its folder vectors.
 */
function vectorsOf(files: Record<string, Uint8Array>): Map<string, string> {
  const vectors = new Map<string, string>();
  for (const name of Object.keys(files)) {
    if (/^vectors\/[^/]+\/data-\d+\.json$/.test(name)) {
      for (const [hash, d] of Object.entries(
        record(read(files, name)?.entries),
      )) {
        if (typeof d === "string") {
          vectors.set(hash, d);
        }
      }
    }
  }
  return vectors;
}

/** The file of a display chunk of a canvas, with the id of its canvas and its number. */
const CHUNK = /^canvases\/([^/]+)\/displays-(\d+)\.json$/;

/**
 * The ids of the canvases of a project that hold displays, in the order of the tabs of
 * xTool Studio, as the project lists them, then any other in the order of the files.
 */
function canvasIds(files: Record<string, Uint8Array>, project: Json): string[] {
  const found = [
    ...new Set(
      Object.keys(files).flatMap((name) => {
        const id = CHUNK.exec(name)?.[1];
        return id === undefined ? [] : [id];
      }),
    ),
  ];
  const listed = list(record(project.modules).canvases).map(String);
  return [
    ...new Set([
      ...listed.filter((id) => found.includes(id)),
      ...found.filter((id) => !listed.includes(id)),
    ]),
  ];
}

/**
 * The name of a canvas as the name of its plate: the title that the user gave it;
 * none for the title that xTool Studio gives a new canvas, such as {panel}2, which
 * the number of the plate says as well.
 */
function canvasName(canvas: Json): string {
  const title = typeof canvas.title === "string" ? canvas.title : "";
  return /^\s*\{panel\}\s*\d*\s*$/i.test(title) ? "" : tidyPlateName(title);
}

/** How what is left out names a canvas that no plate took: by its name, where it has one. */
function canvasWords(name: string): string {
  return name ? `CANVAS "${name}"` : "CANVAS";
}

/** What was left out, each kind once, with its count where it is more than one. */
function counted(kinds: readonly string[]): string[] {
  const counts = new Map<string, number>();
  for (const kind of kinds) {
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  return [...counts].map(([kind, count]) =>
    count > 1 ? `${count} × ${kind}` : kind,
  );
}

/** A canvas of a project read: the objects of its displays, before their ids and layers. */
interface CanvasRead {
  readonly reads: readonly Read[];
  readonly skipped: readonly string[];
  /** The name of each group by its tag, which begins with the plate of the canvas. */
  readonly groupNames: ReadonlyMap<string, string | undefined>;
  /** The machine of its mode, such as the O1 on its small board. */
  readonly machine: XsMachine | undefined;
  /** The data of its mode, with the frame round a cup on the O1. */
  readonly data: Json;
  /** The cup on the X1's rotary attachment; none elsewhere. */
  readonly cup: Cup | undefined;
}

/**
 * Reads the files of a project of xTool Studio, as its zip holds them, into a document
 * of Promptline, each canvas that brings objects onto a plate of its own, in the order
 * of the tabs of xTool Studio and named as the canvas is; a DocumentError for a
 * project that is none.
 */
export function readXsFiles(
  files: Record<string, Uint8Array>,
  names: XsNames = XS_NAMES,
  { displays: most }: XsLimits = XS_LIMITS,
): XsRead {
  const reading: Reading = { left: most, most, parts: new Map() };
  const project = read(files, "project.json") ?? {};
  const ids = canvasIds(files, project);
  if (ids.length === 0) {
    throw new DocumentError(
      "This is no project of xTool Studio that Promptline reads: it has no canvas.",
    );
  }
  // The machine of the project, by its device.
  const deviceName =
    `devices/device-${String(project.activeDeviceId)}.json` in files
      ? `devices/device-${String(project.activeDeviceId)}.json`
      : Object.keys(files).find((name) =>
          /^devices\/device-.+\.json$/.test(name),
        );
  const device = (deviceName && read(files, deviceName)) || {};
  const vectors = vectorsOf(files);
  const plates: (CanvasRead & { name: string })[] = [];
  let skipped: readonly string[] = [];
  for (const canvasId of ids) {
    const canvas = read(files, `canvases/${canvasId}.json`) ?? {};
    const name = canvasName(canvas);
    const made = readCanvas(
      files,
      canvasId,
      canvas,
      device,
      vectors,
      plates.length,
      reading,
    );
    const taken = made.reads.length > 0;
    if (taken && plates.length === MAX_PLATES) {
      skipped = [...skipped, canvasWords(name)];
      continue;
    }
    skipped = [...skipped, ...made.skipped];
    // A canvas without objects that Promptline reads takes no plate.
    if (taken) {
      plates.push({ ...made, name });
    }
  }
  return {
    document: documentOf(plates, names),
    skipped: counted(skipped),
  };
}

/**
 * Reads a canvas of a project of xTool Studio, the objects of its displays where xTool
 * Studio draws them on it, each with its process and the values of its laser; the tags
 * of its groups begin with `plate`, so that those of two canvases stay apart.
 */
function readCanvas(
  files: Record<string, Uint8Array>,
  canvasId: string,
  canvas: Json,
  device: Json,
  vectors: ReadonlyMap<string, string>,
  plate: number,
  reading: Reading,
): CanvasRead {
  // A display whose path xTool Studio keeps apart gets it back, and so do those in it.
  const whole = (display: Json): Json => {
    const d = vectors.get(String(record(display.vectorRef).vectorHash));
    return {
      ...display,
      ...(d === undefined ? {} : { dPath: d }),
      children: list(display.children).map((child) => whole(record(child))),
    };
  };
  const displays = Object.keys(files)
    .map((name) => ({ name, match: CHUNK.exec(name) }))
    .filter((each) => each.match?.[1] === canvasId)
    .sort((one, two) => Number(one.match?.[2]) - Number(two.match?.[2]))
    .flatMap((each) => list(read(files, each.name)?.displays))
    .map(record)
    .map(whole)
    .map((display, at) => ({ display, at }))
    .sort(
      (one, two) =>
        number(one.display.zOrder, one.at) -
          number(two.display.zOrder, two.at) || one.at - two.at,
    )
    .map(({ display }) => display);
  // The mode of the canvas, which says the board of the O1 or its rotary attachment.
  const processing = record(record(device.processing)[canvasId]);
  const data = record(
    record(record(processing.modes)[String(processing.activeMode)]).data,
  );
  const machine = xsMachineFrom(device, processing.activeMode, data);
  const { settings, ignored } = settingsOf(files, device, canvasId);
  // The cup on the X1's rotary attachment, where the canvas is of one.
  const cup =
    machine?.machine === X1_ROTARY
      ? readRotary(processing.activeMode, data)
      : undefined;
  // From xTool Studio's canvas to the artboard: that of the X1 begins where its overview
  // camera's frame does, and turned as it holds a cup.
  const [ox, oy] = machine?.machine === "x1" ? X1_ORIGIN : [0, 0];
  const back: Matrix = cup ? rotaryUnframe(cup) : [1, 0, 0, 1, -ox, -oy];
  // Where a display lies on the canvas of xTool Studio, a part of a component by its frame.
  const onCanvas = (display: Json, frame: Matrix | undefined): Matrix =>
    frame ? multiply(frame, xsMatrix(display)) : xsMatrix(display);
  const placed = (display: Json, frame: Matrix | undefined): Matrix =>
    multiply(back, onCanvas(display, frame));
  // The groups of xTool Studio by their tags, and the components, each with its name.
  const groupNames = new Map(
    Object.entries(record(canvas.groupData)).map(([tag, data]) => [
      tag,
      text(record(data).groupName),
    ]),
  );
  const groups = new Set(groupNames.keys());
  // Whether xTool Studio hides a display, or the layer of its colour; that of a part is
  // the layer of its component.
  const layers = record(canvas.layerData);
  const hides = (display: Json, part: boolean) =>
    display.visible === false ||
    display.visibleState === false ||
    (!part &&
      [display.layerTag, display.layerColor].some(
        (color) => record(own(layers, color)).visible === false,
      ));
  const reads: Read[] = [];
  const skipped: string[] = [];
  const take = (display: Json, holder: Holder) => {
    reading.left -= 1;
    if (reading.left < 0) {
      throw new DocumentError(
        `This project of xTool Studio has more than the ${reading.most} objects that Promptline reads.`,
      );
    }
    const kind = String(display.type);
    const hidden = holder.hidden || hides(display, holder.over !== undefined);
    // The outermost group, as its tags go from the inside out; a part that of its component.
    const tag =
      holder.group ??
      [
        ...list(display.groupTags).map(String).reverse(),
        String(display.groupTag),
      ].find((each) => groups.has(each));
    if (kind === "COMPONENT") {
      // Its parts, relative to it, or as they lie where it is relative to the same.
      const from = (field: "childrenJSON" | "flattenDisplayJSON") =>
        partsOf(files, display, field, holder.files, reading.parts);
      const relative = from("childrenJSON");
      const placedSo = relative.displays.length > 0;
      const parts = placedSo ? relative : from("flattenDisplayJSON");
      if (parts.displays.length > 0) {
        const group = tag ?? `COMPONENT ${groupNames.size + 1}`;
        if (!tag) {
          groupNames.set(group, text(display.name));
        }
        const inner: Holder = {
          frame: placedSo ? onCanvas(display, holder.frame) : holder.frame,
          group,
          ids: [String(display.id), ...holder.ids],
          files: parts.file ? [parts.file, ...holder.files] : holder.files,
          hidden,
          over: holder.over ?? display,
        };
        for (const part of parts.displays) {
          take(whole(record(part)), inner);
        }
        return;
      }
    }
    if (IN_3D.test(kind)) {
      skipped.push(kind);
      return;
    }
    const matrix = placed(display, holder.frame);
    const over = holder.over;
    let shown = display;
    if (over) {
      // xTool Studio gives the size of a part in the scale of its component, which
      // processes it on its layer, its data on top of the part's own.
      const [a, b, c, d] = matrix;
      const [oa, ob, oc, od] = xsMatrix(display);
      shown = {
        processingType: over.processingType,
        ...display,
        width: (number(display.width) * Math.hypot(a, b)) / Math.hypot(oa, ob),
        height:
          (number(display.height) * Math.hypot(c, d)) / Math.hypot(oc, od),
        layerColor: over.layerColor ?? display.layerColor,
        customData: {
          ...record(display.customData),
          ...record(over.customData),
        },
      };
    }
    const made = objectOf(shown, matrix, files, (each) =>
      placed(each, holder.frame),
    );
    if (made === "children") {
      for (const child of list(display.children)) {
        take(record(child), { ...holder, hidden });
      }
      return;
    }
    if (!(made && valid(made))) {
      const words =
        kind === "TEXT"
          ? text(display.text)
          : kind === "COMPONENT"
            ? text(display.name)
            : undefined;
      skipped.push(words ? `${kind} "${words.split("\n")[0]}"` : kind);
      return;
    }
    const id = String(display.id);
    // The settings of a part, or else those of the components around it.
    const ids = [id, ...holder.ids];
    const setting = ids
      .map((each) => settings.get(each))
      .find((each) => each !== undefined);
    const type =
      text(record(shown.customData).processingType) ??
      setting?.type ??
      text(shown.processingType) ??
      "";
    const values = setting?.values ?? {};
    let process: Process = ids.some((each) => ignored.has(each))
      ? "none"
      : (own(XS_PROCESSES, type) ?? "none");
    // A picture is engraved in raster wherever it is engraved.
    if (made.kind === "image" && process === "engrave-vector") {
      process = "engrave-raster";
    }
    if (process !== "none") {
      skipped.push(...inksLeft(type, values));
    }
    let object: Unplaced = made;
    if (made.kind !== "image" && PRINTED.has(type)) {
      object = { ...made, style: printedStyle(made.style, display) };
    } else if (made.kind === "image" && process !== "none") {
      skipped.push(...changesLeft(display));
      const raster = own(RASTERS, values.bitmapMode);
      if (type === "BITMAP_ENGRAVING" && raster) {
        object = { ...made, raster, original: made.src };
      }
    }
    const module = isModule(values.laser) ? values.laser : DEFAULT_MODULE;
    reads.push({
      object,
      process,
      laser: process === "none" ? undefined : laserOf(values, process, module),
      module:
        process !== "none" && module !== DEFAULT_MODULE ? module : undefined,
      cutMode:
        process === "cut" && type === "DQ_FINE_CUT"
          ? own(CUTS, values.cutMode)
          : undefined,
      c1: process === "none" ? undefined : c1Read(type, values),
      tag,
      hidden,
    });
  };
  for (const display of displays) {
    take(display, { ids: [], files: [], hidden: false });
  }
  return {
    reads: reads.map((each) =>
      each.tag === undefined ? each : { ...each, tag: `${plate} ${each.tag}` },
    ),
    skipped,
    groupNames: new Map(
      [...groupNames].map(([tag, name]) => [`${plate} ${tag}`, name]),
    ),
    machine,
    data,
    cup,
  };
}

/**
 * The object of Promptline that a display becomes, without its id: a path, a
 * rectangle, an ellipse or a picture, at `matrix`, the letters of a text each where
 * `placed` puts it; "children" for a display that only holds others, null for one that
 * it can't read.
 */
function objectOf(
  display: Json,
  matrix: Matrix,
  files: Record<string, Uint8Array>,
  placed: (display: Json) => Matrix,
): Unplaced | "children" | null {
  const kind = String(display.type);
  const color = colorOf(display.layerColor);
  const filled =
    display.isFill === true || record(display.fill).visible === true;
  const style: Style = filled
    ? { fill: color, stroke: null, strokeWidth: 0 }
    : { fill: null, stroke: color, strokeWidth: 0.1 };
  const base = {
    name: text(display.name) ?? "",
    transform: [1, 0, 0, 1, 0, 0] as Matrix,
    style,
    process: null,
  };
  const path = (d: string | null) =>
    d ? { ...base, kind: "path" as const, d } : null;
  const turn = turnOf(matrix);
  const [width, height] = [number(display.width), number(display.height)];
  if (kind === "TEXT") {
    // The outline of each letter, which xTool Studio keeps with the text.
    const letters = list(display.charJSONs)
      .map(record)
      .map((letter) =>
        text(letter.dPath)
          ? transformedPath(String(letter.dPath), placed(letter))
          : null,
      )
      .filter((each): each is string => Boolean(each));
    return letters.length > 0
      ? {
          ...base,
          name:
            base.name || ((text(display.text) ?? "").split("\n")[0] as string),
          kind: "path",
          d: letters.join(" "),
        }
      : null;
  }
  if (kind === "BITMAP") {
    // From its file, or from its data, as the parts of a component keep it.
    const bytes =
      files[String(display.resourcePath)] ?? pictureBytes(display.base64);
    const size = bytes ? pictureSize(bytes) : null;
    const [a, b, c, d, e, f] = matrix;
    const [kx, ky] = [Math.hypot(a, b), Math.hypot(c, d)];
    if (!(bytes && size && kx > 0 && ky > 0)) {
      return null;
    }
    return {
      ...base,
      kind: "image",
      transform: [a / kx, b / kx, c / ky, d / ky, e, f],
      style: { fill: null, stroke: null, strokeWidth: 0 },
      width: size.width * kx,
      height: size.height * ky,
      src: dataUrlOf(bytes, `image/${size.type}`),
    };
  }
  if (text(display.dPath)) {
    const d = transformedPath(String(display.dPath), matrix);
    // A path that xTool Studio fills by even and odd keeps its holes open here too.
    return path(d && display.fillRule === "evenodd" ? evenOdd(d) : d);
  }
  if (list(display.points).length > 0) {
    return path(
      transformedPath(
        pointsData(list(display.points), display.isClosePath !== false),
        matrix,
      ) || null,
    );
  }
  if (list(display.children).length > 0) {
    return "children";
  }
  if (kind === "LINE") {
    const end = record(display.endPoint);
    const [x0, y0] = apply(matrix, 0, 0);
    const [x1, y1] = apply(matrix, number(end.x), number(end.y));
    return path(`M${x0} ${y0} L${x1} ${y1}`);
  }
  if ((kind === "RECT" || kind === "CIRCLE") && width > 0 && height > 0) {
    if (!turn) {
      // A skewed one, as a path of its corners or its curve.
      const [w, h] = [
        width / Math.hypot(matrix[0], matrix[1]),
        height / Math.hypot(matrix[2], matrix[3]),
      ];
      const local =
        kind === "RECT"
          ? `M0 0 H${w} V${h} H0 Z`
          : `M0 ${h / 2} A${w / 2} ${h / 2} 0 1 0 ${w} ${h / 2} A${w / 2} ${h / 2} 0 1 0 0 ${h / 2} Z`;
      return path(transformedPath(local, matrix));
    }
    if (kind === "RECT") {
      return {
        ...base,
        kind: "rect",
        transform: turn.transform,
        width,
        height,
        cornerRadius: Math.min(
          Math.max(0, number(display.radius)),
          width / 2,
          height / 2,
        ),
      };
    }
    // A circle or an ellipse fills its box, and Promptline's has its centre at 0, 0.
    const [cx, cy] = apply(matrix, width / turn.kx / 2, height / turn.ky / 2);
    const [a, b, c, d] = turn.transform;
    return {
      ...base,
      kind: "ellipse",
      transform: [a, b, c, d, cx, cy],
      radiusX: width / 2,
      radiusY: height / 2,
    };
  }
  return null;
}

/**
 * The document of the canvases read, each on a plate of its own with its name: a layer
 * for each process with its values, from the bottom up in the order that the objects
 * come; the groups; the artboard of the machine of the first canvas, or one around the
 * objects of them all, and the machine of each other canvas made on another machine
 * than that, such as the O1 on its small board.
 */
function documentOf(
  plates: readonly (CanvasRead & { name: string })[],
  names: XsNames,
): Document {
  const first = plates[0];
  const machine = first?.machine;
  // The name of each group by its key, where it has one.
  const groupNames = new Map(plates.flatMap((each) => [...each.groupNames]));
  const plateOfRead = new Map<Read, number>();
  plates.forEach((each, at) => {
    for (const one of each.reads) {
      plateOfRead.set(one, at);
    }
  });
  const reads = plates.flatMap((each) => each.reads);
  const objects: Record<Id, DrawObject> = {};
  const objectPlates = new Map<Id, number>();
  const layers: {
    key: string;
    process: Process;
    laser?: Laser;
    module?: LaserModule;
    cutMode?: CutMode;
    c1?: C1Settings;
    hidden: boolean;
    objects: Id[];
  }[] = [];
  const groupIds = new Map<string, Id>();
  const groups: Record<Id, Group> = {};
  const counts = new Map<string, number>();
  const next = (prefix: string) => {
    const count = (counts.get(prefix) ?? 0) + 1;
    counts.set(prefix, count);
    return `${prefix}-${count}`;
  };
  for (const each of reads) {
    const { object, process, laser, module, cutMode, c1, tag, hidden } = each;
    // A kiss cut and a cut through the backing are layers of their own, as are two tools,
    // and what is hidden, so that it stays so and no machine makes it unseen.
    const key = `${process} ${laserKey(laser)} ${module ?? ""} ${cutMode ?? ""} ${c1 ? JSON.stringify(c1) : ""} ${hidden}`;
    let layer = layers.find((each) => each.key === key);
    if (!layer) {
      layer = {
        key,
        process,
        hidden,
        objects: [],
        ...(laser ? { laser } : {}),
        ...(module ? { module } : {}),
        ...(cutMode ? { cutMode } : {}),
        ...(c1 ? { c1 } : {}),
      };
      layers.push(layer);
    }
    const id = next(object.kind);
    let group: Id | undefined;
    if (tag) {
      group = groupIds.get(tag);
      if (!group) {
        group = next("group");
        groupIds.set(tag, group);
        groups[group] = {
          id: group,
          name: groupNames.get(tag) ?? `${names.group} ${groupIds.size}`,
        };
      }
    }
    objects[id] = {
      ...object,
      id,
      name: object.name || id,
      ...(group ? { group } : {}),
    } as DrawObject;
    objectPlates.set(id, plateOfRead.get(each) as number);
    layer.objects.push(id);
  }
  // Each process by its name, numbered where several layers have it.
  const named = new Map<Process, number>();
  const documentLayers = layers.map((layer, at) => {
    const many = layers.filter((each) => each.process === layer.process).length;
    const count = (named.get(layer.process) ?? 0) + 1;
    named.set(layer.process, count);
    return {
      id: `layer-${at + 1}`,
      name:
        many > 1
          ? `${names.layer[layer.process]} ${count}`
          : names.layer[layer.process],
      visible: !layer.hidden,
      locked: false,
      process: layer.process,
      ...(layer.laser ? { laser: layer.laser } : {}),
      ...(layer.module ? { module: layer.module } : {}),
      ...(layer.cutMode ? { cutMode: layer.cutMode } : {}),
      ...(layer.c1 ? { c1: layer.c1 } : {}),
      objects: layer.objects,
    };
  });
  // The data of the mode of the first canvas, with the frame round a cup.
  const frame = first?.data ?? {};
  let artboard: Artboard;
  if (first?.cup) {
    // As long as the machine starts with, or as the design reaches along the cup.
    artboard = cupArtboard(
      first.cup,
      Math.max((machine as XsMachine).height, reachOf(objects).height),
      X1_ROTARY,
    );
  } else if (machine) {
    // Round a cup, the frame that xTool Studio measured it as.
    artboard = {
      width: (machine.rotary && positive(frame.frameWidth)) || machine.width,
      height: (machine.rotary && positive(frame.frameHeight)) || machine.height,
      machine: machine.machine,
    };
  } else {
    // An artboard from 0, 0 around every object, at least 10 mm.
    const { width, height } = reachOf(objects);
    artboard = { width: Math.max(10, width), height: Math.max(10, height) };
  }
  const empty = createDocument(artboard);
  // Each canvas after the first on a machine of its own where its mode names another
  // that a plate can be made on, such as the O1 on its small board.
  const machines = plates.map((each, at) =>
    at > 0 &&
    each.machine &&
    each.machine.machine !== artboard.machine &&
    (PLATE_MACHINES as readonly string[]).includes(each.machine.machine)
      ? each.machine.machine
      : "",
  );
  const plateNames = plates.map((each) => each.name);
  const shell: Document = {
    ...empty,
    ...(plates.length > 1 ? { plates: plates.length } : {}),
    ...(plateNames.some(Boolean) ? { plateNames: trimmed(plateNames) } : {}),
    ...(machines.some(Boolean) ? { plateMachines: trimmed(machines) } : {}),
  };
  // Each object from the corner of the canvas to that of its plate.
  for (const [id, at] of objectPlates) {
    const [dx, dy] = plateCornerOf(shell, at);
    if (dx !== 0 || dy !== 0) {
      const object = objects[id] as DrawObject;
      const [a, b, c, d, e, f] = object.transform;
      objects[id] = {
        ...object,
        transform: [a, b, c, d, moved(e, dx), moved(f, dy)],
      };
    }
  }
  return {
    ...shell,
    layers: documentLayers.length > 0 ? documentLayers : empty.layers,
    objects,
    ...(Object.keys(groups).length > 0 ? { groups } : {}),
  };
}

/**
 * How far objects reach to the right and down from 0, 0, in whole mm, one after the other:
 * handed to Math.max all at once, those of a large project overflow the stack.
 */
function reachOf(objects: Readonly<Record<Id, DrawObject>>): {
  width: number;
  height: number;
} {
  let [width, height] = [0, 0];
  for (const object of Object.values(objects)) {
    const box = boxOf(object);
    if (box) {
      width = Math.max(width, Math.ceil(box.x + box.width));
      height = Math.max(height, Math.ceil(box.y + box.height));
    }
  }
  return { width, height };
}

/** A list of the plates without the "" after the last that has a value, as a document keeps it. */
function trimmed(values: readonly string[]): string[] {
  const kept = [...values];
  while (kept.at(-1) === "") {
    kept.pop();
  }
  return kept;
}

/** A length moved by a distance, without the noise of adding. */
function moved(at: number, by: number): number {
  return Math.round((at + by) * 10_000) / 10_000 + 0;
}

/** A plate that a canvas of a project came onto. */
export interface XsPlate {
  /** The plate, counted from 1. */
  readonly plate: number;
  /** The name of the canvas; "" for one without. */
  readonly canvas: string;
  /** How many objects came onto it. */
  readonly objects: number;
}

/** The step of an import of a project of xTool Studio into a document. */
export interface XsImport {
  readonly label: string;
  readonly operations: Operation[];
  /** The ids of the new layers. */
  readonly layers: Id[];
  /** The plates that the canvases came onto. */
  readonly plates: XsPlate[];
  /** The canvases that no plate took, as what was left out names them. */
  readonly left: string[];
}

/**
 * The step that puts the layers, the groups and the objects of a project read into
 * another document, each with an id of its own, the layers on top, named after the
 * project where it has several; into a document without objects, the project takes
 * its place with its artboard and its plates, as opening it does. Into a drawing, the
 * first canvas comes onto the first plate and each further one onto a new plate after
 * the last, with its name, as far as MAX_PLATES goes and none beside variants, whose
 * drafts lie where the plates would.
 */
export function xsImportEdit(
  target: Document,
  project: Document,
  title: string,
): XsImport {
  const empty = Object.keys(target.objects).length === 0;
  const count = platesOf(project);
  const before = platesOf(target);
  const room = empty
    ? count
    : variantsOf(target).length > 0
      ? 1
      : 1 + MAX_PLATES - before;
  // The plate of the drawing that each plate of the project comes onto, counted from 0,
  // and how far its objects move to get there.
  const onto = (at: number) => (empty || at === 0 ? at : before + at - 1);
  const shift = (at: number): readonly [number, number] => {
    if (empty) {
      return [0, 0];
    }
    const [x, y] = plateCornerOf(target, onto(at));
    const [px, py] = plateCornerOf(project, at);
    return [x - px, y - py];
  };
  const plateOfObject = new Map(
    project.layers
      .flatMap((layer) => layer.objects)
      .map((id) => [id, plateOf(project, id)] as const),
  );
  const kept = (id: Id) => (plateOfObject.get(id) as number) < room;
  const { next } = newIds(target);
  const fresh = (id: Id) => next(id.replace(/-\d+$/, ""));
  // The groups of the objects that come.
  const used = new Set(
    [...plateOfObject.keys()]
      .filter(kept)
      .map((id) => (project.objects[id] as DrawObject).group),
  );
  const groups = new Map(
    Object.keys(project.groups ?? {})
      .filter((id) => used.has(id))
      .map((id) => [id, fresh(id)]),
  );
  const operations: Operation[] = Object.values(project.groups ?? {})
    .filter((group) => groups.has(group.id))
    .map(
      (group): Operation => ({
        type: "add-group",
        group: { ...group, id: groups.get(group.id) as Id },
      }),
    );
  // The plates for the canvases after the first, named as they are.
  const plates = Math.min(count, room);
  if (!empty && plates > 1) {
    const added = Array.from({ length: plates - 1 }, (_, at) =>
      plateNameOf(project, at + 1),
    );
    operations.push({
      type: "set-plates",
      plates: before + plates - 1,
      ...(added.some(Boolean)
        ? {
            names: [
              ...Array.from({ length: before }, (_, at) =>
                plateNameOf(target, at),
              ),
              ...added,
            ],
          }
        : {}),
    });
  }
  const layers: Id[] = [];
  const counts = new Map<number, number>();
  project.layers
    .filter((layer) => layer.objects.length === 0 || layer.objects.some(kept))
    .forEach((layer, at, all) => {
      const id = fresh(layer.id);
      layers.push(id);
      operations.push({
        type: "add-layer",
        layer: {
          ...layer,
          id,
          // Into a document of its own, as the project has them; else after the project.
          name: empty
            ? layer.name
            : all.length === 1
              ? title
              : `${title} – ${layer.name}`,
          objects: [],
        },
        index: target.layers.length + at,
      });
      layer.objects.filter(kept).forEach((objectId, index) => {
        const object = project.objects[objectId] as DrawObject;
        const group = object.group && groups.get(object.group);
        const plate = plateOfObject.get(objectId) as number;
        counts.set(plate, (counts.get(plate) ?? 0) + 1);
        const [dx, dy] = shift(plate);
        const [a, b, c, d, e, f] = object.transform;
        operations.push({
          type: "add-object",
          layer: id,
          index,
          object: {
            ...object,
            id: fresh(object.id),
            ...(dx === 0 && dy === 0
              ? {}
              : {
                  transform: [a, b, c, d, moved(e, dx), moved(f, dy)],
                }),
            ...(group ? { group } : {}),
          },
        });
      });
    });
  if (empty) {
    // The layers of the empty document go, the project's working area and plates come.
    operations.push(
      ...target.layers.map(
        (layer): Operation => ({ type: "remove-layer", id: layer.id }),
      ),
      { type: "set-artboard", artboard: project.artboard },
      {
        type: "set-plates",
        plates: count,
        names: project.plateNames ?? [],
        machines: project.plateMachines ?? [],
        backs: [],
      },
    );
  }
  return {
    label: `Import ${title}`,
    operations,
    layers,
    plates: Array.from({ length: plates }, (_, at) => ({
      plate: onto(at) + 1,
      canvas: plateNameOf(project, at),
      objects: counts.get(at) ?? 0,
    })),
    left: counted(
      Array.from({ length: count - plates }, (_, at) =>
        canvasWords(plateNameOf(project, plates + at)),
      ),
    ),
  };
}
