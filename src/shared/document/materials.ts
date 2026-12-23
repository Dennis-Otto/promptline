/**
 * The materials of the laser, and what the laser does with each: for each process
 * the power in percent, the speed in mm/s and how often it runs. A layer keeps the
 * values that it is set to; the export to xTool Studio gives them its objects. The
 * values here are where a material starts on the X1 of 55 W of CO2, as xTool's own
 * charts and the community take them: a test grid of the material tells the best.
 * A material to cut also names the kerf, the width that the laser burns away, which
 * its layers to cut take, so that the export makes up for it and joints fit; the comb
 * of the kerf test tells the exact one, for the module of the X1 that cut it: the spot
 * of the diode isn't that of the CO2, and neither burns away what the other does.
 */

import type { Surface } from "../camera/recognise.ts";
import {
  type Document,
  DocumentError,
  type Id,
  type Layer,
  type Process,
} from "./model.ts";
import type { Operation } from "./operations.ts";

/**
 * The laser modules of the X1, as xTool Studio names them in its projects: the 55 W of
 * CO2 that it has always, the diode of 20 W (blue), the fiber of 30 W, the UV of 5 W
 * and the MOPA of 60 W (both red).
 */
export const LASER_MODULES = [
  "55@co2",
  "20@blue",
  "30@red",
  "5@uv",
  "60@red",
] as const;
export type LaserModule = (typeof LASER_MODULES)[number];

/** The module of the X1 where nothing says another: its CO2 of 55 W. */
export const DEFAULT_MODULE: LaserModule = "55@co2";

/** The names of the modules, the same in each language. */
export const MODULE_NAMES: Readonly<Record<LaserModule, string>> = {
  "55@co2": "CO₂ 55 W",
  "20@blue": "Diode 20 W",
  "30@red": "Fiber 30 W",
  "5@uv": "UV 5 W",
  "60@red": "MOPA 60 W",
};

/** The kinds of work that the settings choose a module for: to cut, to score, to engrave. */
export const MODULE_KINDS = ["cut", "score", "engrave"] as const;
export type ModuleKind = (typeof MODULE_KINDS)[number];

/** The module of each kind of work, as the settings choose it. */
export type ProcessModules = Readonly<Record<ModuleKind, LaserModule>>;

export const DEFAULT_MODULES: ProcessModules = {
  cut: DEFAULT_MODULE,
  score: DEFAULT_MODULE,
  engrave: DEFAULT_MODULE,
};

/** The kind of work of a process that a module does, or null for one that no laser does. */
export function moduleKind(process: Process): ModuleKind | null {
  return process === "cut" || process === "score"
    ? process
    : process === "engrave-vector" || process === "engrave-raster"
      ? "engrave"
      : null;
}

/** The module that runs a layer: its own, else the one of the settings for its process. */
export function moduleOf(
  layer: {
    readonly process: Process;
    readonly module?: LaserModule | undefined;
  },
  modules: ProcessModules,
): LaserModule {
  const kind = moduleKind(layer.process);
  return layer.module ?? (kind ? modules[kind] : DEFAULT_MODULE);
}

/**
 * What the laser does on an object of a layer: the values of the layer, but none where the
 * object has a process of its own for other work, as a line that cuts on a layer that
 * engraves: burnt with the power of a cut, an engraving chars, or catches fire.
 */
export function laserOn(
  layer: { readonly process: Process; readonly laser?: Laser | undefined },
  process: Process,
): Laser | undefined {
  return moduleKind(process) === moduleKind(layer.process)
    ? layer.laser
    : undefined;
}

/** Whether a value is a module of the X1. */
export function isModule(value: unknown): value is LaserModule {
  return LASER_MODULES.includes(value as LaserModule);
}

/**
 * How the galvo of the X1 guides a module other than the CO2 where it engraves, xTool
 * Studio's *Strahlausgabe*: "swing", its *Schwingende Ausgabe*, the mirrors swinging
 * for quick small patterns, or "vertical", its *Vertikale Ausgabe*, the beam straight
 * down for large areas.
 */
export const BEAMS = ["swing", "vertical"] as const;
export type Beam = (typeof BEAMS)[number];

/**
 * What the laser does on a layer: its power, its speed and how often it runs, and
 * where it engraves on the X1 what xTool Studio asks of that: the lines per cm, and of
 * a picture on another module than the CO2 its dots, how many to the inch and how long
 * the laser rests on each, and the beam of the galvo.
 */
