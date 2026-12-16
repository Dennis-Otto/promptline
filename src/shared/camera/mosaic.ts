/**
 * The detail photo of the X1 (Detailfoto): the laser head moves in a grid over an area
 * of the bed, the close camera beside it takes a photo at each stop, and the photos lie
 * on one picture where the head was, overlapping. Where neighbours overlap, they are
 * matched, so that all lie as they agree, and each pixel shows the one photo whose
 * frame's edge lies farthest from it, the seam blended over a few mm only: what both
 * show never lies twice on it. The area is the one chosen, else the largest piece of
 * the zone, else the whole bed. Plain functions, so that the tests run them without a
 * laser.
 */
import type { Point } from "../document/bed.ts";
import { type Camera, type Rgba, straightened, type View } from "./lens.ts";

/** An area of the bed in mm from the laser's origin. */
export interface Area {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** How far neighbouring photos overlap at least, in mm, where they are matched and their seam lies. */
export const MOSAIC_OVERLAP = 20;

/**
 * The most pixels of a detail photo. The whole bed of the X1, 615 × 320 mm, at the
 * close camera's 8 px/mm would be 4920 × 2560 px, 12.6 million, whose blending takes
 * 100 MB and whose JPEG some MB in the project: a larger area is made at a lower scale,
 * so that it stays within 8 million, 6.3 px/mm for the whole bed.
 */
export const MOSAIC_MAX_PIXELS = 8_000_000;

/**
 * About how long a stop takes, in s: the head moves and comes to rest, the camera
 * takes its photo and sends it.
 */
export const SECONDS_PER_STOP = 7;

/** How long the fill light takes before the first photo, in s, as the window counts it. */
export const LIGHT_SECONDS = 3;

/** The grid of a detail photo: its area, where the head stops, the scale and about how long. */
export interface MosaicPlan {
  /** The area within the bed, in mm. */
  readonly area: Area;
  /** Where the head stops, in rows, each the other way than the last. */
  readonly stops: readonly Point[];
  /** The pixels per mm of the photo. */
  readonly scale: number;
  /** About how long it all takes, in s. */
  readonly seconds: number;
}

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * Where the frames of the photos begin along one side of the area: as few as cover it
 * with the overlap, spread evenly from one end to the other; one in the middle where a
 * frame covers it all.
 */
function spread(start: number, length: number, frame: number): number[] {
  if (length <= frame) {
    return [start + (length - frame) / 2];
  }
  const count = Math.ceil((length - MOSAIC_OVERLAP) / (frame - MOSAIC_OVERLAP));
  return Array.from(
    { length: count },
    (_, at) => start + (at * (length - frame)) / (count - 1),
  );
}

/**
 * The plan of a detail photo of an area, within the bed, by a camera whose frame of a
 * size begins at an offset from the head, at a scale in px/mm or lower where the area
 * would be too large; the whole bed without an area. The head stays within the bed.
 * Null where the area lies beyond the bed.
 */
export function mosaicPlan(
  area: Area | null,
  bed: { readonly width: number; readonly height: number },
  frame: { readonly width: number; readonly height: number },
  offset: Point,
  scale: number,
): MosaicPlan | null {
  const wanted = area ?? { x: 0, y: 0, ...bed };
  const left = Math.max(0, wanted.x);
  const top = Math.max(0, wanted.y);
  const right = Math.min(bed.width, wanted.x + wanted.width);
  const bottom = Math.min(bed.height, wanted.y + wanted.height);
  if (!(right - left >= 1 && bottom - top >= 1)) {
    return null;
  }
  const within: Area = {
    x: round(left),
    y: round(top),
    width: round(right - left),
    height: round(bottom - top),
  };
  const columns = spread(within.x, within.width, frame.width);
  const rows = spread(within.y, within.height, frame.height);
  const head = (corner: number, from: number, end: number) =>
    round(Math.min(end, Math.max(0, corner - from)));
  const stops = rows.flatMap((y, row) =>
    (row % 2 === 0 ? columns : [...columns].reverse()).map(
      (x): Point => [
        head(x, offset[0], bed.width),
        head(y, offset[1], bed.height),
      ],
    ),
  );
  const fits = Math.sqrt(MOSAIC_MAX_PIXELS / (within.width * within.height));
  return {
    area: within,
    stops,
    scale: Math.min(scale, Math.floor(fits * 100) / 100),
    seconds: stops.length * SECONDS_PER_STOP + LIGHT_SECONDS,
  };
}

/**
 * The area of a detail photo in the window: the selection's box where something is
 * selected, else the box of the largest piece of the zone, else none, the whole bed.
 */
export function mosaicArea(
  selected: Area | null,
  zone: readonly (readonly Point[])[] | undefined,
): Area | null {
  if (selected) {
    return selected;
  }
  const size = (loop: readonly Point[]) =>
    Math.abs(
      loop.reduce((sum, [x, y], at) => {
        const [nx, ny] = loop[(at + 1) % loop.length] as Point;
        return sum + x * ny - nx * y;
      }, 0),
    );
  const largest = [...(zone ?? [])].sort((a, b) => size(b) - size(a))[0];
  if (!largest) {
    return null;
  }
  const xs = largest.map(([x]) => x);
  const ys = largest.map(([, y]) => y);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/**
 * How large the blocks of a detail photo are, in mm, whose light is blended over all of
 * an overlap: the light of the fill lamp falls off across each photo, and a sharp seam
 * would show where one photo's light meets the next.
 */
export const LIGHT_BLOCK = 2;

/**
 * A detail photo as it grows, in two parts that blend each their own way: the light,
 * the mean colour of each block of LIGHT_BLOCK, blended over all of an overlap, and the
 * detail, each pixel less the light there, blended at a sharp seam. Each with how much
 * of the photos weighs on it, 0 where none lies yet.
 */
export interface Mosaic {
  readonly area: Area;
  readonly scale: number;
  readonly width: number;
  readonly height: number;
  /** The detail of each pixel, by rows, red, green and blue, each from -255 to 255. */
  readonly detail: Int16Array;
  readonly weights: Float32Array;
  /** The pixels of a block along each side. */
  readonly block: number;
  readonly light: Blocks;
}

/**
 * Blocks of a detail photo: the first's column and row among the detail photo's, how
 * many across and down, the mean colour of each, by rows, red, green and blue, and how
 * much weighs on each, 0 where nothing lies.
 */
interface Blocks {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly colours: Float32Array;
  readonly weights: Float32Array;
}

/** A detail photo of an area at a scale, with no photo on it yet. */
export function emptyMosaic(area: Area, scale: number): Mosaic {
  const width = Math.max(1, Math.round(area.width * scale));
  const height = Math.max(1, Math.round(area.height * scale));
  const block = Math.max(1, Math.round(LIGHT_BLOCK * scale));
  const across = Math.ceil(width / block);
  const down = Math.ceil(height / block);
  return {
    area,
    scale,
    width,
    height,
    detail: new Int16Array(width * height * 3),
    weights: new Float32Array(width * height),
    block,
    light: {
      left: 0,
      top: 0,
      width: across,
      height: down,
      colours: new Float32Array(across * down * 3),
      weights: new Float32Array(across * down),
    },
  };
}

/**
 * How sharp the seam between two photos is, in mm: in the middle of their overlap each
 * counts half, and a few of these either side the nearer photo alone, so that what
 * both show never lies twice on the detail photo, as it did where they were averaged
 * over all of their overlap.
 */
export const SEAM = 1;

/** A frame on the bed in mm: where a photo of the close camera lies, its corner and size. */
export interface Frame {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Where points along a row of a detail photo lie among blocks, and the blocks of the
 * two rows between whose middles the points of a row lie, as lightRow last took them.
 */
interface Places {
  /** The column of the block whose middle lies before the first point. */
  readonly first: number;
  /** For each point, the column of the block whose middle lies before it, from `first`. */
  readonly columns: Int32Array;
  /** For each point, how far past that middle it lies, as a part of a block. */
  readonly parts: Float64Array;
  /** The row of the blocks in `above`, those of the row after it in `below`; none yet at first. */
  row: number;
  /**
   * Each block of a row from `first` to one past the last point's: 1 where something
   * lies on it, then its red, green and blue; all 0 where nothing lies on it or it lies
   * beyond the blocks.
   */
  readonly above: Float64Array;
  readonly below: Float64Array;
}

/**
 * Where points along a row of a detail photo lie among blocks, the first at a place in
 * its pixels and each next a step on: the column of the block whose middle lies before
 * each, and how far past that middle, as a part of a block.
 */
function blockColumns(
  blocks: Blocks,
  size: number,
  first: number,
  step: number,
  count: number,
): Places {
  const columns = new Int32Array(count);
  const parts = new Float64Array(count);
  // The columns only grow from point to point, a step being more than nothing.
  const start = Math.floor(first / size - 0.5 - blocks.left);
  let last = start;
  for (let x = 0; x < count; x += 1) {
    const at = (first + x * step) / size - 0.5 - blocks.left;
    last = Math.floor(at);
    columns[x] = last - start;
    parts[x] = at - last;
  }
  const length = (last - start + 2) * 4;
  return {
    first: start,
    columns,
    parts,
    row: Number.NaN,
    above: new Float64Array(length),
    below: new Float64Array(length),
  };
}

/**
 * The blocks of a row from a column on, into `into` as Places keeps them: 1 where
 * something lies on a block, then its red, green and blue, else all 0.
 */
function blocksOfRow(
  blocks: Blocks,
  row: number,
  first: number,
  into: Float64Array,
): void {
  const { colours, weights } = blocks;
  const within = row >= 0 && row < blocks.height;
  for (let at = 0, column = first; at < into.length; at += 4, column += 1) {
    const index = row * blocks.width + column;
    const on =
      within &&
      column >= 0 &&
      column < blocks.width &&
      (weights[index] as number) > 0;
    into[at] = on ? 1 : 0;
    into[at + 1] = on ? (colours[index * 3] as number) : 0;
    into[at + 2] = on ? (colours[index * 3 + 1] as number) : 0;
    into[at + 3] = on ? (colours[index * 3 + 2] as number) : 0;
  }
}

/**
 * The colour at each point of a row of a detail photo, which lies at a place down it in
 * its pixels, between the middles of the four nearest blocks on which something lies,
 * as near as they are, into `out`, by points, red, green and blue. The block of a pixel
 * itself is always among them, so each pixel of a photo has its colour; one with none
 * around it has none. A block with nothing on it weighs 0 and adds 0, which leaves the
 * sums as they would be without it, to the last bit; the blocks of a row are taken
 * once for all the rows of points between the same two rows of blocks.
 */
function lightRow(
  blocks: Blocks,
  size: number,
  places: Places,
  y: number,
  out: Float64Array,
): void {
  const at = y / size - 0.5 - blocks.top;
  const row = Math.floor(at);
  const down = at - row;
  const up = 1 - down;
  const { columns, parts, above, below } = places;
  if (row !== places.row) {
    places.row = row;
    blocksOfRow(blocks, row, places.first, above);
    blocksOfRow(blocks, row + 1, places.first, below);
  }
  for (let x = 0; x < columns.length; x += 1) {
    const left = (columns[x] as number) * 4;
    const right = left + 4;
    const across = parts[x] as number;
    const back = 1 - across;
    // The four corners in the order of before: above left, above right, below left,
    // below right, each as near as it is, times 1 where something lies on it.
    const near0 = back * up * (above[left] as number);
    const near1 = across * up * (above[right] as number);
    const near2 = back * down * (below[left] as number);
    const near3 = across * down * (below[right] as number);
    const total = near0 + near1 + near2 + near3;
    out[x * 3] =
      (near0 * (above[left + 1] as number) +
        near1 * (above[right + 1] as number) +
        near2 * (below[left + 1] as number) +
        near3 * (below[right + 1] as number)) /
      total;
    out[x * 3 + 1] =
      (near0 * (above[left + 2] as number) +
        near1 * (above[right + 2] as number) +
        near2 * (below[left + 2] as number) +
        near3 * (below[right + 2] as number)) /
      total;
    out[x * 3 + 2] =
      (near0 * (above[left + 3] as number) +
        near1 * (above[right + 3] as number) +
        near2 * (below[left + 3] as number) +
        near3 * (below[right + 3] as number)) /
      total;
  }
}

/**
 * The light of a photo on the pixels of a detail photo, whose first pixel lies at a
 * pixel of it: the mean colour of what it shows of each block, and how much of the
 * block it shows.
 */
function lightOf(photo: Rgba, [atX, atY]: Point, size: number): Blocks {
  const left = Math.floor(atX / size);
  const top = Math.floor(atY / size);
  const width = Math.floor((atX + photo.width - 1) / size) - left + 1;
  const height = Math.floor((atY + photo.height - 1) / size) - top + 1;
  const colours = new Float32Array(width * height * 3);
  const weights = new Float32Array(width * height);
  const { data } = photo;
  // The block of each column, the same in every row.
  const columns = new Int32Array(photo.width);
  for (let x = 0; x < photo.width; x += 1) {
    columns[x] = Math.floor((atX + x) / size);
  }
  for (let y = 0; y < photo.height; y += 1) {
    const row = (Math.floor((atY + y) / size) - top) * width - left;
    for (
      let x = 0, at = y * photo.width * 4;
      x < photo.width;
      x += 1, at += 4
    ) {
      if ((data[at + 3] as number) === 0) {
        continue;
      }
      const index = row + (columns[x] as number);
      const to = index * 3;
      weights[index] = (weights[index] as number) + 1;
      colours[to] = (colours[to] as number) + (data[at] as number);
      colours[to + 1] = (colours[to + 1] as number) + (data[at + 1] as number);
      colours[to + 2] = (colours[to + 2] as number) + (data[at + 2] as number);
    }
  }
  for (let index = 0; index < weights.length; index += 1) {
    const count = weights[index] as number;
    for (let channel = 0; channel < 3; channel += 1) {
      colours[index * 3 + channel] =
        count > 0 ? (colours[index * 3 + channel] as number) / count : 0;
    }
    weights[index] = count / (size * size);
  }
  return { left, top, width, height, colours, weights };
}

/**
 * Lays a photo straight onto the pixels of a detail photo, its first pixel at a pixel
 * of it, taken by the close camera at a frame on the bed in mm. Its light weighs the
 * more the farther a block lies from the frame's edge, where another photo may lie
 * beyond it, up to MOSAIC_OVERLAP, so that
 * where two photos overlap the light of the one fades into the other's; its detail
 * weighs by e for each mm farther from the frame's edge (SEAM), so that each pixel
 * shows the photo whose frame's edge lies farthest from it, and the seam in the middle
 * of an overlap blends over a few mm only. Where the photo shows nothing, it weighs
 * nothing.
 */
export function layPhoto(
  mosaic: Mosaic,
  photo: Rgba,
  [atX, atY]: Point,
  frame: Frame,
): void {
  const { area, scale, block, light } = mosaic;
  // How far a point lies from the frame's edge where another photo may lie beyond it:
  // a side on or beyond the edge of the detail photo has none beyond it.
  const [left, right, top, bottom] = [
    frame.x > area.x ? frame.x : Number.NEGATIVE_INFINITY,
    frame.x + frame.width < area.x + area.width
      ? frame.x + frame.width
      : Number.POSITIVE_INFINITY,
    frame.y > area.y ? frame.y : Number.NEGATIVE_INFINITY,
    frame.y + frame.height < area.y + area.height
      ? frame.y + frame.height
      : Number.POSITIVE_INFINITY,
  ];
  const edge = (x: number, y: number) =>
    Math.min(x - left, right - x, y - top, bottom - y);
  const own = lightOf(photo, [atX, atY], block);
  for (let by = 0; by < own.height; by += 1) {
    for (let bx = 0; bx < own.width; bx += 1) {
      const index = by * own.width + bx;
      const shown = own.weights[index] as number;
      if (shown === 0) {
        continue;
      }
      const [x, y] = [
        area.x + ((own.left + bx + 0.5) * block) / scale,
        area.y + ((own.top + by + 0.5) * block) / scale,
      ];
      const weight =
        shown * Math.max(0.001, Math.min(1, edge(x, y) / MOSAIC_OVERLAP));
      const to = (own.top + by) * light.width + own.left + bx;
      const before = light.weights[to] as number;
      const total = before + weight;
      for (let channel = 0; channel < 3; channel += 1) {
        light.colours[to * 3 + channel] =
          ((light.colours[to * 3 + channel] as number) * before +
            (own.colours[index * 3 + channel] as number) * weight) /
          total;
      }
      light.weights[to] = total;
    }
  }
  const places = blockColumns(own, block, atX + 0.5, 1, photo.width);
  const mean = new Float64Array(photo.width * 3);
  // How far a pixel lies from the frame's edge is the nearer of how far across and how
  // far down, at most 80 mm, which no frame of the close camera reaches, so that the
  // sum of the weights stays within a float; its weight is e to that. Both are worked
  // out once for each column and each row: the nearer of the two, whichever it is,
  // gives the same weight as the pixel's own distance would.
  const within = (distance: number) => Math.min(80, Math.max(0, distance));
  const acrossFar = new Float64Array(photo.width);
  const acrossWeight = new Float64Array(photo.width);
  for (let px = 0; px < photo.width; px += 1) {
    const x = area.x + (atX + px + 0.5) / scale;
    acrossFar[px] = within(Math.min(x - left, right - x));
    acrossWeight[px] = Math.exp((acrossFar[px] as number) / SEAM);
  }
  const { data } = photo;
  const { detail, weights } = mosaic;
  for (let py = 0; py < photo.height; py += 1) {
    const my = atY + py;
    const y = area.y + (my + 0.5) / scale;
    const downFar = within(Math.min(y - top, bottom - y));
    const downWeight = Math.exp(downFar / SEAM);
    lightRow(own, block, places, my + 0.5, mean);
    for (
      let px = 0, at = py * photo.width * 4, index = my * mosaic.width + atX;
      px < photo.width;
      px += 1, at += 4, index += 1
    ) {
      if ((data[at + 3] as number) === 0) {
        continue;
      }
      const weight =
        (acrossFar[px] as number) <= downFar
          ? (acrossWeight[px] as number)
          : downWeight;
      const before = weights[index] as number;
      const total = before + weight;
      const to = index * 3;
      const light = px * 3;
      detail[to] = Math.round(
        ((detail[to] as number) * before +
          ((data[at] as number) - (mean[light] as number)) * weight) /
          total,
      );
      detail[to + 1] = Math.round(
        ((detail[to + 1] as number) * before +
          ((data[at + 1] as number) - (mean[light + 1] as number)) * weight) /
          total,
      );
      detail[to + 2] = Math.round(
        ((detail[to + 2] as number) * before +
          ((data[at + 2] as number) - (mean[light + 2] as number)) * weight) /
          total,
      );
      weights[index] = total;
    }
  }
}

/** The detail photo as laid so far: its light and its detail together, clear where no photo lies. */
export function mosaicImage(mosaic: Mosaic): Rgba {
  const { width, height } = mosaic;
  const data = new Uint8ClampedArray(width * height * 4);
  const places = blockColumns(mosaic.light, mosaic.block, 0.5, 1, width);
  const mean = new Float64Array(width * 3);
  const { weights, detail } = mosaic;
  for (let y = 0; y < height; y += 1) {
    lightRow(mosaic.light, mosaic.block, places, y + 0.5, mean);
    for (let x = 0, index = y * width; x < width; x += 1, index += 1) {
      if (!((weights[index] as number) > 0)) {
        continue;
      }
      const to = index * 4;
      const from = index * 3;
      const light = x * 3;
      data[to] = (mean[light] as number) + (detail[from] as number);
      data[to + 1] = (mean[light + 1] as number) + (detail[from + 1] as number);
      data[to + 2] = (mean[light + 2] as number) + (detail[from + 2] as number);
      data[to + 3] = 255;
    }
  }
  return { data, width, height };
}

/**
 * The part of a frame that a photo straight onto the pixels of a detail photo shows:
 * the corner of its first pixel and its size in mm, from the frame's corner, as
 * `straightened` takes them, and where it lies on the detail photo, in its pixels;
 * null where the frame lies beyond the detail photo. Each of its pixels is one of the
 * detail photo's, so that laying it samples nothing again.
 */
export function frameView(
  mosaic: Pick<Mosaic, "area" | "scale" | "width" | "height">,
  frame: Frame,
): {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly at: Point;
} | null {
  const { area, scale } = mosaic;
  const first = (start: number, origin: number) =>
    Math.max(0, Math.ceil((start - origin) * scale - 0.5));
  const end = (start: number, size: number, origin: number, pixels: number) =>
    Math.min(pixels, Math.ceil((start + size - origin) * scale - 0.5));
  const [left, right] = [
    first(frame.x, area.x),
    end(frame.x, frame.width, area.x, mosaic.width),
  ];
  const [top, bottom] = [
    first(frame.y, area.y),
    end(frame.y, frame.height, area.y, mosaic.height),
  ];
  if (right <= left || bottom <= top) {
    return null;
  }
  return {
    left: area.x + left / scale - frame.x,
    top: area.y + top / scale - frame.y,
    width: (right - left) / scale,
    height: (bottom - top) / scale,
    at: [left, top],
  };
}

/** A raw photo of the close camera to lay onto a detail photo, as laidPhoto takes it. */
export interface LaidAsk {
  readonly mosaic: Mosaic;
  readonly photo: Rgba;
  readonly camera: Camera;
  /** Where the camera's frame lies on the bed, in mm. */
  readonly frame: Frame;
  /** The depth in the camera's frame to make the photo straight at. */
  readonly z: number;
  /** Whether to give the detail photo so far, small, as the window shows it. */
  readonly preview: boolean;
}

/** What laidPhoto gives: the detail photo with the photo laid, its grey, and the preview asked. */
export interface Laid {
  readonly mosaic: Mosaic;
  /** Null where the frame misses the detail photo, which it then leaves as it was. */
  readonly grey: GreyTile | null;
  readonly preview: { readonly image: Rgba; readonly scale: number } | null;
}

/**
 * Lays a raw photo of the close camera onto a detail photo, made straight at a depth
 * onto the detail photo's own pixels where its frame lies; and its grey there, to
 * match it with its neighbours. The detail photo is changed where it lies, and given
 * back, so that the thread of the work, which gets a copy, gives its own.
 */
export function laidPhoto(
  { mosaic, photo, camera, frame, z, preview }: LaidAsk,
  straighten: (photo: Rgba, camera: Camera, view: View) => Rgba = straightened,
): Laid {
  const view = frameView(mosaic, frame);
  let grey: GreyTile | null = null;
  if (view) {
    const image = straighten(photo, camera, {
      left: view.left,
      top: view.top,
      width: view.width,
      height: view.height,
      z,
      scale: mosaic.scale,
    });
    layPhoto(mosaic, image, view.at, frame);
    grey = greyTile(image, view.at, mosaic.scale);
  }
  return { mosaic, grey, preview: preview ? mosaicPreview(mosaic) : null };
}

/**
 * A photo as it lies on the pixels of a detail photo, as matching looks at it: its
 * detail, where seen, and its first pixel there.
 */
export interface GreyTile {
  /**
   * The detail of each pixel, by rows: its grey, a little blurred, less the mean grey
   * of the mm around it, so that the light, which changes slowly across a photo,
   * counts for nothing, nor does the noise of single pixels.
   */
  readonly grey: Float32Array;
  /** Whether the photo shows each pixel. */
  readonly seen: Uint8Array;
  readonly width: number;
  readonly height: number;
  /** Where its first pixel lies on the detail photo, in its pixels. */
  readonly at: Point;
}

/**
 * The detail of a photo straight onto the pixels of a detail photo of a scale in
 * px/mm, whose first pixel lies at a pixel of it, for finding how it lies against the
 * others.
 */
export function greyTile(photo: Rgba, at: Point, scale: number): GreyTile {
  const { width, height } = photo;
  const count = width * height;
  const grey = new Float32Array(count);
  const seen = new Uint8Array(count);
  for (let index = 0; index < count; index += 1) {
    const pixel = index * 4;
    seen[index] = Number((photo.data[pixel + 3] as number) > 0);
    grey[index] =
      0.299 * (photo.data[pixel] as number) +
      0.587 * (photo.data[pixel + 1] as number) +
      0.114 * (photo.data[pixel + 2] as number);
  }
  const near = boxMean(grey, seen, width, height, 1);
  const around = boxMean(
    grey,
    seen,
    width,
    height,
    Math.max(2, Math.round(scale)),
  );
  for (let index = 0; index < count; index += 1) {
    grey[index] = (near[index] as number) - (around[index] as number);
  }
  return { grey, seen, width, height, at };
}

/**
 * The mean of the values seen within a square of a radius in pixels around each
 * pixel, by sums over the rows and columns before it; 0 where none is seen.
 */
function boxMean(
  values: Float32Array,
  seen: Uint8Array,
  width: number,
  height: number,
  radius: number,
): Float32Array {
  const across = width + 1;
  const sums = new Float64Array(across * (height + 1));
  const counts = new Float64Array(across * (height + 1));
  for (let y = 0, index = 0; y < height; y += 1) {
    for (let x = 0, to = (y + 1) * across + 1; x < width; x += 1) {
      const taken = seen[index] as number;
      sums[to] =
        (values[index] as number) * taken +
        (sums[to - 1] as number) +
        (sums[to - across] as number) -
        (sums[to - across - 1] as number);
      counts[to] =
        taken +
        (counts[to - 1] as number) +
        (counts[to - across] as number) -
        (counts[to - across - 1] as number);
      index += 1;
      to += 1;
    }
  }
  const out = new Float32Array(width * height);
  for (let y = 0, at = 0; y < height; y += 1) {
    // The rows of the tables above and below the square.
    const above = Math.max(0, y - radius) * across;
    const below = Math.min(height, y + radius + 1) * across;
    for (let x = 0; x < width; x += 1, at += 1) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width, x + radius + 1);
      // The square's sums from the tables: the corner below right, less those above
      // and left of it, and the one above left added back.
      const many =
        (counts[below + x1] as number) -
        (counts[above + x1] as number) -
        (counts[below + x0] as number) +
        (counts[above + x0] as number);
      out[at] =
        many > 0
          ? ((sums[below + x1] as number) -
              (sums[above + x1] as number) -
              (sums[below + x0] as number) +
              (sums[above + x0] as number)) /
            many
          : 0;
    }
  }
  return out;
}

/**
 * How far two photos of the close camera are compared shifted at most, in mm, each
 * way: as far as they disagree where the material's top lies 5 mm off the height that
 * they were made straight for, the bed down.
 */
export const MOSAIC_REACH = 4;
/** How much of their overlap two photos need to be compared, in mm across. */
const LEAST_OVERLAP = 8;
/** How many pixels of an overlap are compared at most, the others passed over evenly. */
const SAMPLES = 6000;
/** How alike two photos must look where they match, as a correlation from -1 to 1. */
const ALIKE = 0.5;
/**
 * How much less alike two photos must look half a mm or more off their match along an
 * axis, for the match to count along it: along a straight edge, or on a pattern that
 * repeats, such as the honeycomb, they look as alike shifted.
 */
const DISTINCT = 0.05;

/**
 * Where what one photo shows lies on another that overlaps it, in mm on the bed: the
 * shift of the second against the first, as far as MOSAIC_REACH each way, at which
 * their detail correlates best over their overlap, to a part of a pixel; first every
 * second pixel, then each pixel around the best. With a weight for each axis, 1 where
 * the match stands out along it and 0 where it doesn't, as along a straight edge, on a
 * pattern that repeats or on plain material. Null where they hardly overlap or look
 * alike nowhere.
 */
export function pairOffset(
  one: GreyTile,
  two: GreyTile,
  scale: number,
): { readonly offset: Point; readonly weight: Point } | null {
  const reach = 2 * Math.ceil((MOSAIC_REACH * scale) / 2);
  // The overlap on the detail photo, less the reach each way, so that every shift
  // compared stays within the second photo.
  const left = Math.max(one.at[0], two.at[0]) + reach;
  const top = Math.max(one.at[1], two.at[1]) + reach;
  const right = Math.min(one.at[0] + one.width, two.at[0] + two.width) - reach;
  const bottom =
    Math.min(one.at[1] + one.height, two.at[1] + two.height) - reach;
  const least = LEAST_OVERLAP * scale;
  if (right - left < least || bottom - top < least) {
    return null;
  }
  const strideOf = (samples: number) =>
    Math.max(
      1,
      Math.floor(Math.sqrt(((right - left) * (bottom - top)) / samples)),
    );
  // The search compares fewer pixels than the shifts around its best.
  const [rough, fine] = [strideOf(SAMPLES / 4), strideOf(SAMPLES)];
  const [oneX, oneY, twoX, twoY] = [one.at[0], one.at[1], two.at[0], two.at[1]];
  const alike = (dx: number, dy: number, stride: number) => {
    let count = 0;
    let sumA = 0;
    let sumB = 0;
    let sumAA = 0;
    let sumBB = 0;
    let sumAB = 0;
    for (let y = top; y < bottom; y += stride) {
      const rowA = (y - oneY) * one.width - oneX;
      const rowB = (y + dy - twoY) * two.width - twoX + dx;
      for (let x = left; x < right; x += stride) {
        const a = rowA + x;
        const b = rowB + x;
        // Where both see it, else nothing to each sum: its details are numbers.
        const both = (one.seen[a] as number) & (two.seen[b] as number);
        const va = one.grey[a] as number;
        const vb = two.grey[b] as number;
        count += both;
        sumA += va * both;
        sumB += vb * both;
        sumAA += va * va * both;
        sumBB += vb * vb * both;
        sumAB += va * vb * both;
      }
    }
    const spread =
      (sumAA - (sumA * sumA) / count) * (sumBB - (sumB * sumB) / count);
    // Too few pixels seen by both, or one of them plain, correlate with nothing.
    return count < 100 || !(spread > 0)
      ? -1
      : (sumAB - (sumA * sumB) / count) / Math.sqrt(spread);
  };
  const known = new Map<number, number>();
  const score = (dx: number, dy: number) => {
    const key = (dy + reach) * (2 * reach + 1) + dx + reach;
    let found = known.get(key);
    if (found === undefined) {
      found = alike(dx, dy, fine);
      known.set(key, found);
    }
    return found;
  };
  // Every second shift with fewer pixels, then each shift around the best with all.
  let coarse = { score: -2, dx: 0, dy: 0 };
  for (let dy = -reach; dy <= reach; dy += 2) {
    for (let dx = -reach; dx <= reach; dx += 2) {
      const found = alike(dx, dy, rough);
      if (found > coarse.score) {
        coarse = { score: found, dx, dy };
      }
    }
  }
  let best = { score: -2, dx: 0, dy: 0 };
  for (let dy = coarse.dy - 1; dy <= coarse.dy + 1; dy += 1) {
    for (let dx = coarse.dx - 1; dx <= coarse.dx + 1; dx += 1) {
      if (Math.abs(dx) <= reach && Math.abs(dy) <= reach) {
        const found = score(dx, dy);
        if (found > best.score) {
          best = { score: found, dx, dy };
        }
      }
    }
  }
  if (best.score < ALIKE) {
    return null;
  }
  const away = Math.max(2, Math.round(scale / 2));
  // Along an axis: whether the match stands out from the shifts half a mm and more
  // off it, every second pixel, and the top of a parabola through it and its
  // neighbours; a match at the end of the reach may lie beyond it, and counts for
  // nothing.
  const axis = (along: (d: number) => number, d: number) => {
    let other = -1;
    for (let each = -reach; each <= reach; each += 2) {
      if (Math.abs(each - d) >= away) {
        other = Math.max(other, along(each));
      }
    }
    if (Math.abs(d) === reach || best.score - other < DISTINCT) {
      return { part: 0, weight: 0 };
    }
    const [minus, plus] = [along(d - 1), along(d + 1)];
    // Where the best and its neighbours are as alike, the top lies at the best.
    const bend = Math.min(-1e-9, minus + plus - 2 * best.score);
    const part = (minus - plus) / (2 * bend);
    return { part: Math.min(0.5, Math.max(-0.5, part)), weight: 1 };
  };
  const x = axis((dx) => score(dx, best.dy), best.dx);
  const y = axis((dy) => score(best.dx, dy), best.dy);
  return {
    offset: [(best.dx + x.part) / scale, (best.dy + y.part) / scale],
    weight: [x.weight, y.weight],
  };
}

/** How two photos of a detail photo lie against each other, by their numbers in the plan. */
export interface PairOffset {
  readonly one: number;
  readonly two: number;
  readonly offset: Point;
  readonly weight: Point;
}

/** How each two photos of a detail photo that overlap lie against each other, where they match. */
export function mosaicPairs(
  tiles: readonly GreyTile[],
  scale: number,
): PairOffset[] {
  const pairs: PairOffset[] = [];
  tiles.forEach((one, at) => {
    for (let other = at + 1; other < tiles.length; other += 1) {
      const found = pairOffset(one, tiles[other] as GreyTile, scale);
      if (found) {
        pairs.push({ one: at, two: other, ...found });
      }
    }
  });
  return pairs;
}

/** How little each photo is held where it was, against the matches, so that one matched with nothing stays. */
const HOLD = 0.01;
/** How far off a match may lie from the others before it counts for nothing, in mm. */
const OUTLIER = 0.75;
/** The most that a detail photo's scale is corrected by, as a share, and its photos moved, in mm. */
const MOST_SCALE = 0.1;
const MOST_SHIFT = MOSAIC_REACH;

/**
 * How the photos of a detail photo really lie, from where each of them matches its
 * neighbours: the material's top lies nearer or farther than the photos were made
 * straight for, which shows them all a little larger or smaller about the point below
 * the camera, so that neighbours a step apart disagree by `scale` times that step; and
 * each photo is off by a shift of its own, as the head stops a little off. The least
 * squares of all matches give both, matches far off the rest left out once; without
 * matches, or where the answer is beyond reason, nothing changes. `corners` are where
 * the photos lie by the head's place, in mm.
 */
export function mosaicFit(
  corners: readonly Point[],
  pairs: readonly PairOffset[],
): { readonly scale: number; readonly shifts: readonly Point[] } {
  const count = corners.length;
  const size = 1 + 2 * count;
  const solve = (
    used: readonly PairOffset[],
    kept: (row: number) => boolean,
  ) => {
    const normal = new Float64Array(size * size);
    const right = new Float64Array(size);
    const add = (
      row: readonly [number, number][],
      value: number,
      weight: number,
    ) => {
      for (const [i, a] of row) {
        right[i] = (right[i] as number) + weight * a * value;
        for (const [j, b] of row) {
          normal[i * size + j] =
            (normal[i * size + j] as number) + weight * a * b;
        }
      }
    };
    // Each photo held lightly where it was, and the scale at none, more lightly
    // still, so that the equations always have one answer. Matches alone can't tell a
    // scale from photos each a little farther out, as their steps would be longer:
    // the height of the material is the more often off, by its thickness, so the
    // scale explains what both would.
    add([[0, 1]], 0, HOLD);
    for (let column = 1; column < size; column += 1) {
      add([[column, 1]], 0, HOLD);
    }
    let row = 0;
    for (const { one, two, offset, weight } of used) {
      for (const axis of [0, 1] as const) {
        const step =
          (corners[two] as Point)[axis] - (corners[one] as Point)[axis];
        if (weight[axis] > 0 && kept(row)) {
          add(
            [
              [0, step],
              [1 + 2 * two + axis, 1],
              [1 + 2 * one + axis, -1],
            ],
            offset[axis],
            weight[axis],
          );
        }
        row += 1;
      }
    }
    return gauss(normal, right, size);
  };
  const residual = (answer: Float64Array, pair: PairOffset, axis: 0 | 1) =>
    ((corners[pair.two] as Point)[axis] - (corners[pair.one] as Point)[axis]) *
      (answer[0] as number) +
    (answer[1 + 2 * pair.two + axis] as number) -
    (answer[1 + 2 * pair.one + axis] as number) -
    pair.offset[axis];
  const first = solve(pairs, () => true);
  const far = new Set<number>();
  pairs.forEach((pair, at) => {
    for (const axis of [0, 1] as const) {
      if (Math.abs(residual(first, pair, axis)) > OUTLIER) {
        far.add(at * 2 + axis);
      }
    }
  });
  const answer = solve(pairs, (row) => !far.has(row));
  const scale = answer[0] as number;
  const shifts = corners.map(
    (_, at): Point => [
      answer[1 + 2 * at] as number,
      answer[2 + 2 * at] as number,
    ],
  );
  const reasonable =
    Math.abs(scale) <= MOST_SCALE &&
    shifts.every(([x, y]) => Math.hypot(x, y) <= MOST_SHIFT);
  return reasonable
    ? { scale, shifts }
    : { scale: 0, shifts: corners.map((): Point => [0, 0]) };
}

/** The answer of a system of linear equations, square and with one answer, by Gauss's elimination. */
function gauss(
  matrix: Float64Array,
  right: Float64Array,
  size: number,
): Float64Array {
  const a = Float64Array.from(matrix);
  const b = Float64Array.from(right);
  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) {
      if (
        Math.abs(a[row * size + column] as number) >
        Math.abs(a[pivot * size + column] as number)
      ) {
        pivot = row;
      }
    }
    for (let k = 0; k < size; k += 1) {
      const kept = a[column * size + k] as number;
      a[column * size + k] = a[pivot * size + k] as number;
      a[pivot * size + k] = kept;
    }
    const kept = b[column] as number;
    b[column] = b[pivot] as number;
    b[pivot] = kept;
    const head = a[column * size + column] as number;
    for (let row = column + 1; row < size; row += 1) {
      const factor = (a[row * size + column] as number) / head;
      for (let k = column; k < size; k += 1) {
        a[row * size + k] =
          (a[row * size + k] as number) -
          factor * (a[column * size + k] as number);
      }
      b[row] = (b[row] as number) - factor * (b[column] as number);
    }
  }
  const x = new Float64Array(size);
  for (let row = size - 1; row >= 0; row -= 1) {
    let sum = b[row] as number;
    for (let k = row + 1; k < size; k += 1) {
      sum -= (a[row * size + k] as number) * (x[k] as number);
    }
    x[row] = sum / (a[row * size + row] as number);
  }
  return x;
}

