/**
 * Each object of a crystal as columns: for each cell of a grid on the front of the
 * block, the spans of depth that the object fills there, each from its front to its
 * back in mm behind the front face, and the share of its points that it keeps, its
 * tone. A flat object is a span of no depth, an extrusion a span as deep as it is, a
 * relief a span of no depth at the depth of each pixel, and a solid a closed body round
 * its middle, as thick as the depth map is near and rounded at its rim. A model of 3D,
 * which crosses a column several times, has several spans there. Plain functions of the
 * document and of the pixels of its pictures, for the thread of the work and the tests.
 */
import {
  CRYSTAL_FILLS,
  type CrystalFill,
  FLAT,
  FORM_DEPTH,
  LAYER_GAP,
} from "../document/crystal.ts";
import type {
  Crystal,
  CrystalLook,
  DrawObject,
  Picture,
} from "../document/model.ts";
import { type Bounds, boundsOf, outlinesOf } from "../document/region.ts";
import type { Pixels } from "../png.ts";
import {
  cloudPoints,
  fieldColumns,
  meshColumns,
  model3dOf,
  placeModel,
} from "./model3d.ts";
import {
  distanceInside,
  filled,
  type Grid,
  gridOver,
  stroked,
} from "./raster.ts";

/** An object of the crystal as columns of spans on a grid, as this file says. */
export interface Columns {
  readonly grid: Grid;
  /** For each cell, the index of its first span; one more at the end. */
  readonly start: Uint32Array;
  /** The spans, each its front and its back in mm behind the front face. */
  readonly spans: Float32Array;
  /** For each cell, the share of its points that the crystal keeps, from 0 to 1. */
  readonly tone: Float32Array;
}

/** An object of the crystal as the points are made of it. */
export interface Piece {
  readonly id: string;
  readonly name: string;
  readonly columns: Columns;
  /** Whether a solid shows only its surface or is filled throughout. */
  readonly fill: CrystalFill;
  /** Whether its front is dithered by its tone, as a picture's is, rather than kept at random. */
  readonly dither: boolean;
  /** How many layers a flat object takes, and how far apart, in mm. */
  readonly layers: number;
  readonly gap: number;
  /** The points of a cloud, in mm of the block, which come as they are, and the share kept. */
  readonly cloud?: Float32Array;
  readonly density?: number;
}

/** The block of a plate: its size and the crystal of the artboard. */
export interface Block extends Crystal {
  readonly width: number;
  readonly height: number;
}

/** The pixels of a picture, by its data URL; null where they can't be read. */
export type PixelsOf = (src: string) => Pixels | null;

/** The share of the depth of a solid that its farthest part still takes, so that nothing of it is a sheet. */
const SOLID_BASE = 0.25;

/** The nearness of a depth map under which a solid leaves the background out where none is given. */
const SOLID_CUT = 0.06;

/**
 * How high a rim of a circle stands at a share of its radius in from the edge: 0 at
 * the edge, 1 a radius in and beyond, so that a disc swells to a ball.
 */
export function rounded(share: number): number {
  const at = Math.min(1, share);
  return Math.sqrt(at * (2 - at));
}

/** The columns of a grid from one span per cell, NaN for a cell without one. */
export function oneSpan(
  grid: Grid,
  front: Float32Array,
  back: Float32Array,
  tone: Float32Array,
): Columns {
  const cells = grid.columns * grid.rows;
  const start = new Uint32Array(cells + 1);
  let count = 0;
  for (let cell = 0; cell < cells; cell += 1) {
    start[cell] = count;
    if (!Number.isNaN(front[cell] as number)) {
      count += 1;
    }
  }
  start[cells] = count;
  const spans = new Float32Array(count * 2);
  let at = 0;
  for (let cell = 0; cell < cells; cell += 1) {
    if (!Number.isNaN(front[cell] as number)) {
      spans[at] = front[cell] as number;
      spans[at + 1] = back[cell] as number;
      at += 2;
    }
  }
  return { grid, start, spans, tone };
}

/** A matrix of a picture turned round: from the artboard to the picture's own mm. */
function inverse([a, b, c, d, e, f]: readonly number[]): (
  x: number,
  y: number,
) => [number, number] {
  const det = (a as number) * (d as number) - (b as number) * (c as number);
  return (x, y) => [
    ((d as number) * (x - (e as number)) -
      (c as number) * (y - (f as number))) /
      det,
    (-(b as number) * (x - (e as number)) +
      (a as number) * (y - (f as number))) /
      det,
  ];
}

/**
 * The grey and the cover of a picture at a point of the artboard, each from 0 to 1, by
 * its nearest pixel; [0, 0] off it.
 */
