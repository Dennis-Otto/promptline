import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { workWithoutValues } from "../src/shared/document/without-values.ts";

const rect = (id: string, more: Partial<DrawObject> = {}): DrawObject =>
  ({
    id,
    name: id,
    kind: "rect",
    transform: [1, 0, 0, 1, 10, 10],
    width: 10,
    height: 10,
    cornerRadius: 0,
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
    ...more,
  }) as DrawObject;

/** A drawing of a layer to cut with values, one to engrave without, and one hidden. */
function drawing(machine: string | undefined): Document {
  const base = createDocument({ width: 400, height: 300 });
  const layer = {
    visible: true,
    locked: false,
  };
  const objects = [
    rect("outline"),
    rect("mark", { process: "score" }),
    rect("line", { process: "engrave-vector" }),
    rect("plain", { process: "none" }),
    rect("guide", { helper: true }),
    rect("text"),
    rect("logo"),
    rect("unseen"),
  ];
  return {
    ...base,
    artboard: { ...base.artboard, ...(machine ? { machine } : {}) },
    layers: [
      {
        ...layer,
        id: "cut",
        name: "Cut",
        process: "cut",
        laser: { power: 60, speed: 10, passes: 1 },
        objects: ["outline", "mark", "line", "plain", "guide"],
      },
      {
        ...layer,
        id: "engrave",
        name: "Engraving",
        process: "engrave-raster",
        objects: ["text", "logo"],
      },
      {
        ...layer,
        id: "hidden",
        name: "Hidden",
        visible: false,
        process: "cut",
        objects: ["unseen"],
      },
    ],
    objects: Object.fromEntries(objects.map((each) => [each.id, each])),
  };
}

describe("the work of a laser without power and speed", () => {
  it("is named by its layer and its process, for the objects that show", () => {
    assert.deepEqual(
      workWithoutValues(drawing("x1")).map(({ name, process, ids }) => [
        name,
        process,
        ids,
      ]),
      [
        ["Cut", "score", ["mark"]],
        ["Cut", "engrave-vector", ["line"]],
        ["Engraving", "engrave-raster", ["text", "logo"]],
      ],
    );
    // The material gives the values of the objects with a process of their own.
    assert.deepEqual(
      workWithoutValues(
        drawing(undefined),
        { "cut score": { power: 15, speed: 150, passes: 1 } },
        ["mark", "logo"],
      ),
      [
        {
          layer: "engrave",
          name: "Engraving",
          process: "engrave-raster",
          ids: ["logo"],
        },
      ],
    );
  });

  it("is none on the O1, which prints, and the C1, which cuts with a knife", () => {
    assert.deepEqual(workWithoutValues(drawing("o1")), []);
    assert.deepEqual(workWithoutValues(drawing("x1"), {}, undefined, "c1"), []);
  });
});
