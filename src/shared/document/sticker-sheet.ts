/**
 * A sticker sheet: a sheet of A4, A5, the mat of the C1 or a size of its own, filled
 * with copies of a sticker, its print and its contour, as many as fit at a gap. The
 * copies stand in rows, each row shifted against the one above where that lets the
 * rows come closer, as the points of one row of stars reach between those of the
 * next; the whole may turn a quarter where that fits more. By default each sticker is
 * cut through its backing, a loose piece to peel off when it's needed, with a peel tab
 * or a peel border to help; or the stickers are kiss cut on the sheet and the border
 * of the sheet is cut through around them. Registration marks at the corners of the
 * sheet let the camera of the C1 lay the cuts onto the print. Plain functions, so that
 * the window and the chat fill the same sheet.
 */
import { CUT_STYLE } from "./folding.ts";
import {
  CUT_MODES,
  type CutMode,
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Layer,
  type Matrix,
  processOf,
  stacked,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import type { Point } from "./path-data.ts";
import {
  DEFAULT_BORDER,
  DEFAULT_TAB,
  KISS_STYLE,
  kissLayerBelow,
  linesData,
  MAX_BORDER,
  type Outline,
  outerLoops,
  PEEL_NAMES,
  PEELS,
  type Peel,
  type PeelNames,
  peelable,
  peelLines,
  running,
  TAB_CLEARANCE,
  throughLayerOf,
} from "./peel.ts";
import {
  DEFAULT_REGISTRATION,
  REGISTRATION_LAYERS,
  registrationEdit,
} from "./print-cut.ts";
import { objectLines } from "./weeding.ts";

/** The sizes of a sheet: A4, A5, the mat of the C1, or one of its own. */
export const SHEET_SIZES = ["a4", "a5", "c1", "custom"] as const;
export type SheetSize = (typeof SHEET_SIZES)[number];

/** The width and the height in mm of each sheet of a known size. */
export const SHEETS: Readonly<
  Record<Exclude<SheetSize, "custom">, readonly [number, number]>
> = { a4: [210, 297], a5: [148, 210], c1: [304.8, 304.8] };

/** What a sticker sheet is made of: its size, the gap, how it's cut, and the marks. */
export interface StickerSheet {
  readonly size: SheetSize;
  /** The size of a sheet of its own, in mm; the others have theirs. */
  readonly width: number;
  readonly height: number;
  /** The space between the cuts of two stickers, in mm. */
  readonly gap: number;
  /** Through the backing, each sticker a loose piece, or a kiss cut on the sheet. */
  readonly cut: CutMode;
  /** How a sticker cut through peels: as it is, by a tab, or by a border. */
  readonly peel: Peel;
  /** The distance of a peel border, in mm. */
  readonly border: number;
  /** Whether registration marks at the corners let the camera find the print. */
  readonly marks: boolean;
}

export const DEFAULT_STICKER_SHEET: StickerSheet = {
  size: "a4",
  width: 210,
  height: 297,
  gap: 3,
  cut: "through",
  peel: "tab",
  border: DEFAULT_BORDER,
  marks: true,
};

/** The widest gap, and the smallest and the largest side of a sheet, in mm. */
export const MAX_GAP = 50;
export const SHEET_SIDES = [20, 2000] as const;
/** How far the stickers keep from the edges of the sheet, in mm, and with marks at its corners. */
export const EDGE = 5;
export const MARKS_EDGE = 15;
/** How far the border of a kiss-cut sheet runs around its stickers, in mm. */
export const FRAME = 3;
/** The most objects a sheet makes, so that a tiny sticker can't make a million. */
export const MAX_SHEET_OBJECTS = 1000;

/** The width and the height of a sheet, in mm. */
export function sheetSize(sheet: StickerSheet): [number, number] {
  return sheet.size === "custom"
    ? [sheet.width, sheet.height]
    : [...SHEETS[sheet.size]];
}

/** Why the numbers of a sticker sheet are wrong, or null where they are right. */
export function stickerSheetProblem(raw: unknown): string | null {
  const sheet = (raw ?? {}) as Record<string, unknown>;
  const side = (value: unknown) =>
    typeof value === "number" &&
    value >= SHEET_SIDES[0] &&
    value <= SHEET_SIDES[1];
  return SHEET_SIZES.includes(sheet.size as SheetSize) &&
    (sheet.size !== "custom" || (side(sheet.width) && side(sheet.height))) &&
    typeof sheet.gap === "number" &&
    sheet.gap > 0 &&
    sheet.gap <= MAX_GAP &&
    CUT_MODES.includes(sheet.cut as CutMode) &&
    PEELS.includes(sheet.peel as Peel) &&
    typeof sheet.border === "number" &&
    sheet.border > 0 &&
    sheet.border <= MAX_BORDER &&
    typeof sheet.marks === "boolean"
    ? null
    : `its size is ${SHEET_SIZES.join(", ")}, one of its own ${SHEET_SIDES[0]} to ${SHEET_SIDES[1]} mm on each side; its gap above 0 and at most ${MAX_GAP} mm; its cut ${CUT_MODES.join(" or ")}; its peel ${PEELS.join(", ")}; and its peel border above 0 and at most ${MAX_BORDER} mm`;
}

/** The extent across of shapes in each band of a grid down, -Infinity to Infinity where none. */
interface Bands {
  readonly low: Float64Array;
  readonly high: Float64Array;
}

/** The extent across of closed outlines in each band of a grid, from the top down. */
function bandsOf(
  loops: readonly (readonly Point[])[],
  top: number,
  step: number,
  count: number,
): Bands {
  const low = new Float64Array(count).fill(Infinity);
  const high = new Float64Array(count).fill(-Infinity);
  for (const loop of loops) {
    loop.forEach((a, at) => {
      const b = loop[(at + 1) % loop.length] as Point;
      const [above, below] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
      const first = Math.floor((above - top) / step);
      const last = Math.floor((below - top) / step);
      for (let band = first; band <= last; band += 1) {
        // Where the side runs within the band, its ends there.
        const ends =
          a[1] === b[1]
            ? [a[0], b[0]]
            : [
                Math.max(above, top + band * step),
                Math.min(below, top + (band + 1) * step),
              ].map((y) => a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]));
        low[band] = Math.min(low[band] as number, ...ends);
        high[band] = Math.max(high[band] as number, ...ends);
      }
    });
  }
  return { low, high };
}

