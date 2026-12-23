import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkListHtml, countOf, worstOf } from "../src/renderer/check-list.ts";
import {
  boxOf,
  checkDocument,
  leanDocument,
  outlineOf,
  sizeOnly,
} from "../src/shared/document/check.ts";
import { pairsSearched } from "../src/shared/document/fabrication.ts";
import { pictureSize } from "../src/shared/document/image.ts";
import { outlineBox } from "../src/shared/document/measure.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { textOf } from "../src/shared/i18n.ts";
import { encodePng } from "../src/shared/png.ts";

const common = {
  transform: [1, 0, 0, 1, 10, 10],
  style: DEFAULT_STYLE,
  process: null,
} as const;
const path = (id: string, d: string, extra: Partial<DrawObject> = {}) =>
  ({ id, name: id, kind: "path", d, ...common, ...extra }) as DrawObject;
const rect = (id: string, width: number, height: number, x = 10) =>
  ({
    id,
    name: id,
    kind: "rect",
    width,
    height,
    cornerRadius: 0,
    ...common,
    transform: [1, 0, 0, 1, x, 10],
  }) as DrawObject;
/** A document of one layer of the process, with the objects on it. */
function plate(
  process: "cut" | "score" | "engrave-vector" | "print-and-cut" | "none",
  objects: DrawObject[],
) {
  const operations: Operation[] = [
    { type: "update-layer", id: "layer-1", patch: { process } },
    ...objects.map(
      (object, index): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index,
        object,
      }),
    ),
  ];
  return applyAll(createDocument({ width: 100, height: 100 }), operations)
    .document;
}
const kinds = (document: Document) =>
  checkDocument(document).map((finding) => [finding.kind, finding.ids]);

describe("the outline of path data", () => {
  it("takes every point and handle, absolute, and knows whether each part closes", () => {
    assert.deepEqual(outlineOf("M0 0 L10 0 l0 10 h-10 v-5 z"), {
      points: [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
        [0, 5],
      ],
      closed: true,
    });
    assert.deepEqual(outlineOf("m5 5 10 0 C0 0 1 1 2 2 s3 3 4 4")?.points, [
      [5, 5],
      [15, 5],
      [0, 0],
      [1, 1],
      [2, 2],
      [5, 5],
      [6, 6],
    ]);
    assert.equal(outlineOf("M0 0 L1 1")?.closed, false);
    assert.equal(outlineOf("M0 0 L1 1 Z M5 5 L6 6")?.closed, false);
    assert.equal(outlineOf("M0 0 L1 1 Z M5 5 L6 6 Z Z")?.closed, true);
    assert.equal(outlineOf("")?.closed, false);
    // An arc stays within its radius of its ends.
    assert.deepEqual(outlineOf("M0 0 A5 5 0 0 1 10 0")?.points, [
      [0, 0],
      [-5, -5],
      [15, 5],
      [10, 0],
    ]);
    assert.deepEqual(outlineOf("M0 0 H4 V3")?.points, [
      [0, 0],
      [4, 0],
      [4, 3],
    ]);
    for (const broken of ["X1 1", "M1", "1 1", "M0 0 Z 1 1"]) {
      assert.equal(outlineOf(broken), null, broken);
    }
  });

  it("measures the box of each kind on the artboard; text has none yet", () => {
    assert.deepEqual(boxOf(rect("a", 20, 10)), {
      x: 10,
      y: 10,
      width: 20,
      height: 10,
    });
    const welcome = welcomeDocument();
    assert.deepEqual(boxOf(welcome.objects.circle as DrawObject), {
      x: 170,
      y: 60,
      width: 80,
      height: 80,
    });
    assert.deepEqual(boxOf(path("p", "M0 0 L5 5")), {
      x: 10,
      y: 10,
      width: 5,
      height: 5,
    });
    assert.equal(boxOf(path("p", "M")), null);
    // A text without an outline has none; with one, the box of its outline.
    const { d: _outline, ...bare } = welcome.objects.title as DrawObject & {
      d: string;
    };
    assert.equal(boxOf(bare as DrawObject), null);
    assert.ok(boxOf(welcome.objects.title as DrawObject));
  });

  it("measures arcs and curves as far as they reach, however they are written and turned", () => {
    const [cos, sin] = [Math.cos(0.7), Math.sin(0.7)];
    const turned = [cos, sin, -sin, cos, 5, 6] as const;
    const data = [
      // A circle, and a plate with round corners, of arcs.
      "M100 60 A40 40 0 1 1 20 60 A40 40 0 1 1 100 60 Z",
      "M12 2 H92 A10 10 0 0 1 102 12 V52 A10 10 0 0 1 92 62 H12 A10 10 0 0 1 2 52 V12 A10 10 0 0 1 12 2 Z",
      // Flags without spaces, as Lucide writes them, and numbers with an exponent.
      "M600 10a5 5 0 00-10 0 5 5 0 0010 0z",
      "M0 0 L10 1e1 1e-3 2 Z",
      // Curves whose handles lie beyond them, on one side, on both, and of a loop.
      "M10 40 C60 -60 110 -60 160 40 L160 60 Z",
      "M0 0 C40 -40 -20 60 20 20",
      "M0 0 C60 20 -40 20 20 0 S 40 40 9 9",
      "M0 0 Q30 50 60 0 T 120 0",
      // Handles beyond the ends of a curve that never turns back.
      "M0 0 C10 11 0 -1 10 10",
    ];
    for (const d of data) {
      for (const transform of [[1, 0, 0, 1, 0, 0] as const, turned]) {
        const object = { ...path("p", d), transform } as DrawObject;
        const box = boxOf(object);
        const outline = outlineBox(object);
        assert.ok(box && outline, d);
        for (const [one, two] of [
          [box.x, outline.x],
          [box.y, outline.y],
          [box.x + box.width, outline.x + outline.width],
          [box.y + box.height, outline.y + outline.height],
        ] as const) {
          assert.ok(Math.abs(one - two) < 0.02, `${d}: ${one}, not ${two}`);
        }
      }
    }
    // A turned circle is as wide as it was, not as the square around it.
    const circle = {
      ...(welcomeDocument().objects.circle as DrawObject),
      transform: turned,
    } as DrawObject;
    assert.ok(Math.abs((boxOf(circle)?.width ?? 0) - 80) < 1e-9);
  });
});

