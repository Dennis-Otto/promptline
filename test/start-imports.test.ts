// What the main process reads before its window opens: the modules that index.ts imports,
// and those that they import, each but by import(), which loads it later.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const SOURCE = fileURLToPath(new URL("../src/", import.meta.url));

/** The modules that a file imports for their values; types alone are gone once built. */
function importsOf(file: string): string[] {
  const code = readFileSync(file, "utf8");
  return [
    ...code.matchAll(
      /^(?:import|export)\s+(?!type\b)(?:[^;"']*?\sfrom\s+)?"([^"]+)";/gm,
    ),
  ].flatMap(([statement, name]) => {
    const names = /\{([^}]*)\}/.exec(statement)?.[1];
    const typesAlone =
      names !== undefined &&
      /^(?:import|export)\s*\{/.test(statement) &&
      names
        .split(",")
        .map((each) => each.trim())
        .filter(Boolean)
        .every((each) => each.startsWith("type "));
    return typesAlone ? [] : [name as string];
  });
}

/** Each package that the start reads, with the way to it from the entry. */
function packagesOf(entry: string): Map<string, string[]> {
  const packages = new Map<string, string[]>();
  const ways = new Map<string, string[]>([[entry, [entry]]]);
  for (const [file, way] of ways) {
    for (const name of importsOf(path.join(SOURCE, file))) {
      if (!name.startsWith(".")) {
        if (!packages.has(name)) {
          packages.set(name, way);
        }
        continue;
      }
      const next = path.posix.join(path.posix.dirname(file), name);
      if (!ways.has(next)) {
        ways.set(next, [...way, next]);
      }
    }
  }
  return packages;
}

describe("the start of the main process", () => {
  it("leaves the tools of the agents, with zod and the MCP SDK, until the window opened", () => {
    const packages = packagesOf("main/index.ts");
    // It follows the imports at all: Electron and the zip come at once.
    assert.ok(packages.has("electron"));
    assert.ok(packages.has("fflate"));
    for (const [name, way] of packages) {
      assert.ok(
        !/^(?:zod|@modelcontextprotocol|ajv)(?:\/|$)/.test(name),
        `The start reads ${name}, a tenth of a second before the window opens, by ${way.join(" -> ")}: load it with import() where it is needed.`,
      );
    }
    // They are there, behind an import() of the server.
    assert.ok(packagesOf("main/mcp/server.ts").has("zod"));
  });
});
