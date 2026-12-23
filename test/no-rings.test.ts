// No file of the parts that the app and its tools are cut into imports, over others, the
// one that imports it: such a ring runs a module before what it needs is there, and once
// kept a sheet from opening. What two files need goes into one that both import.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

const SOURCE = path.join(import.meta.dirname, "..", "src");

/** The folders whose files stand on each other in one direction alone. */
const IN_ONE_DIRECTION = ["main/app", "main/mcp", "renderer/window"];

/** Whether an import names types alone, which the build leaves out. */
const onlyTypes = (names: string) =>
  names.startsWith("{") &&
  names
    .slice(1, -1)
    .split(",")
    .every((name) => /^\s*(type\s|$)/.test(name));

/** The files that a file imports with what runs. */
function imported(file: string): readonly string[] {
  const text = readFileSync(path.join(SOURCE, file), "utf8");
  return [
    ...text.matchAll(
      /^(?:import|export)\s(?!type\s)([^;]*?)\sfrom\s+"(\.[^"]+)";/gm,
    ),
  ]
    .filter(([, names = ""]) => !onlyTypes(names))
    .map(([, , from = ""]) => path.posix.join(path.posix.dirname(file), from));
}

const files = (readdirSync(SOURCE, { recursive: true }) as string[])
  .map((file) => file.replaceAll("\\", "/"))
  .filter((file) => file.endsWith(".ts") && !file.endsWith(".d.ts"));
const imports = new Map(files.map((file) => [file, imported(file)]));

/** The way over imports from a file back to itself; null where none leads there. */
function ringOf(file: string): readonly string[] | null {
  const seen = new Set<string>();
  const ways: (readonly string[])[] = [[file]];
  for (let way = ways.shift(); way; way = ways.shift()) {
    for (const next of imports.get(way.at(-1) as string) ?? []) {
      if (next === file) {
        return [...way, next];
      }
      if (!seen.has(next)) {
        seen.add(next);
        ways.push([...way, next]);
      }
    }
  }
  return null;
}

describe("the imports of the parts", () => {
  for (const folder of IN_ONE_DIRECTION) {
    it(`form no ring in src/${folder}/`, () => {
      const parts = files.filter((file) => file.startsWith(`${folder}/`));
      assert.ok(parts.length > 20, `${folder} has ${parts.length} files.`);
      const rings = parts.flatMap((file) => {
        const ring = ringOf(file);
        return ring ? [ring.join(" -> ")] : [];
      });
      assert.deepEqual(rings, []);
    });
  }

  it("reach every part of the window, which the bundle leaves out otherwise", () => {
    const reached = new Set(["renderer/index.ts"]);
    for (const file of reached) {
      for (const next of imports.get(file) ?? []) {
        reached.add(next);
      }
    }
    assert.deepEqual(
      files.filter(
        (file) => file.startsWith("renderer/window/") && !reached.has(file),
      ),
      [],
    );
  });
});
