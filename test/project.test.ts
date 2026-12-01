import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { strToU8, unzipSync, zipSync } from "fflate";
import {
  type Dialogs,
  MAX_IMPORT,
  PICTURE_DPI,
  Project,
  type Unsaved,
} from "../src/main/project.ts";
import { type ChatLog, EMPTY_CHAT } from "../src/shared/chat-log.ts";
import {
  documentFrom,
  packProject,
  unpackProject,
  unpackProjectFile,
} from "../src/shared/document/file.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const welcome = welcomeDocument();
const zip = (files: Record<string, string>) =>
  zipSync(
    Object.fromEntries(
      Object.entries(files).map(([name, text]) => [name, strToU8(text)]),
    ),
  );
const manifest = JSON.stringify({ format: "promptline", version: 1, app: "t" });

describe("the project file", () => {
  it("holds a manifest and the document, which it gives back as it was", () => {
    const bytes = packProject(welcome, "0.1.0");
    const files = unzipSync(bytes);
    assert.deepEqual(Object.keys(files).sort(), [
      "document.json",
      "manifest.json",
    ]);
    assert.deepEqual(
      JSON.parse(new TextDecoder().decode(files["manifest.json"])),
      { format: "promptline", version: 1, app: "0.1.0" },
    );
    assert.deepEqual(unpackProject(bytes), welcome);
  });

  it("refuses a file that is no project, and says why", () => {
    const refused = (bytes: Uint8Array, why: RegExp) =>
      assert.throws(
        () => unpackProject(bytes),
        (error: Error) => {
          assert.ok(error instanceof DocumentError);
          assert.match(error.message, why);
          return true;
        },
      );
    refused(strToU8("plain text"), /no zip/);
    refused(zip({ "document.json": "{}" }), /lacks manifest\.json/);
    refused(zip({ "manifest.json": "{" }), /manifest\.json is no JSON/);
    refused(zip({ "manifest.json": "null" }), /another format/);
    refused(
      zip({ "manifest.json": '{"format":"svg"}', "document.json": "{}" }),
      /another format/,
    );
    refused(zip({ "manifest.json": manifest }), /lacks document\.json/);
  });

  it("builds the document again by operations, which check every part of it", () => {
    const data = JSON.parse(JSON.stringify(welcome)) as Record<string, unknown>;
    const broken = (patch: Record<string, unknown>, why: RegExp) =>
      assert.throws(() => documentFrom({ ...data, ...patch }), why);
    assert.throws(() => documentFrom(null), /no object/);
    assert.throws(() => documentFrom("x"), /no object/);
    broken({ version: 2 }, /format 2; this Promptline reads the format 1/);
    broken({ units: "in" }, /units are in/);
    broken({ layers: [] }, /no layers/);
    broken({ fonts: "Inter" }, /fonts are no object/);
    broken({ layers: "x" }, /no layers/);
    broken({ objects: null }, /no objects/);
    broken({ artboard: { width: 0, height: 10 } }, /artboard/i);
    broken({ layers: [{ id: "l" }] }, /layer 1 lists no objects/);
    broken({ layers: [null] }, /layer 1 lists no objects/);
    const layers = welcome.layers;
    broken(
      { layers: [{ ...layers[0], objects: ["ghost"] }] },
      /names the object ghost, which it lacks/,
    );
    broken(
      {
        objects: {
          ...welcome.objects,
          frame: { ...welcome.objects.frame, id: "x" },
        },
      },
      /names the object frame, which it lacks/,
    );
    broken(
      { objects: { ...welcome.objects, stray: welcome.objects.frame } },
      /no layer holds the object\(s\) stray/,
    );
    // A layer with a process that doesn't exist fails the check of the layer.
    broken(
      { layers: [{ ...layers[0], process: "melt" }, layers[1]] },
      /process/,
    );
  });
});

/** Dialogs that answer as the test says, and record what they were asked. */
function dialogs(answers: {
  save?: string | null;
  open?: string | null;
  unsaved?: Unsaved;
  exportTo?: string | null;
  importFrom?: string | null;
}) {
  const asked: string[] = [];
  const fake: Dialogs = {
    save: async (suggested) => {
      asked.push(`save ${suggested}`);
      return answers.save ?? null;
    },
    open: async () => {
      asked.push("open");
      return answers.open ?? null;
    },
    unsaved: async (name) => {
      asked.push(`unsaved ${name}`);
      return answers.unsaved ?? "cancel";
    },
    failed: async (message) => {
      asked.push(`failed ${message}`);
    },
    exportTo: async (suggested) => {
      asked.push(`export ${suggested}`);
      return answers.exportTo ?? null;
    },
    warned: async (message, detail) => {
      asked.push(`warned ${message} ${detail}`);
    },
    importFrom: async () => {
      asked.push("import");
      return answers.importFrom ?? null;
    },
    recover: async () => {
      asked.push("recover");
      return false;
    },
  };
  return { fake, asked };
}

