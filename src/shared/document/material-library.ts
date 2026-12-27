/**
 * The user's library of materials: those that Promptline brings, as the user edited or
 * deleted them, and the user's own, each with its standard values, its presets of each
 * process, such as "Light" and "Dark" for an engraving, and its example photos for the
 * recognition of a photo of the bed. The main process keeps it in a file of the user's
 * data, which holds for every project; what the file says is taken leniently, so that a
 * wrong material, or a wrong part of one, goes and the rest stays. Plain functions, so
 * that the window, the main process and the tests share them.
 */
import type { Surface } from "../camera/recognise.ts";
import { documentMaterial } from "./look.ts";
import { isO1 } from "./machines.ts";
import {
  BEAMS,
  DEFAULT_MODULE,
  DEFAULT_MODULES,
  isModule,
  keepsLaser,
  kerfOnModule,
  LASER_MODULES,
  type Laser,
  type LaserField,
  type LaserModule,
  laserFields,
  laserKey,
  laserOnly,
  laserProblem,
  MATERIALS,
  type Material,
  type MaterialPrice,
  type ModuleKind,
  materialKerf,
  materialLaser,
  moduleKind,
  moduleOf,
  ownLayers,
  PRICE_UNITS,
  type Preset,
  type ProcessModules,
  type Sample,
  unsuitedModule,
} from "./materials.ts";
import {
  type Document,
  DocumentError,
  type Id,
  type Layer,
  MAX_KERF,
  noSuchLayer,
  type Process,
} from "./model.ts";
import type { Operation } from "./operations.ts";

/** The processes that a material has values for: those of the laser. */
export const MATERIAL_PROCESSES = [
  "cut",
  "score",
  "engrave-vector",
  "engrave-raster",
] as const satisfies readonly Process[];
export type MaterialProcess = (typeof MATERIAL_PROCESSES)[number];

/** The most materials of the user's own that the library keeps. */
export const MAX_OWN_MATERIALS = 200;
/** The most presets of a process of a material. */
export const MAX_PRESETS = 20;
/** The most example photos of a material. */
export const MAX_SAMPLES = 12;
/** The longest name of a material and of a preset. */
export const MAX_MATERIAL_NAME = 60;
export const MAX_PRESET_NAME = 40;
/** The thickest material, in mm. */
export const MAX_THICKNESS = 60;
/** The most that a material costs, a sheet, a m² or a piece of it, in the currency of the quote. */
export const MAX_MATERIAL_PRICE = 100_000;
/** The largest sheet that a price is given for, on each side, in mm. */
export const MAX_SHEET_SIDE = 10_000;
/** The longest small picture of an example photo, as a data URL. */
export const MAX_THUMBNAIL = 60_000;
/** The id of the standard values of a process, which a list of presets shows first. */
export const STANDARD = "standard";

/** What the file of the library keeps: the materials that differ from Promptline's, and those deleted. */
export interface StoredLibrary {
  /** The user's own materials, and those of Promptline that the user edited, by their ids. */
  readonly materials: readonly Material[];
  /** The ids of the materials of Promptline that the user deleted. */
  readonly hidden: readonly string[];
}

/** A library as Promptline brings it. */
export const EMPTY_LIBRARY: StoredLibrary = { materials: [], hidden: [] };

/** Where a material of the library comes from: Promptline, Promptline as the user edited it, or the user. */
export type MaterialOrigin = "built-in" | "edited" | "own";

/** A material as the window lists it, with where it comes from. */
export type ListedMaterial = Material & { readonly origin: MaterialOrigin };

/** The library as the window shows it: its materials, those of Promptline's that were deleted, and whether Promptline's can come back as they were. */
export interface LibraryView {
  readonly materials: readonly ListedMaterial[];
  readonly deleted: readonly Pick<Material, "id" | "name">[];
  readonly restorable: boolean;
}

/** What an id of a material or a preset looks like: lower case letters, digits and dashes. */
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
/** A small picture of an example photo: a data URL of JPEG or PNG. */
const THUMBNAIL = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+=*$/;

/** Whether a material is one that Promptline brings. */
export function builtIn(id: string): boolean {
  return MATERIALS.some((each) => each.id === id);
}

/** The name of a material as the user types it: its spaces tidied, at most so long; "" for none. */
export function materialName(name: string): string {
  return name.trim().replace(/\s+/g, " ").slice(0, MAX_MATERIAL_NAME).trim();
}

/**
 * The name of a material as every picker shows it, in a language: its name, and its
 * thickness after it, as in "Slate · 5 mm", only where the name doesn't say it already,
 * so that "Birch plywood 3 mm" never reads "Birch plywood 3 mm · 3 mm".
 */
export function materialLabel(material: Material, locale: "en" | "de"): string {
  const name = material.name[locale];
  const says = [...name.matchAll(/(\d+(?:[.,]\d+)?)\s*mm\b/gi)].some(
    (match) =>
      Number((match[1] as string).replace(",", ".")) === material.thickness,
  );
  if (says) {
    return name;
  }
  const thickness = String(material.thickness);
  return `${name} · ${locale === "de" ? thickness.replace(".", ",") : thickness} mm`;
}

