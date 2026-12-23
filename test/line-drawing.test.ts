import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { REFUSED } from "../src/main/mcp/run-tools.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { History } from "../src/shared/document/history.ts";
import { linesEdit } from "../src/shared/document/image.ts";
import {
  LINES_LONGEST,
  linesInput,
  linesPixels,
  linesSize,
} from "../src/shared/document/lines.ts";
import { createDocument, type Picture } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import type { GeometryRequest } from "../src/shared/geometry-request.ts";

/** A picture of two pixels across: the first as given, the second clear. */
const twoPixels = (first: readonly number[]) => ({
  width: 2,
  height: 1,
  rgba: Uint8Array.of(...first, 0, 0, 0, 0),
});

describe("the picture as the model of line drawings takes it", () => {
  it("keeps a small picture's size, and makes a large one no larger than its longest side", () => {
    assert.deepEqual(linesSize(300, 200), { width: 300, height: 200 });
    assert.deepEqual(linesSize(4000, 1000), {
      width: LINES_LONGEST,
      height: 256,
    });
    assert.deepEqual(linesSize(10, 50_000), { width: 1, height: 1024 });
  });

  it("puts a clear pixel on white, in planes of RGB from 0 to 1, a multiple of eight each way", () => {
    const { input, width, height } = linesInput(twoPixels([255, 0, 0, 255]));
    // Two pixels make the smallest picture the model takes, eight by eight.
    assert.deepEqual([width, height], [8, 8]);
    assert.equal(input.length, 3 * 8 * 8);
    // Red at the left, white where the picture was clear.
    assert.ok((input[0] as number) > 0.99);
    assert.ok((input[64] as number) < 0.01);
    assert.ok((input[7] as number) > 0.99);
    assert.ok((input[64 + 7] as number) > 0.99);
    const wide = linesInput({
      width: 21,
      height: 13,
      rgba: new Uint8Array(21 * 13 * 4).fill(255),
    });
    assert.deepEqual([wide.width, wide.height], [24, 16]);
  });

  it("gives the lines back in grey on opaque white, of the size asked for", () => {
    const lines = Float32Array.of(0, 1, 2, -1);
    const pixels = linesPixels(lines, 4, 1, 4, 1);
    assert.deepEqual(
      [...pixels.rgba],
      [0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255, 0, 0, 0, 255],
    );
    const larger = linesPixels(Float32Array.of(1, 1, 1, 1), 2, 2, 3, 5);
    assert.deepEqual([larger.width, larger.height], [3, 5]);
    assert.ok(larger.rgba.every((value) => value === 255));
  });
});

describe("a picture drawn as lines", () => {
  const document = applyAll(createDocument({ width: 100, height: 100 }), [
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "photo",
        kind: "image",
        name: "Muster",
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: 10,
        height: 10,
        src: "data:image/png;base64,old",
      },
    },
    {
      type: "add-object",
      layer: "layer-1",
      index: 1,
      object: {
        id: "line",
        kind: "path",
        name: "Probe",
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        d: "M0 0 L10 0",
      },
    },
  ] as never).document;

  it("is one step in the picture's place, named in the user's language", () => {
    assert.deepEqual(
      linesEdit(document, "photo", "data:image/png;base64,lines", null),
      {
        label: "Draw Muster as lines",
        operations: [
          {
            type: "update-object",
            id: "photo",
            patch: {
              src: "data:image/png;base64,lines",
              original: undefined,
              raster: undefined,
            },
          },
        ],
      },
    );
    assert.equal(linesEdit(document, "line", "data:,", null), null);
    assert.equal(
      stepLabel("Draw Muster as lines", "de"),
      "Muster als Strichzeichnung zeichnen",
    );
  });

  it("is what draw_as_lines asks the window for, on its own and not in run_tools", async () => {
    const asked: GeometryRequest[] = [];
    let answer: unknown = linesEdit(
      document,
      "photo",
      "data:image/png;base64,lines",
      null,
    );
    const space: Workspace = {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
      geometry: async (request) => {
        asked.push(request);
        return answer as never;
      },
    };
    const tool = TOOLS.find((each) => each.name === "draw_as_lines");
    assert.ok(tool);
    assert.match(tool.description, /here on the computer.*\(17 MB\)/);
    const call = (input: object) =>
      tool.run(space, input as never) as Promise<unknown>;
    assert.deepEqual(await call({ id: "Muster" }), { id: "photo" });
    assert.deepEqual(asked, [{ kind: "lines", ids: ["photo"] }]);
    assert.equal(
      (space.history.document.objects.photo as Picture).src,
      "data:image/png;base64,lines",
    );
    assert.equal(space.history.steps.at(-1)?.label, "Draw Muster as lines");
    await assert.rejects(
      call({ id: "line" }),
      /Probe is no picture; only a picture is drawn as lines/,
    );
    answer = null;
    await assert.rejects(
      call({ id: "photo" }),
      /Muster couldn't be read, so it wasn't drawn as lines/,
    );
    answer = { unavailable: "The model of line drawings didn't come: offline" };
    await assert.rejects(
      call({ id: "photo" }),
      /The model of line drawings didn't come: offline/,
    );
    assert.match(REFUSED.draw_as_lines ?? "", /call it on its own/);
  });
});
