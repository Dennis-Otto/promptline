import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { newProblems, reviewPrompt } from "../src/main/review.ts";
import { checkListHtml } from "../src/renderer/check-list.ts";
import type { Point } from "../src/shared/document/bed.ts";
import {
  ASSUMED_THICKNESS,
  checkDocument,
  checkReport,
  checkThickness,
  sourceKeys,
  WEB_LEAST,
  WEB_SHARE,
  webWidth,
} from "../src/shared/document/check.ts";
import { type Line, webSpots } from "../src/shared/document/fabrication.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  type Layer,
} from "../src/shared/document/model.ts";
import { textOf } from "../src/shared/i18n.ts";

const common = { style: DEFAULT_STYLE, process: null } as const;

/** A rectangle by its corner and size, on the artboard in mm. */
const rect = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  extra: Partial<DrawObject> = {},
) =>
  ({
    id,
    name: id,
    kind: "rect",
    width,
    height,
    cornerRadius: 0,
    ...common,
    transform: [1, 0, 0, 1, x, y],
    ...extra,
  }) as DrawObject;

/** A circle by its middle and radius, on the artboard in mm. */
const circle = (
  id: string,
  x: number,
  y: number,
  radius: number,
  extra: Partial<DrawObject> = {},
) =>
  ({
    id,
    name: id,
    kind: "ellipse",
    radiusX: radius,
    radiusY: radius,
    ...common,
    transform: [1, 0, 0, 1, x, y],
    ...extra,
  }) as DrawObject;

/** A path of path data, on the artboard in mm. */
const path = (id: string, d: string, extra: Partial<DrawObject> = {}) =>
  ({
    id,
    name: id,
    kind: "path",
    d,
    ...common,
    transform: [1, 0, 0, 1, 0, 0],
    ...extra,
  }) as DrawObject;

/**
 * A drawing of 3 mm birch plywood whose layer cuts with its kerf of 0.15 mm, the
 * objects on it, and what else is given.
 */
function cut(
  objects: readonly DrawObject[],
  more: Partial<Document> = {},
  layer: Partial<Layer> = {},
): Document {
  const base = createDocument({ width: 100, height: 100 });
  return {
    ...base,
    material: { id: "plywood-3", name: "Birch plywood 3 mm" },
    layers: [
      {
        ...(base.layers[0] as Layer),
        process: "cut",
        kerf: 0.15,
        objects: objects.map((object) => object.id),
        ...layer,
      },
    ],
    objects: Object.fromEntries(objects.map((object) => [object.id, object])),
    ...more,
  };
}

/** The webs that the check finds, each by its key and its place. */
const webs = (document: Document) =>
  checkDocument(document)
    .filter((finding) => finding.kind === "thin-web")
    .flatMap((finding) =>
      finding.places.map((place) => ({
        key: place.key,
        at: [place.x, place.y],
        size: finding.size,
      })),
    );

// A hinge plate of 40 × 20 mm: a hole of 4 mm whose edge lies 1 mm from the edge of the
// plate, one 6 mm in, and two that lie 1 mm apart.
const PLATE = [
  rect("plate", 10, 10, 40, 20),
  circle("near", 16, 13, 2),
  circle("far", 40, 18, 2),
  circle("pair-a", 26, 22, 2),
  circle("pair-b", 31, 22, 2),
];

/** A square outline by its corner and side, one way round or the other. */
function square(
  id: string,
  x: number,
  y: number,
  side: number,
  turned = false,
): Line {
  const points: Point[] = [
    [x, y],
    [x + side, y],
    [x + side, y + side],
    [x, y + side],
  ];
  return { id, points: turned ? points.reverse() : points, closed: true };
}

describe("the narrowest web of material that holds", () => {
  it("is 80 % of the thickness, at least 1.5 mm, and the kerf besides", () => {
    assert.equal(WEB_SHARE, 0.8);
    assert.equal(WEB_LEAST, 1.5);
    assert.equal(webWidth(3, 0.15), 2.55);
    assert.equal(webWidth(6, 0.2), 5);
    // Thin card keeps the least web.
    assert.equal(webWidth(1, 0.1), 1.6);
  });

  it("takes the thickness of the assembly, of the material, or 3 mm", () => {
    const plain = createDocument();
    assert.equal(checkThickness(plain), ASSUMED_THICKNESS);
    assert.equal(ASSUMED_THICKNESS, 3);
    assert.equal(
      checkThickness({
        ...plain,
        material: { id: "plywood-6", name: "Birch plywood 6 mm" },
      }),
      6,
    );
    // A material of the user's own says it by its name.
    assert.equal(
      checkThickness({
        ...plain,
        material: { id: "own-poplar", name: "Pappel 4,5 mm" },
      }),
      4.5,
    );
    assert.equal(
      checkThickness({
        ...plain,
        material: { id: "own-felt", name: "Filz" },
      }),
      3,
    );
    assert.equal(
      checkThickness({
        ...plain,
        material: { id: "plywood-6", name: "Birch plywood 6 mm" },
        assembly: { parts: {}, thickness: 4 },
      }),
      4,
    );
  });
});

