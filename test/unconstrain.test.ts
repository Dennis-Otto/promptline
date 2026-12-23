import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  pathConstraints,
  type SideConstraint,
  unconstrainEdit,
} from "../src/shared/document/constraints.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
} from "../src/shared/document/model.ts";
import { apply, applyAll } from "../src/shared/document/operations.ts";

const KEPT: SideConstraint[] = [
  { kind: "horizontal", from: 0 },
  { kind: "length", from: 0, length: 20 },
  { kind: "vertical", from: 1 },
];

function withPath(): Document {
  return apply(createDocument(), {
    type: "add-object",
    layer: "layer-1",
    index: 0,
    object: {
      id: "p",
      kind: "path",
      name: "Bracket",
      transform: [1, 0, 0, 1, 0, 0],
      style: DEFAULT_STYLE,
      process: "cut",
      d: "M0 0 L20 0 L20 30",
      constraints: KEPT,
    } as never,
  }).document;
}

describe("freeing a side of a path", () => {
  it("takes the constraints of a kind or all of them off a side, the points staying", () => {
    const document = withPath();
    const one = unconstrainEdit(document, "p", 0, "length");
    assert.ok(typeof one !== "string");
    assert.equal(one.label, "Free a side of length");
    const after = applyAll(document, one.operations).document;
    assert.deepEqual(pathConstraints(after.objects.p), [KEPT[0], KEPT[2]]);
    assert.equal(
      (after.objects.p as { d: string }).d,
      (document.objects.p as { d: string }).d,
    );
    const all = unconstrainEdit(after, "p", 0);
    assert.ok(typeof all !== "string");
    assert.equal(all.label, "Free a side");
    const last = unconstrainEdit(
      applyAll(after, all.operations).document,
      "p",
      1,
    );
    assert.ok(typeof last !== "string");
    // Without any left, the path keeps none at all.
    const freed = applyAll(
      applyAll(after, all.operations).document,
      last.operations,
    ).document.objects.p as { constraints?: unknown };
    assert.equal(freed.constraints, undefined);
  });

  it("says why where the side keeps none such", () => {
    const document = withPath();
    for (const [from, kind] of [
      [2, undefined],
      [0, "vertical"],
    ] as const) {
      assert.equal(
        unconstrainEdit(document, "p", from, kind),
        "That side keeps no such constraint.",
      );
    }
    assert.equal(
      unconstrainEdit(document, "gone", 0),
      "That side keeps no such constraint.",
    );
  });

  it("comes from the chat, as one step of the agent", () => {
    const space: Workspace = {
      history: new History(withPath()),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "unconstrain_side");
    assert.ok(tool);
    const call = (args: Record<string, unknown>) =>
      tool.run(space, args as never);
    assert.deepEqual(call({ id: "Bracket", from: 0, kind: "horizontal" }), {
      id: "p",
      constraints: 2,
    });
    assert.deepEqual(call({ id: "p", from: 0 }), { id: "p", constraints: 1 });
    assert.deepEqual(call({ id: "p", from: 1 }), { id: "p", constraints: 0 });
    assert.throws(() => call({ id: "p", from: 1 }), /keeps no such/);
  });
});
