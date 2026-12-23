import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import { inlayShown } from "../src/main/inlay.ts";
import { TOOLS, type Workspace } from "../src/main/mcp/tools.ts";
import {
  inProcessThread,
  Nesting,
  type NestMessage,
  type NestThread,
} from "../src/main/nesting.ts";
import { kitGeometry } from "../src/renderer/canvas/geometry.ts";
import type { Kit } from "../src/renderer/canvas/kit.ts";
import { outlinesHere } from "../src/renderer/combiner.ts";
import {
  cornersText,
  fitText,
  inlayNamesOf,
  inlayRefusalText,
  inlaySheetHtml,
  inlaySummary,
  kerfField,
  readInlaySheet,
} from "../src/renderer/inlay-sheet.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { contextMenu } from "../src/renderer/menu.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import type { Geometry } from "../src/renderer/tools/boolean.ts";
import { inlayCuts, inlayEdit } from "../src/renderer/tools/inlay.ts";
import { kerfEdit } from "../src/renderer/tools/kerf.ts";
import { History } from "../src/shared/document/history.ts";
import {
  besideSpot,
  CORNER_TOLERANCE,
  cornerDepth,
  type Inlay,
  inlayCorners,
  inlayMaterials,
  inlayOperations,
  inlayRefusal,
  inlayShapes,
  inlaySide,
  inlayStart,
  innerSpot,
  sharpCorners,
} from "../src/shared/document/inlay.ts";
import {
  inlayPartProblem,
  MAX_FIT,
} from "../src/shared/document/inlay-part.ts";
import {
  MATERIALS,
  type Material,
  materialOf,
} from "../src/shared/document/materials.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Group,
  type Id,
  MAX_PLATES,
  plateLeft,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  boundsOf,
  outlinesOfData,
  type Point,
} from "../src/shared/document/region.ts";
import type { GeometryRequest } from "../src/shared/geometry-request.ts";
import type { NestLook } from "../src/shared/nest-look.ts";
import { cpuClock } from "./cpu-time.ts";

const require = createRequire(import.meta.url);
const init = require("canvaskit-wasm") as (options: {
  locateFile(file: string): string;
}) => Promise<Kit>;
const kit = await init({
  locateFile: (file) => require.resolve(`canvaskit-wasm/bin/${file}`),
});
const geometry = kitGeometry(kit);

const STYLE = { fill: null, stroke: "#000000", strokeWidth: 0.1 };
/** A star of five points, 40 by 38 mm, whose points are sharper than a pocket. */
const STAR =
  "M 20 0 L 26 14 L 40 14 L 29 23 L 33 38 L 20 29 L 7 38 L 11 23 L 0 14 L 14 14 Z";

const square = (
  id: string,
  x: number,
  y: number,
  side = 30,
  more: Partial<DrawObject> = {},
): DrawObject =>
  ({
    id,
    kind: "rect",
    name: `Square ${id}`,
    transform: [1, 0, 0, 1, x, y],
    style: STYLE,
    process: null,
    width: side,
    height: side,
    cornerRadius: 0,
    ...more,
  }) as DrawObject;

const pathOf = (
  id: string,
  d: string,
  x = 0,
  y = 0,
  more: Partial<DrawObject> = {},
): DrawObject =>
  ({
    id,
    kind: "path",
    name: `Path ${id}`,
    transform: [1, 0, 0, 1, x, y],
    style: STYLE,
    process: null,
    d,
    ...more,
  }) as DrawObject;

/** A drawing of objects on its first layer, with the groups given first. */
function drawing(
  objects: readonly DrawObject[],
  groups: readonly Group[] = [],
  start: Document = createDocument(),
): Document {
  return applyAll(start, [
    ...groups.map((group): Operation => ({ type: "add-group", group })),
    ...objects.map(
      (object, index): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index,
        object,
      }),
    ),
  ]).document;
}

const PLYWOOD = materialOf("plywood-3") as Material;
const POPLAR = materialOf("poplar-4") as Material;

const INLAY: Inlay = {
  base: inlaySide(PLYWOOD),
  insert: inlaySide(POPLAR),
  fit: 0,
  round: true,
  numbers: true,
};

const NAMES = inlayNamesOf("en");

/** The box of path data on the artboard. */
const boxOfData = (d: string) =>
  boundsOf(outlinesOfData(d).loops) as NonNullable<ReturnType<typeof boundsOf>>;

/** The objects that a step adds, by their layers' names. */
function added(document: Document, operations: readonly Operation[]) {
  const after = applyAll(document, [...operations]).document;
  return Object.fromEntries(
    after.layers.map((layer) => [
      layer.name,
      layer.objects.map((id) => after.objects[id] as DrawObject),
    ]),
  );
}

describe("the part of an inlay that a group keeps", () => {
  it("is a pocket or an insert with its number, its kerf and its fit", () => {
    assert.equal(
      inlayPartProblem({ part: "pocket", number: 1, kerf: 0.15 }),
      null,
    );
    assert.equal(
      inlayPartProblem({ part: "insert", number: 2, kerf: 2, fit: -MAX_FIT }),
      null,
    );
    for (const wrong of [
      null,
      { part: "lid", number: 1, kerf: 0 },
      { part: "pocket", number: 1.5, kerf: 0 },
      { part: "pocket", number: 0, kerf: 0 },
      { part: "pocket", number: 1, kerf: "0.1" },
      { part: "pocket", number: 1, kerf: -0.1 },
      { part: "pocket", number: 1, kerf: 2.1 },
      { part: "insert", number: 1, kerf: 0, fit: "0" },
      { part: "insert", number: 1, kerf: 0, fit: 0.31 },
    ]) {
      assert.match(
        inlayPartProblem(wrong) as string,
        /a pocket or an insert, its number from 1/,
      );
    }
  });

  it("goes with its group through the steps, which refuse a wrong one", () => {
    const pocket = { part: "pocket", number: 1, kerf: 0.15 } as const;
    const document = drawing(
      [],
      [{ id: "g", name: "Pocket 1", inlay: pocket }],
    );
    assert.deepEqual(document.groups?.g?.inlay, pocket);
    assert.throws(
      () =>
        drawing(
          [],
          [
            {
              id: "g",
              name: "Pocket 1",
              inlay: { part: "pocket", number: 0, kerf: 0 },
            },
          ],
        ),
      /The inlay of the group g is wrong: it is a pocket or an insert/,
    );
  });

  it("keeps the export from making up for the kerf a second time", async () => {
    const document = applyAll(
      drawing(
        [
          square("pocket", 10, 10, 20, { group: "g" }),
          square("plain", 50, 10, 20),
        ],
        [
          {
            id: "g",
            name: "Pocket 1",
            inlay: { part: "pocket", number: 1, kerf: 0.2 },
          },
        ],
      ),
      [
        {
          type: "update-layer",
          id: "layer-1",
          patch: { process: "cut", kerf: 0.2 },
        },
      ],
    ).document;
    const made = await kerfEdit(document, outlinesHere(geometry));
    assert.deepEqual(
      made?.operations.flatMap((operation) =>
        operation.type === "remove-object" ? [operation.id] : [],
      ),
      ["plain"],
    );
  });
});

