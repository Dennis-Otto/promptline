import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readPictureText } from "../src/main/mcp/picture-tools.ts";
import { REFUSED } from "../src/main/mcp/run-tools.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  languagesOf,
  NO_READER,
  readTextIn,
  withItsWorker,
} from "../src/renderer/read-text.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import type { DepthLook } from "../src/shared/depth-look.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Picture,
  type Text,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { boundsOf, outlinesOfData } from "../src/shared/document/region.ts";
import {
  canvasBoxOf,
  linesOfBlocks,
  placedLine,
  type ReadText,
  readTextOf,
  SURE_ENOUGH,
  textOfLines,
} from "../src/shared/document/text-read.ts";

/** A picture of 100 × 50 mm whose transform is given. */
const pictureAt = (transform: Picture["transform"]): Picture => ({
  id: "photo",
  kind: "image",
  name: "Schild",
  transform,
  style: { fill: null, stroke: null, strokeWidth: 0 },
  process: null,
  width: 100,
  height: 50,
  src: "data:image/png;base64,schild",
});

describe("the text that the page sends", () => {
  const line = {
    text: "Hallo",
    confidence: 91,
    box: { x: 0.1, y: 0.2, width: 0.5, height: 0.1 },
  };

  it("is taken with its lines, and refused where a line or the list is wrong", () => {
    assert.deepEqual(readTextOf({ lines: [line] }), { lines: [line] });
    assert.deepEqual(readTextOf({ lines: [] }), { lines: [] });
    assert.equal(readTextOf(null), null);
    assert.equal(readTextOf({ lines: "Hallo" }), null);
    assert.equal(readTextOf({ lines: [null] }), null);
    assert.equal(readTextOf({ lines: [{ ...line, text: 3 }] }), null);
    assert.equal(readTextOf({ lines: [{ ...line, confidence: "91" }] }), null);
    assert.equal(readTextOf({ lines: [{ ...line, confidence: -1 }] }), null);
    assert.equal(readTextOf({ lines: [{ ...line, confidence: 101 }] }), null);
    assert.equal(readTextOf({ lines: [{ ...line, box: null }] }), null);
    for (const key of ["x", "y", "width", "height"]) {
      assert.equal(
        readTextOf({ lines: [{ ...line, box: { ...line.box, [key]: 2 } }] }),
        null,
      );
    }
  });

  it("has its lines one under the other as its text", () => {
    assert.equal(
      textOfLines({ lines: [line, { ...line, text: "Welt" }] }),
      "Hallo\nWelt",
    );
  });
});

describe("the worker of Tesseract.js", () => {
  /** A worker that knows what it was started with. */
  class Started {
    readonly given: readonly unknown[];
    constructor(...given: unknown[]) {
      this.given = given;
    }
  }

  it("is known as soon as it starts, also where it never gets ready", () => {
    const scope = { Worker: Started };
    const { made, worker } = withItsWorker(scope, () => {
      new scope.Worker("worker.min.js");
      return "not ready";
    });
    assert.equal(made, "not ready");
    assert.ok(worker instanceof Started);
    assert.deepEqual(worker.given, ["worker.min.js"]);
    // The window starts its own workers as before, and none is one that starts nothing.
    assert.equal(scope.Worker, Started);
    assert.equal(withItsWorker(scope, () => 1).worker, null);
    assert.throws(
      () =>
        withItsWorker(scope, () => {
          throw new Error("no script");
        }),
      /no script/,
    );
    assert.equal(scope.Worker, Started);
  });
});

