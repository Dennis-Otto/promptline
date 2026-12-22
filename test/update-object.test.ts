// update_object of one object: a new outline or new words together with the rest of a call.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS, type Workspace } from "../src/main/mcp/tools.ts";
import { History } from "../src/shared/document/history.ts";
import type { Path } from "../src/shared/document/model.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

function workspace() {
  const space: Workspace = {
    history: new History(welcomeDocument()),
    client: "Test agent",
    changed: () => {},
  };
  const call = (name: string, args: object) =>
    (TOOLS.find((each) => each.name === name) as (typeof TOOLS)[number]).run(
      space,
      args as never,
    ) as { id: string; changed: string[]; box: object };
  return { space, call };
}

describe("a shape that add_shape draws", () => {
  it("is refused by its numbers before its outline is worked out", () => {
    const { space, call } = workspace();
    const started = performance.now();
    assert.throws(
      () =>
        call("add_shape", {
          kind: "hinge",
          x: 0,
          y: 0,
          width: 600,
          height: 300,
          slit: 1,
          bridge: 0.1,
          spacing: 0.005,
        }),
      /^DocumentError: The hinge is wrong: it has at most 20000 slits\.$/,
    );
    assert.throws(
      () => call("add_shape", { kind: "star", x: 0, y: 0, points: 40_000_000 }),
      /The star is wrong: it has 3 to 360 corners/,
    );
    // The outlines of both took more than ten seconds before they were refused.
    assert.ok(performance.now() - started < 1_000);
    assert.equal(space.history.steps.length, 0);
  });

  it("takes a number after a name that is taken, and says so", () => {
    const { space, call } = workspace();
    const hole = { kind: "ellipse", radiusX: 1, radiusY: 1, y: 0 };
    const made = [0, 5, 10].map((x) =>
      call("add_shape", { ...hole, x, name: "Hole" }),
    ) as { id: string; name?: string }[];
    assert.deepEqual(
      made.map(({ name }) => name),
      [undefined, "Hole 2", "Hole 3"],
    );
    assert.deepEqual(
      made.map(({ id }) => space.history.document.objects[id]?.name),
      ["Hole", "Hole 2", "Hole 3"],
    );
    // A call by the name finds the first, where two of one name were refused.
    call("update_object", { id: "Hole", left: 30 });
    // Without a name, or with an empty one, its id.
    const plain = call("add_shape", { ...hole, x: 0, name: "" });
    assert.equal(space.history.document.objects[plain.id]?.name, plain.id);
    assert.equal("name" in plain, false);
  });
});

describe("an outline drawn anew", () => {
  it("makes a plain path of a shape of numbers, which no parameter draws over", () => {
    const { space, call } = workspace();
    call("set_parameter", { name: "corners", expression: "6" });
    const { id } = call("add_shape", {
      kind: "polygon",
      x: 50,
      y: 50,
      sides: 6,
      radius: 20,
    });
    call("update_object", { id, formulas: { sides: "corners" } });
    const drawn = "M0 0 L30 0 L30 30 Z";
    const { changed } = call("update_object", { id, d: drawn });
    assert.deepEqual(changed, ["d", "generator"]);
    call("set_parameter", { name: "corners", expression: "8" });
    const path = space.history.document.objects[id] as Path;
    assert.equal(path.d, drawn);
    assert.equal(path.generator, undefined);
    // A plain path has nothing of the kind to lose.
    assert.deepEqual(
      call("update_object", { id, d: "M0 0 L9 0 L9 9 Z" }).changed,
      ["d"],
    );
  });

  it("turns about its new middle, as in two calls", () => {
    for (const [make, change] of [
      [
        { tool: "add_shape", kind: "path", d: "M0 0 h10 v10 h-10 Z" },
        { d: "M0 0 h100 v10 h-100 Z" },
      ],
      [
        { tool: "add_text", text: "Hi", fontSize: 10 },
        { text: "Many more words" },
      ],
    ] as const) {
      const { tool, ...args } = make;
      const at = { x: 40, y: 60 };
      const one = workspace();
      const first = one.call(tool, { ...args, ...at });
      const once = one.call("update_object", {
        id: first.id,
        ...change,
        rotation: 90,
      });
      const two = workspace();
      const second = two.call(tool, { ...args, ...at });
      two.call("update_object", { id: second.id, ...change });
      const twice = two.call("update_object", { id: second.id, rotation: 90 });
      assert.deepEqual(once.box, twice.box);
    }
  });
});
