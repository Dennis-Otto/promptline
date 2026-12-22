import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CODEX_RULES_BYTES } from "../src/main/agents/codex-chat.ts";
import { CORE_TOOLS } from "../src/main/mcp/core.ts";
import { RULES, toolList } from "../src/main/mcp/server.ts";
import {
  codexRules,
  kindOf,
  signatures,
  startOf,
} from "../src/main/mcp/signatures.ts";

describe("the common tools in short", () => {
  it("write the kind of each value as TypeScript does", () => {
    assert.equal(kindOf({ type: "integer" }), "number");
    assert.equal(kindOf({ type: ["string", "null"] }), "string|null");
    assert.equal(kindOf({ enum: ["cut", "score"] }), '"cut"|"score"');
    assert.equal(kindOf({ const: 3 }), "3");
    assert.equal(
      kindOf({ anyOf: [{ type: "number" }, { type: "integer" }] }),
      "number",
    );
    assert.equal(
      kindOf({ oneOf: [{ type: "number" }, { type: "null" }] }),
      "number|null",
    );
    assert.equal(
      kindOf({ type: "array", items: { type: "string" } }),
      "string[]",
    );
    assert.equal(
      kindOf({ type: "array", items: { enum: ["x1", "c1"] } }),
      '("x1"|"c1")[]',
    );
    assert.equal(
      kindOf({
        type: "object",
        properties: { x: { type: "number" }, name: { type: "string" } },
        required: ["x"],
      }),
      "{x:number, name?:string}",
    );
    assert.equal(kindOf({ type: "object", properties: { a: {} } }), "{a?:any}");
  });

  it("say what a tool is for in its first sentences, or in words where they are long", () => {
    assert.equal(startOf("Short.", 40), "Short.");
    assert.equal(
      startOf("Adds a layer, on top. It cuts by 0.1 mm. And so on and on.", 48),
      "Adds a layer, on top. It cuts by 0.1 mm.",
    );
    assert.equal(
      startOf("A sentence without an end that goes on and on and on", 30),
      "A sentence without an end that …",
    );
  });

  it("are a line for each tool of the core, whole to Codex with the rules before them", async () => {
    const { tools } = await toolList();
    const lines = signatures(tools).split("\n");
    assert.equal(lines.length, CORE_TOOLS.size);
    assert.ok(lines.some((line) => line.startsWith("- list_materials(): ")));
    assert.ok(
      lines.some((line) =>
        /^- set_material\(\{material:string\}\): /.test(line),
      ),
    );
    const rules = codexRules(RULES, tools);
    assert.ok(rules.startsWith(RULES));
    assert.ok(rules.endsWith(lines.at(-1) as string));
    assert.ok(Buffer.byteLength(rules) < CODEX_RULES_BYTES);
  });
});