export interface Laser {
  /** The power in percent, from 1 to 100. */
  readonly power: number;
  /** The speed in mm/s, from 0.1 to 1000. */
  readonly speed: number;
  /** How often the laser runs over it, from 1 to 50. */
  readonly passes: number;
  /** The lines per cm of an engraving, xTool Studio's *Linien pro cm*, from 1 to 800. */
  readonly lines?: number | undefined;
  /** The dots per inch of a picture, from 1 to 1270. */
  readonly dpi?: number | undefined;
  /** How long the laser rests on each dot of a picture, in µs, from 40 to 3000. */
  readonly dot?: number | undefined;
  /** How the galvo guides the beam where it engraves. */
  readonly beam?: Beam | undefined;
}

/** A value of a laser, as the layers panel and xTool Studio's own panel show them. */
export type LaserField =
  "power" | "speed" | "passes" | "lines" | "dpi" | "dot" | "beam";

/**
 * The values that the X1 takes for a process on a module, as xTool Studio's own panel
 * shows them. A picture on the diode, the fiber, the UV or the MOPA goes by its dots,
 * how long the laser rests on each and how many to the inch, where the galvo swings;
 * by its speed and lines per cm where the diode shines straight down, as the CO2
 * engraves every picture. An area goes by speed and lines per cm on every module.
 * The beam is the diode's choice for pictures, and every module's but the CO2's for
 * areas.
 */
export function laserFields(
  process: Process,
  module: LaserModule,
  beam?: Beam,
): readonly LaserField[] {
  const co2 = module === DEFAULT_MODULE;
  if (process === "engrave-raster") {
    const diode = module === "20@blue";
    const dots = !co2 && !(diode && beam === "vertical");
    return [
      ...(diode ? (["beam"] as const) : []),
      "power",
      ...(dots ? (["dot", "dpi"] as const) : (["speed", "lines"] as const)),
      "passes",
    ];
  }
  if (process === "engrave-vector") {
    return [
      ...(co2 ? [] : (["beam"] as const)),
      "power",
      "speed",
      "lines",
      "passes",
    ];
  }
  return ["power", "speed", "passes"];
}

const LASER_KEYS = [
  "power",
  "speed",
  "passes",
  "lines",
  "dpi",
  "dot",
  "beam",
] as const;

/** The values of a laser alone, without any other key or one left undefined. */
export function laserOnly(
  laser: {
    readonly [Key in keyof Laser]?: Laser[Key] | undefined;
  },
): Laser {
  return Object.fromEntries(
    LASER_KEYS.flatMap((key) =>
      laser[key] === undefined ? [] : [[key, laser[key]]],
    ),
  ) as unknown as Laser;
}

/** A key of the values of a laser, the same for the same values; empty for none. */
export function laserKey(laser: Laser | undefined): string {
  return laser ? LASER_KEYS.map((key) => laser[key] ?? "").join(" ") : "";
}

/** Why the values of a laser are wrong, or null where they are right. */
export function laserProblem(raw: unknown): string | null {
  const laser = (raw ?? {}) as Record<string, unknown>;
  const within = (value: unknown, low: number, high: number) =>
    typeof value === "number" && value >= low && value <= high;
  if (!within(laser.power, 1, 100)) {
    return "its power is 1 to 100 %";
  }
  if (!within(laser.speed, 0.1, 1000)) {
    return "its speed is 0.1 to 1000 mm/s";
  }
  if (!(Number.isInteger(laser.passes) && within(laser.passes, 1, 50))) {
    return "it runs 1 to 50 times";
  }
  const whole = (value: unknown, low: number, high: number) =>
    value === undefined ||
    (Number.isInteger(value) && within(value, low, high));
  if (!whole(laser.lines, 1, 800)) {
    return "its lines are 1 to 800 per cm";
  }
  if (!whole(laser.dpi, 1, 1270)) {
    return "its dots are 1 to 1270 per inch";
  }
  if (!whole(laser.dot, 40, 3000)) {
    return "it rests 40 to 3000 µs on a dot";
  }
  if (
    laser.beam !== undefined &&
    !(BEAMS as readonly unknown[]).includes(laser.beam)
  ) {
    return "its beam swings or shines straight down";
  }
  return null;
}

