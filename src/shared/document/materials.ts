/**
 * The materials of the laser, and what the laser does with each: for each process
 * the power in percent, the speed in mm/s and how often it runs. A layer keeps the
 * values that it is set to; the export to xTool Studio gives them its objects. The
 * values here are where a material starts on the X1 of 55 W of CO2, as xTool's own
 * charts and the community take them: a test grid of the material tells the best.
 */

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

/** A material with its name in each language and what the laser does on it. */
export interface Material {
  readonly id: string;
  readonly name: { readonly en: string; readonly de: string };
  /** The thickness in mm, which the parameter thickness of a box can take. */
  readonly thickness: number;
  readonly laser: Partial<Record<Process, Laser>>;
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
    laser: {
      cut: at(85, 6),
      score: at(18, 150),
      "engrave-vector": at(22, 300),
      "engrave-raster": at(28, 350),
    },
  },
  {
    id: "mdf-3",
    name: { en: "MDF 3 mm", de: "MDF 3 mm" },
    thickness: 3,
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
 * layer; a layer whose process the material has no values for keeps its own.
 */
export function materialEdit(
  document: Document,
  material: Material,
  locale: "en" | "de" = "en",
): { label: string; operations: Operation[] } {
  const operations: Operation[] = document.layers.flatMap((layer) => {
    const laser = material.laser[layer.process];
    return laser
      ? [{ type: "update-layer" as const, id: layer.id, patch: { laser } }]
      : [];
  });
  if (operations.length === 0) {
    throw new DocumentError(
      `${material.name[locale]} has no values for the processes of the layers.`,
    );
  }
  return { label: `Set the material ${material.name.en}`, operations };
}

/** A material by its id; null for one that Promptline doesn't know. */
export function materialOf(id: string): Material | null {
  return MATERIALS.find((each) => each.id === id) ?? null;
}
