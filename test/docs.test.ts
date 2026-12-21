import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import { MESSAGES } from "../src/shared/i18n.ts";

const root = path.join(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
/** What the pages show as a word to type in German, such as into the search of icons. */
const TYPED = new Set(["Herz"]);

describe("the documentation", () => {
  it("names each tool of the agents once in the tables of docs/mcp.md", () => {
    const rows = read("docs/mcp.md")
      .split("\n")
      .flatMap((line) => /^\| (`[^|]+`) \|/.exec(line)?.[1] ?? []);
    const named = rows.flatMap((cell) =>
      [...cell.matchAll(/`([a-z0-9_]+)`/g)].map((match) => match[1] as string),
    );
    assert.deepEqual(named.sort(), TOOLS.map((tool) => tool.name).sort());
  });

  it("names what the window shows in English, never by its German name", () => {
    const names = (messages: Readonly<Record<string, string>>) =>
      new Set(
        Object.values(messages).map((text) => text.replace(/[ .:…]+$/, "")),
      );
    const english = names(MESSAGES.en);
    const german = names(MESSAGES.de);
    const pages = [
      "README.md",
      ...readdirSync(path.join(root, "docs"))
        .filter((file) => file.endsWith(".md"))
        .map((file) => `docs/${file}`),
    ];
    const wrong = pages.flatMap((page) =>
      [...read(page).matchAll(/(\*\*|\*|")([^*"\n]{2,60})\1/g)]
        .map((match) => (match[2] as string).replace(/[ .:…]+$/, ""))
        .filter(
          (label) =>
            german.has(label) && !english.has(label) && !TYPED.has(label),
        )
        .map((label) => `${page}: ${label}`),
    );
    assert.deepEqual(wrong, []);
  });
});
