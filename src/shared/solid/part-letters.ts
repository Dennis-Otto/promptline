/**
 * The letters of the parts of an assembled piece, which label_parts scores onto the
 * parts and make_assembly_guide names, so that a kit of a hundred parts and more goes
 * together by its guide: A to Z, then AA, AB and so on, in the order that place_parts
 * placed the parts, copies of one outline under one letter, or as the parts of a guide
 * give them. Each letter is a fine mark in a single-line font on a face of its part
 * that the piece hides once it is put together, as Promptline's own model of it shows:
 * a face that looks into the piece, or a place that another part lies on, with room
 * for it clear of holes, slots, fingers and other marks, a margin from the edge. A
 * part with no such place takes its letter small at an edge, where it shows least.
 * Plain functions, so that the chat, the guide and the tests take the same letters.
 */
import { type PartAsked, partLetter } from "../assembly-guide.ts";
import type { Vector } from "../document/assembly.ts";
import { inZone } from "../document/bed.ts";
import { boxOf } from "../document/check.ts";
import { areaGrid, drawnOn, type FreeGrid } from "../document/free-place.ts";
import { boxOfIds } from "../document/measure.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Layer,
  type Matrix,
} from "../document/model.ts";
import type { Operation } from "../document/operations.ts";
import type { Point } from "../document/path-data.ts";
import { memberIds } from "../document/refs.ts";
import { type Bounds, boundsOf, outlinesOfData } from "../document/region.ts";
import type { Anchor } from "../document/scale.ts";
import { SINGLE_LINE_STROKE, singleLineFont } from "../document/single-line.ts";
import {
  type OutlineFont,
  sizeForCaps,
  textOutline,
} from "../document/text.ts";
import { buildParts, type ChosenPart } from "./build.ts";
import { HIDDEN_FACE, type PartFace, pieceSight } from "./mark-check.ts";
import { backArea, type FaceArea, frontArea } from "./marks.ts";
import { type SolidPart, solidParts } from "./parts.ts";
import { WALL_LEAN } from "./upright.ts";

/** The name of the layer of the letters, unless the call names another. */
export const LETTER_LAYER = "Part letters";

/** The single-line font of the letters, which the laser scores as fine lines. */
export const LETTER_FONT = "Hershey Sans";

/**
 * How high the capitals of a letter are, in mm: from the least to the most by the size
 * of the part, a twelfth of its shorter side; the smallest where a part has no room for
 * more; and the size of one that shows, at an edge.
 */
export const LETTER_SIZE = {
  least: 2.5,
  most: 4,
  smallest: 1.5,
  shown: 2,
} as const;

/** The least margin from the edge, from holes and from other marks, in mm, where a part has no room for more. */
export const LEAST_MARGIN = 0.8;

/** The name of a letter's object, by which a letter is known, on any layer. */
const LETTER_NAME = /^part letter\b/i;

/** The name of a layer of letters. */
const LETTERS_LAYER = /^part letters$/i;

/** How alike two outlines are to be copies of one, as a share of their area, length and spread. */
const COPY_TOLERANCE = 0.003;

/** Into how many cells at most the longer side of a face is cut to find its free room. */
const LETTER_CELLS = 200;

/** How fine the cells of the free room of a face are at best, in mm. */
const LETTER_CELL = 0.25;

/** The corners of a face, where a letter that shows goes. */
const CORNERS: readonly Anchor[] = [
  "bottom-left",
  "bottom-right",
  "top-left",
  "top-right",
];

/** The anchors at the edges of a face, where a letter may hide, as at the foot of a wall. */
const EDGES: readonly Anchor[] = [...CORNERS, "bottom", "top", "left", "right"];

/** A letter of the guide and the placed parts that take it, in the order that place_parts placed them. */
export interface LetterSet {
  readonly letter: string;
  /** The name of its part in the guide: that of the part, or of its copies without their numbers. */
  readonly name: string;
  readonly parts: readonly SolidPart[];
}

/** The object of a part's outline, by which the guide names it. */
export function outlineObject(part: SolidPart): Id {
  return (part.sources[0] as { object: Id }).object;
}

/** The placed parts, in the order that place_parts placed them. */
export function placedParts(document: Document): SolidPart[] {
  const parts = new Map(solidParts(document).map((part) => [part.id, part]));
  return Object.keys(document.assembly?.parts ?? {}).flatMap((id) => {
    const part = parts.get(id);
    return part ? [part] : [];
  });
}

