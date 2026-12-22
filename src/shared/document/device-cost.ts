/**
 * The time and the cost of each step of a project on several devices: the laser's time
 * of the X1 as the job's time gives it; the time of the O1, sweep by sweep of its head
 * over the print, and its ink, from the area that colour, white and varnish cover; the
 * time of the C1, line by line at the speed of its blade. xTool Studio reckons the
 * time and the ink of a print in the native program that prepares it (its RIP) and
 * prices the ink by the bottle in its sheet of costs (the extension DT002): what is here
 * is a model of it, with Studio's speed of the head, its run-up and its layer of ink,
 * fitted to what Studio reckoned for prints of the user's O1 in its logs, and with the
 * prices and sizes of bottles that Studio starts with. Plain functions, so that the
 * price of the inspector, the order and the chat reckon the same.
 * docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md
 */
import { DEFAULT_SETTINGS } from "../settings.ts";
import { c1Pace } from "./c1-tools.ts";
import { boxOf } from "./check.ts";
import type { Offsets } from "./device-offset.ts";
import { polylines } from "./dxf.ts";
import { jobTime } from "./job.ts";
import { outlineLength } from "./length.ts";
import { isO1 } from "./machines.ts";
import {
  type Document,
  type DrawObject,
  type Layer,
  layerHolding,
  layoutInputs,
  type Process,
} from "./model.ts";
import { pieceLoops } from "./region.ts";
import { stepDocument } from "./step-job.ts";
import {
  type DeviceStep,
  type InkLayers,
  type PrintInks,
  projectSteps,
} from "./steps.ts";

/** The prices of the inks of the O1 in € a bottle, as xTool Studio's sheet of costs asks them. */
export interface InkPrices {
  /** A bottle of UV colour (one of cyan, magenta, yellow or black), of 125 ml. */
  readonly colorInkPrice: number;
  /** A bottle of rigid white, of 290 ml, which Promptline's prints take. */
  readonly whiteInkPrice: number;
  /** A bottle of flexible white, of 290 ml, for leather and fabric. */
  readonly flexibleWhiteInkPrice: number;
  /** A bottle of varnish, of 125 ml. */
  readonly varnishInkPrice: number;
}

/** What xTool Studio starts the prices of the inks with, in €, as a new installation does. */
export const DEFAULT_INK_PRICES: InkPrices = {
  colorInkPrice: DEFAULT_SETTINGS.colorInkPrice,
  whiteInkPrice: DEFAULT_SETTINGS.whiteInkPrice,
  flexibleWhiteInkPrice: DEFAULT_SETTINGS.flexibleWhiteInkPrice,
  varnishInkPrice: DEFAULT_SETTINGS.varnishInkPrice,
};

/** How much a bottle of each ink holds, in ml, as xTool Studio reckons the cost by it. */
export const BOTTLES = {
  colour: 125,
  white: 290,
  flexible: 290,
  varnish: 125,
} as const;

/**
 * How much ink a layer of the O1 lays on a mm² that it covers, in ml: for a layer of
 * white or of varnish, and for one of colour, whose four inks a picture shares. From
 * xTool Studio's reckoning of a print of 303 × 393 mm in the logs: 0.49 ml of rigid
 * white under 0.12 ml of colour.
 */
export const INK_PER_MM2 = { white: 4.1e-6, colour: 1e-6 } as const;

/** The speed of the O1's head across a sweep, in mm/s, as xTool Studio prints (24 000 mm/min). */
export const HEAD_SPEED = 400;

/** How far the head of the O1 runs on beyond the print at each end of a sweep, in mm. */
export const RUN_UP = 60;

/**
 * How far the O1 moves the print on after each sweep of a layer, in mm: from Studio's
 * reckoning of the same print, which swept 954 s for two layers 393 mm long.
 */
export const SWEEP_STEP = 0.87;

/** What the O1 takes for each print besides its sweeps, in seconds: its axes home and it measures the height. */
export const PRINT_SETUP = 20;

/** The speed of the C1's moves between lines, in mm/s, as xTool Studio starts them (12 000 mm/min). */
export const MOVE_SPEED = 200;

/** The ink of a print in ml, by kind. */
export interface Ink {
  readonly colour: number;
  readonly white: number;
  readonly flexible: number;
  readonly varnish: number;
}

/** What one step takes: its time in seconds, its ink where it prints, and what both cost in €. */
export interface StepCost {
  readonly step: DeviceStep;
  readonly seconds: number;
  readonly ink: Ink | null;
  /** The cost of the time of the machine, and of the ink. */
  readonly time: number;
  readonly inkCost: number;
}

/**
 * The area inside the outlines of an object, in mm², its holes taken away by the rule of
 * even and odd, whichever way each of them turns.
 */
