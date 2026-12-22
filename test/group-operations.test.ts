import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { gatherMoves, groupOperations } from "../src/shared/document/group.ts";
import type { Document, DrawObject, Id } from "../src/shared/document/model.ts";
import { createDocument } from "../src/shared/document/model.ts";
import { apply, applyAll } from "../src/shared/document/operations.ts";

/** A drawing of layers with these objects from the bottom up, those of a group by `groups`. */
function drawing(
  layers: readonly (readonly Id[])[],
  groups: Readonly<Record<Id, readonly Id[]>> = {},
): Document {
  const groupOf = new Map(
    Object.entries(groups).flatMap(([group, ids]) =>
      ids.map((id) => [id, group] as const),
    ),
  );
  const [layer] = createDocument().layers;
  return {
    ...createDocument(),
    layers: layers.map((objects, at) => ({
      ...(layer as Document["layers"][number]),
      id: `layer-${at + 1}`,
      objects,
    })),
    objects: Object.fromEntries(
      layers.flat().map((id): [Id, DrawObject] => [
        id,
        {
          id,
          kind: "path",
          name: id,
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
          process: null,
          d: "M0 0 L5 0 L5 5 Z",
          ...(groupOf.has(id) ? { group: groupOf.get(id) as string } : {}),
        },
      ]),
    ),
    groups: Object.fromEntries(
      Object.keys(groups).map((id) => [id, { id, name: id }]),
    ),
  };
}

const stacks = (document: Document) =>
  document.layers.map((layer) => layer.objects.join(""));

describe("objects that come together in a group", () => {
  it("gather below the top one of them on each layer, in their order", () => {
    const document = drawing([[..."aXbYcZ"], [..."dVe"], [..."W"]]);
    const moves = gatherMoves(document, [..."abcde"]);
    assert.deepEqual(stacks(applyAll(document, moves).document), [
      "XYabcZ",
      "Vde",
      "W",
    ]);
    // Those that lie there already stay.
    assert.deepEqual(gatherMoves(drawing([[..."XabcY"]]), [..."abc"]), []);
  });

  it("leave no group behind that holds nothing", () => {
    const document = drawing([[..."abcd"]], {
      left: ["a", "b"],
      kept: ["c", "d"],
      empty: [],
    });
    const made = applyAll(
      document,
      groupOperations(document, [..."abc"], { id: "new", name: "New" }),
    ).document;
    assert.deepEqual(Object.keys(made.groups ?? {}), ["kept", "new"]);
    assert.deepEqual(
      Object.values(made.objects).map((object) => object.group),
      ["new", "new", "new", "kept"],
    );
    const loose: Document = { ...drawing([[..."ab"]]) };
    delete (loose as { groups?: unknown }).groups;
    assert.equal(
      groupOperations(loose, [..."ab"], { id: "new", name: "New" }).length,
      3,
    );
  });

  it("take time to their number, not its square", () => {
    const ids = Array.from({ length: 8_000 }, (_, at) => `path-${at + 1}`);
    const document = drawing([ids]);
    const order = ids.filter((_, at) => at % 2 === 0);
    const started = performance.now();
    applyAll(
      document,
      groupOperations(document, order, { id: "group-1", name: "Half" }),
    );
    const took = performance.now() - started;
    // One by one, as before: for a tenth of them only, which take as long already.
    const again = performance.now();
    let running = document;
    for (const id of order.slice(0, 400)) {
      running = apply(running, {
        type: "update-object",
        id,
        patch: { locked: true },
      }).document;
    }
    const tenth = performance.now() - again;
    assert.ok(took < 5 * tenth, `${took} ms, a tenth one by one ${tenth} ms`);
  });
});
