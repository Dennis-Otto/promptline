/**
 * A model of 3D taken apart into the flat parts that a laser cuts: each board of it as it
 * is, with its holes and what is carved into it, and each body that is none in layers of
 * the sheet, every part with its place in the model, so that the drawing shows it put
 * together again at once. Plain functions, for the thread of the work and the tests alike.
 */
import { type Mesh, meshBox } from "../crystal/mesh.ts";
import type { Placement } from "../document/assembly.ts";
import { inZone } from "../document/bed.ts";
import type { Point } from "../document/path-data.ts";
import { boundsOf } from "../document/region.ts";
import { dot, minus, plus, times, type Vec3 } from "../papercraft/mesh.ts";
import { placementFrom } from "../solid/assemble.ts";
import { type Body, bodiesOf } from "./bodies.ts";
import { boardsWithin, type Joined, joined } from "./joints.ts";
import {
  layersAlong,
  layerWay,
  linesWithin,
  MOST_LAYERS,
  pinPlaces,
  reachOf,
  rodOf,
  slicedAlong,
} from "./layers.ts";
import { KitError, type KitNote, namesIn, note } from "./notes.ts";
import { outlineData } from "./outline.ts";
import {
  areaWithin,
  type Board,
  boardOf,
  boardsOf,
  enlarged,
  isAsThick,
  type Relief,
  SAME_THICKNESS,
  sheetOf,
  thin,
  turnedOver,
} from "./plates.ts";
import { resheeted, standsOf } from "./resheet.ts";
import { mainWay, type Plane } from "./section.ts";

/** The ways that a model may stand: the axis of its file that points up. */
export const UPS = ["z", "y", "x"] as const;
export type Up = (typeof UPS)[number];

/** How the bodies of a model become parts: its boards as they are and the rest in layers, only its boards, or all of it in layers. */
export const KIT_WAYS = ["auto", "boards", "layers"] as const;
export type KitWay = (typeof KIT_WAYS)[number];

/** The thickness of a sheet that nothing says, in mm. */
export const DEFAULT_SHEET = 3;

/** The most parts that a model is taken apart into. */
export const MOST_PARTS = 800;

/** How a model is taken apart. */
export interface KitOptions {
  /** The axis of the file that points up; that of its format unless given. */
  readonly up?: Up | undefined;
  /** How long the longest side of the model becomes, in mm; as its file has it unless given. */
  readonly size?: number | undefined;
  /** How thick the sheet is that the laser cuts, in mm; that of the model's boards unless given. */
  readonly sheet?: number | undefined;
  /** Whether the model is scaled until its boards are as thick as the sheet, so that its joints fit. */
  readonly scale?: boolean | undefined;
  readonly way?: KitWay | undefined;
  /** The axis across the layers, once the model stands; the one that leaves the least steps unless given. */
  readonly across?: Up | undefined;
  /**
   * Whether the boards keep their thickness and their joints though the sheet is another;
   * else they become as thick as the sheet, with joints made anew, and the model stays as
   * large.
   */
  readonly keep?: boolean | undefined;
  /** Whether boards that take the same place get fingers, tabs and slots; else one of them ends at the other. Yes unless given. */
  readonly fingers?: boolean | undefined;
  /** How wide the holes for pins through the layers are, in mm; none unless given. */
  readonly pins?: number | undefined;
  /** What a body is called whose file names it not. */
  readonly name: string;
  /** What a layer is called. */
  readonly layer: string;
}

/** Lines on the laser side of a part besides those that cut it out. */
export interface KitMark {
  /** An area that is carved, or a line where the next layer stands. */
  readonly kind: "engrave" | "score";
  readonly d: string;
}

/** A part that the laser cuts. */
export interface KitPart {
  readonly name: string;
  /** Its outline and its holes as path data in mm, from the top left corner of its box. */
  readonly d: string;
  readonly width: number;
  readonly height: number;
  /** How thick the sheet is that it is cut from, in mm. */
  readonly thickness: number;
  readonly marks: readonly KitMark[];
  /** Where it lies in the model. */
  readonly placement: Placement;
}

/** What became of a body of the model. */
export interface KitBody {
  readonly name: string;
  readonly kind: "board" | "boards" | "layers" | "rod" | "left";
  /** How many parts it gives. */
  readonly parts: number;
  /** How thick the board is, or each layer, in mm; how wide a rod is. */
  readonly thickness: number;
  /** How large it is in the model, in mm. */
  readonly size: Vec3;
}