/** The name of a preset as the user types it: its spaces tidied, at most so long; "" for none. */
export function presetName(name: string): string {
  return name.trim().replace(/\s+/g, " ").slice(0, MAX_PRESET_NAME).trim();
}

function nameFrom(raw: unknown): Material["name"] | null {
  if (typeof raw === "string") {
    const name = materialName(raw);
    return name ? { en: name, de: name } : null;
  }
  const names = (raw ?? {}) as Record<string, unknown>;
  const en = typeof names.en === "string" ? materialName(names.en) : "";
  const de = typeof names.de === "string" ? materialName(names.de) : "";
  return en && de ? { en, de } : null;
}

/** The values of a laser, or null where they are wrong. */
function laserFrom(raw: unknown): Laser | null {
  if (laserProblem(raw)) {
    return null;
  }
  return laserOnly(raw as Laser);
}

/** Whether a kerf is one that a layer takes. */
function kerfOk(kerf: unknown): kerf is number {
  return typeof kerf === "number" && kerf > 0 && kerf <= MAX_KERF;
}

function presetFrom(raw: unknown): Preset | null {
  const preset = (raw ?? {}) as Record<string, unknown>;
  const laser = laserFrom(preset.laser);
  const name = typeof preset.name === "string" ? presetName(preset.name) : "";
  if (
    typeof preset.id !== "string" ||
    !ID.test(preset.id) ||
    preset.id === STANDARD ||
    !name ||
    !laser ||
    // The values of a module that this Promptline doesn't know are for none that it does.
    !(preset.module === undefined || isModule(preset.module))
  ) {
    return null;
  }
  return {
    id: preset.id,
    name,
    laser,
    ...(preset.module === undefined ? {} : { module: preset.module }),
    ...(kerfOk(preset.kerf) ? { kerf: preset.kerf } : {}),
  };
}

const within = (value: unknown, low: number, high: number): value is number =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= low &&
  value <= high;

/** How a material looks on a photo, as the recognition measures it, or null where it is wrong. */
export function surfaceFrom(raw: unknown): Surface | null {
  const surface = (raw ?? {}) as Record<string, unknown>;
  return within(surface.hue, 0, 360) &&
    within(surface.chroma, 0, 1) &&
    within(surface.lightness, 0, 1) &&
    within(surface.texture, 0, 255)
    ? {
        hue: surface.hue,
        chroma: surface.chroma,
        lightness: surface.lightness,
        texture: surface.texture,
      }
    : null;
}

function sampleFrom(raw: unknown): Sample | null {
  const sample = (raw ?? {}) as Record<string, unknown>;
  const surface = surfaceFrom(sample.surface);
  if (
    typeof sample.id !== "string" ||
    !ID.test(sample.id) ||
    !surface ||
    (sample.source !== "bed" && sample.source !== "file") ||
    typeof sample.thumbnail !== "string" ||
    sample.thumbnail.length > MAX_THUMBNAIL ||
    !THUMBNAIL.test(sample.thumbnail) ||
    typeof sample.taken !== "string" ||
    sample.taken.length > 40
  ) {
    return null;
  }
  return {
    id: sample.id,
    surface,
    source: sample.source,
    thumbnail: sample.thumbnail,
    taken: sample.taken,
  };
}

/** The items of a list that are right, each id and each name once, at most so many. */
function distinct<T extends { readonly id: string }>(
  raw: unknown,
  from: (each: unknown) => T | null,
  most: number,
  name: (each: T) => string = (each) => each.id,
): T[] {
  // Apart, as a preset may have the name that is the id of another.
  const ids = new Set<string>();
  const names = new Set<string>();
  return (Array.isArray(raw) ? raw : [])
    .flatMap((each) => {
      const item = from(each);
      if (!item || ids.has(item.id) || names.has(name(item).toLowerCase())) {
        return [];
      }
      ids.add(item.id);
      names.add(name(item).toLowerCase());
      return [item];
    })
    .slice(0, most);
}

/**
 * The price of a material as a file, a call or the sheet gives it: an amount above 0,
 * rounded to a cent, per sheet of a size in mm, per m² or per piece; null where it is
 * wrong or missing.
 */
export function materialPriceFrom(raw: unknown): MaterialPrice | null {
  const price = (raw ?? {}) as Record<string, unknown>;
  const { per, amount, width, height } = price;
  if (
    !PRICE_UNITS.includes(per as MaterialPrice["per"]) ||
    !within(amount, 0.01, MAX_MATERIAL_PRICE)
  ) {
    return null;
  }
  const cents = Math.round(amount * 100) / 100;
  if (per !== "sheet") {
    return { per: per as "m2" | "piece", amount: cents };
  }
  return within(width, 1, MAX_SHEET_SIDE) && within(height, 1, MAX_SHEET_SIDE)
    ? { per, amount: cents, width, height }
    : null;
}