describe("the lines of Tesseract's blocks", () => {
  it("are each line with its words on one line, how sure it is, and its box as shares", () => {
    const blocks = [
      {
        paragraphs: [
          {
            lines: [
              {
                text: "  Tür  zu\n",
                confidence: 87.4,
                bbox: { x0: 10, y0: 20, x1: 110, y1: 40 },
              },
              // No letter or digit, no box, or no text: left out.
              {
                text: "— ·",
                confidence: 30,
                bbox: { x0: 0, y0: 0, x1: 1, y1: 1 },
              },
              { text: "Ohne Kasten", confidence: 90 },
              {
                text: "Halber Kasten",
                bbox: { x0: 1, y0: 2, x1: Number.NaN, y1: 3 },
              },
              { confidence: 90, bbox: { x0: 0, y0: 0, x1: 1, y1: 1 } },
              null,
              // Beyond the picture, and without how sure: kept in it, and 0.
              { text: "42", bbox: { x0: -5, y0: 90, x1: 250, y1: 120 } },
            ],
          },
          { lines: "keine" },
        ],
      },
      { paragraphs: null },
      null,
    ];
    assert.deepEqual(linesOfBlocks(blocks, 200, 100), [
      {
        text: "Tür zu",
        confidence: 87,
        box: { x: 0.05, y: 0.2, width: 0.5, height: 0.2 },
      },
      {
        text: "42",
        confidence: 0,
        box: { x: 0, y: 0.9, width: 1, height: 0.09999999999999998 },
      },
    ]);
    assert.deepEqual(linesOfBlocks(null, 200, 100), []);
  });
});

describe("a line in its place", () => {
  /** A box drawn as the outline of a text: its width by the letters, its height by the size. */
  const outline = (text: string, fontSize: number) =>
    text === ""
      ? null
      : `M 0 ${fontSize * 0.2} L ${text.length * fontSize * 0.5} ${fontSize * 0.2} L ${text.length * fontSize * 0.5} ${fontSize} L 0 ${fontSize} Z`;
  const line = {
    text: "ABCD",
    confidence: 90,
    box: { x: 0.1, y: 0.2, width: 0.5, height: 0.2 },
  };

  it("has its box in mm on the canvas, around the corners as the picture lies", () => {
    assert.deepEqual(canvasBoxOf(pictureAt([1, 0, 0, 1, 5, 7]), line.box), {
      x: 15,
      y: 17,
      width: 50,
      height: 10,
    });
    // A picture turned a quarter: its width goes down the canvas.
    assert.deepEqual(canvasBoxOf(pictureAt([0, 1, -1, 0, 0, 0]), line.box), {
      x: -20,
      y: 10,
      width: 10,
      height: 50,
    });
  });

  it("fills the line's box with its letters, from its left side and in its middle", () => {
    const picture = pictureAt([1, 0, 0, 1, 5, 7]);
    const placed = placedLine(picture, line, outline) as NonNullable<
      ReturnType<typeof placedLine>
    >;
    assert.equal(placed.text, "ABCD");
    // The box is 50 × 10 mm; the letters of a size of 10 are 20 × 8, so 12.5 is the
    // size that fills the height first: 25 × 10 mm.
    assert.equal(placed.fontSize, 12.5);
    const drawn = outlinesOfData(placed.d, placed.transform);
    assert.deepEqual(boundsOf(drawn.loops), {
      x: 15,
      y: 17,
      width: 25,
      height: 10,
    });
    // A long line fills the width first, and sits in the middle of the height.
    const wide = placedLine(
      picture,
      { ...line, text: "ABCDEFGHIJKL" },
      outline,
    ) as NonNullable<ReturnType<typeof placedLine>>;
    const box = boundsOf(outlinesOfData(wide.d, wide.transform).loops);
    assert.ok(Math.abs((box?.x as number) - 15) < 1e-9);
    // The size of font is rounded to a thousandth of a mm, so the letters miss by as little.
    assert.ok(Math.abs((box?.width as number) - 50) < 0.01);
    assert.ok(
      Math.abs((box?.y as number) + (box?.height as number) / 2 - 22) < 1e-9,
    );
  });

  it("is none where the font draws no letter of it, or nothing with a size", () => {
    const picture = pictureAt([1, 0, 0, 1, 0, 0]);
    assert.equal(placedLine(picture, { ...line, text: "" }, outline), null);
    assert.equal(
      placedLine(picture, line, () => "M 0 0 L 0 5"),
      null,
    );
    assert.equal(
      placedLine(picture, line, () => "M 0 0 L 5 0"),
      null,
    );
  });
});