/** What tells copies of an outline apart from other parts: the same in each, however a copy is turned or turned over. */
interface Shape {
  readonly holes: number;
  readonly area: number;
  readonly length: number;
  /** How far its material spreads from its middle: its polar moment by its area. */
  readonly spread: number;
  readonly holeAreas: readonly number[];
}

/** The area and the polar moment of a loop about a point, whichever way it turns. */
function moments(
  loop: readonly Point[],
  [cx, cy]: Point,
): { area: number; polar: number; length: number } {
  let twice = 0;
  let polar = 0;
  let length = 0;
  loop.forEach(([x0, y0], at) => {
    const [x1, y1] = loop[(at + 1) % loop.length] as Point;
    const [a, b, c, d] = [x0 - cx, y0 - cy, x1 - cx, y1 - cy];
    const cross = a * d - c * b;
    twice += cross;
    polar += cross * (a * a + a * c + c * c + b * b + b * d + d * d);
    length += Math.hypot(c - a, d - b);
  });
  return {
    area: Math.abs(twice) / 2,
    polar: Math.abs(polar) / 12,
    length,
  };
}

/** The shape of a part, as copies of its outline share it. */
function shapeOf(part: SolidPart): Shape {
  const outline = moments(part.outline, part.centroid);
  const holes = part.holeLines.map((line) => moments(line, part.centroid));
  const polar = holes.reduce((sum, hole) => sum - hole.polar, outline.polar);
  return {
    holes: holes.length,
    area: part.area,
    length: holes.reduce((sum, hole) => sum + hole.length, outline.length),
    spread: polar / Math.max(part.area, 1e-9),
    holeAreas: holes.map((hole) => hole.area).sort((a, b) => a - b),
  };
}

/** Whether two numbers are the same within the tolerance of copies. */
function near(a: number, b: number): boolean {
  return Math.abs(a - b) <= COPY_TOLERANCE * Math.max(a, b) + 0.01;
}

/** Whether two shapes are those of copies of one outline. */
function sameShape(a: Shape, b: Shape): boolean {
  return (
    a.holes === b.holes &&
    near(a.area, b.area) &&
    near(a.length, b.length) &&
    near(a.spread, b.spread) &&
    a.holeAreas.every((area, at) => near(area, b.holeAreas[at] as number))
  );
}

/** The most characters of the name of a part of a guide. */
const NAME_LENGTH = 80;

/** The name of copies in a guide: theirs without the numbers that tell them apart, where that is all that differs. */
function setName(parts: readonly SolidPart[]): string {
  const bases = parts.map((part) => part.name.replace(/\s+\d+$/, ""));
  const name =
    parts.length > 1 && bases.every((base) => base === bases[0])
      ? (bases[0] as string)
      : (parts[0] as SolidPart).name;
  return (name.trim() || (parts[0] as SolidPart).id).slice(0, NAME_LENGTH);
}

/**
 * The letters of the placed parts: as the parts of a guide give them, each letter for
 * the placed parts of its objects and for as many copies of them as it counts; else in
 * the order that place_parts placed them, copies of one outline, however turned, under
 * the letter of the first.
 */
export function letterSets(
  document: Document,
  asked?: readonly PartAsked[],
): LetterSet[] {
  const placed = placedParts(document);
  if (asked) {
    const taken = new Set<SolidPart>();
    const sets = asked
      .filter((part) =>
        boxOfIds(document, memberIds(document, part.ids, { layers: true })),
      )
      .map((part, at) => {
        const ids = new Set(memberIds(document, part.ids, { layers: true }));
        const parts = placed.filter(
          (each) => !taken.has(each) && ids.has(outlineObject(each)),
        );
        for (const each of parts) {
          taken.add(each);
        }
        return {
          set: { letter: partLetter(at), name: part.name, parts },
          count: part.count ?? 1,
        };
      });
    // A part that the guide counts but doesn't name, as a copy of one that it names.
    for (const part of placed.filter((each) => !taken.has(each))) {
      const shape = shapeOf(part);
      const copies = sets.find(
        ({ set, count }) =>
          set.parts.length > 0 &&
          set.parts.length < count &&
          sameShape(shapeOf(set.parts[0] as SolidPart), shape),
      );
      copies?.set.parts.push(part);
    }
    return sets.map(({ set }) => set);
  }
  const sets: { parts: SolidPart[]; shape: Shape }[] = [];
  for (const part of placed) {
    const shape = shapeOf(part);
    const same = sets.find((set) => sameShape(set.shape, shape));
    if (same) {
      same.parts.push(part);
    } else {
      sets.push({ parts: [part], shape });
    }
  }
  return sets.map(({ parts }, at) => ({
    letter: partLetter(at),
    name: setName(parts),
    parts,
  }));
}

