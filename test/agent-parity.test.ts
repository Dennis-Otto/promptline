import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  commandOf,
  PARITY,
  parityGaps,
  WITHOUT,
  wayOf,
} from "../src/main/mcp/parity.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import { COMMANDS } from "../src/renderer/commands.ts";
import { windowActions } from "./window-actions.ts";

const actions = windowActions();
const keys = actions.map((action) => action.key);
const tools = TOOLS.map((tool) => tool.name);

describe("what the agent can do of what the user does in the window", () => {
  it("finds the actions of the window in what the window is built of", () => {
    // Each source of actions gives some: a source that gives none was read wrong.
    for (const where of [
      "command",
      "menu",
      "key",
      "page",
      "sheet",
      "field",
      "act",
      "click",
      "laser",
    ]) {
      assert.ok(
        actions.some((action) => action.where === where),
        `no action of ${where}`,
      );
    }
    assert.ok(keys.includes("command:duplicate"));
    assert.ok(keys.includes("page:id=toggle-grid"));
    assert.ok(keys.includes("sheet:materials-sheet"));
    assert.ok(keys.includes("click:data-plate-remove"));
    assert.ok(keys.includes("laser:forget-height"));
    assert.equal(new Set(keys).size, keys.length);
  });

  it("has a tool for every action of the window, or a reason why the agent needs none", () => {
    const gaps = parityGaps(keys, tools, COMMANDS);
    assert.deepEqual(
      gaps.missing,
      [],
      `These actions of the window have no tool of the agent: add one, or a reason in src/main/mcp/parity.ts: ${gaps.missing.join(", ")}`,
    );
    assert.deepEqual(gaps.unknown, [], "tools that the server doesn't have");
    assert.deepEqual(gaps.stale, [], "entries whose action went away");
  });

  it("gives the reasons of the short list alone", () => {
    for (const way of Object.values(PARITY)) {
      if (typeof way === "string") {
        assert.ok(way in WITHOUT, way);
      } else {
        assert.ok(way.length > 0);
      }
    }
  });

  it("leaves only a few kinds of action to the user's hand", () => {
    assert.ok(Object.keys(WITHOUT).length <= 8);
    const without = keys.filter(
      (key) => typeof wayOf(key, COMMANDS) === "string",
    );
    // Most of what the window does, the agent does too.
    assert.ok(without.length < keys.length / 3, `${without.length}`);
  });

  it("takes the way of the command that an action is another way to", () => {
    assert.equal(commandOf("act:nest", COMMANDS), "act:nest");
    assert.equal(commandOf("act:menu:group", COMMANDS), "group");
    assert.equal(commandOf("act:no-such-act", COMMANDS), null);
    assert.equal(commandOf("key:menu.undo", COMMANDS), "undo");
    assert.equal(commandOf("key:tools.pen", COMMANDS), "tool:pen");
    assert.equal(commandOf("menu:file.save", COMMANDS), "file:save");
    assert.equal(commandOf("page:data-tool=text", COMMANDS), "tool:text");
    assert.equal(commandOf("page:data-panel=chat", COMMANDS), "panel:chat");
    assert.equal(commandOf("page:data-command=undo", COMMANDS), "undo");
    assert.equal(commandOf("page:id=undo", COMMANDS), null);
    assert.equal(commandOf("field:x", COMMANDS), null);
    assert.deepEqual(wayOf("key:menu.undo", COMMANDS), ["undo"]);
    assert.deepEqual(wayOf("page:id=check", COMMANDS), ["check_document"]);
    assert.equal(wayOf("field:nothing", COMMANDS), undefined);
  });

  it("fails on a new action without a tool, an unknown tool and a stale entry", () => {
    const gaps = parityGaps(
      ["command:undo", "page:id=new-button"],
      ["redo"],
      COMMANDS,
    );
    assert.deepEqual(gaps.missing, ["page:id=new-button"]);
    assert.ok(gaps.unknown.includes("undo"));
    assert.ok(gaps.stale.includes("command:redo"));
  });
});
