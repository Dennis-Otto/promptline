import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MAX_PICTURE } from "../src/main/mcp/picture-help.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  plateCorner,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  layersPdf,
  lockedPdf,
  pagesPdf,
  picturePdf,
  ref,
  sizedPdf,
  textPdf,
  twoPagesPdf,
} from "./pdf-fixtures.ts";

interface Placed {
  pages: number;
  placed: {
    page: number;
    plate: number;
    scale: number;
    box: { x: number; y: number; width: number; height: number } | null;
  }[];
  layers: { id: string; name: string; color: string | null; objects: number }[];
  paths: number;
  pictures: number;
  textWithoutOutlines: {
    page: number;
    text: string;
    x: number;
    y: number;
    size: number;
  }[];
  changed: string[];
  beyondClips: number;
  pagesLeft: number[];
}

/** A tool with the files of the chat by their paths, on a document, the window showing a plate. */
function tools(
  files: Record<string, Uint8Array>,
  start: Document = createDocument({ width: 300, height: 200 }),
  options: { chat?: boolean; shown?: number } = {},
) {
  const space: Workspace = {
    history: new History(start),
    client: "Claude Code",
    changed: () => {},
    shownPlate: () => options.shown ?? 0,
    attachment:
      options.chat === false
        ? undefined
        : (file) => {
            const bytes = files[file];
            if (!bytes) {
              throw new DocumentError(`${file} is no file of the chat.`);
            }
            return bytes;
          },
  };
  const run = async (name: string, args: Record<string, unknown>) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return tool.run(space, args as never);
  };
  return {
    space,
    run,
    place: async (args: Record<string, unknown>) =>
      (await run("import_pdf", args)) as Placed,
  };
}

