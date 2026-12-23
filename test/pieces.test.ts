import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import type {
  Centre,
  Document,
  DrawObject,
  Text as TextObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  bedPieces,
  laidOn,
  MIN_PIECE_AREA,
  PIECE_MARGIN,
  piecesSeriesEdit,
} from "../src/shared/document/pieces.ts";
import {
  centroidOf,
  liesInside,
  moved,
  outlinesOf,
  type Point,
} from "../src/shared/document/region.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** A rectangle from a corner, turned by degrees about its middle. */
function rectangle(
  x: number,
  y: number,
  width: number,
  height: number,
  degrees = 0,
): Point[] {
  const [cx, cy] = [x + width / 2, y + height / 2];
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return (
    [
      [x, y],
      [x + width, y],
      [x + width, y + height],
      [x, y + height],
    ] as Point[]
  ).map(([px, py]) => [
    cx + (px - cx) * cos - (py - cy) * sin,
    cy + (px - cx) * sin + (py - cy) * cos,
  ]);
}

/** A circle of points about a middle. */
function circle(x: number, y: number, radius: number): Point[] {
  return Array.from({ length: 64 }, (_, at) => [
    x + radius * Math.cos((at / 64) * 2 * Math.PI),
    y + radius * Math.sin((at / 64) * 2 * Math.PI),
  ]);
}

const outline = (object: TextObject, words: string) =>
  `M0 0 L${words.length * object.fontSize * 0.5} 0 L${words.length * object.fontSize * 0.5} ${object.fontSize} L0 ${object.fontSize} Z`;

/** A design of a tag 40 × 10 mm with a name on it, on a bed of pieces. */
function tagsOn(zone: Point[][]): Document {
  return applyAll(welcomeDocument(), [
    { type: "set-artboard", artboard: { width: 600, height: 400 } },
    { type: "update-object", id: "title", patch: { text: "{Name}" } },
    {
      type: "set-bed",
      bed: { shown: false, kept: false, zone },
    },
  ]).document;
}

