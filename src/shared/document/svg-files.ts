/**
 * The drawings of SVG files that the chat places: each a group of its own, named after
 * its file, so that it moves and nests as one; each at the size that its file gives,
 * such as the parts of a box drawn to measure, or all at one size, the longer side of
 * what each draws by its outline, without the empty margin of its file, or its width,
 * its height or the diameter of its round part; and the largest size at which they all
 * fit onto the material, as nesting finds it. They take the process of their layer: on a
 * layer that cuts or scores, each shape is its outline, without a fill. Or each kind of
 * shape comes onto a new layer that does what the file says of it (import-plan.ts).
 */

import type { NestLook } from "../nest-look.ts";
import { boxOf } from "./check.ts";
import { importDxf } from "./dxf-import.ts";
import {
  IMPORT_WORDS,
  type ImportedLayer,
  laidOut,
  styleOn,
} from "./import-plan.ts";
import { boxOfObjects, ROUND, roundOfObjects } from "./measure.ts";
import {
  bedPlate,
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Layer,
  noSuchLayer,
  type Process,
  plateArtboard,
  plateAt,
  plateCornerOf,
} from "./model.ts";
import { NEST_GAP, NEST_MARGIN } from "./nest.ts";
import { nestParts } from "./nest-parts.ts";
import { newIds } from "./new-ids.ts";
import { applyAll, type Operation } from "./operations.ts";
import { movedBy } from "./plates.ts";
import { type NestEdit, shapeNestEdit } from "./shape-nest.ts";
import { type ImportedShape, importSvg, type SvgImport } from "./svg-import.ts";

/** A file that the user sent: its name, by which it is read as an SVG or a DXF, and its markup. */
export interface SvgFile {
  readonly name: string;
  readonly markup: string;
}

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The edit that places the drawings, with the groups and objects it adds. */
export interface SvgFilesEdit {
  readonly label: string;
  readonly operations: readonly Operation[];
  readonly groups: readonly Id[];
  readonly members: readonly Id[];
  /** The layers that it adds where each kind of shape takes one of its own. */
  readonly layers: readonly ImportedLayer[];
  /** The tags of the files that it left out, once each, such as text. */
  readonly skipped: readonly string[];
}

/** What the size of a drawing measures: its longer side, its width, its height, or the diameter of its round part. */
export type SizeBy = "longer" | "width" | "height" | "diameter";

/** Where and how the drawings go. */
export interface SvgFilesOptions {
  /** What the size measures, the longer side unless given. */
  readonly by?: SizeBy | undefined;
  /** The layer that takes them; else the top layer that cuts, else a new one. */
  readonly layer?: Id | undefined;
  /** Whether each kind of shape goes onto a new layer that does what the file says of it (planImport). */
  readonly asInFile?: boolean | undefined;
  /** The top left corner of the first, from which they lie in rows. */
  readonly x?: number | undefined;
  readonly y?: number | undefined;
  readonly gap?: number | undefined;
}

/** The fewest mm that a drawing measures, so that a search for a size ends. */
export const SMALLEST_SIZE = 1;
/** How close the largest size that fits comes, in mm. */
export const SIZE_STEP = 0.5;
/** How many sizes in a row above the largest that fits don't fit before the search ends. */
export const CLIMB_MISSES = 3;

const tidy = (value: number) => Math.round(value * 1000) / 1000;

/** The start of a sentence that says the drawings don't fit. */
const noFit = (count: number) =>
  count === 1
    ? "The drawing doesn't fit"
    : `The ${count} drawings don't all fit`;

/**
 * The box of shapes in mm, by their outlines rather than by the handles of their
 * curves, which reach far beyond an arc; null where none draws.
 */
export function shapesBox(shapes: readonly ImportedShape[]): Box | null {
  return boxOfObjects(
    shapes.map((shape) => ({ ...shape, id: "", process: null }) as DrawObject),
  );
}

/** What a file draws, so many times as large as it is: an SVG, or a DXF by its name. */
function readDrawing({ name, markup }: SvgFile, scale = 1): SvgImport {
  return /\.dxf$/i.test(name)
    ? importDxf(markup, scale)
    : importSvg(markup, scale);
}

