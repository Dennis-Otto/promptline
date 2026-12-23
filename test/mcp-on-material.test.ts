import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import type { Document, DrawObject } from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import type { Point } from "../src/shared/document/region.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** A rectangle of points from a corner. */
function rectangle(x: number, y: number, width: number, height: number) {
  return [
    [x, y],
    [x + width, y],
    [x + width, y + height],
    [x, y + height],
  ] as Point[];
}

/** A cut rectangle as an object of the drawing. */
function part(id: string, width: number, height: number): DrawObject {
  return {
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, 5, 5],
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
    width,
    height,
    cornerRadius: 0,
  } as DrawObject;
}

/**
 * A drawing of 600 × 400 mm with a lid, a base and a panel, and a bed with two pieces of
 * wood that the photo found, the larger one second.
 */
function workspace(found: boolean | null = true) {
  const welcome = welcomeDocument();
  const layer = welcome.layers[0]?.id as string;
  const pieces = [rectangle(10, 10, 60, 40), rectangle(200, 100, 150, 90)];
  const drawing: Document = applyAll(welcome, [
    { type: "set-artboard", artboard: { width: 600, height: 400 } },
    ...Object.keys(welcome.objects).map(
      (id) => ({ type: "remove-object", id }) as Operation,
    ),
    { type: "add-object", layer, index: 0, object: part("lid", 40, 20) },
    { type: "add-object", layer, index: 1, object: part("base", 50, 30) },
    { type: "add-object", layer, index: 2, object: part("panel", 120, 60) },
    ...(found === null
      ? []
      : [
          {
            type: "set-bed",
            bed: found
              ? {
                  shown: false,
                  kept: false,
                  zone: pieces,
                  pieces: pieces.map((outline) => [outline]),
                }
              : { shown: false, kept: false },
          },
        ]),
  ] as Operation[]).document;
  const space: Workspace = {
    history: new History(drawing),
    client: "Test agent",
    changed: () => {},
  };
  const call = (name: string, args: Record<string, unknown> = {}) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return tool.run(space, args as never) as Record<string, unknown>;
  };
  return { space, call };
}

describe("the agent places the design on the material", () => {
  it("lays it into the middle of the largest piece, as one step", () => {
    const { space, call } = workspace();
    const laid = call("place_on_material") as {
      fits: boolean;
      piece: { box: { x: number; width: number }; angle: number };
      box: { x: number; y: number; width: number; height: number };
    };
    assert.equal(laid.fits, true);
    assert.deepEqual(laid.piece.box.x, 200);
    assert.equal(laid.piece.angle, 0);
    // The box of both parts lies about the middle of the piece, 275 × 145.
    assert.ok(Math.abs(laid.box.x + laid.box.width / 2 - 275) < 1);
    assert.ok(Math.abs(laid.box.y + laid.box.height / 2 - 145) < 1);
    assert.equal(space.history.steps.at(-1)?.label, "Place on the material");
    // read_bed gives each piece with its angle.
    const bed = call("read_bed") as { pieces: { angle: number }[] };
    assert.deepEqual(
      bed.pieces.map((piece) => piece.angle),
      [0, 0],
    );
  });

  it("lays a part onto the piece named, and says where it doesn't fit", () => {
    const { call } = workspace();
    const small = call("place_on_material", { ids: ["lid"], piece: 1 }) as {
      fits: boolean;
      box: { x: number; y: number; width: number; height: number };
    };
    assert.equal(small.fits, true);
    assert.ok(Math.abs(small.box.x + small.box.width / 2 - 40) < 1);
    const large = call("place_on_material", { ids: ["base"], piece: 1 }) as {
      fits: boolean;
    };
    assert.equal(large.fits, true);
    // The panel is larger than the small piece: it lies in its middle, upright.
    const panel = call("place_on_material", {
      ids: ["panel"],
      piece: 1,
    }) as { fits: boolean };
    assert.equal(panel.fits, false);
    assert.throws(
      () => call("place_on_material", { piece: 3 }),
      /There is no piece 3: read_bed lists 2/,
    );
  });

  it("refuses what the window wouldn't move, and a bed without material", () => {
    const { space, call } = workspace();
    const layer = space.history.document.layers[0]?.id as string;
    space.history.commit({
      label: "Lock",
      author: { kind: "user" },
      operations: [
        { type: "update-object", id: "lid", patch: { locked: true } },
      ],
    });
    assert.throws(
      () => call("place_on_material", { ids: ["lid"] }),
      /lid is locked: the window doesn't move them onto the material either/,
    );
    // Without a selection, the window takes what isn't locked.
    assert.equal((call("place_on_material") as { fits: boolean }).fits, true);
    space.history.commit({
      label: "Lock the layer",
      author: { kind: "user" },
      operations: [
        { type: "update-layer", id: layer, patch: { locked: true } },
      ],
    });
    assert.throws(
      () => call("place_on_material"),
      /has nothing to lay onto the material/,
    );
    const { call: bare } = workspace(false);
    assert.throws(
      () => bare("place_on_material"),
      /No pieces were found on the bed/,
    );
    assert.throws(
      () => bare("place_on_material", { piece: 1 }),
      /found no pieces to choose from/,
    );
    // Without any photo of the bed, the same.
    const { call: none } = workspace(null);
    assert.throws(
      () => none("place_on_material", { ids: ["lid"], piece: 1 }),
      /found no pieces to choose from/,
    );
  });
});