/** Whether an object is a letter of label_parts: a text of capitals named so, or on a layer of letters. */
function isLetter(object: DrawObject, layer: Layer): boolean {
  return (
    object.kind === "text" &&
    /^[A-Z]{1,3}$/.test(object.text) &&
    (LETTER_NAME.test(object.name) || LETTERS_LAYER.test(layer.name))
  );
}

/** The letters of label_parts on the plates, each with its layer and the middle of its box. */
function letterObjects(
  document: Document,
): { object: DrawObject & { kind: "text" }; layer: Layer; middle: Point }[] {
  return document.layers.flatMap((layer) =>
    layer.objects.flatMap((id) => {
      const object = document.objects[id] as DrawObject;
      const box = isLetter(object, layer) ? boxOf(object) : null;
      return box
        ? [
            {
              object: object as DrawObject & { kind: "text" },
              layer,
              middle: [box.x + box.width / 2, box.y + box.height / 2] as Point,
            },
          ]
        : [];
    }),
  );
}

/** Whether a point lies on a face's outline, by its box first. */
function onArea({ box, outline }: FaceArea, point: Point): boolean {
  return (
    point[0] >= box.x &&
    point[0] <= box.x + box.width &&
    point[1] >= box.y &&
    point[1] <= box.y + box.height &&
    inZone([outline], point)
  );
}

/**
 * The letters engraved on each placed part, by its id: the letters of label_parts whose
 * middles lie on its laser side, or on the back that place_parts gave it.
 */
export function engravedLetters(
  document: Document,
  chosen: readonly Pick<ChosenPart, "part" | "placement">[],
): Map<string, { readonly letters: readonly string[]; readonly ids: Id[] }> {
  const letters = letterObjects(document);
  const found = new Map<string, { letters: string[]; ids: Id[] }>();
  for (const { part, placement } of letters.length > 0 ? chosen : []) {
    const areas = [
      frontArea(part),
      ...(placement.back ? [backArea(document, part, placement.back)] : []),
    ];
    const on = letters.filter(({ middle }) =>
      areas.some((area) => onArea(area, middle)),
    );
    if (on.length > 0) {
      found.set(part.id, {
        letters: [...new Set(on.map(({ object }) => object.text))],
        ids: on.map(({ object }) => object.id),
      });
    }
  }
  return found;
}

/** A part whose engraved letter isn't the one that the guide gives it. */
export interface LetterMismatch {
  readonly part: SolidPart;
  readonly engraved: string;
  /** The letter of the guide; null for a part that the guide doesn't name. */
  readonly guide: string | null;
}

/** The placed parts whose engraved letters aren't those of the guide's parts. */
export function letterMismatches(
  engraved: ReadonlyMap<string, { readonly letters: readonly string[] }>,
  sets: readonly LetterSet[],
  placed: readonly SolidPart[],
): LetterMismatch[] {
  const guide = new Map(
    sets.flatMap((set) => set.parts.map((part) => [part.id, set.letter])),
  );
  return placed.flatMap((part) => {
    const letters = engraved.get(part.id)?.letters ?? [];
    const letter = guide.get(part.id) ?? null;
    const wrong = letters.find((each) => each !== letter);
    return wrong === undefined
      ? []
      : [{ part, engraved: letters.join(", "), guide: letter }];
  });
}

/** How a letter hides on its part: on a face that looks into the piece, under another part, or not at all. */
export type Hiding =
  | { readonly kind: "inside" }
  | { readonly kind: "covered"; readonly by: SolidPart }
  | { readonly kind: "shows" };

