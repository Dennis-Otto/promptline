/**
 * A jig for a series: the X1 cuts a sheet of plywood or acrylic with a pocket for each
 * blank, the blank's outline and a little room round it, a notch at the top of each to
 * lift the blank out, and its bottom right corner cut off, so that it lies only one way
 * round; an L-shaped corner stop, cut with it, lies in the top left corner of the O1's
 * board, and the jig against it. The O1 then prints into every pocket in one job: the
 * design goes into each where the stop puts the jig, or where the scan of the board
 * finds it. The group of the jig keeps what it is, so that it is filled again later
 * and kept as a template. Plain functions, so that the window and the chat make and
 * fill a jig alike.
 */
import { BOARD_HEIGHTS, BOARD_WIDTH } from "../camera/board.ts";
import { insideDistance } from "../camera/material.ts";
import { areaOf, matchShape, middleOf } from "../camera/shape-match.ts";
import { zoneArea, zoneCells } from "./bed.ts";
import { boardScanned, plateMadeOn } from "./board-plate.ts";
import { type Glided, glideFrames, loopsData } from "./glide.ts";
import type { Jig } from "./jig-shape.ts";
import { MAX_POCKETS } from "./jig-shape.ts";
import { laidCopies } from "./laid-copies.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Group,
  type Id,
  type Matrix,
  plateArtboard,
  plateLeft,
  platesOf,
  plateTop,
  processLayer,
  topOpenLayer,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import { designOf, laidOn, PIECE_MARGIN, pieceOf } from "./pieces.ts";
import { plateObjects, plateOf } from "./plate-objects.ts";
import { CUT_LAYERS } from "./print-cut.ts";
import { leastBox, type Point } from "./region.ts";
import { running } from "./running.ts";
import { sharedSheet } from "./shared-sheet.ts";
import { loopsOf, simplified } from "./trace.ts";

/** The room in mm that a pocket leaves round its blank unless asked: enough for a laser's kerf and a loose fit. */
export const JIG_CLEARANCE = 0.3;
/** The material in mm between two pockets, and between the pockets and the jig's edges. */
export const JIG_WEB = 4;
export const JIG_EDGE = 8;
/** The radius in mm of the notch at the top of each pocket that a finger lifts the blank by. */
export const NOTCH = 5;
/** How much of its bottom right corner the jig has cut off, in mm, so that it lies only one way. */
export const CHAMFER = 10;
/** The width and the length of each leg of the corner stop, in mm. */
export const STOP_WIDTH = 10;
export const STOP_LEG = 80;
/** Where the jig lies on its plate of the X1, from the plate's corner, in mm. */
export const JIG_PLACE = 5;
/** The pixels per mm that a pocket is drawn at, at most. */
const POCKET_SCALE = 20;
/** The most pixels across a pocket is drawn with. */
const POCKET_PIXELS = 4000;

/** Points turned by degrees about 0, 0. */
function turned(points: readonly Point[], degrees: number): Point[] {
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return points.map(([x, y]): Point => [cos * x - sin * y, sin * x + cos * y]);
}

/** The box of points. */
function boundsOf(points: readonly Point[]) {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return {
    left: Math.min(...xs),
    top: Math.min(...ys),
    right: Math.max(...xs),
    bottom: Math.max(...ys),
  };
}

/** Where an outline begins from the top, at a place across that lies between its sides. */
function topAt(outline: readonly Point[], x: number): number {
  const crossings = outline.flatMap(([x0, y0], at) => {
    const [x1, y1] = outline[(at + 1) % outline.length] as Point;
    return x0 <= x !== x1 <= x ? [y0 + ((x - x0) * (y1 - y0)) / (x1 - x0)] : [];
  });
  return Math.min(...crossings);
}

/**
 * The outline of a pocket about the middle of its blank: the blank's outline grown by
 * the clearance, a notch of NOTCH at the top of its middle, drawn in pixels and traced
 * again, made straight within a twentieth of a mm. The notch lies where the blank begins
 * there, not at the top of its box: between the lobes of a heart or the ears of a cat's
 * head the blank begins lower, and a notch above it would be a hole of its own.
 */
