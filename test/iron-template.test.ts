import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ironTemplateSheetHtml,
  readIronTemplateSheet,
} from "../src/renderer/iron-template-sheet.ts";
import {
  GUIDE_PICTURE,
  ironGuideHtml,
  ironGuideSteps,
  ironTemplateNamesOf,
  stepPicture,
} from "../src/shared/document/iron-guide.ts";
import {
  centroid,
  colorName,
  DEFAULT_IRON_TEMPLATE,
  defaultGarmentSize,
  fitsWindow,
  GARMENT_SIZES,
  garmentSizes,
  grown,
  IRON_GARMENTS,
  type IronTemplate,
  inside,
  ironLayers,
  ironTemplateEdit,
  ironTemplateProblem,
  labelled,
  notched,
  otherWays,
  outlinePath,
  placesOnShirt,
  sampled,
  staysOn,
  TEMPLATE_MATERIALS,
  templateMachine,
  templatePlan,
} from "../src/shared/document/iron-template.ts";
import {
  DEFAULT_MODULES,
  type Material,
  materialOf,
  type ProcessModules,
} from "../src/shared/document/materials.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import {
  STENCIL_SLOT,
  stencilKnows,
  stencilOutlines,
  stencilWidth,
} from "../src/shared/document/stencil-font.ts";
import { vinylEdit } from "../src/shared/document/vinyl.ts";
import { objectLines } from "../src/shared/document/weeding.ts";
import { decodePng } from "../src/shared/png.ts";
import { germanRefusal } from "./refused.ts";

const C1 = { width: 304.8, height: 304.8, machine: "c1" } as const;

const STAR =
  "M 25 0 L 31 18 L 50 18 L 35 29 L 41 47 L 25 36 L 9 47 L 15 29 L 0 18 L 19 18 Z";

/** A shape of a colour on the artboard. */
function star(id: string, x: number, y: number, color: string): DrawObject {
  return {
    id,
    kind: "path",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: { fill: color, stroke: null, strokeWidth: 0 },
    process: null,
    d: STAR,
  };
}
function dot(
  id: string,
  x: number,
  y: number,
  radius: number,
  color: string,
): DrawObject {
  return {
    id,
    kind: "ellipse",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: { fill: color, stroke: null, strokeWidth: 0 },
    process: null,
    radiusX: radius,
    radiusY: radius,
  };
}

/** A two-colour design, a red star and a blue dot, cut in heat transfer vinyl. */
function twoColours(artboard: object = C1): Document {
  const drawn = applyAll(createDocument(artboard as never), [
    {
      type: "add-layer",
      layer: {
        id: "design",
        name: "Design",
        visible: true,
        locked: false,
        process: "cut",
        objects: [],
      },
      index: 1,
    },
    {
      type: "add-object",
      layer: "design",
      index: 0,
      object: star("star", 60, 60, "#e03131"),
    },
    {
      type: "add-object",
      layer: "design",
      index: 1,
      object: dot("dot", 85, 85, 6, "#1971c2"),
    },
  ]).document;
  return applyAll(
    drawn,
    vinylEdit(drawn, ["star", "dot"], {
      align: "none",
      weeding: "none",
      margin: 3,
      iron: true,
    }).operations,
  ).document;
}

/** A round badge on transfer paper: its print and a contour round it. */
function badge(
  material: "dark-paper" | "light-paper",
  contour = 16,
  print: DrawObject = dot("print-dot", 80, 80, 13, "#2f9e44"),
): Document {
  return applyAll(createDocument(C1), [
    {
      type: "add-layer",
      layer: {
        id: "print",
        name: "Print",
        visible: true,
        locked: false,
        process: "print-and-cut",
        ironOn: material,
        objects: [],
      },
      index: 1,
    },
    {
      type: "add-layer",
      layer: {
        id: "cut",
        name: "Cut",
        visible: true,
        locked: false,
        process: "cut",
        ironOn: material,
        objects: [],
      },
      index: 2,
    },
    { type: "add-object", layer: "print", index: 0, object: print },
    {
      type: "add-object",
      layer: "cut",
      index: 0,
      object: {
        ...dot("contour", 80, 80, contour, "#000000"),
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      },
    },
  ]).document;
}

const kids: IronTemplate = DEFAULT_IRON_TEMPLATE;

/** Whether each window of a plan takes its own piece the right way round. */
function eachFits(plan: ReturnType<typeof templatePlan>): void {
  for (const sheet of plan.sheets) {
    for (const window of sheet.windows) {
      assert.ok(fitsWindow(window.outline, window.window), `${window.number}`);
      // A piece is never larger than its window, which is the piece grown a little.
      assert.ok(
        window.window.every((point) => !inside(window.outline, point)),
        `${window.number} grown`,
      );
    }
  }
}