/**
 * A material as a file or a call gives it, its wrong parts left out: a laser, a preset
 * or an example photo that is wrong goes; null where its id, its name or its thickness
 * is wrong. A name may be one for both languages.
 */
export function materialFrom(raw: unknown): Material | null {
  const material = (raw ?? {}) as Record<string, unknown>;
  const name = nameFrom(material.name);
  const { id, thickness, kerf } = material;
  if (
    typeof id !== "string" ||
    !ID.test(id) ||
    !name ||
    !(
      typeof thickness === "number" &&
      thickness > 0 &&
      thickness <= MAX_THICKNESS
    )
  ) {
    return null;
  }
  const lasers = (material.laser ?? {}) as Record<string, unknown>;
  const given = (material.presets ?? {}) as Record<string, unknown>;
  const laser: Partial<Record<Process, Laser>> = {};
  const presets: Partial<Record<Process, readonly Preset[]>> = {};
  for (const process of MATERIAL_PROCESSES) {
    const standard = laserFrom(lasers[process]);
    if (standard) {
      laser[process] = standard;
    }
    const own = distinct(
      given[process],
      presetFrom,
      MAX_PRESETS,
      // Two modules may each have a preset of one name.
      (preset) => `${preset.module ?? ""} ${preset.name}`,
    ).map(({ kerf, ...preset }) =>
      // Only a cut has a kerf.
      process === "cut" && kerf !== undefined ? { ...preset, kerf } : preset,
    );
    if (own.length > 0) {
      presets[process] = own;
    }
  }
  // The values for the other modules than the CO2, each right one.
  const modules: Partial<Record<LaserModule, Partial<Record<Process, Laser>>>> =
    {};
  const byModule = (material.modules ?? {}) as Record<string, unknown>;
  for (const module of LASER_MODULES.filter(
    (each) => each !== DEFAULT_MODULE,
  )) {
    const given = (byModule[module] ?? {}) as Record<string, unknown>;
    const values: Partial<Record<Process, Laser>> = {};
    for (const process of MATERIAL_PROCESSES) {
      const value = laserFrom(given[process]);
      if (value) {
        values[process] = value;
      }
    }
    if (Object.keys(values).length > 0) {
      modules[module] = values;
    }
  }
  // The kerf of each module that has one of its own, 0 for none to make up for.
  const kerfs: Partial<Record<LaserModule, number>> = {};
  const byKerf = (material.kerfs ?? {}) as Record<string, unknown>;
  for (const module of LASER_MODULES) {
    const own = byKerf[module];
    if (own === 0 || kerfOk(own)) {
      kerfs[module] = own;
    }
  }
  const samples = distinct(material.samples, sampleFrom, MAX_SAMPLES);
  const price = materialPriceFrom(material.price);
  return {
    id,
    name,
    thickness,
    laser,
    ...(Object.keys(modules).length > 0 ? { modules } : {}),
    ...(kerfOk(kerf) ? { kerf } : {}),
    ...(material.kerfMeasured === true ? { kerfMeasured: true } : {}),
    ...(Object.keys(kerfs).length > 0 ? { kerfs } : {}),
    ...(Object.keys(presets).length > 0 ? { presets } : {}),
    ...(samples.length > 0 ? { samples } : {}),
    ...(price ? { price } : {}),
  };
}

/**
 * The library as its file says, leniently: each material that is right, once, at most
 * so many of the user's own; the deleted ones of Promptline's that it names. A material
 * both edited and deleted stays deleted.
 */
export function libraryFrom(raw: unknown): StoredLibrary {
  const stored = (raw ?? {}) as Record<string, unknown>;
  const hidden = [
    ...new Set(
      (Array.isArray(stored.hidden) ? stored.hidden : []).filter(
        (id): id is string => typeof id === "string" && builtIn(id),
      ),
    ),
  ];
  const all = distinct(stored.materials, materialFrom, Number.MAX_SAFE_INTEGER);
  const own = all
    .filter((material) => !builtIn(material.id))
    .slice(0, MAX_OWN_MATERIALS);
  return {
    materials: all.filter(
      (material) =>
        own.includes(material) ||
        (builtIn(material.id) && !hidden.includes(material.id)),
    ),
    hidden,
  };
}

/** The materials of the library: Promptline's that weren't deleted, as the user edited them, then the user's own. */
export function libraryMaterials(stored: StoredLibrary): Material[] {
  const edited = new Map(stored.materials.map((each) => [each.id, each]));
  return [
    // One edited before it had the values of the other modules takes Promptline's.
    ...MATERIALS.filter((each) => !stored.hidden.includes(each.id)).map(
      (each) => {
        const mine = edited.get(each.id);
        return mine
          ? mine.modules || !each.modules
            ? mine
            : { ...mine, modules: each.modules }
          : each;
      },
    ),
    ...stored.materials.filter((each) => !builtIn(each.id)),
  ];
}