/** Where a letter goes on its part. */
export interface LetterSpot {
  /** The face: the laser side, or the back that place_parts gave. */
  readonly face: "laser" | "back";
  /** The plate that draws it, counted from 0. */
  readonly plate: number;
  /** How high its capitals are, in mm. */
  readonly size: number;
  /** Its box on the canvas, in mm. */
  readonly box: Bounds;
  /** Its text as an object, which the step adds. */
  readonly transform: Matrix;
  readonly fontSize: number;
  readonly d: string;
  readonly hiding: Hiding;
}

/** A letter of a part, where it goes, or why it goes nowhere. */
export interface LetterPlace {
  readonly part: SolidPart;
  readonly letter: string;
  /** Where it goes; null where the part has no room for it. */
  readonly spot: LetterSpot | null;
  /**
   * Where the letter shows though the back of its part looks into the piece, which no
   * plate draws: whether the part's plate has a back already (set_plate_back), whose
   * job engraves it, or takes one.
   */
  readonly hiddenBack?: { readonly twoSided: boolean };
}

/** How large the capitals of the letter of a part are, in mm: a twelfth of its shorter side, by half mm. */
export function letterSize(part: SolidPart): number {
  const size =
    Math.round((Math.min(part.box.width, part.box.height) / 12) * 2) / 2;
  return Math.min(LETTER_SIZE.most, Math.max(LETTER_SIZE.least, size));
}

/** The letter in the font at a size: its outline as path data from its top left corner, and the box of its strokes. */
interface Drawn {
  readonly fontSize: number;
  readonly d: string;
  readonly box: Bounds;
}

/** The font of the letters. */
function letterFont(): OutlineFont {
  return singleLineFont(LETTER_FONT) as OutlineFont;
}

/** A letter drawn in the font with its capitals as high as given. */
function drawn(letter: string, size: number): Drawn {
  const font = letterFont();
  const fontSize = sizeForCaps(font, size);
  // Every capital draws in the font.
  const d = textOutline(font, letter, fontSize) as string;
  const { loops, lines } = outlinesOfData(d);
  const strokes = boundsOf([...loops, ...lines]) as Bounds;
  const half = SINGLE_LINE_STROKE / 2;
  return {
    fontSize,
    d,
    box: {
      x: strokes.x - half,
      y: strokes.y - half,
      width: strokes.width + 2 * half,
      height: strokes.height + 2 * half,
    },
  };
}

/** The quarter turns, clockwise on the screen, each with its cosine and sine. */
const QUARTERS = [
  { turn: 0, cos: 1, sin: 0, minusSin: 0 },
  { turn: 90, cos: 0, sin: 1, minusSin: -1 },
  { turn: 180, cos: -1, sin: 0, minusSin: 0 },
  { turn: 270, cos: 0, sin: -1, minusSin: 1 },
] as const;

type Quarter = (typeof QUARTERS)[number];

function dot(a: Vector, b: Vector): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/**
 * The quarter turn of a letter on a face, so that it stands upright on a wall and reads
 * from the front on a lying face, as one sees the part where it goes.
 */
function quarterOf(face: PartFace): Quarter {
  const up: Vector =
    Math.abs(face.normal[2]) <= WALL_LEAN ? [0, 0, 1] : [0, 1, 0];
  const x = dot(up, face.direction(1, 0));
  const y = dot(up, face.direction(0, 1));
  // The top of a text turned by a quarter points at its sine across and its minus cosine down.
  return QUARTERS.reduce((best, each) =>
    each.sin * x - each.cos * y > best.sin * x - best.cos * y ? each : best,
  );
}

/** The box of a drawn letter turned by a quarter, from its origin. */
function turnedBox(box: Bounds, { cos, sin }: Quarter): Bounds {
  const corners: Point[] = [
    [box.x, box.y],
    [box.x + box.width, box.y],
    [box.x, box.y + box.height],
    [box.x + box.width, box.y + box.height],
  ].map(([x, y]) => [
    cos * (x as number) - sin * (y as number),
    sin * (x as number) + cos * (y as number),
  ]);
  return boundsOf([corners]) as Bounds;
}

/** The points of a place that tell whether it hides: its middle and four points near its corners. */
function probes(box: Bounds): Point[] {
  const at = (x: number, y: number): Point => [
    box.x + box.width * x,
    box.y + box.height * y,
  ];
  return [at(0.5, 0.5), at(0.2, 0.2), at(0.8, 0.2), at(0.2, 0.8), at(0.8, 0.8)];
}

