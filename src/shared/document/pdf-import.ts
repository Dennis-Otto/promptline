/**
 * The pages of a PDF as objects of the document: each path a path, or a rectangle
 * where it is one, in mm true to the page, with its colours and the width of its line;
 * each run of text whose font the PDF holds as its outline; each picture where it
 * lies. The import of the window puts them onto a layer for each colour, as xTool
 * Studio tells its layers by colour, the dashed lines of a colour onto one of their own,
 * as a plan folds along them, and the pictures onto a layer that engraves them;
 * the first page onto the plate that the window shows, each further page onto a plate
 * of its own. Plain functions, so that the main process and the tests share them.
 */

import { encodePng } from "../png.ts";
import { dataUrlOf } from "./image.ts";
import {
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  type Id,
  type Layer,
  MAX_PLATES,
  type Matrix,
  plateCornerOf,
  platesOf,
  type Style,
} from "./model.ts";
import { newIds } from "./new-ids.ts";
import type { Operation } from "./operations.ts";
import {
  apply,
  type Box,
  boxOfSubpaths,
  multiply,
  type Point,
  type Subpath,
} from "./path-clip.ts";
import type {
  DrawnPicture,
  DrawnShape,
  LooseText,
  PageDrawing,
  PdfLeftOut,
} from "./pdf-draw.ts";
import type { ImportedShape } from "./svg-import.ts";
import { variantsOf } from "./variants.ts";
import { evenOdd } from "./winding.ts";

/** A page of a PDF as it was read: its number from 1, its size in mm and its drawing. */
export interface PdfPage {
  readonly number: number;
  readonly width: number;
  readonly height: number;
  readonly drawing: PageDrawing;
}

/** What was read of a PDF: how many pages it has, and the pages read. */
export interface PdfRead {
  readonly count: number;
  readonly pages: readonly PdfPage[];
}

/** A picture of a page, in mm, before the document gives it an id. */
export interface ImportedPicture {
  readonly kind: "image";
  readonly name: string;
  readonly transform: Matrix;
  readonly style: Style;
  readonly width: number;
  readonly height: number;
  readonly src: string;
}

/** The objects of a page, in mm on the page. */
export interface PageObjects {
  readonly shapes: readonly ImportedShape[];
  /** Whether the PDF draws each of the shapes in dashes. */
  readonly dashed: readonly boolean[];
  readonly pictures: readonly ImportedPicture[];
}

/** The most objects that one import takes, so that a huge file can't freeze the app. */
export const MAX_PDF_OBJECTS = 20_000;

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

const pointText = ([x, y]: Point) => `${tidy(x)} ${tidy(y)}`;

/** Path data of SVG, in mm, of the parts of an outline. */
export function pathData(subpaths: readonly Subpath[]): string {
  return subpaths
    .map(
      (subpath) =>
        `M${pointText(subpath.start)}${subpath.segments
          .map((segment) =>
            segment.kind === "L"
              ? ` L${pointText(segment.to)}`
              : ` C${pointText(segment.c1)} ${pointText(segment.c2)} ${pointText(segment.to)}`,
          )
          .join("")}${subpath.closed ? " Z" : ""}`,
    )
    .join(" ");
}

/** The rectangle, upright, that an outline draws, with its corner; null where it draws none. */
function rectangleOf(
  subpaths: readonly Subpath[],
): { x: number; y: number; width: number; height: number } | null {
  const only = subpaths.length === 1 ? (subpaths[0] as Subpath) : null;
  if (!only?.closed || only.segments.some((each) => each.kind !== "L")) {
    return null;
  }
  const points = [only.start, ...only.segments.map((each) => each.to)];
  const [first, last] = [points[0] as Point, points.at(-1) as Point];
  if (tidy(first[0]) === tidy(last[0]) && tidy(first[1]) === tidy(last[1])) {
    points.pop();
  }
  if (points.length !== 4) {
    return null;
  }
  // The sides run across and down by turns.
  const across = (at: number) =>
    tidy((points[at] as Point)[1]) === tidy((points[(at + 1) % 4] as Point)[1]);
  const down = (at: number) =>
    tidy((points[at] as Point)[0]) === tidy((points[(at + 1) % 4] as Point)[0]);
  const upright =
    (across(0) && down(1) && across(2) && down(3)) ||
    (down(0) && across(1) && down(2) && across(3));
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  const [width, height] = [Math.max(...xs) - x, Math.max(...ys) - y];
  return upright && width > 0 && height > 0 ? { x, y, width, height } : null;
}