function project(answers: Parameters<typeof dialogs>[0]) {
  const history = new History(welcomeDocument());
  const { fake, asked } = dialogs(answers);
  const shown: Document[] = [];
  const opened = new Project(history, fake, "0.1.0", (document) =>
    shown.push(document),
  );
  return { history, opened, asked, shown };
}

const hide = {
  label: "Hide",
  author: { kind: "user" },
  operations: [
    { type: "update-layer", id: "engrave", patch: { visible: false } },
  ],
} as const;

describe("the project of the window", () => {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-"));

  it("is Untitled until its first save, and Edited after a step", () => {
    const { history, opened } = project({});
    assert.equal(opened.title, "Untitled");
    assert.equal(opened.file, null);
    history.commit(hide);
    assert.equal(opened.title, "Untitled — Edited");
  });

  it("puts the welcome document in another language while it is untouched", () => {
    const { history, opened, shown } = project({});
    opened.translate(welcomeDocument(), welcomeDocument("de"));
    assert.deepEqual(history.document, welcomeDocument("de"));
    assert.equal(opened.dirty, false);
    assert.equal(shown.length, 1);
    // Not a document other than the one it began with, nor one with changes.
    opened.translate(welcomeDocument(), createDocument());
    assert.deepEqual(history.document, welcomeDocument("de"));
    history.commit(hide);
    opened.translate(welcomeDocument("de"), welcomeDocument());
    assert.equal(history.canUndo, true);
  });

  it("keeps a saved welcome document as its file has it", async () => {
    const saved = project({ save: path.join(folder, "Welcome") });
    assert.equal(await saved.opened.run("save"), true);
    saved.opened.translate(welcomeDocument(), welcomeDocument("de"));
    assert.deepEqual(saved.history.document, welcomeDocument());
  });

  it("packs its document for the copy after a crash, and takes such a copy back with its changes", () => {
    const { history, opened, shown } = project({});
    history.commit(hide);
    const copy = opened.packed();
    assert.equal(
      unpackProject(copy).layers.find((layer) => layer.id === "engrave")
        ?.visible,
      false,
    );
    const fresh = project({});
    fresh.opened.restore(unpackProject(copy));
    assert.equal(fresh.opened.file, null);
    assert.equal(fresh.opened.dirty, true);
    assert.equal(fresh.opened.title, "Untitled — Edited");
    assert.equal(
      fresh.history.document.layers.find((layer) => layer.id === "engrave")
        ?.visible,
      false,
    );
    assert.equal(fresh.shown.length, 2);
    assert.equal(shown.length, 0);
  });

  it("asks where to save the first time, adds the extension, and saves there after", async () => {
    const file = path.join(folder, "Coasters");
    const { history, opened, asked, shown } = project({ save: file });
    history.commit(hide);
    assert.equal(await opened.run("save"), true);
    assert.equal(opened.file, `${file}.promptline`);
    assert.equal(opened.title, "Coasters");
    assert.deepEqual(asked, ["save Untitled.promptline"]);
    assert.equal(shown.length, 1);
    assert.deepEqual(
      unpackProject(readFileSync(`${file}.promptline`)),
      history.document,
    );
    history.undo();
    assert.equal(await opened.run("save"), true);
    assert.deepEqual(asked, ["save Untitled.promptline"]);
    assert.equal(opened.dirty, false);
    const again = project({ save: `${file}.promptline` });
    assert.equal(await again.opened.run("save-as"), true);
    assert.equal(again.opened.file, `${file}.promptline`);
  });

  it("saves nothing when the user cancels, and says why a save fails", async () => {
    const cancelled = project({ save: null });
    assert.equal(await cancelled.opened.run("save-as"), false);
    assert.equal(cancelled.opened.file, null);
    const failing = project({
      save: path.join(folder, "missing", "deep.promptline"),
    });
    assert.equal(await failing.opened.save(), false);
    assert.equal(
      failing.asked.at(-1),
      "failed deep.promptline couldn't be saved.",
    );
    assert.equal(failing.opened.file, null);
  });

  it("exports the document as SVG, says what the file lacks, and keeps its changes", async () => {
    const { history, opened, asked } = project({
      exportTo: path.join(folder, "Plate"),
    });
    history.commit({
      label: "Rename",
      author: { kind: "user" },
      operations: [
        { type: "update-layer", id: "layer-1", patch: { name: "Outline" } },
      ],
    });
    assert.equal(await opened.run("export"), true);
    const svg = readFileSync(path.join(folder, "Plate.svg"), "utf8");
    assert.match(svg, /width="300mm" height="200mm"/);
    assert.deepEqual(asked, ["export Untitled.svg"]);
    assert.equal(opened.dirty, true);
    assert.equal(opened.file, null);
    // A name that ends in .svg stays; a document without text says nothing.
    const plain = new History(createDocument());
    const quiet = dialogs({ exportTo: path.join(folder, "Empty.SVG") });
    const exporter = new Project(plain, quiet.fake, "0.1.0", () => {});
    assert.equal(await exporter.export(), true);
    assert.ok(existsSync(path.join(folder, "Empty.SVG")));
    assert.deepEqual(quiet.asked, ["export Untitled.svg"]);
  });

  it("leaves out the objects that only help to draw, in SVG and in DXF", async () => {
    for (const name of ["Helped.svg", "Helped.dxf"]) {
      const { history, opened } = project({
        exportTo: path.join(folder, name),
      });
      const whole = await (async () => {
        assert.equal(await opened.export(), true);
        return readFileSync(path.join(folder, name), "utf8");
      })();
      history.commit({
        label: "Helper",
        author: { kind: "user" },
        operations: [
          { type: "update-object", id: "circle", patch: { helper: true } },
        ],
      });
      assert.equal(await opened.export(), true);
      const helped = readFileSync(path.join(folder, name), "utf8");
      assert.ok(helped.length < whole.length, name);
    }
  });

  it("exports the objects named alone, such as the selection", async () => {
    const { opened } = project({ exportTo: path.join(folder, "Star.svg") });
    assert.equal(await opened.export(["star"]), true);
    const svg = readFileSync(path.join(folder, "Star.svg"), "utf8");
    assert.match(svg, /id="star"/);
    assert.equal(svg.includes('id="frame"'), false);
    // As a picture too, which the window draws of the objects alone.
    const drawn: number[] = [];
    const picture = new Project(
      new History(welcomeDocument()),
      dialogs({ exportTo: path.join(folder, "Star.png") }).fake,
      "0.1.0",
      () => {},
      undefined,
      async (document) => {
        drawn.push(Object.keys(document.objects).length);
        return new Uint8Array([1]);
      },
    );
    assert.equal(await picture.export(["star", "circle"]), true);
    assert.deepEqual(drawn, [2]);
  });

  it("imports the shapes of an SVG onto a new layer, as one step, and says what it left out", async () => {
    const file = path.join(folder, "Plate.svg");
    writeFileSync(
      file,
      '<svg width="100mm" height="50mm" viewBox="0 0 100 50"><rect width="10" height="10"/><circle cx="50" cy="25" r="5"/><text>Hi</text></svg>',
    );
    const { history, opened, asked, shown } = project({ importFrom: file });
    assert.equal(await opened.run("import"), true);
    const top = history.document.layers.at(-1);
    assert.equal(top?.name, "Plate");
    assert.equal(top?.process, "none");
    assert.deepEqual(top?.objects, ["rect-1", "ellipse-1"]);
    assert.equal(history.steps.at(-1)?.label, "Import Plate.svg");
    assert.equal(shown.length, 1);
    assert.deepEqual(asked, [
      "import",
      "warned Plate.svg came in without some of its elements. Promptline doesn't draw these yet: text.",
    ]);
    // Again: new ids beside those of the first import.
    const again = project({ importFrom: file });
    await again.opened.import();
    await again.opened.import();
    assert.deepEqual(again.history.document.layers.at(-1)?.objects, [
      "rect-2",
      "ellipse-2",
    ]);
    assert.equal(again.history.document.layers.at(-1)?.id, "layer-3");
  });

  it("imports the shapes of a DXF, by the name of its file, onto a layer named after it", async () => {
    const file = path.join(folder, "Gear.DXF");
    writeFileSync(
      file,
      "0 SECTION 2 ENTITIES 0 CIRCLE 10 5 20 5 40 5 0 ENDSEC 0 EOF "
        .split(" ")
        .join("\n"),
    );
    const { history, opened, asked } = project({ importFrom: file });
    assert.equal(await opened.run("import"), true);
    const top = history.document.layers.at(-1);
    assert.equal(top?.name, "Gear");
    assert.deepEqual(top?.objects, ["ellipse-1"]);
    assert.deepEqual(asked, ["import"]);
  });

  it("imports a picture onto a layer for raster engraving, at its size from its density", async () => {
    // A PNG of one pixel, as small as one is.
    const pixel = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    );
    const file = path.join(folder, "Photo.png");
    writeFileSync(file, pixel);
    const { history, opened, asked } = project({ importFrom: file });
    assert.equal(await opened.import(), true);
    const top = history.document.layers.at(-1);
    assert.equal(top?.name, "Photo");
    assert.equal(top?.process, "engrave-raster");
    const photo = history.document.objects[top?.objects[0] as string];
    assert.equal(photo?.kind, "image");
    assert.ok(photo?.kind === "image");
    // One pixel at 96 dpi is a 96th of an inch.
    assert.deepEqual([photo.width, photo.height], [0.26, 0.26]);
    assert.equal(
      photo.src,
      `data:image/png;base64,${pixel.toString("base64")}`,
    );
    assert.deepEqual(asked, ["import"]);
  });

  it("imports nothing when the user cancels, and says why an import fails", async () => {
    assert.equal(await project({}).opened.import(), false);
    // Nothing to draw, no SVG, and a place out of every range, which the document refuses.
    const cases: [string, string][] = [
      ["empty.svg", "<svg><text>Hi</text></svg>"],
      ["broken.svg", "<html/>"],
      [
        "far.svg",
        '<svg><rect transform="translate(1e400 0)" width="1" height="1"/></svg>',
      ],
    ];
    for (const [name, markup] of cases) {
      const file = path.join(folder, name);
      writeFileSync(file, markup);
      const failing = project({ importFrom: file });
      assert.equal(await failing.opened.import(), false);
      assert.match(
        failing.asked.at(-1) ?? "",
        new RegExp(`failed ${name} couldn't be imported.`),
      );
      assert.equal(failing.history.canUndo, false);
    }
    const missing = project({ importFrom: path.join(folder, "gone.svg") });
    assert.equal(await missing.opened.import(), false);
    const huge = path.join(folder, "huge.svg");
    writeFileSync(huge, Buffer.alloc(MAX_IMPORT + 1, 32));
    const large = project({ importFrom: huge });
    assert.equal(await large.opened.import(), false);
  });

  it("says which texts of an older Promptline the export lacks, without an outline", async () => {
    const history = new History(welcomeDocument());
    const { d: _outline, ...bare } = history.document.objects
      .title as DrawObject & { d: string };
    history.commit({
      label: "Old",
      author: { kind: "user" },
      operations: [
        { type: "remove-object", id: "title" },
        {
          type: "add-object",
          layer: "engrave",
          index: 2,
          object: bare as DrawObject,
        },
      ],
    });
    const answered = dialogs({ exportTo: path.join(folder, "Old") });
    const exporter = new Project(history, answered.fake, "0.1.0", () => {});
    assert.equal(await exporter.export(), true);
    assert.match(
      answered.asked.at(-1) ?? "",
      /warned Old\.svg lacks 1 text\(s\)\. These texts have no outline.*: Title\./,
    );
  });

  it("exports nothing when the user cancels, and says why an export fails", async () => {
    const cancelled = project({});
    assert.equal(await cancelled.opened.export(), false);
    const failing = project({
      exportTo: path.join(folder, "missing", "deep.svg"),
    });
    assert.equal(await failing.opened.export(), false);
    assert.equal(failing.asked.at(-1), "failed deep.svg couldn't be exported.");
  });

  it("exports the artboard as PNG at 300 dpi as the window draws it, and says why not", async () => {
    const history = new History(welcomeDocument());
    const file = path.join(folder, "Plate.PNG");
    const answered = dialogs({ exportTo: file });
    const asked: number[] = [];
    const drawn = new Project(
      history,
      answered.fake,
      "0.1.0",
      () => {},
      undefined,
      async (document, dpi) => {
        assert.equal(document, history.document);
        asked.push(dpi);
        return new Uint8Array([137, 80, 78, 71]);
      },
    );
    assert.equal(await drawn.export(), true);
    assert.deepEqual(asked, [PICTURE_DPI]);
    assert.deepEqual([...readFileSync(file)], [137, 80, 78, 71]);
    // Without a window, or where it can't draw, nothing is written and the user learns why.
    const lost = dialogs({ exportTo: path.join(folder, "Lost.png") });
    const windowless = new Project(history, lost.fake, "0.1.0", () => {});
    assert.equal(await windowless.export(), false);
    assert.equal(lost.asked.at(-1), "failed Lost.png couldn't be exported.");
    assert.equal(existsSync(path.join(folder, "Lost.png")), false);
  });

  it("opens a project in place of the document, without the steps of the old one", async () => {
    const file = path.join(folder, "Box.promptline");
    writeFileSync(file, packProject(createDocument(), "0.1.0"));
    const { history, opened, shown } = project({ open: file });
    history.commit(hide);
    history.undo();
    assert.equal(opened.dirty, true);
    const clean = project({ open: file });
    assert.equal(await clean.opened.run("open"), true);
    assert.equal(clean.opened.title, "Box");
    assert.equal(clean.history.canUndo, false);
    assert.deepEqual(clean.shown.at(-1), createDocument());
    assert.equal(shown.length, 0);
  });

  it("saves its chat with the document, and opening or a new one replaces the chat", async () => {
    const history = new History(welcomeDocument());
    const { fake } = dialogs({
      save: path.join(folder, "Chatty"),
      unsaved: "discard",
    });
    let chat: ChatLog = {
      session: "s-1",
      entries: [{ type: "user", prompt: "Draw a lid", chips: [] }],
    };
    const replaced: ChatLog[] = [];
    const holder = {
      get: () => chat,
      set: (log: ChatLog) => {
        chat = log;
        replaced.push(log);
      },
    };
    const chatty = new Project(
      history,
      fake,
      "0.1.0",
      () => {},
      undefined,
      undefined,
      holder,
    );
    assert.equal(await chatty.run("save"), true);
    const saved = path.join(folder, "Chatty.promptline");
    assert.deepEqual(unpackProjectFile(readFileSync(saved)).chat, {
      session: "s-1",
      entries: [{ type: "user", prompt: "Draw a lid", chips: [] }],
    });
    // The copy after a crash keeps the chat too, which restoring takes back.
    assert.deepEqual(unpackProjectFile(chatty.packed()).chat, chat);
    assert.equal(await chatty.run("new"), true);
    assert.deepEqual(chat, EMPTY_CHAT);
    assert.equal(await chatty.open(saved), true);
    assert.equal(chat.session, "s-1");
    chatty.restore(createDocument(), { session: null, entries: [] });
    assert.deepEqual(replaced.length, 3);
    // A project without a holder of its chat saves none.
    const { opened } = project({ save: path.join(folder, "Quiet") });
    assert.equal(await opened.run("save"), true);
    assert.deepEqual(
      unpackProjectFile(readFileSync(path.join(folder, "Quiet.promptline")))
        .chat,
      EMPTY_CHAT,
    );
  });

  it("says why a file can't be opened, and keeps the document", async () => {
    const file = path.join(folder, "Broken.promptline");
    writeFileSync(file, "not a zip");
    const { history, opened, asked } = project({ open: file });
    assert.equal(await opened.open(), false);
    assert.equal(asked.at(-1), "failed Broken.promptline couldn't be opened.");
    assert.deepEqual(history.document, welcome);
    const none = project({ open: null });
    assert.equal(await none.opened.open(), false);
    const refused = project({ unsaved: "cancel" });
    refused.history.commit(hide);
    assert.equal(await refused.opened.open(), false);
    assert.deepEqual(refused.asked, ["unsaved Untitled"]);
  });

  it("asks before it drops changes, and saves them, drops them or stays", async () => {
    const stay = project({ unsaved: "cancel" });
    stay.history.commit(hide);
    assert.equal(await stay.opened.run("new"), false);
    assert.deepEqual(stay.asked, ["unsaved Untitled"]);
    assert.equal(stay.history.canUndo, true);

    const drop = project({ unsaved: "discard" });
    drop.history.commit(hide);
    assert.equal(await drop.opened.run("new"), true);
    assert.deepEqual(drop.history.document, createDocument());
    assert.equal(drop.opened.title, "Untitled");

    const keep = project({ unsaved: "save", save: path.join(folder, "Kept") });
    keep.history.commit(hide);
    assert.equal(await keep.opened.mayLeave(), true);
    assert.equal(keep.opened.name, "Kept");

    const clean = project({});
    assert.equal(await clean.opened.mayLeave(), true);
    assert.deepEqual(clean.asked, []);
  });
});