describe("the materials of an inlay", () => {
  it("takes the kerf and the values of a material, or a kerf of its own", () => {
    assert.deepEqual(inlaySide(PLYWOOD, "de"), {
      material: { id: "plywood-3", name: "Birkensperrholz 3 mm" },
      kerf: 0.15,
      cut: PLYWOOD.laser.cut,
      engrave: PLYWOOD.laser["engrave-vector"],
    });
    assert.equal(inlaySide(PLYWOOD, "en", 0.1).kerf, 0.1);
    const own: Material = {
      id: "own-cork",
      name: { en: "Cork", de: "Kork" },
      thickness: 2,
      laser: { cut: { power: 30, speed: 20, passes: 1 } },
    };
    assert.deepEqual(inlaySide(own), {
      material: { id: "own-cork", name: "Cork" },
      kerf: 0,
      cut: own.laser.cut,
      engrave: undefined,
    });
  });

  it("is made of what the laser cuts, the base the drawing's and the insert another as thick", () => {
    const cutting = inlayMaterials(MATERIALS);
    assert.ok(cutting.every((material) => material.laser.cut));
    assert.ok(!cutting.some((material) => material.id === "slate"));
    const start = (library: readonly Material[], chosen: string | null) => {
      const found = inlayStart(library, chosen);
      return found && [found.base.id, found.insert.id];
    };
    assert.deepEqual(start(MATERIALS, "walnut-3"), ["walnut-3", "plywood-3"]);
    assert.deepEqual(start(MATERIALS, null), ["plywood-3", "poplar-3"]);
    assert.deepEqual(start(MATERIALS, "slate"), ["plywood-3", "poplar-3"]);
    assert.deepEqual(start(MATERIALS, "leather-2"), ["leather-2", "plywood-3"]);
    assert.deepEqual(start([PLYWOOD], null), ["plywood-3", "plywood-3"]);
    assert.equal(start([materialOf("slate") as Material], null), null);
  });
});

describe("the shapes of an inlay", () => {
  it("are closed shapes and texts with outlines, not what is already one", () => {
    const base = createDocument();
    const objects: DrawObject[] = [
      square("rect", 0, 0),
      {
        id: "ellipse",
        kind: "ellipse",
        name: "Dot",
        transform: [1, 0, 0, 1, 50, 50],
        style: STYLE,
        process: null,
        radiusX: 10,
        radiusY: 5,
      },
      pathOf("closed", STAR),
      pathOf("open", "M0 0 L10 10"),
      pathOf("broken", "nonsense"),
      pathOf("empty", ""),
      {
        id: "letters",
        kind: "text",
        name: "Letters",
        transform: [1, 0, 0, 1, 0, 0],
        style: STYLE,
        process: null,
        text: "A",
        fontFamily: "Inter",
        fontSize: 10,
        d: STAR,
      },
      {
        id: "lines",
        kind: "text",
        name: "Lines",
        transform: [1, 0, 0, 1, 0, 0],
        style: STYLE,
        process: null,
        text: "A",
        fontFamily: "Hershey Sans",
        fontSize: 10,
        d: "M0 0 L5 10",
      },
      {
        id: "unlaid",
        kind: "text",
        name: "Unlaid",
        transform: [1, 0, 0, 1, 0, 0],
        style: STYLE,
        process: null,
        text: "A",
        fontFamily: "Inter",
        fontSize: 10,
      },
      {
        id: "photo",
        kind: "image",
        name: "Photo",
        transform: [1, 0, 0, 1, 0, 0],
        style: STYLE,
        process: null,
        width: 10,
        height: 10,
        src: "data:image/png;base64,",
      },
      square("helper", 0, 0, 10, { helper: true }),
      square("pocket", 0, 0, 10, { group: "inlaid" }),
      square("grouped", 0, 0, 10, { group: "plain" }),
    ];
    const document: Document = {
      ...base,
      objects: Object.fromEntries(objects.map((object) => [object.id, object])),
      groups: {
        inlaid: {
          id: "inlaid",
          name: "Pocket 1",
          inlay: { part: "pocket", number: 1, kerf: 0 },
        },
        plain: { id: "plain", name: "Plain" },
      },
    };
    assert.deepEqual(
      inlayShapes(document, [...objects.map((object) => object.id), "gone"]),
      ["rect", "ellipse", "closed", "letters", "grouped"],
    );
  });

  it("is refused without a shape, with variants and with all plates taken", () => {
    const document = drawing([square("a", 0, 0)]);
    assert.equal(inlayRefusal(document, []), "shapes");
    assert.equal(inlayRefusal(document, ["a"]), null);
    assert.equal(
      inlayRefusal(drawing([square("a", 0, 0, 30, { variant: "A" })]), ["a"]),
      "variants",
    );
    assert.equal(
      inlayRefusal({ ...document, plates: MAX_PLATES }, ["a"]),
      "plates",
    );
  });
});

