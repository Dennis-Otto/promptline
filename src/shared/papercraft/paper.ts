/**
 * The paper of a net as objects of the drawing: each piece a group of its outline to
 * cut, its mountain folds and its valley folds, each in a colour of its own, the
 * numbers of its seams, and what is printed on its faces. The layers by what each
 * machine does: on the C1 the outline cut by the blade, the folds pressed by its pen
 * (score) and the numbers and the faces printed in ink; on the X1 the outline cut, the
 * folds engraved lightly or perforated, the numbers engraved; on the O1, which only
 * prints, everything printed, to cut out by hand. The net is y up; the drawing y down.
 */
import { type C1Tool, c1ToolOf } from "../document/c1-tools.ts";
import { dataUrlOf } from "../document/image.ts";
import type {
  Artboard,
  Document,
  DrawObject,
  Id,
  Process,
  Style,
} from "../document/model.ts";
import type { Operation } from "../document/operations.ts";
import { running } from "../document/running.ts";
import { HERSHEY_FONTS } from "../document/single-line-hershey.ts";
import { encodePng, type Pixels } from "../png.ts";
import { dot, type Solid, type Vec3 } from "./mesh.ts";
import type { Label, Net, NetPiece } from "./net.ts";
import { fitScale, type Point } from "./plane.ts";
import { faceFrame } from "./unfold.ts";

/** The machines that papercraft makes paper for. */
export const PAPER_MACHINES = ["c1", "x1", "o1"] as const;
export type PaperMachine = (typeof PAPER_MACHINES)[number];

/** The sheets: the 12-inch mat of the C1, A4, A3, and the Letter of the United States. */
export const PAPER_SHEETS = ["mat", "a4", "a3", "letter"] as const;
export type PaperSheet = (typeof PAPER_SHEETS)[number];

/** The short and the long side of each sheet, in mm. */
const SHEET_SIDES: Readonly<Record<PaperSheet, readonly [number, number]>> = {
  mat: [304.8, 304.8],
  a4: [210, 297],
  a3: [297, 420],
  letter: [215.9, 279.4],
};

/** How the folds are made: pressed or engraved lightly (score), or cut in dashes (perforate). */
export const FOLD_LINES = ["score", "perforate"] as const;
export type FoldLines = (typeof FOLD_LINES)[number];

/** What is printed on the faces: nothing, a colour on each, or the picture of the model. */
export const PRINTS = ["none", "colors", "picture"] as const;
export type Print = (typeof PRINTS)[number];

/** The sheet that each machine takes unless asked: the C1 its mat, the others A4. */
export const DEFAULT_SHEETS: Readonly<Record<PaperMachine, PaperSheet>> = {
  c1: "mat",
  x1: "a4",
  o1: "a4",
};

/** How the paper is made, beside the net itself. */
export interface PaperOptions {
  readonly machine: PaperMachine;
  readonly sheet: PaperSheet;
  readonly folds: FoldLines;
  readonly print: Print;
  /** The colour of the faces that the model gives none, as #rrggbb. */
  readonly color: string;
}

/** Why options of the paper don't go together, or null where they do. */
export function paperProblem(options: PaperOptions): string | null {
  if (options.sheet === "mat" && options.machine !== "c1") {
    return "The mat is the C1's: choose A4, A3 or Letter for the X1 and the O1.";
  }
  if (options.print !== "none" && options.machine === "x1") {
    return "The X1 doesn't print: choose the C1 or the O1 to print the faces, or print none.";
  }
  if (options.folds === "perforate" && options.machine === "o1") {
    return "The O1 only prints: it draws the folds as lines, it can't perforate them.";
  }
  return /^#[0-9a-f]{6}$/i.test(options.color)
    ? null
    : "The colour is #rrggbb, such as #4dabf7.";
}

/**
 * The artboard of a sheet for a machine: the mat of the C1, A4, A3 or Letter, upright on the
 * C1 and the O1, across on the X1, whose bed is wider than deep.
 */
export function sheetArtboard(
  machine: PaperMachine,
  sheet: PaperSheet,
): Artboard {
  const [short, long] = SHEET_SIDES[sheet];
  return machine === "x1"
    ? { width: long, height: short, machine }
    : { width: short, height: long, machine };
}