function areaInside(object: DrawObject): number {
  const loops = (polylines(object) ?? []).map((line) => line.points);
  const [a, b, c, d] = object.transform;
  const areaOf = (at: number) => {
    const loop = loops[at] as (typeof loops)[number];
    let twice = 0;
    loop.forEach(([x0, y0], from) => {
      const [x1, y1] = loop[(from + 1) % loop.length] as (typeof loop)[number];
      twice += x0 * y1 - x1 * y0;
    });
    return Math.abs(twice) / 2;
  };
  const inside = pieceLoops(loops).reduce(
    (sum, { outline, holes }) =>
      sum +
      areaOf(outline) -
      holes.reduce((taken, hole) => taken + areaOf(hole), 0),
    0,
  );
  return inside * Math.abs(a * d - b * c);
}

/** The area that an object covers, in mm²: its filled outlines, its frame for a picture, its line by its width for a stroke alone. */
export function coveredArea(object: DrawObject): number {
  if (object.kind === "image") {
    const [a, b, c, d] = object.transform;
    return object.width * object.height * Math.abs(a * d - b * c);
  }
  return object.style.fill === null
    ? (outlineLength(object) ?? 0) * object.style.strokeWidth
    : areaInside(object);
}

/**
 * The ink of a print over objects, in ml: the area they cover times the layers of each
 * ink; of a print of passes, each object's area times its own layers, as much of it as
 * its mask covers (step-prints.ts).
 */
export function printInk(objects: readonly DrawObject[], inks: PrintInks): Ink {
  if (inks.byObject) {
    return passInk(objects, inks, inks.byObject);
  }
  const area = objects.reduce((sum, object) => sum + coveredArea(object), 0);
  const white = area * INK_PER_MM2.white * inks.white;
  return {
    colour: area * INK_PER_MM2.colour * inks.colour,
    white: inks.flexible ? 0 : white,
    flexible: inks.flexible ? white : 0,
    varnish: area * INK_PER_MM2.white * inks.varnish,
  };
}

/** The ink of a print of passes over objects, in ml, each object by its own layers, those of the print where it has none. */
function passInk(
  objects: readonly DrawObject[],
  inks: PrintInks,
  byObject: Readonly<Record<string, InkLayers>>,
): Ink {
  let colour = 0;
  let white = 0;
  let varnish = 0;
  for (const object of objects) {
    const area = coveredArea(object);
    const layers = byObject[object.id] ?? inks;
    colour += area * layers.colour;
    white += area * layers.white;
    varnish += area * layers.varnish;
  }
  return {
    colour: colour * INK_PER_MM2.colour,
    white: inks.flexible ? 0 : white * INK_PER_MM2.white,
    flexible: inks.flexible ? white * INK_PER_MM2.white : 0,
    varnish: varnish * INK_PER_MM2.white,
  };
}

/** What the ink costs in €, by the bottle as xTool Studio prices it. */
export function inkCost(ink: Ink, prices: InkPrices): number {
  return (
    (ink.colour / BOTTLES.colour) * prices.colorInkPrice +
    (ink.white / BOTTLES.white) * prices.whiteInkPrice +
    (ink.flexible / BOTTLES.flexible) * prices.flexibleWhiteInkPrice +
    (ink.varnish / BOTTLES.varnish) * prices.varnishInkPrice
  );
}

/**
 * How long the O1 prints objects, in seconds: each layer of ink a sweep of the head
 * across the box of the print and its run-up for every SWEEP_STEP of its height, and
 * the setup of a print. Nothing to print takes no time.
 */
export function printSeconds(
  objects: readonly DrawObject[],
  inks: PrintInks,
): number {
  const boxes = objects.flatMap((object) => {
    const box = boxOf(object);
    return box ? [box] : [];
  });
  if (boxes.length === 0) {
    return 0;
  }
  const left = Math.min(...boxes.map((box) => box.x));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const top = Math.min(...boxes.map((box) => box.y));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  const layers = inks.colour + inks.white + inks.varnish;
  const sweeps = Math.ceil((bottom - top) / SWEEP_STEP - 1e-9) * layers;
  return PRINT_SETUP + (sweeps * (right - left + 2 * RUN_UP)) / HEAD_SPEED;
}

/** An object that a job makes, the layer that holds it, and the process that it takes. */
interface MadeObject {
  readonly object: DrawObject;
  readonly layer: Layer;
  readonly process: Process;
}

/**
 * How long the C1 takes over objects, in seconds: the lines of each, or those that fill
 * it, at the speed of the tool of its layer and as often as it runs, and the moves
 * between them. What the ink prints takes only the move, as nothing here knows its time.
 */