describe("the pieces on the bed", () => {
  it("finds them in the order that a reader goes, specks left out", () => {
    const pieces = bedPieces([
      rectangle(200, 12, 50, 30),
      rectangle(10, 10, 50, 30),
      rectangle(100, 20, 50, 30),
      rectangle(10, 100, 50, 30),
      rectangle(300, 300, 5, 5),
      // A piece with a hole in it.
      rectangle(100, 100, 60, 60),
      rectangle(120, 120, 20, 20),
    ]);
    assert.deepEqual(
      pieces.map((piece) => [
        Math.round(piece.bounds.x),
        Math.round(piece.bounds.y),
      ]),
      [
        [10, 10],
        [100, 20],
        [200, 12],
        [10, 100],
        [100, 100],
      ],
    );
    assert.equal(pieces[4]?.loops.length, 2);
    assert.equal(MIN_PIECE_AREA, 100);
    assert.deepEqual(bedPieces(undefined), []);
  });

  it("lays a design in the middle of a piece, turned with it, as large as it is", () => {
    const [piece] = bedPieces([rectangle(100, 100, 80, 40, 20)]);
    assert.ok(piece);
    const design = { loops: [rectangle(0, 0, 40, 10)], lines: [] };
    const laid = laidOn(
      piece,
      design,
      { x: 0, y: 0, width: 40, height: 10 },
      PIECE_MARGIN,
    );
    assert.equal(laid.scale, 1);
    const middle = moved(laid.matrix, [20, 5]);
    assert.ok(Math.abs(middle[0] - 140) < 1e-6);
    assert.ok(Math.abs(middle[1] - 120) < 1e-6);
    // Turned by 20°, as the piece is.
    assert.ok(
      Math.abs(
        Math.atan2(laid.matrix[1], laid.matrix[0]) - (20 * Math.PI) / 180,
      ) < 1e-6,
    );
  });

  it("turns it a quarter more where it fits larger along the long side of the piece", () => {
    const [piece] = bedPieces([rectangle(100, 100, 20, 60)]);
    assert.ok(piece);
    const laid = laidOn(
      piece,
      { loops: [rectangle(0, 0, 40, 10)], lines: [] },
      { x: 0, y: 0, width: 40, height: 10 },
      2,
    );
    assert.equal(laid.scale, 1);
    assert.ok(Math.abs(Math.abs(laid.matrix[1]) - 1) < 1e-9);
  });

  it("makes it as large on each of equal pieces, wherever they lie", () => {
    const design = { loops: [rectangle(0, 0, 21.7, 18.3)], lines: [] };
    for (let at = 0; at < 40; at += 1) {
      const [piece] = bedPieces([
        rectangle(10 + at * 31.3, 8.1 + at * 7.7, 30, 20),
      ]);
      assert.ok(piece);
      const laid = laidOn(
        piece,
        design,
        { x: 0, y: 0, width: 21.7, height: 18.3 },
        2,
      );
      assert.ok(Math.abs(laid.scale - 16 / 18.3) < 1e-9, `${at}`);
    }
  });

  it("makes it smaller where the piece is small, until it lies inside", () => {
    // A round slice: the box of the design fits its square, but its corners don't.
    const [round] = bedPieces([circle(100, 100, 20)]);
    assert.ok(round);
    const design = { loops: [rectangle(0, 0, 36, 36)], lines: [] };
    const laid = laidOn(
      round,
      design,
      { x: 0, y: 0, width: 36, height: 36 },
      2,
    );
    assert.ok(laid.scale < 0.9);
    // A round slice has no angle of its own, so the design stays upright.
    assert.equal(laid.matrix[1], 0);
    assert.ok(
      liesInside(
        round.loops,
        {
          loops: design.loops.map((loop) =>
            loop.map((point) => moved(laid.matrix, point)),
          ),
          lines: [],
        },
        2,
      ),
    );
    // The middle of a ring lies in its hole, so the design goes to the middle of its
    // rectangle, as small as it gets.
    const [ring] = bedPieces([circle(100, 100, 30), circle(100, 100, 10)]);
    assert.ok(ring);
    assert.ok(
      !liesInside(
        ring.loops,
        { loops: [], lines: [[centroidOf(ring.loops)]] },
        0,
      ),
    );
    const tiny = laidOn(
      ring,
      { loops: [rectangle(0, 0, 10, 10)], lines: [] },
      { x: 0, y: 0, width: 10, height: 10 },
      2,
    );
    assert.ok(tiny.scale < 0.2);
  });
});