/**
 * A preset of the user's for a process of a material, besides its standard values,
 * such as "Dark" for an engraving that burns deeper: its name and what the laser does,
 * and for a cut the kerf where it has one of its own.
 */
export interface Preset {
  readonly id: string;
  readonly name: string;
  readonly laser: Laser;
  /**
   * The module of the X1 whose values they are, as a cut of the diode of 20 W at full
   * power would burn with the CO2 of 55 W; none for one of an older Promptline, which
   * didn't keep it.
   */
  readonly module?: LaserModule;
  readonly kerf?: number;
}

/**
 * An example photo of a material, which the recognition of a photo of the bed compares
 * with: how the material looks on it, as the recognition measures it, where it came
 * from, a small picture of it for the user, and when it was kept.
 */
export interface Sample {
  readonly id: string;
  readonly surface: Surface;
  /**
   * A photo of the bed, under the fill light at a known scale, or a picture file, of
   * another light and no known scale, whose texture tells nothing.
   */
  readonly source: "bed" | "file";
  /** A small picture of it, as a data URL of JPEG or PNG. */
  readonly thumbnail: string;
  /** When it was kept, as an ISO time. */
  readonly taken: string;
}

/**
 * What the user pays for a material, in the currency of the quote: a sheet of its size
 * in mm, a m², or a piece, such as a blank of slate or a tumbler bought one at a time.
 */
export type MaterialPrice =
  | {
      readonly per: "sheet";
      readonly amount: number;
      readonly width: number;
      readonly height: number;
    }
  | { readonly per: "m2"; readonly amount: number }
  | { readonly per: "piece"; readonly amount: number };

/** How a material can be priced, as the library and the quote name it. */
export const PRICE_UNITS = ["sheet", "m2", "piece"] as const;

/** A material with its name in each language and what the laser does on it. */
export interface Material {
  readonly id: string;
  readonly name: { readonly en: string; readonly de: string };
  /** The thickness in mm, which the parameter thickness of a box can take. */
  readonly thickness: number;
  /** The standard values of each process that the material has, for the CO2 of 55 W. */
  readonly laser: Partial<Record<Process, Laser>>;
  /** The standard values of each process for the other modules, where it has them. */
  readonly modules?: Partial<
    Record<LaserModule, Partial<Record<Process, Laser>>>
  >;
  /** The width in mm that the laser burns away where it cuts; none for one it doesn't cut. */
  readonly kerf?: number;
  /**
   * Whether the user measured the kerf, by the slot of a kerf test that fits or by a
   * kerf of their own typed in, so that it is no longer an estimate; none for a kerf
   * that is only estimated, as Promptline brings its materials.
   */
  readonly kerfMeasured?: true;
  /**
   * The kerf that the user measured for a module, in mm, 0 where its cut is too fine to
   * make up for; `kerf` counts for each module without one here, as it did for all of
   * them before each could have its own.
   */
  readonly kerfs?: Partial<Record<LaserModule, number>>;
  /** The user's own presets of each process, besides the standard values. */
  readonly presets?: Partial<Record<Process, readonly Preset[]>>;
  /** The user's example photos of it, which the recognition of a photo compares with. */
  readonly samples?: readonly Sample[];
  /** What the user pays for it, which the quote of a job reckons with; none until the user gives it. */
  readonly price?: MaterialPrice;
}

const at = (power: number, speed: number, passes = 1): Laser => ({
  power,
  speed,
  passes,
});

/**
 * Where a soft plywood of 3 mm starts on the X1's diode of 20 W, as xTool's own project
 * of the X1 (Tutorial-X1-Box-Blue) has it for basswood plywood: a line at 70 % and
 * 120 mm/s, an area at 55 % and 550 mm/s with 140 lines per cm, a cut at full power and
 * 20 mm/s three times. A picture takes the values of the area with the beam straight
 * down, which xTool Studio engraves by speed and lines as it does an area; the project
 * has no picture. xTool keeps the values of its other materials for the diode behind a
 * login, so the others have none here: their layers keep their values, which a test
 * grid checks.
 */
const DIODE_PLY_3 = {
  "20@blue": {
    cut: at(100, 20, 3),
    score: at(70, 120),
    "engrave-vector": { ...at(55, 550), lines: 140 },
    "engrave-raster": { ...at(55, 550), lines: 140, beam: "vertical" },
  },
} as const;