export function bladeSeconds(made: readonly MadeObject[]): number {
  let seconds = 0;
  let at: readonly [number, number] = [0, 0];
  for (const { object, layer, process } of made) {
    const box = boxOf(object);
    if (!box) {
      continue;
    }
    const middle = [box.x + box.width / 2, box.y + box.height / 2] as const;
    seconds += Math.hypot(middle[0] - at[0], middle[1] - at[1]) / MOVE_SPEED;
    at = middle;
    const pace = c1Pace(layer, process);
    if (pace) {
      const length = pace.spacing
        ? areaInside(object) / pace.spacing
        : (outlineLength(object) ?? 0);
      seconds += (length * pace.passes) / pace.speed;
    }
  }
  return seconds;
}

/** The objects of a job that its machine makes: those of the layers that show, with a process. */
function madeObjects(job: Document): MadeObject[] {
  return job.layers
    .filter((layer) => layer.visible)
    .flatMap((layer) =>
      layer.objects.flatMap((id) => {
        const object = job.objects[id] as DrawObject;
        const process = object.process ?? layer.process;
        return process === "none" ? [] : [{ object, layer, process }];
      }),
    );
}

/** The time and the cost of a step: the O1 by its sweeps and ink, the C1 by its blade, any other by the job's time of a laser. */
export function stepCost(
  document: Document,
  step: DeviceStep,
  hourlyRate: number,
  prices: InkPrices,
  offsets: Offsets = {},
): StepCost {
  const job = stepDocument(document, step, offsets);
  const made = madeObjects(job);
  const objects = made.map(({ object }) => object);
  const inks = step.inks ?? { colour: 1, white: 1, varnish: 0 };
  const ink = isO1(step.device) ? printInk(objects, inks) : null;
  const seconds = isO1(step.device)
    ? printSeconds(objects, inks)
    : step.device === "c1"
      ? bladeSeconds(made)
      : jobTime(job).seconds;
  return {
    step,
    seconds,
    ink,
    time: (seconds / 3600) * hourlyRate,
    inkCost: ink ? inkCost(ink, prices) : 0,
  };
}

/**
 * Whether the time of a drawing is that of its steps rather than of one laser: where
 * the O1 or the C1 makes any of it, whose time no laser's tells.
 */
export function bySteps(document: Document): boolean {
  return projectSteps(document).some(
    (step) => isO1(step.device) || step.device === "c1",
  );
}

/**
 * The cost of each step reckoned last, by the key of the step, with what of the drawing
 * it depends on. The inspector shows the price of each new drawing, and each step's job
 * of a large drawing on several devices took about 150 ms to make anew, though a step
 * of the drawing changes the objects of few steps.
 */
const keptCosts = new Map<
  string,
  { readonly of: readonly unknown[]; readonly cost: StepCost }
>();

/**
 * What the cost of a step depends on: every field of the drawing but its layers and
 * objects; every field of each layer but its objects; the step and those of its plate;
 * its objects, each with the place of the layer that holds it; the helpers, which a job
 * of its plate holds; the rates and the offsets. A step that adds an object to a plate
 * changes the list of its layer, not the jobs of the other plates.
 */
function costInputs(
  document: Document,
  step: DeviceStep,
  steps: readonly DeviceStep[],
  helpers: readonly DrawObject[],
  rates: readonly unknown[],
): unknown[] {
  const { ids, ...about } = step;
  const plate = steps
    .filter((each) => each.plate === step.plate)
    .map((each) => [each.key, each.at, each.device, each.after]);
  const inputs = layoutInputs(document);
  inputs.push(JSON.stringify([about, plate, rates]), ids.length);
  for (const id of ids) {
    inputs.push(id, placeOf(document, id), document.objects[id]);
  }
  inputs.push(helpers.length);
  for (const helper of helpers) {
    inputs.push(helper, placeOf(document, helper.id));
  }
  return inputs;
}

/** The place of the layer that holds an object, counted from the bottom. */
function placeOf(document: Document, id: string): number {
  return document.layers.indexOf(layerHolding(document, id));
}

/** The time and the cost of each step of the drawing, in their order. */
export function stepCosts(
  document: Document,
  hourlyRate: number,
  prices: InkPrices,
  offsets: Offsets = {},
): StepCost[] {
  const steps = projectSteps(document);
  const helpers = Object.values(document.objects).filter(
    (object) =>
      object.helper === true ||
      object.variant === "B" ||
      object.variant === "C",
  );
  const rates = [hourlyRate, prices, offsets];
  const costs = steps.map((step) => {
    const of = costInputs(document, step, steps, helpers, rates);
    const kept = keptCosts.get(step.key);
    const cost =
      kept &&
      kept.of.length === of.length &&
      kept.of.every((input, at) => input === of[at])
        ? kept.cost
        : stepCost(document, step, hourlyRate, prices, offsets);
    keptCosts.set(step.key, { of, cost });
    return { ...cost, step };
  });
  // The steps that are gone are forgotten.
  for (const key of keptCosts.keys()) {
    if (!steps.some((step) => step.key === key)) {
      keptCosts.delete(key);
    }
  }
  return costs;
}