/** What label_parts takes: the size and the margin of the letters, each optional. */
export interface LetterOptions {
  /** How high the capitals are, in mm; by the size of each part unless given. */
  readonly size?: number | undefined;
  /** How far each keeps from the edge, from holes and from other marks, in mm; as thick as the material, 1.5 to 3, unless given. */
  readonly margin?: number | undefined;
}

/** The margin of the letters for a thickness of the material, unless given. */
export function letterMargin(thickness: number): number {
  return Math.min(3, Math.max(1.5, thickness));
}

/**
 * Where the letter of each part goes: on a face that the assembled piece hides, the
 * laser side first, where it has room, in the middle of its largest free area, else
 * under a part that lies on it, else at an edge, as large as the part takes it or
 * smaller where it has no room for that; at an edge, small, where none hides, saying
 * where its back hides while no plate draws it.
 */
export function letterPlaces(
  document: Document,
  chosen: readonly ChosenPart[],
  thickness: number,
  wanted: readonly { readonly at: number; readonly letter: string }[],
  options: LetterOptions = {},
  replaced: ReadonlySet<Id> = new Set(),
): LetterPlace[] {
  const sight = pieceSight(document, chosen, thickness);
  const margin = options.margin ?? letterMargin(thickness);
  const plates = new Map<
    number,
    { object: DrawObject; box: Bounds | null }[]
  >();
  const drawnNear = (plate: number, box: Bounds) => {
    let objects = plates.get(plate);
    if (!objects) {
      objects = drawnOn(document, plate).map((object) => ({
        object,
        box: boxOf(object),
      }));
      plates.set(plate, objects);
    }
    return objects.flatMap(({ object, box: its }) =>
      its &&
      its.x <= box.x + box.width &&
      its.x + its.width >= box.x &&
      its.y <= box.y + box.height &&
      its.y + its.height >= box.y
        ? [object]
        : [],
    );
  };
  return wanted.map(({ at, letter }) => {
    const { part } = chosen[at] as ChosenPart;
    const [laser, back] = sight.faces(at);
    const faces = back.drawn ? [laser, back] : [laser];
    const grids = new Map<PartFace, FreeGrid>();
    const gridOf = (face: PartFace) => {
      let grid = grids.get(face);
      if (!grid) {
        const longer = Math.max(face.area.box.width, face.area.box.height);
        grid = areaGrid(
          document,
          {
            name: part.name,
            plate: face.area.plate,
            loops: [face.area.outline, ...face.holes],
            own: [...part.sources.map((source) => source.object), ...replaced],
          },
          Math.min(LETTER_CELLS, Math.max(40, Math.ceil(longer / LETTER_CELL))),
          drawnNear(face.area.plate, face.area.box),
        );
        grids.set(face, grid);
      }
      return grid;
    };
    // Where a letter of a size goes on a face, and how it hides there.
    const spotOf = (
      face: PartFace,
      size: number,
      box: Bounds,
      quarter: Quarter,
      letterBox: Bounds,
      shape: Drawn,
      hiding: Hiding,
    ): LetterSpot => ({
      face: face.laser ? "laser" : "back",
      plate: face.area.plate,
      size,
      box,
      transform: [
        quarter.cos,
        quarter.sin,
        quarter.minusSin,
        quarter.cos,
        box.x - letterBox.x,
        box.y - letterBox.y,
      ],
      fontSize: shape.fontSize,
      d: shape.d,
      hiding,
    });
    const hidden = (face: PartFace, box: Bounds) =>
      probes(box).every(
        (point) => sight.light(at, face, point, HIDDEN_FACE) < HIDDEN_FACE,
      );
    const size = options.size ?? letterSize(part);
    const sizes = [
      size,
      ...[LETTER_SIZE.least, 2, LETTER_SIZE.smallest].filter(
        (each) => each < size,
      ),
    ];
    const tries = [
      ...sizes.map((each) => ({ size: each, margin })),
      ...(margin > LEAST_MARGIN
        ? [{ size: sizes.at(-1) as number, margin: LEAST_MARGIN }]
        : []),
    ];
    // The faces with room for a letter: a smaller one there tries only under the parts
    // on it, as the edges that a larger one showed at show it as well.
    const roomy = new Set<PartFace>();
    const covers = new Map(
      faces.map((face) => [face, sight.covers(at, face)] as const),
    );
    for (const attempt of tries) {
      const shape = drawn(letter, attempt.size);
      for (const face of faces) {
        const quarter = quarterOf(face);
        const turned = turnedBox(shape.box, quarter);
        const grid = gridOf(face);
        const { width, height } = turned;
        const candidates: (() => Bounds | null)[] = [
          () => grid.place(width, height, "centre", attempt.margin),
          ...(covers.get(face) as ReturnType<typeof sight.covers>).map(
            ({ box }) =>
              () =>
                grid.placeNear(width, height, attempt.margin, [
                  box.x + box.width / 2,
                  box.y + box.height / 2,
                ]),
          ),
          ...(roomy.has(face)
            ? []
            : EDGES.map(
                (anchor) => () =>
                  grid.place(width, height, anchor, attempt.margin),
              )),
        ];
        for (const candidate of candidates) {
          const box = candidate();
          if (!box) {
            continue;
          }
          roomy.add(face);
          if (hidden(face, box)) {
            const by = sight.coveredBy(at, face, [
              box.x + box.width / 2,
              box.y + box.height / 2,
            ]);
            return {
              part,
              letter,
              spot: spotOf(
                face,
                attempt.size,
                box,
                quarter,
                turned,
                shape,
                by === null
                  ? { kind: "inside" }
                  : {
                      kind: "covered",
                      by: (chosen[by] as ChosenPart).part,
                    },
              ),
            };
          }
        }
      }
    }
    // None hides: small at the edge where it shows least.
    const shownSize = Math.min(size, LETTER_SIZE.shown);
    let best: { spot: LetterSpot; light: number } | null = null;
    for (const attempt of [
      { size: shownSize, margin },
      { size: Math.min(shownSize, LETTER_SIZE.smallest), margin: LEAST_MARGIN },
    ]) {
      const shape = drawn(letter, attempt.size);
      for (const face of faces) {
        const quarter = quarterOf(face);
        const turned = turnedBox(shape.box, quarter);
        const grid = gridOf(face);
        for (const anchor of CORNERS) {
          const box = grid.place(
            turned.width,
            turned.height,
            anchor,
            attempt.margin,
          );
          if (!box) {
            continue;
          }
          // By its middle, as far as it shows less than the best so far.
          const light = sight.light(
            at,
            face,
            [box.x + box.width / 2, box.y + box.height / 2],
            best?.light ?? 1,
          );
          if (!best || light < best.light) {
            best = {
              spot: spotOf(face, attempt.size, box, quarter, turned, shape, {
                kind: "shows",
              }),
              light,
            };
          }
        }
      }
      if (best) {
        break;
      }
    }
    if (!best) {
      return { part, letter, spot: null };
    }
    // Where the back hides while no plate draws it, engraving it there takes the job of a back.
    const backHides =
      !back.drawn &&
      sight.light(at, back, part.inside, HIDDEN_FACE) < HIDDEN_FACE;
    return {
      part,
      letter,
      spot: best.spot,
      ...(backHides
        ? {
            hiddenBack: {
              twoSided: (document.plateBacks ?? []).some(
                (each) => each.plate === part.plate + 1,
              ),
            },
          }
        : {}),
    };
  });
}

