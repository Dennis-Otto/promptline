import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

function workspace() {
  const space: Workspace = {
    history: new History(welcomeDocument()),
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

describe("guides and lengths from the chat", () => {
  it("sets the guides of the rulers, which the document lists, and clears them", () => {
    const { space, call } = workspace();
    const guides = [
      { axis: "x", at: 10 },
      { axis: "y", at: 25.5 },
    ];
    assert.deepEqual(call("set_guides", { guides }), { guides: 2 });
    assert.equal(space.history.steps.at(-1)?.label, "Set the guides");
    assert.deepEqual(call("get_document").guides, guides);
    call("set_guides", { guides: [] });
    assert.equal(space.history.steps.at(-1)?.label, "Clear the guides");
    assert.deepEqual(call("get_document").guides, []);
  });

  it("tells the length of the paths by process with the check", async () => {
    const { call } = workspace();
    const lengths = (await call("check_document")).lengths as {
      process: string;
      mm: number;
    }[];
    assert.deepEqual(
      lengths.map((each) => each.process),
      ["cut", "engrave-vector"],
    );
    // The frame of 260 × 160 mm with round corners of 8 mm.
    assert.equal(lengths[0]?.mm, 826.3);
  });
});