/** The library as the window shows it. */
export function libraryView(stored: StoredLibrary): LibraryView {
  const edited = new Set(stored.materials.map((each) => each.id));
  return {
    materials: libraryMaterials(stored).map((material) => ({
      ...material,
      origin: !builtIn(material.id)
        ? "own"
        : edited.has(material.id)
          ? "edited"
          : "built-in",
    })),
    deleted: MATERIALS.filter((each) => stored.hidden.includes(each.id)).map(
      ({ id, name }) => ({ id, name }),
    ),
    restorable:
      stored.hidden.length > 0 ||
      stored.materials.some((each) => builtIn(each.id)),
  };
}

/**
 * The library with a material in place of the one of its id, or with it added; one of
 * Promptline's is kept as the user's edit of it, and comes back where it was deleted.
 */
export function withMaterial(
  stored: StoredLibrary,
  material: Material,
): StoredLibrary {
  const there = stored.materials.some((each) => each.id === material.id);
  const own = stored.materials.filter((each) => !builtIn(each.id)).length;
  if (!(there || builtIn(material.id)) && own >= MAX_OWN_MATERIALS) {
    throw new DocumentError(
      `The library keeps at most ${MAX_OWN_MATERIALS} materials of the user's own.`,
    );
  }
  return {
    materials: there
      ? stored.materials.map((each) =>
          each.id === material.id ? material : each,
        )
      : [...stored.materials, material],
    hidden: stored.hidden.filter((id) => id !== material.id),
  };
}

/** The library without a material: one of the user's own goes, one of Promptline's is hidden. */
export function withoutMaterial(
  stored: StoredLibrary,
  id: string,
): StoredLibrary {
  return {
    materials: stored.materials.filter((each) => each.id !== id),
    hidden:
      builtIn(id) && !stored.hidden.includes(id)
        ? [...stored.hidden, id]
        : stored.hidden,
  };
}

/**
 * The library with Promptline's materials back as they came, those of some ids alone where
 * any are given, so that one deleted comes back and every other stays as the user changed
 * it; the user's own stay.
 */
export function restoredLibrary(
  stored: StoredLibrary,
  ids?: readonly string[],
): StoredLibrary {
  const back = (id: string) => builtIn(id) && (ids?.includes(id) ?? true);
  return {
    materials: stored.materials.filter((each) => !back(each.id)),
    hidden: stored.hidden.filter((id) => !back(id)),
  };
}

/**
 * An id for a new material of the user's from its name: own-, then its words in lower
 * case, with a number where that is taken, such as own-oak-4-mm.
 */
export function newMaterialId(name: string, taken: readonly string[]): string {
  const words = name
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 40)
    .replace(/^-+|-+$/g, "");
  const base = `own-${words || "material"}`;
  let [id, number] = [base, 2];
  while (taken.includes(id)) {
    id = `${base}-${number}`;
    number += 1;
  }
  return id;
}

/**
 * A new material of the user's under a name, with the values given, such as those of
 * the material it starts from: its thickness, its standard values and its kerf. Not those
 * of the other modules, which the sheet of the materials doesn't show: the user who makes
 * cork of plywood wouldn't see that the diode still burns it as plywood.
 */
export function newMaterial(
  name: string,
  values: Pick<Material, "thickness" | "laser" | "kerf">,
  taken: readonly string[],
): Material {
  const tidy = materialName(name);
  if (!tidy) {
    throw new DocumentError("A material needs a name.");
  }
  return {
    id: newMaterialId(tidy, taken),
    name: { en: tidy, de: tidy },
    thickness: values.thickness,
    laser: values.laser,
    ...(values.kerf ? { kerf: values.kerf } : {}),
  };
}

/** What a new material takes of the one that it starts from: the kerf is that of the CO2, whose values it takes. */
export function startOfMaterial(
  base: Pick<Material, "thickness" | "laser" | "kerf" | "kerfs">,
): Pick<Material, "thickness" | "laser" | "kerf"> {
  const kerf = materialKerf(base, DEFAULT_MODULE);
  return {
    thickness: base.thickness,
    laser: base.laser,
    ...(kerf ? { kerf } : {}),
  };
}

/** A name for a new material that no other has: the name, then the name with a number. */
export function freeName(name: string, materials: readonly Material[]): string {
  const names = new Set(
    materials.flatMap((each) => [
      each.name.en.toLowerCase(),
      each.name.de.toLowerCase(),
    ]),
  );
  let [free, number] = [name, 2];
  while (names.has(free.toLowerCase())) {
    free = `${name} ${number}`;
    number += 1;
  }
  return free;
}

/** A preset as a list of presets shows it: the standard values, whose name is null, or one of the user's. */
export interface ProcessPreset {
  readonly id: string;
  readonly name: string | null;
  readonly laser: Laser;
  readonly module?: LaserModule;
  readonly kerf?: number;
}

/** Whether a preset holds the values of a module, or may, as one of an older Promptline. */
export function presetOn(
  preset: Pick<Preset, "module">,
  module: LaserModule,
): boolean {
  return preset.module === undefined || preset.module === module;
}

/**
 * The presets of a material for a process on a module: first its standard values, with
 * its kerf on that module for a cut, where it has values for the process, then the
 * user's own of that module, never those of another.
 */