function sampler(
  picture: Picture,
  pixels: Pixels,
): (x: number, y: number) => readonly [number, number] {
  const local = inverse(picture.transform);
  return (x, y) => {
    const [u, v] = local(x, y);
    const column = Math.floor((u / picture.width) * pixels.width);
    const row = Math.floor((v / picture.height) * pixels.height);
    if (
      column < 0 ||
      row < 0 ||
      column >= pixels.width ||
      row >= pixels.height
    ) {
      return [0, 0];
    }
    const at = (row * pixels.width + column) * 4;
    const { rgba } = pixels;
    const grey =
      (0.2126 * (rgba[at] as number) +
        0.7152 * (rgba[at + 1] as number) +
        0.0722 * (rgba[at + 2] as number)) /
      255;
    return [grey, (rgba[at + 3] as number) / 255];
  };
}

/** The box of an object on the plate, cut to the front of the block; null where nothing of it lies there. */
function boxOn(
  object: DrawObject,
  block: Block,
  origin: readonly [number, number],
): Bounds | null {
  const corners =
    object.kind === "image"
      ? [
          [0, 0],
          [object.width, 0],
          [object.width, object.height],
          [0, object.height],
        ].map(([x, y]) => {
          const [a, b, c, d, e, f] = object.transform;
          return [
            a * (x as number) + c * (y as number) + e - origin[0],
            b * (x as number) + d * (y as number) + f - origin[1],
          ] as [number, number];
        })
      : (() => {
          const { loops, lines } = outlinesOf(object);
          const half = object.style.stroke ? object.style.strokeWidth / 2 : 0;
          return [...loops, ...lines].flatMap((line) =>
            line.flatMap(([x, y]) => [
              [x - origin[0] - half, y - origin[1] - half] as [number, number],
              [x - origin[0] + half, y - origin[1] + half] as [number, number],
            ]),
          );
        })();
  const box = boundsOf([corners]);
  if (!box) {
    return null;
  }
  const left = Math.max(0, box.x);
  const top = Math.max(0, box.y);
  const right = Math.min(block.width, box.x + box.width);
  const bottom = Math.min(block.height, box.y + box.height);
  return right > left && bottom > top
    ? { x: left, y: top, width: right - left, height: bottom - top }
    : null;
}

/** The depth of the middle of an object and how deep it reaches, in mm, by its look and the block. */
export function placeOf(
  look: CrystalLook,
  block: Block,
): { readonly z: number; readonly depth: number } {
  return {
    z: look.z ?? block.depth / 2,
    depth: look.form === "flat" ? 0 : (look.depth ?? FORM_DEPTH[look.form]),
  };
}

/**
 * The cover of a shape, a text or a line on the grid, 1 for each cell inside its fill
 * or within its stroke: its loops filled where it is filled, its lines and, where it
 * has a stroke, its loops too stroked.
 */
function shapeCover(
  object: DrawObject,
  grid: Grid,
  origin: readonly [number, number],
): Uint8Array {
  const shift = (lines: readonly (readonly (readonly [number, number])[])[]) =>
    lines.map((line) =>
      line.map(([x, y]) => [x - origin[0], y - origin[1]] as [number, number]),
    );
  const { loops, lines } = outlinesOf(object);
  const cover = new Uint8Array(grid.columns * grid.rows);
  const fills =
    object.style.fill !== null ||
    (object.style.gradient !== undefined && object.style.gradient !== null);
  if (fills) {
    filled(grid, shift(loops), cover);
  }
  const strokes = object.style.stroke !== null || !fills;
  stroked(
    grid,
    shift([
      ...lines,
      ...(strokes
        ? loops.map((loop) => [...loop, loop[0] as [number, number]])
        : []),
    ]),
    object.style.stroke !== null ? object.style.strokeWidth : 0,
    cover,
  );
  return cover;
}

/**
 * The tone and the nearness of a picture on the grid: its light, or its dark where the
 * look inverts it, as the share of points, and its grey, or that of its depth map, as
 * how near; a depth map takes its tone from the picture that it was made from, where
 * that is still there, and every cell its full tone where the look is even.
 */
function pictureField(
  picture: Picture,
  grid: Grid,
  origin: readonly [number, number],
  look: CrystalLook,
  pixels: PixelsOf,
  source: Picture | undefined,
): { cover: Uint8Array; tone: Float32Array; near: Float32Array } | null {
  const own = pixels(
    picture.depth ? (picture.original ?? picture.src) : picture.src,
  );
  if (!own) {
    return null;
  }
  const sample = sampler(picture, own);
  const from = source && pixels(source.src);
  const toneOf = source && from ? sampler(source, from) : null;
  const cells = grid.columns * grid.rows;
  const cover = new Uint8Array(cells);
  const tone = new Float32Array(cells);
  const near = new Float32Array(cells);
  const flipNear = picture.depth?.invert === true;
  for (let row = 0; row < grid.rows; row += 1) {
    for (let column = 0; column < grid.columns; column += 1) {
      const x = grid.x + (column + 0.5) * grid.pitch + origin[0];
      const y = grid.y + (row + 0.5) * grid.pitch + origin[1];
      const [grey, alpha] = sample(x, y);
      if (alpha < 0.5) {
        continue;
      }
      const cell = row * grid.columns + column;
      cover[cell] = 1;
      near[cell] = flipNear ? 1 - grey : grey;
      const light = picture.depth
        ? toneOf
          ? (toneOf(x, y)[0] as number)
          : 1
        : grey;
      tone[cell] = look.even ? 1 : look.invert ? 1 - light : light;
    }
  }
  return { cover, tone, near };
}

