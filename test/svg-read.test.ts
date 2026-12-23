import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { attachedFiles } from "../src/main/attached.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument } from "../src/shared/document/model.ts";
import {
  LISTED,
  SVG_PART,
  svgReading,
} from "../src/shared/document/svg-read.ts";

/** A part of a box drawn to measure: a wall of 120 by 80 mm with a slot, its name engraved. */
const wall = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="0 0 200 100" width="200mm" height="100mm">
  <g inkscape:label="Schneiden">
    <path d="M10 10 H130 V90 H10 Z" fill="none" stroke="#ff0000"/>
    <rect data-name="Schlitz" x="60" y="40" width="20" height="4" fill="none" stroke="#ff0000"/>
  </g>
  <g data-name="Gravur"><text x="20" y="30">Vorder<tspan>wand</tspan> &amp; Deckel</text></g>
  <g id="Bild"><image href="photo.png" width="10" height="10"/></g>
  <g><circle cx="150" cy="50" r="5" fill="#000000"/></g>
  <text x="0" y="0">   </text>
</svg>`;

describe("what an SVG file holds, for an agent that builds on it", () => {
  it("is its size, the box of what it draws, its elements, colours, groups, texts and what import_svg leaves out", () => {
    const read = svgReading("Vorderwand.svg", wall);
    assert.equal(read.file, "Vorderwand.svg");
    assert.equal(read.characters, wall.length);
    assert.deepEqual(read.size, { width: 200, height: 100 });
    assert.equal(read.viewBox, "0 0 200 100");
    assert.deepEqual(read.drawing, { x: 10, y: 10, width: 145, height: 80 });
    assert.deepEqual(read.elements, {
      svg: 1,
      g: 4,
      path: 1,
      rect: 1,
      text: 2,
      tspan: 1,
      image: 1,
      circle: 1,
    });
    assert.deepEqual(read.colours, {
      stroke: { "#ff0000": 2 },
      fill: { "#000000": 1 },
    });
    assert.deepEqual(read.groups, ["Schneiden", "Gravur", "Bild"]);
    assert.deepEqual(read.texts, ["Vorder wand & Deckel"]);
    assert.deepEqual([...read.leftOut].sort(), ["image", "text"]);
    assert.equal(read.problem, null);
    // All of its markup in one part, as it is short.
    assert.deepEqual(
      { markup: read.markup, from: read.from, next: read.next },
      { markup: wall, from: 0, next: null },
    );
  });

  it("gives long markup in parts, all of it, from where the part before ended", () => {
    const long = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0${" L1 1".repeat(20_000)}" stroke="#000"/></svg>`;
    assert.ok(long.length > 2 * SVG_PART);
    let whole = "";
    let from: number | null = 0;
    const starts: number[] = [];
    while (from !== null) {
      const part = svgReading("Long.svg", long, from);
      assert.ok(part.markup.length <= SVG_PART);
      starts.push(part.from);
      whole += part.markup;
      from = part.next;
    }
    assert.equal(whole, long);
    assert.deepEqual(starts, [0, SVG_PART, 2 * SVG_PART]);
    // Without width and height, the viewBox gives its size in px; no group, no text.
    const first = svgReading("Long.svg", long);
    assert.equal(first.next, SVG_PART);
    assert.deepEqual(first.groups, []);
    assert.deepEqual(first.texts, []);
    assert.throws(
      () => svgReading("Long.svg", long, long.length + 1),
      /Long\.svg has \d+ characters; a part from \d+ starts past its end\./,
    );
    assert.equal(svgReading("Long.svg", long, long.length).markup, "");
  });

  it("names at most LISTED groups and texts", () => {
    const many = `<svg xmlns="http://www.w3.org/2000/svg">${Array.from(
      { length: LISTED + 5 },
      (_, n) => `<g id="g${n}"><text>T${n}</text></g>`,
    ).join("")}</svg>`;
    const read = svgReading("Many.svg", many);
    assert.equal(read.groups.length, LISTED);
    assert.equal(read.texts.length, LISTED);
    // Neither a size nor a viewBox, and nothing that import_svg draws.
    assert.equal(read.size, null);
    assert.equal(read.viewBox, null);
    assert.equal(read.drawing, null);
  });

  it("says why import_svg can't place markup that it can't take, and shows it all the same", () => {
    const read = svgReading("Notes.svg", "<html><p>no drawing</p></html>");
    assert.equal(read.problem, "The file has no <svg> element.");
    assert.deepEqual(
      {
        size: read.size,
        viewBox: read.viewBox,
        drawing: read.drawing,
        colours: read.colours,
        leftOut: read.leftOut,
      },
      {
        size: null,
        viewBox: null,
        drawing: null,
        colours: { stroke: {}, fill: {} },
        leftOut: [],
      },
    );
    assert.deepEqual(read.elements, { html: 1, p: 1 });
    assert.equal(read.markup, "<html><p>no drawing</p></html>");
  });
});

describe("the chat tool read_svg", () => {
  const sent = "/chat/2/Vorderwand.svg";
  const space = (reader = true): Workspace => {
    const byPath = new Map([
      [path.resolve(sent), new TextEncoder().encode(wall)],
    ]);
    const attached = attachedFiles((file) => byPath.get(file) as Uint8Array);
    attached.add(sent);
    return {
      history: new History(createDocument({ width: 100, height: 100 })),
      client: "Claude Code",
      changed: () => {},
      attachment: reader ? attached.read : undefined,
    };
  };
  const tool = TOOLS.find((each) => each.name === "read_svg");

  it("reads a file of the chat, in parts, and changes nothing", async () => {
    assert.ok(tool);
    assert.equal(tool.readOnly, true);
    const workspace = space();
    const before = workspace.history.document;
    const read = (await tool.run(workspace, { file: sent } as never)) as {
      file: string;
      size: { width: number };
      next: number | null;
    };
    assert.equal(read.file, "Vorderwand.svg");
    assert.equal(read.size.width, 200);
    assert.equal(read.next, null);
    assert.equal(workspace.history.document, before);
    const later = (await tool.run(workspace, {
      file: sent,
      from: 10,
    } as never)) as { markup: string };
    assert.equal(later.markup, wall.slice(10));
  });

  it("refuses a part past its end, a file that the chat didn't send, and a client without files", async () => {
    assert.ok(tool);
    await assert.rejects(
      async () => tool.run(space(), { file: sent, from: 99_999 } as never),
      /Vorderwand\.svg has \d+ characters; a part from 99999 starts past its end\./,
    );
    await assert.rejects(
      async () =>
        tool.run(space(), { file: "C:/Users/someone/secret.svg" } as never),
      /Only a file sent with a message of the chat/,
    );
    await assert.rejects(
      async () => tool.run(space(false), { file: sent } as never),
      /This client can place no files/,
    );
  });
});
