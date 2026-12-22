/**
 * The drawings of the guided test of the devices (src/shared/device-test-list.ts), which
 * Promptline makes itself, each in a tab of its own: with the same tool calls that an
 * agent makes, as the sample project, so that what is tested is what the user's own
 * designs go through. Small and quick to make, with something in each that shows a
 * fault: a cross in the middle of a label, a sign that is no mirror image of itself, two
 * lines that meet round a cup, a sharp corner and small words for a blade.
 */
import {
  bladeSettings,
  bladeTools,
  type TestBlade,
  type TestDesign,
} from "../shared/device-tests.ts";
import { History } from "../shared/document/history.ts";
import { MACHINES, type Machine } from "../shared/document/machines.ts";
import type { Document } from "../shared/document/model.ts";
import { startDocument } from "../shared/document/start.ts";
import type { Locale } from "../shared/i18n.ts";
import { encodePng } from "../shared/png.ts";
import { mainLayout } from "./font.ts";
import { TOOLS } from "./mcp/tools.ts";
import { type PictureDecoder, pictureDecoder } from "./print-passes.ts";
import type { ToolCall } from "./sample.ts";

/** The colours of what the C1 and the O1 print, and of the lines that are cut. */
const BLUE = "#1d4ed8";
const ORANGE = "#f97316";
const BLACK = "#000000";
const CUT = "#d6336c";

/** The machine that each drawing starts on. */
const MACHINE: Readonly<Record<TestDesign, string>> = {
  x1: "x1",
  c1: "c1",
  o1: "o1",
  label: "x1",
  cross: "x1",
  crystal: "x1-crystal",
  parts: "o1",
  logo: "o1-small",
  acrylic: "o1-small",
  cup: "o1-rotary",
  "cup-x1": "x1-rotary",
  "marks-x1": "o1",
  "marks-c1": "o1",
  stickers: "c1",
  vinyl: "c1",
  iron: "c1",
  envelope: "c1",
  card: "c1",
  "blade-fine-cut": "c1",
  "blade-deep-cut": "c1",
  "blade-knife": "c1",
  "blade-rotary": "c1",
  "blade-ultrasonic": "c1",
  "blade-chop": "c1",
};

/** The file of the picture of the prints on acrylic, as the tool that places it names it. */
const NIGHT = "night.png";

/**
 * A night of flat colours for the prints on acrylic, 30 mm across at 10 pixels a mm: a
 * sky, a moon, a house on a hill, so that the white behind it leaves the sky out, and
 * its left and its right differ.
 */
export function nightPng(): Uint8Array {
  const side = 300;
  const rgba = new Uint8Array(side * side * 4);
  const colour = (x: number, y: number): readonly [number, number, number] => {
    const inside = (left: number, top: number, right: number, bottom: number) =>
      x >= left && x < right && y >= top && y < bottom;
    if (inside(70, 170, 95, 200) || inside(125, 170, 150, 200)) {
      return [255, 214, 102];
    }
    if (inside(50, 140, 170, 230)) {
      return [185, 28, 28];
    }
    // The roof, a triangle over the house.
    if (y >= 85 && y < 140 && Math.abs(x - 110) <= (y - 85) * 1.25) {
      return [87, 40, 24];
    }
    if (y >= 230 + 14 * Math.sin(x / 45)) {
      return [34, 110, 58];
    }
    if ((x - 225) ** 2 + (y - 75) ** 2 <= 40 ** 2) {
      return [253, 224, 130];
    }
    return [22, 40, 90];
  };
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      rgba.set([...colour(x, y), 255], (y * side + x) * 4);
    }
  }
  return encodePng({ width: side, height: side, rgba });
}

/** The outline of a tag for a key ring, rounded, with a hole at its left, from a corner. */
const tag = (x: number, y: number) =>
  `M${x + 6} ${y}h42a6 6 0 0 1 6 6v18a6 6 0 0 1 -6 6h-42a6 6 0 0 1 -6 -6v-18a6 6 0 0 1 6 -6Z` +
  `M${x + 5} ${y + 15}a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0Z`;

/** What the drawings of the test name in the language of the window. */
type Names = (english: string, german: string) => string;