export function pocketOf(blank: readonly Point[], clearance: number): Point[] {
  const box = boundsOf(blank);
  const across = Math.max(box.right - box.left, box.bottom - box.top);
  const scale = Math.min(POCKET_SCALE, POCKET_PIXELS / (across + 4 * NOTCH));
  const cell = 1 / scale;
  const pad = clearance + NOTCH + 2 * cell;
  const left = box.left - pad;
  const top = box.top - pad;
  const width = Math.ceil((box.right + pad - left) / cell);
  const height = Math.ceil((box.bottom + pad - top) / cell);
  const cells = zoneCells([blank], width, height, cell, left, top);
  // Each pixel as far from the blank as the clearance, a pixel more for the one that
  // zoneCells keeps inside, and those of the notch.
  const outside = new Uint8Array(cells.length);
  for (let at = 0; at < cells.length; at += 1) {
    outside[at] = 1 - (cells[at] as number);
  }
  const away = insideDistance({ cells: outside, width, height });
  const reach = clearance * scale + 1;
  const nx = (box.left + box.right) / 2;
  const ny = topAt(blank, nx) - clearance;
  const grown = new Uint8Array(cells.length);
  // How far each column lies across from the notch's middle.
  const sideways = new Float64Array(width);
  for (let column = 0; column < width; column += 1) {
    sideways[column] = left + (column + 0.5) * cell - nx;
  }
  for (let row = 0, at = 0; row < height; row += 1) {
    const down = top + (row + 0.5) * cell - ny;
    // A row twice as far from the notch's middle as the notch is wide has none of it.
    if (Math.abs(down) > 2 * NOTCH) {
      for (let column = 0; column < width; column += 1, at += 1) {
        grown[at] = Number((away[at] as number) <= reach);
      }
      continue;
    }
    for (let column = 0; column < width; column += 1, at += 1) {
      grown[at] =
        Number((away[at] as number) <= reach) |
        Number(Math.hypot(sideways[column] as number, down) <= NOTCH);
    }
  }
  const loops = loopsOf(grown, width, height).map((loop) =>
    simplified([...loop, loop[0] as Point], 1)
      .slice(0, -1)
      .map(([x, y]): Point => [left + x * cell, top + y * cell]),
  );
  // All of it hangs together, as the notch touches the blank: the outer loop comes
  // first, the holes that the growing closed after it.
  return loops[0] as Point[];
}

/** The outline of a jig from its top left corner: a rectangle, its bottom right corner cut off. */
export function jigOutline(width: number, height: number): Point[] {
  const cut = Math.min(CHAMFER, width / 3, height / 3);
  return [
    [0, 0],
    [width, 0],
    [width, height - cut],
    [width - cut, height],
    [0, height],
  ];
}

/** The outline of the corner stop from its outer corner: an L of two legs. */
export function stopOutline(): Point[] {
  const [w, l] = [STOP_WIDTH, STOP_LEG];
  return [
    [0, 0],
    [l, 0],
    [l, w],
    [w, w],
    [w, l],
    [0, l],
  ];
}

/** How many pockets fit a length, each so long, with the webs between them and the edges. */
function fitting(room: number, length: number): number {
  return Math.max(
    0,
    Math.floor((room - 2 * JIG_EDGE + JIG_WEB) / (length + JIG_WEB)),
  );
}

/** What the jig is to be: its blank, how many pockets, the room round each, and its board. */
export interface JigOptions {
  /** How many pockets at most; as many as fit unless given. */
  readonly count?: number | undefined;
  readonly clearance?: number | undefined;
  readonly board?: "o1" | "o1-small" | undefined;
  /** Whether the corner stop is cut with it; true unless given. */
  readonly stop?: boolean | undefined;
}

/** A jig laid out: what its group keeps, and the outline of a pocket about its blank's middle. */
export interface JigLayout {
  readonly jig: Jig;
  readonly pocket: readonly Point[];
}

/**
 * A jig for blanks of an outline: the blank turned as the rectangle of least area round
 * it lies, or a quarter more where that fits more pockets, as many pockets in rows and
 * columns as fit a sheet that both the X1 and the O1's board take, at the stop's corner.
 */