/** What a file draws at its own size, and how large that is; refuses a file that draws nothing. */
function drawingOf(file: SvgFile): {
  box: Box;
  shapes: readonly ImportedShape[];
  skipped: readonly string[];
} {
  let imported: SvgImport;
  try {
    imported = readDrawing(file);
  } catch (error) {
    throw new DocumentError(`${file.name}: ${(error as Error).message}`);
  }
  const box = shapesBox(imported.shapes);
  if (!box || Math.max(box.width, box.height) <= 0) {
    throw new DocumentError(
      `${file.name} draws no shape that Promptline takes.`,
    );
  }
  return { box, shapes: imported.shapes, skipped: imported.skipped };
}

/**
 * What a drawing measures at its own size, by its outline rather than by the handles of
 * its curves: the side or the diameter that its size gives; refuses a drawing without
 * a round part for a diameter, and a line for the side that it hasn't.
 */
function measureOf(
  file: SvgFile,
  shapes: readonly ImportedShape[],
  by: SizeBy,
): number {
  if (by === "diameter") {
    const round = roundOfObjects(
      shapes.map(
        (shape) => ({ ...shape, id: "", process: null }) as DrawObject,
      ),
    );
    if (!round || round.roundness < ROUND) {
      throw new DocumentError(
        `${file.name} draws no round part whose diameter could size it; give its width, its height or its longer side.`,
      );
    }
    return round.diameter;
  }
  const box = shapesBox(shapes) as Box;
  const side =
    by === "width"
      ? box.width
      : by === "height"
        ? box.height
        : Math.max(box.width, box.height);
  if (!(side > 0)) {
    throw new DocumentError(
      `${file.name} draws a line without ${by}, which no size scales; give its other side.`,
    );
  }
  return side;
}

/** The layer that the drawings go onto, its process, and the step that adds it where it is new. */
interface LayerFor {
  readonly id: Id;
  readonly process: Process;
  readonly added: Operation | null;
}

function layerFor(document: Document, layer: Id | undefined): LayerFor {
  if (layer !== undefined) {
    const named = document.layers.find(
      (each) => each.id === layer || each.name === layer,
    );
    if (!named) {
      throw noSuchLayer(document, layer);
    }
    if (named.locked) {
      throw new DocumentError(`The layer ${named.name} is locked.`);
    }
    return { id: named.id, process: named.process, added: null };
  }
  // The drawings are cut, as files of outlines for the laser mostly are, where one sees them.
  const cutting = [...document.layers]
    .reverse()
    .find((each) => each.process === "cut" && each.visible && !each.locked);
  if (cutting) {
    return { id: cutting.id, process: "cut", added: null };
  }
  let n = 1;
  while (document.layers.some((each) => each.id === `layer-${n}`)) {
    n += 1;
  }
  const added: Layer = {
    id: `layer-${n}`,
    name: "Cut",
    visible: true,
    locked: false,
    process: "cut",
    objects: [],
  };
  return {
    id: added.id,
    process: "cut",
    added: { type: "add-layer", layer: added, index: document.layers.length },
  };
}

/**
 * The step that places the drawings of the files, each scaled so that the longer side
 * of what it draws is `size` mm, or what `by` names, or at the size that its file gives
 * for a size of null, as a group named after its file: in rows from x, y across the
 * plate that these lie on, a gap between them.
 */