export function presetsOf(
  material: Material,
  process: Process,
  module: LaserModule = DEFAULT_MODULE,
): ProcessPreset[] {
  const standard = materialLaser(material, process, module);
  const kerf = process === "cut" ? materialKerf(material, module) : undefined;
  return [
    ...(standard
      ? [
          {
            id: STANDARD,
            name: null,
            laser: standard,
            ...(kerf ? { kerf } : {}),
          },
        ]
      : []),
    ...(material.presets?.[process] ?? []).filter((preset) =>
      presetOn(preset, module),
    ),
  ];
}

/** Whether two values are the same for a process on a module, as its panel shows them. */
export function sameValues(
  one: Laser,
  two: Laser,
  process: Process,
  module: LaserModule,
): boolean {
  const shown = (values: Laser, field: LaserField) =>
    field === "beam" ? (values.beam ?? BEAMS[0]) : values[field];
  return laserFields(process, module, two.beam).every(
    (field) => shown(one, field) === shown(two, field),
  );
}

/**
 * The preset of a material whose values a layer has, by the layer's process: the same
 * of each value that its module shows, such as the dots of a picture on the diode in
 * place of its speed, a beam that nobody set as the swinging one that it is, and the
 * same kerf where the preset has one; null for none, the user's own values.
 */
export function matchingPreset(
  material: Material,
  layer: Pick<Layer, "process" | "laser" | "kerf">,
  module: LaserModule = DEFAULT_MODULE,
): ProcessPreset | null {
  const { laser } = layer;
  if (!laser) {
    return null;
  }
  return (
    presetsOf(material, layer.process, module).find(
      (preset) =>
        sameValues(preset.laser, laser, layer.process, module) &&
        (preset.kerf === undefined || preset.kerf === layer.kerf),
    ) ?? null
  );
}

/**
 * The preset of a process by its id or its name, in any case; "standard" names the
 * standard values. Undefined for none.
 */
export function presetNamed(
  material: Material,
  process: Process,
  name: string,
  module: LaserModule = DEFAULT_MODULE,
): ProcessPreset | undefined {
  const wanted = name.trim().toLowerCase();
  return presetsOf(material, process, module).find(
    (preset) =>
      preset.id === wanted ||
      (preset.name ?? STANDARD).toLowerCase() === wanted,
  );
}

/** The step that sets a layer to a preset of a material: its laser, and its kerf where it has one. */
export function presetEdit(
  document: Document,
  layerId: string,
  material: Material,
  presetId: string,
  modules: ProcessModules = DEFAULT_MODULES,
): { label: string; operations: Operation[] } {
  const layer = document.layers.find((each) => each.id === layerId);
  if (!layer) {
    throw noSuchLayer(document, layerId);
  }
  const preset = presetsOf(
    material,
    layer.process,
    moduleOf(layer, modules),
  ).find((each) => each.id === presetId);
  if (!preset) {
    throw new DocumentError(
      `${material.name.en} has no preset ${presetId} for ${layer.process}, the process of ${layer.name}.`,
    );
  }
  return {
    label: `Set ${layer.name} to ${preset.name ?? "the standard values"} of ${material.name.en}`,
    operations: [
      {
        type: "update-layer",
        id: layer.id,
        patch: {
          laser: preset.laser,
          ...(preset.kerf === undefined ? {} : { kerf: preset.kerf }),
        },
      },
    ],
  };
}

/**
 * The preset of a process of the user's by its id or its name in any case, whichever
 * module it is for, as the chat names one to rename or to delete it; undefined for none.
 */
export function ownPresetNamed(
  material: Material,
  process: Process,
  name: string,
): Preset | undefined {
  const wanted = name.trim().toLowerCase();
  const presets = material.presets?.[process] ?? [];
  return (
    presets.find((preset) => preset.id === wanted) ??
    presets.find((preset) => preset.name.toLowerCase() === wanted)
  );
}

/** Whether two presets are for one module, or one of them may be for any. */
export function sameModule(
  one: LaserModule | undefined,
  two: LaserModule | undefined,
): boolean {
  return one === undefined || two === undefined || one === two;
}

/** Why a preset for a module can't take a name: none, the word of the standard values, or another's of that module; null where it can. */
function presetNameProblem(
  material: Material,
  process: Process,
  name: string,
  self: string | null,
  module: LaserModule | undefined,
): string | null {
  if (!name) {
    return "A preset needs a name.";
  }
  if (name.toLowerCase() === STANDARD) {
    return "Standard names the values of the material itself; give the preset another name.";
  }
  const other = (material.presets?.[process] ?? []).find(
    (each) =>
      each.id !== self &&
      sameModule(each.module, module) &&
      each.name.toLowerCase() === name.toLowerCase(),
  );
  return other
    ? `${material.name.en} has a preset ${other.name} for ${process} already.`
    : null;
}

/**
 * The material with values kept as a preset of a process under a name, for the module
 * that ran them, in place of one of the same name for that module: all that the laser
 * does, the lines, the dots and the beam of an engraving too; the kerf only for a cut. A
 * DocumentError says why not.
 */