describe("the check for the machine", () => {
  it("finds what lies off the artboard by its arcs, not by their radii", () => {
    const outline = (d: string) =>
      ({ ...path("p", d), transform: [1, 0, 0, 1, 0, 0] }) as DrawObject;
    // A plate with round corners flush with the artboard of 100 × 100 mm.
    const plateOf = (x: number) =>
      outline(
        `M${x + 10} 0 H${x + 90} A10 10 0 0 1 ${x + 100} 10 V100 H${x} V10 A10 10 0 0 1 ${x + 10} 0 Z`,
      );
    assert.deepEqual(kinds(plate("cut", [plateOf(0)])), []);
    assert.deepEqual(kinds(plate("cut", [plateOf(1)])), [["outside", ["p"]]]);
    // Flags without spaces between them are read as well.
    assert.deepEqual(
      kinds(plate("cut", [outline("M600 10a5 5 0 00-10 0 5 5 0 0010 0z")])),
      [["outside", ["p"]]],
    );
    assert.deepEqual(kinds(plate("cut", [outline("M60 10a5 5 0 00-10 0")])), [
      ["open-cut", ["p"]],
    ]);
  });

  it("finds what reaches beyond the artboard, the errors first", () => {
    const document = plate("cut", [
      path("open", "M0 0 L5 5"),
      rect("over", 20, 10, 90),
    ]);
    assert.deepEqual(kinds(document), [
      ["outside", ["over"]],
      ["open-cut", ["open"]],
    ]);
  });

  it("names a part that no place on the bed takes, and not what lies on it", () => {
    const sign = plate("cut", [
      rect("sign", 200, 40),
      // The holes of the sign, one of them beyond the artboard.
      path("near", "M10 10 H20 V20 H10 Z"),
      path("far", "M170 10 H180 V20 H170 Z"),
      // A part of its own that reaches beyond it as well.
      path("other", "M80 60 H100 V80 H80 Z"),
    ]);
    assert.deepEqual(kinds(sign), [
      ["too-large", ["sign"]],
      ["outside", ["other"]],
    ]);
    // A strip fits once it is turned, and so does each part of a kit in one path.
    assert.deepEqual(
      kinds(
        plate("cut", [
          rect("strip", 5, 100),
          path("kit", "M10 0 H50 V50 H10 Z M85 60 H120 V80 H85 Z"),
        ]),
      ),
      [["outside", ["strip", "kit"]]],
    );
    // What is only engraved cuts out no part.
    assert.deepEqual(kinds(plate("engrave-vector", [rect("wide", 200, 10)])), [
      ["outside", ["wide"]],
    ]);
  });

  it("offers to split a part that is larger than the machine, in words with its name", () => {
    const wide = plate("cut", [rect("wide", 200, 10)]);
    const html = checkListHtml(checkDocument(wide), wide, textOf("de"), "de");
    assert.match(
      html,
      /1 Teil ist größer als der Arbeitsbereich \(Arbeitsfläche\)/,
    );
    assert.match(html, /data-fix="0">In Stücke teilen<\/button>/);
    const on = applyAll(wide, [
      {
        type: "set-artboard",
        artboard: { width: 700, height: 400, machine: "c1" },
      },
      {
        type: "update-object",
        id: "wide",
        patch: { width: 400 } as never,
      },
    ]).document;
    assert.match(
      checkListHtml(checkDocument(on), on, textOf("en"), "en"),
      /1 part is larger than the working area \(xTool C1\)/,
    );
  });

  it("finds shapes that lie on each other, and parts too small to cut", () => {
    const document = plate("cut", [
      rect("a", 10, 10),
      rect("b", 10, 10),
      rect("c", 10, 10, 50),
      rect("speck", 0.2, 3),
    ]);
    // The speck lies on the left edges of both, which the laser would cut twice there.
    assert.deepEqual(kinds(document), [
      ["duplicate", ["a", "b"]],
      ["double-line", ["a", "speck", "b"]],
      ["tiny", ["speck"]],
    ]);
    // Scored lines count as twice too, and a copy in a group, locked or by a formula.
    assert.deepEqual(
      kinds(
        plate("score", [
          rect("a", 9, 9),
          { ...rect("b", 9, 9), locked: true, formulas: { width: "9" } },
        ]),
      ),
      [["duplicate", ["a", "b"]]],
    );
  });

  it("finds what is engraved twice on one layer, painted alike", () => {
    const filled = (id: string, fill: string | null) =>
      ({
        ...rect(id, 10, 10),
        style: { ...DEFAULT_STYLE, fill },
      }) as DrawObject;
    const engraved = (...objects: DrawObject[]) =>
      plate("engrave-vector", objects);
    const twice = engraved(filled("a", "#000000"), filled("b", "#000000"));
    assert.deepEqual(kinds(twice), [["duplicate", ["a", "b"]]]);
    // An area and its outline are two works, and so is a layer above, as a second pass.
    assert.deepEqual(
      kinds(engraved(filled("a", "#000000"), filled("b", null))),
      [],
    );
    const passes = applyAll(twice, [
      {
        type: "add-layer",
        layer: {
          id: "clean",
          name: "Clean",
          visible: true,
          locked: false,
          process: "engrave-vector",
          objects: [],
        },
        index: 1,
      },
      { type: "move-object", id: "b", layer: "clean", index: 0 },
    ]).document;
    assert.deepEqual(kinds(passes), []);
    // Inside a crystal, the same shape lies elsewhere at another depth.
    const deep = {
      ...filled("b", "#000000"),
      crystal: { form: "flat", z: 9 },
    } as DrawObject;
    assert.deepEqual(kinds(engraved(filled("a", "#000000"), deep)), []);
  });

  it("finds an outline drawn twice in one path, and outlines of one that cross", () => {
    const square = "M0 0 H30 V30 H0 Z";
    assert.deepEqual(kinds(plate("cut", [path("a", `${square} ${square}`)])), [
      ["double-line", ["a"]],
    ]);
    const crossed = plate("cut", [
      path("a", `${square} M20 20 h30 v30 h-30 Z`),
    ]);
    assert.deepEqual(kinds(crossed), [["crossing", ["a"]]]);
    // A hole and an engraving are none.
    assert.deepEqual(
      kinds(plate("cut", [path("a", `${square} M10 10 h10 v10 h-10 Z`)])),
      [],
    );
    assert.deepEqual(
      kinds(plate("score", [path("a", `${square} M20 20 h30 v30 h-30 Z`)])),
      [],
    );
    // The letters of a script run into each other, which the list tells of one text.
    const script = {
      ...path("name", `${square} M20 20 h30 v30 h-30 Z`),
      kind: "text",
      text: "le",
      fontFamily: "Script",
      fontSize: 30,
    } as unknown as DrawObject;
    const name = plate("cut", [script]);
    assert.deepEqual(kinds(name), [["crossing", ["name"]]]);
    assert.match(
      checkListHtml(checkDocument(name), name, textOf("en")),
      /1 object to cut has outlines that cross: the parts come out in pieces\. .* Join does it for the letters of a text\./,
    );
  });

  it("takes an outline that ends where it starts as closed, also of single lines", () => {
    for (const d of [
      "M0 0 L40 0 L40 40 L0 0",
      "M0 0 L40 0 L40 40 L0.03 0",
      // Four lines that meet end to end, one of them the other way round.
      "M0 0 H40 M40 40 V0 M40 40 H0 M0 40 V0",
    ]) {
      assert.deepEqual(kinds(plate("cut", [path("a", d)])), [], d);
    }
    // A gap wider than the cut, a branch and lines that never come back stay open.
    for (const d of [
      "M0 0 L40 0 L40 40 L0.3 0",
      "M0 0 H40 V40 M40 0 L60 10",
      "M0 0 H40 M40 0 H0.01",
    ]) {
      assert.deepEqual(
        kinds(plate("cut", [path("a", d)])).filter(
          ([kind]) => kind === "open-cut",
        ),
        [["open-cut", ["a"]]],
        d,
      );
    }
    // What is closed so crosses another part and has a thin web as any outline has.
    assert.deepEqual(
      kinds(
        plate("cut", [
          path("a", "M0 0 H40 M40 40 V0 M40 40 H0 M0 40 V0"),
          { ...rect("b", 40, 40), transform: [1, 0, 0, 1, 30, 30] },
        ]),
      ),
      [["crossing", ["a", "b"]]],
    );
  });

  it("warns of a material that no laser may burn, once for all that is made of it", () => {
    const of = (name: string, machine: string, extra: Operation[] = []) =>
      applyAll(plate("cut", [rect("a", 9, 9), rect("b", 9, 9, 30)]), [
        {
          type: "set-artboard",
          artboard: { width: 100, height: 100, machine },
        },
        { type: "set-material", material: { id: "own-1", name } },
        ...extra,
      ]).document;
    const pvc = of("Hart-PVC 3 mm", "x1");
    const [finding] = checkDocument(pvc);
    assert.deepEqual(finding, {
      kind: "unsafe-material",
      severity: "error",
      ids: ["a", "b"],
      material: "Hart-PVC 3 mm",
      places: [{ key: "unsafe-material:own-1", ids: ["a", "b"] }],
    });
    assert.match(
      checkListHtml(checkDocument(pvc), pvc, textOf("en")),
      /The material Hart-PVC 3 mm is none for a laser: it gives off toxic gas/,
    );
    // The blade of the C1 may cut it, plywood burns well, and nothing is made of nothing.
    assert.deepEqual(kinds(of("Hart-PVC 3 mm", "c1")), []);
    assert.deepEqual(kinds(of("Birch plywood 3 mm", "x1")), []);
    assert.deepEqual(
      kinds(
        of("Hart-PVC 3 mm", "x1", [
          { type: "remove-object", id: "a" },
          { type: "remove-object", id: "b" },
        ]),
      ),
      [],
    );
  });

  it("notes layers without a process, hidden ones, and text in the welcome", () => {
    const welcome = welcomeDocument();
    assert.deepEqual(kinds(welcome), []);
    const { d: _outline, ...bare } = welcome.objects.title as DrawObject & {
      d: string;
    };
    const unwritten = applyAll(welcome, [
      { type: "remove-object", id: "title" },
      {
        type: "add-object",
        layer: "engrave",
        index: 2,
        object: bare as DrawObject,
      },
    ]).document;
    assert.deepEqual(kinds(unwritten), [["text", ["title"]]]);
    const document = applyAll(welcome, [
      { type: "update-layer", id: "engrave", patch: { process: "none" } },
      {
        type: "update-object",
        id: "star",
        patch: { process: "engrave-vector" },
      },
      { type: "update-layer", id: "layer-1", patch: { visible: false } },
    ]).document;
    const findings = checkDocument(document);
    assert.deepEqual(
      findings.map((finding) => [finding.kind, finding.ids, finding.layer]),
      [
        ["hidden", ["frame"], "layer-1"],
        ["no-process", ["circle", "title"], "engrave"],
      ],
    );
    // Hidden or empty without a process, there is nothing to say.
    assert.deepEqual(kinds(plate("none", [])), []);
    const hiddenNone = applyAll(plate("none", [rect("a", 5, 5)]), [
      { type: "update-layer", id: "layer-1", patch: { visible: false } },
    ]).document;
    assert.deepEqual(kinds(hiddenNone), []);
  });

  it("holds the design to its machine: its area, its processes and its finest detail", () => {
    const on = (document: Document, artboard: Document["artboard"]) =>
      applyAll(document, [{ type: "set-artboard", artboard }]).document;
    // Beyond the X1's working area, though within the artboard.
    const x1 = on(
      plate("cut", [rect("far", 10, 10, 650), rect("near", 10, 10)]),
      {
        width: 700,
        height: 400,
        machine: "x1",
      },
    );
    const findings = checkDocument(x1);
    assert.deepEqual(
      findings.map(({ kind, ids, machine }) => [kind, ids, machine]),
      [["beyond-machine", ["far"], "xTool X1"]],
    );
    const html = checkListHtml(findings, x1, textOf("de"), "de");
    assert.match(html, /über den Arbeitsbereich des xTool X1 hinaus/);
    // What the X1 prints and cuts, the O1 prints first and the X1 cuts out after it:
    // outside the artboard is said, and no process the X1 doesn't offer.
    const laser = on(
      plate("print-and-cut", [
        rect("part", 10, 10),
        { ...rect("wide", 700, 10), transform: [1, 0, 0, 1, 10, 50] },
      ]),
      {
        width: 615,
        height: 320,
        machine: "x1",
      },
    );
    assert.deepEqual(
      checkDocument(laser).map(({ kind, ids, process }) => [
        kind,
        ids,
        process,
      ]),
      [["outside", ["wide"], undefined]],
    );
    // What the O1 cuts, the X1 cuts after its print.
    const printed = on(plate("cut", [rect("part", 10, 10)]), {
      width: 330,
      height: 420,
      machine: "o1",
    });
    assert.deepEqual(checkDocument(printed), []);
    // On the O1 and the C1 a layer of print and cut only prints: an open line, two shapes
    // printed over each other and a thin stroke are no cut gone wrong, as they are on a
    // machine that nothing is known of, which cuts them out.
    const prints = [
      rect("lower", 40, 40),
      { ...rect("upper", 40, 40), transform: [1, 0, 0, 1, 30, 30] },
      {
        ...rect("line", 1, 1),
        kind: "path",
        d: "M100 100 L150 120",
        transform: [1, 0, 0, 1, 0, 0],
      },
      { ...rect("thin", 30, 0.05), transform: [1, 0, 0, 1, 10, 200] },
    ] as DrawObject[];
    const board = { width: 330, height: 420 };
    for (const machine of ["o1", "c1"]) {
      assert.deepEqual(
        kinds(on(plate("print-and-cut", prints), { ...board, machine })).filter(
          ([kind]) => kind !== "beyond-machine" && kind !== "outside",
        ),
        [],
        machine,
      );
    }
    // The line round the print, on the layer of the C1 that cuts, is a cut all the same.
    assert.deepEqual(
      kinds(on(plate("cut", prints.slice(2, 3)), { ...board, machine: "c1" })),
      [["open-cut", ["line"]]],
    );
    assert.deepEqual(
      kinds(on(plate("print-and-cut", prints), { width: 500, height: 500 })),
      [
        ["open-cut", ["line"]],
        ["crossing", ["lower", "upper"]],
        ["too-fine", ["thin"]],
        ["tiny", ["thin"]],
      ],
    );
    // A machine of the user's own, with its finest detail; a layer's kerf goes first.
    const own = [
      {
        id: "own-1",
        name: "Blade",
        width: 100,
        height: 100,
        finest: 2,
        linesPerMm: 10,
        processes: ["cut"],
      },
    ] as const;
    const fine = on(
      plate("cut", [rect("slim", 30, 1), rect("other", 5, 5, 60)]),
      {
        width: 100,
        height: 100,
        machine: "own-1",
      },
    );
    const tooFine = checkDocument(fine, own);
    assert.deepEqual(
      tooFine.map(({ kind, ids, size }) => [kind, ids, size]),
      [["too-fine", ["slim"], 2]],
    );
    assert.match(
      checkListHtml(tooFine, fine, textOf("de"), "de"),
      /unter 2 mm/,
    );
    // Not on the C1, whose blade is no finer for the kerf that a laser has in the material.
    const carded = applyAll(
      on(plate("cut", [rect("slim", 30, 0.3)]), { ...board, machine: "c1" }),
      [{ type: "update-layer", id: "layer-1", patch: { kerf: 0.1 } }],
    ).document;
    assert.deepEqual(
      checkDocument(carded)
        .filter(({ kind }) => kind === "too-fine")
        .map(({ ids, size }) => [ids, size]),
      [[["slim"], 0.5]],
    );
    // A process that the machine doesn't offer.
    const scored = on(plate("score", [rect("part", 10, 10)]), {
      width: 100,
      height: 100,
      machine: "own-1",
    });
    const offered = checkDocument(scored, own);
    assert.deepEqual(
      offered.map(({ kind, ids, process }) => [kind, ids, process]),
      [["not-offered", ["part"], "score"]],
    );
    assert.match(
      checkListHtml(offered, scored, textOf("en")),
      /the process Score, which the Blade doesn&#39;t offer/,
    );
    const kerfed = applyAll(fine, [
      { type: "update-layer", id: "layer-1", patch: { kerf: 0.5 } },
    ]).document;
    assert.deepEqual(kinds(kerfed), []);
    assert.deepEqual(
      checkDocument(kerfed, own).map(({ kind }) => kind),
      [],
    );
    // Without any machine, the kerf of a laser; parts that cross; a picture has no lines,
    // so that nothing is made of it where it should be cut.
    const crossing = plate("cut", [
      rect("a", 10, 10),
      { ...rect("b", 10, 10), transform: [1, 0, 0, 1, 15, 15] },
      rect("web", 20, 0.05, 50),
    ]);
    const layer = crossing.layers[0] as Document["layers"][number];
    const withPicture = {
      ...crossing,
      objects: {
        ...crossing.objects,
        pic: {
          ...rect("pic", 5, 5, 70),
          kind: "image",
          src: "data:image/png;base64,",
        } as never,
      },
      layers: [{ ...layer, objects: [...layer.objects, "pic"] }],
    } as Document;
    assert.deepEqual(kinds(withPicture), [
      ["crossing", ["a", "b"]],
      ["too-fine", ["web"]],
      ["tiny", ["web"]],
      ["picture-line", ["pic"]],
    ]);
  });

  it("warns of what the laser makes otherwise than the canvas shows it", () => {
    const black = { fill: "#000000", stroke: null, strokeWidth: 0 };
    const line = { fill: null, stroke: "#000000", strokeWidth: 1 };
    const picture = {
      ...rect("photo", 5, 5, 80),
      kind: "image",
      src: "data:image/png;base64,AAAA",
    } as unknown as DrawObject;
    const shapes: DrawObject[] = [
      { ...rect("frame", 10, 10, 1), style: line },
      // Half as wide, on an object made twice as large.
      {
        ...rect("scaled", 3, 3),
        style: { ...line, strokeWidth: 0.5 },
        transform: [2, 0, 0, 2, 20, 10],
      } as DrawObject,
      { ...rect("thin", 10, 10, 30), style: { ...line, strokeWidth: 0.7 } },
      { ...rect("white", 10, 10, 45), style: { ...black, fill: "#fdfdf6" } },
      // An area burns as it shows, with a wide line round it too, and so does a gradient.
      {
        ...rect("black", 3, 3, 60),
        style: { ...black, stroke: "#000000", strokeWidth: 3 },
      },
      {
        ...rect("fade", 3, 3, 70),
        style: {
          ...black,
          fill: "#ffffff",
          gradient: {
            kind: "linear",
            angle: 0,
            stops: [
              { offset: 0, color: "#ffffff" },
              { offset: 1, color: "#000000" },
            ],
          },
        },
      },
      picture,
    ];
    const made = (
      process: "engrave-vector" | "engrave-raster" | "score" | "cut",
      machine?: string,
    ) => {
      const drawn = applyAll(plate("none", shapes), [
        { type: "update-layer", id: "layer-1", patch: { process } },
      ]).document;
      return checkDocument({
        ...drawn,
        artboard: { ...drawn.artboard, ...(machine ? { machine } : {}) },
      })
        .filter(({ kind }) =>
          ["wide-line", "light-area", "picture-line"].includes(kind),
        )
        .map(({ kind, ids, size, severity }) => [kind, ids, size, severity]);
    };
    const engraved = [
      ["wide-line", ["frame", "scaled"], 1, "warning"],
      ["light-area", ["white"], undefined, "warning"],
    ];
    assert.deepEqual(made("engrave-vector"), engraved);
    assert.deepEqual(made("engrave-vector", "x1"), engraved);
    // What prints shows as it is drawn, and in a crystal every shape becomes points.
    for (const machine of ["o1", "c1", "x1-crystal"]) {
      assert.deepEqual(made("engrave-vector", machine), []);
    }
    // An engraving in greys burns each colour as deep as it is dark.
    assert.deepEqual(made("engrave-raster"), []);
    for (const process of ["cut", "score"] as const) {
      assert.deepEqual(made(process), [
        ["picture-line", ["photo"], undefined, "warning"],
      ]);
    }
    const document = plate("none", shapes);
    const html = checkListHtml(
      checkDocument(
        applyAll(document, [
          {
            type: "update-layer",
            id: "layer-1",
            patch: { process: "engrave-vector" },
          },
          { type: "update-object", id: "photo", patch: { process: "score" } },
        ]).document,
      ),
      document,
      textOf("de"),
      "de",
    );
    assert.match(
      html,
      /2 Linien zum Gravieren sind 1 mm breit oder breiter gezeichnet: Der Laser graviert jede so dünn wie sein Strahl\. „Kontur in Fläche“ macht Flächen daraus\./,
    );
    assert.match(
      html,
      /1 weiße oder helle Fläche zum Gravieren brennt wie jede dunkle/,
    );
    assert.match(
      html,
      /1 Bild soll geschnitten oder geritzt werden, woraus die Maschine nichts macht: Es braucht eine Ebene/,
    );
  });

  it("counts and lists the findings for the status bar", () => {
    const text = textOf("de");
    const welcome = welcomeDocument();
    assert.equal(worstOf([]), "ok");
    assert.match(checkListHtml([], welcome, text), /Bereit für xTool Studio/);
    const document = applyAll(plate("cut", [rect("over", 20, 10, 90)]), [
      {
        type: "add-layer",
        layer: {
          id: "plain",
          name: "<Notes>",
          visible: true,
          locked: false,
          process: "none",
          objects: [],
        },
        index: 1,
      },
      {
        type: "add-object",
        layer: "plain",
        index: 0,
        object: rect("note", 5, 5),
      },
    ]).document;
    const findings = checkDocument(document);
    assert.equal(worstOf(findings), "error");
    assert.equal(countOf(findings), 1);
    const html = checkListHtml(findings, document, text);
    assert.match(
      html,
      /<button type="button" class="finding error" data-finding="0"><span class="mark" aria-hidden="true"><\/span><span class="what">1 Objekt ragt über die Arbeitsfläche hinaus: Schieb es ganz darauf oder mach die Arbeitsfläche größer\.<\/span><\/button><button type="button" class="accept" data-accept="0" title="Passt so" aria-label="Passt so"><svg class="lucide"/,
    );
    assert.match(
      html,
      /Die Ebene „&lt;Notes&gt;“ hat für 1 Objekt keinen Prozess, also entsteht nichts daraus: Wähl einen in den Ebenen\./,
    );
  });
});