/** The materials that Promptline knows, for the X1 of 55 W of CO2, and for its diode where known. */
export const MATERIALS: readonly Material[] = [
  {
    id: "plywood-3",
    name: { en: "Birch plywood 3 mm", de: "Birkensperrholz 3 mm" },
    thickness: 3,
    kerf: 0.15,
    laser: {
      cut: at(60, 12),
      score: at(15, 150),
      "engrave-vector": at(20, 300),
      "engrave-raster": at(25, 350),
    },
    modules: DIODE_PLY_3,
  },
  {
    id: "plywood-6",
    name: { en: "Birch plywood 6 mm", de: "Birkensperrholz 6 mm" },
    thickness: 6,
    kerf: 0.2,
    laser: {
      cut: at(85, 6),
      score: at(18, 150),
      "engrave-vector": at(22, 300),
      "engrave-raster": at(28, 350),
    },
  },
  // Poplar is lighter and softer than birch: it cuts faster and darkens sooner.
  {
    id: "poplar-3",
    name: { en: "Poplar plywood 3 mm", de: "Pappelsperrholz 3 mm" },
    thickness: 3,
    kerf: 0.15,
    laser: {
      cut: at(55, 15),
      score: at(12, 160),
      "engrave-vector": at(18, 320),
      "engrave-raster": at(22, 380),
    },
    modules: DIODE_PLY_3,
  },
  {
    id: "poplar-4",
    name: { en: "Poplar plywood 4 mm", de: "Pappelsperrholz 4 mm" },
    thickness: 4,
    kerf: 0.17,
    laser: {
      cut: at(65, 11),
      score: at(13, 160),
      "engrave-vector": at(19, 320),
      "engrave-raster": at(23, 380),
    },
  },
  {
    id: "poplar-6",
    name: { en: "Poplar plywood 6 mm", de: "Pappelsperrholz 6 mm" },
    thickness: 6,
    kerf: 0.2,
    laser: {
      cut: at(80, 7),
      score: at(15, 160),
      "engrave-vector": at(20, 320),
      "engrave-raster": at(25, 380),
    },
  },
  // Walnut plywood is harder than birch and darkens sooner, so it engraves with less.
  {
    id: "walnut-3",
    name: { en: "Walnut plywood 3 mm", de: "Nussbaumsperrholz 3 mm" },
    thickness: 3,
    kerf: 0.15,
    laser: {
      cut: at(65, 10),
      score: at(14, 150),
      "engrave-vector": at(17, 300),
      "engrave-raster": at(21, 350),
    },
  },
  {
    id: "mdf-3",
    name: { en: "MDF 3 mm", de: "MDF 3 mm" },
    thickness: 3,
    kerf: 0.15,
    laser: {
      cut: at(70, 10),
      score: at(15, 150),
      "engrave-vector": at(22, 300),
      "engrave-raster": at(28, 350),
    },
  },
  {
    id: "acrylic-3",
    name: { en: "Cast acrylic 3 mm", de: "Acrylglas gegossen 3 mm" },
    thickness: 3,
    kerf: 0.15,
    laser: {
      cut: at(75, 8),
      score: at(12, 200),
      "engrave-vector": at(18, 350),
      "engrave-raster": at(20, 400),
    },
  },
  {
    id: "leather-2",
    name: { en: "Leather 2 mm", de: "Leder 2 mm" },
    thickness: 2,
    kerf: 0.15,
    laser: {
      cut: at(40, 20),
      score: at(10, 200),
      "engrave-vector": at(12, 300),
      "engrave-raster": at(15, 350),
    },
  },
  {
    id: "card-1",
    name: { en: "Card 1 mm", de: "Karton 1 mm" },
    thickness: 1,
    kerf: 0.1,
    laser: {
      cut: at(25, 40),
      score: at(8, 250),
      "engrave-vector": at(10, 400),
      "engrave-raster": at(12, 400),
    },
  },
  {
    id: "anodised-aluminium",
    name: { en: "Anodised aluminium", de: "Eloxiertes Aluminium" },
    thickness: 1,
    laser: {
      "engrave-vector": at(40, 250),
      "engrave-raster": at(45, 300),
    },
  },
  {
    id: "slate",
    name: { en: "Slate", de: "Schiefer" },
    thickness: 5,
    laser: {
      "engrave-vector": at(35, 250),
      "engrave-raster": at(40, 300),
    },
  },
];

