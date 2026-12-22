import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { knownFont, mainFont } from "../src/main/font.ts";
import { startMcp } from "../src/main/mcp/server.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { History } from "../src/shared/document/history.ts";
import {
  lackingIn,
  lackingSince,
  lackingText,
} from "../src/shared/document/lacking.ts";
import type { Document, DrawObject } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  SINGLE_LINE_FAMILIES,
  singleLineFont,
} from "../src/shared/document/single-line.ts";
import {
  missingCharacters,
  type OutlineFont,
  textOutline,
} from "../src/shared/document/text.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { textOf } from "../src/shared/i18n.ts";

const inter = mainFont();
const hershey = singleLineFont("Hershey Sans") as OutlineFont;

/** The welcome drawing whose title says other words, in a font. */
const titled = (words: string, fontFamily = "Inter"): Document =>
  applyAll(welcomeDocument(), [
    {
      type: "update-object",
      id: "title",
      patch: { text: words, fontFamily },
    },
  ]).document;

const fontOf = (family: string) => knownFont(welcomeDocument(), family);

describe("the characters that a font lacks", () => {
  it("are those that it would draw as a box, not the spaces, breaks and joiners of any kind", () => {
    assert.deepEqual(missingCharacters(inter, "Łukasz → Łódź"), [
      "Ł",
      "→",
      "ź",
    ]);
    assert.deepEqual(
      missingCharacters(inter, "z.\u202fB.\ta\u00ad\u200db\r\nc\ufeff"),
      [],
    );
    // A letter and its accent apart, as macOS writes names, are the letter of the font.
    assert.deepEqual(missingCharacters(inter, "Mu\u0308ller"), []);
    assert.equal(
      textOutline(inter, "Mu\u0308ller", 10),
      textOutline(inter, "Müller", 10),
    );
  });

  it("draw nothing where they are spaces, a tab as wide as four", () => {
    const word = (words: string) => textOutline(inter, words, 10);
    assert.equal(word("A\r"), word("A"));
    assert.equal(word("A\u00adB\u200b"), word("AB"));
    assert.equal(word("A\tB"), word("A    B"));
    assert.equal(word("A\u202fB"), word("A B"));
    assert.equal(word("A\r\nB\rC"), word("A\nB\nC"));
    assert.equal(word("\t"), null);
  });

  it("have a stand-in in the fonts of single strokes where they are marks of print", () => {
    const line = (words: string) => textOutline(hershey, words, 10);
    assert.equal(line("Anna’s"), line("Anna's"));
    assert.equal(line("5 − 3 …"), line("5 - 3 ..."));
    // The low quotation marks stand on the line, as high ones moved down.
    const ys = (words: string) =>
      (line(words)?.match(/-?\d+(?:\.\d+)?/g) ?? [])
        .map(Number)
        .filter((_, at) => at % 2 === 1);
    assert.ok(Math.min(...ys("„")) > Math.max(...ys('"')));
    for (const family of SINGLE_LINE_FAMILIES) {
      const font = singleLineFont(family) as OutlineFont;
      assert.deepEqual(missingCharacters(font, "„‚‘’…•′″−‑“”–—€"), []);
      assert.ok(textOutline(font, "„‚‘’…•′″−‑", 10));
      assert.deepEqual(missingCharacters(font, "Ω"), ["Ω"]);
    }
  });

  it("leave a line of a text on an arc that would lie on its centre round it, rather than nowhere", () => {
    for (const arc of [12, 10, 5, 1, -12]) {
      const d = textOutline(inter, "Anna\n2026", 10, { arc }) ?? "";
      assert.match(d, /^M/);
      assert.doesNotMatch(d, /NaN|Infinity/);
    }
  });

  it("are found in the texts that a step wrote, by their fonts", () => {
    const before = welcomeDocument();
    assert.deepEqual(lackingSince(before, before, fontOf), []);
    assert.deepEqual(lackingSince(before, titled("Łódź"), fontOf), [
      { family: "Inter", characters: ["Ł", "ź"] },
    ]);
    // Moved only, a text says nothing new; in another font it may.
    const written = titled("Łódź");
    const moved = applyAll(written, [
      { type: "update-object", id: "title", patch: { name: "Ort" } },
      { type: "update-object", id: "star", patch: { name: "Mond" } },
    ]).document;
    assert.deepEqual(lackingSince(written, moved, fontOf), []);
    assert.deepEqual(
      lackingSince(written, titled("Łódź", "Hershey Sans"), fontOf),
      [{ family: "Hershey Sans", characters: ["Ł", "ź"] }],
    );
    // Two texts in one font, a new one among them, and one in a font not read yet.
    const title = written.objects.title as DrawObject;
    const more = applyAll(written, [
      { type: "update-object", id: "title", patch: { text: "Šárka" } },
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: { ...title, id: "text-1", text: "Šaš → B" } as DrawObject,
      },
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: {
          ...title,
          id: "text-2",
          text: "→",
          fontFamily: "Arial",
        } as DrawObject,
      },
    ]).document;
    const [found, ...others] = lackingSince(written, more, fontOf);
    assert.deepEqual(others, []);
    assert.deepEqual(
      new Set(found?.characters),
      new Set(
        ["Š", "š", "→"].filter(
          (each) => missingCharacters(inter, each).length > 0,
        ),
      ),
    );
    assert.equal(lackingIn(more.objects.star as DrawObject, fontOf), null);
    assert.equal(
      lackingIn(welcomeDocument().objects.title as DrawObject, fontOf),
      null,
    );
  });

  it("stand beside the text in the inspector, in the language of the window", () => {
    const html = (words: string, locale: "en" | "de", family = "Inter") =>
      inspectorHtml(
        inspect(
          titled(words, family),
          ["title"],
          () => [0, 0, 1, 1] as [number, number, number, number],
          locale,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          fontOf,
        ),
        locale,
      );
    assert.ok(
      html("Łukasz", "de").includes(
        '<div class="inspector-warning" role="status"><p class="inspector-warning-text">Die Schrift Inter hat kein Ł und zeichnet dafür ein leeres Kästchen, das die Maschine mit herstellt. Eine andere Schrift hat es vielleicht.</p></div>',
      ),
    );
    assert.ok(
      html("Łukasz", "en").includes("The font Inter has no Ł and draws"),
    );
    assert.ok(
      html("Łukasz", "de", "Hershey Sans").includes(
        "Die Schrift Hershey Sans hat kein Ł und lässt dort eine Lücke.",
      ),
    );
    assert.ok(!html("Lukas", "de").includes("inspector-warning"));
    assert.equal(
      lackingText(textOf("en"), {
        family: "Hershey Sans",
        characters: ["Ł", "ř"],
      }),
      "The font Hershey Sans has no Ł ř and leaves a gap there. Another font may have it.",
    );
  });
});

