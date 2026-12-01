import assert from "node:assert/strict";
import { describe, it } from "node:test";
import jsQRModule from "jsqr";
import { TOOLS, type Workspace } from "../src/main/mcp/tools.ts";
import { History } from "../src/shared/document/history.ts";
import { DocumentError } from "../src/shared/document/model.ts";
import {
  MAX_QR_TEXT,
  qrModules,
  qrPathData,
} from "../src/shared/document/qr.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** jsQR, which its types give as a module, though it loads as the function. */
const jsQR = jsQRModule as unknown as (
  data: Uint8ClampedArray,
  width: number,
  height: number,
) => { data: string } | null;

/**
 * What a camera reads off the path data of a code: its rectangles painted black onto
 * white at four pixels a module, with a quiet zone of four modules around them.
 */
function read(d: string, modules: number, size: number): string | null {
  const scale = 4;
  const quiet = 4 * scale;
  const width = modules * scale + 2 * quiet;
  const rgba = new Uint8ClampedArray(width * width * 4).fill(255);
  const pixels = (mm: number) => Math.round((mm / size) * modules * scale);
  for (const [, left, top, right, bottom] of d.matchAll(
    /M(\S+) (\S+) H(\S+) V(\S+) H\S+ Z/g,
  )) {
    for (let y = pixels(Number(top)); y < pixels(Number(bottom)); y += 1) {
      for (let x = pixels(Number(left)); x < pixels(Number(right)); x += 1) {
        rgba.fill(
          0,
          ((y + quiet) * width + x + quiet) * 4,
          ((y + quiet) * width + x + quiet) * 4 + 3,
        );
      }
    }
  }
  return jsQR(rgba, width, width)?.data ?? null;
}

describe("QR codes", () => {
  it("read back as their text from the path, umlauts and emoji too, at each level", () => {
    for (const [text, level] of [
      ["https://example.com/Gruß", "M"],
      ["Hallo Ü€ 😀", "L"],
      ["PROMPTLINE 0123", "Q"],
      ["x", "H"],
    ] as const) {
      const modules = qrModules(text, level);
      assert.ok(modules);
      const d = qrPathData(modules, 25);
      assert.equal(read(d, modules.length, 25), text);
    }
  });

  it("take a run of dark modules in a row as one rectangle, in mm", () => {
    assert.equal(
      qrPathData(
        [
          [true, true, false],
          [false, true, true],
          [true, false, true],
        ],
        3,
      ),
      "M0 0 H2 V1 H0 Z M1 1 H3 V2 H1 Z M0 2 H1 V3 H0 Z M2 2 H3 V3 H2 Z",
    );
  });

  it("refuse an empty text, and one too long for the largest code", () => {
    assert.equal(qrModules(""), null);
    assert.equal(qrModules("x".repeat(MAX_QR_TEXT + 1)), null);
    // Within the limit of characters, but too much for the largest code at level H.
    assert.equal(qrModules("ü".repeat(MAX_QR_TEXT), "H"), null);
  });

  it("come from the chat, as one step of the agent", () => {
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "add_qr_code");
    assert.ok(tool);
    const made = tool.run(space, {
      text: "https://example.com",
      x: 10,
      y: 20,
      name: "Link",
    } as never) as { id: string; modules: number };
    const path = space.history.document.objects[made.id];
    assert.ok(path?.kind === "path");
    assert.equal(path.name, "Link");
    assert.deepEqual(path.transform, [1, 0, 0, 1, 10, 20]);
    assert.equal(read(path.d, made.modules, 30), "https://example.com");
    const unnamed = tool.run(space, {
      text: "x",
      x: 0,
      y: 0,
      size: 10,
      level: "H",
      layer: "engrave",
    } as never) as { id: string };
    assert.equal(space.history.document.objects[unnamed.id]?.name, "QR code");
    assert.throws(
      () =>
        tool.run(space, {
          text: "ü".repeat(MAX_QR_TEXT),
          x: 0,
          y: 0,
          level: "H",
        } as never),
      DocumentError,
    );
  });
});
