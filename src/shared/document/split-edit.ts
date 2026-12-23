/**
 * The step that puts the pieces of a plan (split-part.ts) in the place of the part, all of
 * it one step that undo takes back. Each piece is a group of its own, named and numbered
 * as one reads the part, "Sign 1/3", with its outline, its holes and what lies on it, on
 * the layers, with the processes and the look that they had. What no seam passes stays the
 * object that it was, a circle a circle and a text a text, and only moves; the rest become
 * paths, and a picture one for each piece, which the window then cuts to the area of it.
 *
 * The pieces lie on the plate of the part, clear of what else is there, and on new plates
 * after it, each within the bed. An artboard larger than that bed becomes as large as it,
 * where the rest of the drawing allows it. In the 3D assembly, the pieces take the place of
 * the part, the first glued where the part was and the others on the first. Plain functions.
 */
import type { GeometryAnswer, GeometryRequest } from "../geometry-request.ts";
import { solidParts } from "../solid/parts.ts";
import {
  type Assembly,
  frameOf,
  type Placement,
  worldPoint,
} from "./assembly.ts";
import { inZone } from "./bed.ts";
import { boxOf } from "./check.ts";
import { closes } from "./clip-part.ts";
import { drawnOn, FreeGrid, outlinesOfObject } from "./free-place.ts";
import { type CropArea, pictureSize } from "./image.ts";
import { worldStyle } from "./join.ts";
import {
  bedPlate,
  type Document,
  type DrawObject,
  type Group,
  type Id,
  type Layer,
  MAX_PLATES,
  type Matrix,
  ownPlateMachine,
  type Picture,
  plateArtboard,
  plateCornerOf,
} from "./model.ts";
import { laidFormulas, NEST_MARGIN } from "./nest.ts";
import { applyAll, type ObjectPatch, type Operation } from "./operations.ts";
import { apply, invert } from "./path-clip.ts";
import { type Draft, type Point, toPathData } from "./path-data.ts";
import {
  artboardOperations,
  placesOf,
  plateObjects,
  platesOf,
} from "./plates.ts";
import { membersOf } from "./refs.ts";
import { type Bounds, boundsOf } from "./region.ts";
import { type Running, running } from "./running.ts";
import { pointsOf } from "./seam-cut.ts";
import { srcPixels } from "./sharpness.ts";
import {
  partsOf,
  placedDrafts,
  refused,
  type SplitPiece,
  type SplitPlan,
} from "./split-part.ts";
import { partOf, withoutPartsEdit } from "./subpaths.ts";
import { multiply } from "./transform.ts";
import { evenOddParts } from "./winding.ts";

/** A piece as the step makes it. */
export interface MadePiece {
  readonly number: number;
  /** Its name, that of its group and of its outline. */
  readonly name: string;
  readonly group: Id;
  /** The object of its outline, which is its id as a part. */
  readonly id: Id;
  /** The plate that it lies on, counted from 0. */
  readonly plate: number;
  /** Its box on the artboard, in mm. */
  readonly box: Bounds;
  /** Whether it was turned by a quarter to lie on the bed. */
  readonly turned: boolean;
}

/** A picture of a piece, whole until the window cuts it to what of it the piece shows. */
export interface PictureCut {
  readonly id: Id;
  /** The part of it round what shows, in its own mm at whole pixels; null for all of it. */
  readonly area: CropArea | null;
  /** The outlines on the artboard that it is cut to, filled even-odd. */
  readonly loops: readonly (readonly Point[])[];
  /** The piece, by the id and the name of its outline. */
  readonly part: Id;
  readonly name: string;
}

/** The step of a split. */
export interface SplitEdit {
  readonly label: string;
  readonly operations: Operation[];
  readonly pieces: readonly MadePiece[];
  readonly pictures: readonly PictureCut[];
  /** The names of what had numbers to be drawn from, such as a gear or a box, and has them no more. */
  readonly numbers: readonly string[];
}