describe("the agent that writes a text", () => {
  const history = new History(welcomeDocument());
  const clients: Client[] = [];
  const started = startMcp({
    history,
    clients: new Map([["secret", "Claude Code"]]),
    changed: () => {},
  });
  after(async () => {
    await Promise.all(clients.map((client) => client.close()));
    await (await started).close();
  });

  it("hears what its font lacks, and the text is written all the same", async () => {
    const running = await started;
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(running.url), {
        requestInit: { headers: { authorization: "Bearer secret" } },
      }),
    );
    clients.push(client);
    const call = async (name: string, args: Record<string, unknown>) =>
      (
        (await client.callTool({ name, arguments: args })).content as {
          text: string;
        }[]
      ).map((part) => part.text);
    const [made, lacks, ...rest] = await call("add_text", {
      text: "Łukasz",
      x: 10,
      y: 10,
    });
    const { id } = JSON.parse(made ?? "") as { id: string };
    assert.equal(
      (history.document.objects[id] as { text: string }).text,
      "Łukasz",
    );
    assert.equal(
      lacks,
      "The font Inter has no Ł and draws an empty box instead, which the machine makes too. Another font may have it. list_fonts names the others; where none has it, tell the user.",
    );
    assert.deepEqual(rest, []);
    assert.equal(
      (await call("update_object", { id, text: "Lukas" })).length,
      1,
    );
    assert.equal((await call("get_document", {})).length, 1);
  });
});
