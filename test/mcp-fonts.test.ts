import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { FontSource, Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import { DocumentError } from "../src/shared/document/model.ts";
import { apply } from "../src/shared/document/operations.ts";
import { SINGLE_LINE_FAMILIES } from "../src/shared/document/single-line.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const resolve = createRequire(import.meta.url).resolve;
const REGULAR = readFileSync(
  resolve("@fontsource/inter/files/inter-latin-400-normal.woff"),
);
const BOLD = readFileSync(
  resolve("@fontsource/inter/files/inter-latin-700-normal.woff"),
);

/** The fonts of a computer that has one, Heavy, whose file is Inter in bold. */
function computer(): FontSource & { reads: number } {
  const source = {
    reads: 0,
    families: async () => [{ family: "Heavy", style: "Bold" }],
    bytes: async (family: string) => {
      source.reads += 1;
      return family === "Heavy" ? new Uint8Array(BOLD) : null;
    },
  };
  return source;
}

function workspace(fonts?: FontSource) {
  // The document keeps a font of its own, Mine, which is Inter as a file.
  const document = apply(welcomeDocument(), {
    type: "set-font",
    family: "Mine",
    font: {
      family: "Mine",
      src: `data:font/woff;base64,${REGULAR.toString("base64")}`,
    },
  }).document;
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: () => {},
    ...(fonts ? { fonts } : {}),
  };
  const call = (name: string, args: Record<string, unknown>) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return tool.run(space, args as never);
  };
  const text = (id: string) => {
    const object = space.history.document.objects[id];
    assert.ok(object?.kind === "text");
    return object;
  };
  return { space, call, text };
}

describe("the fonts of the chat", () => {
  it("are listed: Inter, those of the document and those of the computer", async () => {
    assert.deepEqual(await workspace(computer()).call("list_fonts", {}), {
      promptline: ["Inter"],
      singleLine: SINGLE_LINE_FAMILIES,
      document: ["Mine"],
      computer: ["Heavy"],
    });
    assert.deepEqual(await workspace().call("list_fonts", {}), {
      promptline: ["Inter"],
      singleLine: SINGLE_LINE_FAMILIES,
      document: ["Mine"],
      computer: [],
    });
    // A document that keeps no font of its own.
    const plain = TOOLS.find((each) => each.name === "list_fonts")?.run(
      {
        history: new History(welcomeDocument()),
        client: "Test agent",
        changed: () => {},
      },
      {} as never,
    );
    assert.deepEqual((await plain) as { document: string[] }, {
      promptline: ["Inter"],
      singleLine: SINGLE_LINE_FAMILIES,
      document: [],
      computer: [],
    });
  });

  it("write a text in a font of the document at once, and in one of the computer", async () => {
    const fonts = computer();
    const { call, text } = workspace(fonts);
    const inter = call("add_text", { text: "Laser", x: 0, y: 0 }) as {
      id: string;
    };
    const mine = call("add_text", {
      text: "Laser",
      x: 0,
      y: 0,
      fontFamily: "Mine",
    }) as { id: string };
    // The font that the document keeps is Inter, so the outlines are alike.
    assert.equal(text(mine.id).fontFamily, "Mine");
    assert.equal(text(mine.id).d, text(inter.id).d);
    const heavy = (await call("add_text", {
      text: "Laser",
      x: 0,
      y: 0,
      fontFamily: "Heavy",
    })) as { id: string };
    assert.equal(text(heavy.id).fontFamily, "Heavy");
    assert.notEqual(text(heavy.id).d, text(inter.id).d);
    // The bold of another text comes from the font read already.
    await call("add_text", { text: "Cut", x: 0, y: 0, fontFamily: "Heavy" });
    assert.equal(fonts.reads, 2);
  });

  it("change the font of a text, whose outline follows", async () => {
    const { call, text } = workspace(computer());
    const before = text("title").d;
    await call("update_object", { id: "title", fontFamily: "Heavy" });
    assert.equal(text("title").fontFamily, "Heavy");
    assert.notEqual(text("title").d, before);
    // Other words keep the font of the text.
    const heavy = text("title").d;
    await call("update_object", { id: "title", text: "Promptline" });
    assert.equal(text("title").d, heavy);
  });

  it("refuse a font there is none of", async () => {
    assert.throws(
      () =>
        workspace().call("add_text", {
          text: "x",
          x: 0,
          y: 0,
          fontFamily: "Nowhere",
        }),
      /There is no font Nowhere/,
    );
    await assert.rejects(
      workspace(computer()).call("update_object", {
        id: "title",
        fontFamily: "Nowhere",
      }) as Promise<unknown>,
      DocumentError,
    );
  });
});