describe("the corners of an inlay", () => {
  it("reach past the round corner of the pocket by its radius and their angle", () => {
    const close = (actual: number, expected: number) =>
      assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} ≠ ${expected}`);
    // A right angle reaches 0.03 mm past a beam of 0.15 mm: it fits.
    close(cornerDepth(Math.PI / 2, 0.075, 0), 0.075 * (Math.SQRT2 - 1));
    assert.ok(cornerDepth(Math.PI / 2, 0.075, 0) < CORNER_TOLERANCE);
    // A corner of its own radius larger than the beam's fits as it is.
    close(cornerDepth(Math.PI / 2, 0.075, 0, 1), 0);
    // A loose fit takes the tip back, beyond what a corner of its own radius does.
    close(cornerDepth(Math.PI / 3, 0.075, 0.2), 0);
    close(cornerDepth(Math.PI / 3, 0.075, 0.2, 0.1), 0);
    // A tight fit doesn't take it back.
    close(cornerDepth(Math.PI / 3, 0.075, -0.1), 0.075);
    // A tip of no angle reaches as far as the sine of 0.01 lets it.
    close(cornerDepth(0, 0.075, 0), 0.075 / 0.01 - 0.075);
  });

  it("are the tips of a shape too sharp for its pocket", () => {
    const tips = sharpCorners(pathOf("star", STAR, 100, 50), 0.075, 0);
    assert.deepEqual(
      tips.map((tip) => tip.at),
      [
        [120, 50],
        [140, 64],
        [133, 88],
        [107, 88],
        [100, 64],
      ],
    );
    assert.ok(tips.every((tip) => tip.depth > CORNER_TOLERANCE));
    // A loose fit lets them go in.
    assert.deepEqual(sharpCorners(pathOf("star", STAR), 0.075, 0.05), []);
    // A square's right angles fit, an ellipse has none, nor has broken data.
    assert.deepEqual(sharpCorners(square("a", 0, 0), 0.075, 0), []);
    assert.deepEqual(
      sharpCorners(
        {
          id: "e",
          kind: "ellipse",
          name: "E",
          transform: [1, 0, 0, 1, 0, 0],
          style: STYLE,
          process: null,
          radiusX: 5,
          radiusY: 5,
        },
        0.075,
        0,
      ),
      [],
    );
    assert.deepEqual(sharpCorners(pathOf("x", "nonsense"), 0.075, 0), []);
    assert.deepEqual(sharpCorners(pathOf("x", "M5 5 L5 5 Z"), 0.075, 0), []);
  });

  it("are a slanted rectangle's acute corners, a lens's tips and a text's points", () => {
    // Slanted by 45°, two corners of the rectangle have 45° and two 135°.
    const slanted = sharpCorners(
      square("s", 0, 0, 10, { transform: [1, 0, 1, 1, 0, 0] }),
      0.075,
      0,
    );
    assert.deepEqual(
      slanted.map((tip) => tip.at),
      [
        [0, 0],
        [20, 10],
      ],
    );
    // The curves of a lens meet at a sharp angle at each end; its handles say so.
    const lens = sharpCorners(
      pathOf("lens", "M0 0 C 10 -3 20 -3 30 0 C 20 3 10 3 0 0 Z"),
      0.075,
      0,
    );
    assert.deepEqual(
      lens.map((tip) => tip.at),
      [
        [0, 0],
        [30, 0],
      ],
    );
    // A handle on its point says nothing of the direction, the next one does.
    assert.deepEqual(
      sharpCorners(pathOf("d", "M0 0 C 0 0 10 0 10 10 L 0 10 Z"), 0.075, 0),
      [],
    );
    const text: DrawObject = {
      id: "t",
      kind: "text",
      name: "T",
      transform: [1, 0, 0, 1, 0, 0],
      style: STYLE,
      process: null,
      text: "*",
      fontFamily: "Inter",
      fontSize: 10,
      d: STAR,
    };
    assert.equal(sharpCorners(text, 0.075, 0).length, 5);
  });

  it("leave out a notch, whose sharp angle points out of the shape", () => {
    const notch = pathOf("n", "M0 0 L9 0 L10 10 L11 0 L20 0 L20 20 L0 20 Z");
    assert.deepEqual(
      sharpCorners(notch, 0.075, 0).map((tip) => tip.at),
      [],
    );
  });

  it("count for the shapes of an inlay, with the deepest", () => {
    const document = drawing([square("a", 0, 0), pathOf("star", STAR, 50, 50)]);
    assert.deepEqual(inlayCorners(document, ["a", "star"], INLAY), {
      count: 5,
      deepest: 0.148,
      shapes: ["star"],
    });
  });
});

describe("the cuts of an inlay", () => {
  it("are the pocket half the base's kerf inside, the insert half its own outside", () => {
    const document = drawing([square("a", 10, 10)]);
    const { cuts, skipped } = inlayCuts(document, ["a"], INLAY, geometry);
    assert.deepEqual(skipped, []);
    const [cut] = cuts as [{ id: Id; pocket: string; insert: string }];
    const pocket = boxOfData(cut.pocket);
    const insert = boxOfData(cut.insert);
    const near = (actual: number, expected: number) =>
      assert.ok(Math.abs(actual - expected) < 1e-3, `${actual} ≠ ${expected}`);
    near(pocket.x, 10.075);
    near(pocket.width, 29.85);
    near(insert.x, 10 - 0.085);
    near(insert.width, 30.17);
    // A loose fit takes off each side of the insert, a tight one adds.
    const loose = inlayCuts(document, ["a"], { ...INLAY, fit: 0.1 }, geometry);
    near(boxOfData((loose.cuts[0] as { insert: string }).insert).width, 29.97);
    const tight = inlayCuts(document, ["a"], { ...INLAY, fit: -0.1 }, geometry);
    near(boxOfData((tight.cuts[0] as { insert: string }).insert).width, 30.37);
  });

  it("round the sharp points of a shape by the beam, so that its insert goes in", () => {
    const document = drawing([pathOf("star", STAR, 0, 10)]);
    const top = (inlay: Inlay) =>
      boxOfData(
        (
          inlayCuts(document, ["star"], inlay, geometry).cuts[0] as {
            insert: string;
          }
        ).insert,
      ).y;
    // The sharp point stands out above the star; rounded, it stays inside it.
    assert.ok(top({ ...INLAY, round: false }) < 10);
    assert.ok(top(INLAY) > 10);
  });

  it("are the outline itself without a kerf, and skip what nothing is left of", () => {
    const document = drawing([square("a", 0, 0), square("thin", 50, 0, 0.1)]);
    const none = { ...INLAY, base: { ...INLAY.base, kerf: 0 } };
    const { cuts, skipped } = inlayCuts(
      document,
      ["a", "thin"],
      { ...none, insert: { ...none.insert, kerf: 0 } },
      geometry,
    );
    assert.deepEqual(skipped, []);
    assert.equal(
      (cuts[0] as { pocket: string }).pocket,
      geometry.outline(document.objects.a as DrawObject),
    );
    assert.deepEqual(
      inlayCuts(document, ["a", "thin"], INLAY, geometry).skipped,
      ["thin"],
    );
    const blind: Geometry = { ...geometry, outline: () => null };
    assert.deepEqual(inlayCuts(document, ["a"], INLAY, blind).skipped, ["a"]);
  });

  it("make no inlay of nothing, or of what is too thin", () => {
    const document = drawing([square("thin", 50, 0, 0.1)]);
    assert.deepEqual(inlayEdit(document, [], INLAY, NAMES, geometry), {
      refused: "shapes",
    });
    assert.deepEqual(inlayEdit(document, ["thin"], INLAY, NAMES, geometry), {
      refused: "thin",
    });
  });
});

describe("the step of an inlay", () => {
  it("cuts the pockets on the base, and the inserts with their numbers on a plate of their own", () => {
    const document = drawing([
      square("a", 20, 20),
      pathOf("star", STAR, 80, 20),
    ]);
    const made = inlayEdit(document, ["a", "star"], INLAY, NAMES, geometry);
    assert.ok(!("refused" in made));
    assert.equal(made.label, "Make an inlay of 2 shape(s)");
    assert.deepEqual(made.pockets, ["group-1", "group-3"]);
    assert.deepEqual(made.inserts, ["group-2", "group-4"]);
    assert.equal(made.plate, 1);
    assert.deepEqual(made.skipped, []);
    const after = applyAll(document, made.operations).document;
    assert.equal(after.plates, 2);
    assert.equal(after.objects.a, undefined);
    assert.deepEqual(after.groups?.["group-2"], {
      id: "group-2",
      name: "Insert 1",
      inlay: { part: "insert", number: 1, kerf: 0.17, fit: 0 },
    });
    const layers = added(document, made.operations);
    assert.deepEqual(Object.keys(layers), [
      "Layer 1",
      "Base plate",
      "Insert",
      "Base plate · numbers",
      "Insert · numbers",
    ]);
    const layerNamed = (name: string) =>
      after.layers.find((layer) => layer.name === name);
    assert.deepEqual(layerNamed("Base plate")?.laser, PLYWOOD.laser.cut);
    assert.equal(layerNamed("Base plate")?.process, "cut");
    assert.deepEqual(layerNamed("Insert")?.laser, POPLAR.laser.cut);
    assert.deepEqual(
      layerNamed("Insert · numbers")?.laser,
      POPLAR.laser["engrave-vector"],
    );
    // Each insert lies on the next plate where its shape lay, with its number inside.
    const [insert] = layers.Insert as [DrawObject];
    assert.deepEqual(insert.transform, [1, 0, 0, 1, plateLeft(document, 1), 0]);
    const numbers = layers["Insert · numbers"] as DrawObject[];
    assert.deepEqual(
      numbers.map((number) => number.kind === "text" && number.text),
      ["1", "2"],
    );
    const inside = (outer: DrawObject, inner: DrawObject) => {
      const box = boxOfData((outer as { d: string }).d);
      const shown = applyAll(document, []).document;
      void shown;
      const [x, y] = [inner.transform[4], inner.transform[5]];
      return (
        x > box.x + outer.transform[4] &&
        x < box.x + outer.transform[4] + box.width &&
        y > box.y &&
        y < box.y + box.height
      );
    };
    assert.ok(inside(insert, numbers[0] as DrawObject));
    // The pocket's number lies beside it, clear of it.
    const [pocket] = layers["Base plate"] as [DrawObject];
    const [label] = layers["Base plate · numbers"] as [DrawObject];
    assert.ok(!inside(pocket, label));
    assert.equal(label.group, "group-1");
    // All of it one step, which undo takes back.
    const history = new History(document);
    history.commit({
      label: made.label,
      author: { kind: "user" },
      operations: made.operations,
    });
    history.undo();
    assert.deepEqual(history.document.objects, document.objects);
    assert.deepEqual(history.document.layers, document.layers);
    assert.equal(history.document.plates, undefined);
  });

  it("leaves the numbers out where asked, for one shape, and where an insert has no room", () => {
    const document = drawing([
      square("a", 20, 20),
      square("b", 80, 20),
      square("tiny", 140, 20, 1),
    ]);
    const count = (inlay: Inlay, ids: readonly Id[]) => {
      const made = inlayEdit(document, ids, inlay, NAMES, geometry);
      assert.ok(!("refused" in made));
      return made.operations.filter(
        (operation) =>
          operation.type === "add-object" && operation.object.kind === "text",
      ).length;
    };
    assert.equal(count(INLAY, ["a", "b", "tiny"]), 4);
    assert.equal(count({ ...INLAY, numbers: false }, ["a", "b"]), 0);
    assert.equal(count(INLAY, ["a"]), 0);
  });

  it("goes onto the layers of a former inlay, a new one beside a locked one", () => {
    const first = drawing([square("a", 20, 20), square("b", 80, 20)]);
    const made = inlayEdit(first, ["a", "b"], INLAY, NAMES, geometry);
    assert.ok(!("refused" in made));
    const after = applyAll(first, [
      ...made.operations,
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: square("c", 20, 100),
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 1,
        object: square("d", 80, 100),
      },
    ]).document;
    const again = inlayEdit(
      { ...after, plates: 1 },
      ["c", "d"],
      INLAY,
      NAMES,
      geometry,
    );
    assert.ok(!("refused" in again));
    assert.equal(
      again.operations.filter((operation) => operation.type === "add-layer")
        .length,
      0,
    );
    const locked = applyAll(after, [
      {
        type: "update-layer",
        id: after.layers[1]?.id as string,
        patch: { locked: true },
      },
    ]).document;
    const beside = inlayEdit(locked, ["c", "d"], INLAY, NAMES, geometry);
    assert.ok(!("refused" in beside));
    assert.deepEqual(
      beside.operations.flatMap((operation) =>
        operation.type === "add-layer" ? [operation.layer.name] : [],
      ),
      ["Base plate"],
    );
  });

  it("engraves the numbers of a material without values on a layer without them", () => {
    const cork: Material = {
      id: "own-cork",
      name: { en: "Cork", de: "Kork" },
      thickness: 2,
      kerf: 0.1,
      laser: { cut: { power: 30, speed: 20, passes: 1 } },
    };
    // A layer of the base's name without values isn't the base's.
    const document = applyAll(
      drawing([square("a", 20, 20), square("b", 80, 20)]),
      [
        {
          type: "add-layer",
          layer: {
            id: "plain",
            name: "Base plate",
            visible: true,
            locked: false,
            process: "cut",
            objects: [],
          },
          index: 1,
        },
      ],
    ).document;
    const inlay = { ...INLAY, insert: inlaySide(cork) };
    const made = inlayEdit(document, ["a", "b"], inlay, NAMES, geometry);
    assert.ok(!("refused" in made));
    const layersOf = (operations: readonly Operation[]) =>
      operations.flatMap((operation) =>
        operation.type === "add-layer"
          ? [[operation.layer.name, "laser" in operation.layer]]
          : [],
      );
    assert.deepEqual(layersOf(made.operations), [
      ["Base plate", true],
      ["Insert", true],
      ["Base plate · numbers", true],
      ["Insert · numbers", false],
    ]);
    // The next inlay of cork engraves on the same layer without values.
    const after = applyAll(document, [
      ...made.operations,
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: square("c", 20, 100),
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 1,
        object: square("d", 80, 100),
      },
    ]).document;
    const again = inlayEdit(
      { ...after, plates: 1 },
      ["c", "d"],
      inlay,
      NAMES,
      geometry,
    );
    assert.ok(!("refused" in again));
    assert.deepEqual(layersOf(again.operations), []);
  });

  it("makes an inlay of shapes on another plate, and takes their emptied group along", () => {
    const start = { ...createDocument(), plates: 2 };
    const left = plateLeft(start, 1);
    const document = drawing(
      [
        square("a", left + 20, 20, 30, { group: "pair" }),
        square("b", left + 80, 20, 30, { group: "pair" }),
        square("c", left + 20, 100, 30, { group: "kept" }),
        square("stays", left + 80, 100, 30, { group: "kept" }),
      ],
      [
        { id: "pair", name: "Pair" },
        { id: "kept", name: "Kept" },
        { id: "group-1", name: "Taken" },
      ],
      start,
    );
    const made = inlayEdit(document, ["a", "b", "c"], INLAY, NAMES, geometry);
    assert.ok(!("refused" in made));
    assert.deepEqual(made.pockets, ["group-2", "group-4", "group-6"]);
    assert.equal(made.plate, 2);
    assert.deepEqual(
      made.operations.filter(
        (operation) =>
          operation.type === "remove-group" || operation.type === "set-plates",
      ),
      [
        { type: "remove-group", id: "pair" },
        { type: "set-plates", plates: 3 },
      ],
    );
    const layers = added(document, made.operations);
    const [insert] = layers.Insert as [DrawObject];
    assert.equal(insert.transform[4], plateLeft(document, 2) - left);
    // The numbers beside the pockets stay on the plate of the pockets.
    for (const label of layers["Base plate · numbers"] as DrawObject[]) {
      assert.ok(label.transform[4] > left);
    }
  });

  it("lays a number beside a box where there is room for it, above unless taken", () => {
    const area = { x: 0, y: 0, width: 100, height: 100 };
    const around = { x: 40, y: 40, width: 20, height: 20 };
    const spot = (
      taken: { x: number; y: number; width: number; height: number }[],
      at = around,
    ) => besideSpot(at, 4, 2, area, taken);
    assert.deepEqual(spot([]), [50, 38]);
    // Above the area, it goes below.
    assert.deepEqual(spot([], { ...around, y: 1 }), [50, 23]);
    // Above and below taken, it goes to the left, then to the right.
    const above = { x: 45, y: 30, width: 10, height: 9 };
    const below = { x: 45, y: 61, width: 10, height: 9 };
    assert.deepEqual(spot([above, below]), [37, 50]);
    const leftSide = { x: 30, y: 45, width: 9, height: 10 };
    assert.deepEqual(spot([above, below, leftSide]), [63, 50]);
    // Nowhere free, it goes above.
    const rightSide = { x: 61, y: 45, width: 9, height: 10 };
    assert.deepEqual(spot([above, below, leftSide, rightSide]), [50, 38]);
    // The edges of the area count on each side.
    assert.deepEqual(spot([], { x: 1, y: 1, width: 98, height: 98 }), [50, -1]);
    assert.deepEqual(
      besideSpot({ x: 2, y: 2, width: 96, height: 96 }, 4, 2, area, []),
      [50, 0],
    );
  });

  it("finds the point inside farthest from the edges", () => {
    const loops: Point[][] = [
      [
        [0, 0],
        [20, 0],
        [20, 10],
        [0, 10],
      ],
    ];
    const { at, room } = innerSpot(loops);
    assert.ok(Math.abs(room - 5) < 0.01);
    assert.ok(Math.abs(at[1] - 5) < 0.01);
    // A ring has no room in its hole, only in its band, widest at a corner.
    const ring = innerSpot([
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ],
      [
        [1, 1],
        [9, 1],
        [9, 9],
        [1, 9],
      ],
    ]);
    assert.ok(ring.room > 0.5 && ring.room < 0.6);
    assert.ok(ring.at[0] < 1 && ring.at[1] < 1);
  });

  it("gives thousands of shapes ids that nothing has yet, at once", () => {
    const shapes = Array.from({ length: 4000 }, (_, at) =>
      square(`path-${at * 2 + 1}`, (at % 60) * 5, Math.floor(at / 60) * 5, 4),
    );
    const document = drawing(shapes);
    const cuts = shapes.map((shape) => {
      const [, , , , x, y] = shape.transform;
      const d = `M${x} ${y} h4 v4 h-4 Z`;
      return { id: shape.id, pocket: d, insert: d };
    });
    const spent = cpuClock();
    const made = inlayOperations(
      document,
      cuts,
      { ...INLAY, numbers: false },
      NAMES,
    );
    // It took ten seconds while the ids were counted from 1 for each.
    assert.ok(spent() < 4000);
    const ids = made.operations.flatMap((operation) =>
      operation.type === "add-object" ? [operation.object.id] : [],
    );
    assert.equal(new Set(ids).size, 8000);
    assert.deepEqual([...ids].slice(0, 3), ["path-2", "path-6", "path-10"]);
    assert.ok(ids.every((id) => !document.objects[id]));
  });

  it("takes the shapes in the order given, numbered from 1", () => {
    const document = drawing([square("a", 20, 20), square("b", 80, 20)]);
    const made = inlayOperations(
      document,
      [
        {
          id: "b",
          pocket: "M80 20 L110 20 L110 50 L80 50 Z",
          insert: "M80 20 L110 20 L110 50 L80 50 Z",
        },
        {
          id: "a",
          pocket: "M20 20 L50 20 L50 50 L20 50 Z",
          insert: "M20 20 L50 20 L50 50 L20 50 Z",
        },
      ],
      INLAY,
      NAMES,
    );
    const names = made.operations.flatMap((operation) =>
      operation.type === "add-group" ? [operation.group.name] : [],
    );
    assert.deepEqual(names, ["Pocket 1", "Insert 1", "Pocket 2", "Insert 2"]);
  });
});

/** A nesting whose thread does what the test says when it is asked. */
function scriptedNesting(
  answer: (tell: (message: NestMessage) => void, nesting: Nesting) => void,
): Nesting {
  const nesting: Nesting = new Nesting(() => {
    const listeners: ((message: NestMessage) => void)[] = [];
    return {
      postMessage: () =>
        setImmediate(() =>
          answer((message) => {
            for (const listener of listeners) {
              listener(message);
            }
          }, nesting),
        ),
      on: (event: string, listener: (message: NestMessage) => void) => {
        if (event === "message") {
          listeners.push(listener);
        }
      },
      terminate: () => {},
    } as unknown as NestThread;
  });
  return nesting;
}

describe("an inlay as the window and the chat make it", () => {
  const start = drawing([square("a", 20, 20), square("b", 80, 20)]);
  const made = inlayEdit(start, ["a", "b"], INLAY, NAMES, geometry);
  assert.ok(!("refused" in made));

  it("nests its inserts live onto their plate, and is one step with the nesting", async () => {
    const history = { document: start };
    const looks: (NestLook | null)[] = [];
    const steps: { label: string; operations: Operation[] }[] = [];
    const outcome = await inlayShown(
      new Nesting(() => inProcessThread(25, 0)),
      history,
      made,
      (look) => looks.push(look),
      (label, operations) => {
        steps.push({ label, operations });
        history.document = applyAll(history.document, operations).document;
      },
    );
    assert.deepEqual(outcome, {
      kind: "made",
      nested: { left: 0, plates: 2 },
    });
    assert.equal(steps.length, 1);
    assert.equal(steps[0]?.label, "Make an inlay of 2 shape(s)");
    assert.ok((steps[0]?.operations.length as number) > made.operations.length);
    // The inlay shows at once, then each way of the nesting, then nothing.
    assert.equal(looks[0]?.kind, "nesting");
    assert.equal((looks[0] as { document: Document }).document.plates, 2);
    assert.ok(looks.length > 2);
    assert.equal(looks.at(-1), null);
    // The inserts lie on the second plate, each with its number.
    const after = history.document;
    for (const group of made.inserts) {
      const members = Object.values(after.objects).filter(
        (object) => object.group === group,
      );
      assert.equal(members.length, 2);
      for (const member of members) {
        assert.ok(member.transform[4] > plateLeft(after, 1) - 60);
      }
    }
  });

  it("is made without the nesting where asked, or where Escape ends it", async () => {
    const steps: number[] = [];
    const history = { document: start };
    const shown: (NestLook | null)[] = [];
    assert.deepEqual(
      await inlayShown(
        scriptedNesting(() => {}),
        history,
        made,
        (look) => shown.push(look),
        (_label, operations) => steps.push(operations.length),
        false,
      ),
      { kind: "made", nested: null },
    );
    assert.equal(shown.length, 0);
    const escaped = await inlayShown(
      scriptedNesting((_tell, nesting) => nesting.cancel()),
      history,
      made,
      (look) => shown.push(look),
      (_label, operations) => steps.push(operations.length),
    );
    assert.deepEqual(escaped, { kind: "made", nested: "stopped" });
    assert.deepEqual(steps, [made.operations.length, made.operations.length]);
    assert.equal(shown.at(-1), null);
  });

  it("changes nothing where the drawing changed meanwhile, and says why the nesting failed", async () => {
    const history = { document: start };
    const steps: string[] = [];
    const outcome = await inlayShown(
      scriptedNesting((tell) => {
        history.document = { ...start };
        tell({ type: "done", result: null });
      }),
      history,
      made,
      () => {},
      (label) => steps.push(label),
    );
    assert.deepEqual(outcome, { kind: "cancelled" });
    assert.equal(steps.length, 0);
    const shown: (NestLook | null)[] = [];
    await assert.rejects(
      inlayShown(
        scriptedNesting((tell) =>
          tell({ type: "failed", message: "The worker broke." }),
        ),
        { document: start },
        made,
        (look) => shown.push(look),
        (label) => steps.push(label),
      ),
      /The worker broke/,
    );
    assert.equal(shown.at(-1), null);
    assert.deepEqual(steps, []);
  });
});

describe("the tool make_inlay", () => {
  const document = applyAll(
    drawing([
      square("a", 20, 20),
      pathOf("star", STAR, 80, 20),
      pathOf("open", "M0 0 L10 10"),
    ]),
    [{ type: "set-material", material: { id: "plywood-3", name: "Plywood" } }],
  ).document;
  const tool = TOOLS.find((each) => each.name === "make_inlay");
  assert.ok(tool);

  /** A workspace whose window makes the inlay with CanvasKit, as the page does. */
  function space(more: Partial<Workspace> = {}) {
    const asked: GeometryRequest[] = [];
    const workspace: Workspace = {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
      geometry: async (request, asking) => {
        asked.push(request);
        const made =
          request.kind === "inlay"
            ? inlayEdit(asking, request.ids, request.inlay, NAMES, geometry)
            : { refused: "shapes" as const };
        return "refused" in made ? null : made;
      },
      ...more,
    };
    const call = (args: Record<string, unknown>) =>
      tool?.run(workspace, args as never) as Promise<Record<string, unknown>>;
    return { workspace, asked, call };
  }

  it("makes the pockets and the inserts, nests them, and says what it made", async () => {
    const looks: (string | null)[] = [];
    const { workspace, asked, call } = space({
      progress: (look) => looks.push(look ? look.kind : null),
    });
    const made = await call({ ids: ["a", "star", "open"], insert: "poplar-4" });
    // The window shows the nesting as it runs, and nothing once it ends.
    assert.ok(looks.length > 1);
    assert.equal(looks.at(-1), null);
    assert.deepEqual(made, {
      pockets: ["group-1", "group-3"],
      inserts: ["group-2", "group-4"],
      plate: 2,
      plates: 2,
      kerf: { base: 0.15, insert: 0.17 },
      fit: 0,
      corners: { count: 5, deepest: 0.148, rounded: true },
      skipped: [],
      nested: { left: 0 },
    });
    const [request] = asked as [Extract<GeometryRequest, { kind: "inlay" }>];
    assert.deepEqual(request.ids, ["a", "star"]);
    assert.deepEqual(request.inlay.base.material, {
      id: "plywood-3",
      name: "Birch plywood 3 mm",
    });
    // One step of the agent.
    assert.equal(workspace.history.steps.length, 1);
    assert.equal(
      workspace.history.steps[0]?.label,
      "Make an inlay of 2 shape(s)",
    );
    assert.deepEqual(workspace.history.steps[0]?.author, {
      kind: "agent",
      client: "Test agent",
    });
  });

  it("takes the kerfs, the fit and the switches given", async () => {
    const { asked, call } = space();
    const made = await call({
      ids: ["a"],
      base: "walnut-3",
      insert: "plywood-3",
      baseKerf: 0.2,
      insertKerf: 0.1,
      fit: 0.05,
      round: false,
      numbers: false,
      nest: false,
    });
    assert.deepEqual(
      [made.kerf, made.fit, made.corners, made.nested],
      [
        { base: 0.2, insert: 0.1 },
        0.05,
        { count: 0, deepest: 0, rounded: false },
        null,
      ],
    );
    const [request] = asked as [Extract<GeometryRequest, { kind: "inlay" }>];
    assert.deepEqual(
      [request.inlay.round, request.inlay.numbers, request.inlay.fit],
      [false, false, 0.05],
    );
  });

  it("says why it makes no inlay", async () => {
    const { call } = space();
    await assert.rejects(
      call({ ids: ["open"], insert: "poplar-4" }),
      /None of the objects is a shape that an inlay is made of/,
    );
    await assert.rejects(
      call({ ids: ["a"], insert: "slate" }),
      /isn't cut by the laser, so it makes no inlay/,
    );
    await assert.rejects(
      call({ ids: ["a"], insert: "nothing" }),
      /The library has no material nothing/,
    );
    const plain = drawing([square("a", 0, 0)]);
    await assert.rejects(
      tool?.run({ ...space().workspace, history: new History(plain) }, {
        ids: ["a"],
        insert: "poplar-4",
      } as never) as Promise<unknown>,
      /no material yet/,
    );
    await assert.rejects(
      tool?.run(
        {
          ...space().workspace,
          history: new History({ ...document, plates: MAX_PLATES }),
        },
        { ids: ["a"], insert: "poplar-4" } as never,
      ) as Promise<unknown>,
      /the most plates already/,
    );
    const variants = applyAll(document, [
      {
        type: "update-object",
        id: "star",
        patch: { variant: "A" },
      },
    ]).document;
    await assert.rejects(
      tool?.run({ ...space().workspace, history: new History(variants) }, {
        ids: ["a"],
        insert: "poplar-4",
      } as never) as Promise<unknown>,
      /pick one with pick_variant first/,
    );
    await assert.rejects(
      space({ geometry: undefined }).call({ ids: ["a"], insert: "poplar-4" }),
      /takes the window/,
    );
    await assert.rejects(
      space({
        geometry: async () => ({ unavailable: "the window is closed" }),
      }).call({ ids: ["a"], insert: "poplar-4" }),
      /can't be computed: the window is closed/,
    );
    await assert.rejects(
      space({ geometry: async () => null }).call({
        ids: ["a"],
        insert: "poplar-4",
      }),
      /too thin for a pocket/,
    );
  });

  it("keeps the inlay where Escape ends its nesting, and nothing where the drawing changed", async () => {
    const stopped = space({
      nesting: scriptedNesting((_tell, nesting) => nesting.cancel()),
    });
    const made = await stopped.call({ ids: ["a"], insert: "poplar-4" });
    assert.equal(made.nested, "stopped");
    assert.equal(stopped.workspace.history.steps.length, 1);
    const changing = space();
    const nesting = scriptedNesting((tell) => {
      changing.workspace.history.commit({
        label: "Meanwhile",
        author: { kind: "user" },
        operations: [{ type: "set-plates", plates: 3 }],
      });
      tell({ type: "done", result: null });
    });
    await assert.rejects(
      tool?.run({ ...changing.workspace, nesting }, {
        ids: ["a"],
        insert: "poplar-4",
      } as never) as Promise<unknown>,
      /the drawing changed meanwhile, so nothing changed/,
    );
  });
});

describe("the sheet of an inlay", () => {
  const cutting = inlayMaterials(MATERIALS);

  it("asks for the materials with their kerfs, the fit, and shows the switches that count", () => {
    const html = inlaySheetHtml(
      cutting,
      { base: "plywood-3", insert: "walnut-3" },
      2,
      "de",
    );
    assert.match(
      html,
      /<option value="plywood-3" selected>Birkensperrholz 3 mm</,
    );
    assert.match(
      html,
      /<option value="walnut-3" selected>Nussbaumsperrholz 3 mm</,
    );
    // The same picker as everywhere, of the materials that the laser cuts.
    assert.match(
      html,
      /<span>Grundplatte<\/span><select name="base" data-picker data-chosen="plywood-3" data-cuts-only><optgroup label="Von Promptline">/,
    );
    assert.match(html, /name="baseKerf" value="0,15"/);
    assert.match(
      html,
      /type="range" name="fit" min="-0.3" max="0.3" step="0.01" value="0"/,
    );
    assert.match(html, />Stramm<.*>Locker</);
    assert.match(html, /<output name="fit-value">Genau<\/output>/);
    assert.match(html, /data-part="round" hidden/);
    assert.match(html, /data-part="numbers"><span>Nummern gravieren/);
    assert.match(html, />Intarsie erstellen<\/button>/);
    // One shape has no numbers to engrave.
    assert.match(
      inlaySheetHtml(cutting, { base: "", insert: "" }, 1),
      /data-part="numbers" hidden/,
    );
    assert.match(
      inlaySheetHtml(cutting, { base: "", insert: "" }, 1),
      /name="insertKerf" value="0"/,
    );
  });

  it("reads the inlay from the form, or says why it can't", () => {
    const values = {
      base: "plywood-3",
      insert: "walnut-3",
      baseKerf: "0,2",
      insertKerf: "0.1",
      fit: "0.05",
    };
    const switches = { round: true, numbers: false };
    assert.deepEqual(readInlaySheet(values, switches, cutting, "de"), {
      base: inlaySide(PLYWOOD, "de", 0.2),
      insert: inlaySide(materialOf("walnut-3") as Material, "de", 0.1),
      fit: 0.05,
      round: true,
      numbers: false,
    });
    const read = (more: Record<string, string | undefined>) =>
      readInlaySheet(
        { ...values, ...more } as Record<string, string>,
        switches,
        cutting,
      );
    assert.equal((read({ fit: "0.5" }) as Inlay).fit, MAX_FIT);
    assert.equal((read({ fit: "x" }) as Inlay).fit, 0);
    assert.equal((read({ fit: undefined }) as Inlay).fit, 0);
    assert.equal(
      read({ base: "slate" }),
      "Choose materials that the laser cuts.",
    );
    assert.equal(read({ insert: "" }), "Choose materials that the laser cuts.");
    assert.equal(read({ baseKerf: "3" }), "Each kerf is 0 to 2 mm.");
    assert.equal(read({ insertKerf: "-1" }), "Each kerf is 0 to 2 mm.");
    assert.equal(read({ insertKerf: undefined }), "Each kerf is 0 to 2 mm.");
  });

  it("says the fit, the kerf, the corners, what it makes and why not", () => {
    assert.equal(fitText(0, "de"), "Genau");
    assert.equal(fitText(0.004), "Exact");
    assert.equal(fitText(0.05, "de"), "0,05 mm locker");
    assert.equal(fitText(-0.1), "0.10 mm tight");
    assert.equal(kerfField(PLYWOOD, "de"), "0,15");
    assert.equal(kerfField(undefined), "0");
    assert.equal(cornersText({ count: 0, deepest: 0, shapes: [] }), "");
    assert.equal(
      cornersText({ count: 5, deepest: 0.148, shapes: ["star"] }, "de"),
      "Spitze Ecken: 5. Der Laser rundet sie in den Taschen ab, die Einlagen stünden bis zu 0,15 mm über.",
    );
    const inlay = {
      ...INLAY,
      base: inlaySide(PLYWOOD, "de"),
      insert: inlaySide(POPLAR, "de"),
    };
    assert.equal(
      inlaySummary({ pockets: 3, plate: 2 }, inlay, [], "de"),
      "Taschen in Birkensperrholz 3 mm: 3. Die Einlagen aus Pappelsperrholz 4 mm kommen auf Platte 2.",
    );
    assert.match(
      inlaySummary({ pockets: 1, plate: 2 }, INLAY, ["Thin", "Hair"]),
      /plate 2\. Too thin for a pocket, so it stays as it is: Thin, Hair\.$/,
    );
    assert.equal(
      inlayRefusalText("variants", "de"),
      "Die Zeichnung hat Varianten: Wähle zuerst eine.",
    );
    assert.deepEqual(inlayNamesOf("de").pocket(3), "Tasche 3");
    assert.deepEqual(inlayNamesOf("de").insertPart(3), "Einlage 3");
  });

  it("opens from the menu and the inspector of shapes, and its step speaks German", () => {
    const items = contextMenu({
      selected: 2,
      canPaste: false,
      gridShown: false,
      snapping: false,
      inlay: true,
    });
    assert.ok(items.some((item) => "id" in item && item.id === "inlay"));
    assert.ok(
      !contextMenu({
        selected: 2,
        canPaste: false,
        gridShown: false,
        snapping: false,
      }).some((item) => "id" in item && item.id === "inlay"),
    );
    assert.equal(
      contextMenu(
        {
          selected: 1,
          canPaste: false,
          gridShown: false,
          snapping: false,
          inlay: true,
        },
        "de",
      ).find((item) => "id" in item && item.id === "inlay")?.["label" as never],
      "Intarsie erstellen …",
    );
    const document = drawing([
      square("a", 20, 20),
      pathOf("open", "M0 0 L9 9"),
    ]);
    const html = inspectorHtml(
      inspect(document, ["a"], () => null, "de"),
      "de",
    );
    assert.match(
      html,
      /data-act="inlay" title="Schneidet die Formen als Taschen[^"]*">Intarsie …</,
    );
    assert.doesNotMatch(
      inspectorHtml(
        inspect(document, ["open"], () => null),
        "en",
      ),
      /data-act="inlay"/,
    );
    assert.equal(
      stepLabel("Make an inlay of 3 shape(s)", "de"),
      "Intarsie aus 3 Form(en) erstellen",
    );
  });
});
