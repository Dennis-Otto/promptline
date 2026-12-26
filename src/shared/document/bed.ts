/**
 * The bed of the laser as its camera saw it, the mat of the C1 as its scanner did, or the
 * photo made straight onto the artboard in mm, which the canvas shows under the drawing
 * and no export writes, and the zone where
 * material lies, less a margin from its edges, its holes and its burns, where objects
 * belong; with the outline of each piece of material found on the photo and of each
 * holder, such as a clamp, that holds one down. A document keeps them as any other
 * change, so that a step undoes them; the project keeps the photo only where the user
 * wants it kept.
 */

/** A point in mm on the artboard. */
export type Point = readonly [number, number];

/** The cameras of the X1: the overview camera in its lid and the close one on its head. */
export const BED_CAMERAS = ["far", "near"] as const;
export type BedCamera = (typeof BED_CAMERAS)[number];
/** What a photo of the bed comes from: a camera of the X1, the scanner of the C1, or the O1's scan of its board. */
export const BED_SOURCES = [...BED_CAMERAS, "scan", "board"] as const;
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

/**
 * The outline of something found on the photo of the bed: closed loops in mm on the
 * artboard, holes inside the loops that hold them, as the rule of even and odd fills
 * them.
 */
export type BedShape = readonly (readonly Point[])[];

/** What a photo of the bed found on it: the pieces of material and what holds them down. */
export interface BedOutlines {
  readonly pieces: readonly BedShape[];
  readonly holders: readonly BedShape[];
  /** The stretches of the edges of the pieces that the photo only guesses, each a line. */
  readonly unsure?: readonly (readonly Point[])[];
}