/** The size of the cells that find a free place on a plate, by the longer side of the bed. */
const CELLS = 400;

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

/** Where a piece lies: its plate and the top left corner of its box. */
interface Spot {
  readonly plate: number;
  readonly x: number;
  readonly y: number;
}

/** The size of a piece as it lies on the bed. */
const laidSize = ({ box, turned }: SplitPiece) =>
  turned
    ? { width: box.height, height: box.width }
    : { width: box.width, height: box.height };

/** Whether everything but the part lies within a bed of its size on each plate, so that the artboard may take it. */
function restWithin(
  document: Document,
  { width, height }: SplitPlan["bed"],
  own: ReadonlySet<Id>,
  staying: ReadonlyMap<Id, Staying>,
): boolean {
  return placesOf(document).every(({ ids, corner }) => {
    const [left, top] = corner(document);
    // What stays of a path moves with the plate of the path, so it has to lie there.
    return ids.every((id) =>
      own.has(id)
        ? (staying.get(id)?.boxes ?? []).every(
            (box) =>
              box.x >= left - 1e-6 &&
              box.y >= top - 1e-6 &&
              endsWithin(box, left + width, top + height),
          )
        : endsWithin(
            boxOf(document.objects[id] as DrawObject),
            left + width,
            top + height,
          ),
    );
  });
}

/** Whether a box ends before an edge across and one down; true for none. */
const endsWithin = (box: Bounds | null, right: number, bottom: number) =>
  !box ||
  (box.x + box.width <= right + 1e-6 && box.y + box.height <= bottom + 1e-6);

/**
 * Lays the pieces, each at the first free place of the plates that they take: the plate of
 * the part, empty plates after it that are made on the same machine, and new ones.
 */
function laid(
  steps: Running,
  plan: SplitPlan,
  margin: number,
  own: ReadonlySet<Id>,
  staying: readonly Staying[],
): Spot[] {
  const before = steps.document();
  const machine = ownPlateMachine(before, plan.plate);
  const first = Math.min(Math.max(plan.plate, 0), platesOf(before) - 1);
  const grids = new Map<number, FreeGrid>();
  let last = platesOf(before);
  /** The free cells of the bed on a plate, clear of what lies there but the part. */
  const gridOf = (plate: number): FreeGrid => {
    const document = steps.document();
    const [x, y] = plateCornerOf(document, plate);
    const grid = new FreeGrid({ x, y, ...plan.bed }, CELLS);
    const zone = plate === bedPlate(document) ? document.bed?.zone : undefined;
    if (zone) {
      grid.keepWhere(([px, py]) => inZone(zone, [px - x, py - y]));
    }
    for (const object of drawnOn(document, plate)) {
      if (!own.has(object.id)) {
        grid.markOutlines(outlinesOfObject(object));
      }
    }
    // The other parts of the path that the part is in take their room as well.
    for (const { object } of staying) {
      grid.markOutlines(outlinesOfObject(object));
    }
    return grid;
  };
  /** Whether nothing but the part lies on a plate. */
  const empty = (plate: number) => {
    const [x, y] = plateCornerOf(before, plate);
    const { width, height } = plateArtboard(before, plate);
    return (
      plateObjects(before, plate).every((id) => own.has(id)) &&
      !staying.some(({ boxes }) =>
        boxes.some(
          (box) =>
            box.x < x + width &&
            box.x + box.width > x &&
            box.y < y + height &&
            box.y + box.height > y,
        ),
      )
    );
  };
  const open = [
    first,
    ...Array.from(
      { length: last - first - 1 },
      (_, at) => first + 1 + at,
    ).filter(
      (plate) => ownPlateMachine(before, plate) === machine && empty(plate),
    ),
  ];
  return plan.pieces.map((piece): Spot => {
    const { width, height } = laidSize(piece);
    // A piece as large as the bed itself, where the user asked for it, has no margin left.
    const free = Math.min(
      margin,
      (plan.bed.width - width) / 2,
      (plan.bed.height - height) / 2,
    );
    for (let at = 0; ; at += 1) {
      const plate = open[at] ?? last;
      if (plate === last) {
        if (last >= MAX_PLATES) {
          throw refused("split.refused.plates", { most: MAX_PLATES });
        }
        last += 1;
        open.push(plate);
        steps.run({
          type: "set-plates",
          plates: last,
          ...(machine === ""
            ? {}
            : {
                machines: Array.from({ length: last }, (_, each) =>
                  each === plate ? machine : ownPlateMachine(before, each),
                ),
              }),
        });
      }
      const grid = grids.get(plate) ?? gridOf(plate);
      grids.set(plate, grid);
      const spot = grid.place(width, height, "top-left", free);
      if (spot) {
        const { x, y } = spot;
        grid.markOutlines({
          loops: [
            [
              [x, y],
              [x + width, y],
              [x + width, y + height],
              [x, y + height],
            ],
          ],
          lines: [],
        });
        return { plate, x: tidy(x), y: tidy(y) };
      }
    }
  });
}

