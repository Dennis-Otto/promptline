/**
 * The bed of the laser as its camera saw it, or the mat of the C1 as its scanner did: a
 * photo made straight onto the artboard in mm, which the canvas shows under the drawing
 * and no export writes, and the zone where
 * material lies, less a margin from its edges, its holes and its burns, where objects
 * belong. A document keeps them as any other change, so that a step undoes them; the
 * project keeps the photo only where the user wants it kept.
 */

/** A point in mm on the artboard. */
export type Point = readonly [number, number];

/** The cameras of the X1: the overview camera in its lid and the close one on its head. */
export const BED_CAMERAS = ["far", "near"] as const;
export type BedCamera = (typeof BED_CAMERAS)[number];
/** What a photo of the bed comes from: a camera of the X1, or the scanner of the C1. */
export const BED_SOURCES = [...BED_CAMERAS, "scan"] as const;
export type BedSource = (typeof BED_SOURCES)[number];

/**
 * Where the X1's laser has its origin in the frame of its overview camera, in mm: xTool
 * Studio's canvas of the X1 is that frame, 782 × 360 mm, its photo from the corner, and
 * it moves the laser head by this offset, its co2Origin.
 */
export const X1_ORIGIN: Point = [92, 13];

/** A photo of the bed, straight, where it lies on the artboard in mm. */
export interface BedPhoto {
  /** The photo as a data URL of JPEG or PNG. */
  readonly src: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** When it was taken, as an ISO time. */
  readonly taken: string;
  readonly camera: BedSource;
  /** The thickness of the material in mm that the photo was made straight for, 0 for a scan. */
  readonly thickness: number;
}

/** The bed: its photo, whether the canvas shows it and the project keeps it, and the zone. */
export interface Bed {
  readonly photo?: BedPhoto | undefined;
  /** Whether the canvas shows the photo under the drawing. */
  readonly shown: boolean;
  /** Whether the project keeps the photo when it is saved. */
  readonly kept: boolean;
  /**
   * Where objects belong: closed loops in mm on the artboard, holes inside the loops
   * that hold them, as the rule of even and odd fills them; none where the material
   * isn't known.
   */
  readonly zone?: readonly (readonly Point[])[] | undefined;
  /**
   * The heights that the red dot of the X1 measured last, each at its point: the photo
   * of the overview camera lies at their mean, and the canvas marks where they are.
   */
  readonly heights?: readonly BedHeight[] | undefined;
}

/**
 * A height that the red dot measured at a point of the artboard in mm: the top of the
 * material counted from the dot's zero, as xTool Studio shows it, 49.3 for 3 mm
 * plywood on the honeycomb of an X1 as it came.
 */
export interface BedHeight {
  readonly x: number;
  readonly y: number;
  readonly height: number;
}

/** The most points that the red dot measures at a time. */
export const MAX_HEIGHTS = 9;

/** The label of the step that keeps what the red dot measured, which the history names. */
export const MEASURE_LABEL = "Measure the height";

/** The label of the step of a photo of the bed whose height the red dot measured with it. */
export const PHOTO_MEASURE_LABEL = "Photograph the bed and measure its height";

/** The labels of the steps that keep heights, which a click in the history shows. */
export const HEIGHT_LABELS: readonly string[] = [
  MEASURE_LABEL,
  PHOTO_MEASURE_LABEL,
];

/** The mean of heights that the red dot measured, in mm to 0.01; null for none. */
export function meanHeight(
  heights: readonly BedHeight[] | undefined,
): number | null {
  if (!heights?.length) {
    return null;
  }
  const sum = heights.reduce((total, { height }) => total + height, 0);
  return Math.round((sum / heights.length) * 100) / 100;
}

/** The most loops and points a zone keeps. */
export const MAX_ZONE_LOOPS = 500;
export const MAX_ZONE_POINTS = 50_000;

const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/** Why a zone is wrong, or null for one that is right. */
export function zoneProblem(zone: unknown): string | null {
  if (!Array.isArray(zone) || zone.length > MAX_ZONE_LOOPS) {
    return `the zone is a list of at most ${MAX_ZONE_LOOPS} loops`;
  }
  let points = 0;
  for (const loop of zone) {
    if (!Array.isArray(loop) || loop.length < 3) {
      return "each loop of the zone has 3 points or more";
    }
    points += loop.length;
    if (
      !loop.every(
        (point: unknown) =>
          Array.isArray(point) && point.length === 2 && point.every(finite),
      )
    ) {
      return "each point of the zone is [x, y] in mm";
    }
  }
  return points > MAX_ZONE_POINTS
    ? `the zone has at most ${MAX_ZONE_POINTS} points`
    : null;
}

/** Why a bed is wrong, or null for one that is right. */
export function bedProblem(bed: unknown): string | null {
  if (!bed || typeof bed !== "object") {
    return "the bed is an object";
  }
  const raw = bed as Record<string, unknown>;
  if (typeof raw.shown !== "boolean" || typeof raw.kept !== "boolean") {
    return "the bed says whether the canvas shows its photo and whether the project keeps it";
  }
  if (raw.photo !== undefined) {
    const photo = (raw.photo ?? {}) as Record<string, unknown>;
    if (
      typeof photo.src !== "string" ||
      !/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(photo.src)
    ) {
      return "the photo of the bed is a data URL of JPEG or PNG";
    }
    if (
      ![photo.x, photo.y, photo.width, photo.height, photo.thickness].every(
        finite,
      ) ||
      !((photo.width as number) > 0 && (photo.height as number) > 0)
    ) {
      return "the photo of the bed has its place, its size and the thickness of the material in mm";
    }
    if (
      !BED_SOURCES.includes(photo.camera as BedSource) ||
      typeof photo.taken !== "string"
    ) {
      return "the photo of the bed names its camera, far, near or scan, and when it was taken";
    }
  }
  if (raw.heights !== undefined) {
    const heights = raw.heights;
    if (
      !Array.isArray(heights) ||
      heights.length === 0 ||
      heights.length > MAX_HEIGHTS ||
      !heights.every(
        (each: unknown) =>
          !!each &&
          typeof each === "object" &&
          [
            (each as BedHeight).x,
            (each as BedHeight).y,
            (each as BedHeight).height,
          ].every(finite),
      )
    ) {
      return `the heights of the bed are 1 to ${MAX_HEIGHTS} points, each with x, y and its height in mm`;
    }
  }
  return raw.zone === undefined ? null : zoneProblem(raw.zone);
}

