/**
 * Cut lines around the shapes printed on a sheet, from a scan of the C1, a scan of the
 * O1's board or a photo of the X1's bed, by its overview camera or a detail photo of
 * its close one, each in mm where it lies. On a scan of the C1, the sheet is
 * what the mat doesn't show, less what is too thin to be one, as the lines of the
 * mat's grid are, and less a band along its edges, where the scan blends it with the
 * mat; only a sheet that is found as material counts, not a stain on the mat. Each of
 * its pixels clearly darker or more colourful than its paper is printed; a hole of an
 * earlier cut, where the mat shows, is not. Dust goes, the rest grows by a margin,
 * which joins shapes closer than twice it into one, a shape with less print than a
 * few mm² goes too, and the outer outline of each is cut, its holes left in, as a
 * sticker is. The scan lies in mm on the mat, so the lines lie where the print does.
 * On the O1's scan, its board's grey is cleared as the mat is; on the X1's photo, the
 * sheet is the material that the camera finds there with all it surrounds, print and
 * burns alike, less a hole or a holder that shows something lighter than it.
 * Plain functions on pixels in RGBA, so that the tests run them without a window.
 */
import type { BedPhoto, Point } from "../document/bed.ts";
import { CUT_STYLE } from "../document/folding.ts";
import { MACHINES, type Machine } from "../document/machines.ts";
import type { Document, Id } from "../document/model.ts";
import type { Operation } from "../document/operations.ts";
import { CUT_LAYERS } from "../document/print-cut.ts";
import { running } from "../document/running.ts";
import { loopsOf, simplified, smoothLoop, turning } from "../document/trace.ts";
import { boardColour } from "./board.ts";
import { coloursOf, DUST, freeSheet, type SheetLook } from "./free.ts";
import type { Rgba } from "./lens.ts";
import { grownMask, MATERIAL_SCALE, piecesOf, shrunk } from "./material.ts";

/** How far in RGB a pixel lies from its paper at least to be printed. */
export const PRINT_LIKE = 50;
/** The least print in mm² that a shape has to be cut around. */
export const MIN_PRINT = 4;
/**
 * The band in mm along the edges of a sheet where nothing is print, as the scan blends
 * the sheet with the mat there; also half of what is too thin to be a sheet.
 */
export const EDGE_BAND = 1;
/** The pixels per mm that the print is looked for on, where the scan has as many. */
export const CUT_SCALE = 4;
/** The margin in mm between the print and its cut line, unless another is asked for. */
export const CUT_MARGIN = 1.5;
/** The widest margin in mm. */
export const MAX_CUT_MARGIN = 10;

/**
 * What counts as print where a photo can't tell: white print or a holder on the
 * material, and black print or a burn of an earlier job in it.
 */
export interface PrintKinds {
  /**
   * Whether a patch lighter than the material, as white ink is, is print; else a
   * holder, as a white magnet is, on the X1's photo.
   */
  readonly light?: boolean;
  /**
   * Whether a black or brown mark darker than a light material is a burn of an earlier
   * job, which is not cut around; else print, as black print is.
   */
  readonly burns?: boolean;
}

/** The hues in degrees, from red, that a burn of wood or card has: brown, from red-brown to ochre. */
export const BURN_HUES: readonly [number, number] = [10, 50];
/** Less colourful than this, the largest less the smallest of red, green and blue, a mark is black or grey. */
export const BURN_GREY = 24;
/** A material at least this light in grey shows a burn darker than itself. */
export const BURN_LIGHT = 90;

/** The hue of a colour in degrees from red, 0 to 360. */
function hueOf([red, green, blue]: readonly number[]): number {
  const [r, g, b] = [red as number, green as number, blue as number];
  const most = Math.max(r, g, b);
  const span = most - Math.min(r, g, b);
  const hue =
    span === 0
      ? 0
      : most === r
        ? ((g - b) / span) % 6
        : most === g
          ? (b - r) / span + 2
          : (r - g) / span + 4;
  return (hue * 60 + 360) % 360;
}

/**
 * Whether a colour on a paper is a burn of an earlier job: darker than a light
 * material, and black or brown, as charred wood or card is.
 */
export function isBurn(
  colour: readonly number[],
  paper: readonly number[],
): boolean {
  const grey = (each: readonly number[]) =>
    ((each[0] as number) + (each[1] as number) + (each[2] as number)) / 3;
  if (grey(paper) < BURN_LIGHT || grey(colour) >= grey(paper)) {
    return false;
  }
  const hue = hueOf(colour);
  return (
    Math.max(...colour) - Math.min(...colour) < BURN_GREY ||
    (hue >= BURN_HUES[0] && hue <= BURN_HUES[1])
  );
}