/** What a model is as a kit. */
export interface Kit {
  readonly parts: readonly KitPart[];
  readonly bodies: readonly KitBody[];
  /** How large the model is, in mm, as it stands. */
  readonly size: Vec3;
  /** How many times as large as its file it is. */
  readonly scale: number;
  /** How thick the boards of the model are, in mm, as large as it is now; null where it has none. */
  readonly boards: number | null;
  /** How thick the sheet is that its layers are cut from, in mm. */
  readonly sheet: number;
  /** What the one who asked should know. */
  readonly notes: readonly KitNote[];
}

/** The area of faces that a body may lack and still count as closed, in mm². */
const OPEN = 0.5;

/** The way that each axis of the file goes once the model stands. */
const STANDING: Readonly<Record<Up, (point: Vec3) => Vec3>> = {
  z: (point) => point,
  y: ([x, y, z]) => [x, -z, y],
  x: ([x, y, z]) => [-z, y, x],
};

/** The directions of the axes. */
const AXIS: Readonly<Record<Up, Vec3>> = {
  x: [1, 0, 0],
  y: [0, 1, 0],
  z: [0, 0, 1],
};

/** The body stood up, from a corner of the model on. */
function stood(body: Body, up: Up, corner: Vec3): Body {
  const place = STANDING[up];
  return {
    ...body,
    points: body.points.map((point) => minus(place(point), corner)),
    normals: body.normals.map(place),
  };
}

/** The body so many times as large. */
function grown(body: Body, factor: number): Body {
  return {
    ...body,
    points: body.points.map((point) => times(point, factor)),
    areas: body.areas.map((area) => area * factor ** 2),
    volume: body.volume * factor ** 3,
  };
}

/** The size of a body along each axis. */
function sizeOf(body: Body): Vec3 {
  return [AXIS.x, AXIS.y, AXIS.z].map((axis) => {
    const [low, high] = reachOf(body, axis);
    return high - low;
  }) as unknown as Vec3;
}

/** How much of the lines of a part runs along the plate or across it for it to lie straight already. */
const STRAIGHT_SHARE = 0.15;

/** How much of them runs one way for the part to turn that way; a round part has no such way. */
const TURN_SHARE = 0.25;

/**
 * How far a part turns to lie straight on a plate, in radians: the way that most of its
 * edges run, or across it, where next to none runs along the plate or across it already.
 */
function straightTurn(loops: readonly (readonly Point[])[]): number {
  const { turn, share, straight } = mainWay(loops);
  return straight >= STRAIGHT_SHARE || share < TURN_SHARE ? 0 : turn;
}

/** A plane turned about its normal, anticlockwise as one looks at it, in radians. */
function turnedPlane(plane: Plane, by: number): Plane {
  const [cos, sin] = [Math.cos(by), Math.sin(by)];
  return {
    x: plus(times(plane.x, cos), times(plane.y, sin)),
    y: minus(times(plane.y, cos), times(plane.x, sin)),
    normal: plane.normal,
  };
}

/** A part from its lines on a plane: what the plate shows, and where it lies. */
function partFrom(
  name: string,
  plane: Plane,
  high: number,
  thickness: number,
  loops: readonly (readonly Point[])[],
  marks: readonly {
    readonly kind: KitMark["kind"];
    readonly closed: boolean;
    readonly loops: readonly (readonly Point[])[];
  }[],
): KitPart {
  // The plate has y down.
  const down = (lines: readonly (readonly Point[])[]) =>
    lines.map((line) => line.map(([x, y]): Point => [x, -y]));
  const shown = down(loops);
  const box = boundsOf(shown) as NonNullable<ReturnType<typeof boundsOf>>;
  const placed = (lines: readonly (readonly Point[])[]) =>
    lines.map((line) => line.map(([x, y]): Point => [x - box.x, y - box.y]));
  const below = times(plane.y, -1);
  return {
    name,
    d: outlineData(placed(shown)),
    width: box.width,
    height: box.height,
    thickness,
    marks: marks.flatMap(({ kind, closed, loops: lines }) =>
      lines.length === 0
        ? []
        : [{ kind, d: outlineData(placed(down(lines)), closed) }],
    ),
    placement: placementFrom(
      plane.x,
      below,
      [0, 0],
      plus(
        plus(times(plane.x, box.x), times(below, box.y)),
        times(plane.normal, high),
      ),
    ),
  };
}