export function withPreset(
  material: Material,
  process: Process,
  name: string,
  laser: Laser,
  kerf?: number,
  module: LaserModule = DEFAULT_MODULE,
): { material: Material; preset: Preset } {
  const tidy = presetName(name);
  const presets = material.presets?.[process] ?? [];
  const same = presets.find(
    (each) =>
      presetOn(each, module) && each.name.toLowerCase() === tidy.toLowerCase(),
  );
  const problem = presetNameProblem(
    material,
    process,
    tidy,
    same?.id ?? null,
    module,
  );
  if (problem) {
    throw new DocumentError(problem);
  }
  const wrong = laserProblem(laser);
  if (wrong) {
    throw new DocumentError(`The values of the preset are wrong: ${wrong}.`);
  }
  if (!same && presets.length >= MAX_PRESETS) {
    throw new DocumentError(
      `A process of a material keeps at most ${MAX_PRESETS} presets.`,
      { key: "refused.presets", values: { most: MAX_PRESETS } },
    );
  }
  const preset: Preset = {
    id: same?.id ?? newPresetId(material),
    name: tidy,
    laser: laserOnly(laser),
    module,
    ...(process === "cut" && kerfOk(kerf) ? { kerf } : {}),
  };
  return {
    material: {
      ...material,
      presets: {
        ...material.presets,
        [process]: same
          ? presets.map((each) => (each === same ? preset : each))
          : [...presets, preset],
      },
    },
    preset,
  };
}

/**
 * An id for a new preset of a material, which none of its presets of any process has:
 * preset-1, preset-2 and so on.
 */
export function newPresetId(material: Material): string {
  const taken = new Set(
    MATERIAL_PROCESSES.flatMap(
      (process) => material.presets?.[process] ?? [],
    ).map((preset) => preset.id),
  );
  let number = 1;
  while (taken.has(`preset-${number}`)) {
    number += 1;
  }
  return `preset-${number}`;
}

/**
 * The preset of a process of the user's by its id, with the presets of the process; a
 * DocumentError where there is none.
 */
function ownPreset(
  material: Material,
  process: Process,
  id: string,
): { preset: Preset; presets: readonly Preset[] } {
  const presets = material.presets?.[process] ?? [];
  const preset = presets.find((each) => each.id === id);
  if (!preset) {
    throw new DocumentError(
      `${material.name.en} has no preset ${id} of the user's for ${process}.`,
    );
  }
  return { preset, presets };
}

/** The material with a preset of the user's under another name, which no other has. */
export function renamedPreset(
  material: Material,
  process: Process,
  id: string,
  name: string,
): Material {
  const { preset, presets } = ownPreset(material, process, id);
  const tidy = presetName(name);
  const problem = presetNameProblem(material, process, tidy, id, preset.module);
  if (problem) {
    throw new DocumentError(problem);
  }
  return withPresets(
    material,
    process,
    presets.map((each) => (each === preset ? { ...preset, name: tidy } : each)),
  );
}

/** The material without a preset of the user's. */
export function withoutPreset(
  material: Material,
  process: Process,
  id: string,
): Material {
  const { preset, presets } = ownPreset(material, process, id);
  return withPresets(
    material,
    process,
    presets.filter((each) => each !== preset),
  );
}

/**
 * The material, which has presets of the process, with these presets of it instead,
 * and none of it where there are none.
 */
function withPresets(
  material: Material,
  process: Process,
  presets: readonly Preset[],
): Material {
  const { presets: had, ...rest } = material;
  const others = Object.fromEntries(
    Object.entries(had as object).filter(([key]) => key !== process),
  );
  const all = presets.length > 0 ? { ...others, [process]: presets } : others;
  return Object.keys(all).length > 0 ? { ...rest, presets: all } : rest;
}

/** The material with one more example photo; a DocumentError where it has as many as it keeps. */
export function withSample(material: Material, sample: Sample): Material {
  const samples = material.samples ?? [];
  if (samples.length >= MAX_SAMPLES) {
    throw new DocumentError(
      `${material.name.en} keeps at most ${MAX_SAMPLES} example photos: delete one first.`,
    );
  }
  return { ...material, samples: [...samples, sample] };
}

/** The material without an example photo. */
export function withoutSample(material: Material, id: string): Material {
  const { samples: _samples, ...rest } = material;
  const left = (material.samples ?? []).filter((each) => each.id !== id);
  return left.length > 0 ? { ...rest, samples: left } : rest;
}

/** The material of a document: its id, its name as the document keeps it, and the material of the library of that id, or null. */
export interface ChosenMaterial {
  readonly id: string;
  readonly name: string;
  readonly material: Material | null;
}

/**
 * The material that a document names, or that its layers say for a document of an
 * older Promptline, found in the library; null where it names none. On a computer
 * whose library lacks it, it still has its name.
 */