describe("the text of a picture read by Tesseract in the window", () => {
  it("takes the folder of the language data that the main process sent, or why they didn't come", () => {
    assert.deepEqual(
      languagesOf({
        deu: "app://bundle/models/tesseract-1/deu.traineddata.gz",
        eng: "app://bundle/models/tesseract-1/eng.traineddata.gz",
      }),
      { folder: "app://bundle/models/tesseract-1" },
    );
    assert.deepEqual(languagesOf({ why: "offline" }), { why: "offline" });
    assert.deepEqual(languagesOf(null), {
      why: "the main process gave no language data of Tesseract",
    });
  });

  /** A page whose language data and Tesseract answer as given, with the looks of its bar. */
  const page = (
    languages: { folder: string } | { why: string },
    recognize: (
      src: string,
      folder: string,
    ) => Promise<never> | Promise<object>,
  ) => {
    const looks: DepthLook[] = [];
    return {
      looks,
      page: {
        languages: async () => languages,
        recognize: recognize as never,
        shown: (look: DepthLook) => looks.push(look),
      },
    };
  };

  it("reads its lines, as the bar shows", async () => {
    const asked: string[] = [];
    const { looks, page: here } = page(
      { folder: "app://bundle/t" },
      async (src, folder) => {
        asked.push(src, folder);
        return {
          blocks: [
            {
              paragraphs: [
                {
                  lines: [
                    {
                      text: "Hallo",
                      confidence: 95,
                      bbox: { x0: 0, y0: 0, x1: 50, y1: 10 },
                    },
                  ],
                },
              ],
            },
          ],
          width: 100,
          height: 20,
        };
      },
    );
    assert.deepEqual(await readTextIn("data:image/png;base64,x", here), {
      lines: [
        {
          text: "Hallo",
          confidence: 95,
          box: { x: 0, y: 0, width: 0.5, height: 0.5 },
        },
      ],
    });
    assert.deepEqual(asked, ["data:image/png;base64,x", "app://bundle/t"]);
    assert.deepEqual(looks, [
      { kind: "text" },
      { kind: "text-done", lines: 1 },
    ]);
  });

  it("says why where the language data didn't come, or Tesseract couldn't read", async () => {
    const away = page({ why: "offline" }, async () => ({}));
    assert.equal(await readTextIn("x", away.page), `${NO_READER}: offline`);
    assert.deepEqual(away.looks, [
      { kind: "text-failed", why: `${NO_READER}: offline` },
    ]);
    const broken = page({ folder: "f" }, async () => {
      throw new Error("out of memory");
    });
    assert.equal(
      await readTextIn("x", broken.page),
      "Tesseract couldn't read the picture: out of memory",
    );
    assert.deepEqual(broken.looks.at(-1), {
      kind: "text-failed",
      why: "Tesseract couldn't read the picture: out of memory",
    });
    const silent = page({ folder: "f" }, async () => {
      throw new Error("");
    });
    assert.equal(
      await readTextIn("x", silent.page),
      "Tesseract couldn't read the picture: it said not why",
    );
  });
});

