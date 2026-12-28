/**
 * What the tests of the stock share: records of it, and drawings of plain parts that are cut
 * out, on the bed of the X1 or on artboards of any other size.
 */
import {
  DEFAULT_MODULES,
  MATERIALS,
  type Material,
} from "../src/shared/document/materials.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import {
  type StockRecord,
  type StockWords,
  stockFrom,
} from "../src/shared/stock/stock-record.ts";

export const poplar = MATERIALS.find(({ id }) => id === "poplar-3") as Material;

export const acrylic = MATERIALS.find(
  ({ id }) => id === "acrylic-3",
) as Material;

export const words: StockWords = {
  blanks: [],
  library: MATERIALS,
  locale: "en",
};

export const NOW = "2026-12-27T10:00:00.000Z";

/** A record as its checker gives it, a sheet of poplar unless said otherwise. */
export const record = (more: object = {}): StockRecord =>
  stockFrom({
    id: "sheet",
    kind: "sheet",
    material: { id: "poplar-3", name: "Pappel" },
    width: 600,
    height: 300,
    thickness: 3,
    count: 5,
    ...more,
  }) as StockRecord;

export const offcut = (
  id: string,
  width: number,
  height: number,
  more: object = {},
): StockRecord => record({ id, kind: "offcut", width, height, ...more });

/** An L of 200 × 150 mm, whose upper right 120 × 90 mm are missing. */
export const ELL: readonly (readonly [number, number])[] = [
  [0, 0],
  [80, 0],
  [80, 90],
  [200, 90],
  [200, 150],
  [0, 150],
];

/** A part that is cut out, a rectangle by its corner and its size. */
export const part = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
): DrawObject => path(id, `M0 0H${width}V${height}H0Z`, x, y);

export const path = (id: string, d: string, x = 0, y = 0): DrawObject =>
  ({
    id,
    kind: "path",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    d,
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
  }) as DrawObject;

/** A drawing whose one layer cuts the parts out of poplar of 3 mm. */
export const drawing = (
  objects: readonly DrawObject[] = [],
  more: Partial<Document> = {},
): Document => {
  const document = createDocument({ width: 600, height: 300, machine: "x1" });
  return {
    ...document,
    material: { id: "poplar-3", name: "Pappel" },
    objects: Object.fromEntries(objects.map((each) => [each.id, each])),
    layers: document.layers.map((layer) => ({
      ...layer,
      process: "cut",
      objects: objects.map(({ id }) => id),
    })),
    ...more,
  };
};

export const around = {
  library: MATERIALS,
  locale: "en",
  modules: DEFAULT_MODULES,
} as const;