describe("the choices of an iron-on template", () => {
  it("knows garments, sizes, places and materials", () => {
    for (const garment of IRON_GARMENTS) {
      assert.ok(garmentSizes(garment).includes(defaultGarmentSize(garment)));
      assert.ok(Object.keys(GARMENT_SIZES[garment]).length > 0);
    }
    assert.equal(defaultGarmentSize("tshirt-adult"), "M");
    assert.equal(defaultGarmentSize("tote"), garmentSizes("tote")[0]);
    assert.equal(placesOnShirt("tshirt-kids"), true);
    assert.equal(placesOnShirt("cap"), false);
    assert.deepEqual(
      TEMPLATE_MATERIALS.map((material) => [
        staysOn(material),
        templateMachine(material),
      ]),
      [
        [true, "c1"],
        [false, "c1"],
        [false, "x1"],
        [false, "x1"],
      ],
    );
  });

  it("refuses wrong choices", () => {
    assert.equal(ironTemplateProblem(kids), null);
    const wrong: [Partial<IronTemplate>, RegExp][] = [
      [{ garment: "sock" as never }, /is for/],
      [{ size: "XXXL" }, /sizes/],
      [{ placement: "sleeve" as never }, /placed on/],
      [{ material: "felt" as never }, /made of/],
      [{ clearance: 0.1 }, /room around/],
      [{ clearance: Number.NaN }, /room around/],
      [{ distance: 5 }, /distance/],
      [{ distance: Number.POSITIVE_INFINITY }, /distance/],
      [{ width: 50 }, /width/],
      [{ width: Number.NaN }, /width/],
    ];
    for (const [patch, message] of wrong) {
      assert.match(
        ironTemplateProblem({ ...kids, ...patch }) as string,
        message,
      );
    }
    assert.throws(
      () => templatePlan(twoColours(), { ...kids, size: "S" }),
      /The template is wrong/,
    );
  });

  it("names the colour nearest", () => {
    assert.equal(colorName("#e03131"), "red");
    assert.equal(colorName("#1A70C0"), "blue");
    assert.equal(colorName("red"), "black");
  });
});

describe("the geometry of windows", () => {
  const square: Point[] = [
    [0, 0],
    [20, 0],
    [20, 20],
    [0, 20],
  ];
  const triangle: Point[] = [
    [0, 0],
    [30, 0],
    [5, 12],
  ];

  it("grows an outline by the clearance, all round", () => {
    const window = grown(square, 0.4);
    assert.ok(window.every((point) => !inside(square, point)));
    assert.ok(fitsWindow(square, window));
    assert.equal(
      fitsWindow(square, grown(square, 0.4), { turn: 45, mirrored: false }),
      false,
    );
    // Turned the other way round, a reflex corner is trimmed, not crossed.
    const arrow: Point[] = [
      [0, 0],
      [20, 10],
      [0, 20],
      [6, 10],
    ];
    assert.ok(fitsWindow(arrow, grown(arrow, 0.5)));
    assert.ok(
      fitsWindow([...arrow].reverse(), grown([...arrow].reverse(), 0.5)),
    );
    // A sharp tip is cut off with a miter rather than run far out.
    const needle: Point[] = [
      [0, 0],
      [60, 2],
      [0, 4],
    ];
    const tip = grown(needle, 0.5);
    assert.ok(Math.max(...tip.map(([x]) => x)) < 63);
    assert.ok(sampled(square).length > square.length);
    assert.ok(sampled(square, 0.01, 50).length <= 60);
  });

  it("finds the other ways round that a piece drops into its window", () => {
    assert.deepEqual(otherWays(square, grown(square, 0.4)), [
      { turn: 88, mirrored: false },
    ]);
    assert.deepEqual(otherWays(triangle, grown(triangle, 0.4)), []);
    // An isosceles triangle turns over into its own window.
    const roof: Point[] = [
      [0, 0],
      [30, 0],
      [15, 10],
    ];
    assert.deepEqual(otherWays(roof, grown(roof, 0.4))[0]?.mirrored, true);
  });

  it("cuts a notch into the margin of a printed piece so that it turns only one way", () => {
    const circle = objectLines(dot("c", 0, 0, 16, "#000000")).at(0)
      ?.points as Point[];
    const print = objectLines(dot("p", 0, 0, 13, "#000000")).at(0)
      ?.points as Point[];
    const cut = notched(circle, [print], 0.4) as Point[];
    assert.ok(cut);
    const window = grown(cut, 0.4);
    assert.ok(fitsWindow(cut, window));
    assert.deepEqual(otherWays(cut, window), []);
    // Too little margin, a piece too small, and print that covers it all.
    assert.equal(
      notched(
        circle,
        [objectLines(dot("p", 0, 0, 15.5, "#000000")).at(0)?.points as Point[]],
        0.4,
      ),
      null,
    );
    assert.equal(
      notched(
        [
          [0, 0],
          [2, 0],
          [2, 2],
        ],
        [],
        0.4,
      ),
      null,
    );
    // A picture's box is kept clear as a print area too: a notch keeps out of a square.
    const box: Point[] = [
      [-11, -11],
      [11, -11],
      [11, 11],
      [-11, 11],
    ];
    assert.ok(notched(circle, [box], 0.4));
  });
});