/** The colours of the lines, so that the canvas tells a mountain fold from a valley fold. */
export const PAPER_COLORS = {
  cut: "#e03131",
  mountain: "#e8590c",
  valley: "#1c7ed6",
  numbers: "#212529",
  printed: "#212529",
} as const;

/** The pattern of a perforated fold, in mm, cut and gap in turn: dashes for a valley, a dash and a dot for a mountain. */
export const PERFORATIONS = {
  valley: [3, 1.5],
  mountain: [3, 1.2, 0.6, 1.2],
} as const;

/** How many pixels a mm of a printed picture of the model has: 254 dpi. */
export const PICTURE_PER_MM = 10;

/** The most pixels a side of the printed picture of a piece has. */
export const MOST_PICTURE_SIDE = 4096;

/** The names of what papercraft adds, in the language of the window. */
export interface PaperNames {
  readonly piece: string;
  readonly outline: string;
  readonly mountain: string;
  readonly valley: string;
  readonly numbers: string;
  readonly print: string;
  readonly cutLayer: string;
  readonly scoreLayer: string;
  readonly numberLayer: string;
  readonly printLayer: string;
  readonly lineLayer: string;
  /** The step, with {name} for the paper's name. */
  readonly step: string;
}

/** The keys of the names, which the window's ask gives in its language. */
export const PAPER_NAME_KEYS = [
  "piece",
  "outline",
  "mountain",
  "valley",
  "numbers",
  "print",
  "cutLayer",
  "scoreLayer",
  "numberLayer",
  "printLayer",
  "lineLayer",
  "step",
] as const satisfies readonly (keyof PaperNames)[];

export const PAPER_NAMES: PaperNames = {
  piece: "piece",
  outline: "outline",
  mountain: "mountain folds",
  valley: "valley folds",
  numbers: "numbers",
  print: "print",
  cutLayer: "Cut",
  scoreLayer: "Score",
  numberLayer: "Numbers",
  printLayer: "Print",
  lineLayer: "Lines",
  step: "Add papercraft of {name}",
};

const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;

/** A piece as it lies on the drawing: turned by `degrees`, its box's top left corner at the origin. */
export interface Laid {
  /** From a point of the net to the drawing, before the piece is moved to its place. */
  readonly map: (point: Point) => Point;
  readonly width: number;
  readonly height: number;
}

/**
 * How a piece lies on the drawing: turned so that it fits the room of a sheet, else
 * as it is, y flipped, the top left corner of its box at the origin.
 */
export function laidOut(
  piece: NetPiece,
  room: { width: number; height: number },
): Laid {
  const points = piece.outline.flat();
  const { scale, degrees } = fitScale(points, room.width, room.height);
  const turn = scale >= 1 ? (degrees * Math.PI) / 180 : 0;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const turned = ([x, y]: Point): Point => [
    x * cos - y * sin,
    x * sin + y * cos,
  ];
  const all = points.map(turned);
  const left = Math.min(...all.map(([x]) => x));
  const top = Math.max(...all.map(([, y]) => y));
  return {
    map: (point) => {
      const [x, y] = turned(point);
      return [tidy(x - left), tidy(top - y)];
    },
    width: Math.max(...all.map(([x]) => x)) - left,
    height: top - Math.min(...all.map(([, y]) => y)),
  };
}

/** Path data of closed loops and single lines, by a map from the net. */
function pathOf(
  map: (point: Point) => Point,
  loops: readonly (readonly Point[])[],
  lines: readonly (readonly Point[])[] = [],
): string {
  const at = (point: Point) => map(point).join(" ");
  return [
    ...loops.map((loop) => `M${loop.map(at).join("L")}Z`),
    ...lines.map((line) => `M${line.map(at).join("L")}`),
  ].join("");
}

/** A line cut in dashes, as the pattern says, from a to b. */
export function dashes(
  a: Point,
  b: Point,
  pattern: readonly number[],
): [Point, Point][] {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const along = (share: number): Point => [
    a[0] + ((b[0] - a[0]) * share) / length,
    a[1] + ((b[1] - a[1]) * share) / length,
  ];
  const period = pattern.reduce((sum, each) => sum + each, 0);
  // The pattern centred on the line, so that both ends hold alike.
  const start = ((length % period) - (pattern[1] as number)) / 2;
  const cuts: [Point, Point][] = [];
  for (let from = start - period; from < length; from += period) {
    let at = from;
    pattern.forEach((each, index) => {
      if (index % 2 === 0) {
        const begin = Math.max(0, at);
        const end = Math.min(length, at + each);
        if (end - begin > 0.2) {
          cuts.push([along(begin), along(end)]);
        }
      }
      at += each;
    });
  }
  return cuts;
}

