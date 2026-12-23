import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  DocumentError,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";

/** Two lines that meet, one of them named, and a path of two squares apart. */
function document(): Document {
  const path = (id: string, name: string, d: string): Operation => ({
    type: "add-object",
    layer: "layer-1",
    index: 0,
    object: {
      id,
      kind: "path",
      name,
      transform: [1, 0, 0, 1, 0, 0],
      style: DEFAULT_STYLE,
      process: "cut",
      d,
    },
  });
  return applyAll(createDocument(), [
    path("a", "First", "M0 0 L10 0"),
    path("b", "Second", "M10 0 L10 10 L0 0"),
    path("two", "Two", "M20 0 L22 0 L22 2 Z M30 0 L32 0 L32 2 Z"),
    // A star of the drawing as a ring, and a speck beside it.
    path("ring", "Ring", "M50 0H70V20H50Z M55 5H65V15H55Z M80 0H80.5V0.5H80Z"),
  ]).document;
}

function workspace() {
  const space: Workspace = {
    history: new History(document()),
    client: "Test agent",
    changed: () => {},
  };
  const call = (name: string, args: Record<string, unknown>) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return tool.run(space, args as never);
  };
  return { space, call };
}

describe("the paths from the chat", () => {
  it("join where their ends meet, closing what goes round, as one step of the agent", () => {
    const { space, call } = workspace();
    const { id } = call("join_paths", { ids: ["First", "b"] }) as {
      id: string;
    };
    const joined = space.history.document.objects[id];
    assert.ok(joined?.kind === "path");
    assert.match(joined.d, /Z$/);
    assert.equal(space.history.steps.at(-1)?.label, "Join 2 path(s)");
    assert.deepEqual(space.history.steps.at(-1)?.author, {
      kind: "agent",
      client: "Test agent",
    });
    assert.throws(
      () => call("join_paths", { ids: ["two"], tolerance: 0.01 }),
      DocumentError,
    );
  });

  it("break apart into a path for each part", () => {
    const { space, call } = workspace();
    const { ids } = call("break_apart", { ids: ["Two"] }) as { ids: string[] };
    assert.equal(ids.length, 2);
    assert.equal(space.history.document.objects.two, undefined);
    // Why not, with the way to take the holes apart where they weren't asked for.
    assert.throws(
      () => call("break_apart", { ids: ["a"] }),
      /several parts beside each other; with holes true/,
    );
    assert.throws(
      () => call("break_apart", { ids: ["a"], holes: true }),
      /several parts\./,
    );
  });

  it("break apart every hole too, where asked", () => {
    const { call } = workspace();
    const { ids } = call("break_apart", { ids: ["Ring"], holes: true }) as {
      ids: string[];
    };
    assert.equal(ids.length, 3);
  });

  it("fill the holes of a ring, all or the one at a point, and say why none", () => {
    const { space, call } = workspace();
    assert.throws(
      () => call("fill_holes", { ids: ["Ring"], at: [{ x: 90, y: 90 }] }),
      /no hole lies around these points/,
    );
    assert.throws(
      () => call("fill_holes", { ids: ["Ring"], below: 50 }),
      /no hole is smaller than 50 mm²: the smallest encloses 100 mm²/,
    );
    assert.throws(
      () => call("fill_holes", { ids: ["Two"] }),
      /none of these has a hole/,
    );
    assert.deepEqual(
      call("fill_holes", { ids: ["Ring"], at: [{ x: 60, y: 10 }] }),
      { ids: ["ring"], filled: 1 },
    );
    const ring = space.history.document.objects.ring;
    assert.ok(ring?.kind === "path");
    assert.equal(ring.d.match(/M/g)?.length, 2);
    assert.equal(space.history.steps.at(-1)?.label, "Fill 1 hole(s)");
  });

  it("remove the parts at a point or smaller than an area, and say why none", () => {
    const { space, call } = workspace();
    assert.throws(
      () => call("remove_subpaths", { ids: ["Ring"] }),
      /Say which parts go/,
    );
    assert.throws(
      () => call("remove_subpaths", { ids: ["First"], below: 1 }),
      /none of these has a closed part/,
    );
    assert.deepEqual(call("remove_subpaths", { ids: ["Ring"], below: 1 }), {
      ids: ["ring"],
      removed: 1,
    });
    assert.deepEqual(
      call("remove_subpaths", { ids: ["Ring"], at: [{ x: 51, y: 1 }] }),
      { ids: [], removed: 2 },
    );
    assert.equal(space.history.document.objects.ring, undefined);
    assert.throws(
      () => call("remove_subpaths", { ids: ["Two"], at: [{ x: 90, y: 90 }] }),
      /no part lies at these points/,
    );
  });
});