describe("the tool import_pdf", () => {
  it("places a PDF of the chat true to size, on a layer of its colour, as one step of the agent", async () => {
    const { space, place } = tools({ "/chat/1/Sign.pdf": sizedPdf() });
    const placed = await place({ file: "/chat/1/Sign.pdf" });
    assert.deepEqual(placed, {
      pages: 1,
      placed: [
        {
          page: 1,
          plate: 1,
          scale: 1,
          box: { x: 10, y: 10, width: 100, height: 50 },
        },
      ],
      layers: [{ id: "layer-2", name: "Sign", color: "#ff0000", objects: 1 }],
      paths: 1,
      pictures: 0,
      textWithoutOutlines: [],
      changed: [],
      beyondClips: 0,
      pagesLeft: [],
    });
    const rect = space.history.document.objects["rect-1"];
    assert.ok(rect?.kind === "rect");
    assert.deepEqual([rect.width, rect.height], [100, 50]);
    assert.equal(space.history.steps.at(-1)?.label, "Import Sign");
    assert.deepEqual(space.history.steps.at(-1)?.author, {
      kind: "agent",
      client: "Claude Code",
    });
  });

  it("places pictures, sizes and moves what each page draws, and puts all onto a layer given", async () => {
    const { space, place } = tools({ "/chat/P.pdf": picturePdf() });
    const sized = await place({ file: "/chat/P.pdf", size: 45, x: 5, y: 6 });
    assert.equal(sized.pictures, 4);
    assert.equal(sized.paths, 0);
    assert.deepEqual(
      sized.layers.map((each) => [each.name, each.color]),
      [["P pictures", null]],
    );
    assert.deepEqual(sized.placed[0]?.box, {
      x: 5,
      y: 6,
      width: 45,
      height: 45,
    });
    const wide = await place({
      file: "/chat/P.pdf",
      width: 160,
      layer: "Layer 1",
    });
    assert.equal(wide.placed[0]?.scale, 2);
    assert.deepEqual(wide.layers, [
      { id: "layer-1", name: "Layer 1", color: null, objects: 4 },
    ]);
    const tall = await place({ file: "/chat/P.pdf", height: 40 });
    assert.equal(tall.placed[0]?.scale, 0.5);
    assert.equal(space.history.document.layers.length, 3);
  });

  it("places further pages onto new plates from the plate shown, or the pages asked for", async () => {
    const start = applyAll(createDocument({ width: 300, height: 200 }), [
      { type: "set-plates", plates: 2 },
    ]).document;
    const { space, place } = tools({ "/chat/Two.pdf": twoPagesPdf() }, start, {
      shown: 1,
    });
    const both = await place({ file: "/chat/Two.pdf", own_size: true });
    assert.deepEqual(
      both.placed.map((each) => [each.page, each.plate]),
      [
        [1, 2],
        [2, 3],
      ],
    );
    assert.equal(space.history.document.plates, 3);
    const [x, y] = plateCorner(start.artboard, 2);
    assert.equal(both.placed[1]?.box?.x, x + 15);
    assert.equal(both.placed[1]?.box?.y, y + 15);
    const second = await place({ file: "/chat/Two.pdf", pages: [2] });
    assert.deepEqual(
      second.placed.map((each) => [each.page, each.plate]),
      [[2, 2]],
    );
    assert.deepEqual(second.pagesLeft, []);
  });

  it("reports text without outlines, what it changed, and the pages that stayed out", async () => {
    const { place } = tools({
      "/chat/Text.pdf": textPdf(),
      "/chat/Many.pdf": pagesPdf(
        Array.from({ length: 52 }, (_, at) => ({
          width: 20,
          height: 20,
          content: at === 0 ? "[2 2] 0 d 0 0 m 10 10 l S" : "0 0 m 10 10 l S",
        })),
      ),
    });
    const text = await place({ file: "/chat/Text.pdf" });
    assert.deepEqual(text.textWithoutOutlines, [
      { page: 1, text: "Hello", x: 10, y: 40, size: 4.23 },
    ]);
    assert.equal(text.layers[0]?.name, "Text");
    const many = await place({ file: "/chat/Many.pdf" });
    assert.equal(many.pages, 52);
    assert.equal(many.placed.length, 50);
    assert.deepEqual(many.pagesLeft, [51, 52]);
    assert.deepEqual(many.changed, [
      "dashed lines, drawn solid, on a layer of their own where the call names none: mostly folds to score, not cuts",
    ]);
  });

  it("leaves the text of a page that no plate takes out of its report", async () => {
    const start = applyAll(createDocument(), [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "rect-1",
          kind: "rect",
          name: "A",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          width: 1,
          height: 1,
          cornerRadius: 0,
          variant: "A",
        },
      },
    ]).document;
    const pdf = pagesPdf(
      [
        { width: 20, height: 20, content: "0 0 m 10 10 l S" },
        {
          width: 20,
          height: 20,
          content: "BT /F1 10 Tf 1 1 Td (Late) Tj ET",
          resources: `/Font << /F1 ${ref(0)} >>`,
        },
      ],
      ["<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"],
    );
    const placed = await tools({ "/chat/V.pdf": pdf }, start).place({
      file: "/chat/V.pdf",
    });
    assert.deepEqual(placed.pagesLeft, [2]);
    assert.deepEqual(placed.textWithoutOutlines, []);
  });

  it("refuses what it can't place, and says why", async () => {
    const locked = applyAll(createDocument(), [
      { type: "update-layer", id: "layer-1", patch: { locked: true } },
    ]).document;
    const { place } = tools(
      {
        "/chat/A.pdf": sizedPdf(),
        "/chat/Old.ai": new TextEncoder().encode("%!PS-Adobe-3.0"),
        "/chat/Drawing.svg": new TextEncoder().encode("<svg/>"),
        "/chat/Locked.pdf": lockedPdf(),
        "/chat/Line.pdf": pagesPdf([
          { width: 20, height: 20, content: "0 10 m 20 10 l S" },
        ]),
        "/chat/Huge.pdf": new Uint8Array(MAX_PICTURE + 1),
      },
      locked,
    );
    const refused: [Record<string, unknown>, RegExp][] = [
      [
        { file: "/chat/A.pdf", size: 10, width: 10 },
        /Give one of size, width and height/,
      ],
      [
        { file: "/chat/A.pdf", own_size: true, height: 10 },
        /Give own_size without a size/,
      ],
      [
        { file: "/chat/Old.ai" },
        /Old\.ai holds no PDF: save it in Illustrator/,
      ],
      [{ file: "/chat/Drawing.svg" }, /Drawing\.svg is no PDF\./],
      [{ file: "/chat/Huge.pdf" }, /more than 20 MB/],
      [
        { file: "/chat/A.pdf", layer: "Layer 1" },
        /The layer Layer 1 is locked/,
      ],
      [{ file: "/chat/A.pdf", layer: "Gone" }, /no layer Gone/],
      [{ file: "/chat/Locked.pdf" }, /locked by a password/],
      [{ file: "/chat/A.pdf", pages: [2] }, /no page 2/],
      [{ file: "/chat/Line.pdf", height: 10 }, /draws nothing with a height/],
    ];
    for (const [args, why] of refused) {
      await assert.rejects(place(args), (error: Error) => {
        assert.ok(error instanceof DocumentError, error.message);
        assert.match(error.message, why);
        return true;
      });
    }
    await assert.rejects(
      tools({}, createDocument(), { chat: false }).place({ file: "/x.pdf" }),
      /only the chat of Promptline sends them/,
    );
  });

  it("leaves out what a hidden layer of the PDF holds", async () => {
    const placed = await tools({ "/chat/L.pdf": layersPdf() }).place({
      file: "/chat/L.pdf",
    });
    assert.deepEqual(
      placed.layers.map((each) => each.color),
      ["#ff0000"],
    );
  });
});

describe("a PDF given to the tools of SVG files and pictures", () => {
  it("sends the agent to import_pdf", async () => {
    const { run } = tools({
      "/chat/Box.pdf": sizedPdf(),
      "/chat/Box.ai": sizedPdf(),
    });
    await assert.rejects(
      run("import_svg", { files: ["/chat/Box.pdf"], own_size: true }),
      /Box\.pdf is a PDF: place it with import_pdf/,
    );
    await assert.rejects(
      run("read_svg", { file: "/chat/Box.ai" }),
      /Box\.ai is a PDF: place it with import_pdf/,
    );
    await assert.rejects(
      run("add_picture", { file: "/chat/Box.pdf" }),
      /place a PDF as vectors with import_pdf/,
    );
  });
});