/** The strokes of a number in the single line font, in the net, as lines. */
export function labelLines(label: Label): Point[][] {
  const font = HERSHEY_FONTS["Hershey Sans"] as Record<
    string,
    readonly [number, string]
  >;
  // Hershey Sans: the digits are as high as 662 of its 1000 units, and 630 wide.
  const k = label.height / 662;
  const advance = 630;
  const width = label.text.length * advance;
  const across: Point = [label.up[1], -label.up[0]];
  const lines: Point[][] = [];
  [...label.text].forEach((digit, index) => {
    const [, d] = font[digit] as readonly [number, string];
    for (const stroke of d.split("M").slice(1)) {
      lines.push(
        stroke.split("L").map((pair) => {
          const [gx, gy] = pair.trim().split(/\s+/).map(Number) as [
            number,
            number,
          ];
          const x = (gx + index * advance - width / 2) * k;
          const y = (gy - 331) * k;
          return [
            label.at[0] + x * across[0] + y * label.up[0],
            label.at[1] + x * across[1] + y * label.up[1],
          ];
        }),
      );
    }
  });
  return lines;
}

/** A colour lighter or darker by a share, from -1, black, to 1, white. */
export function shaded(color: string, share: number): string {
  const channels = [1, 3, 5].map((at) =>
    Number.parseInt(color.slice(at, at + 2), 16),
  );
  return `#${channels
    .map((value) =>
      Math.round(
        share >= 0 ? value + (255 - value) * share : value * (1 + share),
      )
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** The light that shades the faces: from above, in front and to the left. */
const LIGHT: Vec3 = [-0.36, -0.48, 0.8];

/** The colour that a face is printed in: the model's, else the colour asked, shaded by where it faces. */
export function faceColor(solid: Solid, face: number, color: string): string {
  const own = solid.faces[face] as Solid["faces"][number];
  // In steps, so that faces that face alike share one colour.
  return (
    own.color ?? shaded(color, Math.round(7 * dot(own.normal, LIGHT)) / 20)
  );
}

/** The picture of a piece, as the model's pictures show on its faces; null where none of its faces shows one. */
export function piecePicture(
  solid: Solid,
  piece: NetPiece,
  laid: Laid,
  pictures: readonly (Pixels | null)[],
): { pixels: Pixels; width: number; height: number } | null {
  const scale = Math.min(
    PICTURE_PER_MM,
    MOST_PICTURE_SIDE / Math.max(laid.width, laid.height),
  );
  const columns = Math.max(1, Math.ceil(laid.width * scale));
  const rows = Math.max(1, Math.ceil(laid.height * scale));
  const rgba = new Uint8Array(columns * rows * 4);
  let any = false;
  for (const placed of piece.faces) {
    const face = solid.faces[placed.face] as Solid["faces"][number];
    const frame = faceFrame(solid, placed.face);
    // From the face's own plane to the net: the turn and the shift that lay it.
    const [o, e] = [placed.points[0] as Point, placed.points[1] as Point];
    const [lo, le] = [frame.points[0] as Point, frame.points[1] as Point];
    const turn =
      Math.atan2(e[1] - o[1], e[0] - o[0]) -
      Math.atan2(le[1] - lo[1], le[0] - lo[0]);
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const toNet = (p: Vec3): Point => {
      const d: Vec3 = [
        p[0] - frame.origin[0],
        p[1] - frame.origin[1],
        p[2] - frame.origin[2],
      ];
      const x = dot(d, frame.u) - lo[0];
      const y = dot(d, frame.v) - lo[1];
      return [o[0] + x * cos - y * sin, o[1] + x * sin + y * cos];
    };
    for (const index of face.triangles) {
      const triangle = solid.triangles[index] as Solid["triangles"][number];
      const picture =
        triangle.texture === undefined ? null : pictures[triangle.texture];
      if (!(picture && triangle.uv)) {
        continue;
      }
      any = true;
      const uv = triangle.uv;
      const corners = triangle.corners.map((corner) => {
        const [x, y] = laid.map(toNet(solid.positions[corner] as Vec3));
        return [x * scale, y * scale] as const;
      });
      const [a, b, c] = corners as [Point, Point, Point];
      const area =
        (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      if (area === 0) {
        continue;
      }
      const xs = corners.map(([x]) => x);
      const ys = corners.map(([, y]) => y);
      // A pixel past the edge too, so that no seam shows white where the knife strays.
      for (
        let row = Math.max(0, Math.floor(Math.min(...ys)) - 1);
        row <= Math.min(rows - 1, Math.ceil(Math.max(...ys)) + 1);
        row += 1
      ) {
        for (
          let column = Math.max(0, Math.floor(Math.min(...xs)) - 1);
          column <= Math.min(columns - 1, Math.ceil(Math.max(...xs)) + 1);
          column += 1
        ) {
          const px = column + 0.5;
          const py = row + 0.5;
          const wb =
            ((px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1])) / area;
          const wc =
            ((b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1])) / area;
          const wa = 1 - wb - wc;
          const slack = 1.5 / Math.sqrt(Math.abs(area));
          if (wa < -slack || wb < -slack || wc < -slack) {
            continue;
          }
          const u = wa * uv[0][0] + wb * uv[1][0] + wc * uv[2][0];
          const v = wa * uv[0][1] + wb * uv[1][1] + wc * uv[2][1];
          const sx = Math.min(
            picture.width - 1,
            Math.max(0, Math.floor((u - Math.floor(u)) * picture.width)),
          );
          const sy = Math.min(
            picture.height - 1,
            Math.max(0, Math.floor((1 - (v - Math.floor(v))) * picture.height)),
          );
          const from = (sy * picture.width + sx) * 4;
          const to = (row * columns + column) * 4;
          rgba.set(picture.rgba.subarray(from, from + 4), to);
        }
      }
    }
  }
  return any
    ? {
        pixels: { width: columns, height: rows, rgba },
        width: columns / scale,
        height: rows / scale,
      }
    : null;
}

/** Whether a face shows one of the model's pictures that could be read. */
function showsPicture(
  solid: Solid,
  face: number,
  pictures: readonly (Pixels | null)[],
): boolean {
  return (solid.faces[face] as Solid["faces"][number]).triangles.some((at) => {
    const { texture, uv } = solid.triangles[at] as Solid["triangles"][number];
    return texture !== undefined && uv !== undefined && !!pictures[texture];
  });
}

/** What paperEdit makes: the step, and the groups of the pieces with their objects, each a part to nest. */
export interface PaperEdit {
  readonly operations: Operation[];
  readonly groups: Id[];
  readonly parts: Id[][];
}

/**
 * The step that adds the paper of a net to a drawing: each piece a group, laid in a row
 * from `at`, its top left corner, turned to fit the room of a sheet; the layers that it
 * takes, where the drawing has none. `each` hears of each piece as it is laid, with the
 * drawing so far, so that the window can show the pieces come.
 */
export function paperEdit(
  document: Document,
  solid: Solid,
  net: Net,
  options: PaperOptions & {
    readonly title: string;
    readonly at: Point;
    readonly room: { readonly width: number; readonly height: number };
    readonly pictures?: readonly (Pixels | null)[] | undefined;
    readonly names?: PaperNames | undefined;
  },
  each: (laid: number, drawing: Document) => void = () => {},
): PaperEdit {
  const names = options.names ?? PAPER_NAMES;
  const printing = options.machine === "o1";
  const steps = running(document);
  // On the C1 a layer takes the tool that the paper needs: the folds one that embosses
  // (DQ_PRESS_LINE), not the pen's or the foil's, and the numbers one of ink.
  const c1 = options.machine === "c1";
  const layerFor = (
    process: Process,
    name: string,
    tool: C1Tool | null,
    bottom = false,
  ): Id => {
    const found = steps
      .layers()
      .find(
        (layer) =>
          layer.process === process &&
          (tool === null || c1ToolOf(layer) === tool),
      );
    if (found) {
      return found.id;
    }
    const id = steps.newId("layer");
    steps.run({
      type: "add-layer",
      layer: {
        id,
        name,
        visible: true,
        locked: false,
        process,
        objects: [],
        ...(tool === null ? {} : { c1: { tool } }),
      },
      index: bottom ? 0 : steps.layers().length,
    });
    return id;
  };
  const printLayer =
    options.print === "none"
      ? null
      : layerFor("print-and-cut", names.printLayer, null, true);
  const lineLayer = printing
    ? layerFor("engrave-vector", names.lineLayer, null)
    : null;
  const cutLayer = lineLayer ?? layerFor("cut", names.cutLayer, null);
  const foldLayer =
    lineLayer ??
    (options.folds === "perforate"
      ? cutLayer
      : layerFor("score", names.scoreLayer, c1 ? "emboss-line" : null));
  const numberLayer =
    lineLayer ??
    layerFor("engrave-vector", names.numberLayer, c1 ? "print" : null);
  const width = printing ? 0.2 : 0.1;
  const line = (stroke: string): Style => ({
    fill: null,
    stroke,
    strokeWidth: width,
  });
  const groups: Id[] = [];
  const parts: Id[][] = [];
  let x = options.at[0];
  net.pieces.forEach((piece, index) => {
    const laid = laidOut(piece, options.room);
    const title =
      net.pieces.length === 1
        ? options.title
        : `${options.title} ${names.piece} ${index + 1}`;
    const group = steps.newId("group");
    steps.run({ type: "add-group", group: { id: group, name: title } });
    const ids: Id[] = [];
    const add = (
      layer: Id,
      name: string,
      shape:
        | { kind: "path"; d: string; style: Style }
        | { kind: "image"; width: number; height: number; src: string },
    ) => {
      const id = steps.newId(shape.kind === "path" ? "path" : "image");
      const base = {
        id,
        name: `${title} ${name}`,
        transform: [1, 0, 0, 1, tidy(x), tidy(options.at[1])] as const,
        process: null,
        group,
      };
      const object: DrawObject =
        shape.kind === "path"
          ? { ...base, kind: "path", style: shape.style, d: shape.d }
          : {
              ...base,
              kind: "image",
              style: { fill: null, stroke: null, strokeWidth: 0 },
              width: shape.width,
              height: shape.height,
              src: shape.src,
            };
      steps.run({
        type: "add-object",
        layer,
        index: steps.end(layer),
        object,
      });
      ids.push(id);
    };
    if (printLayer) {
      const pictures =
        options.print === "picture" ? (options.pictures ?? []) : [];
      const picture = piecePicture(solid, piece, laid, pictures);
      // Each face without a picture in its colour, and a little past its edges, so that no
      // white shows where the knife strays; below the picture of the others.
      const byColor = new Map<string, Point[][]>();
      for (const face of piece.faces) {
        if (!(picture && showsPicture(solid, face.face, pictures))) {
          const color = faceColor(solid, face.face, options.color);
          byColor.set(color, [...(byColor.get(color) ?? []), [...face.points]]);
        }
      }
      for (const [color, loops] of byColor) {
        add(printLayer, `${names.print} ${color}`, {
          kind: "path",
          d: pathOf(laid.map, loops),
          style: { fill: color, stroke: color, strokeWidth: 0.6 },
        });
      }
      if (picture) {
        add(printLayer, names.print, {
          kind: "image",
          width: tidy(picture.width),
          height: tidy(picture.height),
          src: dataUrlOf(encodePng(picture.pixels), "image/png"),
        });
      }
    }
    add(cutLayer, names.outline, {
      kind: "path",
      d: pathOf(laid.map, piece.outline, piece.slits),
      style: line(printing ? PAPER_COLORS.printed : PAPER_COLORS.cut),
    });
    for (const kind of ["mountain", "valley"] as const) {
      const folds = piece[kind];
      if (folds.length > 0) {
        add(foldLayer, names[kind], {
          kind: "path",
          d: pathOf(
            laid.map,
            [],
            options.folds === "perforate"
              ? folds.flatMap(([a, b]) => dashes(a, b, PERFORATIONS[kind]))
              : folds,
          ),
          style: line(PAPER_COLORS[kind]),
        });
      }
    }
    if (piece.labels.length > 0) {
      add(numberLayer, names.numbers, {
        kind: "path",
        d: pathOf(laid.map, [], piece.labels.flatMap(labelLines)),
        style: { fill: null, stroke: PAPER_COLORS.numbers, strokeWidth: 0.15 },
      });
    }
    groups.push(group);
    parts.push(ids);
    x += laid.width + 5;
    each(index + 1, steps.document());
  });
  return { operations: steps.operations, groups, parts };
}
