/**
 * The large projects of the performance benchmark, made up from numbers alone: sizes
 * S to XL of pictures at 500 pixels per inch, paths, plates, print passes, alignment
 * marks and a long chat, as a user's project grows over months. Nothing in them is of
 * a real user. The pixels of the pictures come from the caller, which draws the four
 * looks of pictureLooks in the window (pictures.mjs) or, in the unit tests, gives a
 * header of their size alone; each picture is a look with bytes of its own. Everything
 * else is the same for the same size, run after run.
 */

import { crc32 } from "node:zlib";
import type { ChatEntry, ChatLog } from "../../src/shared/chat-log.ts";
import { marksEdit } from "../../src/shared/document/align-marks.ts";
import { packProject } from "../../src/shared/document/file.ts";
import {
  type Document,
  type DrawObject,
  FORMAT_VERSION,
  type Group,
  type Id,
  type Layer,
  type Picture,
  type Process,
  plateArtboard,
  plateCornerOf,
} from "../../src/shared/document/model.ts";
import { applyAll } from "../../src/shared/document/operations.ts";
import { ppiSize } from "../../src/shared/document/ppi.ts";
import { coverKey } from "../../src/shared/document/step-prints.ts";
import { longChatEntries } from "../long-chat.ts";

/** The sizes of the benchmark, from a small project to twice the user's largest. */
export const BENCH_SIZES = ["S", "M", "L", "XL"] as const;
export type BenchSize = (typeof BENCH_SIZES)[number];

/** What a project of a size holds. */
export interface BenchShape {
  /** Pictures at 500 pixels per inch, each with the smaller picture it came as. */
  readonly pictures: number;
  /** Outlines of parts with finger joints, holes and curves. */
  readonly paths: number;
  /** Texts engraved on the parts. */
  readonly texts: number;
  /** Plates of the artboard's size, side by side. */
  readonly plates: number;
  /** The last plates, printed on the O1 with print passes and alignment marks. */
  readonly printed: number;
  /** Entries of the chat, with small pictures, views and guides as a user's has. */
  readonly chat: number;
  /** Pictures of the chat at the size they came, the drawing's originals. */
  readonly chatPictures: number;
}

/**
 * The sizes: S small, M a project of some weeks, L as large as the user's model
 * airplane of 43 pictures and 62 MB, XL twice L.
 */
export const BENCH_SHAPES: Readonly<Record<BenchSize, BenchShape>> = {
  S: {
    pictures: 5,
    paths: 200,
    texts: 5,
    plates: 1,
    printed: 0,
    chat: 100,
    chatPictures: 1,
  },
  M: {
    pictures: 20,
    paths: 2_000,
    texts: 20,
    plates: 4,
    printed: 1,
    chat: 500,
    chatPictures: 5,
  },
  L: {
    pictures: 45,
    paths: 10_000,
    texts: 100,
    plates: 10,
    printed: 2,
    chat: 2_000,
    chatPictures: 20,
  },
  XL: {
    pictures: 90,
    paths: 20_000,
    texts: 200,
    plates: 20,
    printed: 4,
    chat: 4_000,
    chatPictures: 40,
  },
};

/** A look of the pictures to draw: its size in mm and in pixels, and how it looks. */
export interface PictureLook {
  readonly widthMm: number;
  readonly heightMm: number;
  /** Its pixels at 500 pixels per inch of its size in mm. */
  readonly width: number;
  readonly height: number;
  /** The pixels of the picture it came as, a generated one of 1024 on its longer side. */
  readonly unscaledWidth: number;
  readonly unscaledHeight: number;
  /** A PNG, clear round its motif, rather than a JPEG. */
  readonly alpha: boolean;
  readonly seed: number;
}

/** A picture of a project: its id, its plate and the look whose pixels it has. */
export interface PictureSpec extends PictureLook {
  readonly id: Id;
  readonly plate: number;
  /** Its place in pictureLooks(). */
  readonly look: number;
}

/** A picture drawn: its pixels at 500 PPI and those it came as, each as a data URL. */
export interface MadePicture {
  readonly src: string;
  readonly unscaled: string;
}