export function svgFilesEdit(
  document: Document,
  files: readonly SvgFile[],
  size: number | null,
  options: SvgFilesOptions = {},
): SvgFilesEdit {
  if (files.length === 0) {
    throw new DocumentError("No SVG file to place.");
  }
  if (size !== null && !(size > 0)) {
    throw new DocumentError("The size of a drawing is more than 0 mm.");
  }
  const gap = options.gap ?? NEST_GAP;
  const left = options.x ?? NEST_MARGIN;
  const single = options.asInFile ? null : layerFor(document, options.layer);
  const operations: Operation[] = single?.added ? [single.added] : [];
  const names = new Set([
    ...Object.values(document.objects).map((object) => object.name),
    ...Object.values(document.groups ?? {}).map((group) => group.name),
  ]);
  const { next: idFor } = newIds(document);
  const nameFor = (wanted: string) => {
    let name = wanted;
    for (let n = 2; names.has(name); n += 1) {
      name = `${wanted} ${n}`;
    }
    names.add(name);
    return name;
  };
  const target = document.layers.find((each) => each.id === single?.id);
  let index = target ? target.objects.length : 0;
  const groups: Id[] = [];
  const members: Id[] = [];
  const layers: ImportedLayer[] = [];
  const skipped = new Set<string>();
  let [x, y] = [left, options.y ?? NEST_MARGIN];
  const plate = plateAt(document, x, y);
  const right =
    plateCornerOf(document, plate)[0] + plateArtboard(document, plate).width;
  let row = 0;
  for (const file of files) {
    const natural = drawingOf(file);
    for (const tag of natural.skipped) {
      skipped.add(tag);
    }
    const scale =
      size === null
        ? 1
        : size / measureOf(file, natural.shapes, options.by ?? "longer");
    const imported = readDrawing(file, scale);
    const { shapes } = imported;
    const box = shapesBox(shapes) as Box;
    // A new row where the drawing would reach beyond the plate.
    if (x > left && x + box.width > right) {
      x = left;
      y += row + gap;
      row = 0;
    }
    const [dx, dy] = [x - box.x, y - box.y];
    const group = idFor("group");
    const name = nameFor(file.name.replace(/\.(svg|dxf)$/i, ""));
    groups.push(group);
    const laid = single
      ? null
      : laidOut(
          document,
          imported,
          name,
          IMPORT_WORDS,
          idFor,
          document.layers.length + layers.length,
        );
    for (const { operation, ...layer } of laid?.layers ?? []) {
      operations.push(operation);
      layers.push(layer);
    }
    operations.push({ type: "add-group", group: { id: group, name } });
    const places =
      laid?.places ??
      shapes.map(({ style }, shape) => ({
        shape,
        layer: (single as LayerFor).id,
        index: index + shape,
        style: styleOn(style, (single as LayerFor).process),
      }));
    index += shapes.length;
    for (const { shape: at, ...place } of places) {
      const shape = shapes[at] as ImportedShape;
      const [a, b, c, d, e, f] = shape.transform;
      const id = idFor(shape.kind);
      members.push(id);
      operations.push({
        type: "add-object",
        layer: place.layer,
        index: place.index,
        object: {
          ...shape,
          id,
          name: nameFor(`${name} ${shape.name}`),
          style: place.style,
          transform: [a, b, c, d, tidy(e + dx), tidy(f + dy)],
          process: null,
          group,
        } as DrawObject,
      });
    }
    x += box.width + gap;
    row = Math.max(row, box.height);
  }
  return {
    label: `Place ${files.length === 1 ? (files[0] as SvgFile).name : `${files.length} SVG files`}`,
    operations,
    groups,
    members,
    layers,
    skipped: [...skipped],
  };
}

/** How to nest the drawings onto the material. */
export interface FillOptions {
  readonly layer?: Id | undefined;
  readonly asInFile?: boolean | undefined;
  readonly gap?: number | undefined;
  readonly margin?: number | undefined;
  readonly turn?: boolean | undefined;
}

/** The drawings placed at a size, without the empty margin of their files. */
export type Filled = SvgFilesEdit & {
  readonly size: number;
  readonly turned: number;
};

/** How often the fill tries a little smaller where the drawings don't all fit. */
export const FILL_TRIES = 4;

/** A try of a size: the drawings nested at it, whether all fit, and the drawing it lays. */
interface Attempt {
  readonly made: Filled;
  readonly fits: boolean;
  readonly document: Document;
}

/**
 * The drawings at a size, nested onto the material, and whether all fit; each way that
 * the nesting tries goes to `laid` as the drawing that it lays.
 */
function nestedAt(
  document: Document,
  files: readonly SvgFile[],
  size: number,
  options: FillOptions,
  quick: boolean,
  laid?: (document: Document) => void,
): Attempt {
  const gap = options.gap ?? NEST_GAP;
  const placed = svgFilesEdit(document, files, size, {
    layer: options.layer,
    asInFile: options.asInFile,
    gap,
  });
  const after = applyAll(document, [...placed.operations]).document;
  // Nested on the artboard into the zone of the material, then moved onto the plate
  // that the photo of the bed lies under, whose material it is.
  const [left, top] = plateCornerOf(document, bedPlate(document));
  const onPlate = (nested: readonly Operation[]): Operation[] =>
    left === 0 && top === 0
      ? [...nested]
      : [
          ...nested,
          ...movedBy(
            applyAll(after, nested).document,
            placed.members,
            left,
            top,
          ),
        ];
  // Every drawing has a size, so that there is always a nesting. Each moves as one, the
  // drawing of a single file too, whose group is all there is.
  const nest = shapeNestEdit(
    after,
    nestParts(after, placed.members, new Set(placed.groups)),
    boxOf,
    gap,
    options.turn ?? false,
    document.bed?.zone,
    options.margin ?? NEST_MARGIN,
    quick,
    laid &&
      ((edit) => laid(applyAll(after, onPlate(edit.operations)).document)),
  ) as NestEdit;
  const operations = onPlate(nest.operations);
  return {
    made: {
      ...placed,
      operations: [...placed.operations, ...operations],
      size,
      turned: nest.turned,
    },
    fits: nest.left === 0,
    document: applyAll(after, operations).document,
  };
}