/** The bands of shapes grown by a distance all round, at least as wide as truly grown. */
function grown({ low, high }: Bands, distance: number, step: number): Bands {
  const count = low.length;
  const reach = Math.floor(distance / step) + 1;
  const out = {
    low: new Float64Array(count).fill(Infinity),
    high: new Float64Array(count).fill(-Infinity),
  };
  for (let band = 0; band < count; band += 1) {
    const from = Math.max(0, band - reach);
    const to = Math.min(count - 1, band + reach);
    for (let other = from; other <= to; other += 1) {
      // The nearest two points of two bands lie a band less apart than the bands.
      const down = Math.max(0, Math.abs(band - other) - 1) * step;
      const wide = Math.sqrt(distance * distance - down * down);
      out.low[band] = Math.min(
        out.low[band] as number,
        (low[other] as number) - wide,
      );
      out.high[band] = Math.max(
        out.high[band] as number,
        (high[other] as number) + wide,
      );
    }
  }
  return out;
}

/** Whether a shape moved across and some bands down comes into the grown shape. */
function clash(
  shape: Bands,
  halo: Bands,
  across: number,
  down: number,
): boolean {
  for (let band = 0; band + down < shape.low.length; band += 1) {
    if (
      (shape.low[band] as number) + across <
        (halo.high[band + down] as number) &&
      (shape.high[band] as number) + across > (halo.low[band + down] as number)
    ) {
      return true;
    }
  }
  return false;
}

