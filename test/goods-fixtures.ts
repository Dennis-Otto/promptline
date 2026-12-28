/**
 * Drawings of what is sold beside the plates put together, for the tests of the product
 * pictures and of the page to approve: a mug, a crystal, a night light, a sign and the
 * canvas of a picture, each as small as it can be.
 */
import {
  type Artboard,
  createDocument,
  type Document,
  type DrawObject,
  type PlateBack,
  type Process,
  plateCorner,
} from "../src/shared/document/model.ts";

const IDENTITY = [1, 0, 0, 1, 0, 0] as const;

/** A square as path data. */
export const square = (x: number, y: number, width: number, height = width) =>
  `M${x} ${y}h${width}v${height}h${-width}z`;

/** An outline or a filled shape of path data, made as its layer says unless it says it. */
export const shape = (
  id: string,
  d: string,
  more: Partial<DrawObject> = {},
): DrawObject =>
  ({
    id,
    kind: "path",
    name: id,
    transform: IDENTITY,
    style: { fill: "#000000", stroke: null, strokeWidth: 0 },
    process: null,
    d,
    ...more,
  }) as DrawObject;

/** A text whose outline is a box of 6 mm a letter. */
export const words = (
  id: string,
  text: string,
  x: number,
  y: number,
  more: Partial<DrawObject> = {},
): DrawObject =>
  shape(id, square(0, -8, text.length * 6, 10), {
    kind: "text",
    text,
    fontFamily: "Inter",
    fontSize: 10,
    transform: [1, 0, 0, 1, x, y],
    ...more,
  } as Partial<DrawObject>);

/** A drawing with a layer that engraves and one that cuts, and the material of a name. */
export function drawing(
  artboard: Partial<Artboard>,
  engraved: readonly DrawObject[],
  {
    cut = [],
    material = null,
    process = "engrave-raster",
  }: {
    readonly cut?: readonly DrawObject[];
    readonly material?: string | null;
    readonly process?: Process;
  } = {},
): Document {
  const layer = (
    id: string,
    process: Process,
    objects: readonly DrawObject[],
  ) => ({
    id,
    name: id,
    visible: true,
    locked: false,
    process,
    objects: objects.map((object) => object.id),
  });
  const { artboard: usual, ...empty } = createDocument();
  return {
    ...empty,
    artboard: { ...usual, ...artboard } as Artboard,
    layers: [layer("engrave", process, engraved), layer("cut", "cut", cut)],
    objects: Object.fromEntries(
      [...engraved, ...cut].map((object) => [object.id, object]),
    ),
    ...(material === null ? {} : { material: { id: "own", name: material } }),
  };
}

/** A mug of 82 mm with a handle, its name in the middle of its design. */
export const mug = (
  engraved: readonly DrawObject[] = [words("name", "Emma", 92, 50)],
  material: string | null = null,
) =>
  drawing(
    {
      width: 207.5,
      height: 92,
      machine: "o1-rotary",
      cup: { top: 82, bottom: 82, handle: 70 },
    },
    engraved,
    { material },
  );

/** A mug on each of so many plates, with a name of its own. */
export const mugs = (...names: readonly string[]): Document => ({
  ...mug(
    names.map((name, at) => {
      const [x, y] = plateCorner({ width: 207.5, height: 92 }, at);
      return words(`name-${at}`, name, x + 92, y + 50);
    }),
  ),
  plates: names.length,
});

/** A board of 100 by 60 mm on one plate, with a name, and what is on its back on the next. */
export function twoSided(
  flip: PlateBack["flip"],
  back: readonly string[] = ["Ben"],
): Document {
  const size = { width: 200, height: 100 };
  const [x, y] = plateCorner(size, 1);
  return {
    ...drawing(
      { ...size, machine: "x1" },
      [
        words("front", "Anna", 30, 40),
        // In the middle of the board as it lies there, whichever way it is turned.
        ...back.map((text, at) =>
          words(`back-${at}`, text, x + 100, y + 45 + at * 15),
        ),
      ],
      { cut: [shape("board", square(20, 10, 100, 60))] },
    ),
    plates: 2,
    plateBacks: [
      { plate: 1, flip, align: "jig", blank: { x: 0, y: 0, ...size } },
    ],
  };
}

/** A tapered tumbler that the X1 engraves. */
export const tumbler = (material: string | null = null) =>
  drawing(
    {
      width: 276.5,
      height: 130,
      machine: "x1-rotary",
      cup: { top: 88, bottom: 70, handle: 0 },
    },
    [words("name", "Sommer", 120, 60)],
    { material },
  );

/** A block of crystal with a heart in it. */
export const crystal = () =>
  drawing(
    {
      width: 50,
      height: 80,
      machine: "x1-crystal",
      crystal: { depth: 40, margin: 3, pitch: 0.1, layer: 0.1 },
    },
    [
      shape("heart", square(15, 25, 20), {
        crystal: { form: "flat", at: 20 },
      } as Partial<DrawObject>),
      words("name", "Mia", 16, 65),
    ],
  );

/** A clear acrylic of 140 by 190 mm with a moon and a name. */
export const nightLight = () =>
  drawing(
    { width: 200, height: 230, machine: "x1" },
    [
      shape("moon", square(60, 40, 40)),
      words("name", "Jonathan", 60, 140),
      words("born", "14.03.2026", 60, 160),
    ],
    {
      cut: [shape("plate", square(20, 10, 140, 190))],
      material: "Acryl klar 5 mm",
    },
  );

/** A sign of birch with two holes. */
export const sign = () =>
  drawing(
    { width: 260, height: 160, machine: "x1" },
    [words("family", "Familie Sommer", 80, 80)],
    {
      cut: [
        shape(
          "board",
          `${square(20, 20, 220, 110)}${square(30, 30, 6)}${square(224, 30, 6)}`,
        ),
      ],
      material: "Birke 4 mm",
    },
  );

/** A picture that an O1 prints over its whole artboard. */
export const print = (material: string | null = "Leinwand 30 x 20") =>
  drawing(
    { width: 300, height: 200, machine: "o1" },
    [
      {
        id: "photo",
        kind: "image",
        name: "photo",
        src: "data:image/png;base64,iVBORw0KGgo=",
        width: 300,
        height: 200,
        transform: IDENTITY,
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
      } as DrawObject,
    ],
    { material },
  );