describe("the pieces ironed on", () => {
  it("are the outer outlines of the layers that cut, the lowest first", () => {
    const layers = ironLayers(twoColours());
    assert.deepEqual(
      layers.map((layer) => [layer.color, layer.material, layer.pieces.length]),
      [
        ["#e03131", "vinyl", 1],
        ["#1971c2", "vinyl", 1],
      ],
    );
    // The blue dot sits on its own plate, from the plate's corner as the red star.
    assert.deepEqual(
      layers.map((layer) => layer.pieces[0]?.plate),
      [0, 1],
    );
    const paper = ironLayers(badge("dark-paper"));
    assert.deepEqual(paper[0]?.print, ["print-dot"]);
    assert.deepEqual(ironLayers(createDocument()), []);
  });

  it("leave out holes, refuse a piece in a hole, and skip a layer with none", () => {
    const ring = applyAll(badge("dark-paper"), [
      {
        type: "add-object",
        layer: "cut",
        index: 1,
        object: dot("hole", 80, 80, 8, "#000000"),
      },
    ]).document;
    assert.equal(ironLayers(ring)[0]?.pieces.length, 1);
    const island = applyAll(ring, [
      {
        type: "add-object",
        layer: "cut",
        index: 2,
        object: dot("island", 80, 80, 3, "#000000"),
      },
    ]).document;
    assert.throws(() => ironLayers(island), /in the hole of another piece/);
    const open = applyAll(createDocument(C1), [
      {
        type: "add-layer",
        layer: {
          id: "cut",
          name: "Cut",
          visible: true,
          locked: false,
          process: "cut",
          ironOn: "vinyl",
          objects: [],
        },
        index: 1,
      },
      {
        type: "add-object",
        layer: "cut",
        index: 0,
        object: {
          ...star("line", 10, 10, "#000000"),
          d: "M0 0 L10 0",
        } as DrawObject,
      },
    ]).document;
    assert.deepEqual(ironLayers(open), []);
  });
});