describe("the check of a large design", () => {
  it("keeps its time to the number of objects, however dense their curves lie", () => {
    // 400 gears of 240 teeth, each overlapping its neighbours, dense in every cell
    // that they pass: before, every pair of segments in a cell was kept in a set,
    // which took seconds for a few hundred objects and ran out of memory beyond.
    const teeth = 240;
    const gear = Array.from({ length: teeth * 2 }, (_, at) => {
      const angle = (at / (teeth * 2)) * 2 * Math.PI;
      const radius = at % 2 === 0 ? 20 : 19;
      return `${at === 0 ? "M" : "L"}${(radius * Math.cos(angle)).toFixed(3)} ${(radius * Math.sin(angle)).toFixed(3)}`;
    }).join(" ");
    const gearsOf = (count: number) =>
      applyAll(
        plate(
          "cut",
          Array.from({ length: count }, (_, at) =>
            path(`gear${at}`, `${gear} Z`, {
              transform: [
                1,
                0,
                0,
                1,
                25 + (at % 20) * 30,
                25 + Math.floor(at / 20) * 30,
              ],
            }),
          ),
        ),
        [
          {
            type: "set-artboard",
            artboard: { width: 650, height: 650 },
          } as Operation,
        ],
      ).document;
    /** The findings of a check, and how many pairs of lines it looked at for them. */
    const searched = (document: Document) => {
      const before = pairsSearched.count;
      const findings = checkDocument(document);
      return { findings, pairs: pairsSearched.count - before };
    };
    // Counted, not timed: a computer that others keep busy slows one run and not another.
    const quarter = searched(gearsOf(100));
    const all = searched(gearsOf(400));
    assert.ok(
      all.findings.some((finding) => finding.kind === "crossing"),
      "The gears overlap, so their outlines cross.",
    );
    assert.ok(quarter.pairs > 100_000, `${quarter.pairs} pairs`);
    // Four times the gears have some more neighbours than four times as many, as fewer
    // of them stand at the edge, and nothing like sixteen times.
    assert.ok(
      all.pairs < quarter.pairs * 5,
      `The check looked at ${all.pairs} pairs of lines for 400 gears and at ${quarter.pairs} for 100.`,
    );
  });

  it("keeps its time to the number of findings of a kind", () => {
    // Each object of a hidden layer is a finding of the same kind.
    const hidden = (count: number) => {
      const ids = Array.from({ length: count }, (_, at) => `part-${at}`);
      const start = plate("cut", []);
      return {
        ...start,
        layers: start.layers.map((layer) => ({
          ...layer,
          visible: false,
          objects: ids,
        })),
        objects: Object.fromEntries(ids.map((id) => [id, path(id, "M0 0 H9")])),
      };
    };
    const [few, many] = [hidden(10_000), hidden(40_000)];
    /** The time that the processor worked for a check, whatever else kept it busy, in ms. */
    const workOf = (document: ReturnType<typeof hidden>) => {
      const started = process.cpuUsage();
      const [finding] = checkDocument(document);
      const { user, system } = process.cpuUsage(started);
      assert.equal(finding?.places.length, document.layers[0]?.objects.length);
      return (user + system) / 1000;
    };
    // Five runs of each together, in turns, so that what slows the computer slows both:
    // Windows counts this time in steps of 16 ms, so that a single short run may take none.
    let [quarter, all] = [0, 0];
    for (let run = 0; run < 5; run += 1) {
      quarter += workOf(few);
      all += workOf(many);
    }
    // Four times the findings take four times as long, not sixteen.
    assert.ok(
      all < quarter * 10 + 50,
      `The check took ${Math.round(all)} ms for 40,000 findings and ${Math.round(quarter)} ms for 10,000.`,
    );
  });
});