/** Draws on a new document of the machine of a drawing, which it reads where a step goes by what stands there. */
type Draw = (
  call: ToolCall,
  named: Names,
  drawn: () => Document,
) => Promise<void>;

/** A shape on a layer, its lines cut or its area printed. */
const shape = (call: ToolCall, layer: string, args: Record<string, unknown>) =>
  call("add_shape", { x: 0, y: 0, layer, ...args }).then(
    ({ id }) => id as string,
  );
const line = { fill: null, stroke: CUT, strokeWidth: 0.1 };
const filled = (fill: string) => ({ fill, stroke: null });

/** A new layer of a process, and its id. */
const layerOf = (call: ToolCall, name: string, process: string) =>
  call("add_layer", { name, process }).then(({ id }) => id as string);

/**
 * The shapes that a blade cuts, from a corner: a square, a circle and a star with sharp
 * corners beside each other, and a line of words below, unless they are too fine for it.
 */
async function bladeShapes(
  call: ToolCall,
  layer: string,
  y: number,
  size: number,
  words: string | null,
): Promise<void> {
  const step = size + 10;
  const middle = size / 2;
  await shape(call, layer, {
    kind: "rect",
    x: 10,
    y,
    width: size,
    height: size,
    ...line,
  });
  await shape(call, layer, {
    kind: "ellipse",
    x: 10 + step + middle,
    y: y + middle,
    radiusX: middle,
    radiusY: middle,
    ...line,
  });
  await shape(call, layer, {
    kind: "star",
    x: 10 + 2 * step + middle,
    y: y + middle,
    outer: middle,
    inner: middle * 0.45,
    ...line,
  });
  if (words) {
    await call("add_text", {
      text: words,
      x: 10,
      y: y + size + 6,
      capHeight: size / 4,
      layer,
      ...line,
    });
  }
}

/** The test file of a blade: its shapes cut through, for the fine-point blade kiss cut above them as well. */
const bladeDesign =
  (blade: TestBlade, size: number, words: string | null): Draw =>
  async (call, named) => {
    const [tool] = bladeTools(blade);
    let y = 10;
    if (blade === "fine-cut") {
      await call("update_layer", {
        id: "layer-1",
        name: named("Kiss cut", "Halbschnitt"),
        cutMode: "kiss",
        c1: { tool, ...bladeSettings(blade, "kiss") },
      });
      await bladeShapes(call, "layer-1", y, size, words);
      y += size * 1.5 + 16;
    }
    const through =
      blade === "fine-cut"
        ? await layerOf(call, named("Die cut", "Durchschnitt"), "cut")
        : "layer-1";
    await call("update_layer", {
      id: through,
      ...(blade === "fine-cut" ? { cutMode: "through" } : {}),
      c1: { tool, ...bladeSettings(blade) },
    });
    await bladeShapes(call, through, y, size, words);
  };

/** The print of the O1 with a line to cut round it, on card for the X1 or thinner card for the C1. */
const printAndCut =
  (cutter: "x1" | "c1"): Draw =>
  async (call, named) => {
    // A flag that is no mirror image of itself, and turned over is another.
    await shape(call, "layer-1", {
      kind: "path",
      d: "M40 42H84L74 57L84 72H40Z",
      name: named("Flag", "Fahne"),
      ...filled(BLUE),
    });
    await shape(call, "layer-1", {
      kind: "ellipse",
      x: 52,
      y: 52,
      radiusX: 6,
      radiusY: 6,
      name: named("Sun", "Sonne"),
      ...filled(ORANGE),
    });
    const cut = await layerOf(call, named("Cut", "Schnitt"), "cut");
    await shape(call, cut, {
      kind: "rect",
      x: 34,
      y: 36,
      width: 56,
      height: 42,
      cornerRadius: 4,
      name: named("Rim", "Rand"),
      ...line,
    });
    await call("set_material", { material: "card-1" });
    if (cutter === "c1") {
      await call("set_step", { step: 1, cutter });
    }
  };

