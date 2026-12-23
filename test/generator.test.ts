import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { fieldEdit, inspect } from "../src/renderer/inspector.ts";
import { parsePath, pointsEdit } from "../src/renderer/tools/points.ts";
import { generatedEdit } from "../src/renderer/tools/shapes.ts";
import { transformEdit } from "../src/renderer/tools/transform.ts";
import {
  generatorPath,
  generatorProblem,
  MAX_CORNERS,
} from "../src/shared/document/generator.ts";
import { History } from "../src/shared/document/history.ts";
import {
  type Document,
  DocumentError,
  type Path,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const bounds = () => [0, 0, 1, 1] as const;

function withShape(): {
  document: Document;
  call: (args: Record<string, unknown>) => unknown;
} {
  const space: Workspace = {
    history: new History(welcomeDocument()),
    client: "Test agent",
    changed: () => {},
  };
  const tool = TOOLS.find((each) => each.name === "add_shape");
  assert.ok(tool);
  const call = (args: Record<string, unknown>) =>
    tool.run(space, args as never);
  call({ kind: "polygon", x: 50, y: 50, sides: 6, radius: 10 });
  call({ kind: "star", x: 100, y: 50 });
  call({ kind: "polygon", x: 0, y: 0 });
  return {
    get document() {
      return space.history.document;
    },
    call,
  };
}

describe("parametric shapes", () => {
  it("draw a polygon or a star around their middle, the first corner up", () => {
    assert.equal(
      generatorPath({ type: "polygon", sides: 4, radius: 10 }),
      "M0 -10 L10 0 L0 10 L-10 0 Z",
    );
    const star = generatorPath({
      type: "star",
      points: 5,
      outer: 10,
      inner: 4,
    });
    assert.match(star, /^M0 -10 L2\.3511 -3\.2361 /);
    assert.equal(star.split("L").length, 10);
  });

  it("draw the hole of a tag in the middle of its end, also of one that stands upright", () => {
    const holeOf = (tagLength: number, tagBreadth: number, hole = 5) => {
      const [, ring] = generatorPath({
        type: "tag",
        tagLength,
        tagBreadth,
        tagCorner: 4,
        hole,
      }).split("Z ");
      const points = (ring?.match(/-?[\d.]+/g) ?? []).map(Number);
      const xs = points.filter((_, at) => at % 2 === 0);
      const ys = points.filter((_, at) => at % 2 === 1);
      return [
        [Math.min(...xs), Math.max(...xs)],
        [Math.min(...ys), Math.max(...ys)],
      ];
    };
    assert.deepEqual(holeOf(60, 25), [
      [10, 15],
      [10, 15],
    ]);
    assert.deepEqual(holeOf(20, 50), [
      [7.5, 12.5],
      [7.5, 12.5],
    ]);
    // One of an older drawing, wider than such a tag takes, leaves 1 mm around.
    assert.deepEqual(holeOf(20, 50, 30), [
      [1, 19],
      [1, 19],
    ]);
  });

  it("draw a gear once round, tooth by tooth, of any number of teeth", () => {
    for (const teeth of [6, 20, 41, 42, 60, 105, 106, 150, 200]) {
      const [outline] = generatorPath({
        type: "gear",
        teeth,
        module: 1,
        bore: 0,
      }).split("Z");
      const points = [
        ...(outline as string).matchAll(/(-?[\d.]+) (-?[\d.]+)/g),
      ].map(([, x, y]) => [Number(x), Number(y)] as const);
      // Never back against the way round, which would cut into the tooth before.
      const back = points.filter(([x, y], at) => {
        const [nx, ny] = points[(at + 1) % points.length] as readonly [
          number,
          number,
        ];
        return x * ny - y * nx < -1e-3 * teeth;
      });
      assert.equal(back.length, 0, `${teeth} teeth`);
      // Half of the pitch circle is teeth: each tooth as wide there as the gap beside it.
      const radii = points.map(([x, y]) => Math.hypot(x, y));
      assert.ok(Math.abs(Math.max(...radii) - (teeth / 2 + 1)) < 1e-3);
      assert.ok(Math.abs(Math.min(...radii) - (teeth / 2 - 1.25)) < 1e-3);
    }
  });

  it("refuse a shape without corners or radii", () => {
    assert.equal(
      generatorProblem({ type: "polygon", sides: 3, radius: 1 }),
      null,
    );
    assert.match(
      String(generatorProblem({ type: "circle" })),
      /polygon or star/,
    );
    assert.match(String(generatorProblem(null)), /polygon or star/);
    assert.match(
      String(
        generatorProblem({
          type: "star",
          points: MAX_CORNERS + 1,
          outer: 1,
          inner: 1,
        }),
      ),
      /3 to 360/,
    );
    assert.match(
      String(generatorProblem({ type: "polygon", sides: 2.5, radius: 1 })),
      /3 to 360/,
    );
    assert.match(
      String(generatorProblem({ type: "star", points: 5, outer: 1, inner: 0 })),
      /radii/,
    );
    assert.throws(
      () =>
        applyAll(welcomeDocument(), [
          {
            type: "update-object",
            id: "star",
            patch: { generator: { type: "polygon", sides: 2, radius: 1 } },
          },
        ]),
      DocumentError,
    );
  });

  it("come from the chat, keep their numbers, and change them in the inspector", () => {
    const { document } = withShape();
    const polygon = document.objects["polygon-1"] as Path;
    assert.deepEqual(polygon.generator, {
      type: "polygon",
      sides: 6,
      radius: 10,
    });
    assert.deepEqual(polygon.transform, [1, 0, 0, 1, 50, 50]);
    assert.deepEqual((document.objects["star-1"] as Path).generator, {
      type: "star",
      points: 5,
      outer: 20,
      inner: 8,
    });
    assert.deepEqual((document.objects["polygon-2"] as Path).generator, {
      type: "polygon",
      sides: 6,
      radius: 20,
    });
    const inspection = inspect(document, ["star-1"], bounds, "de");
    assert.equal(inspection.detail, "Stern");
    assert.deepEqual(
      inspection.fields.slice(0, 3).map((each) => [each.key, each.value]),
      [
        ["points", "5"],
        ["outer", "20"],
        ["inner", "8"],
      ],
    );
    assert.deepEqual(
      inspect(document, ["polygon-1"], bounds)
        .fields.slice(0, 2)
        .map((each) => each.key),
      ["sides", "radius"],
    );
    const eight = fieldEdit(document, ["polygon-1"], "sides", "8", bounds);
    assert.ok(eight && typeof eight !== "string");
    const changed = applyAll(document, eight.operations).document.objects[
      "polygon-1"
    ] as Path;
    assert.equal(
      changed.generator?.type === "polygon" && changed.generator.sides,
      8,
    );
    assert.equal(parsePath(changed.d)?.[0]?.anchors.length, 8);
    assert.match(
      String(fieldEdit(document, ["polygon-1"], "sides", "2", bounds)),
      /3 to 360/,
    );
    assert.match(
      String(fieldEdit(document, ["star-1"], "inner", "x", bounds)),
      /3 to 360/,
    );
    assert.equal(fieldEdit(document, ["frame"], "radius", "3", bounds), null);
    assert.equal(
      fieldEdit(document, ["frame", "star-1"], "radius", "3", bounds),
      null,
    );
  });

  it("scale their radii the same both ways, and become plain paths otherwise", () => {
    const { document } = withShape();
    const scale = (
      id: string,
      matrix: [number, number, number, number, number, number],
    ) =>
      applyAll(
        document,
        transformEdit(document, [id], matrix, "Scale", (d) => `${d} `)
          ?.operations ?? [],
      ).document.objects[id] as Path;
    assert.deepEqual(scale("polygon-1", [2, 0, 0, 2, 0, 0]).generator, {
      type: "polygon",
      sides: 6,
      radius: 20,
    });
    assert.deepEqual(scale("star-1", [0.5, 0, 0, 0.5, 0, 0]).generator, {
      type: "star",
      points: 5,
      outer: 10,
      inner: 4,
    });
    assert.equal(scale("star-1", [2, 0, 0, 1, 0, 0]).generator, undefined);
    // Points moved by hand: a plain path.
    const polygon = document.objects["polygon-1"] as Path;
    const parts = parsePath(polygon.d) ?? [];
    const moved = parts.map((part) => ({
      ...part,
      anchors: part.anchors.map((anchor, at) =>
        at === 0 ? { at: [0, -12] as const } : anchor,
      ),
    }));
    const edit = pointsEdit(document, "polygon-1", moved, "Move a point");
    assert.ok(edit);
    const patch = (edit.operations[0] as unknown as { patch: object }).patch;
    assert.ok("generator" in patch);
    assert.equal((patch as { generator?: unknown }).generator, undefined);
  });
});

describe("parametric shapes from the window", () => {
  it("put a polygon or a star where the pointer is, on the top open layer", () => {
    const welcome = welcomeDocument();
    const polygon = generatedEdit(welcome, "polygon", [30, 40]);
    assert.equal(polygon?.label, "Draw a polygon");
    const added = applyAll(welcome, polygon?.operations ?? []).document;
    const shape = added.objects["polygon-1"] as Path;
    assert.deepEqual(shape.generator, {
      type: "polygon",
      sides: 6,
      radius: 20,
    });
    assert.deepEqual(shape.transform, [1, 0, 0, 1, 30, 40]);
    assert.equal(generatedEdit(welcome, "star", [0, 0])?.label, "Draw a star");
    const locked = applyAll(welcome, [
      { type: "update-layer", id: "layer-1", patch: { locked: true } },
      { type: "update-layer", id: "engrave", patch: { locked: true } },
    ]).document;
    assert.equal(generatedEdit(locked, "star", [0, 0]), null);
  });
});
