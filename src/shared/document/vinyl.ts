/**
 * Vinyl in several colours and heat transfer vinyl (iron-on) for the C1. A design of
 * several colours is cut from a sheet of vinyl of each colour: its shapes split by
 * their colour into one layer each, which cuts the vinyl and leaves its carrier whole
 * (a kiss cut), and each layer on a plate of its own, so that each colour is a job of
 * its own, as the sheets go onto the mat one after the other. Each colour gets the same
 * registration marks outside the design, or the same frame around it, so that the
 * colours, weeded and lifted with transfer tape, lie on each other where they belong
 * (the hinge method), and weeding lines of its own. Heat transfer vinyl is cut from its
 * back, through the vinyl that lies on its shiny carrier, so that its layer goes to the
 * C1 mirrored, and pressed onto fabric the right way round. Plain functions, so that the
 * window and the chat make the same.
 */
import { boxOf } from "./check.ts";
import { isLaserMachine, isO1, machineOf } from "./machines.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Layer,
  MAX_PLATES,
  newId,
  ownPlateMachine,
  plateArtboard,
  plateAt,
  plateLeft,
  plateNameOf,
  platesOf,
  plateTop,
} from "./model.ts";
import { apply, type Operation } from "./operations.ts";
import { movedBy } from "./plates.ts";
import { variantsOf } from "./variants.ts";
import {
  objectLines,
  WEEDING_LINES,
  WEEDING_NAMES,
  type WeedingLines,
  weedingEdit,
} from "./weeding.ts";

/** How the colours find each other: by registration marks, by a frame, or not at all. */
export const VINYL_ALIGNS = ["marks", "frame", "none"] as const;
export type VinylAlign = (typeof VINYL_ALIGNS)[number];

/** Which weeding lines each colour gets, or none. */
export const VINYL_WEEDING = [...WEEDING_LINES, "none"] as const;
export type VinylWeeding = (typeof VINYL_WEEDING)[number];

/**
 * A design cut in vinyl: how the colours find each other, the weeding lines of each,
 * how far the marks, the frame and the weeding keep from the design in mm, and whether
 * it is heat transfer vinyl, which leaves mirrored.
 */
export interface Vinyl {
  readonly align: VinylAlign;
  readonly weeding: VinylWeeding;
  readonly margin: number;
  readonly iron: boolean;
}

export const DEFAULT_VINYL: Vinyl = {
  align: "marks",
  weeding: "both",
  margin: 3,
  iron: false,
};

/** The widest margin, in mm. */
export const MAX_VINYL_MARGIN = 30;

/** The size of a registration mark: the length of its arms and their width, in mm. */
const MARK = 6;
const ARM = 1.2;

/** Why the settings of vinyl are wrong, or null where they are right. */
export function vinylProblem(raw: unknown): string | null {
  const vinyl = (raw ?? {}) as Record<string, unknown>;
  return VINYL_ALIGNS.includes(vinyl.align as VinylAlign) &&
    VINYL_WEEDING.includes(vinyl.weeding as VinylWeeding) &&
    typeof vinyl.margin === "number" &&
    vinyl.margin > 0 &&
    vinyl.margin <= MAX_VINYL_MARGIN &&
    typeof vinyl.iron === "boolean"
    ? null
    : `the colours align by ${VINYL_ALIGNS.join(", ")}; the weeding is ${VINYL_WEEDING.join(", ")}; the margin is above 0 and at most ${MAX_VINYL_MARGIN} mm; iron is true or false`;
}

/** The colour that an object is cut from: its fill, else its stroke, in small letters. */
export function vinylColor(object: DrawObject): string {
  return (object.style.fill ?? object.style.stroke ?? "#000000").toLowerCase();
}

/** The names of what the step adds, in the language of the window; English unless given. */
export interface VinylNames {
  /** The layer of a colour, and the plate of a colour, by its number and colour. */
  readonly layer: string;
  readonly plate: string;
  readonly mark: string;
  readonly frame: string;
  readonly weeding: typeof WEEDING_NAMES;
  /** Why a plate that a laser cuts takes no vinyl, and one of the O1 none either, by its number and its machine. */
  readonly laser: string;
  readonly printer: string;
}

export const VINYL_NAMES: VinylNames = {
  layer: "Vinyl {color}",
  plate: "Colour {number}: {color}",
  mark: "Registration mark",
  frame: "Frame",
  weeding: WEEDING_NAMES,
  laser:
    "Vinyl is PVC, which the laser of the {machine} must never cut: it gives off chlorine. Make plate {plate} one of the C1 first (set_plate_machine with machine c1; set_artboard for the first plate and those that follow it).",
  printer:
    "The {machine} prints and cuts nothing: make plate {plate} one of the C1 first (set_plate_machine with machine c1; set_artboard for the first plate and those that follow it).",
};