/** The area of what is carved into a face, in mm². */
const carved = (reliefs: readonly Relief[]) =>
  reliefs.reduce((sum, { loops }) => sum + Math.abs(areaWithin(loops)), 0);

/** The board with its laser side where it is carved, else where it looks out of the model. */
function facing(board: Board, middle: Vec3): Board {
  const [front, back] = [carved(board.front), carved(board.back)];
  if (front !== back) {
    return back > front ? turnedOver(board) : board;
  }
  const { normal } = board.plane;
  const off = board.high - board.thickness / 2 - dot(middle, normal);
  const side = Math.abs(off) < 0.01 ? 0 : Math.sign(off);
  // One in the middle of the model looks up, to the front or to the right.
  const ahead = dot(normal, [0.1, -0.5, 1]) > 0 ? 1 : -1;
  return (side === 0 ? ahead : side) < 0 ? turnedOver(board) : board;
}

/** A board of the model as a part. */
function boardPart(name: string, board: Board): KitPart {
  const by = straightTurn(board.loops);
  const plane = turnedPlane(board.plane, by);
  const [cos, sin] = [Math.cos(by), Math.sin(by)];
  const turned = (loops: readonly (readonly Point[])[]) =>
    loops.map((loop) =>
      loop.map(([x, y]): Point => [x * cos + y * sin, y * cos - x * sin]),
    );
  return partFrom(
    name,
    plane,
    board.high,
    board.thickness,
    turned(board.loops),
    board.front.map(({ loops }) => ({
      kind: "engrave" as const,
      closed: true,
      loops: turned(loops),
    })),
  );
}

/** A circle as a closed line with a point every few degrees, clockwise as a hole is. */
function hole([x, y]: Point, diameter: number): Point[] {
  return Array.from({ length: 48 }, (_, at): Point => {
    const angle = (-2 * Math.PI * at) / 48;
    return [
      x + (Math.cos(angle) * diameter) / 2,
      y + (Math.sin(angle) * diameter) / 2,
    ];
  });
}

/** A body in layers as parts, and what of it was left out. */
function layerParts(
  name: string,
  body: Body,
  way: Vec3,
  sheet: number,
  options: KitOptions,
): { parts: KitPart[]; small: number; pins: number } {
  const { plane, low, slices, count, small } = slicedAlong(body, way, sheet);
  const areas = slices.map(({ pieces }) =>
    pieces.flatMap(({ outline, holes }) => [outline, ...holes]),
  );
  // The lowest and the highest layer keep the pins out of sight.
  const inner = areas.slice(1, -1);
  const pins =
    options.pins !== undefined && inner.length > 1
      ? pinPlaces(inner, options.pins)
      : [];
  const parts = slices.flatMap(({ at, pieces }, index) => {
    // Nothing stands where the next layer is one that was too small to cut.
    const stands =
      slices[index + 1]?.at === at + 1 ? (areas[index + 1] as Point[][]) : [];
    return pieces.map(({ outline, holes }, piece) => {
      // The pins run through one of the parts of a layer that gives several.
      const pinned =
        index > 0 && index < slices.length - 1
          ? pins
              .filter((pin) => inZone([outline, ...holes], pin))
              .map((pin) => hole(pin, options.pins as number))
          : [];
      const loops = [outline, ...holes, ...pinned];
      return partFrom(
        [
          name,
          ...(count > 1 ? [`${options.layer} ${at + 1}`] : []),
          ...(pieces.length > 1 ? [letterOf(piece)] : []),
        ].join(" "),
        plane,
        low + (at + 1) * sheet,
        sheet,
        loops,
        [
          {
            kind: "score",
            closed: false,
            loops: linesWithin(stands, [outline, ...holes]),
          },
        ],
      );
    });
  });
  return { parts, small, pins: pins.length };
}

/** A to Z, then AA, AB and so on, for the parts of one layer. */
function letterOf(at: number): string {
  const last = String.fromCharCode(65 + (at % 26));
  return at < 26 ? last : letterOf(Math.floor(at / 26) - 1) + last;
}

/** How many layers of a sheet a board that is thicker takes; null where it is no whole number of them. */
function timesThick(thickness: number, sheet: number): number | null {
  const count = Math.round(thickness / sheet);
  return count > 1 && Math.abs(thickness - count * sheet) <= SAME_THICKNESS * 2
    ? count
    : null;
}

