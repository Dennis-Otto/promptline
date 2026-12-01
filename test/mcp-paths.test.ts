import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS, type Workspace } from "../src/main/mcp/tools.ts";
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
    assert.throws(() => call("break_apart", { ids: ["a"] }), /several parts/);
  });
});