describe("the templates of a design", () => {
  it("give each colour of vinyl a template of its own, each window fitting its piece", () => {
    const plan = templatePlan(twoColours(), kids);
    assert.equal(plan.sheets.length, 2);
    assert.deepEqual(
      plan.sheets.map((sheet) => [sheet.order, sheet.name]),
      [
        [1, "red"],
        [2, "blue"],
      ],
    );
    // The same outline for both, so that they lie the same way on the garment.
    assert.deepEqual(plan.sheets[0]?.outline, plan.sheets[1]?.outline);
    eachFits(plan);
    // Symmetric vinyl needs no notch.
    assert.ok(
      plan.sheets.every((sheet) => sheet.windows.every((w) => !w.notched)),
    );
    // Below the collar, by the size's distance.
    assert.ok(plan.garment.design.y > 0);
    assert.equal(plan.garment.edge.kind, "neck");
  });

  it("notch printed pieces that turn, only there, and keep the motif", () => {
    for (const material of ["dark-paper", "light-paper"] as const) {
      const plan = templatePlan(badge(material), {
        ...kids,
        garment: "tshirt-adult",
        size: "M",
        placement: "left-chest",
      });
      const window = plan.sheets[0]?.windows[0];
      assert.ok(window?.notched, material);
      assert.deepEqual(otherWays(window.outline, window.window), []);
      assert.equal(plan.sheets[0]?.name, "print");
    }
    assert.throws(
      () => templatePlan(badge("dark-paper", 13.5), kids),
      /no margin of 1.9 mm/,
    );
    assert.match(
      germanRefusal(() => templatePlan(badge("dark-paper", 13.5), kids)),
      /^Teil 1 von .+ ist bedruckt .+ keine 1,9 mm für eine Kerbe/,
    );
    // A picture that bled keeps its notch outside what it shows.
    const picture = {
      id: "photo",
      kind: "image",
      name: "Photo",
      transform: [1, 0, 0, 1, 67, 67],
      style: { fill: null, stroke: null, strokeWidth: 0 },
      process: null,
      width: 26,
      height: 26,
      bleed: 2,
      src: "data:image/png;base64,AAAA",
    } as DrawObject;
    const pictured = templatePlan(badge("dark-paper", 19, picture), kids);
    assert.ok(pictured.sheets[0]?.windows[0]?.notched);
  });

  it("fit tote bags, pillows and caps, from the edge, the middle or the brim", () => {
    const tote = templatePlan(twoColours(), {
      ...kids,
      garment: "tote",
      size: defaultGarmentSize("tote"),
      distance: 40,
    });
    assert.equal(tote.garment.edge.kind, "straight");
    eachFits(tote);
    const pillow = templatePlan(twoColours(), {
      ...kids,
      garment: "pillow",
      size: defaultGarmentSize("pillow"),
    });
    eachFits(pillow);
    // Centred on a pillow: as far from the top as from the bottom.
    const { design, height } = pillow.garment;
    assert.ok(Math.abs(design.y - (height - design.y - design.height)) < 1);
    const cap = templatePlan(twoColours(), {
      ...kids,
      garment: "cap",
      size: defaultGarmentSize("cap"),
    });
    assert.equal(cap.garment.edge.kind, "brim");
    eachFits(cap);
    const back = templatePlan(twoColours(), {
      ...kids,
      placement: "back",
      width: 400,
    });
    assert.equal(back.garment.width, 400);
    assert.equal(back.garment.edge.kind, "neck");
  });

  it("have an outline that crosses itself nowhere, so that nothing is cut twice", () => {
    const side = (a: Point, b: Point, c: Point) =>
      Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    for (const garment of IRON_GARMENTS) {
      const { outline } = templatePlan(twoColours(), {
        ...kids,
        garment,
        size: defaultGarmentSize(garment),
      }).sheets[0] as { outline: readonly Point[] };
      const sides = outline.map((from, at): [Point, Point] => [
        from,
        outline[(at + 1) % outline.length] as Point,
      ]);
      for (const [at, [a, b]] of sides.entries()) {
        for (const [c, d] of sides.slice(at + 1)) {
          assert.ok(
            side(a, b, c) * side(a, b, d) >= 0 ||
              side(c, d, a) * side(c, d, b) >= 0,
            `${garment}: ${a} to ${b} crosses ${c} to ${d}`,
          );
        }
      }
    }
  });

  it("refuse nothing ironed on and a design too wide", () => {
    assert.throws(
      () => templatePlan(createDocument(C1), kids),
      /No layer cuts a material ironed onto fabric/,
    );
    assert.match(
      germanRefusal(() => templatePlan(createDocument(C1), kids)),
      /^Keine Ebene schneidet etwas zum Aufbügeln/,
    );
    const wide = applyAll(twoColours(), [
      {
        type: "update-object",
        id: "star",
        patch: { transform: [3, 0, 0, 3, 20, 20] },
      },
    ]).document;
    assert.throws(
      () => templatePlan(wide, { ...kids, placement: "left-chest" }),
      /more than 35 % of the/,
    );
    assert.match(
      germanRefusal(() =>
        templatePlan(wide, { ...kids, placement: "left-chest" }),
      ),
      /^Das Motiv ist 150 mm breit, mehr als 35 % der \d+ mm des Kleidungsstücks/,
    );
  });

  it("number the windows beside them and name the template in stencil letters", () => {
    const plan = templatePlan(twoColours(), kids);
    const sheet = labelled(plan.sheets[0] as never, "1 RED");
    assert.equal(sheet.labels.length, 1);
    assert.equal(sheet.unnumbered, 0);
    assert.ok(sheet.title.length > 0);
    // Each number clear of each window.
    for (const label of sheet.labels) {
      for (const outline of label.outlines) {
        for (const window of sheet.windows) {
          assert.ok(outline.every((point) => !inside(window.window, point)));
        }
      }
    }
    // With no room, a window stays without its number, and the name without a place.
    const tight = labelled(
      {
        ...(plan.sheets[0] as never as Parameters<typeof labelled>[0]),
        outline: (plan.sheets[0]?.windows[0]?.window ?? []) as Point[],
      },
      "1 RED",
    );
    assert.equal(tight.unnumbered, 1);
    assert.deepEqual(tight.title, []);
    assert.equal(
      outlinePath([
        [
          [0, 0],
          [1, 0.12345],
        ],
      ]),
      "M0 0 L1 0.123 Z",
    );
  });
});