/** A box in mm: its left, right, top and bottom. */
interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** The box round the points of loops, one after the other: some hundred thousand at once overflow the stack. */
function boxOfLoops(loops: readonly (readonly Point[])[]): Box {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const loop of loops) {
    for (const [x, y] of loop) {
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  return { left, right, top, bottom };
}

/** The rows of copies of a shape: how far apart across, how far a row shifts, and how far down. */
export interface Lattice {
  readonly pitch: number;
  readonly shift: number;
  readonly down: number;
}

/** The shifts of a row against the one above that a lattice tries, as shares of its pitch. */
const SHIFTS = [0, 1 / 2, 1 / 3, 2 / 3, 1 / 4, 3 / 4];

/**
 * The lattices of copies of closed outlines that keep a gap between them, one for each
 * shift that a row may take: the copies of a row as close as the gap lets them, and
 * the rows as close as their shift lets them. The outlines are measured in bands down,
 * a tenth of a mm high or more for a large shape, each as wide as the shape in it.
 */
export function lattices(
  loops: readonly (readonly Point[])[],
  gap: number,
): Lattice[] {
  const box = boxOfLoops(loops);
  const height = box.bottom - box.top;
  const step = Math.max(0.1, (height + 2 * gap) / 400);
  const top = box.top - gap - 2 * step;
  const count = Math.ceil((height + 2 * gap) / step) + 5;
  const shape = bandsOf(loops, top, step, count);
  const halo = grown(shape, gap, step);
  let pitch = 0;
  for (let band = 0; band < count; band += 1) {
    pitch = Math.max(
      pitch,
      (halo.high[band] as number) - (shape.low[band] as number),
    );
  }
  const reach = Math.ceil((2 * (box.right - box.left + 2 * gap)) / pitch) + 1;
  return SHIFTS.map((share) => {
    const shift = share * pitch;
    // Whether a row some bands down clashes with one above, or with one further up.
    const clashes = (down: number) => {
      for (let row = 1; row * down < count; row += 1) {
        for (let column = -reach; column <= reach; column += 1) {
          if (clash(shape, halo, row * shift + column * pitch, row * down)) {
            return true;
          }
        }
      }
      return false;
    };
    let down = 1;
    while (clashes(down)) {
      down += 1;
    }
    return { pitch, shift, down: down * step };
  });
}

/** Where copies of a shape in a box go in a lattice within an area, at most a number of them. */
function placed(
  lattice: Lattice,
  box: Box,
  area: { x: number; y: number; width: number; height: number },
  most: number,
): Point[] {
  const [width, height] = [box.right - box.left, box.bottom - box.top];
  const places: Point[] = [];
  for (let row = 0; height + row * lattice.down <= area.height; row += 1) {
    const offset = (row * lattice.shift) % lattice.pitch;
    for (
      let column = 0;
      width + offset + column * lattice.pitch <= area.width &&
      places.length < most;
      column += 1
    ) {
      places.push([
        area.x - box.left + offset + column * lattice.pitch,
        area.y - box.top + row * lattice.down,
      ]);
    }
  }
  return places;
}

/** The objects of a sticker and its contours, which are cut. */
export interface Sticker {
  readonly objects: Id[];
  readonly contours: Id[];
}

/**
 * The sticker of the objects: those that are closed and cut are its contours; without
 * one among them, the smallest closed outline that cuts around them all, which a
 * sticker made of them has beside it. Throws a DocumentError where there is none.
 */
export function stickerOf(document: Document, ids: readonly Id[]): Sticker {
  const chosen = stacked(document, ids).filter(
    (id) => document.objects[id]?.helper !== true,
  );
  const cut = (id: Id) =>
    processOf(document, id) === "cut" && peelable(document, [id]).length > 0;
  let contours = chosen.filter(cut);
  if (contours.length === 0 && chosen.length > 0) {
    const boxOf = (id: Id) =>
      boxOfLoops(
        objectLines(document.objects[id] as DrawObject).map(
          ({ points }) => points,
        ),
      );
    const all = chosen.map(boxOf);
    const box = {
      left: Math.min(...all.map(({ left }) => left)),
      right: Math.max(...all.map(({ right }) => right)),
      top: Math.min(...all.map(({ top }) => top)),
      bottom: Math.max(...all.map(({ bottom }) => bottom)),
    };
    const area = ({ left, right, top, bottom }: Box) =>
      (right - left) * (bottom - top);
    contours = Object.keys(document.objects)
      .filter((id) => !chosen.includes(id) && cut(id))
      .map((id) => ({ id, box: boxOf(id) }))
      .filter(
        ({ box: around }) =>
          around.left <= box.left &&
          around.right >= box.right &&
          around.top <= box.top &&
          around.bottom >= box.bottom,
      )
      .sort((one, two) => area(one.box) - area(two.box))
      .slice(0, 1)
      .map(({ id }) => id);
  }
  if (contours.length === 0) {
    throw new DocumentError(
      "A sticker sheet takes a sticker with a closed contour to cut: make a sticker of the design first, or select its contour with it.",
    );
  }
  return {
    objects: stacked(document, [...chosen, ...contours]),
    contours,
  };
}

/** Whether a sticker is printed, so that its sheet takes registration marks. */
export function printed(document: Document, sticker: Sticker): boolean {
  return sticker.objects.some(
    (id) => processOf(document, id) === "print-and-cut",
  );
}

/** The names of what a sticker sheet adds, as the window or the chat gives them. */
export interface StickerSheetNames extends PeelNames {
  readonly sticker: string;
  readonly sheet: string;
  /** The border of a kiss-cut sheet, which is cut through. */
  readonly frame: string;
  readonly marks: string;
}

export const STICKER_SHEET_NAMES: StickerSheetNames = {
  ...PEEL_NAMES,
  sticker: "Sticker",
  sheet: "Sticker sheet",
  frame: "Sheet border",
  marks: REGISTRATION_LAYERS[0] as string,
};

/** The cut of each contour of a sticker in the frame of the sheet: what is cut through, what kiss cut. */
interface Cuts {
  readonly through: Outline[] | null;
  readonly kiss: Outline[] | null;
}

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
const QUARTER: Matrix = [0, 1, -1, 0, 0, 0];
const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

function times(one: Matrix, two: Matrix): Matrix {
  const [a, b, c, d, e, f] = one;
  const [g, h, i, j, k, l] = two;
  return [
    tidy(a * g + c * h),
    tidy(b * g + d * h),
    tidy(a * i + c * j),
    tidy(b * i + d * j),
    tidy(a * k + c * l + e),
    tidy(b * k + d * l + f),
  ];
}

/**
 * The links of an object to another, which a copy keeps to the copy of the other. One to
 * an object that has no copy goes, as it would take each copy back onto that one, or
 * onto the next shape drawn with its id; only the radius that a text bends by stays,
 * which moves nothing.
 */
const LINKS = ["follows", "centres", "along", "arcFrom"] as const;

/**
 * The step that fills a sticker sheet with copies of a sticker, at the top left of
 * the artboard: as many as fit within the edges of the sheet, the block of them in
 * its middle, each copy a group, its print on the layers of the print. Cut through,
 * each contour goes on the layer that cuts through, with its peel tab and the kiss
 * line across the tab's base, or its peel border, cut through, while the contour is
 * kiss cut; kiss cut, the contours go on the layer that kiss cuts and the border of
 * the sheet around them on the layer that cuts through. The layer that kiss cuts lies
 * below, so that the job runs it first. The sticker gives way to its copies. The peel
 * borders come from the caller, as only the window computes an outline at a distance:
 * the path data of each contour's, on the artboard. Throws a DocumentError where the
 * sheet is wrong or larger than the artboard, or no sticker fits it.
 */
export function stickerSheetEdit(
  document: Document,
  ids: readonly Id[],
  sheet: StickerSheet = DEFAULT_STICKER_SHEET,
  names: StickerSheetNames = STICKER_SHEET_NAMES,
  borders: ReadonlyMap<Id, string> = new Map(),
): {
  label: string;
  operations: Operation[];
  ids: Id[];
  count: number;
  turned: boolean;
} {
  const problem = stickerSheetProblem(sheet);
  if (problem) {
    throw new DocumentError(`The sticker sheet is wrong: ${problem}.`);
  }
  const [width, height] = sheetSize(sheet);
  if (
    width > document.artboard.width + 1e-6 ||
    height > document.artboard.height + 1e-6
  ) {
    throw new DocumentError(
      `The sheet of ${width} × ${height} mm is larger than the artboard.`,
    );
  }
  const sticker = stickerOf(document, ids);
  const peel = sheet.cut === "through" ? sheet.peel : "none";
  for (const id of sticker.contours) {
    if (peel === "border" && !borders.has(id)) {
      throw new DocumentError(
        "The peel border of the sticker can't be computed.",
      );
    }
  }
  const prints = sticker.objects.filter((id) => !sticker.contours.includes(id));
  // Each contour on the sheet: the lines that cut through and those that kiss cut.
  const cutsOf = (turn: Matrix): Cuts[] => {
    const turned = (lines: readonly Outline[]): Outline[] =>
      lines.map(({ points, closed }) => ({
        points: points.map(
          ([x, y]): Point => [
            turn[0] * x + turn[2] * y,
            turn[1] * x + turn[3] * y,
          ],
        ),
        closed,
      }));
    const lines = sticker.contours.map((id) =>
      turned(objectLines(document.objects[id] as DrawObject)),
    );
    return lines.map((own, at): Cuts => {
      if (sheet.cut === "kiss") {
        return { through: null, kiss: own };
      }
      if (peel === "tab") {
        const others = lines.filter((_, other) => other !== at).flat();
        const peeled = peelLines(own, DEFAULT_TAB, others);
        return { through: peeled.through, kiss: peeled.kiss };
      }
      if (peel === "border") {
        const border = objectLines({
          id: "border",
          kind: "path",
          name: "",
          transform: IDENTITY,
          style: CUT_STYLE,
          process: null,
          d: borders.get(sticker.contours[at] as Id) as string,
        });
        return { through: turned(border), kiss: own };
      }
      return { through: own, kiss: null };
    });
  };
  const inset = sheet.marks ? MARKS_EDGE : EDGE;
  const area = {
    x: inset,
    y: inset,
    width: width - 2 * inset,
    height: height - 2 * inset,
  };
  const gap = peel === "tab" ? Math.max(sheet.gap, TAB_CLEARANCE) : sheet.gap;
  const each =
    prints.length +
    sticker.contours.length *
      (sheet.cut === "through" && peel !== "none" ? 2 : 1);
  const most = Math.max(1, Math.floor(MAX_SHEET_OBJECTS / each));
  // Of the shape as it is and turned a quarter, and of each shift of the rows, the one
  // that fits the most; of the same, the first.
  let best: {
    turn: Matrix;
    cuts: Cuts[];
    places: Point[];
    box: Box;
  } | null = null;
  for (const turn of [IDENTITY, QUARTER]) {
    const cuts = cutsOf(turn);
    const loops = cuts.flatMap(({ through, kiss }) =>
      outerLoops((through ?? kiss) as Outline[]).map(({ points }) => points),
    );
    const box = boxOfLoops(loops);
    for (const lattice of lattices(loops, gap)) {
      const places = placed(lattice, box, area, most);
      if (!best || places.length > best.places.length) {
        best = { turn, cuts, places, box };
      }
    }
  }
  const { turn, cuts, places, box } = best as NonNullable<typeof best>;
  if (places.length === 0) {
    throw new DocumentError(
      "The sticker is larger than the sheet within its edges.",
    );
  }
  // The block of the stickers in the middle of the sheet.
  const xs = places.map(([x]) => x);
  const ys = places.map(([, y]) => y);
  const block = {
    left: Math.min(...xs) + box.left,
    right: Math.max(...xs) + box.right,
    top: Math.min(...ys) + box.top,
    bottom: Math.max(...ys) + box.bottom,
  };
  const [moveX, moveY] = [
    area.x + (area.width - (block.right - block.left)) / 2 - block.left,
    area.y + (area.height - (block.bottom - block.top)) / 2 - block.top,
  ];
  const steps = running(document);
  const own = document.layers.find(
    (layer) =>
      layer.process === "cut" &&
      layer.objects.includes(sticker.contours[0] as Id),
  );
  const through = throughLayerOf(steps, names, own?.id ?? null);
  const kiss =
    sheet.cut === "kiss" || peel !== "none"
      ? kissLayerBelow(steps, names, through)
      : null;
  const next = new Map<string, number>();
  const fresh = (prefix: string): Id => {
    const now = steps.document();
    let n = next.get(prefix) ?? 1;
    while (
      now.objects[`${prefix}-${n}`] ||
      now.groups?.[`${prefix}-${n}`] ||
      now.layers.some((layer) => layer.id === `${prefix}-${n}`)
    ) {
      n += 1;
    }
    next.set(prefix, n + 1);
    return `${prefix}-${n}`;
  };
  const layerOf = (id: Id) =>
    document.layers.find((layer) => layer.objects.includes(id)) as Layer;
  const added: Id[] = [];
  const add = (layer: Id, object: DrawObject) => {
    steps.run({
      type: "add-object",
      layer,
      index: (
        steps.document().layers.find((each) => each.id === layer) as Layer
      ).objects.length,
      object,
    });
    added.push(object.id);
  };
  places.forEach(([x, y], at) => {
    const number = at + 1;
    const [tx, ty] = [tidy(x + moveX), tidy(y + moveY)];
    const place: Matrix = [turn[0], turn[1], turn[2], turn[3], tx, ty];
    const group = fresh("group");
    steps.run({
      type: "add-group",
      group: { id: group, name: `${names.sticker} ${number}` },
    });
    // With a peel tab, the cut of a contour is a new outline with its tab, not a copy.
    const copies = new Map(
      (peel === "tab" ? prints : sticker.objects).map((id) => [
        id,
        fresh((document.objects[id] as DrawObject).kind),
      ]),
    );
    const copy = (id: Id, style?: DrawObject["style"]): DrawObject => {
      const object = document.objects[id] as DrawObject;
      const { formulas, ...plain } = object;
      const { x: _x, y: _y, ...sized } = formulas ?? {};
      const links = Object.fromEntries(
        LINKS.flatMap((key) => {
          const link = (object as unknown as Record<string, { id: Id }>)[key];
          const other =
            link &&
            (copies.get(link.id) ??
              (key === "arcFrom" && !sticker.objects.includes(link.id)
                ? link.id
                : undefined));
          return link
            ? [[key, other ? { ...link, id: other } : undefined]]
            : [];
        }),
      );
      return {
        ...plain,
        ...links,
        ...(Object.keys(sized).length > 0 ? { formulas: sized } : {}),
        ...(style ? { style, process: null } : {}),
        id: copies.get(id) as Id,
        name: `${object.name} ${number}`,
        transform: times(place, object.transform),
        group,
      } as DrawObject;
    };
    for (const id of prints) {
      add(layerOf(id).id, copy(id));
    }
    sticker.contours.forEach((id, index) => {
      const object = document.objects[id] as DrawObject;
      const cut = cuts[index] as Cuts;
      const path = (
        name: string,
        style: DrawObject["style"],
        d: string,
        transform: Matrix,
      ): DrawObject => ({
        id: fresh("path"),
        kind: "path",
        name,
        transform,
        style,
        process: null,
        group,
        d,
      });
      if (sheet.cut === "kiss" || peel === "border") {
        add(kiss as Id, copy(id, KISS_STYLE));
      }
      if (peel === "none" && sheet.cut === "through") {
        add(through, copy(id, CUT_STYLE));
      }
      if (peel === "tab") {
        add(
          through,
          path(
            `${object.name} ${number}`,
            CUT_STYLE,
            linesData(cut.through as Outline[]),
            [1, 0, 0, 1, tx, ty],
          ),
        );
        if ((cut.kiss as Outline[]).length > 0) {
          add(
            kiss as Id,
            path(
              `${object.name} ${number} ${names.kiss}`,
              KISS_STYLE,
              linesData(cut.kiss as Outline[]),
              [1, 0, 0, 1, tx, ty],
            ),
          );
        }
      }
      if (peel === "border") {
        add(
          through,
          path(
            `${object.name} ${number} ${names.border}`,
            CUT_STYLE,
            borders.get(id) as string,
            place,
          ),
        );
      }
    });
  });
  // The sheet as a line that only helps to draw, and the border of a kiss-cut sheet.
  const sheetGroup = fresh("group");
  steps.run({
    type: "add-group",
    group: { id: sheetGroup, name: names.sheet },
  });
  const rect = (
    name: string,
    style: DrawObject["style"],
    [left, top, right, bottom]: readonly number[],
    helper: boolean,
  ): DrawObject => ({
    id: fresh("rect"),
    kind: "rect",
    name,
    transform: [1, 0, 0, 1, tidy(left as number), tidy(top as number)],
    style,
    process: null,
    group: sheetGroup,
    ...(helper ? { helper } : {}),
    width: tidy((right as number) - (left as number)),
    height: tidy((bottom as number) - (top as number)),
    cornerRadius: 0,
  });
  add(
    through,
    rect(
      names.sheet,
      { fill: null, stroke: "#868e96", strokeWidth: 0.2 },
      [0, 0, width, height],
      true,
    ),
  );
  if (sheet.cut === "kiss") {
    add(
      through,
      rect(
        names.frame,
        CUT_STYLE,
        [
          Math.max(0, block.left + moveX - FRAME),
          Math.max(0, block.top + moveY - FRAME),
          Math.min(width, block.right + moveX + FRAME),
          Math.min(height, block.bottom + moveY + FRAME),
        ],
        false,
      ),
    );
  }
  if (sheet.marks) {
    const marks = registrationEdit(
      steps.document(),
      DEFAULT_REGISTRATION,
      names.marks,
      { x: 0, y: 0, width, height },
    );
    for (const operation of marks.operations) {
      steps.run(operation);
      if (operation.type === "add-object") {
        added.push(operation.object.id);
      }
    }
  }
  // The sticker gives way to its copies, and a group that held only it goes too.
  for (const id of sticker.objects) {
    steps.run({ type: "remove-object", id });
  }
  const groups = new Set(
    sticker.objects.flatMap((id) => document.objects[id]?.group ?? []),
  );
  for (const group of groups) {
    if (
      !Object.values(steps.document().objects).some(
        (object) => object.group === group,
      )
    ) {
      steps.run({ type: "remove-group", id: group });
    }
  }
  const count = places.length;
  return {
    label: `Fill a sticker sheet with ${count} sticker${count === 1 ? "" : "s"}`,
    operations: steps.operations,
    ids: added,
    count,
    turned: turn === QUARTER,
  };
}