describe("read_text", () => {
  const tool = TOOLS.find((each) => each.name === "read_text");
  const document = applyAll(createDocument({ width: 200, height: 200 }), [
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: pictureAt([1, 0, 0, 1, 10, 20]),
    },
    {
      type: "add-object",
      layer: "layer-1",
      index: 1,
      object: {
        id: "line",
        kind: "path",
        name: "Strich",
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        d: "M0 0 L10 0",
      },
    },
  ] as never).document;
  const read: ReadText = {
    lines: [
      {
        text: "EINGANG",
        confidence: 93,
        box: { x: 0.1, y: 0.1, width: 0.8, height: 0.3 },
      },
      {
        text: "unklar",
        confidence: SURE_ENOUGH - 1,
        box: { x: 0.1, y: 0.6, width: 0.4, height: 0.2 },
      },
      {
        text: "   ",
        confidence: 99,
        box: { x: 0.1, y: 0.8, width: 0.4, height: 0.1 },
      },
    ],
  };
  /** A workspace whose window reads the text given, and the steps that it commits. */
  const space = (
    text: ReadText | null = read,
    start = document,
  ): Workspace & { readonly asked: string[] } => {
    const asked: string[] = [];
    return {
      asked,
      history: new History(start),
      client: "Test agent",
      changed: () => {},
      ...(text
        ? {
            readText: async (src: string) => {
              asked.push(src);
              return text;
            },
          }
        : {}),
    };
  };

  it("reads the lines of a picture with their boxes in mm, and changes nothing", async () => {
    const workspace = space();
    const result = (await tool?.run(workspace, { id: "Schild" })) as {
      text: string;
      lines: { box: object }[];
    };
    assert.deepEqual(workspace.asked, ["data:image/png;base64,schild"]);
    assert.equal(result.text, "EINGANG\nunklar\n   ");
    assert.deepEqual(result.lines[0], {
      text: "EINGANG",
      confidence: 93,
      box: { x: 20, y: 25, width: 80, height: 15 },
    });
    assert.equal(workspace.history.steps.length, 0);
    assert.equal(REFUSED.read_text?.includes("on its own"), true);
  });

  it("writes each line that it is sure of as a text in its place, right above the picture, as one step", async () => {
    const workspace = space();
    const result = (await tool?.run(workspace, {
      id: "photo",
      place: true,
    })) as { texts: string[] };
    assert.deepEqual(result.texts, ["text-1"]);
    const after = workspace.history.document;
    assert.deepEqual(after.layers[0]?.objects, ["photo", "text-1", "line"]);
    const text = after.objects["text-1"] as Text;
    assert.equal(text.text, "EINGANG");
    assert.equal(text.fontFamily, "Inter");
    assert.deepEqual(text.style, {
      fill: "#000000",
      stroke: null,
      strokeWidth: 0,
    });
    // The letters fill the line's box, 80 × 15 mm from (20, 25), without leaving it.
    const box = boundsOf(
      outlinesOfData(text.d as string, text.transform, true).loops,
    );
    assert.ok(Math.abs((box?.x as number) - 20) < 0.01);
    assert.ok((box?.y as number) >= 25 - 0.01);
    assert.ok((box?.width as number) <= 80.01);
    assert.ok((box?.height as number) <= 15.01);
    assert.ok(
      Math.abs((box?.width as number) - 80) < 0.01 ||
        Math.abs((box?.height as number) - 15) < 0.01,
    );
    const step = workspace.history.steps.at(-1);
    assert.equal(step?.label, "Write the text of Schild");
    assert.deepEqual(step?.author, { kind: "agent", client: "Test agent" });
    assert.equal(
      stepLabel("Write the text of Schild", "de"),
      "Text von Schild schreiben",
    );
  });

  it("writes in a single-line font as lines, and as a step of the user from the menu", async () => {
    const workspace = space({
      lines: [
        read.lines[0] as ReadText["lines"][number],
        { ...(read.lines[0] as ReadText["lines"][number]), text: "ZWEI" },
      ],
    });
    const result = await readPictureText(
      workspace,
      { id: "photo", place: true, fontFamily: "Hershey Sans" },
      { kind: "user" },
    );
    assert.deepEqual(result.texts, ["text-1", "text-2"]);
    const after = workspace.history.document;
    assert.deepEqual(after.layers[0]?.objects, [
      "photo",
      "text-1",
      "text-2",
      "line",
    ]);
    assert.equal((after.objects["text-2"] as Text).style.fill, null);
    assert.equal((after.objects["text-2"] as Text).style.stroke, "#000000");
    assert.deepEqual(workspace.history.steps.at(-1)?.author, { kind: "user" });
  });

  it("writes nothing, and says why, where it is sure of no line", async () => {
    const workspace = space({
      lines: [read.lines[1] as ReadText["lines"][number]],
    });
    const result = (await tool?.run(workspace, {
      id: "photo",
      place: true,
    })) as {
      texts: string[];
      why: string;
    };
    assert.deepEqual(result.texts, []);
    assert.match(result.why, /sure of none/);
    assert.equal(workspace.history.steps.length, 0);
  });

  it("refuses what isn't a picture, a client that reads no text, and a picture gone while it read", async () => {
    await assert.rejects(
      async () => tool?.run(space(), { id: "line" }),
      /Strich is no picture/,
    );
    await assert.rejects(
      async () => tool?.run(space(null), { id: "photo" }),
      /This client reads no text of pictures/,
    );
    const workspace = space();
    const reading = workspace.readText as (src: string) => Promise<ReadText>;
    const gone: Workspace = {
      ...workspace,
      readText: async (src) => {
        workspace.history.commit({
          label: "Remove Schild",
          author: { kind: "user" },
          operations: [{ type: "remove-object", id: "photo" }],
        });
        return reading(src);
      },
    };
    await assert.rejects(
      async () => tool?.run(gone, { id: "photo", place: true }),
      /Schild went while its text was read/,
    );
  });
});
