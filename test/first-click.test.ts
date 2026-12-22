/** A click on a project that is still opening, whose paths the canvas hasn't measured yet. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  boundsKnown,
  boundsOf,
  objectAt,
} from "../src/renderer/tools/select.ts";
import { boxKnown, boxSeen } from "../src/shared/document/check.ts";
import type { Document, DrawObject } from "../src/shared/document/model.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

describe("a click on a drawing that the canvas hasn't measured yet", () => {
  const at = (id: string, x: number, extra: Partial<DrawObject> = {}) =>
    ({
      id,
      kind: "path",
      name: id,
      transform: [1, 0, 0, 1, x, 0],
      style: { fill: "#000000", stroke: null, strokeWidth: 0 },
      process: null,
      d: "M0 0 L10 0 L10 10 L0 10 Z",
      ...extra,
    }) as DrawObject;
  const objects = [
    at("left", 0),
    at("middle", 20, {
      style: { fill: "#000000", stroke: "#000000", strokeWidth: 2 },
    }),
    at("turned", 40, { transform: [0, 1, -1, 0, 50, 0] }),
    at("right", 60),
  ];
  const base = welcomeDocument();
  const document: Document = {
    ...base,
    layers: [
      {
        ...(base.layers[0] as Document["layers"][number]),
        objects: objects.map(({ id }) => id),
      },
    ],
    objects: Object.fromEntries(objects.map((each) => [each.id, each])),
  };
  /** What a click takes, and how many paths the canvas measured for it. */
  const click = (x: number, known?: Parameters<typeof objectAt>[4]) => {
    let measured = 0;
    const hit = objectAt(
      document,
      [x, 5],
      0.5,
      () => {
        measured += 1;
        return [0, 0, 10, 10];
      },
      known,
    );
    return [hit, measured];
  };

  it("measures only what may lie there, by the boxes that are known", () => {
    const known = (object: DrawObject) => boxSeen(object);
    // Without them, each path is measured until one lies there.
    assert.deepEqual(click(5), ["left", 4]);
    assert.deepEqual(click(300), [null, 4]);
    // One that is turned is measured all the same, as its box is another here.
    assert.deepEqual(click(5, known), ["left", 2]);
    assert.deepEqual(click(300, known), [null, 1]);
    assert.deepEqual(click(65, known), ["right", 1]);
    // The line of a path reaches beyond it by half its width, and the click by its tolerance.
    assert.deepEqual(click(18.6, known), ["middle", 2]);
    assert.deepEqual(click(18.4, known), [null, 1]);
    // Above and below, and an object without a box.
    assert.equal(
      objectAt(document, [5, -5], 0.5, () => [0, 0, 10, 10], known),
      null,
    );
    assert.equal(
      objectAt(document, [5, 25], 0.5, () => [0, 0, 10, 10], known),
      null,
    );
    assert.deepEqual(
      click(5, () => null),
      ["left", 4],
    );
  });

  it("tells what is known without working it out", () => {
    const [left] = objects as [DrawObject];
    const measure = () => [0, 0, 10, 10] as const;
    assert.equal(boundsKnown(left, measure), undefined);
    const box = boundsOf(left, measure);
    assert.equal(boundsKnown(left, measure), box);
    assert.equal(boundsKnown({ ...left }, measure), undefined);
    const fresh = { ...left };
    assert.equal(boxKnown(fresh), undefined);
    boxSeen(fresh);
    assert.deepEqual(boxKnown(fresh), { x: 0, y: 0, width: 10, height: 10 });
  });
});