/** The names of the bodies, each once: that of its file, else that of the model with a number. */
function namesOf(bodies: readonly Body[], name: string): string[] {
  const counts = new Map<string, number>();
  const base = (body: Body) => body.name.trim().slice(0, 60) || name;
  for (const body of bodies) {
    counts.set(base(body), (counts.get(base(body)) ?? 0) + 1);
  }
  const numbers = new Map<string, number>();
  return bodies.map((body) => {
    const own = base(body);
    const number = (numbers.get(own) ?? 0) + 1;
    numbers.set(own, number);
    return (counts.get(own) as number) > 1 ? `${own} ${number}` : own;
  });
}

/** What a body is: the boards that it holds, more than one where it is several in one piece. */
interface Held {
  readonly body: Body;
  readonly name: string;
  readonly boards: readonly Board[];
  /** The way across a board that is as thick as a few sheets, which are glued to it; null for any other. */
  readonly glued: Vec3 | null;
}

/** The notes on how the boards of a model go together that were not made for a laser. */
function jointNotes({ corners, tabs, crossings, passes }: Joined): KitNote[] {
  return [
    ...(corners > 0 ? [note("flat.note.corners", { count: corners })] : []),
    ...(tabs > 0 ? [note("flat.note.tabs", { count: tabs })] : []),
    ...(crossings > 0
      ? [note("flat.note.crossings", { count: crossings })]
      : []),
    ...(passes > 0 ? [note("flat.note.passes", { count: passes })] : []),
  ];
}