describe("the step that makes the templates", () => {
  it("puts each template on a plate of its own, cut through on the C1, after the design", () => {
    const document = twoColours();
    const made = ironTemplateEdit(document, kids);
    assert.equal(made.label, "Add 2 iron-on template(s)");
    const after = applyAll(document, made.operations).document;
    assert.equal(after.plates, 4);
    assert.deepEqual(after.plateNames?.slice(2), [
      "Template 1: Red",
      "Template 2: Blue",
    ]);
    assert.deepEqual(
      made.templates.map((template) => [
        template.plate,
        template.order,
        template.name,
        template.windows,
        template.turned,
      ]),
      [
        [2, 1, "red", 1, false],
        [3, 2, "blue", 1, false],
      ],
    );
    const layer = after.layers.at(-1);
    assert.equal(layer?.name, "Iron-on templates");
    assert.equal(layer?.cutMode, "through");
    const names = layer?.objects.map((id) => after.objects[id]?.name);
    assert.ok(names?.includes("Window 1"));
    assert.ok(names?.includes("Number 2"));
    assert.ok(names?.includes("Name of Template 2: Blue"));
  });

  it("makes plywood on the X1, turned where it fits only so, and refuses what is too large", () => {
    const document = twoColours();
    const plywood = ironTemplateEdit(document, {
      ...kids,
      material: "plywood",
    });
    const after = applyAll(document, plywood.operations).document;
    const cutting = after.layers.at(-1);
    assert.equal(cutting?.cutMode, undefined);
    // With what the laser does on the plywood of the template, whatever the drawing is of.
    assert.deepEqual(
      [cutting?.laser, cutting?.kerf, cutting?.module],
      [{ power: 60, speed: 12, passes: 1 }, 0.15, undefined],
    );
    const layerOf = (
      material: "card" | "plywood" | "acrylic",
      library?: readonly Material[],
      cut: ProcessModules["cut"] = "55@co2",
    ) => {
      const made = ironTemplateEdit(
        document,
        { ...kids, material },
        undefined,
        library,
        { ...DEFAULT_MODULES, cut },
      );
      return applyAll(document, made.operations).document.layers.at(-1);
    };
    assert.equal(layerOf("card")?.laser, undefined);
    // The user's own values for it, on the module that the settings choose; the CO2 cuts
    // acrylic, which the diode has no values for, and an entry without a cut counts for none.
    const mine = {
      ...(materialOf("plywood-3") as Material),
      laser: { cut: { power: 71, speed: 9, passes: 2 } },
    };
    const { kerf: _kerf, ...plain } = mine;
    assert.equal(layerOf("plywood", [mine])?.laser?.power, 71);
    assert.equal(layerOf("plywood", [plain])?.kerf, undefined);
    assert.equal(
      layerOf("plywood", [{ ...mine, laser: {} }])?.laser?.power,
      60,
    );
    assert.deepEqual(layerOf("plywood", undefined, "20@blue")?.laser, {
      power: 100,
      speed: 20,
      passes: 3,
    });
    const acrylic = layerOf("acrylic", undefined, "20@blue");
    assert.deepEqual([acrylic?.laser?.power, acrylic?.module], [75, "55@co2"]);
    assert.ok(
      after.plateMachines?.slice(2).every((machine) => machine === "x1"),
    );
    // A tall design on a pillow: the template turns to fit the X1's long side.
    const tall = applyAll(twoColours(), [
      {
        type: "update-object",
        id: "star",
        patch: { transform: [1, 0, 0, 5, 60, 20] },
      },
    ]).document;
    const turned = ironTemplateEdit(tall, {
      ...kids,
      garment: "pillow",
      size: "50x50",
      material: "acrylic",
    });
    assert.ok(turned.templates.every((template) => template.turned));
    assert.throws(
      () =>
        ironTemplateEdit(tall, {
          ...kids,
          garment: "pillow",
          size: "50x50",
        }),
      /or make the template of plywood on the X1/,
    );
    assert.match(
      germanRefusal(() =>
        ironTemplateEdit(tall, { ...kids, garment: "pillow", size: "50x50" }),
      ),
      /mehr als die 304,8 × 304,8 mm, die der C1 schneidet: .+ näher an den Rand, oder nimm eine Schablone aus Sperrholz/,
    );
    const taller = applyAll(tall, [
      {
        type: "update-object",
        id: "star",
        patch: { transform: [1, 0, 0, 14, 60, 20] },
      },
    ]).document;
    assert.match(
      germanRefusal(() =>
        ironTemplateEdit(taller, {
          ...kids,
          garment: "pillow",
          size: "50x50",
          material: "acrylic",
        }),
      ),
      /mehr als die 615 × 320 mm, die der X1 schneidet: .+ näher an den Rand\.$/,
    );
    // Nearer what the garment has: the collar of a shirt, the brim of a cap.
    for (const [garment, size, edge] of [
      ["tshirt-adult", "M", "collar"],
      ["cap", "56-60", "brim"],
    ] as const) {
      assert.throws(
        () => ironTemplateEdit(taller, { ...kids, garment, size }),
        new RegExp(
          `larger than the 304\\.8 × 304\\.8 mm that the C1 cuts: make the design smaller, bring it nearer the ${edge}, or`,
        ),
      );
    }
    const many = applyAll(twoColours(), [
      { type: "set-plates", plates: 49 },
    ]).document;
    assert.throws(() => ironTemplateEdit(many, kids), /more plates/);
    assert.equal(
      germanRefusal(() => ironTemplateEdit(many, kids)),
      "2 weitere Platten sind zu viele: Eine Zeichnung hat höchstens 50.",
    );
  });

  it("cuts the printed pieces anew with their notch", () => {
    const document = badge("dark-paper");
    const made = ironTemplateEdit(document, {
      ...kids,
      garment: "tshirt-adult",
      size: "M",
    });
    assert.deepEqual(made.templates[0]?.notched, [1]);
    const after = applyAll(document, made.operations).document;
    const contour = after.objects.contour as DrawObject;
    assert.equal(contour.kind, "path");
    assert.equal(
      after.layers.find((layer) => layer.id === "cut")?.objects[0],
      "contour",
    );
    // A contour in a group stays in it.
    const grouped = applyAll(document, [
      { type: "add-group", group: { id: "g", name: "Badge" } },
      { type: "update-object", id: "contour", patch: { group: "g" } },
    ]).document;
    const regrouped = applyAll(
      grouped,
      ironTemplateEdit(grouped, { ...kids, garment: "tshirt-adult", size: "M" })
        .operations,
    ).document;
    assert.equal(regrouped.objects.contour?.group, "g");
    const outline = objectLines(contour)[0]?.points as Point[];
    const window = grown(outline, kids.clearance);
    assert.ok(fitsWindow(outline, window));
    assert.deepEqual(otherWays(outline, window), []);
  });
});