/** What each drawing holds; those that aren't here are empty, for the photos and the scans. */
const DRAWINGS: Readonly<Partial<Record<TestDesign, Draw>>> = {
  label: async (call, named) => {
    await call("set_material", { material: "plywood-3" });
    const score = await layerOf(call, named("Score", "Ritzen"), "score");
    await shape(call, score, {
      kind: "path",
      // A frame of 40 × 20 mm with a cross in its middle, to measure from.
      d: "M20 20H60V40H20ZM40 25V35M35 30H45",
      name: named("Label", "Etikett"),
      ...line,
    });
    await call("set_material", { material: "plywood-3" });
  },
  cross: async (call) => {
    await call("set_material", { material: "card-1" });
    await call("add_test_cross", {});
  },
  crystal: async (call, named) => {
    await call("set_crystal", { block: "rectangle-50x80" });
    const star = await shape(call, "layer-1", {
      kind: "star",
      x: 25,
      y: 24,
      outer: 13,
      inner: 6,
      name: named("Star", "Stern"),
      ...filled("#ffffff"),
    });
    await call("place_in_crystal", {
      ids: [star],
      form: "extrude",
      z: 15,
      depth: 6,
    });
    const text = await call("add_text", {
      text: "TEST",
      x: 8,
      y: 50,
      capHeight: 9,
      layer: "layer-1",
      name: named("Words", "Schrift"),
      ...filled("#ffffff"),
    });
    await call("place_in_crystal", {
      ids: [text.id],
      form: "extrude",
      z: 28,
      depth: 6,
    });
  },
  // Three shapes that differ, none its own mirror image, so that one turned over is told,
  // each with its number to print, and three tags alike, which the next tests print on. On the plate of the large board, as the parts then lie on
  // the small one: the X1 cuts the lines alone, and the numbers wait for the scan.
  parts: async (call, named) => {
    await call("set_material", { material: "plywood-3" });
    const cut = await layerOf(call, named("Parts", "Teile"), "cut");
    const parts = [
      ["M10 10H58V26H26V44H10Z", 15, 14],
      ["M66 50V10A36 40 0 0 1 102 50Z", 73, 30],
      ["M110 10H128L150 50H110Z", 117, 30],
    ] as const;
    for (const [at, [d, x, y]] of parts.entries()) {
      await shape(call, cut, {
        kind: "path",
        d,
        name: `${named("Part", "Teil")} ${at + 1}`,
        ...line,
      });
      await call("add_text", {
        text: String(at + 1),
        x,
        y,
        capHeight: 8,
        layer: "layer-1",
        name: `${named("Number", "Nummer")} ${at + 1}`,
        ...filled(BLUE),
      });
    }
    for (const [at, x] of [10, 72, 134].entries()) {
      await shape(call, cut, {
        kind: "path",
        d: tag(x, 62),
        name: `${named("Tag", "Anhänger")} ${at + 1}`,
        ...line,
      });
    }
    await call("set_material", { material: "plywood-3" });
  },
  // A sign that shows whether it is turned or mirrored, small enough for a tag.
  logo: async (call, named) => {
    const flag = await shape(call, "layer-1", {
      kind: "path",
      d: "M20 20H44L38 28L44 36H20Z",
      name: named("Flag", "Fahne"),
      ...filled(BLUE),
    });
    const sun = await shape(call, "layer-1", {
      kind: "ellipse",
      x: 27,
      y: 25,
      radiusX: 3,
      radiusY: 3,
      name: named("Sun", "Sonne"),
      ...filled(ORANGE),
    });
    await call("group_objects", {
      ids: [flag, sun],
      name: named("Sign", "Zeichen"),
    });
  },
  acrylic: async (call, named) => {
    const { id } = await call("add_picture", {
      file: NIGHT,
      x: 15,
      y: 15,
      width: 60,
      name: named("Night", "Nacht"),
    });
    await call("add_print_pass", { id, preset: "acrylic" });
    // No white behind the sky, which stays clear; it is one area, so one point takes it.
    const sky = { take_off: [[20, 20]], tolerance: 10 };
    await call("set_pass_mask", { id, print: 2, ...sky });
    // Varnish on the same places, for the test that aligns the picture to its print.
    await call("add_print_pass", { id, ink: "varnish" });
    await call("set_pass_mask", { id, print: 3, start: "all", ...sky });
    await call("update_print_pass", { id, print: 3, finish: "gloss" });
  },
  cup: async (call, named) => {
    const top = 80;
    const round = Math.round(top * Math.PI * 100) / 100;
    await call("set_cup", { top, length: 80 });
    for (const x of [0, round - 0.6]) {
      await shape(call, "layer-1", {
        kind: "rect",
        x,
        y: 10,
        width: 0.6,
        height: 60,
        name: `${named("Seam", "Naht")} ${x === 0 ? 1 : 2}`,
        ...filled(BLACK),
      });
    }
    await call("add_text", {
      text: named("TOP", "OBEN"),
      x: 20,
      y: 12,
      capHeight: 10,
      layer: "layer-1",
      name: named("Top", "Oben"),
      ...filled(BLUE),
    });
    await shape(call, "layer-1", {
      kind: "path",
      d: "M110 60H150L140 45L150 30H110Z",
      name: named("Flag", "Fahne"),
      ...filled(ORANGE),
    });
  },
  "cup-x1": async (call, named) => {
    const top = 80;
    const round = Math.round(top * Math.PI * 100) / 100;
    await call("set_cup", { machine: "x1-rotary", top, length: 80 });
    const engrave = await layerOf(
      call,
      named("Engrave", "Gravieren"),
      "engrave-vector",
    );
    // A line all round, whose ends meet on the back, and an arrow to the rim with an L
    // beside it on the front, so that a design turned or mirrored is told.
    await shape(call, engrave, {
      kind: "rect",
      x: 0,
      y: 60,
      width: round,
      height: 0.5,
      name: named("All round", "Rundum"),
      ...filled(BLACK),
    });
    await shape(call, engrave, {
      kind: "path",
      d: "M110 50V30H102L115 14L128 30H120V50ZM134 50V20H139V45H150V50Z",
      name: named("Arrow", "Pfeil"),
      ...filled(BLACK),
    });
  },
  "marks-x1": printAndCut("x1"),
  "marks-c1": printAndCut("c1"),
  // Two sheets on one of A5: kiss cut above, cut out one by one with a tab below.
  stickers: async (call, named, drawn) => {
    const print = await layerOf(call, named("Print", "Druck"), "print-and-cut");
    const sheet = async (
      fill: string,
      name: string,
      how: Record<string, unknown>,
    ) => {
      const face = await shape(call, print, {
        kind: "ellipse",
        x: 22,
        y: 22,
        radiusX: 15,
        radiusY: 15,
        name: `${name} ${named("print", "Druck")}`,
        ...filled(fill),
      });
      const rim = await shape(call, "layer-1", {
        kind: "ellipse",
        x: 22,
        y: 22,
        radiusX: 15,
        radiusY: 15,
        name: `${name} ${named("cut", "Schnitt")}`,
        ...line,
      });
      await call("add_sticker_sheet", {
        ids: [face, rim],
        size: "custom",
        width: 125,
        height: 60,
        marks: false,
        ...how,
      });
    };
    await sheet(ORANGE, named("Loose", "Einzeln"), {
      cut: "through",
      peel: "tab",
    });
    // A sheet comes to the top left: this one goes below, where the next leaves it room.
    for (const { id, transform } of Object.values(drawn().objects)) {
      await call("update_object", { id, y: transform[5] + 70 });
    }
    await sheet(BLUE, named("Sheet", "Bogen"), { cut: "kiss" });
    // The lowest layer is the first of the job: the ink before the knife.
    await call("move_layer", { id: print, position: 99 });
  },
  // Half a sun on a hill: the two colours meet along one line of 44 mm, where a gap or
  // an overlap shows.
  vinyl: async (call, named) => {
    const sun = await shape(call, "layer-1", {
      kind: "path",
      d: "M38 67A22 22 0 0 1 82 67Z",
      name: named("Sun", "Sonne"),
      ...filled(ORANGE),
    });
    const hill = await shape(call, "layer-1", {
      kind: "path",
      d: "M20 95L38 67H82L100 95Z",
      name: named("Hill", "Berg"),
      ...filled(BLUE),
    });
    await call("make_vinyl", { ids: [sun, hill] });
  },
  iron: async (call, named) => {
    const letter = await shape(call, "layer-1", {
      kind: "path",
      d: "M20 20H60V32H34V44H52V56H34V80H20Z",
      name: "F",
      ...filled(ORANGE),
    });
    const star = await shape(call, "layer-1", {
      kind: "star",
      x: 85,
      y: 62,
      outer: 18,
      inner: 8,
      name: named("Star", "Stern"),
      ...filled(ORANGE),
    });
    await call("make_vinyl", {
      ids: [letter, star],
      align: "none",
      iron: true,
    });
    await call("add_iron_on_template", {
      garment: "tote",
      guide: false,
      language: named("en", "de"),
    });
  },
  envelope: async (call, named) => {
    await call("add_folding", {
      kind: "envelope",
      width: 90,
      height: 60,
      name: named("Envelope", "Umschlag"),
      text: named(
        "Promptline\n1 Test Street\n12345 Testville",
        "Promptline\nTestweg 1\n12345 Teststadt",
      ),
      tool: "pen-line",
    });
    // The outline last, so that the paper lies whole under the pen and the folds.
    await call("move_layer", { id: "layer-1", position: 0 });
  },
  card: async (call, named) => {
    await call("add_folding", {
      kind: "card",
      width: 90,
      height: 60,
      name: named("Card", "Karte"),
      text: "Promptline",
      tool: "foil-line",
      foil: "gold",
    });
    await call("move_layer", { id: "layer-1", position: 0 });
  },
  "blade-fine-cut": bladeDesign("fine-cut", 32, "Abc 123"),
  "blade-deep-cut": bladeDesign("deep-cut", 40, "Abc 123"),
  "blade-knife": bladeDesign("knife", 40, "Abc"),
  // A wheel can't turn in small letters, so it cuts larger shapes and no words.
  "blade-rotary": bladeDesign("rotary", 65, null),
  "blade-ultrasonic": bladeDesign("ultrasonic", 40, "Abc"),
  "blade-chop": async (call, named) => {
    const [chop, punch] = bladeTools("chop");
    await call("update_layer", {
      id: "layer-1",
      name: named("Chop", "Hacken"),
      c1: { tool: chop, ...bladeSettings("chop") },
    });
    const other = await layerOf(call, named("Punch", "Stanzen"), "cut");
    await call("update_layer", {
      id: other,
      c1: { tool: punch, ...bladeSettings("chop") },
    });
    for (const [layer, x] of [
      ["layer-1", 10],
      [other, 60],
    ] as const) {
      await shape(call, layer, {
        kind: "rect",
        x,
        y: 10,
        width: 40,
        height: 40,
        ...line,
      });
    }
  },
};