/** What a group has beside its id and its name: numbers that its objects are drawn from. */
const hasNumbers = (group: Group | undefined) =>
  group !== undefined && Object.keys(group).length > 2;

/** A piece while its objects are made: where it goes, and the matrices that put it there. */
interface Laying {
  readonly piece: SplitPiece;
  readonly name: string;
  readonly group: Id;
  readonly spot: Spot;
  /** From its place in the plan to its own, its box at 0, 0 as it lies on the bed. */
  readonly local: Matrix;
  /** From the place of the part on the artboard to where the piece lies. */
  readonly whole: Matrix;
}

/** The parts of an object that lie on a piece: holes that no seam passes, and what of it is drawn there. */
interface Share {
  readonly laying: Laying;
  readonly drafts: readonly Draft[];
  readonly look: "all" | "fill" | "stroke";
}

/** The groups that hold the lines of the sizes of a part: they go with it, as its pieces have others. */
function measuring(document: Document, own: ReadonlySet<Id>): Id[] {
  return Object.values(document.groups ?? {}).flatMap(({ id, measures }) =>
    measures?.some((each) => own.has(each)) ? membersOf(document, id) : [],
  );
}

/** What of an object lies on each piece, in the order of the pieces. */
function sharesOf(
  plan: SplitPlan,
  layings: readonly Laying[],
  id: Id,
): Share[] {
  return layings.flatMap((laying): Share[] => {
    const { loops, items } = laying.piece;
    const holes = loops.filter((loop) => plan.holes.get(loop) === id);
    return [
      ...(holes.length > 0
        ? [{ laying, drafts: holes, look: "all" as const }]
        : []),
      ...items.flatMap(({ item, drafts }) =>
        item.id === id ? [{ laying, drafts, look: item.look }] : [],
      ),
    ];
  });
}

/** An object that holds other parts as well, which stay where they are: what is left of it, with the box of each. */
interface Staying {
  readonly object: DrawObject;
  readonly boxes: readonly Bounds[];
}

/** What stays of the objects of the part, by their ids: the other shapes of the same path, such as the feet beside a board. */
function stayingOf(document: Document, plan: SplitPlan): Map<Id, Staying> {
  return new Map(
    [...plan.taken].flatMap(([id, taken]) => {
      const object = document.objects[id] as DrawObject;
      const left = partsOf(object).filter((_, at) => !taken.has(at));
      return left.length > 0
        ? [
            [
              id,
              {
                object: partOf(object, toPathData(left)),
                boxes: placedDrafts(left, object.transform).map(
                  (each) => boundsOf([pointsOf(each)]) as Bounds,
                ),
              },
            ] as const,
          ]
        : [];
    }),
  );
}

/**
 * The new id of each part that stays in a path that a part was split out of: an id counts
 * the outlines of its path, and one alone has that of the path.
 */