const fill = (pattern: string, values: Record<string, string | number>) =>
  pattern.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key]));

const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;

/** A rectangle in mm on the artboard. */
interface Rectangle {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The box around boxes. */
function around(boxes: readonly Rectangle[]): Rectangle {
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** The outline of a registration mark, a cross whose middle lies at 0, 0, as path data. */
export function markPath(): string {
  const [a, b] = [MARK / 2, ARM / 2];
  return [
    [-b, -a],
    [b, -a],
    [b, -b],
    [a, -b],
    [a, b],
    [b, b],
    [b, a],
    [-b, a],
    [-b, b],
    [-a, b],
    [-a, -b],
    [-b, -b],
  ]
    .map(
      ([x, y], at) =>
        `${at === 0 ? "M" : "L"}${tidy(x as number)} ${tidy(y as number)}`,
    )
    .join(" ")
    .concat(" Z");
}

/**
 * Where the registration marks of a design lie: at three of its corners, outside it by
 * the margin, so that a colour laid on another can't sit turned round.
 */
export function markPlaces(
  box: Rectangle,
  margin: number,
): readonly (readonly [number, number])[] {
  const out = margin + MARK / 2;
  return [
    [box.x - out, box.y - out],
    [box.x + box.width + out, box.y - out],
    [box.x - out, box.y + box.height + out],
  ].map(([x, y]) => [tidy(x as number), tidy(y as number)] as const);
}

/**
 * The step that cuts a design in vinyl: the shapes of these objects split by colour
 * into a layer each that kiss-cuts, on a plate each, the first colour where the design
 * lies and each other on a new plate after the last, as far from its plate's corner as
 * the design is from its own; each colour with the same marks or frame, and its own
 * weeding lines; mirrored where it is heat transfer vinyl. Throws a DocumentError where
 * the objects have no outline, for a picture, where the plates are too many, and where
 * any of the plates is made on a machine that must not or can't cut vinyl.
 */
export function vinylEdit(
  document: Document,
  ids: readonly Id[],
  vinyl: Vinyl = DEFAULT_VINYL,
  names: VinylNames = VINYL_NAMES,
): {
  label: string;
  operations: Operation[];
  colors: { color: string; layer: Id; plate: number; ids: Id[] }[];
} {
  const problem = vinylProblem(vinyl);
  if (problem) {
    throw new DocumentError(`The vinyl is wrong: ${problem}.`);
  }
  const objects = ids.map((id) => document.objects[id] as DrawObject);
  if (objects.length === 0) {
    throw new DocumentError("Choose the shapes of the design to cut in vinyl.");
  }
  const picture = objects.find((object) => object.kind === "image");
  if (picture) {
    throw new DocumentError(
      `${picture.name} is a picture, which vinyl doesn't cut: turn it into shapes of its colours first (vectorize_picture).`,
      { key: "refused.vinylPicture", values: { name: picture.name } },
    );
  }
  const boxes = objects.flatMap((object) => {
    const box = boxOf(object);
    return box && objectLines(object).length > 0 ? [box] : [];
  });
  if (boxes.length === 0) {
    throw new DocumentError("None of the objects has an outline to cut.", {
      key: "refused.noOutline",
    });
  }
  const design = around(boxes);
  const colors = [...new Set(objects.map(vinylColor))];
  const lyingOn = (box: Rectangle) =>
    plateAt(document, box.x + box.width / 2, box.y + box.height / 2);
  const first = lyingOn(design);
  // By the machine of each plate that the design lies on, not by the artboard's, which a
  // plate of its own machine doesn't follow.
  for (const plate of new Set([first, ...boxes.map(lyingOn)])) {
    const machine = machineOf(plateArtboard(document, plate));
    const refusal = isLaserMachine(machine?.id)
      ? names.laser
      : isO1(machine?.id)
        ? names.printer
        : null;
    if (machine && refusal) {
      throw new DocumentError(
        fill(refusal, { machine: machine.name, plate: plate + 1 }),
      );
    }
  }
  const plates = platesOf(document);
  const more = colors.length - 1;
  if (more > 0 && variantsOf(document).length > 0) {
    throw new DocumentError(
      "Pick a variant first: each colour of the vinyl goes on a plate of its own, where the variants lie now.",
      { key: "refused.vinylVariant" },
    );
  }
  if (plates + more > MAX_PLATES) {
    throw new DocumentError(
      `Each colour goes on a plate of its own, and ${colors.length} colours take more plates than the ${MAX_PLATES} that a drawing has.`,
      { key: "refused.plates", values: { count: more, most: MAX_PLATES } },
    );
  }
  let running = document;
  const operations: Operation[] = [];
  const run = (operation: Operation) => {
    running = apply(running, operation).document;
    operations.push(operation);
  };
  // The plates of the colours, each other colour on a new one, named after its colour.
  const plateOf = (at: number) => (at === 0 ? first : plates + at - 1);
  if (more > 0) {
    // On the machine of the design's plate: a new plate follows the artboard, whose
    // laser would cut the vinyl of the other colours.
    const own = ownPlateMachine(document, first);
    run({
      type: "set-plates",
      plates: plates + more,
      ...(own
        ? {
            machines: Array.from({ length: plates + more }, (_, each) =>
              each < plates
                ? ((document.plateMachines as readonly string[])[each] ?? "")
                : own,
            ),
          }
        : {}),
      names: Array.from({ length: plates + more }, (_, each) => {
        const own = plateNameOf(document, each);
        const color = colors.findIndex((_, at) => plateOf(at) === each);
        return color < 0 || (color === 0 && own)
          ? own
          : fill(names.plate, {
              number: color + 1,
              color: colors[color] as string,
            }).slice(0, 40);
      }),
    });
  }
  // The marks and the frame lie around the design and its marks alike on each colour.
  const marks = vinyl.align === "marks" ? markPlaces(design, vinyl.margin) : [];
  const whole =
    marks.length > 0
      ? around([
          design,
          ...marks.map(([x, y]) => ({
            x: x - MARK / 2,
            y: y - MARK / 2,
            width: MARK,
            height: MARK,
          })),
        ])
      : design;
  const made: { color: string; layer: Id; plate: number; ids: Id[] }[] = [];
  colors.forEach((color, at) => {
    const plate = plateOf(at);
    const by = plateLeft(running, plate) - plateLeft(running, first);
    const down = plateTop(running, plate) - plateTop(running, first);
    const layer = newId(running, "layer");
    run({
      type: "add-layer",
      layer: {
        id: layer,
        name: fill(names.layer, { color }),
        visible: true,
        locked: false,
        process: "cut",
        cutMode: "kiss",
        ...(vinyl.iron
          ? { ironOn: "vinyl" as const }
          : { vinyl: true as const }),
        objects: [],
      },
      index: running.layers.length,
    });
    const count = () =>
      (running.layers.find((each) => each.id === layer) as Layer).objects
        .length;
    const own = objects
      .filter((object) => vinylColor(object) === color)
      .map((object) => object.id);
    for (const id of own) {
      run({ type: "move-object", id, layer, index: count() });
    }
    for (const operation of movedBy(running, own, by, down)) {
      run(operation);
    }
    const added: Id[] = [];
    const style = { fill: color, stroke: null, strokeWidth: 0 };
    for (const [x, y] of marks) {
      const id = newId(running, "path");
      run({
        type: "add-object",
        layer,
        index: count(),
        object: {
          id,
          kind: "path",
          name: names.mark,
          transform: [1, 0, 0, 1, tidy(x + by), tidy(y + down)],
          style,
          process: null,
          d: markPath(),
        },
      });
      added.push(id);
    }
    // A frame of its own where no weeding frames the colour.
    if (vinyl.align === "frame" && vinyl.weeding === "none") {
      const id = newId(running, "rect");
      run({
        type: "add-object",
        layer,
        index: count(),
        object: {
          id,
          kind: "rect",
          name: names.frame,
          transform: [
            1,
            0,
            0,
            1,
            tidy(whole.x - vinyl.margin + by),
            tidy(whole.y - vinyl.margin + down),
          ],
          style: { fill: null, stroke: color, strokeWidth: 0.1 },
          process: null,
          width: tidy(whole.width + 2 * vinyl.margin),
          height: tidy(whole.height + 2 * vinyl.margin),
          cornerRadius: 0,
        },
      });
      added.push(id);
    }
    if (vinyl.weeding !== "none") {
      const weeded = weedingEdit(
        running,
        [...own, ...added],
        { margin: vinyl.margin, lines: vinyl.weeding as WeedingLines },
        names.weeding,
        {
          x: whole.x + by,
          y: whole.y + down,
          width: whole.width,
          height: whole.height,
        },
      );
      for (const operation of weeded.operations) {
        run(operation);
      }
      added.push(...weeded.ids);
    }
    made.push({ color, layer, plate, ids: [...own, ...added] });
  });
  // The layers that the design leaves empty go, unless they were empty before.
  for (const layer of document.layers) {
    const now = running.layers.find((each) => each.id === layer.id) as Layer;
    if (layer.objects.length > 0 && now.objects.length === 0) {
      run({ type: "remove-layer", id: layer.id });
    }
  }
  return {
    label: `Cut ${objects.length} object(s) in vinyl of ${colors.length} colour(s)`,
    operations,
    colors: made,
  };
}