/**
 * Where a photo of a detail photo is made straight again so that it lies as its
 * neighbours do, by what mosaicFit found: at the depth in the camera's frame where the
 * material's top really lies, as far beyond the camera's centre as the photos showed
 * it smaller, and its frame's corner where the head really stopped.
 */
export function refitted(
  corner: Point,
  z: number,
  centreZ: number,
  fit: { readonly scale: number; readonly shift: Point },
): { readonly corner: Point; readonly z: number } {
  const kept = 1 - fit.scale;
  return {
    corner: [corner[0] - fit.shift[0] / kept, corner[1] - fit.shift[1] / kept],
    z: centreZ + (z - centreZ) / kept,
  };
}

/** The most px/mm of the detail photo that the window shows while it grows. */
export const PREVIEW_SCALE = 2;

/**
 * The detail photo as laid so far, smaller, as the window shows it while it grows:
 * each pixel the light at its middle and the mean detail of the pixels that it covers,
 * clear where none is laid yet; and its scale in px/mm.
 */
export function mosaicPreview(mosaic: Mosaic): {
  readonly image: Rgba;
  readonly scale: number;
} {
  const step = Math.max(1, Math.ceil(mosaic.scale / PREVIEW_SCALE));
  const width = Math.ceil(mosaic.width / step);
  const height = Math.ceil(mosaic.height / step);
  const data = new Uint8ClampedArray(width * height * 4);
  const places = blockColumns(
    mosaic.light,
    mosaic.block,
    step / 2,
    step,
    width,
  );
  const mean = new Float64Array(width * 3);
  const sums = new Float64Array(width * 4);
  const { weights, detail } = mosaic;
  // Where the sums of each column of the detail photo go, the same in every row.
  const into = new Int32Array(mosaic.width);
  for (let mx = 0; mx < mosaic.width; mx += 1) {
    into[mx] = Math.floor(mx / step) * 4;
  }
  for (let y = 0; y < height; y += 1) {
    lightRow(mosaic.light, mosaic.block, places, (y + 0.5) * step, mean);
    sums.fill(0);
    for (
      let my = y * step;
      my < Math.min(mosaic.height, (y + 1) * step);
      my += 1
    ) {
      for (
        let mx = 0, index = my * mosaic.width;
        mx < mosaic.width;
        mx += 1, index += 1
      ) {
        if ((weights[index] as number) > 0) {
          const to = into[mx] as number;
          const from = index * 3;
          sums[to] = (sums[to] as number) + (detail[from] as number);
          sums[to + 1] =
            (sums[to + 1] as number) + (detail[from + 1] as number);
          sums[to + 2] =
            (sums[to + 2] as number) + (detail[from + 2] as number);
          sums[to + 3] = (sums[to + 3] as number) + 1;
        }
      }
    }
    for (let x = 0; x < width; x += 1) {
      const count = sums[x * 4 + 3] as number;
      if (count > 0) {
        const to = (y * width + x) * 4;
        for (let channel = 0; channel < 3; channel += 1) {
          data[to + channel] =
            (mean[x * 3 + channel] as number) +
            (sums[x * 4 + channel] as number) / count;
        }
        data[to + 3] = 255;
      }
    }
  }
  return { image: { data, width, height }, scale: mosaic.scale / step };
}