function renumbered(
  document: Document,
  after: Document,
  plan: SplitPlan,
  now: ReadonlyMap<Id, Id>,
): Map<string, string> {
  const names = new Map<string, string>();
  if (now.size === 0) {
    return names;
  }
  const parts = new Set(solidParts(after).map(({ id }) => id));
  for (const [id, path] of now) {
    const taken = plan.taken.get(id) as ReadonlySet<number>;
    let [before, next] = [0, 0];
    partsOf(document.objects[id] as DrawObject).forEach((each, at) => {
      if (!closes(each)) {
        return;
      }
      if (!taken.has(at)) {
        const own = `${path}:${next}`;
        names.set(`${id}:${before}`, parts.has(own) ? own : path);
        next += 1;
      }
      before += 1;
    });
  }
  return names;
}

/** A path of parts of an object on a piece, with its look. */
function pathOf(
  object: DrawObject,
  drafts: readonly Draft[],
  { local, spot, group }: Laying,
  look: Share["look"] = "all",
): DrawObject {
  const { style, ...made } = {
    ...partOf(object, toPathData(placedDrafts(drafts, local))),
    ...worldStyle(object),
  };
  return {
    ...made,
    transform: [1, 0, 0, 1, spot.x, spot.y],
    group,
    style:
      look === "fill"
        ? { ...style, stroke: null }
        : look === "stroke"
          ? { ...style, fill: null, gradient: null }
          : style,
  };
}

/** What an object keeps to, of which nothing is left once that isn't on its piece any more. */
function loosened(
  object: DrawObject,
  stays: (id: Id | undefined) => boolean,
): ObjectPatch {
  const text = object.kind === "text" ? object : undefined;
  return {
    ...(stays(object.follows?.id) ? {} : { follows: undefined }),
    ...(stays(object.centres?.id) ? {} : { centres: undefined }),
    ...(stays(text?.along?.id) ? {} : { along: undefined }),
    ...(stays(text?.arcFrom?.id) ? {} : { arcFrom: undefined }),
  };
}

/** A matrix without the noise of its sums. */
const tidied = ([a, b, c, d, e, f]: Matrix): Matrix => {
  const fine = (value: number) => Math.round(value * 1e9) / 1e9 + 0;
  return [fine(a), fine(b), fine(c), fine(d), tidy(e), tidy(f)];
};

/**
 * The assembly with the pieces in the place of the part: the first where the part was,
 * glued on what the part was glued on and moved by the joints that moved it, the others
 * glued on the first. The other parts of the same path keep their places by their new ids.
 */
function joinedAssembly(
  assembly: Assembly,
  plan: SplitPlan,
  made: readonly { readonly laying: Laying; readonly id: Id }[],
  names: ReadonlyMap<string, string>,
): Assembly {
  const { id } = plan.part;
  const first = (made[0] as (typeof made)[number]).id;
  const now = (each: string) =>
    each === id ? first : (names.get(each) ?? each);
  const corner = boundsOf([plan.part.outline]) as Bounds;
  const placed = (placement: Placement) =>
    made.map(({ laying, id: own }): [string, Placement] => {
      // Where the corner of the piece lay on the part, and by how much it turned on the bed.
      const matrix = multiply(laying.local, plan.matrix);
      const [x, y] = apply(invert(matrix) as Matrix, [0, 0]);
      const turn =
        placement.turn + (Math.atan2(matrix[1], matrix[0]) * 180) / Math.PI;
      return [
        own,
        {
          ...placement,
          at: worldPoint(frameOf(placement), [x - corner.x, y - corner.y]),
          turn: tidy(turn - 360 * Math.round(turn / 360)),
          ...(own === first ? {} : { on: first }),
        },
      ];
    });
  const { parts, joints, left } = assembly;
  return {
    ...assembly,
    parts: Object.fromEntries(
      Object.entries(parts).flatMap(([each, placement]) =>
        each === id
          ? placed(placement)
          : [
              [
                now(each),
                placement.on === undefined
                  ? placement
                  : { ...placement, on: now(placement.on) },
              ],
            ],
      ),
    ),
    ...(joints
      ? {
          joints: Object.fromEntries(
            Object.entries(joints).map(([name, joint]) => [
              name,
              {
                ...joint,
                part: now(joint.part),
                base: joint.base === null ? null : now(joint.base),
              },
            ]),
          ),
        }
      : {}),
    ...(left
      ? {
          left: Object.fromEntries(
            Object.entries(left).flatMap(([each, why]) =>
              each === id
                ? made.map((one) => [one.id, why])
                : [[now(each), why]],
            ),
          ),
        }
      : {}),
  };
}