/**
 * The drawings that the fine-point blade cuts: each of their cuts takes the values of its
 * test file, as xTool Studio's own for a new cut, 50 g, go through no card.
 */
const FINE: readonly TestDesign[] = [
  "c1",
  "marks-c1",
  "stickers",
  "vinyl",
  "iron",
  "envelope",
  "card",
];

/** A drawing of the test in a language, made step by step as an agent would make it. */
export async function testDesignDocument(
  design: TestDesign,
  language: Locale,
  decodePicture: PictureDecoder = pictureDecoder(),
): Promise<Document> {
  const machine = MACHINES.find(({ id }) => id === MACHINE[design]) as Machine;
  const start = startDocument(language, machine);
  // Its machine by name, as a device chosen in the sheet names it, not by its size alone:
  // the O1's prints and the steps of several devices go by that.
  const history = new History({
    ...start,
    artboard: { ...start.artboard, machine: machine.id },
  });
  history.layout = mainLayout;
  const workspace = {
    history,
    client: "Promptline",
    changed: () => {},
    decodePicture,
    attachment: nightPng,
  };
  const call: ToolCall = async (name, args) => {
    const tool = TOOLS.find(
      (each) => each.name === name,
    ) as (typeof TOOLS)[number];
    return (await tool.run(workspace, args as never)) as Record<
      string,
      unknown
    >;
  };
  await DRAWINGS[design]?.(
    call,
    (english, german) => (language === "de" ? german : english),
    () => history.document,
  );
  for (const { id, process, cutMode } of FINE.includes(design)
    ? history.document.layers
    : []) {
    if (process === "cut") {
      const cut = cutMode === "kiss" ? "kiss" : "through";
      await call("update_layer", {
        id,
        c1: { tool: "fine-cut", ...bladeSettings("fine-cut", cut) },
      });
    }
  }
  return history.document;
}