describe("a picture too coarse for its size", () => {
  /** A PNG of a size as a data URL, its pixels clear. */
  const pngUrl = (width: number, height: number) =>
    `data:image/png;base64,${Buffer.from(
      encodePng({ width, height, rgba: new Uint8Array(width * height * 4) }),
    ).toString("base64")}`;
  /** A picture of a side in mm. */
  const photo = (src: string, side: number, original?: string) =>
    ({
      id: "photo",
      name: "photo",
      kind: "image",
      width: side,
      height: side,
      src,
      ...(original ? { original } : {}),
      ...common,
    }) as DrawObject;
  /** A document of one layer engraved in raster, with the objects on it. */
  const engraved = (...objects: DrawObject[]) =>
    applyAll(createDocument({ width: 100, height: 100 }), [
      {
        type: "update-layer",
        id: "layer-1",
        patch: { process: "engrave-raster" },
      },
      ...objects.map(
        (object, index): Operation => ({
          type: "add-object",
          layer: "layer-1",
          index,
          object,
        }),
      ),
    ]).document;
  const coarse = (document: Document) =>
    checkDocument(document)
      .filter((finding) => finding.kind === "coarse")
      .map(({ severity, ids, size }) => [severity, ids, size]);

  it("warns of an engraved picture placed far larger than its pixels, with its dpi", () => {
    // 20 pixels over 50 mm: 10 dpi, where engraving needs 254.
    const document = engraved(photo(pngUrl(20, 20), 50));
    assert.deepEqual(
      checkDocument(document).map((finding) => finding.kind),
      ["coarse"],
    );
    assert.deepEqual(coarse(document), [["warning", ["photo"], 10]]);
  });

  it("finds nothing to say of a sharp picture, nor of one that is cut", () => {
    assert.deepEqual(kinds(engraved(photo(pngUrl(200, 200), 10))), []);
    assert.deepEqual(coarse(plate("cut", [photo(pngUrl(20, 20), 50)])), []);
  });

  it("measures the picture as it came, not the dots that its engraving made of it", () => {
    assert.deepEqual(
      coarse(engraved(photo(pngUrl(200, 200), 50, pngUrl(20, 20)))),
      [["warning", ["photo"], 10]],
    );
    assert.deepEqual(
      coarse(engraved(photo(pngUrl(20, 20), 10, pngUrl(200, 200)))),
      [],
    );
  });

  it("keeps the head of a PNG alone, of the same size, for the check without the pixels", () => {
    const head = sizeOnly(pngUrl(300, 200));
    assert.match(head, /^data:image\/png;base64,/);
    const bytes = Buffer.from(head.slice(head.indexOf(",") + 1), "base64");
    assert.equal(bytes.length, 24);
    const size = pictureSize(bytes);
    assert.deepEqual(
      [size?.type, size?.width, size?.height],
      ["png", 300, 200],
    );
    // A JPEG keeps its size as the head of a PNG too.
    const jpeg = Buffer.from([
      0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 90, 0, 160, 3, 1, 0x11, 0, 2, 0x11,
      1, 3, 0x11, 1,
    ]).toString("base64");
    const fromJpeg = pictureSize(
      Buffer.from(
        sizeOnly(`data:image/jpeg;base64,${jpeg}`).slice(22),
        "base64",
      ),
    );
    assert.deepEqual([fromJpeg?.width, fromJpeg?.height], [160, 90]);
    // Nothing where the picture can't be read.
    assert.equal(sizeOnly("data:image/png;base64,AAAA"), "");
    assert.equal(sizeOnly(""), "");
  });

  it("still finds the picture too coarse in the lean document that the check reads", () => {
    const document = engraved(photo(pngUrl(200, 200), 50, pngUrl(20, 20)));
    const lean = leanDocument(document);
    const picture = lean.objects.photo as Extract<
      DrawObject,
      { kind: "image" }
    >;
    assert.equal("original" in picture, false);
    assert.equal(picture.src, sizeOnly(pngUrl(20, 20)));
    assert.deepEqual(checkDocument(lean), checkDocument(document));
    assert.deepEqual(coarse(lean), [["warning", ["photo"], 10]]);
    // Without an original, the size of the picture itself.
    const plain = leanDocument(engraved(photo(pngUrl(20, 20), 50)));
    assert.deepEqual(coarse(plain), [["warning", ["photo"], 10]]);
    // A picture that keeps 500 PPI keeps its picture as it came by its size alone.
    const kept = leanDocument(
      engraved({
        ...photo(pngUrl(200, 200), 50),
        unscaled: pngUrl(60, 60),
      } as DrawObject),
    ).objects.photo as Extract<DrawObject, { kind: "image" }>;
    assert.equal(kept.unscaled, sizeOnly(pngUrl(60, 60)));
    assert.equal("unscaled" in (plain.objects.photo as DrawObject), false);
  });

  it("tells a picture engraved twice from another one in its place, without the pixels", () => {
    const two = (one: string, other: string) => {
      const document = engraved(photo(one, 10), {
        ...photo(other, 10),
        id: "second",
      } as DrawObject);
      const found = kinds(document);
      assert.deepEqual(kinds(leanDocument(document)), found);
      return found;
    };
    const dark = (level: number) =>
      `data:image/png;base64,${Buffer.from(
        encodePng({
          width: 200,
          height: 200,
          rgba: new Uint8Array(200 * 200 * 4).fill(level),
        }),
      ).toString("base64")}`;
    assert.deepEqual(two(dark(9), dark(9)), [
      ["duplicate", ["photo", "second"]],
    ]);
    assert.deepEqual(two(dark(9), dark(90)), []);
  });

  it("keeps the size of the picture as it came, without its pixels, in the lean document", () => {
    // Before, only another test took this branch, and not on every run, so that the
    // coverage of check.ts fell below 100 % now and then (promptline#460).
    const document = engraved({
      ...photo(pngUrl(40, 40), 50),
      unscaled: pngUrl(200, 200),
    } as DrawObject);
    const picture = leanDocument(document).objects.photo as Extract<
      DrawObject,
      { kind: "image" }
    >;
    assert.equal(picture.unscaled, sizeOnly(pngUrl(200, 200)));
    assert.equal(picture.src, sizeOnly(pngUrl(40, 40)));
    assert.deepEqual(
      checkDocument(leanDocument(document)),
      checkDocument(document),
    );
    // The same picture is read once: the next lean document has the same lean picture.
    assert.equal(leanDocument({ ...document }).objects.photo, picture);
  });
});