export function chosenMaterial(
  document: Document,
  library: readonly Material[],
  locale: "en" | "de" = "en",
): ChosenMaterial | null {
  const id = documentMaterial(document);
  if (id === null) {
    return null;
  }
  const material = library.find((each) => each.id === id) ?? null;
  const known =
    material ?? (MATERIALS.find((each) => each.id === id) as Material);
  return {
    id,
    name: document.material?.name ?? known.name[locale],
    material,
  };
}

/**
 * The name of the material of a document as the window shows it, in its language: that
 * of the library, also where the agent chose it in English in a German window, else the
 * one that the document keeps; null where it has no material.
 */
export function shownMaterial(
  document: Document,
  library: readonly Material[],
  locale: "en" | "de",
): string | null {
  const chosen = chosenMaterial(document, library, locale);
  return chosen?.material?.name[locale] ?? chosen?.name ?? null;
}

/**
 * Whether the laser does the process of a new layer of a drawing for a machine: nothing
 * for the C1, whose blade, pens and ink do it, and only to cut and to score for the O1,
 * as for the jig that the X1 cuts for its board, as it prints what others engrave.
 */
function lasered(machine: string | undefined, process: Process): boolean {
  return (
    machine !== "c1" &&
    (!isO1(machine) || process === "cut" || process === "score")
  );
}

/**
 * The operations of a step with what the drawing's material says on each layer that they
 * add for the laser and that says nothing of its own: the values of its process on the
 * module that runs it, and to cut its kerf, as the choice of the material sets them on
 * the layers that are there. So a puzzle, a jig or a folding that brings its own layer
 * goes to xTool Studio with the power of the material that the user chose, not with none.
 * As they are where the drawing names no material or the library lacks it, for layers of
 * the C1's tools, and for a material test and an inlay, whose layers keep what they were
 * made with: a kerf test is cut without a kerf, and an inlay is of two materials.
 */
export function withMaterialValues(
  document: Document,
  operations: readonly Operation[],
  modules: ProcessModules,
  library: readonly Material[],
): readonly Operation[] {
  // The material that the step itself chooses comes before the one of the drawing.
  const choice = operations.findLast(
    (operation) => operation.type === "set-material",
  );
  const chosen = choice ? choice.material : document.material;
  const material = library.find((each) => each.id === chosen?.id);
  if (
    !material ||
    operations.some(
      (operation) =>
        operation.type === "add-group" &&
        (operation.group.test || operation.group.inlay),
    )
  ) {
    return operations;
  }
  return operations.map((operation) => {
    if (operation.type !== "add-layer") {
      return operation;
    }
    const { layer } = operation;
    const laser =
      layer.laser ||
      layer.cutMode ||
      layer.c1 ||
      layer.ironOn ||
      layer.vinyl ||
      !lasered(document.artboard.machine, layer.process)
        ? undefined
        : materialLaser(material, layer.process, moduleOf(layer, modules));
    if (!laser) {
      return operation;
    }
    const kerf = materialKerf(material, moduleOf(layer, modules));
    return {
      ...operation,
      layer: {
        ...layer,
        laser,
        ...(layer.process === "cut" && layer.kerf === undefined && kerf
          ? { kerf }
          : {}),
      },
    };
  });
}

/** The values of objects that do other work than their layer, by ownWorkKey. */
export type OwnWork = Readonly<Record<string, Laser>>;

/** The key of the values that the objects of a layer take which have a process of their own. */
export const ownWorkKey = (layer: Id, process: Process): string =>
  `${layer} ${process}`;

/**
 * What the laser does on the objects of a drawing that have a process of their own for
 * other work than their layer, as an engraving on a layer that cuts: the values of the
 * drawing's material for that process on the module that runs it. Those of the layer are
 * for its own work, and with none xTool Studio took its own, which nobody chose. Nothing
 * where the drawing names no material that the library has.
 */
export function ownWork(
  document: Document,
  modules: ProcessModules,
  library: readonly Material[],
): OwnWork {
  const material = chosenMaterial(document, library)?.material;
  const values: Record<string, Laser> = {};
  for (const layer of material ? document.layers : []) {
    const processes = new Set(
      layer.objects.map((id) => document.objects[id]?.process),
    );
    for (const process of processes) {
      const laser =
        process && moduleKind(process) !== moduleKind(layer.process)
          ? materialLaser(
              material as Material,
              process,
              moduleOf({ process, module: layer.module }, modules),
            )
          : undefined;
      if (laser) {
        values[ownWorkKey(layer.id, process as Process)] = laser;
      }
    }
  }
  return values;
}

/**
 * The step that has the layers of some kinds of work run on the modules that the
 * settings choose for them, as the settings or the chat change them: a layer with a
 * module of its own follows the settings again, and each takes the values of the
 * drawing's material for its module where the material has them, and to cut its kerf on
 * that module (kerfOnModule). Also the layers set,
 * and those that keep values that the material has none for on their module, or that are
 * their own, as those of the cells of a material test; no operations where the drawing
 * stays as it is.
 */