export function jigLayout(
  outline: readonly Point[],
  options: JigOptions = {},
): JigLayout {
  const board = options.board ?? "o1";
  const clearance = options.clearance ?? JIG_CLEARANCE;
  const stop = options.stop ?? true;
  const corner: readonly [number, number] = stop
    ? [STOP_WIDTH, STOP_WIDTH]
    : [0, 0];
  if (outline.length < 3 || areaOf(outline) <= 0) {
    throw new DocumentError("A jig takes the closed outline of a blank.");
  }
  const sheet = sharedSheet([board, "x1"]);
  const room = {
    width: Math.min(sheet.width - 2 * JIG_PLACE, BOARD_WIDTH - corner[0]),
    height: Math.min(
      sheet.height - 2 * JIG_PLACE,
      BOARD_HEIGHTS[board] - corner[1],
    ),
  };
  const [mx, my] = middleOf(outline);
  const angle = leastBox(outline).angle;
  const centred = outline.map(([x, y]): Point => [x - mx, y - my]);
  const ways = [-angle, 90 - angle].map((degrees) => {
    const blank = turned(centred, degrees);
    const pocket = pocketOf(blank, clearance);
    const box = boundsOf(pocket);
    const [width, height] = [box.right - box.left, box.bottom - box.top];
    const columns = fitting(room.width, width);
    const rows = fitting(room.height, height);
    return { blank, pocket, box, width, height, columns, rows };
  });
  const [upright, across] = ways as [
    (typeof ways)[number],
    (typeof ways)[number],
  ];
  const way =
    across.columns * across.rows > upright.columns * upright.rows
      ? across
      : upright;
  const most = Math.min(way.columns * way.rows, MAX_POCKETS);
  if (most === 0) {
    throw new DocumentError(
      `The blank is too large for a jig: a pocket of ${Math.round(way.width)} × ${Math.round(way.height)} mm doesn't fit ${room.width} × ${room.height} mm, the sheet that the X1 and the O1's board both take at the corner stop.`,
    );
  }
  const count = Math.max(1, Math.min(options.count ?? most, most));
  const columns = Math.min(way.columns, count);
  const rows = Math.ceil(count / columns);
  const pockets = Array.from({ length: count }, (_, at): [number, number] => {
    const [column, row] = [at % columns, Math.floor(at / columns)];
    const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;
    return [
      tidy(JIG_EDGE + column * (way.width + JIG_WEB) - way.box.left),
      tidy(JIG_EDGE + row * (way.height + JIG_WEB) - way.box.top),
    ];
  });
  const size = (cells: number, length: number) =>
    Math.round((2 * JIG_EDGE + cells * length + (cells - 1) * JIG_WEB) * 100) /
    100;
  return {
    jig: {
      blank: way.blank.map(([x, y]): [number, number] => [
        Math.round(x * 1000) / 1000 + 0,
        Math.round(y * 1000) / 1000 + 0,
      ]),
      clearance,
      pockets,
      width: size(columns, way.width),
      height: size(rows, way.height),
      board,
      corner,
    },
    pocket: way.pocket,
  };
}

/** Points moved by a matrix. */
function placed(points: readonly Point[], [a, b, c, d, e, f]: Matrix): Point[] {
  return points.map(([x, y]): Point => [a * x + c * y + e, b * x + d * y + f]);
}

/** A jig made: the step, its group and plate, and what it is. */
export interface JigMade {
  readonly label: string;
  readonly operations: Operation[];
  readonly group: Id;
  readonly plate: number;
  readonly jig: Jig;
}

/**
 * The step that makes a jig for blanks of an outline on the canvas, its outline first:
 * on a plate of the X1, the one shown where it is made on the X1 and empty, else
 * another empty one made on it, else a new one; its outline, its pockets and its corner
 * stop on the first open layer that cuts, or a new one, one group that keeps the jig.
 */
export function makeJigEdit(
  document: Document,
  outline: readonly Point[],
  shown: number,
  options: JigOptions = {},
  layerName: string = CUT_LAYERS[0] as string,
): JigMade {
  const { jig, pocket } = jigLayout(outline, options);
  const empty = Array.from(
    { length: platesOf(document) },
    (_, at) => at,
  ).filter(
    (at) =>
      plateArtboard(document, at).machine === "x1" &&
      plateObjects(document, at).length === 0,
  );
  const made = plateMadeOn(document, "x1", shown, empty);
  const steps = running(made.document);
  const { layer, added } = processLayer(made.document, "cut", layerName);
  if (added) {
    steps.run({ type: "add-layer", layer, index: steps.layers().length });
  }
  const group = steps.newId("group");
  const count = jig.pockets.length;
  steps.run({
    type: "add-group",
    group: {
      id: group,
      name: count === 1 ? "Jig for 1 blank" : `Jig for ${count} blanks`,
      jig,
    },
  });
  const [left, top] = [
    plateLeft(made.document, made.plate) + JIG_PLACE,
    plateTop(made.document, made.plate) + JIG_PLACE,
  ];
  const at: Matrix = [1, 0, 0, 1, left, top];
  const shapes: { name: string; loop: Point[] }[] = [
    { name: "Jig", loop: placed(jigOutline(jig.width, jig.height), at) },
    ...jig.pockets.map(([x, y], index) => ({
      name: `Pocket ${index + 1}`,
      loop: placed(pocket, [1, 0, 0, 1, left + x, top + y]),
    })),
    ...((options.stop ?? true)
      ? [
          {
            name: "Corner stop",
            loop: placed(stopOutline(), [
              1,
              0,
              0,
              1,
              left + jig.width + JIG_WEB * 2,
              top,
            ]),
          },
        ]
      : []),
  ];
  for (const { name, loop } of shapes) {
    steps.run({
      type: "add-object",
      layer: layer.id,
      index: steps.end(layer.id),
      object: {
        id: steps.newId("path"),
        kind: "path",
        name,
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
        process: null,
        group,
        d: loopsData([loop]),
      },
    });
  }
  return {
    label:
      count === 1 ? "Make a jig for 1 blank" : `Make a jig for ${count} blanks`,
    operations: [...made.operations, ...steps.operations],
    group,
    plate: made.plate,
    jig,
  };
}