/** A colour as the document keeps it: #rrggbb in small letters. */
const small = (color: string | null) =>
  color === null ? null : color.toLowerCase();

/** The style of a path: its colours, and its line as wide as the PDF draws it, its thinnest as the canvas does. */
function styleOf(shape: DrawnShape): Style {
  return {
    fill: small(shape.fill),
    stroke: small(shape.stroke),
    strokeWidth:
      shape.stroke === null
        ? 0
        : shape.strokeWidth > 0
          ? tidy(shape.strokeWidth)
          : DEFAULT_STYLE.strokeWidth,
  };
}

/** The name of a run of text: the text, short. */
function textName(text: string): string {
  const short = text.trim().replace(/\s+/g, " ");
  return short.length > 40 ? `${short.slice(0, 39)}…` : short || "Text";
}

/** A shape of a path of a page, in mm on the page. */
function shapeOf(shape: DrawnShape, number: number): ImportedShape {
  const style = styleOf(shape);
  const rect = shape.text === null ? rectangleOf(shape.subpaths) : null;
  if (rect) {
    return {
      kind: "rect",
      name: `Rectangle ${number}`,
      transform: [1, 0, 0, 1, tidy(rect.x), tidy(rect.y)],
      style,
      width: tidy(rect.width),
      height: tidy(rect.height),
      cornerRadius: 0,
    };
  }
  const d = pathData(shape.subpaths);
  return {
    kind: "path",
    name: shape.text === null ? `Path ${number}` : textName(shape.text),
    transform: [1, 0, 0, 1, 0, 0],
    style,
    d: shape.evenOdd ? evenOdd(d) : d,
  };
}

/** A picture of a page, as a PNG, in mm on the page. */
function pictureOf(picture: DrawnPicture, number: number): ImportedPicture {
  const { matrix: m, columns, rows } = picture;
  const width = Math.hypot(m[0], m[1]) * columns;
  const height = Math.hypot(m[2], m[3]) * rows;
  return {
    kind: "image",
    name: `Picture ${number}`,
    transform: [
      (m[0] * columns) / width,
      (m[1] * columns) / width,
      (m[2] * rows) / height,
      (m[3] * rows) / height,
      m[4],
      m[5],
    ].map(tidy) as unknown as Matrix,
    style: { fill: null, stroke: null, strokeWidth: 0 },
    width: tidy(width),
    height: tidy(height),
    src: dataUrlOf(
      picture.png
        ? picture.pixels
        : encodePng({ width: columns, height: rows, rgba: picture.pixels }),
      "image/png",
    ),
  };
}

/** The objects of a page, in mm on the page; refuses a page of more than MAX_PDF_OBJECTS. */
export function pageObjects(page: PdfPage): PageObjects {
  const { drawn } = page.drawing;
  if (drawn.length > MAX_PDF_OBJECTS) {
    throw new Error(
      `Page ${page.number} has ${drawn.length} paths and pictures; Promptline takes ${MAX_PDF_OBJECTS} at most.`,
    );
  }
  const shapes: ImportedShape[] = [];
  const dashed: boolean[] = [];
  const pictures: ImportedPicture[] = [];
  for (const each of drawn) {
    if (each.kind === "picture") {
      pictures.push(pictureOf(each, pictures.length + 1));
    } else {
      shapes.push(shapeOf(each, shapes.length + 1));
      dashed.push(each.dashed === true);
    }
  }
  return { shapes, dashed, pictures };
}