/**
 * The columns of an object in the block, by its look: null where nothing of it lies on
 * the front of the block, or its picture can't be read. `origin` is the corner of the
 * plate on the artboard, so that the columns lie in mm of the block.
 */
export function columnsOf(
  object: DrawObject,
  block: Block,
  origin: readonly [number, number],
  pixels: PixelsOf,
  source?: Picture,
): Columns | null {
  const look = object.crystal ?? FLAT;
  const box = boxOn(object, block, origin);
  if (!box) {
    return null;
  }
  const grid = gridOver(box, block.pitch);
  const cells = grid.columns * grid.rows;
  if (object.kind === "image" && object.model) {
    const model = model3dOf(object.model);
    const place = placeModel(model, object, look, block, origin);
    const tone = look.density ?? 1;
    return model.field
      ? fieldColumns(model, place, grid, tone)
      : meshColumns(
          model.mesh as NonNullable<typeof model.mesh>,
          place,
          grid,
          tone,
        );
  }
  const field =
    object.kind === "image"
      ? pictureField(object, grid, origin, look, pixels, source)
      : (() => {
          const cover = shapeCover(object, grid, origin);
          return { cover, tone: new Float32Array(cells).fill(1), near: null };
        })();
  if (!field) {
    return null;
  }
  const { cover, tone } = field;
  const { z, depth } = placeOf(look, block);
  const front = new Float32Array(cells).fill(Number.NaN);
  const back = new Float32Array(cells).fill(Number.NaN);
  const density = look.density ?? 1;
  // A picture in relief or as a solid leaves out what its depth map sets far behind,
  // as its background; a solid of a picture, by default, the farthest few percent.
  const cut =
    look.cut ??
    (object.kind === "image" && look.form === "solid" ? SOLID_CUT : 0);
  // How far each cell lies inside the outline, in mm, to round the rim of a solid.
  const inside =
    look.form === "solid" || (look.form === "relief" && !field.near)
      ? distanceInside(grid, cover)
      : null;
  const rim = Math.max(depth / 2, block.pitch);
  for (let cell = 0; cell < cells; cell += 1) {
    if (!cover[cell]) {
      continue;
    }
    const near = field.near
      ? (field.near[cell] as number)
      : // A shape in relief or as a solid swells from its outline, round as a ball.
        rounded(((inside?.[cell] ?? 0) * block.pitch) / rim);
    if (near < cut && look.form !== "flat" && look.form !== "extrude") {
      continue;
    }
    switch (look.form) {
      case "flat":
        front[cell] = z;
        back[cell] = z;
        break;
      case "extrude":
        front[cell] = z - depth / 2;
        back[cell] = z + depth / 2;
        break;
      case "relief":
        front[cell] = z - depth / 2 + (1 - near) * depth;
        back[cell] = front[cell] as number;
        break;
      case "solid": {
        const round = rounded(
          (((inside as Float32Array)[cell] as number) * block.pitch) / rim,
        );
        const half =
          (depth / 2) *
          (field.near ? SOLID_BASE + (1 - SOLID_BASE) * near : 1) *
          round;
        front[cell] = z - half;
        back[cell] = z + half;
        break;
      }
    }
    tone[cell] = (tone[cell] as number) * density;
  }
  return oneSpan(grid, front, back, tone);
}

/** The piece of an object, its columns and how its points are made; null where it makes none. */
export function pieceOf(
  object: DrawObject,
  block: Block,
  origin: readonly [number, number],
  pixels: PixelsOf,
  source?: Picture,
): Piece | null {
  const look = object.crystal ?? FLAT;
  if (
    object.kind === "image" &&
    object.model?.src &&
    boxOn(object, block, origin)
  ) {
    const model = model3dOf(object.model);
    if (model.mesh && model.mesh.triangles.length === 0) {
      return {
        id: object.id,
        name: object.name,
        columns: oneSpan(
          { x: 0, y: 0, columns: 1, rows: 1, pitch: block.pitch },
          new Float32Array([Number.NaN]),
          new Float32Array([Number.NaN]),
          new Float32Array(1),
        ),
        fill: "shell",
        dither: false,
        layers: 1,
        gap: LAYER_GAP,
        cloud: cloudPoints(
          model.mesh,
          placeModel(model, object, look, block, origin),
        ),
        density: look.density ?? 1,
      };
    }
  }
  const columns = columnsOf(object, block, origin, pixels, source);
  if (!columns || columns.spans.length === 0) {
    return null;
  }
  return {
    id: object.id,
    name: object.name,
    columns,
    fill: look.fill ?? (CRYSTAL_FILLS[0] as CrystalFill),
    // A picture flat or in relief shows its tones by the dither of its front.
    dither: object.kind === "image" && !look.even && !object.model,
    layers: look.form === "flat" ? (look.layers ?? 1) : 1,
    gap: look.gap ?? LAYER_GAP,
  };
}
