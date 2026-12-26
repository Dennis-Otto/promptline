import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { PAGES_AT_ONCE, readPdf } from "../src/main/pdf-read.ts";
import { type Dialogs, Project } from "../src/main/project.ts";
import { inlineWork, type Work } from "../src/main/work/jobs.ts";
import { withSource } from "../src/shared/document/acknowledge.ts";
import { History } from "../src/shared/document/history.ts";
import { DEFAULT_MODULES } from "../src/shared/document/materials.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { pdfImportEdit } from "../src/shared/document/pdf-import.ts";
import { importSvg } from "../src/shared/document/svg-import.ts";
import { readXtool } from "../src/shared/document/xcs-import.ts";
import { documentXs } from "../src/shared/document/xs.ts";
import { xsImportEdit } from "../src/shared/document/xs-import.ts";
import { textOf } from "../src/shared/i18n.ts";
import { encodePng } from "../src/shared/png.ts";
import { pagesPdf, picturePdf, ref } from "./pdf-fixtures.ts";
import { tempFolder } from "./temp.ts";

const text = textOf("en");
const OTHER_TAB = text("file.otherTab");

/** An SVG of a square, of an open line and of a detail finer than the laser cuts. */
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="60mm" viewBox="0 0 60 60" fill="none" stroke="#000"><path d="M1 1 h20 v20 h-20 z"/><path d="M30 1 l20 0 l0 20"/><path d="M1 30 h20 v0.02 h-20 z"/></svg>`;

const square = (id: string, x: number): Operation => ({
  type: "add-object",
  layer: "layer-1",
  index: 0,
  object: {
    id,
    name: id,
    kind: "rect",
    transform: [1, 0, 0, 1, x, 5],
    style: DEFAULT_STYLE,
    process: null,
    width: 10,
    height: 10,
    cornerRadius: 0,
  } as DrawObject,
});

/** A drawing with a square already, whose id an import must not take. */
const drawing = (): Document =>
  applyAll(createDocument({ width: 300, height: 200 }), [square("path-1", 5)])
    .document;

/** A project of xTool Studio with a picture and a square. */
function xsFile(): Uint8Array {
  const src = `data:image/png;base64,${Buffer.from(
    encodePng({
      width: 3,
      height: 2,
      rgba: Uint8Array.from({ length: 24 }, (_, at) => (at * 37) % 256),
    }),
  ).toString("base64")}`;
  const document = applyAll(createDocument({ width: 300, height: 200 }), [
    {
      type: "update-layer",
      id: "layer-1",
      patch: { process: "engrave-raster" },
    },
    square("part", 60),
    {
      type: "add-object",
      layer: "layer-1",
      index: 1,
      object: {
        id: "fox",
        name: "Fox",
        kind: "image",
        transform: [1, 0, 0, 1, 20, 30],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: 30,
        height: 20,
        src,
      },
    },
  ]).document;
  let count = 0;
  return documentXs(
    document,
    "Fox",
    1000,
    () => {
      count += 1;
      return `id-${count}`;
    },
    DEFAULT_MODULES,
  ).bytes;
}

/** A project of the window, its work recorded, which `during` does something before each job of a name. */
function projectOf(during: Partial<Record<string, () => void>> = {}) {
  const jobs: string[] = [];
  const told: string[] = [];
  const work: Work = {
    run: async (job, input, progress) => {
      jobs.push(job);
      during[job]?.();
      return inlineWork.run(job, input, progress);
    },
  };
  const history = new History(drawing());
  const dialogs = {
    failed: async (message: string, detail: string) => {
      told.push(`${message} ${detail}`);
    },
    withoutValues: async () => true,
    warned: async () => {},
  } as unknown as Dialogs;
  const project = new Project(
    history,
    dialogs,
    "0.1.0",
    () => {},
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    work,
  );
  return { history, project, jobs, told };
}

describe("an import whose work the thread does", () => {
  const folder = tempFolder("promptline-import-work-");
  const file = (name: string, bytes: Uint8Array | string) => {
    const made = path.join(folder, name);
    writeFileSync(made, bytes);
    return made;
  };
  const svg = file("Sign.svg", SVG);
  const pdf = file("Photo.pdf", picturePdf());
  const xs = file("Fox.xs", xsFile());

  it("makes the very drawing that the main process made, its findings marked as the file's", async () => {
    const drawn = projectOf();
    assert.equal(await drawn.project.import(svg), true);
    // The layer and the shapes as the drawing gives them ids, and what the check finds.
    const layer = "layer-2";
    const plain = withSource(drawing(), [
      {
        type: "add-layer",
        layer: {
          id: layer,
          name: "Sign",
          visible: true,
          locked: false,
          process: "cut",
          objects: [],
        },
        index: 1,
      },
      ...importSvg(SVG).shapes.map(
        (shape, index): Operation => ({
          type: "add-object",
          layer,
          index,
          object: { ...shape, id: `path-${index + 2}`, process: null },
        }),
      ),
    ]);
    const { document } = drawn.history;
    assert.deepEqual(document, applyAll(drawing(), plain).document);
    assert.ok((document.check?.source ?? []).includes("open-cut:path-3"));
    assert.deepEqual(drawn.jobs, ["readShapes", "sourceKeys"]);

    const paged = projectOf();
    assert.equal(await paged.project.import(pdf), true);
    const { pages } = await readPdf(picturePdf());
    const placed = pdfImportEdit(drawing(), pages, "Photo", 0, {
      pictures: text("file.pdfPictures"),
      dashed: text("file.pdfDashed"),
    });
    assert.deepEqual(
      paged.history.document,
      applyAll(drawing(), withSource(drawing(), placed.operations)).document,
    );
    // Each picture of the page a PNG made by the threads.
    assert.deepEqual(paged.jobs, ["png", "png", "png", "png", "sourceKeys"]);

    const studio = projectOf();
    assert.equal(await studio.project.import(xs), true);
    const read = readXtool(xs, readFileSync(xs));
    const edit = xsImportEdit(drawing(), read.document, "Fox");
    const kinds = (made: Document) =>
      Object.values(made.objects).map(({ name: _name, ...rest }) => rest);
    assert.deepEqual(
      kinds(studio.history.document),
      kinds(
        applyAll(drawing(), withSource(drawing(), edit.operations)).document,
      ),
    );
    assert.deepEqual(studio.jobs, ["readXtool", "sourceKeys"]);
  });

  it("makes the step anew where the drawing changed while the thread checked it", async () => {
    let changes = 0;
    const changed = projectOf({
      sourceKeys: () => {
        if (changes === 0) {
          changed.history.commit({
            label: "Draw",
            author: { kind: "user" },
            operations: [square("path-2", 40)],
          });
        }
        changes += 1;
      },
    });
    assert.equal(await changed.project.import(svg), true);
    const { document } = changed.history;
    // What the user drew stays, and the shapes of the file take the next ids.
    assert.deepEqual(Object.keys(document.objects), [
      "path-1",
      "path-2",
      "path-3",
      "path-4",
      "path-5",
    ]);
    assert.ok((document.check?.source ?? []).includes("open-cut:path-4"));
    // The thread checked it again too, while the window went on answering.
    assert.deepEqual(changed.jobs, ["readShapes", "sourceKeys", "sourceKeys"]);
  });

  it("comes in at last where the drawing never stops changing, as while an agent draws", async () => {
    let at = 1;
    const busy = projectOf({
      sourceKeys: () => {
        at += 1;
        busy.history.commit({
          label: "Draw",
          author: { kind: "agent", client: "claude-code" },
          operations: [square(`path-${at}`, at)],
        });
      },
    });
    assert.equal(await busy.project.import(svg), true);
    const { document } = busy.history;
    // Checked four times by the thread, then once where nothing can change meanwhile.
    assert.equal(at, 5);
    assert.deepEqual(busy.jobs, ["readShapes", ...Array(4).fill("sourceKeys")]);
    assert.deepEqual(
      Object.keys(document.objects),
      Array.from({ length: 8 }, (_, index) => `path-${index + 1}`),
    );
    assert.ok((document.check?.source ?? []).includes("open-cut:path-7"));
  });

  it("puts nothing into another tab that shows by then, and says so", async () => {
    const said = async (
      name: string,
      job: string,
      prepare?: (project: Project) => void,
    ) => {
      const left = projectOf({
        [job]: () => left.project.resume({ file: null, named: null, saved: 0 }),
      });
      prepare?.(left.project);
      const before = left.history.document;
      assert.equal(await left.project.import(name), false, name);
      assert.equal(left.history.document, before, name);
      assert.deepEqual(left.told, [
        `${path.basename(name)} couldn't be imported. ${OTHER_TAB}`,
      ]);
    };
    await said(svg, "readShapes");
    await said(svg, "sourceKeys");
    await said(pdf, "png");
    await said(xs, "readXtool");
    // Nor a picture that the window made of a WebP.
    const webp = new Uint8Array(30);
    webp.set(new TextEncoder().encode("RIFF"));
    webp.set(new TextEncoder().encode("WEBPVP8 "), 8);
    await said(file("Sticker.webp", webp), "none", (project) => {
      project.convertWebp = async () => {
        project.resume({ file: null, named: null, saved: 0 });
        return {
          bytes: encodePng({ width: 1, height: 1, rgba: new Uint8Array(4) }),
          ending: "png",
        };
      };
    });
  });

  it("says why where a project of xTool Studio can't be read, or an import can't be checked", async () => {
    const broken = projectOf();
    assert.equal(
      await broken.project.import(file("Broken.xs", "no zip")),
      false,
    );
    assert.match(
      String(broken.told),
      /Broken\.xs couldn't be imported\. .*zip/,
    );
    const failing = projectOf({
      sourceKeys: () => {
        throw new Error("No thread");
      },
    });
    assert.equal(await failing.project.import(xs), false);
    assert.deepEqual(failing.told, ["Fox.xs couldn't be imported. No thread"]);
  });

  it("keeps the pictures of a few pages of a scan at once only", async () => {
    const page = {
      width: 100,
      height: 100,
      content: `q 100 0 0 100 10 10 cm /Im1 Do Q`,
      resources: `/XObject << /Im1 ${ref(0)} >>`,
    };
    const scan = pagesPdf(
      Array.from({ length: PAGES_AT_ONCE + 3 }, () => page),
      [
        {
          dict: "/Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceRGB /BitsPerComponent 8",
          stream: Uint8Array.from([10, 20, 30]),
        },
      ],
    );
    let [making, most] = [0, 0];
    const read = await readPdf(scan, undefined, {
      run: async (job, input, progress) => {
        making += 1;
        most = Math.max(most, making);
        await new Promise((go) => setTimeout(go, 20));
        making -= 1;
        return inlineWork.run(job, input, progress);
      },
    });
    assert.equal(most, PAGES_AT_ONCE);
    assert.deepEqual(
      read.pages.map((each) => each.number),
      Array.from({ length: PAGES_AT_ONCE + 3 }, (_, at) => at + 1),
    );
  });

  it("lets the agent's import of a PDF go into the drawing as the user left it meanwhile", async () => {
    const space: Workspace = {
      history: new History(drawing()),
      client: "Claude Code",
      changed: () => {},
      shownPlate: () => 0,
      attachment: () => picturePdf(),
      work: {
        run: async (job, input, progress) => {
          if (space.history.steps.length === 0) {
            space.history.commit({
              label: "Draw",
              author: { kind: "user" },
              operations: [square("image-1", 40)],
            });
          }
          return inlineWork.run(job, input, progress);
        },
      },
    };
    const tool = TOOLS.find((each) => each.name === "import_pdf");
    const placed = (await tool?.run(space, {
      file: "/chat/1/Photo.pdf",
    } as never)) as { pictures: number };
    assert.equal(placed.pictures, 4);
    assert.deepEqual(Object.keys(space.history.document.objects), [
      "path-1",
      "image-1",
      "image-2",
      "image-3",
      "image-4",
      "image-5",
    ]);
  });
});