export function modulesEdit(
  document: Document,
  kinds: readonly ModuleKind[],
  modules: ProcessModules,
  library: readonly Material[] = MATERIALS,
): {
  label: string;
  operations: Operation[];
  layers: string[];
  kept: string[];
  unsuited: string[];
} {
  const material = chosenMaterial(document, library)?.material ?? null;
  const operations: Operation[] = [];
  const layers: string[] = [];
  const kept: string[] = [];
  const unsuited: string[] = [];
  const own = ownLayers(document);
  for (const layer of document.layers) {
    const kind = moduleKind(layer.process);
    if (!(kind && kinds.includes(kind))) {
      continue;
    }
    // A module that xTool Studio recommends nothing for on the material.
    if (material && unsuitedModule(material, modules[kind])) {
      unsuited.push(layer.id);
    }
    const values =
      material && !keepsLaser(own.get(layer.id), layer)
        ? materialLaser(material, layer.process, modules[kind])
        : undefined;
    const patch: Record<string, unknown> =
      material && !own.has(layer.id)
        ? kerfOnModule(material, layer, modules[kind])
        : {};
    if (layer.module !== undefined) {
      patch.module = undefined;
    }
    if (values && !sameLaser(values, layer.laser)) {
      patch.laser = values;
    }
    if (!values && layer.laser) {
      kept.push(layer.id);
    }
    if (Object.keys(patch).length > 0) {
      operations.push({ type: "update-layer", id: layer.id, patch });
      layers.push(layer.id);
    }
  }
  return {
    label: "Set the laser modules",
    operations,
    layers,
    kept,
    unsuited,
  };
}

/** The values of the drawing's material for the work of a layer on a module; none where it has none. */
export function laserOnModule(
  document: Document,
  layer: Pick<Layer, "process">,
  module: LaserModule,
  library: readonly Material[] = MATERIALS,
): Laser | undefined {
  const material = chosenMaterial(document, library)?.material;
  return material ? materialLaser(material, layer.process, module) : undefined;
}

/**
 * The step that has a layer run on a module, as its select in the layers panel or the
 * chat chooses it: its own where it differs from the settings, else as the settings
 * say; with the values of the drawing's material for that module where it has them, and
 * to cut its kerf on it, which a kerf test and an inlay never take from it.
 * Null where the layer stays as it is, or is gone.
 */
export function layerModuleEdit(
  document: Document,
  id: string,
  module: LaserModule,
  modules: ProcessModules,
  library: readonly Material[] = MATERIALS,
): { label: string; operations: Operation[] } | null {
  const layer = document.layers.find((each) => each.id === id);
  const kind = layer ? moduleKind(layer.process) : null;
  if (!(layer && kind)) {
    return null;
  }
  const own = module === modules[kind] ? undefined : module;
  const material = chosenMaterial(document, library)?.material ?? null;
  const values = laserOnModule(document, layer, module, library);
  const patch: Record<string, unknown> =
    material && !ownLayers(document).has(id)
      ? kerfOnModule(material, layer, module)
      : {};
  if (own !== layer.module) {
    patch.module = own;
  }
  if (values && !sameLaser(values, layer.laser)) {
    patch.laser = values;
  }
  return Object.keys(patch).length === 0
    ? null
    : {
        label: `Run ${layer.name} on the module ${module}`,
        operations: [{ type: "update-layer", id, patch }],
      };
}

/**
 * What a layer takes with a process, as one that is new or gets another process: the
 * values of the drawing's material for that process on the module that runs it, and to cut
 * its kerf, as the choice of the material sets them. Without such values none, as those
 * of the process before are for other work: with the power and the speed of a cut, an
 * engraving chars, or catches fire. Values of the user's own stay for the same work, as
 * from areas to pictures, and so do all where no laser runs the new process.
 */
export function valuesOfProcess(
  document: Document,
  layer: Pick<Layer, "process" | "laser" | "kerf" | "module"> | null,
  process: Process,
  modules: ProcessModules,
  library: readonly Material[] = MATERIALS,
): { readonly laser?: Laser | undefined; readonly kerf?: number | undefined } {
  if (layer?.process === process || !moduleKind(process)) {
    return {};
  }
  const material = chosenMaterial(document, library)?.material ?? null;
  const valuesFor = (of: Process) =>
    material && moduleKind(of)
      ? materialLaser(
          material,
          of,
          moduleOf({ process: of, module: layer?.module }, modules),
        )
      : undefined;
  const laser = valuesFor(process);
  if (layer?.laser && moduleKind(layer.process) === moduleKind(process)) {
    const before = valuesFor(layer.process);
    return laser && before && sameLaser(before, layer.laser) ? { laser } : {};
  }
  const kerf = material
    ? materialKerf(
        material,
        moduleOf({ process, module: layer?.module }, modules),
      )
    : undefined;
  return {
    ...(laser || layer?.laser ? { laser } : {}),
    ...(process === "cut" && material && kerf !== layer?.kerf ? { kerf } : {}),
  };
}

function sameLaser(one: Laser, two: Laser | undefined): boolean {
  return two !== undefined && laserKey(one) === laserKey(two);
}