/** The groups of the drawing that keep a jig, the newest last. */
export function jigsOf(document: Document): Group[] {
  return Object.values(document.groups ?? {}).filter(
    (group) => group.jig !== undefined,
  );
}

/** How a jig was found on the board: by the corner stop, or by the scan. */
export type JigBy = "stop" | "scan";

/** A jig filled: the step, the plate of the O1, how the jig was found, and the copies. */
export interface JigFilled {
  readonly label: string;
  readonly operations: Operation[];
  readonly plate: number;
  readonly by: JigBy;
  readonly pockets: number;
  /** How many copies were made smaller to fit their blank. */
  readonly smaller: number;
  readonly copies: readonly (readonly Id[])[];
  readonly frames: readonly Document[];
}

/** The name of the group of the helpers that show a jig on the O1's board. */
export const ON_BOARD = "Jig on the board";

/**
 * Where a jig lies on a plate of the O1's board: where the scan of the board under the
 * drawing finds its outline, else against the corner stop; with `by`, only so.
 */
export function jigPlace(
  document: Document,
  jig: Jig,
  plate: number,
  by?: JigBy,
): { readonly matrix: Matrix; readonly by: JigBy } {
  const scanned = boardScanned(document);
  if (by !== "stop" && scanned && scanned.plate === plate) {
    const outline = jigOutline(jig.width, jig.height);
    const area = zoneArea([outline]);
    const found = scanned.shapes
      .filter((shape) => zoneArea(shape) > 0.5 * area)
      .flatMap((shape) => {
        const match = matchShape([outline], shape);
        return match ? [match] : [];
      })
      .sort((one, two) => one.error - two.error)[0];
    if (found) {
      return { matrix: found.matrix, by: "scan" };
    }
  }
  if (by === "scan") {
    throw new DocumentError(
      scanned && scanned.plate === plate
        ? "The scan of the O1's board doesn't find the jig: lay it on the board, apart from all else, and scan again, or lay it against its corner stop."
        : "No scan of the O1's board lies under the plate of the jig: fetch_o1_scan puts the newest under it.",
    );
  }
  return {
    matrix: [
      1,
      0,
      0,
      1,
      plateLeft(document, plate) + (jig.corner[0] as number),
      plateTop(document, plate) + (jig.corner[1] as number),
    ],
    by: "stop",
  };
}

/**
 * The step that fills a jig with a design: on the plate of the O1's board that the jig
 * is for, the one shown where it is made on that board, else the first, else a new
 * one; the jig's outline and pockets there as helpers, where the scan finds the jig or
 * the corner stop puts it, in place of those that showed it elsewhere, and the design in the middle of the blank in each pocket,
 * turned as the blank lies and never larger. A design on that plate goes into the
 * first pocket itself, one elsewhere stays.
 */
