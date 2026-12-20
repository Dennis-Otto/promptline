import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { serialize } from "node:v8";
import type { Document } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { solidModel } from "../src/shared/solid/model.ts";
import {
  appliedParts,
  changedParts,
  type ModelUpdate,
  modelReader,
  modelSender,
} from "../src/shared/solid/model-delta.ts";
import {
  type PackedModel,
  type PackedPart,
  packedModel,
} from "../src/shared/solid/packed.ts";
import {
  assembledDesign,
  largeAssembly,
  stackedPlacement,
  wheelId,
} from "./model3d-large.ts";

/** A part of a packed model by its id alone, as the runs take it. */
function part(id: string): PackedPart {
  return { id } as unknown as PackedPart;
}

/** A design of wheels, and the same with one wheel placed elsewhere, its part made again. */
function moved(wheels: number, at: number): readonly [Document, Document] {
  const design = assembledDesign(wheels);
  const assembly = largeAssembly(wheels);
  return [
    design,
    applyAll(design, [
      {
        type: "set-assembly",
        assembly: {
          ...assembly,
          parts: {
            ...assembly.parts,
            [wheelId(at)]: { ...stackedPlacement(at), at: [500, 0, 3] },
          },
        },
      },
    ]).document,
  ];
}

describe("the 3D model by IPC as the parts that changed", () => {
  it("gives each part that the earlier model has as a run of its places, in any order", () => {
    const [a, b, c, d, e] = ["a", "b", "c", "d", "e"].map(part) as [
      PackedPart,
      PackedPart,
      PackedPart,
      PackedPart,
      PackedPart,
    ];
    const earlier = [a, b, c, d];
    assert.deepEqual(changedParts(earlier, earlier), [[0, 4]]);
    assert.deepEqual(changedParts(earlier, []), []);
    assert.deepEqual(changedParts([], [a]), [a]);
    // One new, one gone, two the other way round.
    const parts = [a, e, d, c, b];
    const changed = changedParts(earlier, parts);
    assert.deepEqual(changed, [[0, 1], e, [3, 1], [2, 1], [1, 1]]);
    assert.deepEqual(appliedParts(earlier, changed), parts);
    assert.deepEqual(
      appliedParts(earlier, changedParts(earlier, [b, c, e, a])),
      [b, c, e, a],
    );
  });

  it("sends a window the whole model first, then only what changed since the one it holds", () => {
    const send = modelSender();
    const window = {};
    const [design, changed] = moved(40, 7);
    const before = packedModel(solidModel(design, []));
    const first = send(window, before, null);
    assert.equal(first.kind, "whole");
    assert.equal(first.kind === "whole" && first.model, before);
    // One wheel placed elsewhere: only its part goes, in a sliver of the bytes.
    const after = packedModel(solidModel(changed, []));
    const second = send(window, after, first.number);
    assert.ok(second.kind === "changed");
    assert.equal(second.base, first.number);
    assert.ok(second.number > first.number);
    assert.equal(second.parts.filter((each) => !Array.isArray(each)).length, 1);
    const { parts: _parts, ...rest } = after;
    assert.deepEqual(second.model, rest);
    assert.ok(
      serialize(second).length * 10 < serialize(first).length,
      `${serialize(second).length} of ${serialize(first).length} bytes`,
    );
    assert.deepEqual(appliedParts(before.parts, second.parts), after.parts);
    // A window that holds another model, or none, gets the whole; so does another window.
    assert.equal(send(window, after, first.number).kind, "whole");
    assert.equal(send(window, after, null).kind, "whole");
    assert.equal(send(window, after, "3").kind, "whole");
    assert.equal(send({}, after, second.number).kind, "whole");
  });

  it("reads the model whole, then by the parts that changed, and whole again after it lets go", async () => {
    const send = modelSender();
    const window = {};
    const [design, changed] = moved(20, 3);
    let model = packedModel(solidModel(design, []));
    const asked: (number | null)[] = [];
    const replies: ModelUpdate[] = [];
    const reader = modelReader(async (held) => {
      asked.push(held);
      const reply = send(window, model, held);
      replies.push(reply);
      return reply;
    });
    assert.equal(await reader.read(), model);
    model = packedModel(solidModel(changed, []));
    const read = await reader.read();
    assert.deepEqual(read, model);
    assert.deepEqual(
      replies.map((each) => each.kind),
      ["whole", "changed"],
    );
    // Again with nothing changed: every part held, as one run.
    assert.deepEqual(await reader.read(), model);
    const last = replies.at(-1) as ModelUpdate;
    assert.ok(last.kind === "changed");
    assert.deepEqual(last.parts, [[0, 20]]);
    reader.forget();
    assert.equal(await reader.read(), model);
    assert.deepEqual(asked, [
      null,
      replies[0]?.number,
      replies[1]?.number,
      null,
    ]);
  });

  it("reads two at once in order, and asks for the whole where a reply changes another model", async () => {
    const send = modelSender();
    const window = {};
    const [design, changed] = moved(10, 2);
    let model = packedModel(solidModel(design, []));
    const reader = modelReader(async (held) => send(window, model, held));
    await reader.read();
    model = packedModel(solidModel(changed, []));
    const [one, two] = await Promise.all([reader.read(), reader.read()]);
    assert.deepEqual(one, model);
    assert.deepEqual(two, model);
    // A reply of changes to a model that the window doesn't hold: it asks for the whole.
    const whole: ModelUpdate = { kind: "whole", number: 9, model };
    const stray: ModelUpdate = {
      kind: "changed",
      number: 8,
      base: 7,
      model,
      parts: [],
    };
    const asked: (number | null)[] = [];
    const lost = modelReader(async (held) => {
      asked.push(held);
      return asked.length === 1 ? stray : whole;
    });
    assert.equal(await lost.read(), model);
    assert.deepEqual(asked, [null, null]);
    // One that answers with changes even then fails, rather than draw what it can't know.
    const broken = modelReader(async () => stray);
    await assert.rejects(broken.read(), /not held/);
  });

  it("takes a model with no parts", () => {
    const send = modelSender();
    const window = {};
    const empty: PackedModel = {
      ...packedModel(solidModel(assembledDesign(1), [])),
      parts: [],
    };
    const first = send(window, empty, null);
    const again = send(window, empty, first.number);
    assert.ok(again.kind === "changed");
    assert.deepEqual(again.parts, []);
  });
});