/** A model taken apart into flat parts. */
export function kitOf(mesh: Mesh, options: KitOptions): Kit {
  const read = bodiesOf(mesh);
  if (read.length === 0) {
    throw new KitError("flat.why.cloud");
  }
  const notes: KitNote[] = [];
  const up = options.up ?? "z";
  const box = meshBox(mesh);
  const ends = [box.min, box.max].map(STANDING[up]) as [Vec3, Vec3];
  const corner = [0, 1, 2].map((axis) =>
    Math.min(...ends.map((end) => end[axis] as number)),
  ) as unknown as Vec3;
  const span = minus(box.max, box.min).map(Math.abs);
  const way = options.way ?? "auto";
  const names = namesOf(read, options.name);
  const own = read.map((each, at) => {
    const body = stood(each, up, corner);
    return {
      body,
      name: names[at] as string,
      ways: way === "layers" ? [] : boardsOf(body),
    };
  });
  // The boards of a body in one piece, such as a box, where it is none itself.
  const within = own.map(({ body, ways }) =>
    way === "layers" || ways.some(thin) ? null : boardsWithin(body),
  );
  const first = sheetOf([
    ...own.map(({ ways }) => ways),
    ...within.flatMap((boards) => (boards ?? []).map((board) => [board])),
  ]);
  let scale = options.size === undefined ? 1 : options.size / Math.max(...span);
  if (options.scale) {
    if (first === null || options.sheet === undefined) {
      throw new KitError(first === null ? "flat.why.boards" : "flat.why.sheet");
    }
    scale = options.sheet / first;
  }
  const thick = first === null ? null : first * scale;
  const sheet = options.sheet ?? thick ?? DEFAULT_SHEET;
  const size = times(
    minus(
      [0, 1, 2].map((axis) =>
        Math.max(...ends.map((end) => end[axis] as number)),
      ) as unknown as Vec3,
      corner,
    ),
    scale,
  );
  const middle = times(size, 0.5);
  const fingers = options.fingers ?? true;
  const large = own.map(({ body, name, ways }, at) => {
    const single = boardOf(ways, first);
    return {
      body: grown(body, scale),
      name,
      single: single !== null,
      boards: (single ? [single] : (within[at] ?? [])).map((board) =>
        enlarged(board, scale),
      ),
    };
  });
  // Whether the boards of a model that stands together, drawn for another sheet, become
  // as thick as this one, with their joints made anew.
  const anew =
    thick !== null &&
    !options.keep &&
    Math.abs(thick - sheet) > SAME_THICKNESS * 2 &&
    standsOf(
      large.flatMap(({ boards }) => boards),
      thick,
    );
  const holding = (adapted: boolean) =>
    large.map(({ body, name, single, boards }): Held => {
      // One as thick as a few sheets is glued of them, unless it becomes as thick as one.
      const [thicker] =
        single &&
        boards.some(
          ({ thickness }) =>
            timesThick(thickness, sheet) !== null &&
            !(adapted && isAsThick(thickness, thick as number)),
        )
          ? boards
          : [];
      return {
        body,
        name,
        boards: thicker ? [] : boards,
        glued: thicker?.plane.normal ?? null,
      };
    });
  let held = holding(anew);
  const drawn = held.flatMap(({ boards, body }) =>
    boards.map((board) => ({ board, body })),
  );
  const changed = anew ? resheeted(drawn, thick, sheet) : null;
  let together = joined(changed ?? drawn.map(({ board }) => board), fingers);
  // Where one of them would be lost, the model stays as it is drawn.
  const adapted =
    changed !== null && together.boards.every((parts) => parts.length > 0);
  if (anew && !adapted) {
    held = holding(false);
    together = joined(
      held.flatMap(({ boards }) => boards),
      fingers,
    );
  }
  notes.push(
    ...(adapted
      ? [
          note(
            jointNotes(together).length > 0
              ? "flat.note.adapted"
              : "flat.note.resheeted",
            { boards: thick as number, sheet },
          ),
        ]
      : jointNotes(together)),
  );
  const thicknessOf = ({ thickness }: Board) =>
    adapted && isAsThick(thickness, thick as number) ? sheet : thickness;
  const parts: KitPart[] = [];
  const told: KitBody[] = [];
  const both: string[] = [];
  const slanted: string[] = [];
  let small = 0;
  let pinned = 0;
  let next = 0;
  for (const { body, name, boards, glued } of held) {
    const add = (kind: KitBody["kind"], count: number, thickness: number) =>
      told.push({ name, kind, parts: count, thickness, size: sizeOf(body) });
    if (boards.length > 0) {
      const cut = together.boards.slice(next, next + boards.length).flat();
      next += boards.length;
      cut.forEach((board, at) => {
        const laid = facing(board, middle);
        const own = cut.length > 1 ? `${name} ${at + 1}` : name;
        if (laid.back.length > 0) {
          both.push(own);
        }
        if (board.slanted) {
          slanted.push(own);
        }
        parts.push(boardPart(own, laid));
      });
      add(
        cut.length > 1 ? "boards" : "board",
        cut.length,
        // Those of the model's own sheet are as thick as this one now.
        thicknessOf(boards[0] as Board),
      );
      continue;
    }
    if (way === "boards" && !glued) {
      add("left", 0, 0);
      continue;
    }
    const rod = way === "layers" ? null : rodOf(body);
    if (rod) {
      add("rod", 0, rod.wide);
      continue;
    }
    const across =
      options.across === undefined
        ? (glued ?? layerWay(body))
        : AXIS[options.across];
    const count = layersAlong(body, across, sheet);
    if (count > MOST_LAYERS) {
      throw new KitError("flat.why.layers", {
        name,
        count,
        sheet,
        most: MOST_LAYERS,
      });
    }
    const layered = layerParts(name, body, across, sheet, options);
    parts.push(...layered.parts);
    small += layered.small;
    pinned += layered.pins;
    add(
      layered.parts.length > 0 ? "layers" : "left",
      layered.parts.length,
      sheet,
    );
  }
  if (parts.length > MOST_PARTS) {
    throw new KitError("flat.why.parts", {
      count: parts.length,
      most: MOST_PARTS,
    });
  }
  if (both.length > 0) {
    notes.push(note("flat.note.both", { names: namesIn(both) }));
  }
  if (slanted.length > 0) {
    notes.push(note("flat.note.slanted", { names: namesIn(slanted) }));
  }
  if (
    thick !== null &&
    !adapted &&
    Math.abs(thick - sheet) > SAME_THICKNESS * 2 &&
    timesThick(thick, sheet) === null
  ) {
    notes.push(
      note("flat.note.thickness", {
        boards: thick,
        sheet,
        factor: sheet / thick,
      }),
    );
  }
  const open = held.filter(({ body }) => body.open > OPEN).length;
  if (open > 0) {
    notes.push(note("flat.note.open", { count: open }));
  }
  if (small > 0) {
    notes.push(note("flat.note.small", { count: small }));
  }
  if (options.pins !== undefined && pinned === 0) {
    notes.push(note("flat.note.pins"));
  }
  return {
    parts,
    bodies: told,
    size,
    scale,
    boards: adapted ? sheet : thick,
    sheet,
    notes,
  };
}