/** The bed: its photo, whether the project keeps it, and the zone. */
export interface Bed {
  readonly photo?: BedPhoto | undefined;
  /**
   * Whether the canvas showed the photo, as a drawing said before the toggles of the
   * status bar: they show or hide the photo and what was found on it for every
   * drawing now (BedView), so the canvas no longer reads it; a drawing keeps it, true
   * for each new photo, so that an older Promptline shows the photo of a newer file.
   */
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
   * That the zone was set by hand, as the user said where the material lies, rather than
   * found: the next photo of the same material keeps it, and the check trusts it for
   * clear material too, which no camera sees. None for a zone found.
   */
  readonly zoneBy?: "user" | undefined;
  /**
   * The heights that the red dot of the X1 measured last, each at its point: the photo
   * of the overview camera lies at their mean, and the canvas marks where they are.
   */
  readonly heights?: readonly BedHeight[] | undefined;
  /**
   * What the heights were measured on, where the red dot measured them with a photo of
   * the overview camera, so that a later photo of the same material on the same bed
   * lies at them without measuring again. None in a file of an older Promptline, and
   * where the heights came otherwise.
   */
  readonly measuredOn?: MeasuredOn | undefined;
  /**
   * The pieces of material that the photo showed, each by its outline, in the order
   * that a reader goes: rows from the top, each from the left. None where the photo
   * found none.
   */
  readonly pieces?: readonly BedShape[] | undefined;
  /**
   * What holds the material down on the photo, such as clamps, weights or magnets,
   * each by its outline, in the order that a reader goes: no material, which areas
   * kept free keep the parts off once the user wants it.
   */
  readonly holders?: readonly BedShape[] | undefined;
  /**
   * The stretches of the edges of the pieces that the photo doesn't show clearly, each a
   * line in mm on the artboard, which the canvas draws dashed: where a shadow lies across a
   * board, or a dark sheet over the dark bed. None where it is sure of all of them, and in a
   * file of an older Promptline.
   */
  readonly unsure?: readonly (readonly Point[])[] | undefined;
  /**
   * The plate, counted from 0, that the bed lies under on the canvas, which its photo,
   * its zone and its heights belong to: the plate shown when the photo was taken, or
   * that a design was placed onto the material on. Its places are on that plate's
   * artboard, as each plate goes to the laser alone. The first where it says none.
   */
  readonly plate?: number | undefined;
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

/**
 * The material and the bed that the red dot measured the heights on with a photo: the
 * mean of the heights, which ties this to them, as other heights make it count no
 * more; the id of the document's material and the thickness of the material in mm that
 * was asked for then, null for none; and the boxes of the pieces of material on that
 * photo, made straight at that height, in mm on the artboard in the order that a
 * reader goes.
 */
export interface MeasuredOn {
  readonly height: number;
  readonly material: string | null;
  readonly thickness: number | null;
  readonly pieces: readonly Box[];
}

/**
 * How far in mm an edge of a piece of material may lie from where it lay, as two
 * photos of the overview camera find it, and the bed still count as the same.
 */
export const SAME_BED_MM = 2;

/**
 * How the pieces of material on a photo differ from those that the heights were
 * measured on, in words for the agent; null where they are as many and each lies where
 * it lay, every edge of its box within SAME_BED_MM.
 */
export function bedChange(
  then: readonly Box[],
  now: readonly Box[],
): string | null {
  if (then.length !== now.length) {
    return `the photo shows ${now.length} piece(s) of material, the one that it was measured with ${then.length}`;
  }
  let off = 0;
  then.forEach((was, at) => {
    const is = now[at] as Box;
    off = Math.max(
      off,
      Math.abs(is.x - was.x),
      Math.abs(is.y - was.y),
      Math.abs(is.x + is.width - was.x - was.width),
      Math.abs(is.y + is.height - was.y - was.height),
    );
  });
  return off > SAME_BED_MM
    ? `a piece of material lies up to ${Math.round(off * 10) / 10} mm from where it lay`
    : null;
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

/** The most pieces and holders a bed keeps, each. */
export const MAX_BED_SHAPES = 200;

/** Why the pieces or the holders of a bed are wrong, or null for right ones. */
function shapesProblem(shapes: unknown, what: string): string | null {
  if (!Array.isArray(shapes) || shapes.length > MAX_BED_SHAPES) {
    return `the ${what} of the bed are a list of at most ${MAX_BED_SHAPES} outlines`;
  }
  let points = 0;
  for (const shape of shapes) {
    const problem =
      Array.isArray(shape) && shape.length > 0
        ? zoneProblem(shape)
        : "it has a loop or more";
    if (problem) {
      return `each of the ${what} of the bed is an outline of loops as the zone is: ${problem}`;
    }
    for (const loop of shape as Point[][]) {
      points += loop.length;
    }
  }
  return points > MAX_ZONE_POINTS
    ? `the ${what} of the bed have at most ${MAX_ZONE_POINTS} points`
    : null;
}

/** Whether what the heights of a bed were measured on is right, as MeasuredOn says it. */
function measuredOnRight(on: unknown): boolean {
  const raw = (on ?? {}) as Record<string, unknown>;
  return (
    finite(raw.height) &&
    (raw.material === null || typeof raw.material === "string") &&
    (raw.thickness === null || finite(raw.thickness)) &&
    Array.isArray(raw.pieces) &&
    raw.pieces.length <= MAX_BED_SHAPES &&
    raw.pieces.every(
      (box: unknown) =>
        !!box &&
        typeof box === "object" &&
        [
          (box as Box).x,
          (box as Box).y,
          (box as Box).width,
          (box as Box).height,
        ].every(finite),
    )
  );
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
      return `the photo of the bed names what took it, ${BED_SOURCES.join(", ")}, and when it was taken`;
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
  if (raw.measuredOn !== undefined && !measuredOnRight(raw.measuredOn)) {
    return `what the heights of the bed were measured on is their mean height, the id of a material or null, a thickness in mm or null, and the boxes of at most ${MAX_BED_SHAPES} pieces`;
  }
  for (const what of ["pieces", "holders"] as const) {
    const problem =
      raw[what] === undefined ? null : shapesProblem(raw[what], what);
    if (problem) {
      return problem;
    }
  }
  if (
    raw.plate !== undefined &&
    !(Number.isInteger(raw.plate) && (raw.plate as number) >= 0)
  ) {
    return "the plate of the bed is a whole number from 0";
  }
  if (raw.unsure !== undefined) {
    const problem = zoneProblem(raw.unsure);
    if (problem) {
      return `the unsure edges of the bed are lines as the loops of a zone are: ${problem}`;
    }
  }
  if (raw.zoneBy !== undefined && raw.zoneBy !== "user") {
    return "the zone of the bed says user where it was set by hand, and nothing where it was found";
  }
  return raw.zone === undefined ? null : zoneProblem(raw.zone);
}

/** A box in mm: its left and top edges, and its size. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Things in the order that a reader goes, by their boxes: rows from the top, each from
 * the left, a thing in the row of the first one whose height its middle lies within.
 */
export function readingOrder<T>(
  things: readonly T[],
  boxOf: (thing: T) => Box,
): T[] {
  const middle = (thing: T, across: boolean) => {
    const box = boxOf(thing);
    return across ? box.x + box.width / 2 : box.y + box.height / 2;
  };
  const rows: T[][] = [];
  let bottom = Number.NEGATIVE_INFINITY;
  for (const thing of [...things].sort(
    (one, two) => middle(one, false) - middle(two, false),
  )) {
    const row = rows.at(-1);
    if (row && middle(thing, false) <= bottom) {
      row.push(thing);
    } else {
      const box = boxOf(thing);
      rows.push([thing]);
      bottom = box.y + box.height;
    }
  }
  return rows.flatMap((row) =>
    row.sort((one, two) => middle(one, true) - middle(two, true)),
  );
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

/** The most bands of a zoneTest, and how many edges it takes for each band. */
const ZONE_BANDS = 1024;
const BAND_EDGES = 4;

/**
 * A test of whether a point lies in a zone, which tells it as inZone does, to the last
 * bit, made once for the many points that a check asks about one zone: the edges of its
 * loops sorted into bands across it, so that a point looks only at the edges of its
 * band. A wheel of two thousand points has some ten edges in a band, and inZone looked
 * at all of them for each point.
 */
export function zoneTest(
  zone: readonly (readonly Point[])[],
): (point: Point) => boolean {
  // The edges in the order of inZone, each from its point to the one before it; a
  // level edge crosses no row of points, as inZone counts.
  const edges: number[] = [];
  for (const loop of zone) {
    for (
      let at = 0, before = loop.length - 1;
      at < loop.length;
      before = at, at += 1
    ) {
      const [x1, y1] = loop[at] as Point;
      const [x0, y0] = loop[before] as Point;
      if (y0 !== y1) {
        edges.push(x0, y0, x1, y1);
      }
    }
  }
  if (!edges.every(Number.isFinite)) {
    return (point) => inZone(zone, point);
  }
  // Without an edge, top lies below bottom, and no point lies between them.
  let [top, bottom] = [Infinity, -Infinity];
  for (let at = 1; at < edges.length; at += 2) {
    top = Math.min(top, edges[at] as number);
    bottom = Math.max(bottom, edges[at] as number);
  }
  const count = Math.max(
    1,
    Math.min(ZONE_BANDS, Math.ceil(edges.length / 4 / BAND_EDGES)),
  );
  const height = (bottom - top) / count;
  const bandOf = (y: number) =>
    Math.min(count - 1, Math.floor((y - top) / height));
  const bands = Array.from({ length: count }, (): number[] => []);
  for (let at = 0; at < edges.length; at += 4) {
    const [y0, y1] = [edges[at + 1] as number, edges[at + 3] as number];
    // An edge crosses the row of a point from the lower of its ends up to, not
    // including, the higher, so it lies in each band from that of one to the other.
    for (
      let band = bandOf(Math.min(y0, y1));
      band <= bandOf(Math.max(y0, y1));
      band += 1
    ) {
      (bands[band] as number[]).push(
        edges[at] as number,
        y0,
        edges[at + 2] as number,
        y1,
      );
    }
  }
  return ([x, y]) => {
    // Above or below all edges, no edge crosses its row.
    if (!(y >= top && y < bottom)) {
      return false;
    }
    const band = bands[bandOf(y)] as number[];
    let inside = false;
    for (let at = 0; at < band.length; at += 4) {
      const x0 = band[at] as number;
      const y0 = band[at + 1] as number;
      const x1 = band[at + 2] as number;
      const y1 = band[at + 3] as number;
      if (y1 > y !== y0 > y && x < ((x0 - x1) * (y - y1)) / (y0 - y1) + x1) {
        inside = !inside;
      }
    }
    return inside;
  };
}

/** The zoneTest of each zone, made once for it: a zone is never changed, only replaced. */
const zoneTests = new WeakMap<
  readonly (readonly Point[])[],
  (point: Point) => boolean
>();

/**
 * The zoneTest of a zone, kept with it, for the checks that ask the same zone about
 * many points, as the check of each object on the material that the camera found.
 */
export function zoneTestOf(
  zone: readonly (readonly Point[])[],
): (point: Point) => boolean {
  let test = zoneTests.get(zone);
  if (!test) {
    test = zoneTest(zone);
    zoneTests.set(zone, test);
  }
  return test;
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
  // The crossings of each row's middle line, side by side of the loops in turn: each
  // side tried on the rows between its ends only, and as many more each way as
  // rounding could move them; on every row where an end is no number.
  const crossingsOf: number[][] = Array.from({ length: rows }, () => []);
  const margin = 2 + Math.ceil((Math.abs(top / cell) + rows) * 2 ** -40);
  for (const loop of zone) {
    for (
      let at = 0, before = loop.length - 1;
      at < loop.length;
      before = at, at += 1
    ) {
      const [x1, y1] = loop[at] as Point;
      const [x0, y0] = loop[before] as Point;
      // The rows of the side's ends, not whole; NaN, which `| 0` makes 0, gives all.
      const end0 = (y0 - top) / cell - 0.5;
      const end1 = (y1 - top) / cell - 0.5;
      const low = Math.floor(Math.min(end0, end1)) - margin;
      const high = Math.ceil(Math.max(end0, end1)) + margin;
      const first = Math.min(rows, Math.max(0, low)) | 0;
      const last =
        rows - 1 - (Math.min(rows, Math.max(0, rows - 1 - high)) | 0);
      for (let row = first; row <= last; row += 1) {
        const y = top + (row + 0.5) * cell;
        if (y1 > y !== y0 > y) {
          (crossingsOf[row] as number[]).push(
            x1 + ((x0 - x1) * (y - y1)) / (y0 - y1),
          );
        }
      }
    }
  }
  for (let row = 0; row < rows; row += 1) {
    const crossings = crossingsOf[row] as number[];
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
  // The cells along the edges of the grid stay out, having neighbours beyond it.
  const whole = new Uint8Array(columns * rows);
  for (let row = 1; row < rows - 1; row += 1) {
    for (let at = row * columns + 1; at < (row + 1) * columns - 1; at += 1) {
      whole[at] =
        (inside[at] as number) &
        (inside[at - 1] as number) &
        (inside[at + 1] as number) &
        (inside[at - columns] as number) &
        (inside[at + columns] as number);
    }
  }
  return whole;
}

/** How far in mm a zone set by hand may reach beyond the pieces of a new photo and still lie on them. */
const BY_HAND_SLACK = 5;

/** The box round all the points of loops. */
function boxOfLoops(loops: readonly (readonly Point[])[]): Box {
  let [left, top, right, bottom] = [
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ];
  for (const [x, y] of loops.flat()) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** The machine whose bed a photo shows: both cameras of the X1 show the same. */
const bedOf = ({ camera }: BedPhoto): string =>
  (BED_CAMERAS as readonly string[]).includes(camera) ? "x1" : camera;

/**
 * The zone that was set by hand before, as a new photo keeps it: under the same plate,
 * while the bed is the same, its pieces as many and where they lay, or none, as of clear
 * acrylic; or where the zone lies on the pieces found now and covers most of them, so
 * that it is the same board, whose outline the photo found otherwise. Null for a zone
 * that was found, and where other material lies on the bed now.
 */
function keptByHand(
  before: Bed | undefined,
  photo: BedPhoto,
  pieces: readonly BedShape[],
  plate: number,
): Pick<Bed, "zone" | "zoneBy"> | null {
  if (
    !before?.zone?.length ||
    before.zoneBy !== "user" ||
    (before.plate ?? 0) !== plate ||
    // The bed of another machine, such as the mat of the C1 after that of the X1.
    (before.photo && bedOf(before.photo) !== bedOf(photo))
  ) {
    return null;
  }
  const kept = { zone: before.zone, zoneBy: "user" } as const;
  const now = pieces.map(boxOfLoops);
  if (bedChange((before.pieces ?? []).map(boxOfLoops), now) === null) {
    return kept;
  }
  const zone = boxOfLoops(before.zone);
  const all = boxOfLoops(
    pieces
      .filter((_, at) => {
        const box = now[at] as Box;
        return (
          box.x < zone.x + zone.width &&
          zone.x < box.x + box.width &&
          box.y < zone.y + zone.height &&
          zone.y < box.y + box.height
        );
      })
      .flat(),
  );
  return zone.x >= all.x - BY_HAND_SLACK &&
    zone.y >= all.y - BY_HAND_SLACK &&
    zone.x + zone.width <= all.x + all.width + BY_HAND_SLACK &&
    zone.y + zone.height <= all.y + all.height + BY_HAND_SLACK &&
    zone.width * zone.height >= (all.width * all.height) / 2
    ? kept
    : null;
}

/**
 * The bed with a new photo and the zone found on it: shown, kept as before, and
 * without the zone of an older photo where the new one found none; with the heights
 * that the photo lies at, where the red dot measured them, and what they were measured
 * on while they are those of before; and the pieces and holders that the photo found,
 * if any, never those of an older one. A zone set by hand stays while the same material
 * lies there (keptByHand).
 */
export function photographedBed(
  before: Bed | undefined,
  photo: BedPhoto,
  zone: readonly (readonly Point[])[],
  heights?: readonly BedHeight[],
  outlines?: BedOutlines,
  // The plate shown, which a new photo lies under; a photo made straight again stays.
  plate = before?.plate ?? 0,
): Bed {
  const on = before?.measuredOn;
  const byHand = keptByHand(before, photo, outlines?.pieces ?? [], plate);
  return {
    shown: true,
    kept: before?.kept ?? false,
    ...(plate > 0 ? { plate } : {}),
    photo,
    ...(byHand ?? (zone.length > 0 ? { zone } : {})),
    ...(heights?.length ? { heights } : {}),
    ...(on && on.height === meanHeight(heights) ? { measuredOn: on } : {}),
    ...(outlines?.pieces.length ? { pieces: outlines.pieces } : {}),
    ...(outlines?.holders.length ? { holders: outlines.holders } : {}),
    ...(outlines?.unsure?.length ? { unsure: outlines.unsure } : {}),
  };
}

/**
 * What the canvas shows of the bed, as the two toggles of the status bar choose it for
 * every drawing, and the phone too: the photo of the camera or the scan, and what was
 * found on it, the zone where objects belong and the holders. Neither changes what the
 * check finds, the files for xTool Studio or a job: hidden is only not drawn.
 */
export interface BedView {
  readonly photo: boolean;
  readonly found: boolean;
}

/** The bed all shown, as the app starts the first time. */
export const BED_SHOWN: BedView = { photo: true, found: true };

/** Whether the bed has something found that the canvas outlines: a zone, a piece or a holder. */
export function bedFound(bed: Bed | undefined): boolean {
  return Boolean(
    bed?.zone?.length || bed?.pieces?.length || bed?.holders?.length,
  );
}

/** The pieces of the bed, counted from 0, of whose edge the photo only guesses a stretch: a stretch lies on the outline of its piece. */
export function unsurePieces(bed: Bed): ReadonlySet<number> {
  const outlines = (bed.pieces ?? []).map((piece) => piece.flat());
  return new Set(
    (bed.unsure ?? []).map(([first]) => {
      const [x, y] = first as Point;
      const away = outlines.map((points) =>
        Math.min(
          ...points.map((point, at) => {
            const [ax, ay] = point;
            const [bx, by] = points[(at + 1) % points.length] as Point;
            const [dx, dy] = [bx - ax, by - ay];
            const along = Math.min(
              1,
              Math.max(
                0,
                ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1),
              ),
            );
            return Math.hypot(x - ax - along * dx, y - ay - along * dy);
          }),
        ),
      );
      return away.indexOf(Math.min(...away));
    }),
  );
}

/** The labels of the steps that remove the photo of a camera, and a scan of the C1 or the O1. */
export const REMOVE_PHOTO_LABEL = "Remove the bed photo";
export const REMOVE_SCAN_LABEL = "Remove the scan";

/**
 * The step that removes the photo or the scan from its plate with all that was found
 * on it, the zone, the pieces and the holders, as one step that undo brings back: its
 * label and the bed that stays, the heights that the red dot measured, at which the
 * next photo lies, or none. Null where the bed has neither a photo nor anything found.
 */
export function photoRemoval(
  bed: Bed | undefined,
): { readonly label: string; readonly bed: Bed | null } | null {
  if (!(bed?.photo || bedFound(bed))) {
    return null;
  }
  const {
    photo,
    zone: _zone,
    zoneBy: _zoneBy,
    pieces: _pieces,
    holders: _holders,
    unsure: _unsure,
    ...rest
  } = bed as Bed;
  const scanned = photo?.camera === "scan" || photo?.camera === "board";
  return {
    label: scanned ? REMOVE_SCAN_LABEL : REMOVE_PHOTO_LABEL,
    bed: rest.heights ? rest : null,
  };
}

/**
 * Whether a drawing has a photo of the bed now that it didn't have before, by the time
 * it was taken: a photo or scan just taken, or one that undo brought back.
 */
export function newPhoto(
  before: string | undefined,
  bed: Bed | undefined,
): boolean {
  return bed?.photo !== undefined && bed.photo.taken !== before;
}

/**
 * What fitting the view shows: the artboard, and the photo of the bed where the canvas
 * shows it, which reaches beyond the artboard, in mm.
 */
export function shownArea(
  artboard: { readonly width: number; readonly height: number },
  bed: Bed | undefined,
  shown = true,
): { x: number; y: number; width: number; height: number } {
  const photo = shown ? bed?.photo : undefined;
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

/** Loops in mm moved across and down by distances, such as a zone onto the plate that it lies under. */
export function movedLoops(
  loops: readonly (readonly Point[])[],
  by: number,
  down: number,
): Point[][] {
  return loops.map((loop) => loop.map(([x, y]): Point => [x + by, y + down]));
}

/** The bed under a plate, counted from 0: its places stay, as they are those of the plate's artboard. */
export function bedOnPlate(bed: Bed, plate: number): Bed {
  const { plate: _plate, ...rest } = bed;
  return plate > 0 ? { ...rest, plate } : rest;
}

/**
 * The bed moved across and down by distances in mm, its photo, zone, pieces, holders,
 * heights and the pieces that they were measured on together: as it lies on the
 * canvas under a plate after the first.
 */
export function movedBed(bed: Bed, by: number, down: number): Bed {
  return {
    ...bed,
    ...(bed.photo
      ? { photo: { ...bed.photo, x: bed.photo.x + by, y: bed.photo.y + down } }
      : {}),
    ...(bed.zone ? { zone: movedLoops(bed.zone, by, down) } : {}),
    ...(bed.pieces
      ? { pieces: bed.pieces.map((piece) => movedLoops(piece, by, down)) }
      : {}),
    ...(bed.holders
      ? { holders: bed.holders.map((holder) => movedLoops(holder, by, down)) }
      : {}),
    ...(bed.unsure ? { unsure: movedLoops(bed.unsure, by, down) } : {}),
    ...(bed.heights
      ? {
          heights: bed.heights.map((at) => ({
            ...at,
            x: at.x + by,
            y: at.y + down,
          })),
        }
      : {}),
    ...(bed.measuredOn
      ? {
          measuredOn: {
            ...bed.measuredOn,
            pieces: bed.measuredOn.pieces.map((box) => ({
              ...box,
              x: box.x + by,
              y: box.y + down,
            })),
          },
        }
      : {}),
  };
}