/** What label_parts asks for, besides the size and the margin of the letters. */
export interface LetterRequest extends LetterOptions {
  /**
   * The parts of a guide, as make_assembly_guide takes them, whose letters the parts
   * take; in the order that place_parts placed them unless given.
   */
  readonly guide?: readonly PartAsked[] | undefined;
  /** The parts to letter, or whose letters go, by their ids; every placed part unless given. */
  readonly parts?: readonly string[] | undefined;
  /** The layer, by its id or its name: Part letters unless given, a new one that scores where none has it. */
  readonly layer?: string | undefined;
  /** Whether the letters of the parts go instead, all of them without parts. */
  readonly remove?: boolean | undefined;
}

/** The step of label_parts: its operations, where each letter went, and what it took away. */
export interface LetterEdit {
  readonly operations: Operation[];
  readonly places: readonly LetterPlace[];
  /** The layer of the letters, and whether the step adds it; null where they go. */
  readonly layer: {
    readonly id: Id;
    readonly name: string;
    readonly added: boolean;
  } | null;
  /** How many letters the step takes away, as those of parts lettered anew. */
  readonly removed: number;
  /** The placed parts asked for that the parts of the guide name with no letter. */
  readonly unlettered: readonly SolidPart[];
}

/** A new id of a prefix that neither the document nor the ids given have. */
function freshId(document: Document, prefix: string, taken: Set<Id>): Id {
  let n = 1;
  while (
    taken.has(`${prefix}-${n}`) ||
    document.objects[`${prefix}-${n}`] ||
    document.groups?.[`${prefix}-${n}`] ||
    document.layers.some((layer) => layer.id === `${prefix}-${n}`)
  ) {
    n += 1;
  }
  const id = `${prefix}-${n}`;
  taken.add(id);
  return id;
}