/**
 * The outlines to cut around the print on a scan at a scale of pixels per mm, a
 * margin in mm away, in mm from the corner of the scan, each turning clockwise; on a
 * scan of the O1's board or a photo of the X1's bed, the sheets told apart as the
 * look says, and print told from holders and burns as the kinds say.
 */
export function printLoops(
  photo: Rgba,
  scale: number,
  margin: number = CUT_MARGIN,
  look: SheetLook = {},
  kinds: PrintKinds = {},
): Point[][] {
  const found = freeSheet(photo, scale, {
    ...look,
    light: kinds.light === true,
  });
  const perMm = Math.min(CUT_SCALE, scale);
  const step = scale / perMm;
  const width = Math.max(1, Math.floor(photo.width / step));
  const height = Math.max(1, Math.floor(photo.height / step));
  const colours = coloursOf(found.seen, scale, width, height, perMm);
  // The pixels that the mat leaves clear for the most part aren't of a sheet.
  const clear = new Int32Array(width * height);
  // The column that each column of the photo falls in.
  const columns = Int32Array.from({ length: photo.width }, (_, x) =>
    Math.min(width - 1, Math.floor(x / step)),
  );
  const { data } = found.seen;
  for (let y = 0, at = 3; y < photo.height; y += 1) {
    const row = Math.min(height - 1, Math.floor(y / step)) * width;
    for (let x = 0; x < photo.width; x += 1, at += 4) {
      const to = row + (columns[x] as number);
      clear[to] = (clear[to] as number) + (data[at] === 0 ? 1 : -1);
    }
  }
  const band = EDGE_BAND * perMm;
  const sheets = shrunk(
    grownMask(
      shrunk(
        {
          cells: Uint8Array.from(clear, (more) => (more < 0 ? 1 : 0)),
          width,
          height,
        },
        band,
      ),
      band,
    ),
    band,
  );
  const { sheet, owner, even } = found;
  /** The pixel of the material found where a pixel lies. */
  const foundAt = (at: number) => {
    const x = at % width;
    const row = Math.floor((((at - x) / width) * MATERIAL_SCALE) / perMm);
    const column = Math.floor((x * MATERIAL_SCALE) / perMm);
    return (
      Math.min(sheet.height - 1, row) * sheet.width +
      Math.min(sheet.width - 1, column)
    );
  };
  /** The sheet that the material found where a pixel lies, by its number; below 0 for none. */
  const ownerOf = (at: number) => owner[foundAt(at)] as number;
  const printed = new Uint8Array(width * height);
  for (const piece of piecesOf(sheets)) {
    // The paper of the sheet that the material found here; a stain has none.
    const on = piece.find((at) => ownerOf(at) >= 0);
    if (on === undefined) {
      continue;
    }
    const paper = found.paper[ownerOf(on)] as readonly [number, number, number];
    const [red, green, blue] = paper;
    for (const at of piece) {
      // In the light of the middle of its sheet, where the bed's light falls off.
      const times = even ? (even[foundAt(at)] as number) : 1;
      const r = (colours[at * 3] as number) * times;
      const g = (colours[at * 3 + 1] as number) * times;
      const b = (colours[at * 3 + 2] as number) * times;
      const distance = (r - red) ** 2 + (g - green) ** 2 + (b - blue) ** 2;
      if (
        distance > PRINT_LIKE * PRINT_LIKE &&
        !(kinds.burns && isBurn([r, g, b], paper))
      ) {
        printed[at] = 1;
      }
    }
  }
  // Dust goes first, which would make a line bulge where it lies near a shape.
  for (const speck of piecesOf({ cells: printed, width, height })) {
    if (speck.length <= DUST * perMm * perMm) {
      for (const at of speck) {
        printed[at] = 0;
      }
    }
  }
  // Shapes closer than twice the margin grow into one; one with too little print goes.
  const grown = grownMask({ cells: printed, width, height }, margin * perMm);
  for (const shape of piecesOf(grown)) {
    if (shape.filter((at) => printed[at]).length < MIN_PRINT * perMm * perMm) {
      for (const at of shape) {
        grown.cells[at] = 0;
      }
    }
  }
  return loopsOf(grown.cells, width, height)
    .filter((loop) => turning(loop) > 0)
    .map((loop) =>
      simplified([...loop, loop[0] as Point], 0.7)
        .slice(0, -1)
        .map(([x, y]): Point => [x / perMm, y / perMm]),
    );
}