describe("the guide of the template", () => {
  it("walks the template that stays on and the one lifted off, with a picture each", () => {
    const document = twoColours();
    const plan = ironTemplateEdit(document, kids).plan;
    const names = ironTemplateNamesOf("en");
    const stays = ironGuideSteps(plan, kids, names.colors, "en");
    assert.equal(stays.length, 8);
    assert.match(stays[0]?.text as string, /crease/);
    assert.match(stays[3]?.text as string, /The template stays/);
    assert.match(stays.at(-1)?.text as string, /warm or cold/);
    const png = decodePng(stays[0]?.picture as Uint8Array);
    assert.deepEqual(
      [png?.width, png?.height],
      [GUIDE_PICTURE.width, GUIDE_PICTURE.height],
    );
    const card = ironGuideSteps(
      plan,
      { ...kids, material: "card" },
      names.colors,
      "de",
    );
    assert.ok(card.some((step) => /hefte/.test(step.text)));
    assert.ok(card.some((step) => /bügle alles fest/.test(step.text)));
    const html = ironGuideHtml("Template", stays, "en");
    assert.match(html, /<html lang="en">/);
    assert.match(html, /data:image\/png;base64,/);
    assert.match(ironGuideHtml("Vorlage", card, "de"), /lang="de"/);
    for (const garment of ["cap", "tote", "pillow"] as const) {
      const template = { ...kids, garment, size: defaultGarmentSize(garment) };
      const own = templatePlan(document, template);
      const steps = ironGuideSteps(own, template, names.colors, "en");
      assert.ok(steps.length >= 4, garment);
    }
    // Paper says how it is laid, by fabric.
    for (const material of ["dark-paper", "light-paper"] as const) {
      const template = { ...kids, garment: "tshirt-adult" as const, size: "M" };
      const own = templatePlan(badge(material), template);
      const steps = ironGuideSteps(own, template, names.colors, "en");
      assert.match(steps.at(-1)?.text as string, /paper/);
    }
    assert.ok(stepPicture(plan, kids, { fold: true }).length > 1000);
  });
});