/**
 * The step that scores the letter of each placed part onto it where the assembled piece
 * hides it, as label_parts makes it: the letters of the guide's parts or in the order of
 * place_parts, on the parts asked for, which lose their letters of before; or that takes
 * their letters away. A DocumentError where no part is placed, a part asked for isn't,
 * or nothing has a letter to take away.
 */
export function letterEdit(
  document: Document,
  thickness: number,
  request: LetterRequest = {},
): LetterEdit {
  const placed = placedParts(document);
  if (placed.length === 0) {
    throw new DocumentError(
      "No part is placed yet: place_parts places them, and each letter then goes where the assembled piece hides it.",
    );
  }
  const chosen = buildParts(solidParts(document), document.assembly, thickness);
  const index = new Map(chosen.map(({ part }, at) => [part.id, at]));
  const known = new Set(placed.map((part) => part.id));
  const unknown = (request.parts ?? []).filter((id) => !known.has(id));
  if (unknown.length > 0) {
    throw new DocumentError(
      `No placed part has the id ${[...new Set(unknown)].join(", ")}: list_parts gives the ids, place_parts places the parts.`,
    );
  }
  const asked = new Set(request.parts ?? known);
  const engraved = engravedLetters(document, chosen);
  if (request.remove) {
    const gone = request.parts
      ? placed.flatMap((part) =>
          asked.has(part.id) ? (engraved.get(part.id)?.ids ?? []) : [],
        )
      : letterObjects(document).map(({ object }) => object.id);
    if (gone.length === 0) {
      throw new DocumentError(
        request.parts
          ? "None of these parts has a letter of label_parts to take away."
          : "No part has a letter of label_parts to take away.",
      );
    }
    return {
      operations: gone.map((id) => ({ type: "remove-object", id })),
      places: [],
      layer: null,
      removed: gone.length,
      unlettered: [],
    };
  }
  const letters = new Map(
    letterSets(document, request.guide).flatMap((set) =>
      set.parts.map((part) => [part.id, set.letter] as const),
    ),
  );
  const lettering = placed.filter((part) => asked.has(part.id));
  const replaced = new Set(
    lettering.flatMap((part) => engraved.get(part.id)?.ids ?? []),
  );
  const places = letterPlaces(
    document,
    chosen,
    thickness,
    lettering.flatMap((part) => {
      const letter = letters.get(part.id);
      return letter === undefined
        ? []
        : [{ at: index.get(part.id) as number, letter }];
    }),
    request,
    replaced,
  );
  // The layer named, else the layer of the letters, else a new one that scores.
  const name = request.layer ?? LETTER_LAYER;
  const layer =
    document.layers.find((each) => each.id === name) ??
    document.layers.find((each) => each.name === name) ??
    document.layers.find(
      (each) => each.name.toLowerCase() === name.toLowerCase(),
    );
  const ids = new Set<Id>();
  const layerId = layer?.id ?? freshId(document, "layer", ids);
  const names = new Set([
    ...Object.values(document.objects)
      .filter((object) => !replaced.has(object.id))
      .map((object) => object.name),
    ...Object.values(document.groups ?? {}).map((group) => group.name),
  ]);
  const nameOf = (letter: string) => {
    let named = `Part letter ${letter}`;
    for (let n = 2; names.has(named); n += 1) {
      named = `Part letter ${letter} (${n})`;
    }
    names.add(named);
    return named;
  };
  const stays = layer?.objects.filter((id) => !replaced.has(id)).length ?? 0;
  const adds = places.flatMap(({ letter, spot }) => {
    if (!spot) {
      return [];
    }
    const object: DrawObject = {
      id: freshId(document, "letter", ids),
      kind: "text",
      name: nameOf(letter),
      transform: spot.transform,
      style: {
        fill: null,
        stroke: "#000000",
        strokeWidth: SINGLE_LINE_STROKE,
      },
      process: null,
      text: letter,
      fontFamily: LETTER_FONT,
      fontSize: spot.fontSize,
      d: spot.d,
    };
    return [object];
  });
  return {
    operations: [
      ...[...replaced].map((id): Operation => ({ type: "remove-object", id })),
      ...(layer || adds.length === 0
        ? []
        : [
            {
              type: "add-layer" as const,
              layer: {
                id: layerId,
                name,
                visible: true,
                locked: false,
                process: "score" as const,
                objects: [],
              },
              index: document.layers.length,
            },
          ]),
      ...adds.map(
        (object, at): Operation => ({
          type: "add-object",
          object,
          layer: layerId,
          index: stays + at,
        }),
      ),
    ],
    places,
    layer:
      adds.length > 0
        ? { id: layerId, name: layer?.name ?? name, added: !layer }
        : null,
    removed: replaced.size,
    unlettered: lettering.filter((part) => !letters.has(part.id)),
  };
}

