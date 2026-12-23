import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aciColor, importDxf } from "../src/shared/document/dxf-import.ts";
import {
  hueName,
  IMPORT_WORDS,
  importEdit,
  MOST_LAYERS,
  planImport,
} from "../src/shared/document/import-plan.ts";
import { namedProcess } from "../src/shared/document/layer-words.ts";
import { MACHINES } from "../src/shared/document/machines.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { startDocument } from "../src/shared/document/start.ts";
import { documentSvg } from "../src/shared/document/svg.ts";
import { importSvg } from "../src/shared/document/svg-import.ts";

const sheet = createDocument({ width: 300, height: 200 });
const svg = (body: string, attributes = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100mm" height="100mm"${attributes}>${body}</svg>`;
/** A square of so many mm in a style. */
const square = (size: number, style: string, at = 0) =>
  `<rect x="${at}" y="${at}" width="${size}" height="${size}" style="${style}"/>`;
const line = (color: string, width = 0.1) =>
  `fill:none;stroke:${color};stroke-width:${width}`;

/** The layers that a file comes onto, each as its name, its process and how many shapes it takes. */
function layersOf(
  markup: string,
  document: Document = sheet,
  read = importSvg,
): string[] {
  const made = importEdit(document, read(markup), "Lid.svg");
  // The step fits the document, and each layer holds what it says.
  const after = applyAll(document, [...made.operations]).document;
  return made.layers.map(({ id, name, process, objects }) => {
    const layer = after.layers.find((each) => each.id === id);
    assert.equal(layer?.objects.length, objects);
    assert.equal(layer?.process, process);
    return `${name}: ${process} ${objects}`;
  });
}

/** A file of DXF from its layers, its blocks and its entities, each a row of codes and values. */
function dxf(
  entities: readonly string[],
  layers: readonly string[] = [],
  blocks: readonly string[] = [],
): string {
  const rows = [
    "0 SECTION 2 TABLES 0 TABLE 2 LAYER",
    ...layers.map((each) => `0 LAYER 2 ${each}`),
    "0 ENDTAB 0 ENDSEC 0 SECTION 2 BLOCKS",
    ...blocks,
    "0 ENDSEC 0 SECTION 2 ENTITIES",
    ...entities,
    "0 ENDSEC 0 EOF",
  ];
  return rows.flatMap((row) => row.split(" ")).join("\n");
}

describe("what the machine does with a file that comes in", () => {
  it("cuts the outlines of a file of one kind of line, whatever its colour", () => {
    for (const color of ["#000", "#f00", "#00f", "#00ff00"]) {
      assert.deepEqual(layersOf(svg(square(20, line(color)))), ["Lid: cut 1"]);
    }
  });

  it("cuts red, scores blue, and engraves areas, the areas lowest", () => {
    const file = svg(
      square(80, line("#ff0000")) +
        square(60, line("blue")) +
        square(5, line("blue")) +
        square(10, "fill:#000"),
    );
    assert.deepEqual(layersOf(file), [
      "Filled areas (Lid): engrave-vector 1",
      "Blue lines (Lid): score 2",
      "Red lines (Lid): cut 1",
    ]);
    // The outline that is cut keeps its colour, and an area to cut becomes its outline.
    const made = importEdit(sheet, importSvg(file), "Lid.svg");
    const styles = made.operations.flatMap((operation) =>
      operation.type === "add-object" ? [operation.object.style] : [],
    );
    assert.deepEqual(styles.at(-1), {
      fill: null,
      stroke: "#ff0000",
      strokeWidth: 0.1,
    });
    assert.equal(styles[0]?.fill, "#000000");
    assert.equal(made.label, "Import Lid.svg");
  });

  it("scores what is black beside red, and cuts what is black beside blue or green", () => {
    const beside = (color: string) =>
      layersOf(svg(square(80, line("black")) + square(20, line(color))));
    assert.deepEqual(beside("red"), [
      "Black lines (Lid): score 1",
      "Red lines (Lid): cut 1",
    ]);
    assert.deepEqual(beside("blue"), [
      "Blue lines (Lid): score 1",
      "Black lines (Lid): cut 1",
    ]);
    assert.deepEqual(beside("lime"), [
      "Green lines (Lid): score 1",
      "Black lines (Lid): cut 1",
    ]);
  });

  it("cuts the colour that lies round the others where no colour says it", () => {
    assert.deepEqual(
      layersOf(
        svg(
          square(90, line("blue")) +
            square(20, line("lime")) +
            square(60, line("magenta")),
        ),
      ),
      [
        "Blue lines (Lid): score 1",
        "Green lines (Lid): score 1",
        "Pink lines (Lid): cut 1",
      ],
    );
    // A line without a size reaches nowhere.
    assert.deepEqual(
      layersOf(
        svg(
          `<path d="M1 1" style="${line("lime")}"/>${square(60, line("magenta"))}`,
        ),
      ),
      ["Green lines (Lid): score 1", "Pink lines (Lid): cut 1"],
    );
  });

  it("scores dashed lines, and engraves lines drawn to be seen beside hairlines", () => {
    assert.deepEqual(
      layersOf(
        svg(
          `<g stroke-dasharray="4 2">${square(30, line("red"))}</g>` +
            square(20, `${line("red")};stroke-dasharray:none`) +
            square(20, `${line("red")};stroke-dasharray:inherit`) +
            square(20, `${line("red")};stroke-dasharray:0`),
        ),
      ),
      ["Dashed lines (Lid): score 1", "Red lines (Lid): cut 3"],
    );
    assert.deepEqual(
      layersOf(svg(square(30, line("black")) + square(20, line("black", 1.5)))),
      ["Wide lines (Lid): engrave-raster 1", "Black lines (Lid): cut 1"],
    );
    // Lines that are all as wide are the drawing itself.
    assert.deepEqual(layersOf(svg(square(20, line("black", 1.5)))), [
      "Lid: cut 1",
    ]);
  });

  it("engraves a picture as one, its lines too, and what is light in it stays light", () => {
    const face =
      square(50, "fill:#c08040;stroke:#000;stroke-width:1") +
      square(10, "fill:#fff;stroke:none", 20) +
      square(5, line("#000", 1), 30);
    assert.deepEqual(layersOf(svg(face)), ["Lid: engrave-raster 3"]);
    assert.deepEqual(layersOf(svg(`${face}${square(60, line("red"))}`)), [
      "Filled areas (Lid): engrave-raster 3",
      "Red lines (Lid): cut 1",
    ]);
    // White with a line round it is the paper that a part is drawn on.
    assert.deepEqual(
      layersOf(svg(square(50, "fill:#fff;stroke:#000;stroke-width:0.1"))),
      ["Lid: cut 1"],
    );
  });

  it("does nothing with what has no colour, such as the frame of a page", () => {
    assert.deepEqual(
      layersOf(svg(square(99, "fill:none") + square(50, line("black")))),
      ["Without a colour (Lid): none 1", "Black lines (Lid): cut 1"],
    );
  });

  it("goes by the names of the layers of Inkscape and Illustrator", () => {
    const layer = (name: string, body: string) =>
      `<g inkscape:groupmode="layer" inkscape:label="${name}">${body}</g>`;
    assert.deepEqual(
      layersOf(
        svg(
          layer("Schnittlinien", square(80, "fill:#000")) +
            layer("Gravur", square(20, "fill:#000") + square(9, line("#0a0"))) +
            layer("Hilfslinien", square(70, line("red"))) +
            layer("Parts", square(60, line("red")) + square(7, line("#000"))) +
            layer(
              "Text",
              `<g id="Falz"><g id="a">${square(8, line("red"))}</g></g>`,
            ),
        ),
      ),
      [
        "Hilfslinien (Lid): none 1",
        "Gravur, Filled areas (Lid): engrave-vector 1",
        "Gravur, Green lines (Lid): engrave-vector 1",
        "Parts, Black lines (Lid): score 1",
        "Falz (Lid): score 1",
        "Schnittlinien (Lid): cut 1",
        "Parts, Red lines (Lid): cut 1",
      ],
    );
    // Dashes on a layer to engrave are engraved; a layer named for cutting takes the rest its cut.
    assert.deepEqual(
      layersOf(
        svg(
          layer("cut", square(80, line("#000"))) +
            layer(
              "Etch",
              `<g stroke-dasharray="1">${square(9, line("#000"))}</g>`,
            ) +
            square(50, line("#000")),
        ),
      ),
      [
        "Etch (Lid): engrave-vector 1",
        "Black lines (Lid): score 1",
        "cut (Lid): cut 1",
      ],
    );
  });

  it("takes back what Promptline exported as it was", () => {
    const started = startDocument("en", MACHINES[0]);
    const [cut, engrave] = started.layers;
    const drawn = (id: string, process: DrawObject["process"]) =>
      ({
        id,
        name: id,
        kind: "rect",
        transform: [1, 0, 0, 1, 5, 5],
        style: { fill: null, stroke: "#00ff00", strokeWidth: 0.1 },
        process,
        width: 10,
        height: 10,
        cornerRadius: 0,
      }) as DrawObject;
    const { document } = applyAll(started, [
      {
        type: "add-object",
        layer: cut?.id as string,
        index: 0,
        object: drawn("a", null),
      },
      {
        type: "add-object",
        layer: engrave?.id as string,
        index: 0,
        object: drawn("b", null),
      },
      {
        type: "add-object",
        layer: engrave?.id as string,
        index: 1,
        object: drawn("c", "score"),
      },
    ]);
    assert.deepEqual(layersOf(documentSvg(document).svg), [
      "Engrave, Green lines (Lid): engrave-vector 1",
      "Engrave, Green lines 2 (Lid): score 1",
      "Cut (Lid): cut 1",
    ]);
  });

  it("knows the colours of Boxes.py, whose inner cuts are blue and whose notes are red", () => {
    const note =
      "<!--\nCreated with Boxes.py (https://boxes.hackerspace-bamberg.de/)\n-->";
    assert.deepEqual(
      layersOf(
        `${note}${svg(
          square(80, line("rgb(0,0,0)")) +
            square(10, line("rgb(0,0,255)")) +
            square(9, line("rgb(255,0,0)")) +
            square(8, line("rgb(0,255,0)")),
        )}`,
      ),
      [
        "Red lines (Lid): none 1",
        "Green lines (Lid): score 1",
        "Black lines (Lid): cut 1",
        "Blue lines (Lid): cut 1",
      ],
    );
  });

  it("prints on the O1, cuts each colour on the C1, and engraves in a crystal", () => {
    const on = (id: string) =>
      startDocument(
        "en",
        MACHINES.find((machine) => machine.id === id),
      );
    const layer = (name: string, body: string) => `<g id="${name}">${body}</g>`;
    const file = svg(
      square(80, line("red")) +
        square(40, "fill:#00f") +
        square(99, "fill:none") +
        layer("cut", square(70, "fill:#000")) +
        layer("score", square(60, line("#000"))) +
        layer("engrave", square(50, "fill:#0f0")) +
        layer("guides", square(50, "fill:#0f0")) +
        `<g stroke-dasharray="1">${square(5, line("#000"))}</g>`,
    );
    assert.deepEqual(layersOf(file, on("o1")), [
      "Without a colour (Lid): none 1",
      "guides (Lid): none 1",
      "Drawing (Lid): print-and-cut 3",
      "engrave (Lid): print-and-cut 1",
      "score (Lid): score 1",
      "cut (Lid): cut 1",
    ]);
    assert.deepEqual(layersOf(file, on("c1")), [
      "Without a colour (Lid): none 1",
      "guides (Lid): none 1",
      "engrave (Lid): engrave-vector 1",
      "score (Lid): score 1",
      "Dashed lines (Lid): score 1",
      "Red lines (Lid): cut 1",
      "Blue lines (Lid): cut 1",
      "cut (Lid): cut 1",
    ]);
    assert.deepEqual(layersOf(file, on("x1-crystal")).slice(2), [
      "Drawing (Lid): engrave-raster 3",
      "cut (Lid): engrave-raster 1",
      "score (Lid): engrave-raster 1",
      "engrave (Lid): engrave-raster 1",
    ]);
  });

  it("brings the layers of a DXF, its dashes and its centres, and the blocks as groups", () => {
    const text = dxf(
      [
        "0 CIRCLE 8 Outline 10 50 20 50 40 50",
        "0 CIRCLE 8 Engrave 10 50 20 50 40 20",
        "0 LINE 8 0 6 DASHED 10 0 20 0 11 9 21 0",
        "0 LINE 8 Axis 10 0 20 50 11 100 21 50",
        "0 INSERT 2 Bolt 8 Outline 10 20 20 20",
        "0 INSERT 2 Bolt 8 Outline 10 80 20 20",
        "0 INSERT 2 *U3 8 Outline 6 HIDDEN 10 50 20 20",
        "0 INSERT 2 Dot 10 50 20 80",
      ],
      ["Outline 62 1", "Engrave 62 7", "Axis 62 3 6 CENTER2"],
      [
        "0 BLOCK 2 Bolt 0 CIRCLE 8 0 40 2 0 CIRCLE 8 0 40 1 0 INSERT 2 Dot 0 ENDBLK",
        "0 BLOCK 2 *U3 0 LINE 6 BYBLOCK 11 5 21 0 0 LINE 6 BYLAYER 11 0 21 5 0 ENDBLK",
        "0 BLOCK 2 Dot 0 CIRCLE 40 0.5 0 LINE 6 BYBLOCK 11 1 21 1 0 ENDBLK",
      ],
    );
    assert.deepEqual(layersOf(text, sheet, importDxf), [
      "Axis (Lid): none 1",
      "Engrave (Lid): engrave-vector 1",
      "Dashed lines (Lid): score 1",
      "Outline, Dashed lines (Lid): score 1",
      "Black lines (Lid): score 2",
      "Outline, Red lines (Lid): cut 10",
    ]);
    const made = importEdit(sheet, importDxf(text), "Plate.DXF");
    const { document } = applyAll(sheet, [...made.operations]);
    const members = Object.values(document.groups ?? {}).map(
      ({ id, name }) =>
        `${name} ${Object.values(document.objects).filter((each) => each.group === id).length}`,
    );
    // A block in a block is a part of the one that the drawing inserts.
    assert.deepEqual(members, ["Bolt 4", "Bolt 4", "Block 3 2", "Dot 2"]);
    assert.equal(made.layers[0]?.name, "Axis (Plate)");
  });

  it("cuts no centre line on the C1 either", () => {
    const text = dxf([
      "0 LINE 6 CENTER 11 5 21 0",
      "0 CIRCLE 10 5 20 5 40 2",
      "0 LINE 8 Cut 6 CENTER 11 0 21 9",
    ]);
    const cutter = startDocument(
      "en",
      MACHINES.find(({ id }) => id === "c1"),
    );
    assert.deepEqual(layersOf(text, cutter, importDxf), [
      "Centre lines (Lid): none 1",
      "Black lines (Lid): cut 1",
      "Cut (Lid): cut 1",
    ]);
  });

  it("leaves a block of one shape without a group, and names one without a name", () => {
    const text = dxf(
      ["0 INSERT 2 Hole 10 5", "0 INSERT 10 5"],
      [],
      [
        "0 BLOCK 2 Hole 0 CIRCLE 40 2 0 ENDBLK",
        "0 BLOCK 1 x 0 CIRCLE 40 2 0 CIRCLE 40 3 0 ENDBLK",
      ],
    );
    const { operations } = importEdit(sheet, importDxf(text), "Plate.dxf");
    assert.deepEqual(
      operations.flatMap((each) =>
        each.type === "add-group" ? [each.group.name] : [],
      ),
      ["Block 2"],
    );
  });

  it("comes in by its colours alone where a file has too many layers, and by few of them then", () => {
    const circles = (color: (at: number) => string) =>
      dxf(
        Array.from(
          { length: MOST_LAYERS + 6 },
          (_, at) => `0 CIRCLE 8 L${at} ${color(at)} 10 ${at} 40 1`,
        ),
      );
    assert.deepEqual(
      layersOf(
        circles((at) => `62 ${(at % 2) + 1}`),
        sheet,
        importDxf,
      ),
      ["Yellow lines (Lid): score 15", "Red lines (Lid): cut 15"],
    );
    const shades = planImport(
      sheet,
      importDxf(circles((at) => `420 ${0xff0000 + at}`)),
    );
    assert.deepEqual(
      shades.map(({ color, shapes }) => [color, shapes.length]),
      [["#e03131", 30]],
    );
  });

  it("gives two shades of a colour names of their own", () => {
    assert.deepEqual(
      layersOf(svg(square(80, line("#f00")) + square(60, line("#e03131")))),
      ["Red lines (Lid): cut 1", "Red lines 2 (Lid): cut 1"],
    );
  });

  it("reads what the name of a layer says", () => {
    const said: Record<string, string | null> = {
      Cut: "cut",
      CUT_OUTSIDE: "cut",
      "cut-lines": "cut",
      Ausschnitt: "cut",
      Découpe: "cut",
      innerCut: "cut",
      Fold: "score",
      Falzlinien: "score",
      "Kiss Cut": "score",
      Score: "score",
      Engraving: "engrave",
      "02 Gravur": "engrave",
      Bemaßung: "none",
      Defpoints: "none",
      "Do not cut": "none",
      "nicht schneiden": "none",
      "Cut and engrave": null,
      "Layer 1": null,
      Scorpion: null,
      Gravity: null,
      Shortcut: null,
      "": null,
    };
    for (const [name, process] of Object.entries(said)) {
      assert.equal(namedProcess(name), process, name);
    }
  });

  it("names a colour by its hue", () => {
    const names: Record<string, string> = {
      "#ff0000": "red",
      "#a00000": "red",
      "#ffc9c9": "pink",
      "#d6336c": "pink",
      "#f08c00": "orange",
      "#8b4513": "brown",
      "#ffff00": "yellow",
      "#00ff00": "green",
      "#00ffff": "turquoise",
      "#0000ff": "blue",
      "#1c7ed6": "blue",
      "#7048e8": "purple",
      "#ff00ff": "pink",
      "#231f20": "black",
      "#808080": "grey",
      "#fefefe": "white",
    };
    for (const [color, name] of Object.entries(names)) {
      assert.equal(hueName(color), name, color);
    }
    assert.equal(IMPORT_WORDS.colors.turquoise, "Turquoise");
  });

  it("knows the colours of AutoCAD by their numbers", () => {
    assert.deepEqual([1, 5, 7, 10, 30, 50, 170, 250, 999].map(aciColor), [
      "#ff0000",
      "#0000ff",
      "#000000",
      "#ff0000",
      "#ff8000",
      "#ffff00",
      "#0000ff",
      "#000000",
      "#000000",
    ]);
    assert.equal(aciColor(11), "#ff8080");
    assert.equal(aciColor(94), "#007f00");
  });
});