describe("the webs between closed outlines", () => {
  it("finds the web between a hole and the edge, and between two holes, at its narrowest", () => {
    const spots = webSpots(
      [
        square("plate", 0, 0, 40),
        square("near", 5, 1, 4, true),
        square("far", 20, 20, 4),
        square("left", 5, 30, 4),
        square("right", 10, 30, 4),
      ],
      2.5,
    );
    assert.deepEqual(
      spots.map((spot) => [spot.ids, spot.width, spot.at]),
      [
        [["near", "plate"], 1, [5.3125, 0.5]],
        [["left", "right"], 1, [9.5, 30.0625]],
      ],
    );
  });

  it("finds no web across a gap between parts, nor around a part in a hole", () => {
    // Two parts 1 mm apart; a part 1 mm inside the hole of another, a web inside it.
    const spots = webSpots(
      [
        square("one", 0, 0, 10),
        square("two", 11, 0, 10),
        square("frame", 0, 20, 30),
        square("window", 5, 25, 20),
        square("inner", 6, 26, 18),
        square("hole", 7, 27, 4),
      ],
      2.5,
    );
    assert.deepEqual(
      spots.map((spot) => spot.ids),
      [["hole", "inner"]],
    );
  });

  it("finds none over a narrow place of one outline, nor where outlines touch", () => {
    // A comb of teeth 1 mm wide, and a hole whose edge lies on the edge of its plate.
    const comb: Line = {
      id: "comb",
      points: [
        [0, 0],
        [1, 0],
        [1, 10],
        [2, 10],
        [2, 0],
        [3, 0],
        [3, 12],
        [0, 12],
      ],
      closed: true,
    };
    assert.deepEqual(
      webSpots(
        [comb, square("plate", 10, 0, 20), square("flush", 10, 5, 4)],
        2.5,
      ),
      [],
    );
    // Open lines and lines of two points close nothing.
    assert.deepEqual(
      webSpots(
        [
          { id: "open", points: square("x", 0, 0, 4).points, closed: false },
          {
            id: "short",
            points: [
              [0, 0],
              [1, 1],
            ],
            closed: true,
          },
        ],
        2.5,
      ),
      [],
    );
  });

  it("finds the webs of one object between its own outlines", () => {
    const spots = webSpots(
      [
        { ...square("sign", 0, 0, 30), id: "sign" },
        { ...square("sign", 2, 2, 5, true), id: "sign" },
      ],
      2.5,
    );
    assert.deepEqual(
      spots.map((spot) => [spot.ids, spot.width]),
      [[["sign", "sign"], 2]],
    );
  });
});