/**
 * The modules of the X1 that xTool Studio offers no values of a material's kind for,
 * by the id of Promptline's material. The source is xTool Studio's own extension of
 * the X1 (@xtool/xcs-ext-js001 0.2.42, as xTool Studio 1.11.9 installs it): its
 * smartRecommend leaves out per module the kinds of material that it recommends no
 * values for (excludedCategories), PLYWOOD and HARDWOOD for the fiber of 30 W and the
 * MOPA of 60 W, ACRYLIC for the diode of 20 W, the fiber and the MOPA. Its cache of
 * xTool's material library says the same of 3 mm poplar (2390) and 6 mm basswood
 * plywood (77): the diode, the CO2 and the UV, not the fiber nor the MOPA. A kind that
 * it names for no module, such as leather, stays out, as do materials whose kind
 * Promptline doesn't know for sure, such as MDF, slate and anodised aluminium.
 *
 * xTool keeps the values themselves behind its login, and no source that Promptline
 * may read has them for the diode, the fiber or the MOPA on poplar of 4 or 6 mm, birch
 * plywood of 6 mm, slate or anodised aluminium: those stay out of MATERIALS, never
 * guessed, so that a layer keeps its values and a test grid finds them.
 */
const WOOD_UNSUITED: readonly LaserModule[] = ["30@red", "60@red"];
export const UNSUITED_MODULES: Readonly<
  Record<string, readonly LaserModule[]>
> = {
  "plywood-3": WOOD_UNSUITED,
  "plywood-6": WOOD_UNSUITED,
  "poplar-3": WOOD_UNSUITED,
  "poplar-4": WOOD_UNSUITED,
  "poplar-6": WOOD_UNSUITED,
  "walnut-3": WOOD_UNSUITED,
  "acrylic-3": ["20@blue", "30@red", "60@red"],
};

/** Whether xTool Studio recommends no values of a material's kind for a module (UNSUITED_MODULES). */
export function unsuitedModule(
  material: Material,
  module: LaserModule,
): boolean {
  return UNSUITED_MODULES[material.id]?.includes(module) ?? false;
}

/** The standard values of a material for a process on a module; none where it has none. */
export function materialLaser(
  material: Material,
  process: Process,
  module: LaserModule,
): Laser | undefined {
  return module === DEFAULT_MODULE
    ? material.laser[process]
    : material.modules?.[module]?.[process];
}

/** The kerf of a material where a module cuts it: its own, else the one of the material; none to make up for as undefined. */
export function materialKerf(
  material: Pick<Material, "kerf" | "kerfs">,
  module: LaserModule,
): number | undefined {
  return (material.kerfs?.[module] ?? material.kerf) || undefined;
}

/** Whether the user measured the kerf of a material for a module, or for every module. */
export function kerfMeasuredOn(
  material: Material,
  module: LaserModule,
): boolean {
  return (
    material.kerfs?.[module] !== undefined || material.kerfMeasured === true
  );
}

/**
 * The kerf that a new part of a material starts with where a module cuts it, such as a
 * box: 0 where the user measured none, undefined where nobody knows it.
 */
export function kerfToStart(
  material: Material,
  module: LaserModule,
): number | undefined {
  return (
    materialKerf(material, module) ??
    (kerfMeasuredOn(material, module) ? 0 : undefined)
  );
}

/**
 * The material with a kerf that the user measured, 0 for none to make up for: for one
 * module, whose own it is then, null taking its own away again; or without a module for
 * every one that has none of its own.
 */
export function withMaterialKerf(
  material: Material,
  kerf: number | null,
  module?: LaserModule,
): Material {
  if (module === undefined) {
    const { kerf: _before, kerfMeasured: _measured, ...rest } = material;
    return kerf === null
      ? rest
      : { ...rest, ...(kerf > 0 ? { kerf } : {}), kerfMeasured: true };
  }
  const { kerfs: before, ...rest } = material;
  const { [module]: _own, ...others } = before ?? {};
  const kerfs = kerf === null ? others : { ...others, [module]: kerf };
  return Object.keys(kerfs).length > 0 ? { ...rest, kerfs } : rest;
}

/**
 * What the kerf of a layer to cut becomes once another module runs it: the material's for
 * that module where it was measured for it, or where the layer had one of the material's;
 * a kerf that the user gave the layer stays. As an object, empty where the layer keeps its
 * own.
 */