export function fillJigEdit(
  document: Document,
  ids: readonly Id[],
  shown: number,
  options: {
    readonly group?: Id | undefined;
    readonly by?: JigBy | undefined;
    readonly margin?: number | undefined;
  } = {},
): JigFilled {
  const jigs = jigsOf(document);
  const group = options.group
    ? jigs.find((each) => each.id === options.group)
    : jigs.at(-1);
  if (!group?.jig) {
    throw new DocumentError(
      options.group
        ? `The group ${options.group} is no jig: make_jig makes one, insert_template brings back one kept as a template.`
        : "The drawing has no jig: make_jig makes one, insert_template brings back one kept as a template.",
    );
  }
  const { jig } = group;
  const objects = [...new Set(ids)].flatMap((id) => {
    const object = document.objects[id];
    return object && object.group !== group.id && !object.helper
      ? [object]
      : [];
  });
  const { box, design } = designOf(objects);
  if (!box) {
    throw new DocumentError(
      "Choose the design to print into the jig: it draws nothing yet.",
    );
  }
  const made = plateMadeOn(document, jig.board, shown);
  let working = made.document;
  const operations = [...made.operations];
  const { matrix, by } = jigPlace(working, jig, made.plate, options.by);
  const outline = placed(jigOutline(jig.width, jig.height), matrix);
  const blanks = jig.pockets.map(([x, y]) =>
    placed(
      jig.blank.map(([bx, by]): Point => [bx + x, by + y]),
      matrix,
    ),
  );
  // The jig and its blanks shown on the board, as helpers that nothing prints: once, where
  // it lies now, as a scan may find it elsewhere than it was shown before.
  const outlined = loopsData([outline]);
  const groups = new Set(
    plateObjects(working, made.plate).flatMap((id) => {
      const own = working.objects[id]?.group;
      return own && working.groups?.[own]?.name === ON_BOARD ? [own] : [];
    }),
  );
  const shownBefore = Object.values(working.objects).filter(
    (object) => object.helper && groups.has(object.group ?? ""),
  );
  const layer = topOpenLayer(working);
  if (
    layer &&
    !shownBefore.some(
      (object) => object.kind === "path" && object.d === outlined,
    )
  ) {
    const steps = running(working);
    for (const object of shownBefore) {
      steps.run({ type: "remove-object", id: object.id });
    }
    // A group that the user put more into stays, for what isn't the jig.
    const left = new Set(
      Object.values(steps.document().objects).map((object) => object.group),
    );
    for (const id of groups) {
      if (!left.has(id)) {
        steps.run({ type: "remove-group", id });
      }
    }
    const helpers = steps.newId("group");
    steps.run({
      type: "add-group",
      group: { id: helpers, name: ON_BOARD },
    });
    [outline, ...blanks].forEach((loop, at) => {
      const object: DrawObject = {
        id: steps.newId("path"),
        kind: "path",
        name: at === 0 ? ON_BOARD : `Blank ${at}`,
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: "#868e96", strokeWidth: 0.3 },
        process: null,
        helper: true,
        group: helpers,
        d: loopsData([loop]),
      };
      steps.run({
        type: "add-object",
        layer: layer.id,
        index: steps.end(layer.id),
        object,
      });
    });
    working = steps.document();
    operations.push(...steps.operations);
  }
  // Every pocket holds the same blank, turned the same way: the design is laid on the
  // first and moved to each other, so that all of its prints are as large.
  const first = laidOn(
    pieceOf([blanks[0] as Point[]]),
    design,
    box,
    options.margin ?? PIECE_MARGIN,
  );
  const spots = placed(jig.pockets, matrix);
  const [startX, startY] = spots[0] as Point;
  const [a, b, c, d, e, f] = first.matrix;
  const matrices = spots.map(
    ([x, y]): Matrix => [a, b, c, d, e + x - startX, f + y - startY],
  );
  const smaller = first.scale < 1 - 1e-9 ? matrices.length : 0;
  const move = objects.every(
    (object) => plateOf(document, object.id) === made.plate,
  );
  const laid = laidCopies(
    working,
    objects.map((object) => object.id),
    matrices,
    (at) => `Pocket ${at + 1}`,
    move,
  );
  operations.push(...laid.operations);
  const middle: Point = [box.x + box.width / 2, box.y + box.height / 2];
  const glided: Glided[] = laid.copies.map((copy, at) => ({
    ids: copy,
    placing: matrices[at] as Matrix,
    middle,
  }));
  const count = jig.pockets.length;
  return {
    label:
      count === 1
        ? "Print into the jig's pocket"
        : `Print into ${count} pockets of the jig`,
    operations,
    plate: made.plate,
    by,
    pockets: count,
    smaller,
    copies: laid.copies,
    frames: glideFrames(
      laid.document,
      glided,
      [[outline], ...blanks.map((loop) => [loop])],
      [true, ...blanks.map(() => true)],
    ),
  };
}