/**
 * The letters as the placed parts carry them, where each carries one and together they
 * run from A without a gap, as label_parts scored them by the parts of a guide; null
 * otherwise.
 */
function engravedSets(
  engraved: ReadonlyMap<string, { readonly letters: readonly string[] }>,
  placed: readonly SolidPart[],
): LetterSet[] | null {
  const byLetter = new Map<string, SolidPart[]>();
  for (const part of placed) {
    const letters = engraved.get(part.id)?.letters ?? [];
    if (letters.length !== 1) {
      return null;
    }
    const letter = letters[0] as string;
    byLetter.set(letter, [...(byLetter.get(letter) ?? []), part]);
  }
  const sets = Array.from({ length: byLetter.size }, (_, at) => {
    const parts = byLetter.get(partLetter(at));
    return parts
      ? { letter: partLetter(at), name: setName(parts), parts }
      : null;
  });
  return sets.every((set) => set !== null) ? sets : null;
}

/**
 * The part of a guide for a letter: copies by one outline, as the guide shows each part
 * once and counts it, and one outline of each other shape that shares the letter.
 */
function guidePart(set: LetterSet): PartAsked {
  const shown: { part: SolidPart; shape: Shape }[] = [];
  for (const part of set.parts) {
    const shape = shapeOf(part);
    if (!shown.some((each) => sameShape(each.shape, shape))) {
      shown.push({ part, shape });
    }
  }
  return {
    name: set.name,
    ids: shown.map(({ part }) => outlineObject(part)),
    count: set.parts.length,
  };
}

/** The parts of a guide by its letters, and whether the parts carry them. */
export interface GuideLettering {
  /** Whether label_parts engraved letters on the placed parts. */
  readonly lettered: boolean;
  /**
   * The parts of the guide: as asked; else, where the parts carry letters, those of the
   * letters, each with its placed parts and how many; else none, as the guide takes
   * its groups or the objects that it cuts.
   */
  readonly parts: readonly PartAsked[] | undefined;
  /** The placed parts whose engraved letters aren't those that the guide gives them. */
  readonly mismatches: readonly LetterMismatch[];
}

/**
 * The parts of an assembly guide by the letters that label_parts engraved on them, so
 * that the guide and the parts say the same: without parts asked, the letters that the
 * parts carry, else those in the order of place_parts; with parts asked, those letters;
 * either checked against what is engraved.
 */
export function guideLettering(
  document: Document,
  thickness: number,
  asked?: readonly PartAsked[],
): GuideLettering {
  const placed = placedParts(document);
  const engraved =
    placed.length > 0
      ? engravedLetters(
          document,
          buildParts(solidParts(document), document.assembly, thickness),
        )
      : new Map();
  if (engraved.size === 0) {
    return { lettered: false, parts: asked, mismatches: [] };
  }
  const sets =
    (asked ? null : engravedSets(engraved, placed)) ??
    letterSets(document, asked);
  return {
    lettered: true,
    parts: asked ?? sets.map(guidePart),
    mismatches: letterMismatches(engraved, sets, placed),
  };
}