/** Numbers between 0 and 1 from a seed, the same ones each time (mulberry32). */
export function randomOf(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number in mm as the path data has it, to a hundredth. */
const mm = (value: number) => String(Math.round(value * 100) / 100);

/**
 * The outline of a part of `width` by `height` mm from its top left corner: finger
 * joints along its top and bottom, rounded corners, and a hole or a curve inside,
 * some forty commands, as the parts of a box or a model kit have.
 */
export function partPath(
  random: () => number,
  width: number,
  height: number,
): string {
  const corner = Math.min(1.5, width / 10);
  // Teeth at least 2 mm wide, two to six of them where the part is wide enough, and
  // webs of 3 mm at least round a hole, which the check of the design lets pass.
  const room = Math.floor(((width - 2 * corner) / 2 - 1) / 2);
  const teeth = Math.max(1, Math.min(room, 2 + Math.floor(random() * 5)));
  const depth = Math.min(3, height / 6);
  const step = (width - 2 * corner) / (teeth * 2 + 1);
  const parts = [`M${mm(corner)} 0`];
  for (let at = 0; at < teeth; at += 1) {
    const x = corner + step * (at * 2 + 1);
    parts.push(
      `L${mm(x)} 0`,
      `L${mm(x)} ${mm(depth)}`,
      `L${mm(x + step)} ${mm(depth)}`,
      `L${mm(x + step)} 0`,
    );
  }
  parts.push(
    `L${mm(width - corner)} 0`,
    `A${mm(corner)} ${mm(corner)} 0 0 1 ${mm(width)} ${mm(corner)}`,
    `L${mm(width)} ${mm(height - corner)}`,
    `A${mm(corner)} ${mm(corner)} 0 0 1 ${mm(width - corner)} ${mm(height)}`,
  );
  for (let at = teeth - 1; at >= 0; at -= 1) {
    const x = corner + step * (at * 2 + 1);
    parts.push(
      `L${mm(x + step)} ${mm(height)}`,
      `L${mm(x + step)} ${mm(height - depth)}`,
      `L${mm(x)} ${mm(height - depth)}`,
      `L${mm(x)} ${mm(height)}`,
    );
  }
  parts.push(
    `L${mm(corner)} ${mm(height)}`,
    `A${mm(corner)} ${mm(corner)} 0 0 1 0 ${mm(height - corner)}`,
    `L0 ${mm(corner)}`,
    `A${mm(corner)} ${mm(corner)} 0 0 1 ${mm(corner)} 0`,
    "Z",
  );
  const cx = width / 2;
  const cy = height / 2;
  const r = Math.min(width, height) / 2 - depth - 3;
  if (r < 0.5) {
    return parts.join(" ");
  }
  if (random() < 0.5) {
    // A round hole, for an axle.
    parts.push(
      `M${mm(cx + r)} ${mm(cy)}`,
      `A${mm(r)} ${mm(r)} 0 1 0 ${mm(cx - r)} ${mm(cy)}`,
      `A${mm(r)} ${mm(r)} 0 1 0 ${mm(cx + r)} ${mm(cy)}`,
      "Z",
    );
  } else {
    // A curved cut-out, of Béziers.
    const k = r * (0.6 + random() * 0.6);
    parts.push(
      `M${mm(cx - r)} ${mm(cy)}`,
      `C${mm(cx - r)} ${mm(cy - k)} ${mm(cx + r)} ${mm(cy - k)} ${mm(cx + r)} ${mm(cy)}`,
      `C${mm(cx + r)} ${mm(cy + k)} ${mm(cx - r)} ${mm(cy + k)} ${mm(cx - r)} ${mm(cy)}`,
      "Z",
    );
  }
  return parts.join(" ");
}

/**
 * The outline of a text as the font gave it, made up: a box for each letter, which
 * the canvas draws and the check takes as outlined, as a text that the agent added
 * has its outline once the window laid it out.
 */
export function letterBoxes(text: string, size: number): string {
  const width = size * 0.55;
  return [...text]
    .flatMap((letter, at) =>
      letter === " "
        ? []
        : [
            `M${mm(at * width)} ${mm(-size * 0.7)}h${mm(width * 0.8)}v${mm(size * 0.7)}h${mm(-width * 0.8)}Z`,
          ],
    )
    .join(" ");
}

const NO_STYLE = { fill: null, stroke: null, strokeWidth: 0 } as const;

/** The layer of a process, empty, as the project's layers are made. */
function layerOf(id: Id, name: string, process: Process): Layer {
  return { id, name, visible: true, locked: false, process, objects: [] };
}

/** The ids of the plates that the O1 prints, the last ones of the project. */
function printedPlates(shape: BenchShape): Set<number> {
  return new Set(
    Array.from({ length: shape.printed }, (_, at) => shape.plates - 1 - at),
  );
}

/** The document of a size before its pictures: artboard, plates and their machines. */
function emptyOf(shape: BenchShape): Document {
  const printed = printedPlates(shape);
  const machines = Array.from({ length: shape.plates }, (_, at) =>
    printed.has(at) ? "o1" : "",
  );
  while (machines.at(-1) === "") {
    machines.pop();
  }
  return {
    version: FORMAT_VERSION,
    units: "mm",
    artboard: { width: 615, height: 320, machine: "x1" },
    layers: [],
    objects: {},
    plates: shape.plates,
    plateNames: Array.from({ length: shape.plates }, (_, at) =>
      printed.has(at) ? `Print ${at + 1}` : `Plate ${at + 1}`,
    ),
    ...(machines.length > 0 ? { plateMachines: machines } : {}),
  };
}

/**
 * The sizes and kinds of the pictures, which the window draws once each: three JPEGs
 * of a landscape, a portrait and a square, and a PNG clear round its motif, of 45 to
 * 70 mm, about 1000 to 1400 pixels a side at 500 pixels per inch.
 */
const LOOKS = [
  { widthMm: 70, heightMm: 50, alpha: false, seed: 7 },
  { widthMm: 45, heightMm: 65, alpha: false, seed: 108 },
  { widthMm: 60, heightMm: 60, alpha: false, seed: 209 },
  { widthMm: 55, heightMm: 55, alpha: true, seed: 310 },
] as const;

/** The longest side of a picture, in mm, below which the parts start. */
const TALLEST = Math.max(...LOOKS.map((look) => look.heightMm));

/** The looks of the pictures with their pixels, to draw, the same for every size. */
export function pictureLooks(): PictureLook[] {
  return LOOKS.map((look) => {
    const pixels = ppiSize({
      kind: "image",
      width: look.widthMm,
      height: look.heightMm,
      transform: [1, 0, 0, 1, 0, 0],
    } as unknown as Picture);
    const longer = Math.max(look.widthMm, look.heightMm);
    return {
      ...look,
      width: pixels.width,
      height: pixels.height,
      unscaledWidth: Math.round((1024 * look.widthMm) / longer),
      unscaledHeight: Math.round((1024 * look.heightMm) / longer),
    };
  });
}

/**
 * The pictures of a size on their plates in turn, each of the looks in turn, so
 * every fourth a PNG, on every plate.
 */
export function pictureSpecs(size: BenchSize): PictureSpec[] {
  const shape = BENCH_SHAPES[size];
  const looks = pictureLooks();
  return Array.from({ length: shape.pictures }, (_, at) => {
    // Each round of the plates a look further, so that every plate has each look.
    const look = (at + Math.floor(at / shape.plates)) % looks.length;
    return {
      ...(looks[look] as PictureLook),
      id: `picture-${at + 1}`,
      plate: at % shape.plates,
      look,
    };
  });
}

/**
 * A picture of a look made a file of its own: the same pixels with a comment that
 * names it at its start and at its end, as chunks tEXt after the header of a PNG and
 * before its end, a segment COM after the header of a JPEG and the name after its end,
 * which decoders pass over. So no two pictures of a project have the same bytes, as no
 * two of a user's have, at their start or at their end, which some caches and keys of
 * the app read; each is read, decoded and kept by itself.
 */
export function markedPicture(url: string, mark: string): string {
  const comma = url.indexOf(",");
  const bytes = Buffer.from(url.slice(comma + 1), "base64");
  const text = Buffer.from(`Bench ${mark}`, "latin1");
  let marked: Buffer;
  if (bytes[0] === 0x89) {
    const body = Buffer.concat([Buffer.from("tEXtComment\0", "latin1"), text]);
    const chunk = Buffer.alloc(body.length + 8);
    chunk.writeUInt32BE(body.length - 4, 0);
    body.copy(chunk, 4);
    chunk.writeUInt32BE(crc32(body), body.length + 4);
    // The chunk IHDR ends at byte 33, the chunk IEND takes the last 12.
    const end =
      bytes.subarray(-8, -4).toString("latin1") === "IEND"
        ? bytes.length - 12
        : bytes.length;
    marked = Buffer.concat([
      bytes.subarray(0, 33),
      chunk,
      bytes.subarray(33, end),
      chunk,
      bytes.subarray(end),
    ]);
  } else {
    // After the segment APP0 of JFIF, where it starts the JPEG.
    const at =
      bytes[2] === 0xff && bytes[3] === 0xe0 ? 4 + bytes.readUInt16BE(4) : 2;
    const segment = Buffer.alloc(text.length + 4);
    segment.writeUInt16BE(0xfffe, 0);
    segment.writeUInt16BE(text.length + 2, 2);
    text.copy(segment, 4);
    marked = Buffer.concat([
      bytes.subarray(0, at),
      segment,
      bytes.subarray(at),
      text,
    ]);
  }
  return `${url.slice(0, comma + 1)}${marked.toString("base64")}`;
}

/** The pictures of a size from those of the looks, each with bytes of its own. */
export function benchPictures(
  size: BenchSize,
  looks: readonly MadePicture[],
): MadePicture[] {
  return pictureSpecs(size).map((spec) => {
    const look = looks[spec.look] as MadePicture;
    return {
      src: markedPicture(look.src, spec.id),
      unscaled: markedPicture(look.unscaled, `${spec.id} unscaled`),
    };
  });
}

/** The parts of a project placed on its plates, in a grid round the pictures. */
function placed(
  shape: BenchShape,
  document: Document,
  specs: readonly PictureSpec[],
  made: readonly MadePicture[],
): {
  objects: Record<Id, DrawObject>;
  layers: Layer[];
  groups: Record<Id, Group>;
} {
  const random = randomOf(4242 + shape.paths);
  const printed = printedPlates(shape);
  const cut = layerOf("layer-cut", "Cut", "cut");
  const score = layerOf("layer-score", "Score", "score");
  const engrave = layerOf("layer-engrave", "Engrave", "engrave-vector");
  const pictures = layerOf("layer-pictures", "Pictures", "engrave-raster");
  const print = layerOf("layer-print", "Print", "print-and-cut");
  const objects: Record<Id, DrawObject> = {};
  const groups: Record<Id, Group> = {};
  const push = (layer: Layer, object: DrawObject) => {
    objects[object.id] = object;
    (layer.objects as Id[]).push(object.id);
  };
  // The pictures in a row along the top of their plates.
  const lefts = new Map<number, number>();
  // A printed plate keeps a margin round its design for the alignment marks.
  const inset = (plate: number) => (printed.has(plate) ? 15 : 5);
  specs.forEach((spec, at) => {
    const [left, top] = plateCornerOf(document, spec.plate);
    const onPrint = printed.has(spec.plate);
    const x = lefts.get(spec.plate) ?? inset(spec.plate);
    lefts.set(spec.plate, x + spec.widthMm + 3);
    const own = made[at] as MadePicture;
    const picture = {
      id: spec.id,
      kind: "image",
      name: `Decal ${at + 1}`,
      transform: [1, 0, 0, 1, left + x, top + inset(spec.plate)],
      style: NO_STYLE,
      process: null,
      width: spec.widthMm,
      height: spec.heightMm,
      src: own.src,
      unscaled: own.unscaled,
    } as Picture;
    // Printed in passes, each with the share of the picture that its mask covers as
    // the app measured it once, as a project that the user printed before keeps it.
    const passes = (
      [
        { ink: "white", mask: { start: "printed" } },
        { ink: "color", mask: { start: "all" } },
        { ink: "varnish", mask: { start: "printed", grow: -0.2 } },
      ] as const
    ).map((pass, step) => ({
      ...pass,
      covers: {
        share: [0.8, 1, 0.7][step] as number,
        key: coverKey(picture, pass),
      },
    }));
    push(
      onPrint ? print : pictures,
      onPrint ? ({ ...picture, passes: { passes } } as Picture) : picture,
    );
  });
  // The parts in a grid below the pictures, a group of up to twenty for each
  // assembly; on a printed plate, the outline of each picture cut after its print.
  const perPlate = Math.ceil(shape.paths / shape.plates);
  let made1 = 0;
  for (let plate = 0; plate < shape.plates; plate += 1) {
    const [left, top] = plateCornerOf(document, plate);
    const board = plateArtboard(document, plate);
    const margin = inset(plate);
    const first = margin + TALLEST + 5;
    const count = Math.min(perPlate, shape.paths - made1);
    const across = Math.max(1, Math.floor(Math.sqrt(count * 2.2)));
    const cell = Math.min(
      (board.width - 2 * margin) / across,
      (board.height - first - margin) / Math.ceil(count / across),
    );
    for (let at = 0; at < count; at += 1) {
      const n = made1 + at + 1;
      const id = `part-${n}`;
      const width = cell * (0.55 + random() * 0.15);
      const height = cell * (0.45 + random() * 0.2);
      const group = `assembly-${Math.ceil(n / 20)}`;
      groups[group] ??= { id: group, name: `Assembly ${Math.ceil(n / 20)}` };
      push(n % 10 === 0 ? score : cut, {
        id,
        kind: "path",
        name: `Part ${n}`,
        transform: [
          1,
          0,
          0,
          1,
          left + margin + (at % across) * cell,
          top + first + Math.floor(at / across) * cell,
        ],
        style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
        process: null,
        group,
        d: partPath(random, width, height),
      });
    }
    made1 += count;
  }
  // The labels in the strip between the pictures and the parts, on none of either.
  for (let at = 0; at < shape.texts; at += 1) {
    const plate = at % shape.plates;
    const [left, top] = plateCornerOf(document, plate);
    const board = plateArtboard(document, plate);
    push(engrave, {
      id: `text-${at + 1}`,
      kind: "text",
      name: `Label ${at + 1}`,
      transform: [
        1,
        0,
        0,
        1,
        left + 20 + ((at % 7) * (board.width - 80)) / 6,
        top + inset(plate) + TALLEST + 3.5,
      ],
      style: { fill: "#000000", stroke: null, strokeWidth: 0 },
      process: null,
      text: `Part ${at + 1}`,
      fontFamily: "Inter",
      fontSize: 4,
      d: letterBoxes(`Part ${at + 1}`, 4),
    });
  }
  // The outline of each printed picture, cut after the O1 printed it.
  specs.forEach((spec) => {
    if (!printed.has(spec.plate)) {
      return;
    }
    const picture = objects[spec.id] as Picture;
    const [, , , , x, y] = picture.transform;
    push(cut, {
      id: `${spec.id}-outline`,
      kind: "rect",
      name: `Outline of ${picture.name}`,
      transform: [1, 0, 0, 1, x - 1, y - 1],
      style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
      process: null,
      width: spec.widthMm + 2,
      height: spec.heightMm + 2,
      cornerRadius: 2,
    });
  });
  const layers = [pictures, print, engrave, score, cut].filter(
    (layer) => layer.objects.length > 0,
  );
  return { objects, layers, groups };
}

/**
 * The document of a size with its pictures, in the order of pictureSpecs: plates of
 * the X1 with parts, texts and engraved pictures, and the last plates printed on the
 * O1, each picture in three passes, white, colour and varnish, framed by alignment
 * marks for the cut after the print.
 */
export function benchDocument(
  size: BenchSize,
  made: readonly MadePicture[],
): Document {
  const shape = BENCH_SHAPES[size];
  const specs = pictureSpecs(size);
  if (made.length !== specs.length) {
    throw new Error(
      `Size ${size} has ${specs.length} pictures, not ${made.length}.`,
    );
  }
  const empty = emptyOf(shape);
  const { objects, layers, groups } = placed(shape, empty, specs, made);
  let document: Document = { ...empty, layers, objects, groups };
  for (const plate of printedPlates(shape)) {
    const marks = marksEdit(document, plate);
    if (marks.result === "placed") {
      document = applyAll(document, marks.operations).document;
    }
  }
  return document;
}

/**
 * The chat of a size: a long one as a user's grows over weeks, whose pictures kept
 * now and then are the drawing's pictures as they came, at their whole size.
 */
export function benchChat(
  size: BenchSize,
  made: readonly MadePicture[],
): ChatLog {
  const shape = BENCH_SHAPES[size];
  let kept = 0;
  const entries = longChatEntries(shape.chat).map((entry): ChatEntry => {
    if (entry.type !== "picture" || kept >= shape.chatPictures) {
      return entry;
    }
    const picture = made[kept % made.length] as MadePicture;
    kept += 1;
    return { type: "picture", src: picture.unscaled };
  });
  return { session: "bench-session", entries };
}

/** The project file of a size, as the app saves it. */
export function benchProject(
  size: BenchSize,
  made: readonly MadePicture[],
  app = "0.0.0",
): Uint8Array {
  // A fixed time, so that the same numbers make the same bytes.
  return packProject(
    benchDocument(size, made),
    app,
    benchChat(size, made),
    new Date(2026, 0, 1),
  );
}

/** How many bytes of data URLs a document holds in its pictures. */
export function pictureBytes(document: Document): number {
  let bytes = 0;
  for (const object of Object.values(document.objects)) {
    if (object.kind === "image") {
      bytes +=
        object.src.length +
        (object.unscaled?.length ?? 0) +
        (object.original?.length ?? 0);
    }
  }
  return bytes;
}