export function kerfOnModule(
  material: Material,
  layer: Pick<Layer, "process" | "kerf">,
  module: LaserModule,
): { readonly kerf?: number | undefined } {
  const of = [material.kerf, ...Object.values(material.kerfs ?? {})];
  const kerf = materialKerf(material, module);
  return layer.process === "cut" &&
    layer.kerf !== kerf &&
    (material.kerfs?.[module] !== undefined ||
      of.some((each) => (each || undefined) === layer.kerf))
    ? { kerf }
    : {};
}

/** What a layer is of that keeps values of its own: a grid of values, a kerf test, or an inlay. */
type Own = "grid" | "kerf" | "inlay";

/**
 * The layers that keep values of their own, whatever the drawing is made of: those of a
 * grid, each cell of which tries another power and speed; of a kerf test, whose comb
 * tells the kerf only where nothing makes up for one; and of an inlay, of two materials.
 */
export function ownLayers(document: Document): ReadonlyMap<Id, Own> {
  const own = new Map<Id, Own>();
  for (const layer of document.layers) {
    for (const id of layer.objects) {
      const group = document.groups?.[document.objects[id]?.group ?? ""];
      if (group?.test || group?.inlay) {
        own.set(layer.id, group.test?.kind ?? "inlay");
        break;
      }
    }
  }
  return own;
}

/** Whether a layer keeps its power and its speed as the drawing's material or a module is chosen. */
export function keepsLaser(own: Own | undefined, layer: Layer): boolean {
  return own === "inlay" || (own === "grid" && layer.laser !== undefined);
}

/**
 * The step that sets the laser of each layer for a material, by the process of the
 * layer and the module that runs it, and the kerf of each layer to cut; a layer whose
 * process the material has no values for on its module keeps its own. The document keeps which material it is, by its id and its
 * name, so that the layers offer its presets.
 */
export function materialEdit(
  document: Document,
  material: Material,
  locale: "en" | "de" = "en",
  modules: ProcessModules = DEFAULT_MODULES,
): { label: string; operations: Operation[] } {
  const made = chooseMaterialEdit(document, material, locale, modules);
  if (made.layers.length === 0) {
    throw new DocumentError(
      `${material.name[locale]} has no values for the processes of the layers.`,
    );
  }
  return { label: made.label, operations: made.operations };
}

/**
 * The step that makes a material the drawing's, as every picker of the window and the
 * chat's set_material choose it: the laser and the kerf of each layer whose process it
 * has values for, as materialEdit sets them, and the material that the drawing keeps.
 * The layers of a grid and of an inlay keep theirs (ownLayers), or every cell of the grid
 * would be lasered alike, and those of a kerf test take no kerf, which they measure.
 * Where no layer has such a process, the material alone, so that the drawing still
 * names what lies on the bed and every picker shows it. Also the layers that it sets.
 */
export function chooseMaterialEdit(
  document: Document,
  material: Material,
  locale: "en" | "de" = "en",
  modules: ProcessModules = DEFAULT_MODULES,
): { label: string; operations: Operation[]; layers: string[] } {
  const valuesOf = (layer: Layer) =>
    materialLaser(material, layer.process, moduleOf(layer, modules));
  const kerfOf = (layer: Layer) =>
    materialKerf(material, moduleOf(layer, modules));
  const own = ownLayers(document);
  const layers = document.layers.filter(
    (layer) =>
      valuesOf(layer) !== undefined && !keepsLaser(own.get(layer.id), layer),
  );
  return {
    label: `Set the material ${material.name.en}`,
    operations: [
      ...layers.map(
        (layer): Operation => ({
          type: "update-layer",
          id: layer.id,
          patch: {
            laser: valuesOf(layer) as Laser,
            // None as well where the material has none: that of the material before
            // would make up for a cut that this one doesn't have.
            ...(layer.process === "cut" &&
            !own.has(layer.id) &&
            (kerfOf(layer) !== undefined || layer.kerf !== undefined)
              ? { kerf: kerfOf(layer) }
              : {}),
          },
        }),
      ),
      {
        type: "set-material",
        material: { id: material.id, name: material.name[locale] },
      },
    ],
    layers: layers.map((layer) => layer.id),
  };
}

/** A material by its id, of the library or else of those Promptline knows; null for none. */
export function materialOf(
  id: string,
  library: readonly Material[] = MATERIALS,
): Material | null {
  return library.find((each) => each.id === id) ?? null;
}
