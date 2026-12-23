/**
 * A kerf test: a comb with a row of slots open at its top, and a tab to push into
 * them, all cut from the material. A cut burns away the kerf, half of it on each side
 * of its line, so the tab comes out narrower than drawn by the kerf and each slot wider
 * by it. Each slot is drawn narrower than the tab by twice the kerf that its engraved
 * number says, so the tab fits the slot of the true kerf tight: wider slots are loose,
 * narrower ones take no tab. The user enters the number of the narrowest slot that
 * the tab still goes into, and it becomes the kerf of the material on the module of the
 * X1 that cut the test, as the spot of each module burns away another width. The comb
 * and the tab are cut on a layer of their own without a kerf, so that no export makes
 * up for it while it is measured. Plain functions, so that the window and the chat make
 * the same test.
 */

import { type Laid, layOut } from "./free-corner.ts";
import type { MaterialTest } from "./material-test.ts";
import { MAX_KERF_SLOTS } from "./material-test.ts";
import {
  DEFAULT_MODULE,
  DEFAULT_MODULES,
  type Laser,
  type LaserModule,
  type Material,
  MODULE_NAMES,
  materialLaser,
  moduleOf,
  type ProcessModules,
} from "./materials.ts";
import {
  DEFAULT_STYLE,
  type Document,
  DocumentError,
  type DocumentMaterial,
  type Id,
  MAX_KERF,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import { running } from "./running.ts";
import {
  LABEL_LASER,
  labelNumber,
  measuredWords,
  type Outline,
} from "./test-grid.ts";

/** What a kerf test tries: the kerf of each slot, the tab, how deep the slots go, and where it lies. */
export interface KerfTest {
  /** The kerf in mm that each slot stands for, from the smallest, whose slot is the widest. */
  readonly kerfs: readonly number[];
  /** The width of the tab in mm; each slot is narrower than it by twice its kerf. */
  readonly tab?: number;
  /** How deep the slots go into the comb, in mm. */
  readonly depth?: number;
  /** Where its top left corner lies, in mm; where there is room for it unless said. */
  readonly x?: number;
  readonly y?: number;
  /** The words on the comb under the numbers, such as the material and the unit. */
  readonly title?: string;
  /** The material of the library that it tests, whose kerf the slot that fits becomes. */
  readonly material?: DocumentMaterial;
  /** What the laser does where it cuts the comb and the tab: the material's values for a cut. */
  readonly laser?: Laser;
  /** The module of the X1 that cuts it, where that isn't the one of the settings. */
  readonly module?: LaserModule;
  /** What the laser does on the numbers: a light engraving unless said. */
  readonly labelLaser?: Laser;
  /** The mark between the whole and the fraction of the numbers, a point unless said. */
  readonly decimal?: "." | ",";
}

/** The kerfs that a kerf test tries unless said: 0.05 to 0.35 mm, a step of 0.05 mm apart. */
export const KERF_RANGE = { from: 0.05, to: 0.35, step: 0.05 } as const;

/** The tab and the depth of the slots unless said, in mm. */
export const KERF_TAB = 6;
export const KERF_DEPTH = 10;

/** The narrowest slot that a kerf test cuts, in mm. */
export const MIN_SLOT = 1;

/**
 * The kerfs from one to another a step apart, each rounded to a thousandth of a mm;
 * why not where the step isn't above 0, the range runs backwards or beyond the widest
 * kerf, or it makes more slots than a test has.
 */
export function kerfSteps(
  from: number,
  to: number,
  step: number,
): number[] | string {
  if (!(step > 0 && from >= 0 && to >= from && to <= MAX_KERF)) {
    return `The kerfs run from 0 to at most ${MAX_KERF} mm, the step above 0.`;
  }
  const count = Math.floor((to - from) / step + 1e-9) + 1;
  if (count > MAX_KERF_SLOTS) {
    return `A kerf test has at most ${MAX_KERF_SLOTS} slots.`;
  }
  return Array.from(
    { length: count },
    (_, at) => Math.round((from + at * step) * 1000) / 1000,
  );
}

/** What a kerf test asks for: of which material, the range of its kerfs, its tab and its slots. */
export interface KerfRequest {
  /** The material of the library, whose values to cut the comb takes. */
  readonly material?: Material | null | undefined;
  /** The language of the title, the material's name in it. */
  readonly locale?: "en" | "de" | undefined;
  readonly from?: number | undefined;
  readonly to?: number | undefined;
  readonly step?: number | undefined;
  readonly tab?: number | undefined;
  readonly depth?: number | undefined;
  readonly x?: number | undefined;
  readonly y?: number | undefined;
  /** The module of the X1 to cut it with, whose kerf it tells; that of the settings unless given. */
  readonly module?: LaserModule | undefined;
  /** The modules that run the layers of the drawing, as the settings choose them. */
  readonly modules?: ProcessModules | undefined;
  /** The words for the numbers, such as "Kerf (mm)", which the title ends with. */
  readonly unit?: string | undefined;
  readonly decimal?: "." | "," | undefined;
}

/**
 * The kerf test of a material: the kerfs of the range, 0.05 to 0.35 mm unless given,
 * cut with the material's values for the module, none where Promptline knows none for
 * it, under the material's name, the module's where it isn't the CO2, and the words for
 * the numbers; why not where the range is wrong or the material isn't cut.
 */
export function materialKerfTest(request: KerfRequest): KerfTest | string {
  const { material, locale = "en", modules = DEFAULT_MODULES } = request;
  const module = request.module ?? modules.cut;
  if (material && !material.laser.cut) {
    return `${material.name.en} has no values to cut, so it has no kerf to test.`;
  }
  const laser = material ? materialLaser(material, "cut", module) : undefined;
  const kerfs = kerfSteps(
    request.from ?? KERF_RANGE.from,
    request.to ?? KERF_RANGE.to,
    request.step ?? KERF_RANGE.step,
  );
  if (typeof kerfs === "string") {
    return kerfs;
  }
  const title = [
    material?.name[locale],
    module === DEFAULT_MODULE ? null : MODULE_NAMES[module],
    request.unit ?? "Kerf (mm)",
  ]
    .filter(Boolean)
    .join(" · ");
  const label = material
    ? materialLaser(material, "engrave-vector", modules.engrave)
    : undefined;
  return {
    kerfs,
    title,
    ...(request.tab === undefined ? {} : { tab: request.tab }),
    ...(request.depth === undefined ? {} : { depth: request.depth }),
    ...(request.x === undefined ? {} : { x: request.x }),
    ...(request.y === undefined ? {} : { y: request.y }),
    ...(request.decimal ? { decimal: request.decimal } : {}),
    ...(material
      ? { material: { id: material.id, name: material.name[locale] } }
      : {}),
    ...(laser ? { laser } : {}),
    ...(module === modules.cut ? {} : { module }),
    ...(label ? { labelLaser: label } : {}),
  };
}

/**
 * The module of the X1 that cuts a kerf test, whose kerf its slots tell: that of the
 * layer of its comb, else that of the settings, as for a test of an older Promptline.
 */
export function kerfTestModule(
  document: Document,
  group: Id,
  modules: ProcessModules,
): LaserModule {
  const layer = document.layers.find(
    (each) =>
      each.process === "cut" &&
      each.objects.some((id) => document.objects[id]?.group === group),
  );
  return moduleOf(layer ?? { process: "cut" }, modules);
}

/** A number of path data, to a ten-thousandth of a mm. */
const n = (value: number) => String(Math.round(value * 10_000) / 10_000 + 0);

/** The step that adds a kerf test, its group, its comb and its tab. */
interface KerfTestEdit {
  readonly label: string;
  readonly operations: Operation[];
  readonly group: Id;
  readonly comb: Id;
  readonly tab: Id;
}

/**
 * The step that adds a kerf test where it says, else where the plate shown, counted from
 * 0, has room for it (free-corner.ts): the comb and the tab on a new layer to cut without
 * a kerf, the numbers and the title on a layer to engrave, as one group that keeps the
 * kerf of each slot.
 */
export function kerfTestEdit(
  document: Document,
  test: KerfTest,
  outline: Outline,
  shown = 0,
): KerfTestEdit & Laid {
  return layOut(document, test, shown, (x, y) =>
    combAt(document, test, outline, x, y),
  );
}

/** The step that adds a kerf test whose top left corner lies at a place, in mm. */
function combAt(
  document: Document,
  test: KerfTest,
  outline: Outline,
  x0: number,
  y0: number,
): KerfTestEdit {
  const { kerfs } = test;
  const tab = test.tab ?? KERF_TAB;
  const depth = test.depth ?? KERF_DEPTH;
  if (kerfs.length === 0 || kerfs.length > MAX_KERF_SLOTS) {
    throw new DocumentError(
      `A kerf test has 1 to ${MAX_KERF_SLOTS} slots, one for each kerf.`,
    );
  }
  if (kerfs.some((kerf) => !(kerf >= 0 && kerf <= MAX_KERF))) {
    throw new DocumentError(`Each kerf is 0 to ${MAX_KERF} mm.`);
  }
  const widest = Math.max(...kerfs);
  if (!(tab - 2 * widest >= MIN_SLOT) || !(tab <= 50)) {
    throw new DocumentError(
      `The tab is at most 50 mm and wider than twice the largest kerf and ${MIN_SLOT} mm, so that each slot is ${MIN_SLOT} mm at least.`,
    );
  }
  if (!(depth >= 3 && depth <= 50)) {
    throw new DocumentError("The slots go 3 to 50 mm deep.");
  }
  const step = running(document);
  const material = test.material;
  const kept: MaterialTest = {
    kind: "kerf",
    ...(material ? { material } : {}),
    kerfs,
  };
  const group = step.newId("group");
  step.run({
    type: "add-group",
    group: { id: group, name: test.title?.trim() || "Kerf test", test: kept },
  });
  // The cut without a kerf, so that the export cuts the slots as drawn.
  const cuts = step.newId("layer");
  step.run({
    type: "add-layer",
    layer: {
      id: cuts,
      name: "Kerf test",
      visible: true,
      locked: false,
      process: "cut",
      ...(test.laser ? { laser: test.laser } : {}),
      ...(test.module ? { module: test.module } : {}),
      objects: [],
    },
    index: step.layers().length,
  });
  const labels = step.newId("layer");
  step.run({
    type: "add-layer",
    layer: {
      id: labels,
      name: "Test labels",
      visible: true,
      locked: false,
      process: "engrave-vector",
      laser: test.labelLaser ?? LABEL_LASER,
      objects: [],
    },
    index: step.layers().length,
  });
  // The numbers decide how far apart the slots are, so that each fits under its slot.
  const SIZE = 3;
  const numbers = kerfs.map((kerf) =>
    measuredWords(outline, labelNumber(kerf, test.decimal), SIZE),
  );
  const pitch = Math.max(
    tab + 4,
    ...numbers.map((each) => (each ? each.box.width + 2 : 0)),
  );
  const EDGE = 3;
  const width = 2 * EDGE + kerfs.length * pitch;
  const middle = (at: number) => x0 + EDGE + pitch * (at + 0.5);
  const tallest = Math.max(0, ...numbers.map((each) => each?.box.height ?? 0));
  const numbersTop = y0 + depth + 2;
  let bottom = numbersTop + tallest;
  let written = 0;
  const place = (
    words: string,
    measure: NonNullable<ReturnType<typeof measuredWords>>,
    transform: readonly [number, number, number, number, number, number],
  ) => {
    written += 1;
    step.run({
      type: "add-object",
      layer: labels,
      index: written - 1,
      object: {
        id: step.newId("path"),
        kind: "path",
        name: words,
        transform,
        style: { fill: "#000000", stroke: null, strokeWidth: 0 },
        process: null,
        group,
        d: measure.d,
      },
    });
  };
  kerfs.forEach((kerf, at) => {
    const measure = numbers[at];
    if (measure) {
      const { box } = measure;
      place(labelNumber(kerf, test.decimal), measure, [
        1,
        0,
        0,
        1,
        middle(at) - box.width / 2 - box.x,
        numbersTop - box.y,
      ]);
    }
  });
  // The title under the numbers, smaller where it is wider than the comb.
  const title = test.title?.trim();
  const words = title ? measuredWords(outline, title, SIZE + 0.5) : null;
  if (title && words) {
    const room = width - 2 * EDGE;
    const scale = Math.min(1, room / words.box.width);
    const top = bottom + 2;
    place(title, words, [
      scale,
      0,
      0,
      scale,
      x0 + width / 2 - (words.box.width / 2 + words.box.x) * scale,
      top - words.box.y * scale,
    ]);
    bottom = top + words.box.height * scale;
  }
  const height = Math.max(bottom + EDGE, y0 + depth + 8) - y0;
  // The comb: open slots along its top, each narrower than the tab by twice its kerf.
  const points: [number, number][] = [[0, 0]];
  kerfs.forEach((kerf, at) => {
    const slot = tab - 2 * kerf;
    const centre = middle(at) - x0;
    points.push(
      [centre - slot / 2, 0],
      [centre - slot / 2, depth],
      [centre + slot / 2, depth],
      [centre + slot / 2, 0],
    );
  });
  points.push([width, 0], [width, height], [0, height]);
  const comb = step.newId("path");
  step.run({
    type: "add-object",
    layer: cuts,
    index: 0,
    object: {
      id: comb,
      kind: "path",
      name: "Kerf comb",
      transform: [1, 0, 0, 1, x0, y0],
      style: { ...DEFAULT_STYLE, fill: null },
      process: null,
      group,
      d: `${points.map(([x, y], at) => `${at === 0 ? "M" : "L"}${n(x)} ${n(y)}`).join(" ")} Z`,
    },
  });
  // The tab, as wide as drawn, beside the comb.
  const piece = step.newId("rect");
  step.run({
    type: "add-object",
    layer: cuts,
    index: 1,
    object: {
      id: piece,
      kind: "rect",
      name: "Tab",
      transform: [1, 0, 0, 1, x0 + width + 5, y0],
      style: { ...DEFAULT_STYLE, fill: null },
      process: null,
      group,
      width: tab,
      height: depth + 8,
      cornerRadius: 0,
    },
  });
  return {
    label: `Add a kerf test of ${kerfs.length} slots`,
    operations: step.operations,
    group,
    comb,
    tab: piece,
  };
}