/** The part of a picture round some outlines in its own mm, as far as its whole pixels reach; null where that is all of it. */
function shownArea(
  picture: Picture,
  loops: readonly (readonly Point[])[],
): CropArea | null {
  const { x, y, width, height } = boundsOf(loops) as Bounds;
  const pixels = srcPixels(picture.original ?? picture.src, pictureSize);
  const span = (from: number, length: number, size: number, count = size) => {
    const first = Math.floor((Math.max(0, from) / size) * count + 1e-6);
    const last = Math.ceil(
      (Math.min(size, from + length) / size) * count - 1e-6,
    );
    return [(first / count) * size, ((last - first) / count) * size] as const;
  };
  const [left, across] = span(x, width, picture.width, pixels?.width);
  const [top, down] = span(y, height, picture.height, pixels?.height);
  return across > picture.width - 1e-6 && down > picture.height - 1e-6
    ? null
    : { x: left, y: top, width: across, height: down };
}

/**
 * The steps that cut the pictures of the pieces to what each piece shows, by the window,
 * which has their pixels: `cut` crops one or clears it round an outline in the document
 * that it gets, and answers with nothing where nothing of the picture is left there.
 */
export async function cutPictures(
  document: Document,
  { operations, pictures }: SplitEdit,
  cut: (
    request: Extract<GeometryRequest, { kind: "crop" | "clip" }>,
    document: Document,
  ) => Promise<GeometryAnswer>,
): Promise<Operation[]> {
  const after = applyAll(document, operations).document;
  const made: Operation[] = [];
  for (const { id, area, loops, part, name } of pictures) {
    const ids = [id];
    const cropped = area
      ? await cut({ kind: "crop", ids, area }, after)
      : { operations: [] };
    const clipped =
      cropped &&
      (await cut(
        { kind: "clip", ids, loops, part, name },
        applyAll(after, cropped.operations).document,
      ));
    made.push(
      ...(cropped && clipped
        ? [...cropped.operations, ...clipped.operations]
        : [{ type: "remove-object" as const, id }]),
    );
  }
  return made;
}