/**
 * The largest size, in steps of SIZE_STEP, at which nesting fits all the drawings onto
 * the material, or the artboard less its margin: halving first, then climbing from
 * the size found. It nests quickly while it searches; each try goes to `watch`, with the
 * drawing that it lays, which lets the app answer before the next. Refuses where even
 * the smallest size doesn't fit.
 */
export async function largestSize(
  document: Document,
  files: readonly SvgFile[],
  options: FillOptions = {},
  watch: (look: Extract<NestLook, { kind: "size" }>) => Promise<void> = () =>
    Promise.resolve(),
): Promise<number> {
  const ratios = files.map((file) => {
    const { box } = drawingOf(file);
    return Math.min(box.width, box.height) / Math.max(box.width, box.height);
  });
  // No size fits at which the boxes of the drawings would cover more than the area.
  const points: readonly (readonly number[])[] = document.bed?.zone?.flat() ?? [
    [0, 0],
    [document.artboard.width, document.artboard.height],
  ];
  const xs = points.map((point) => point[0] as number);
  const ys = points.map((point) => point[1] as number);
  const [width, height] = [
    Math.max(...xs) - Math.min(...xs),
    Math.max(...ys) - Math.min(...ys),
  ];
  const sum = ratios.reduce((total, ratio) => total + ratio, 0);
  const bound = Math.min(
    Math.max(width, height),
    Math.sqrt((width * height) / sum),
  );
  const fits = async (size: number) => {
    const tried = nestedAt(document, files, size, options, true);
    await watch({
      kind: "size",
      document: tried.document,
      size,
      fits: tried.fits,
    });
    return tried.fits;
  };
  // Both ends are steps, so that each try lies between them.
  let high = Math.ceil(bound / SIZE_STEP) * SIZE_STEP;
  let low = 0;
  // Halves the sizes between one that fits and one that doesn't.
  while (high - low > SIZE_STEP) {
    const size = Math.max(
      SMALLEST_SIZE,
      Math.floor((low + high) / 2 / SIZE_STEP) * SIZE_STEP,
    );
    if (await fits(size)) {
      low = size;
    } else if (size === SMALLEST_SIZE) {
      break;
    } else {
      high = size;
    }
  }
  if (low === 0) {
    throw new DocumentError(
      `${noFit(files.length)} onto the material at any size.`,
    );
  }
  // Nesting doesn't fit every size below one that it fits: the sizes above the one
  // found get a try each, until CLIMB_MISSES in a row don't fit. The next step up
  // didn't fit, or lies beyond the bound.
  let misses = 1;
  for (
    let size = low + 2 * SIZE_STEP;
    size <= bound && misses < CLIMB_MISSES;
    size += SIZE_STEP
  ) {
    if (await fits(size)) {
      low = size;
      misses = 0;
    } else {
      misses += 1;
    }
  }
  return low;
}

/**
 * The step that places the drawings at a size and nests them onto the material, as
 * nest_objects does; where they don't all fit, a little smaller, FILL_TRIES times.
 * Each way that the nesting tries goes to `laid` as the drawing that it lays.
 */
export function fillEdit(
  document: Document,
  files: readonly SvgFile[],
  size: number,
  options: FillOptions = {},
  laid?: (document: Document) => void,
): Filled {
  for (let smaller = 0; smaller < FILL_TRIES; smaller += 1) {
    const tried = nestedAt(
      document,
      files,
      size - smaller * SIZE_STEP,
      options,
      false,
      laid,
    );
    if (tried.fits) {
      return tried.made;
    }
  }
  throw new DocumentError(
    `${noFit(files.length)} onto the material at ${size} mm.`,
  );
}