/**
 * How the sheets on a photo under the drawing are told apart: on a scan of the C1
 * from its mat, on a scan of the O1 from the grey of its board, and on a photo of the
 * X1, by its overview camera or a detail photo of its close one, as the material is
 * found on the bed within the reach of its laser, from 0, 0 of the artboard.
 */
function lookOf(
  photo: BedPhoto,
  image: Rgba,
  reach: { readonly width: number; readonly height: number },
): SheetLook {
  const scale = image.width / photo.width;
  if (photo.camera === "scan") {
    return {};
  }
  if (photo.camera === "board") {
    return { ground: boardColour(image, scale) };
  }
  return {
    bed: {
      x: -photo.x,
      y: -photo.y,
      width: reach.width,
      height: reach.height,
    },
  };
}

/**
 * The outlines to cut around the print on a scan or a photo under the drawing, a
 * margin in mm away, in mm on the artboard; none where its pixels can't be read. A
 * photo of the X1 lies in mm on the bed by the calibration of its camera, as a scan
 * does on its mat or board, so the lines lie on the print.
 */
export function scanLoops(
  photo: BedPhoto,
  pixels: (src: string) => Rgba | null,
  margin: number = CUT_MARGIN,
  reach: { readonly width: number; readonly height: number } = X1_REACH,
  kinds: PrintKinds = {},
): Point[][] {
  const image = pixels(photo.src);
  return image
    ? printLoops(
        image,
        image.width / photo.width,
        margin,
        lookOf(photo, image, reach),
        kinds,
      ).map((loop) => loop.map(([x, y]): Point => [x + photo.x, y + photo.y]))
    : [];
}

/** The reach of the X1's laser in mm, where the material on its photos is looked for. */
const X1_REACH = MACHINES[0] as Machine;

/** The names of what the step adds, in the language of the window; English unless given. */
export interface ScanCutNames {
  /** The name of the group, numbered: Scan cut 1, Scan cut 2, … */
  readonly title: string;
  /** The name of each line after the group's, numbered: Scan cut 1 line 2. */
  readonly line: string;
  /** The name of a new layer, where the document has none that cuts. */
  readonly cutLayer: string;
}

/** The names in English. */
export const SCAN_CUT_NAMES: ScanCutNames = {
  title: "Scan cut",
  line: "line",
  cutLayer: CUT_LAYERS[0] as string,
};

/** The names in English for the lines around the print on a photo of the X1. */
export const PHOTO_CUT_NAMES: ScanCutNames = {
  ...SCAN_CUT_NAMES,
  title: "Photo cut",
};

/**
 * The step that cuts around the print: the operations before it, such as the scan put
 * under the drawing, then each outline in mm on the artboard as a path on the first
 * layer that cuts, or a new one on top, in a group under a name that no other group
 * has. Without outlines, only the operations before, and no group.
 */
export function scanCutEdit(
  document: Document,
  loops: readonly (readonly Point[])[],
  names: ScanCutNames = SCAN_CUT_NAMES,
  before: readonly Operation[] = [],
  // The label of the step where it only puts a scan under the drawing.
  fetched = "Fetch the scan of the C1",
): { label: string; operations: Operation[]; group: Id | null; ids: Id[] } {
  const steps = running(document);
  for (const operation of before) {
    steps.run(operation);
  }
  if (loops.length === 0) {
    return {
      label: fetched,
      operations: steps.operations,
      group: null,
      ids: [],
    };
  }
  let layer = steps.layers().find((each) => each.process === "cut")?.id;
  if (!layer) {
    layer = steps.newId("layer");
    steps.run({
      type: "add-layer",
      layer: {
        id: layer,
        name: names.cutLayer,
        visible: true,
        locked: false,
        process: "cut",
        objects: [],
      },
      index: steps.layers().length,
    });
  }
  const { groups } = steps.document();
  let number = 1;
  while (
    Object.values(groups ?? {}).some(
      (each) => each.name === `${names.title} ${number}`,
    )
  ) {
    number += 1;
  }
  const title = `${names.title} ${number}`;
  const group = steps.newId("group");
  steps.run({ type: "add-group", group: { id: group, name: title } });
  const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;
  const ids = loops.map((loop, index) => {
    const id = steps.newId("path");
    steps.run({
      type: "add-object",
      layer: layer as Id,
      index: steps.end(layer as Id),
      object: {
        id,
        kind: "path",
        name: `${title} ${names.line} ${index + 1}`,
        transform: [1, 0, 0, 1, 0, 0],
        style: CUT_STYLE,
        process: null,
        group,
        d: smoothLoop(loop, tidy),
      },
    });
    return id;
  });
  return {
    label: "Cut around the print",
    operations: steps.operations,
    group,
    ids,
  };
}