describe("a series on the pieces of the bed", () => {
  it("lays each name onto a piece of its own, the names left over said", () => {
    const document = tagsOn([
      rectangle(10, 10, 120, 60),
      rectangle(150, 10, 120, 60, 15),
    ]);
    const design = Object.keys(document.objects);
    const made = piecesSeriesEdit(
      document,
      design,
      [{ Name: "Anna" }, { Name: "Ben" }, { Name: "Carla" }],
      outline,
    );
    assert.equal(made.label, "Personalise 2 pieces");
    assert.equal(made.placed, 2);
    assert.deepEqual(made.unplaced, ["Carla"]);
    assert.equal(made.empty, 0);
    const after = applyAll(document, made.operations).document;
    // Each copy lies wholly on its piece.
    const pieces = bedPieces(document.bed?.zone);
    const groups = Object.values(after.groups ?? {});
    assert.equal(groups.length, 2);
    groups.forEach((group, at) => {
      const members = Object.values(after.objects).filter(
        (object) => object.group === group.id,
      );
      for (const member of members) {
        assert.ok(
          liesInside(
            (pieces[at] as (typeof pieces)[number]).loops,
            outlinesOf(member),
            0,
          ),
          `${member.id} lies outside piece ${at}`,
        );
      }
    });
    assert.equal(stepLabel(made.label, "de"), "2 Werkstücke personalisieren");
  });

  it("leaves pieces empty where the names run out, and says why where there are none", () => {
    const document = tagsOn([
      rectangle(10, 10, 30, 20),
      rectangle(150, 10, 120, 60),
    ]);
    const design = Object.keys(document.objects);
    const made = piecesSeriesEdit(
      document,
      design,
      [{ Name: "Anna" }],
      outline,
    );
    assert.equal(made.label, "Personalise 1 piece");
    assert.equal(made.empty, 1);
    assert.equal(made.smaller, 1);
    assert.equal(stepLabel(made.label, "de"), "1 Werkstück personalisieren");
    const bare = applyAll(document, [{ type: "set-bed", bed: null }]).document;
    assert.throws(
      () => piecesSeriesEdit(bare, design, [{ Name: "Anna" }], outline),
      /No pieces were found on the bed/,
    );
    // A design of nothing that draws has nothing to lay.
    const empty = applyAll(document, [
      {
        type: "add-object",
        layer: document.layers[0]?.id as string,
        index: 0,
        object: {
          id: "blank",
          kind: "text",
          name: "Blank",
          text: "",
          fontFamily: "Inter",
          fontSize: 5,
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
        } as DrawObject,
      } as Operation,
    ]).document;
    assert.throws(
      () => piecesSeriesEdit(empty, ["blank"], [{ Name: "Anna" }], outline),
      /The design draws nothing to lay onto the pieces/,
    );
  });

  it("turns a text that keeps to the centre of a tag with the tag, on its centre", () => {
    // Below the middle of the tag, and right of it.
    const relations: Centre[] = [
      { id: "frame", dy: 10 },
      { id: "frame", dx: 10 },
    ];
    for (const centres of relations) {
      const document = applyAll(
        tagsOn([rectangle(20, 20, 300, 200, 15), rectangle(400, 20, 150, 300)]),
        [
          {
            type: "update-object",
            id: "title",
            patch: { centres },
          },
        ],
      ).document;
      const history = new History(document);
      const made = piecesSeriesEdit(
        history.document,
        ["frame", "title"],
        [{ Name: "Al" }, { Name: "Maximiliane" }],
        outline,
      );
      history.commit({
        label: made.label,
        author: { kind: "user" },
        operations: made.operations,
      });
      const texts = Object.values(history.document.objects).filter(
        (each): each is TextObject => each.kind === "text" && !!each.centres,
      );
      assert.equal(texts.length, 2);
      // Each lies as far from the middle of its tag as the tag runs, turned and scaled
      // with it; the history keeps a move to a ten-thousandth of a millimetre.
      for (const text of texts) {
        const tag = history.document.objects[
          text.centres?.id as string
        ] as DrawObject;
        const box = boxOf(text) as NonNullable<ReturnType<typeof boxOf>>;
        const other = boxOf(tag) as NonNullable<ReturnType<typeof boxOf>>;
        const [a, b] = tag.transform;
        const [right, down] = [centres.dx ?? 0, centres.dy ?? 0];
        assert.ok(
          Math.abs(
            box.x +
              box.width / 2 -
              (other.x + other.width / 2 + a * right - b * down),
          ) < 1e-3,
        );
        assert.ok(
          Math.abs(
            box.y +
              box.height / 2 -
              (other.y + other.height / 2 + b * right + a * down),
          ) < 1e-3,
        );
      }
      // The first is turned by 15° with its piece, the second a quarter, along its long side.
      const [first, second] = texts.map((text) =>
        Math.round(
          (Math.atan2(text.transform[1], text.transform[0]) * 180) / Math.PI,
        ),
      );
      assert.equal(first, 15);
      assert.equal(Math.abs(second as number), 90);
    }
  });

  it("is what make_series does with onPieces", async () => {
    const workspace: Workspace = {
      history: new History(
        tagsOn([rectangle(10, 10, 120, 60), rectangle(150, 10, 120, 60)]),
      ),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "make_series");
    assert.ok(tool);
    assert.deepEqual(
      await tool.run(workspace, {
        ids: ["title"],
        lines: "Anna\nBen\nCarla",
        onPieces: true,
      } as never),
      { copies: 2, left: 1, unplaced: ["Carla"], empty: 0, smaller: 0 },
    );
  });
});
