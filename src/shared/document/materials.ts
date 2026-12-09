/**
 * The materials of the laser, and what the laser does with each: for each process
 * the power in percent, the speed in mm/s and how often it runs. A layer keeps the
 * values that it is set to; the export to xTool Studio gives them its objects. The
 * values here are where a material starts on the X1 of 55 W of CO2, as xTool's own
 * charts and the community take them: a test grid of the material tells the best.
 * A material to cut also names the kerf, the width that the laser burns away, which
 * its layers to cut take, so that the export makes up for it and joints fit; the comb
 * of the kerf test tells the exact one.
 */

import type { Surface } from "../camera/recognise.ts";
import { type Document, DocumentError, type Process } from "./model.ts";
import type { Operation } from "./operations.ts";

/** What the laser does on a layer: its power, its speed and how often it runs. */
export interface Laser {
  /** The power in percent, from 1 to 100. */
  readonly power: number;
  /** The speed in mm/s, from 0.1 to 1000. */
  readonly speed: number;
  /** How often the laser runs over it, from 1 to 50. */
  readonly passes: number;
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

/** A material with its name in each language and what the laser does on it. */
export interface Material {
  readonly id: string;
  readonly name: { readonly en: string; readonly de: string };
  /** The thickness in mm, which the parameter thickness of a box can take. */
  readonly thickness: number;
  /** The standard values of each process that the material has. */
  readonly laser: Partial<Record<Process, Laser>>;
  /** The width in mm that the laser burns away where it cuts; none for one it doesn't cut. */
  readonly kerf?: number;
  /** The user's own presets of each process, besides the standard values. */
  readonly presets?: Partial<Record<Process, readonly Preset[]>>;
  /** The user's example photos of it, which the recognition of a photo compares with. */
  readonly samples?: readonly Sample[];
}

const at = (power: number, speed: number, passes = 1): Laser => ({
  power,
  speed,
  passes,
});

/** The materials that Promptline knows, for the X1 of 55 W of CO2. */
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
 * The step that sets the laser of each layer for a material, by the process of the
 * layer, and the kerf of each layer to cut; a layer whose process the material has no
 * values for keeps its own. The document keeps which material it is, by its id and its
 * name, so that the layers offer its presets.
 */
export function materialEdit(
  document: Document,
  material: Material,
  locale: "en" | "de" = "en",
): { label: string; operations: Operation[] } {
  const made = chooseMaterialEdit(document, material, locale);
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
 * Where no layer has such a process, the material alone, so that the drawing still
 * names what lies on the bed and every picker shows it. Also the layers that it sets.
 */
export function chooseMaterialEdit(
  document: Document,
  material: Material,
  locale: "en" | "de" = "en",
): { label: string; operations: Operation[]; layers: string[] } {
  const layers = document.layers.filter(
    (layer) => material.laser[layer.process] !== undefined,
  );
  return {
    label: `Set the material ${material.name.en}`,
    operations: [
      ...layers.map(
        (layer): Operation => ({
          type: "update-layer",
          id: layer.id,
          patch: {
            laser: material.laser[layer.process] as Laser,
            ...(layer.process === "cut" && material.kerf
              ? { kerf: material.kerf }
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