/** Whether a point lies in a zone, by the rule of even and odd. */
export function inZone(
  zone: readonly (readonly Point[])[],
  [x, y]: Point,
): boolean {
  let inside = false;
  for (const loop of zone) {
    for (
      let at = 0, before = loop.length - 1;
      at < loop.length;
      before = at, at += 1
    ) {
      const [x1, y1] = loop[at] as Point;
      const [x0, y0] = loop[before] as Point;
      if (y1 > y !== y0 > y && x < ((x0 - x1) * (y - y1)) / (y0 - y1) + x1) {
        inside = !inside;
      }
    }
  }
  return inside;
}

/** The area of a zone in mm², holes taken away. */
export function zoneArea(zone: readonly (readonly Point[])[]): number {
  // Holes turn against their outlines, so the signed areas add up; the outlines of the
  // trace turn one way, those an agent gives may turn the other, so each loop's area
  // counts with the sign that the loops around it give it.
  return zone.reduce((sum, loop, index) => {
    let twice = 0;
    loop.forEach(([x, y], at) => {
      const [nx, ny] = loop[(at + 1) % loop.length] as Point;
      twice += x * ny - nx * y;
    });
    const around = zone.filter(
      (other, at) => at !== index && inZone([other], loop[0] as Point),
    ).length;
    return sum + (around % 2 === 0 ? 1 : -1) * Math.abs(twice / 2);
  }, 0);
}

/**
 * The cells of a grid that lie wholly in a zone: each row's middle line cut by the
 * loops, even and odd, then each cell kept only where its neighbours are kept too, so
 * that no part of a cell reaches out of the zone. The grid starts at a corner in mm.
 */
export function zoneCells(
  zone: readonly (readonly Point[])[],
  columns: number,
  rows: number,
  cell: number,
  left: number,
  top: number,
): Uint8Array {
  const inside = new Uint8Array(columns * rows);
  for (let row = 0; row < rows; row += 1) {
    const y = top + (row + 0.5) * cell;
    const crossings: number[] = [];
    for (const loop of zone) {
      for (
        let at = 0, before = loop.length - 1;
        at < loop.length;
        before = at, at += 1
      ) {
        const [x1, y1] = loop[at] as Point;
        const [x0, y0] = loop[before] as Point;
        if (y1 > y !== y0 > y) {
          crossings.push(x1 + ((x0 - x1) * (y - y1)) / (y0 - y1));
        }
      }
    }
    crossings.sort((one, two) => one - two);
    for (let pair = 0; pair + 1 < crossings.length; pair += 2) {
      const from = Math.max(
        0,
        Math.ceil(((crossings[pair] as number) - left) / cell - 0.5),
      );
      const to = Math.min(
        columns - 1,
        Math.floor(((crossings[pair + 1] as number) - left) / cell - 0.5),
      );
      inside.fill(
        1,
        row * columns + from,
        from <= to ? row * columns + to + 1 : row * columns + from,
      );
    }
  }
  const whole = new Uint8Array(columns * rows);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const at = row * columns + column;
      whole[at] =
        inside[at] &&
        column > 0 &&
        row > 0 &&
        column < columns - 1 &&
        row < rows - 1 &&
        inside[at - 1] &&
        inside[at + 1] &&
        inside[at - columns] &&
        inside[at + columns]
          ? 1
          : 0;
    }
  }
  return whole;
}

/**
 * The bed with a new photo and the zone found on it: shown, kept as before, and
 * without the zone of an older photo where the new one found none; with the heights
 * that the photo lies at, where the red dot measured them.
 */
export function photographedBed(
  before: Bed | undefined,
  photo: BedPhoto,
  zone: readonly (readonly Point[])[],
  heights?: readonly BedHeight[],
): Bed {
  return {
    shown: true,
    kept: before?.kept ?? false,
    photo,
    ...(zone.length > 0 ? { zone } : {}),
    ...(heights?.length ? { heights } : {}),
  };
}

/**
 * What fitting the view shows: the artboard, and the photo of the bed where the canvas
 * shows it, which reaches beyond the artboard, in mm.
 */
export function shownArea(
  artboard: { readonly width: number; readonly height: number },
  bed: Bed | undefined,
): { x: number; y: number; width: number; height: number } {
  const photo = bed?.shown ? bed.photo : undefined;
  if (!photo) {
    return { x: 0, y: 0, width: artboard.width, height: artboard.height };
  }
  const [left, top] = [Math.min(0, photo.x), Math.min(0, photo.y)];
  return {
    x: left,
    y: top,
    width: Math.max(artboard.width, photo.x + photo.width) - left,
    height: Math.max(artboard.height, photo.y + photo.height) - top,
  };
}