describe("the stencil letters", () => {
  it("know their letters and cut each as slots", () => {
    assert.equal(stencilKnows("A"), true);
    assert.equal(stencilKnows("Ä"), true);
    assert.equal(stencilKnows("?"), false);
    assert.equal(stencilWidth("", 7), 0);
    assert.ok(stencilWidth("1 RED", 7) > stencilWidth("1", 7));
    const slots = stencilOutlines("1 RÖT-?", 0, 0, 7);
    assert.ok(slots.length > 5);
    // Each slot as wide as a slot of the font.
    const [first] = slots;
    const xs = (first ?? []).map(([x]) => x);
    const ys = (first ?? []).map(([, y]) => y);
    const thin = Math.min(
      Math.max(...xs) - Math.min(...xs),
      Math.max(...ys) - Math.min(...ys),
    );
    assert.ok(Math.abs(thin - STENCIL_SLOT) < 0.05);
  });
});

describe("the sheet of the template", () => {
  it("offers the garment's sizes, places only for shirts, and reads its choices", () => {
    const html = ironTemplateSheetHtml("de");
    assert.match(html, /name="garment"/);
    assert.match(html, /name="placement"/);
    assert.match(html, /value="122-128" selected/);
    const cap = ironTemplateSheetHtml("en", {
      ...kids,
      garment: "cap",
      size: "56-60",
      distance: 20,
      width: 200,
    });
    assert.doesNotMatch(cap, /name="placement"/);
    assert.match(cap, /value="20"/);
    assert.deepEqual(
      readIronTemplateSheet({
        garment: "tshirt-adult",
        size: "L",
        placement: "back",
        material: "card",
        clearance: "0,5",
        distance: "80",
        width: "",
      }),
      {
        garment: "tshirt-adult",
        size: "L",
        placement: "back",
        material: "card",
        clearance: 0.5,
        distance: 80,
      },
    );
    // Unknown choices fall back, a size of another garment too.
    assert.deepEqual(readIronTemplateSheet({ garment: "tote", size: "M" }), {
      ...kids,
      garment: "tote",
      size: defaultGarmentSize("tote"),
    });
    assert.deepEqual(readIronTemplateSheet({ width: "500" }), {
      ...DEFAULT_IRON_TEMPLATE,
      size: defaultGarmentSize(DEFAULT_IRON_TEMPLATE.garment),
      width: 500,
    });
    assert.equal(
      readIronTemplateSheet({ clearance: "2" }, "de"),
      "Spiel um ein Teil: eine Zahl von 0,3 bis 0,5 mm.",
    );
    assert.equal(
      readIronTemplateSheet({ distance: "x" }, "de"),
      "Abstand zum Kragen: eine Zahl von 10 bis 400 mm.",
    );
    assert.equal(
      readIronTemplateSheet({ width: "5" }),
      "Garment width: a number from 100 to 1000 mm.",
    );
  });
});