describe("the check of thin webs", () => {
  it("finds a hole too near the edge of its part and two holes too near each other", () => {
    const found = webs(cut(PLATE));
    assert.deepEqual(
      found.map((web) => [web.key, web.size]),
      [
        ["thin-web:near+plate", 2.55],
        ["thin-web:pair-a+pair-b", 2.55],
      ],
    );
    // In the middle of the narrow places, to a tenth of a mm.
    assert.deepEqual(found[0]?.at, [16, 10.5]);
    assert.ok(Math.abs((found[1]?.at[0] as number) - 28.5) < 0.05);
    assert.ok(Math.abs((found[1]?.at[1] as number) - 22) < 0.15);
    // The hole moved inward leaves a web that holds.
    assert.deepEqual(
      webs(cut([...PLATE.slice(0, 1), circle("near", 16, 16, 2)])),
      [],
    );
    // Thin card holds with a web of 1.5 mm and the kerf: those of 1 mm still break.
    assert.deepEqual(
      webs(cut(PLATE, { material: { id: "card-1", name: "Card 1 mm" } })).map(
        (web) => web.size,
      ),
      [1.65, 1.65],
    );
  });

  it("says of two holes near each other that their web is thin, not that they are parts too close", () => {
    const holes = (gap: number) =>
      checkDocument(
        cut([
          rect("plate", 10, 10, 60, 40),
          circle("one", 25, 30, 2),
          circle("two", 29 + gap, 30, 2),
        ]),
      ).map(({ kind, ids }) => [kind, ids]);
    assert.deepEqual(holes(0.8), [["thin-web", ["one", "two"]]]);
    assert.deepEqual(holes(3), []);
    // Two parts as near as that are too close all the same.
    assert.deepEqual(
      checkDocument(
        cut([circle("one", 25, 30, 2), circle("two", 29.8, 30, 2)]),
      ).map(({ kind }) => kind),
      ["too-close"],
    );
  });

  it("finds the webs of a group, and of a hole of no group in it", () => {
    const groups = { hinge: { id: "hinge", name: "Hinge" } };
    const grouped = PLATE.map((object) =>
      object.id === "far" ? object : { ...object, group: "hinge" },
    );
    assert.deepEqual(
      webs(cut(grouped, { groups })).map((web) => web.key),
      ["thin-web:near+plate", "thin-web:pair-a+pair-b"],
    );
  });

  it("leaves out two groups on each other, what lies on each other, and what is too fine already", () => {
    const groups = {
      one: { id: "one", name: "One" },
      two: { id: "two", name: "Two" },
    };
    // A part of another group laid on the plate: they lie on each other, no web.
    const laid = webs(
      cut(
        [
          rect("plate", 10, 10, 40, 20, { group: "one" }),
          circle("near", 16, 13, 2, { group: "two" }),
        ],
        { groups },
      ),
    );
    assert.deepEqual(laid, []);
    // A plate that crosses another and one that shares an edge with it.
    assert.deepEqual(
      webs(cut([rect("plate", 10, 10, 40, 20), rect("over", 48.5, 15, 20, 5)])),
      [],
    );
    assert.deepEqual(
      webs(
        cut([
          rect("plate", 10, 10, 40, 20),
          rect("strip", 10, 10, 40, 1),
          rect("piece", 10, 11, 40, 2),
        ]),
      ),
      [],
    );
    // A hole 0.05 mm from the edge is narrower than the kerf: too fine, not a web.
    const kinds = checkDocument(
      cut([rect("plate", 10, 10, 40, 20), circle("near", 16, 14.05, 4)]),
    ).map((finding) => finding.kind);
    assert.deepEqual(kinds, ["too-fine"]);
  });

  it("leaves out living hinges, puzzles, vinyl to weed and kiss cuts", () => {
    const slots = "M12 12 L13 12 L13 28 L12 28 Z M14 12 L15 12 L15 28 L14 28 Z";
    const frame = rect("frame", 10, 10, 40, 20);
    for (const type of ["hinge", "puzzle"]) {
      assert.deepEqual(
        webs(
          cut([
            frame,
            path("pattern", slots, {
              generator: { type } as never,
            }),
          ]),
        ),
        [],
        type,
      );
    }
    assert.deepEqual(
      webs(cut([frame, path("slots", slots)])).map((web) => web.key),
      ["thin-web:frame+slots", "thin-web:slots"],
    );
    assert.deepEqual(
      webs(
        cut(
          [
            { ...frame, group: "vinyl" } as DrawObject,
            path("slots", slots, { group: "vinyl" }),
          ],
          {
            groups: {
              vinyl: {
                id: "vinyl",
                name: "Vinyl",
                weeding: { margin: 3, lines: "both" },
              },
            },
          },
        ),
      ),
      [],
    );
    assert.deepEqual(
      webs(cut([frame, path("slots", slots)], {}, { cutMode: "kiss" })),
      [],
    );
  });

  it("takes the kerf of each layer, of the machine where the layer has none", () => {
    const base = cut(PLATE);
    const unkerfed = {
      ...base,
      layers: base.layers.map(({ kerf: _kerf, ...layer }) => layer),
    };
    assert.deepEqual(
      [...new Set(webs(unkerfed).map((web) => web.size))],
      [2.5],
    );
  });

  it("marks the webs that a file brought, and names them in the list and to the agent", () => {
    const document = cut(PLATE);
    assert.deepEqual(
      sourceKeys(
        document,
        PLATE.map((object) => object.id),
      ).filter((key) => key.startsWith("thin-web")),
      ["thin-web:near+plate", "thin-web:pair-a+pair-b"],
    );
    const { findings } = checkReport(document);
    // The list counts the webs, not their objects.
    const html = checkListHtml(findings, document, textOf("en"));
    assert.match(
      html,
      /2 webs of material between the cuts of a part are narrower than 2\.55 mm/,
    );
    assert.match(
      checkListHtml(findings, document, textOf("de"), "de"),
      /2 Stege zwischen den Schnitten eines Teils sind schmaler als 2,55 mm/,
    );
    const problems = newProblems(cut([PLATE[0] as DrawObject]), document);
    assert.deepEqual(
      problems.map((problem) => problem.kind),
      ["thin-web"],
    );
    assert.match(
      reviewPrompt(problems, document),
      /- near \(near\) and plate \(plate\) leave a web of material narrower than 2\.55 mm between their cuts, as between a hole and the edge, which breaks or burns through at 16, 10\.5 mm \[thin-web:near\+plate\]/,
    );
  });
});