/** The colour that sorts a shape onto its layer: of its line where it has one, else of its fill. */
export function colorKey(style: Style): string {
  return ((style.stroke ?? style.fill) as string).toLowerCase();
}

/** The box of what a page draws, in mm on the page; null where it draws nothing. */
export function drawingBox(drawing: PageDrawing): Box | null {
  const points: Point[] = [];
  for (const each of drawing.drawn) {
    if (each.kind === "picture") {
      const { columns: w, rows: h } = each;
      for (const corner of [
        [0, 0],
        [w, 0],
        [0, h],
        [w, h],
      ] as const) {
        points.push(apply(each.matrix, corner));
      }
    } else {
      const box = boxOfSubpaths(each.subpaths) as Box;
      points.push([box.x, box.y], [box.x + box.width, box.y + box.height]);
    }
  }
  if (points.length === 0) {
    return null;
  }
  // Counted one by one: a page of 65,000 paths has more points than a call takes, and
  // fails for them before the import can say that it has too many paths.
  let [left, top] = points[0] as Point;
  let [right, bottom] = [left, top];
  for (const [x, y] of points) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** A page whose drawing goes through a matrix, such as one that scales it, its lines as much wider. */
export function placedPage(page: PdfPage, m: Matrix): PdfPage {
  const scale = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
  const point = (at: Point) => apply(m, at);
  return {
    ...page,
    drawing: {
      ...page.drawing,
      drawn: page.drawing.drawn.map((each) =>
        each.kind === "picture"
          ? { ...each, matrix: multiply(m, each.matrix) }
          : {
              ...each,
              strokeWidth: each.strokeWidth * scale,
              subpaths: each.subpaths.map((subpath) => ({
                start: point(subpath.start),
                closed: subpath.closed,
                segments: subpath.segments.map((segment) =>
                  segment.kind === "L"
                    ? { kind: "L" as const, to: point(segment.to) }
                    : {
                        kind: "C" as const,
                        c1: point(segment.c1),
                        c2: point(segment.c2),
                        to: point(segment.to),
                      },
                ),
              })),
            },
      ),
    },
  };
}

/** What the pages had that the import leaves out or changes, once each, across them. */
export interface PdfNotes {
  readonly leftOut: readonly PdfLeftOut[];
  readonly loose: readonly (LooseText & { readonly page: number })[];
  readonly hidden: number;
  readonly partly: number;
}

export function notesOf(pages: readonly PdfPage[]): PdfNotes {
  return {
    leftOut: [...new Set(pages.flatMap((page) => page.drawing.leftOut))],
    loose: pages.flatMap((page) =>
      page.drawing.loose.map((text) => ({ ...text, page: page.number })),
    ),
    hidden: pages.reduce((sum, page) => sum + page.drawing.hidden, 0),
    partly: pages.reduce((sum, page) => sum + page.drawing.partly, 0),
  };
}

/** Numbers of pages as a short list, a run of three or more as a range: 2, 5–9. */
export function pageList(numbers: readonly number[]): string {
  const parts: string[] = [];
  let at = 0;
  while (at < numbers.length) {
    let end = at;
    while (numbers[end + 1] === (numbers[end] as number) + 1) {
      end += 1;
    }
    parts.push(
      end - at >= 2
        ? `${numbers[at]}–${numbers[end]}`
        : numbers.slice(at, end + 1).join(", "),
    );
    at = end + 1;
  }
  return parts.join(", ");
}

/** What the import changed or left out of each kind, as the agent reads it. */
export const PDF_LEFT_OUT: Record<PdfLeftOut, string> = {
  gradient: "gradients, left out",
  pattern: "patterns, filled in black",
  dash: "dashed lines, drawn solid, on a layer of their own where the call names none: mostly folds to score, not cuts",
  mask: "transparency by soft masks, such as of shadows and of pictures that fade out: what they cover comes in whole",
  "vertical-text": "vertical text, left out",
  "large-picture": "pictures over 40 megapixels, left out",
  "unreadable-picture": "pictures that couldn't be read, left out",
};

/** The names that the import gives, in the language of the window. */
export interface PdfNames {
  /** The layer of the pictures of a PDF, after its title. */
  readonly pictures: string;
  /** A layer of lines that the PDF draws in dashes, after its title and its colour. */
  readonly dashed: string;
}

export const PDF_NAMES: PdfNames = { pictures: "pictures", dashed: "dashed" };

/** How the pages come in, where the agent says: as the window imports them unless given. */
export interface PdfPlacing {
  /** The size of what each page draws, by its longer side, its width or its height in mm; as the PDF gives it unless given. */
  readonly size?: {
    readonly by: "longer" | "width" | "height";
    readonly mm: number;
  };
  /** Where the left and the top edge of what each page draws go on its plate, in mm; where the page puts them unless given. */
  readonly x?: number | undefined;
  readonly y?: number | undefined;
  /** The layer that takes all, by its id; else a layer for each colour and one for the pictures. */
  readonly layer?: Id | undefined;
}

/** The edit that puts the pages of a PDF into a document, with what it made. */
export interface PdfImportEdit {
  readonly label: string;
  readonly operations: readonly Operation[];
  /** The layers that it adds: of each colour, in the order they come, its dashed lines apart, then of the pictures. */
  readonly layers: readonly {
    readonly id: Id;
    readonly name: string;
    readonly color: string | null;
    readonly objects: number;
  }[];
  /** The plate of each page that came in, counted from 0, the scale of its drawing, and its box there in mm on the plate. */
  readonly plates: readonly {
    readonly page: number;
    readonly plate: number;
    readonly scale: number;
    readonly box: Box | null;
  }[];
  /** The pages that no plate took, by their numbers. */
  readonly pagesLeft: readonly number[];
}

/**
 * The step that puts the pages of a PDF into the document, as one: its paths onto a
 * new layer for each colour, named after the title and the colour (the title alone
 * for one colour), and those that it draws in dashes onto one of their own, which do
 * nothing until the user gives them a process, as an imported SVG; its pictures onto a layer that engraves them; the first page onto the
 * plate `shown`, counted from 0, each further page onto a new plate after the last,
 * as far as the plates go. Refuses a PDF whose pages draw nothing.
 */
export function pdfImportEdit(
  document: Document,
  pages: readonly PdfPage[],
  title: string,
  shown: number,
  names: PdfNames = PDF_NAMES,
  placing: PdfPlacing = {},
): PdfImportEdit {
  const plates = platesOf(document);
  // Plates for the further pages, as far as MAX_PLATES goes, and none beside variants.
  const room = variantsOf(document).length > 0 ? 0 : MAX_PLATES - plates;
  const placed = pages.map((page, at) => ({
    page,
    plate: at === 0 ? Math.min(shown, plates - 1) : plates + at - 1,
  }));
  const taken = placed.filter((_each, at) => at === 0 || at <= room);
  const pagesLeft = placed
    .filter((each) => !taken.includes(each))
    .map((each) => each.page.number);
  const given = placing.layer
    ? document.layers.find((layer) => layer.id === placing.layer)
    : undefined;
  if (placing.layer && !given) {
    throw new Error(`The document has no layer ${placing.layer}.`);
  }
  const { size } = placing;
  const fitted = taken.map(({ page, plate }) => {
    const box = drawingBox(page.drawing);
    if (!box || (!size && placing.x === undefined && placing.y === undefined)) {
      return { page, plate, scale: 1 };
    }
    const side =
      size?.by === "width"
        ? box.width
        : size?.by === "height"
          ? box.height
          : Math.max(box.width, box.height);
    if (size && side <= 0) {
      throw new Error(
        `Page ${page.number} draws nothing with a ${size.by} to size it by.`,
      );
    }
    const scale = size ? size.mm / side : 1;
    const [x, y] = [placing.x ?? box.x, placing.y ?? box.y];
    return {
      page: placedPage(page, [
        scale,
        0,
        0,
        scale,
        x - box.x * scale,
        y - box.y * scale,
      ]),
      plate,
      scale,
    };
  });
  const objects = fitted.map(({ page, plate }) => {
    const [dx, dy] = plateCornerOf(document, plate);
    const read = pageObjects(page);
    const moved = <T extends { transform: Matrix }>(object: T): T => {
      const [a, b, c, d, e, f] = object.transform;
      return { ...object, transform: [a, b, c, d, tidy(e + dx), tidy(f + dy)] };
    };
    return {
      shapes: read.shapes.map(moved),
      dashed: read.dashed,
      pictures: read.pictures.map(moved),
    };
  });
  const shapes = objects.flatMap((each) => each.shapes);
  const dashed = objects.flatMap((each) => each.dashed);
  const pictures = objects.flatMap((each) => each.pictures);
  if (shapes.length + pictures.length === 0) {
    throw new Error("It has no shapes that Promptline can draw.");
  }
  const { next: fresh } = newIds(document);
  // The kinds of lines, a layer for each: a colour, and the dashed lines of a colour.
  const kinds = shapes.map(
    (shape, at) => `${colorKey(shape.style)}${dashed[at] ? " dashed" : ""}`,
  );
  const lines = [...new Set(given ? [] : kinds)].map((kind) => {
    const [color = "", dash] = kind.split(" ");
    return { kind, color, dash: dash !== undefined };
  });
  const colors = new Set(lines.map(({ color }) => color));
  const layers: Layer[] = lines.map(({ color, dash }) => ({
    id: fresh("layer"),
    name: [
      title,
      ...(colors.size === 1 ? [] : [color]),
      ...(dash ? [names.dashed] : []),
    ].join(" "),
    visible: true,
    locked: false,
    process: "none",
    objects: [],
  }));
  const pictureLayer: Layer | null =
    pictures.length > 0 && !given
      ? {
          id: fresh("layer"),
          name: `${title} ${names.pictures}`,
          visible: true,
          locked: false,
          process: "engrave-raster",
          objects: [],
        }
      : null;
  const all = pictureLayer ? [...layers, pictureLayer] : layers;
  const counts = new Map<Id, number>();
  const operations: Operation[] = [];
  if (taken.length > 1) {
    operations.push({ type: "set-plates", plates: plates + taken.length - 1 });
  }
  all.forEach((layer, at) => {
    operations.push({
      type: "add-layer",
      layer,
      index: document.layers.length + at,
    });
  });
  if (given) {
    counts.set(given.id, given.objects.length);
  }
  const put = (layer: Id, object: DrawObject) => {
    const index = counts.get(layer) ?? 0;
    counts.set(layer, index + 1);
    operations.push({ type: "add-object", layer, index, object });
  };
  const layerOf = new Map(
    lines.map(({ kind }, at) => [kind, layers[at] as Layer]),
  );
  for (const [at, shape] of shapes.entries()) {
    const layer = given ?? (layerOf.get(kinds[at] as string) as Layer);
    put(layer.id, {
      ...shape,
      id: fresh(shape.kind),
      process: null,
    } as DrawObject);
  }
  for (const picture of pictures) {
    put((given ?? (pictureLayer as Layer)).id, {
      ...picture,
      id: fresh("image"),
      process: null,
    } as DrawObject);
  }
  return {
    label: `Import ${title}`,
    operations,
    layers: given
      ? [
          {
            id: given.id,
            name: given.name,
            color: null,
            objects: shapes.length + pictures.length,
          },
        ]
      : all.map((layer, at) => ({
          id: layer.id,
          name: layer.name,
          color: lines[at]?.color ?? null,
          objects: counts.get(layer.id) as number,
        })),
    plates: fitted.map(({ page, plate, scale }) => {
      const box = drawingBox(page.drawing);
      const [dx, dy] = plateCornerOf(document, plate);
      return {
        page: page.number,
        plate,
        scale: tidy(scale),
        box: box && {
          x: tidy(box.x + dx),
          y: tidy(box.y + dy),
          width: tidy(box.width),
          height: tidy(box.height),
        },
      };
    }),
    pagesLeft,
  };
}