describe("the edges of the templates", () => {
  const circle = objectLines(dot("c", 0, 0, 16, "#000000")).at(0)
    ?.points as Point[];

  it("takes the middle of a flat outline, a closed one once, and short sides at a corner that points in", () => {
    assert.deepEqual(
      centroid([
        [0, 0],
        [10, 0],
        [20, 0],
      ]),
      [10, 0],
    );
    const closed: Point[] = [
      [0, 0],
      [20, 0],
      [20, 20],
      [0, 20],
      [0, 0],
    ];
    assert.equal(
      grown(closed, 0.4).length,
      grown(closed.slice(0, 4), 0.4).length,
    );
    // A narrow nick, its sides shorter than the clearance.
    const nicked: Point[] = [
      [0, 0],
      [20, 0],
      [20, 20],
      [10.2, 20],
      [10, 19.8],
      [9.8, 20],
      [0, 20],
    ];
    assert.ok(fitsWindow(nicked, grown(nicked, 0.5)));
  });

  it("notches each piece away from the print of its neighbours too, of a hundred as of one", () => {
    const print = (x: number, y: number) =>
      objectLines(dot("p", x, y, 13, "#000000"))[0]?.points as Point[];
    const alone = notched(circle, [print(0, 0)], 0.4) as Point[];
    // Those far away change nothing, in whatever order they come.
    const others = Array.from({ length: 100 }, (_, at) =>
      print(100 + 40 * (at % 10), 40 * Math.floor(at / 10)),
    );
    assert.deepEqual(notched(circle, [...others, print(0, 0)], 0.4), alone);
    // One nearer than the piece's own turns the notch away from it.
    const [notch] = notched(circle, [print(-8, 0)], 0.4) as Point[];
    assert.ok((notch as Point)[0] > 0, `${notch}`);
  });

  it("notches either way round, by the first place where all are as clear, and around a flat print", () => {
    const either = notched([...circle].reverse(), [], 0.4) as Point[];
    assert.ok(either);
    assert.deepEqual(otherWays(either, grown(either, 0.4)), []);
    const flat = notched(
      circle,
      [
        [
          [0, 0],
          [0, 0],
          [5, 0],
          [5, 5],
        ],
      ],
      0.4,
    );
    assert.ok(flat);
  });

  it("keeps a picture without bleed clear as it is, and pieces in a group of their own", () => {
    const picture = {
      id: "photo",
      kind: "image",
      name: "Photo",
      transform: [1, 0, 0, 1, 69, 69],
      style: { fill: null, stroke: null, strokeWidth: 0 },
      process: null,
      width: 22,
      height: 22,
      src: "data:image/png;base64,AAAA",
    } as DrawObject;
    const plan = templatePlan(badge("dark-paper", 19, picture), kids);
    assert.ok(plan.sheets[0]?.windows[0]?.notched);
    const grouped = applyAll(twoColours(), [
      { type: "add-group", group: { id: "g", name: "Star and more" } },
      { type: "update-object", id: "star", patch: { group: "g" } },
    ]).document;
    assert.equal(ironLayers(grouped)[0]?.pieces.length, 1);
  });

  it("puts the plates of a drawing on paper onto the C1, and notches only the line of a path that needs it", () => {
    const paper = applyAll(
      twoColours({ width: 210, height: 297 }),
      [],
    ).document;
    const made = ironTemplateEdit(paper, kids);
    const after = applyAll(paper, made.operations).document;
    assert.ok(after.plateMachines?.slice(2).every((each) => each === "c1"));
    // A path of two pieces: a round one round its print, and a flag without print.
    const two = applyAll(badge("dark-paper"), [
      { type: "remove-object", id: "contour" },
      {
        type: "add-object",
        layer: "cut",
        index: 0,
        object: {
          id: "pair",
          kind: "path",
          name: "Pair",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          d: `${outlinePath([objectLines(dot("c", 80, 80, 16, "#000000")).at(0)?.points as Point[]])} M120 70 L150 70 L125 82 Z`,
        } as DrawObject,
      },
    ]).document;
    const pair = ironTemplateEdit(two, {
      ...kids,
      garment: "tshirt-adult",
      size: "M",
    });
    assert.deepEqual(pair.templates[0]?.notched, [1]);
    const cut = applyAll(two, pair.operations).document.objects
      .pair as DrawObject;
    const lines = objectLines(cut);
    assert.equal(lines.length, 2);
    assert.deepEqual(
      lines[1]?.points.map(([x, y]) => [Math.round(x), Math.round(y)]),
      [
        [120, 70],
        [150, 70],
        [125, 82],
      ],
    );
  });

  it("refuses a design that comes over the brim of a cap", () => {
    const wide = applyAll(createDocument(C1), [
      {
        type: "add-layer",
        layer: {
          id: "cut",
          name: "Cut",
          visible: true,
          locked: false,
          process: "cut",
          ironOn: "vinyl",
          objects: [],
        },
        index: 1,
      },
      {
        type: "add-object",
        layer: "cut",
        index: 0,
        object: {
          id: "band",
          kind: "rect",
          name: "Band",
          transform: [1, 0, 0, 1, 10, 100],
          style: { fill: "#e03131", stroke: null, strokeWidth: 0 },
          process: null,
          width: 156,
          height: 10,
          cornerRadius: 0,
        },
      },
    ]).document;
    assert.throws(
      () =>
        templatePlan(wide, {
          ...kids,
          garment: "cap",
          size: "56-60",
          distance: 10,
        }),
      /comes over the brim/,
    );
    assert.equal(
      germanRefusal(() =>
        templatePlan(wide, {
          ...kids,
          garment: "cap",
          size: "56-60",
          distance: 10,
        }),
      ),
      "Teil 1 von Cut ragt über den Schirm oder die Kerbe des Mittelbruchs: Setze das Motiv weiter weg davon.",
    );
  });

  it("lays out a short guide in two columns", () => {
    const template = { ...kids, garment: "tshirt-adult" as const, size: "M" };
    const plan = templatePlan(badge("dark-paper"), template);
    const steps = ironGuideSteps(
      plan,
      template,
      ironTemplateNamesOf("en").colors,
      "en",
    );
    assert.ok(steps.length <= 6);
    assert.match(ironGuideHtml("Badge", steps, "en"), /repeat\(2,1fr\)/);
  });
});

describe("the names of the colours of every colour picker", () => {
  it("are their own, though their numbers lie nearer to another", () => {
    assert.deepEqual(
      ["#ff0000", "#ffff00", "#00ff00", "#00ffff", "#0000ff", "#ff00ff"].map(
        colorName,
      ),
      ["red", "yellow", "green", "turquoise", "blue", "pink"],
    );
  });
});