/** The step that makes the pieces of a plan. */
export function splitEdit(
  document: Document,
  plan: SplitPlan,
  margin: number = NEST_MARGIN,
): SplitEdit {
  const outlineId = plan.part.objects[0] as Id;
  const outline = document.objects[outlineId] as DrawObject;
  const groupOf = ({ group }: DrawObject) => document.groups?.[group ?? ""];
  const partGroup = groupOf(outline);
  // A part without a name of its own has that of its group.
  const title =
    outline.name === outline.id && partGroup ? partGroup.name : plan.part.name;
  const count = plan.pieces.length;
  const own = new Set([
    ...plan.part.objects,
    ...plan.items.map(({ id }) => id),
  ]);
  const measures = measuring(document, own);
  const going = new Set([...own, ...measures]);
  const stays = stayingOf(document, plan);
  const steps = running(document);
  const { artboard } = document;
  if (
    plan.machine &&
    (artboard.width > plan.bed.width || artboard.height > plan.bed.height) &&
    ownPlateMachine(document, plan.plate) === "" &&
    restWithin(document, plan.bed, going, stays)
  ) {
    for (const operation of artboardOperations(document, {
      ...artboard,
      ...plan.bed,
      machine: plan.machine.id,
    })) {
      steps.run(operation);
    }
  }
  const spots = laid(
    steps,
    plan,
    margin,
    going,
    // On the artboard as it is now, whose plates moved with what lies on them.
    [...stayingOf(steps.document(), plan).values()],
  );
  for (const id of measures) {
    if (!own.has(id)) {
      steps.run({ type: "remove-object", id });
    }
  }
  const layings = plan.pieces.map((piece, at): Laying => {
    const spot = spots[at] as Spot;
    const { x, y, height } = piece.box;
    const up: Matrix = [1, 0, 0, 1, -x, -y];
    const local = piece.turned ? multiply([0, 1, -1, 0, height, 0], up) : up;
    const { number } = piece;
    const name = `${title} ${number}/${count}`;
    const group = steps.newId("group");
    const { joint, kerf } = plan;
    steps.run({
      type: "add-group",
      group: {
        id: group,
        name,
        piece: { of: title, number, count, joint, kerf },
      },
    });
    return {
      piece,
      name,
      group,
      spot,
      local,
      whole: multiply(
        [1, 0, 0, 1, spot.x, spot.y],
        multiply(local, plan.matrix),
      ),
    };
  });
  const shares = new Map(
    [...own].map((id) => [id, sharesOf(plan, layings, id)]),
  );
  const originals = new Set<Draft>([
    ...plan.holes.keys(),
    ...plan.items.flatMap(({ drafts }) => drafts),
  ]);
  /** How many outlines an object had on the part. */
  const countOf = (id: Id) =>
    [...plan.holes.values()].filter((each) => each === id).length +
    plan.items.reduce(
      (sum, item) => sum + (item.id === id ? item.drafts.length : 0),
      0,
    );
  // An object that no seam passed, all of it on one piece, only moves there.
  const movesWith = (id: Id | undefined): Laying | undefined => {
    const all = shares.get(id as Id) ?? [];
    const [first] = all;
    const drafts = all.flatMap((share) => share.drafts);
    return first &&
      id !== outlineId &&
      all.every(({ laying }) => laying === first.laying) &&
      drafts.length === countOf(id as Id) &&
      drafts.every((draft) => originals.has(draft)) &&
      !stays.has(id as Id)
      ? first.laying
      : undefined;
  };
  const numbers = hasNumbers(partGroup) ? [(partGroup as Group).name] : [];
  const outlines: { laying: Laying; id: Id }[] = [];
  /** The paths that hold other parts as well, by the ids that they had: a text becomes a path. */
  const paths = new Map<Id, Id>();
  const pictures: Omit<PictureCut, "part">[] = [];
  /** From the plan back to a picture's own mm. */
  const within = (picture: Picture, drafts: readonly Draft[]) =>
    placedDrafts(
      drafts,
      invert(multiply(plan.matrix, picture.transform)) as Matrix,
    ).map(pointsOf);
  /** Puts a new object into a layer at a place, with an id of its own. */
  const add = (layer: Layer, index: number, object: DrawObject): Id => {
    const id = steps.newId(object.kind === "image" ? "image" : "path");
    steps.run({
      type: "add-object",
      layer: layer.id,
      index,
      object: { ...object, id },
    });
    return id;
  };
  for (const layer of document.layers) {
    for (const id of layer.objects) {
      if (!own.has(id)) {
        continue;
      }
      const object = document.objects[id] as DrawObject;
      const mover = movesWith(id);
      if (mover) {
        const group = groupOf(object);
        const together =
          group !== partGroup &&
          hasNumbers(group) &&
          membersOf(document, (group as Group).id).every(
            (each) => movesWith(each) === mover,
          );
        steps.run({
          type: "update-object",
          id,
          patch: {
            transform: tidied(multiply(mover.whole, object.transform)),
            ...laidFormulas(object),
            ...loosened(
              object,
              (each) => each === undefined || movesWith(each) === mover,
            ),
            ...(together ? {} : { group: mover.group }),
          },
        });
        continue;
      }
      if (object.kind === "path" && (object.generator || object.code)) {
        numbers.push(object.name);
      }
      let index = (
        steps.layers().find((each) => each.id === layer.id) as Layer
      ).objects.indexOf(id);
      if (stays.has(id)) {
        // The other shapes of the same path stay where they are, as what they were.
        const { edit, ids } = withoutPartsEdit(
          steps.document(),
          id,
          plan.taken.get(id) as ReadonlySet<number>,
        ) as NonNullable<ReturnType<typeof withoutPartsEdit>>;
        edit.operations.forEach(steps.run);
        paths.set(id, ids[0] as Id);
        index += 1;
      } else {
        steps.run({ type: "remove-object", id });
      }
      if (id === outlineId) {
        for (const laying of layings) {
          // With the holes that a seam opened, and those drawn in one path with it.
          const loops = laying.piece.loops.filter(
            (loop) => !plan.holes.has(loop),
          );
          const made = {
            ...pathOf(object, evenOddParts(loops).parts, laying),
            name: laying.name,
          };
          outlines.push({ laying, id: add(layer, index, made) });
          index += 1;
        }
      }
      const all = shares.get(id) as readonly Share[];
      const holders = [...new Set(all.map(({ laying }) => laying))];
      for (const { laying, drafts, look } of all) {
        const name =
          holders.length > 1
            ? `${object.name} ${holders.indexOf(laying) + 1}`
            : object.name;
        const { spot, group, local } = laying;
        const made: DrawObject =
          object.kind === "image"
            ? {
                ...object,
                transform: tidied(multiply(laying.whole, object.transform)),
                group,
              }
            : pathOf(object, drafts, laying, look);
        const as = add(layer, index, { ...made, name });
        index += 1;
        if (object.kind === "image") {
          const lies = multiply([1, 0, 0, 1, spot.x, spot.y], local);
          pictures.push({
            id: as,
            area: shownArea(object, within(object, drafts)),
            loops: placedDrafts(drafts, lies).map(pointsOf),
            name: laying.name,
          });
        }
      }
    }
  }
  const after = steps.document();
  for (const id of Object.keys(document.groups ?? {})) {
    if (
      membersOf(document, id).length > 0 &&
      membersOf(after, id).length === 0
    ) {
      steps.run({ type: "remove-group", id });
    }
  }
  const names = renumbered(document, after, plan, paths);
  const { assembly } = document;
  const { id: part } = plan.part;
  if (assembly) {
    const joined = joinedAssembly(assembly, plan, outlines, names);
    if (JSON.stringify(joined) !== JSON.stringify(assembly)) {
      steps.run({ type: "set-assembly", assembly: joined });
    }
  }
  // A picture cut to a part says which: its piece now, or the part by its new id.
  for (const object of Object.values(after.objects)) {
    const clip = object.kind === "image" ? object.clip : undefined;
    const own = outlines.find(({ laying }) => laying.group === object.group);
    const now =
      clip === part ? own?.id : clip === undefined ? clip : names.get(clip);
    if (now !== undefined && now !== clip) {
      steps.run({
        type: "update-object",
        id: object.id,
        patch: { clip: now },
      });
    }
  }
  return {
    label: `Split ${title} into ${count} pieces`,
    operations: steps.operations,
    numbers: [...new Set(numbers)],
    pieces: outlines.map(({ laying, id }) => ({
      number: laying.piece.number,
      name: laying.name,
      group: laying.group,
      id,
      plate: laying.spot.plate,
      box: { x: laying.spot.x, y: laying.spot.y, ...laidSize(laying.piece) },
      turned: laying.piece.turned,
    })),
    pictures: pictures.map((picture) => ({
      ...picture,
      part: (
        outlines.find(({ laying }) => laying.name === picture.name) as {
          id: Id;
        }
      ).id,
    })),
  };
}
