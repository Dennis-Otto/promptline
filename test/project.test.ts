import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  truncateSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { strToU8, unzipSync, zipSync } from "fflate";
import {
  type Dialogs,
  LEAVING_SAVES,
  MAX_IMPORT,
  PICTURE_DPI,
  PLATES_AT_ONCE,
  Project,
  type SaveOver,
  type Unsaved,
} from "../src/main/project.ts";
import { type Version, versionsIn } from "../src/main/versions.ts";
import { inlineWork, packTabs, type Work } from "../src/main/work/jobs.ts";
import { fromJson } from "../src/shared/as-json.ts";
import { type ChatLog, EMPTY_CHAT } from "../src/shared/chat-log.ts";
import { boxOf } from "../src/shared/document/check.ts";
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
  FORMAT_VERSION,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { MAX_PDF_OBJECTS } from "../src/shared/document/pdf-import.ts";
import { startDocument } from "../src/shared/document/start.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { MAX_XS } from "../src/shared/document/xs-import.ts";
import { textOf } from "../src/shared/i18n.ts";
import { encodePng } from "../src/shared/png.ts";
import {
  clippedPdf,
  lockedPdf,
  pagesPdf,
  ref,
  sizedPdf,
  textPdf,
  twoPagesPdf,
} from "./pdf-fixtures.ts";
import { tempFolder } from "./temp.ts";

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
      { format: "promptline", version: FORMAT_VERSION, app: "0.1.0" },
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
    broken(
      { version: FORMAT_VERSION + 1 },
      new RegExp(
        `format ${FORMAT_VERSION + 1}; this Promptline reads up to the format ${FORMAT_VERSION}`,
      ),
    );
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

  it("keeps the style of the pictures of the project, and opens without one that is wrong", () => {
    const reference = {
      src: "data:image/png;base64,iVBORw0KGgo=",
      prompt: "A fox as a woodcut",
      off: true as const,
    };
    const styled = applyAll(welcome, [
      { type: "set-style-reference", reference },
    ]).document;
    assert.deepEqual(unpackProject(packProject(styled, "0.1.0")), styled);
    const data = JSON.parse(JSON.stringify(welcome)) as Record<string, unknown>;
    assert.deepEqual(
      documentFrom({ ...data, styleReference: reference }).styleReference,
      reference,
    );
    assert.equal(documentFrom(data).styleReference, undefined);
    // A style that is wrong only goes; the drawing opens as it is.
    for (const wrong of [
      { src: "https://example.com/fox.png" },
      { src: reference.src, off: false },
      { src: reference.src, prompt: 3 },
      "woodcut",
      null,
    ]) {
      assert.deepEqual(
        documentFrom({ ...data, styleReference: wrong }),
        welcome,
        JSON.stringify(wrong),
      );
    }
  });
});

/** Dialogs that answer as the test says, and record what they were asked. */
function dialogs(answers: {
  save?: string | null;
  open?: string | null;
  unsaved?: Unsaved;
  exportTo?: string | null;
  importFrom?: string | null;
  folder?: string | null;
  over?: SaveOver;
  earlier?: boolean;
  rest?: boolean | "earlier";
  /** What the user says of layers without power and speed, which is kept as asked then. */
  withoutValues?: boolean;
  /** Runs while the user is asked about a file changed elsewhere. */
  asking?: (() => void) | undefined;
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
    over: async (name) => {
      asked.push(`over ${name}`);
      answers.asking?.();
      return answers.over ?? "cancel";
    },
    failed: async (message) => {
      asked.push(`failed ${message}`);
    },
    earlier: async (message, detail) => {
      asked.push(`earlier ${message} ${detail}`);
      return answers.earlier ?? false;
    },
    rest: async (message, detail, earlier) => {
      asked.push(`rest ${message} ${detail}${earlier ? " or earlier" : ""}`);
      return answers.rest ?? false;
    },
    exportTo: async (suggested) => {
      asked.push(`export ${suggested}`);
      return answers.exportTo ?? null;
    },
    warned: async (message, detail) => {
      asked.push(`warned ${message} ${detail}`);
    },
    withoutValues: async (message, detail, saving) => {
      if (answers.withoutValues === undefined) {
        return true;
      }
      asked.push(`${saving ? "save" : "open"} ${message} ${detail}`);
      return answers.withoutValues;
    },
    importFrom: async () => {
      asked.push("import");
      return answers.importFrom ?? null;
    },
    recover: async () => {
      asked.push("recover");
      return false;
    },
    folder: async () => {
      asked.push("folder");
      return answers.folder ?? null;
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
  const folder = tempFolder("promptline-");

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

  it("opens a drawing that Promptline made under a name, once the changes are safe", async () => {
    const { opened, history } = project({ unsaved: "cancel" });
    const made = { ...welcomeDocument(), guides: [] } as unknown as Document;
    assert.equal(await opened.openMade(made, "Test – X1"), true);
    assert.equal(opened.name, "Test – X1");
    assert.equal(opened.dirty, false);
    assert.equal(history.document, made);
    // It names no folder for xTool Studio: opening it there asks where to save it first.
    assert.equal(await opened.openInXtool(), null);
    // Changes that the user keeps hold it back.
    history.commit(hide);
    assert.equal(await opened.openMade(welcomeDocument(), "Other"), false);
    assert.equal(opened.name, "Test – X1");
  });

  it("says why the folder of a drawing that Promptline made can't be made", async () => {
    const { opened, asked } = project({});
    const file = path.join(folder, "No folder");
    writeFileSync(file, "");
    await opened.openMade(welcomeDocument(), "Test", path.join(file, "deep"));
    assert.equal(await opened.openInXtool(), null);
    assert.deepEqual(asked, [
      "failed The drawing couldn't be opened in xTool Studio.",
    ]);
  });

  it("takes a copy after a crash back with its changes", () => {
    const { history, shown } = project({});
    history.commit(hide);
    const copy = packProject(history.document, "0.1.0");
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

  it("asks before it saves over a file that someone else wrote since, and saves over it, elsewhere or not", async () => {
    const file = path.join(folder, "Shared.promptline");
    const theirs = packProject(startDocument(), "0.1.0");
    const answers: Parameters<typeof project>[0] = { open: file };
    writeFileSync(file, packProject(welcomeDocument(), "0.1.0"));
    const { history, opened, asked } = project(answers);
    assert.equal(await opened.run("open"), true);
    history.commit(hide);
    asked.length = 0;
    // As it was opened, and as it was saved here: no question, also for two at once.
    assert.equal(await opened.run("save"), true);
    history.undo();
    assert.deepEqual(
      await Promise.all([opened.run("save"), opened.run("save")]),
      [true, true],
    );
    assert.deepEqual(asked, []);
    // Another computer wrote it: Cancel leaves its file as it is, and the project changed.
    writeFileSync(file, theirs);
    history.redo();
    assert.equal(await opened.run("save"), false);
    assert.deepEqual(asked, ["over Shared"]);
    assert.deepEqual(readFileSync(file), Buffer.from(theirs));
    assert.equal(opened.dirty, true);
    // Save As goes elsewhere, and the file of the other stays.
    answers.over = "save-as";
    answers.save = path.join(folder, "Mine.promptline");
    assert.equal(await opened.run("save"), true);
    assert.deepEqual(readFileSync(file), Buffer.from(theirs));
    assert.equal(opened.name, "Mine");
    // Over it, as the user chose, also where another tab shows by the answer.
    const mine = opened.file as string;
    writeFileSync(mine, theirs);
    answers.over = "over";
    const saved = history.document;
    const parked = opened.park();
    answers.asking = () => {
      opened.resume({ file: null, named: { title: "Other" }, saved: -1 });
    };
    asked.length = 0;
    assert.equal(await opened.run("save"), true);
    assert.deepEqual(asked, ["over Mine"]);
    assert.deepEqual(unpackProject(readFileSync(mine)), saved);
    assert.equal(opened.name, "Other");
    // Back in its tab, the file is as it was saved then.
    opened.resume(parked);
    asked.length = 0;
    answers.asking = undefined;
    assert.equal(await opened.run("save"), true);
    assert.deepEqual(asked, []);
    writeFileSync(mine, theirs);
    answers.over = "save-as";
    answers.asking = () => {
      opened.resume({ file: null, named: { title: "Other" }, saved: -1 });
    };
    const third = path.join(folder, "Third.promptline");
    answers.save = third;
    asked.length = 0;
    // Save As saves the project that it asked about, not that of the other tab.
    assert.equal(await opened.run("save"), true);
    assert.deepEqual(asked, ["over Mine", "save Mine.promptline"]);
    assert.deepEqual(unpackProject(readFileSync(third)), saved);
    assert.equal(opened.name, "Other");
    assert.equal(opened.describe(parked, 0).name, "Third");
  });

  it("asks nothing where a file only got another time, or is gone", async () => {
    const file = path.join(folder, "Synced.promptline");
    const { opened, history, asked } = project({ save: file });
    assert.equal(await opened.run("save"), true);
    asked.length = 0;
    // A drive of the network or a program that syncs gives it another time.
    utimesSync(file, new Date(1), new Date(1));
    history.commit(hide);
    assert.equal(await opened.run("save"), true);
    rmSync(file);
    history.undo();
    assert.equal(await opened.run("save"), true);
    assert.equal(existsSync(file), true);
    assert.deepEqual(asked, []);
  });

  it("counts for its own project, and leaves that of another tab as it is, where a tab is chosen while a save is packed", async () => {
    const history = new History(welcomeDocument());
    const file = path.join(folder, "Overtaken.promptline");
    const { fake } = dialogs({ save: file });
    let packing: () => void = () => {};
    const packed = new Promise<void>((resolve) => {
      packing = resolve;
    });
    let finish: () => void = () => {};
    const slow: Work = {
      run: async (job, input) => {
        if (job === "pack") {
          packing();
          await new Promise<void>((resolve) => {
            finish = resolve;
          });
        }
        return inlineWork.run(job, input);
      },
    };
    let shown = 0;
    const overtaken = new Project(
      history,
      fake,
      "0.1.0",
      () => {
        shown += 1;
      },
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      slow,
    );
    history.commit(hide);
    const saving = overtaken.save();
    await packed;
    // Another tab is chosen while the project is packed.
    const parked = overtaken.park();
    overtaken.resume({ file: null, named: { title: "Probe" }, saved: -1 });
    shown = 0;
    finish();
    assert.equal(await saving, true);
    assert.equal(existsSync(file), true);
    assert.equal(overtaken.file, null);
    assert.equal(overtaken.name, "Probe");
    assert.equal(overtaken.dirty, true);
    // The tab that it was saved from has its file and no changes left, which the tab bar
    // hears of at once: it asked where to save it a second time before.
    assert.equal(shown, 1);
    assert.deepEqual(overtaken.describe(parked, history.revision), {
      name: "Overtaken",
      dirty: false,
    });
    overtaken.resume(parked);
    assert.equal(overtaken.file, file);
    assert.equal(overtaken.dirty, false);
  });

  /** A project whose dialogs show another tab before they answer, and that says what it says in full. */
  function overtaken(answers: Parameters<typeof dialogs>[0]) {
    const made = project(answers);
    const said: string[] = [];
    const history = new History(welcomeDocument());
    const { fake } = dialogs(answers);
    let parked = made.opened.park();
    const leaving =
      <Args extends unknown[], Answer>(
        ask: (...args: Args) => Promise<Answer>,
      ) =>
      (...args: Args) => {
        parked = opened.park();
        opened.resume({ file: null, named: { title: "Other" }, saved: 0 });
        return ask(...args);
      };
    const opened: Project = new Project(
      history,
      {
        ...fake,
        save: leaving(fake.save),
        exportTo: leaving(fake.exportTo),
        importFrom: leaving(fake.importFrom),
        failed: async (message, detail) => {
          said.push(`${message} ${detail}`);
        },
      },
      "0.1.0",
      () => {},
    );
    return { history, opened, said, parked: () => parked };
  }

  it("saves the project that the dialog asked about, where another tab shows by the answer", async () => {
    const file = path.join(folder, "Asked.promptline");
    const { opened, parked } = overtaken({ save: file });
    assert.equal(await opened.saveFirst("First"), file);
    assert.equal(opened.name, "Other");
    assert.equal(opened.file, null);
    assert.equal(parked().file, file);
    assert.deepEqual(unpackProject(readFileSync(file)), welcomeDocument());
  });

  it("neither exports nor imports for another tab that shows by the answer, and says so", async () => {
    const svg = path.join(folder, "Overtaken.svg");
    const out = overtaken({ exportTo: svg });
    assert.equal(await out.opened.export(), false);
    assert.equal(existsSync(svg), false);
    assert.match(out.said[0] ?? "", /^Overtaken\.svg couldn't be exported\. /);
    const theirs = path.join(folder, "Theirs.svg");
    writeFileSync(theirs, '<svg><rect width="10" height="10"/></svg>');
    const back = overtaken({ importFrom: theirs });
    assert.equal(await back.opened.import(), false);
    assert.equal(back.history.canUndo, false);
    assert.match(back.said[0] ?? "", /^Theirs\.svg couldn't be imported\. /);
  });

  it("asks again with the whole name before it writes over a file that has the name with the ending", async () => {
    const theirs = "mine since yesterday";
    for (const [command, ending] of [
      ["save-as", ".promptline"],
      ["export", ".svg"],
    ] as const) {
      const typed = path.join(folder, `Taken ${command}`);
      const whole = `${typed}${ending}`;
      writeFileSync(whole, theirs);
      const answers: Parameters<typeof dialogs>[0] = {};
      const asked: string[] = [];
      const history = new History(welcomeDocument());
      const { fake } = dialogs(answers);
      let given: (string | null)[] = [typed, null];
      const ask = async (suggested: string) => {
        asked.push(suggested);
        return given.shift() ?? null;
      };
      const opened = new Project(
        history,
        { ...fake, save: ask, exportTo: ask },
        "0.1.0",
        () => {},
      );
      assert.equal(await opened.run(command), false);
      assert.deepEqual(asked, [
        `Untitled${command === "export" ? ".svg" : ".promptline"}`,
        whole,
      ]);
      assert.equal(readFileSync(whole, "utf8"), theirs);
      // The dialog asked about the whole name, which the user lets go.
      given = [typed, whole];
      assert.equal(await opened.run(command), true);
      assert.notEqual(readFileSync(whole, "utf8"), theirs);
    }
    // An ending in capitals is one too.
    const loud = path.join(folder, "Loud.PROMPTLINE");
    const { opened } = project({ save: loud });
    assert.equal(await opened.run("save"), true);
    assert.equal(opened.file, loud);
    assert.equal(opened.name, "Loud");
  });

  it("leaves a file exported before as it was where an export breaks off, and says why", async () => {
    const said: string[] = [];
    for (const name of ["Plan.svg", "Plan.dxf", "Plan.png"]) {
      const file = path.join(folder, name);
      writeFileSync(file, "before");
      // The file beside it can't be written, as on a full disk: here a folder has its name.
      mkdirSync(path.join(`${file}.part`, "full"), { recursive: true });
      const { fake } = dialogs({ exportTo: file });
      const opened = new Project(
        new History(welcomeDocument()),
        {
          ...fake,
          failed: async (message) => {
            said.push(message);
          },
        },
        "0.1.0",
        () => {},
        undefined,
        async () => new Uint8Array([1]),
      );
      assert.equal(await opened.export(), false);
      assert.equal(readFileSync(file, "utf8"), "before");
    }
    // A DXF that the thread can't make says why too.
    const { fake } = dialogs({ exportTo: path.join(folder, "Thread.dxf") });
    const opened = new Project(
      new History(welcomeDocument()),
      {
        ...fake,
        failed: async (message, detail) => {
          said.push(`${message} ${detail}`);
        },
      },
      "0.1.0",
      () => {},
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      {
        run: async () => {
          throw new Error("The thread ended.");
        },
      },
    );
    assert.equal(await opened.export(), false);
    assert.deepEqual(said, [
      "Plan.svg couldn't be exported.",
      "Plan.dxf couldn't be exported.",
      "Plan.png couldn't be exported.",
      "Thread.dxf couldn't be exported. The thread ended.",
    ]);
  });

  it("saves what changes while it is written before the project is left, and asks again where it goes on", async () => {
    // A picture brought to 500 pixels per inch, or a step of the user, while it is packed.
    const changing = (changes: number) => {
      const history = new History(welcomeDocument());
      const file = path.join(folder, `Changing ${changes}.promptline`);
      const answers: Unsaved[] = ["save", "discard"];
      const asked: string[] = [];
      const work: Work = {
        run: async (job, input) => {
          const made = await inlineWork.run(job, input);
          if (job === "pack" && changes > 0) {
            changes -= 1;
            history.commit({
              ...hide,
              operations: [
                {
                  type: "update-layer",
                  id: "engrave",
                  patch: { name: `Layer ${changes}` },
                },
              ],
            });
          }
          return made;
        },
      };
      const { fake } = dialogs({ save: file });
      const leaving = new Project(
        history,
        {
          ...fake,
          unsaved: async (name) => {
            asked.push(name);
            return answers.shift() ?? "cancel";
          },
        },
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
      history.commit(hide);
      return { history, leaving, asked, file };
    };
    const once = changing(1);
    assert.equal(await once.leaving.mayLeave(), true);
    assert.equal(once.leaving.dirty, false);
    assert.deepEqual(once.asked, ["Untitled"]);
    assert.deepEqual(
      unpackProject(readFileSync(once.file)),
      once.history.document,
    );
    // Changes without an end: the user is asked again rather than kept waiting.
    const on = changing(LEAVING_SAVES + 5);
    assert.equal(await on.leaving.mayLeave(), true);
    assert.deepEqual(on.asked, ["Untitled", `Changing ${LEAVING_SAVES + 5}`]);
    // A save that is cancelled keeps the project.
    const cancelled = project({ unsaved: "save", save: null });
    cancelled.history.commit(hide);
    assert.equal(await cancelled.opened.mayLeave(), false);
  });

  it("has changes where the user said something since the last save, until it is saved", async () => {
    const history = new History(welcomeDocument());
    const file = path.join(folder, "Talked.promptline");
    const { fake } = dialogs({ save: file });
    let log: ChatLog = EMPTY_CHAT;
    const talked = new Project(
      history,
      fake,
      "0.1.0",
      () => {},
      undefined,
      undefined,
      {
        get: () => log,
        set: (next) => {
          log = next;
        },
      },
    );
    assert.equal(await talked.save(), true);
    const pictures = { path: "/p/1.png", key: "p1" };
    for (const entry of [
      { type: "user", prompt: "Plan a clock", chips: [] },
      { type: "pictures", pictures: [pictures] },
    ] as const) {
      log = { ...log, entries: [...log.entries, entry] };
      assert.equal(talked.title, "Talked — Edited");
      assert.equal(await talked.save(), true);
      assert.equal(talked.dirty, false);
    }
    // The answer of the agent alone asks for no save.
    log = { ...log, entries: [...log.entries, { type: "text", text: "Yes." }] };
    assert.equal(talked.dirty, false);
    // A document that takes another language keeps what the user said, still not saved.
    const from = history.document;
    await talked.create();
    log = {
      ...log,
      entries: [{ type: "user", prompt: "Hallo", chips: [] }],
    };
    talked.translate(createDocument(), from);
    assert.equal(history.document, from);
    assert.equal(log.entries.length, 1);
    assert.equal(talked.dirty, true);
  });

  it("leaves the project saved before as it was where a save breaks off", async () => {
    const file = path.join(folder, "Whole.promptline");
    const { history, opened, asked } = project({ save: file });
    assert.equal(await opened.save(), true);
    const before = readFileSync(file);
    history.commit(hide);
    // The file beside it can't be written, as on a full disk: here a folder has its name.
    mkdirSync(path.join(`${file}.part`, "full"), { recursive: true });
    assert.equal(await opened.save(), false);
    assert.match(asked.at(-1) ?? "", /couldn't be saved/);
    assert.deepEqual(readFileSync(file), before);
    assert.equal(opened.dirty, true);
  });

  it("keeps a version at each save with a change, opens one as a copy, and offers the last where the file doesn't open", async () => {
    const file = path.join(folder, "Versioned.promptline");
    const answers: Parameters<typeof project>[0] = { save: file };
    const { history, opened, asked } = project(answers);
    opened.versions = versionsIn(tempFolder("promptline-versions-"));
    opened.when = () => "12:00";
    assert.equal(await opened.save(), true);
    const before = history.document;
    history.commit(hide);
    assert.equal(await opened.save(), true);
    // Saved again without a change, it is no version that pushes out another.
    assert.equal(await opened.save(), true);
    const versions = opened.versions.of(file);
    assert.equal(versions.length, 2);
    // The earlier one opens without a file, so that the project stays as it is.
    const whole = readFileSync(file);
    assert.equal(await opened.openVersion(file, versions[1] as Version), true);
    assert.deepEqual(history.document, before);
    assert.equal(opened.file, null);
    assert.equal(opened.name, "Versioned (12:00)");
    assert.equal(opened.dirty, false);
    asked.length = 0;
    answers.save = null;
    assert.equal(await opened.save(), false);
    // Its name is one that a file may have.
    assert.deepEqual(asked, ["save Versioned (12_00).promptline"]);
    assert.deepEqual(readFileSync(file), whole);
    // A file that no longer opens: the last version instead, where the user wants it.
    writeFileSync(file, whole.subarray(0, 100));
    asked.length = 0;
    assert.equal(await opened.open(file), false);
    assert.equal(asked.length, 1);
    assert.match(
      asked[0] ?? "",
      /^earlier Versioned\.promptline couldn't be opened\. The file is damaged.*\n\nPromptline kept its version of 12:00\./,
    );
    answers.earlier = true;
    assert.equal(await opened.open(file, () => false), false);
    assert.equal(await opened.open(file), true);
    assert.equal(opened.name, "Versioned (12:00)");
    assert.equal(
      history.document.layers.find((layer) => layer.id === "engrave")?.visible,
      false,
    );
    // Changes that the user keeps hold a version back.
    history.undo();
    history.commit({
      ...hide,
      operations: [
        { type: "update-layer", id: "engrave", patch: { visible: true } },
      ],
    });
    assert.equal(await opened.openVersion(file, versions[1] as Version), false);
    // A version that is gone by then says so.
    const gone = project({});
    assert.equal(
      await gone.opened.openVersion(file, {
        file: path.join(folder, "gone"),
        saved: 0,
      }),
      false,
    );
    assert.match(gone.asked[0] ?? "", /^failed gone couldn't be opened/);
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

  it("offers what is left of a damaged project, and opens it as a copy without a file", async () => {
    const file = path.join(folder, "Damaged.promptline");
    const damaged = zip({
      "manifest.json": JSON.stringify({ format: "promptline" }),
      "document.json": JSON.stringify({
        ...welcomeDocument(),
        layers: [
          ...welcomeDocument().layers.map((layer, at) =>
            at === 0
              ? { ...layer, objects: ["ghost", ...layer.objects] }
              : layer,
          ),
        ],
      }),
    });
    writeFileSync(file, damaged);
    const answers: Parameters<typeof project>[0] = {};
    const { history, opened, asked } = project(answers);
    opened.versions = versionsIn(tempFolder("promptline-damaged-"));
    opened.when = () => "12:00";
    history.commit(hide);
    answers.unsaved = "discard";
    const before = history.document;
    // Neither: the drawing that is open stays.
    assert.equal(await opened.open(file), false);
    assert.equal(history.document, before);
    assert.match(
      asked.at(-1) ?? "",
      /^rest Damaged\.promptline couldn't be opened\. .*damaged[\s\S]*\d of \d objects can still be read\. Gone: ghost\. They open as a new drawing, and the file stays as it is\.$/,
    );
    answers.rest = true;
    assert.equal(await opened.open(file, () => false), false);
    assert.equal(await opened.open(file), true);
    assert.deepEqual(
      Object.keys(history.document.objects),
      Object.keys(welcomeDocument().objects),
    );
    assert.equal(opened.file, null);
    assert.equal(opened.name, "Damaged (rescued)");
    assert.deepEqual(readFileSync(file), Buffer.from(damaged));
    // The version kept of it is offered beside it, and comes first.
    await opened.versions.saved(file, packProject(before, "1.0.0"));
    answers.rest = "earlier";
    assert.equal(await opened.open(file), true);
    assert.match(
      asked.at(-1) ?? "",
      /kept its version of 12:00[\s\S]*objects can still be read[\s\S]* or earlier$/,
    );
    assert.equal(opened.name, "Damaged (12:00)");
    // One that a newer Promptline wrote is for that, not to be opened in part.
    asked.length = 0;
    answers.unsaved = "discard";
    writeFileSync(
      file,
      zip({
        "manifest.json": JSON.stringify({ format: "promptline" }),
        "document.json": JSON.stringify({ ...welcomeDocument(), version: 99 }),
      }),
    );
    assert.equal(await opened.open(file), false);
    assert.match(asked.at(-1) ?? "", /^earlier .*A newer Promptline saved it/);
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

  it("imports the shapes of an SVG onto new layers by what the file says of them, as one step, and says what it left out", async () => {
    const file = path.join(folder, "Plate.svg");
    writeFileSync(
      file,
      '<svg width="100mm" height="50mm" viewBox="0 0 100 50"><rect width="10" height="10" fill="none" stroke="red"/><circle cx="50" cy="25" r="5"/><text>Hi</text></svg>',
    );
    const { history, opened, asked, shown } = project({ importFrom: file });
    const heard: unknown[] = [];
    opened.imported = (come) => heard.push(come);
    assert.equal(await opened.run("import"), true);
    assert.deepEqual(
      history.document.layers
        .slice(-2)
        .map(({ id, name, process, objects }) => [id, name, process, objects]),
      [
        ["layer-2", "Filled areas (Plate)", "engrave-vector", ["ellipse-1"]],
        ["layer-3", "Red lines (Plate)", "cut", ["rect-1"]],
      ],
    );
    // The window shows what is done with it.
    assert.deepEqual(heard, [
      { file: "Plate.svg", layers: ["layer-2", "layer-3"] },
    ]);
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
    assert.deepEqual(again.history.document.layers.at(-1)?.objects, ["rect-2"]);
    assert.equal(again.history.document.layers.at(-1)?.id, "layer-5");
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
    assert.equal(top?.process, "cut");
    assert.deepEqual(top?.objects, ["ellipse-1"]);
    assert.deepEqual(asked, ["import"]);
  });

  it("imports a picture onto a layer for raster engraving, in the middle of the plate and as large as it is sharp", async () => {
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
    const { width, height } = history.document.artboard;
    assert.deepEqual(photo.transform, [
      1,
      0,
      0,
      1,
      Math.round((width - 0.26) * 50) / 100,
      Math.round((height - 0.26) * 50) / 100,
    ]);
    assert.equal(
      photo.src,
      `data:image/png;base64,${pixel.toString("base64")}`,
    );
    assert.deepEqual(asked, ["import"]);
  });

  it("imports a picture without its clear rim, what it shows where the whole picture had it", async () => {
    // 40 × 20 pixels, clear but for 12 × 6 of them.
    const rgba = new Uint8Array(40 * 20 * 4);
    for (let y = 4; y < 10; y += 1) {
      rgba.fill(255, (y * 40 + 10) * 4, (y * 40 + 22) * 4);
    }
    const file = path.join(folder, "Logo.png");
    writeFileSync(file, encodePng({ width: 40, height: 20, rgba }));
    const { history, opened } = project({ importFrom: file });
    assert.equal(await opened.import(), true);
    const top = history.document.layers.at(-1);
    const logo = history.document.objects[top?.objects[0] as string];
    assert.ok(logo?.kind === "image");
    // 96 dpi: 40 pixels are 10.58 mm.
    const near = (value: number, aim: number) =>
      assert.ok(Math.abs(value - aim) < 0.01, `${value} for ${aim}`);
    near(logo.width, (12 / 40) * 10.58);
    near(logo.height, (6 / 20) * 5.29);
    const { width, height } = history.document.artboard;
    near(logo.transform[4], (width - 10.58) / 2 + 10.58 / 4);
    near(logo.transform[5], (height - 5.29) / 2 + 5.29 / 5);
  });

  it("imports a WebP as the PNG or the JPEG that the window makes of it, and says why where it can't", async () => {
    // A WebP as far as its frame goes, which the window reads.
    const sticker = Buffer.from("RIFF\0\0\0\0WEBPVP8L", "latin1");
    const file = path.join(folder, "Sticker.webp");
    writeFileSync(file, sticker);
    const pixel = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    );
    const { history, opened, asked } = project({ importFrom: file });
    const given: Uint8Array[] = [];
    opened.convertWebp = async (bytes) => {
      given.push(bytes);
      return { bytes: new Uint8Array(pixel), ending: "png" };
    };
    assert.equal(await opened.import(), true);
    assert.deepEqual(given, [new Uint8Array(sticker)]);
    const top = history.document.layers.at(-1);
    assert.deepEqual([top?.name, top?.process], ["Sticker", "engrave-raster"]);
    const picture = history.document.objects[top?.objects[0] as string];
    assert.ok(picture?.kind === "image");
    assert.equal(picture.name, "Sticker");
    assert.equal(
      picture.src,
      `data:image/png;base64,${pixel.toString("base64")}`,
    );
    assert.deepEqual(asked, ["import"]);
    // Without a window that reads it, nothing comes in, and the user learns why.
    const failing = dialogs({ importFrom: file });
    failing.fake.failed = async (message, detail) => {
      failing.asked.push(`failed ${message} ${detail}`);
    };
    const without = new History(welcomeDocument());
    assert.equal(
      await new Project(without, failing.fake, "0.1.0", () => {}).import(),
      false,
    );
    assert.equal(
      failing.asked.at(-1),
      "failed Sticker.webp couldn't be imported. Promptline reads a WebP through its window, which couldn't read this one: the window of Promptline isn't open.",
    );
    assert.equal(without.canUndo, false);
  });

  it("imports a photo of a phone, stored lying, upright as the window writes it, else as it is", async () => {
    // A JPEG of 4 × 3 pixels whose Exif says to turn it by a quarter.
    const frame = (width: number, height: number) =>
      `ffc0001108${[height, width].map((side) => side.toString(16).padStart(4, "0")).join("")}03`;
    const lying = Buffer.from(
      `ffd8ffe100224578696600004d4d002a0000000800010112000300000001000600000000${"0000"}${frame(4, 3)}`,
      "hex",
    );
    const upright = Buffer.from(`ffd8${frame(3, 4)}`, "hex");
    const file = path.join(folder, "IMG_1.jpg");
    writeFileSync(file, lying);
    const { history, opened } = project({ importFrom: file });
    opened.convertWebp = async () => ({
      bytes: new Uint8Array(upright),
      ending: "jpg",
    });
    const picture = () => {
      const top = history.document.layers.at(-1);
      const object = history.document.objects[top?.objects[0] as string];
      assert.ok(object?.kind === "image");
      return object;
    };
    assert.equal(await opened.import(), true);
    assert.ok(picture().height > picture().width);
    assert.equal(
      picture().src,
      `data:image/jpeg;base64,${upright.toString("base64")}`,
    );
    // Where the window can't, it comes in as it is.
    opened.convertWebp = async () => ({ unavailable: "closed" });
    assert.equal(await opened.import(), true);
    assert.equal(
      picture().src,
      `data:image/jpeg;base64,${lying.toString("base64")}`,
    );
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
    const large = dialogs({ importFrom: huge });
    large.fake.failed = async (message, detail) => {
      large.asked.push(`${message} ${detail}`);
    };
    const german = new Project(
      new History(welcomeDocument()),
      large.fake,
      "0.1.0",
      () => {},
      textOf("de"),
    );
    assert.equal(await german.import(), false);
    assert.equal(
      large.asked.at(-1),
      "„huge.svg“ konnte nicht importiert werden. Sie hat 21 MB, und Promptline liest bis zu 20 MB.",
    );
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
      /warned Old\.svg lacks 1 text\. These texts have no outline.*: Title\./,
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

  it("hands on what the thread that opened a project read and worked out of it", async () => {
    const file = path.join(folder, "Boxed.promptline");
    writeFileSync(file, packProject(welcomeDocument(), "0.1.0"));
    // The boxes that the thread gives, told apart from those worked out here by an x of 1234.
    const opening = async (answer: "all" | "none" | "fails") => {
      const asked: string[] = [];
      const work: Work = {
        run: async (job, input, progress) => {
          asked.push(job);
          if (job !== "openedAhead") {
            return inlineWork.run(job, input, progress);
          }
          if (answer === "fails") {
            throw new Error("The thread ended.");
          }
          const tell = progress as ((boxes: Float64Array) => void) | undefined;
          const made = await inlineWork.run(
            "openedAhead",
            input as number,
            (boxes) => {
              boxes[1] = 1234;
              if (answer === "all") {
                tell?.(boxes);
              }
            },
          );
          return (answer === "all" ? made : null) as never;
        },
      };
      const history = new History(welcomeDocument());
      const opened = new Project(
        history,
        dialogs({ open: file }).fake,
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
      const heard: unknown[] = [];
      let number = -1;
      opened.opened = (document, json) => {
        assert.deepEqual(fromJson(json), document);
        number = json.opening;
        heard.push(document);
      };
      const done = new Promise<void>((resolve) => {
        opened.ahead = (worked) => {
          assert.equal(worked.opening, number);
          if ("boxes" in worked) {
            heard.push("boxes");
          } else {
            heard.push(worked.ahead ? "ahead" : "nothing");
            setTimeout(resolve, 20);
          }
        };
      });
      assert.equal(await opened.run("open"), true);
      // The document that the window hears of is the one worked on.
      assert.equal(heard[0], history.document);
      await done;
      const [first] = Object.values(history.document.objects);
      return {
        asked,
        heard: heard.slice(1),
        x: boxOf(first as DrawObject)?.x,
      };
    };
    const seeded = await opening("all");
    assert.deepEqual(seeded.asked, ["open", "openedAhead"]);
    assert.deepEqual(seeded.heard, ["boxes", "ahead"]);
    assert.equal(seeded.x, 1234);
    // Without them from the thread, the boxes are worked out here as before.
    const worked = boxOf(
      Object.values(welcomeDocument().objects)[0] as DrawObject,
    )?.x;
    assert.notEqual(worked, 1234);
    for (const answer of ["none", "fails"] as const) {
      const without = await opening(answer);
      assert.deepEqual([without.heard, without.x], [["nothing"], worked]);
    }
  });

  /** A project of xTool Studio for the X1 with a path to cut and a display of another kind. */
  const xs = (name: string, displays = 2) => {
    const file = path.join(folder, name);
    writeFileSync(
      file,
      zip({
        "devices/device-X1-1.json": JSON.stringify({ extId: "X1" }),
        "canvases/c1/displays-0.json": JSON.stringify({
          displays: [
            {
              id: "a",
              type: "PATH",
              dPath: "M0 0 L10 0 L10 10 Z",
              transform: [1, 0, 0, 1, 100, 20],
              customData: { processingType: "VECTOR_CUTTING" },
            },
            { id: "b", type: "STAR" },
          ].slice(2 - displays),
        }),
      }),
    );
    return file;
  };

  it("opens a project of xTool Studio as a document without a file, named after it, and says what it left out", async () => {
    const file = xs("Muster.xs");
    const { history, opened, asked } = project({ open: file });
    assert.equal(await opened.run("open"), true);
    assert.equal(opened.title, "Muster");
    assert.equal(opened.file, null);
    assert.equal(opened.pristine, false);
    assert.equal(history.document.artboard.machine, "x1");
    assert.deepEqual(
      history.document.layers.map((layer) => [layer.name, layer.process]),
      [["Cut", "cut"]],
    );
    assert.deepEqual(asked, [
      "open",
      "warned Muster.xs came in without some of its elements. Promptline doesn't draw these yet: STAR.",
    ]);
    // Parked in a tab, it keeps its name; saving asks where, as Promptline.
    assert.equal(opened.describe(opened.park(), 0).name, "Muster");
    const german = new Project(
      new History(createDocument()),
      dialogs({}).fake,
      "0.1.0",
      () => {},
      textOf("de"),
    );
    assert.equal(await german.open(xs("Probe.xs", 1)), true);
    assert.equal(german.title, "Probe");
  });

  it("says why a project of xTool Studio doesn't open, and leaves one too large unread", async () => {
    const broken = path.join(folder, "Broken.xs");
    writeFileSync(broken, "Probe");
    const huge = path.join(folder, "Huge.xs");
    writeFileSync(huge, "");
    truncateSync(huge, MAX_XS + 1);
    for (const file of [broken, huge, path.join(folder, "Gone.xs")]) {
      const failing = project({ open: file });
      assert.equal(await failing.opened.run("open"), false);
      assert.equal(
        failing.asked.at(-1),
        `failed ${path.basename(file)} couldn't be opened.`,
      );
      assert.equal(failing.opened.title, "Untitled");
    }
  });

  /** A project of xTool Creative Space with a path to cut and a display of another kind. */
  const xcs = (
    name: string,
    displays: unknown[] = [{ id: "b", type: "STAR" }],
  ) => {
    const file = path.join(folder, name);
    writeFileSync(
      file,
      JSON.stringify({
        canvasId: "c1",
        extId: "M1Ultra",
        canvas: [
          {
            id: "c1",
            displays: [
              {
                id: "a",
                type: "PATH",
                dPath: "M0 0 L10 0 L10 10 Z",
                offsetX: 100,
                offsetY: 20,
              },
              ...displays,
            ],
          },
        ],
        device: {
          data: {
            dataType: "Map",
            value: [
              [
                "c1",
                {
                  mode: "LASER_PLANE",
                  displays: {
                    dataType: "Map",
                    value: [
                      [
                        "a",
                        {
                          processingType: "VECTOR_CUTTING",
                          data: {
                            VECTOR_CUTTING: {
                              materialType: "customize",
                              parameter: {
                                customize: { power: 80, speed: 8, repeat: 1 },
                              },
                            },
                          },
                        },
                      ],
                    ],
                  },
                },
              ],
            ],
          },
        },
      }),
    );
    return file;
  };

  it("opens and imports a project of xTool Creative Space as one of xTool Studio, and says why one doesn't open", async () => {
    const { history, opened, asked } = project({ open: xcs("Alt.xcs") });
    assert.equal(await opened.run("open"), true);
    assert.equal(opened.title, "Alt");
    assert.equal(opened.file, null);
    assert.deepEqual(
      history.document.layers.map((layer) => [
        layer.name,
        layer.process,
        layer.laser,
      ]),
      [["Cut", "cut", { power: 80, speed: 8, passes: 1 }]],
    );
    assert.deepEqual(asked, [
      "open",
      "warned Alt.xcs came in without some of its elements. Promptline doesn't draw these yet: STAR.",
    ]);
    const imported = project({ importFrom: xcs("Flieger.XCS", []) });
    assert.equal(await imported.opened.run("import"), true);
    assert.equal(imported.history.steps.at(-1)?.label, "Import Flieger");
    const broken = path.join(folder, "Broken.xcs");
    writeFileSync(broken, "PK");
    const failing = project({ open: broken });
    assert.equal(await failing.opened.run("open"), false);
    assert.equal(failing.asked.at(-1), "failed Broken.xcs couldn't be opened.");
  });

  it("imports a project of xTool Studio onto layers of its own as one step, and refuses one without objects", async () => {
    const { history, opened, asked } = project({ importFrom: xs("Muster.xs") });
    assert.equal(await opened.run("import"), true);
    assert.deepEqual(history.document.layers.at(-1)?.name, "Muster");
    assert.equal(history.steps.at(-1)?.label, "Import Muster");
    assert.equal(history.document.artboard.width, 300);
    assert.equal(asked.length, 2);
    const empty = project({ importFrom: xs("Empty.xs", 1) });
    assert.equal(await empty.opened.import(), false);
    assert.equal(empty.asked.at(-1), "failed Empty.xs couldn't be imported.");
    assert.equal(empty.history.canUndo, false);
    const broken = path.join(folder, "Broken.XS");
    writeFileSync(broken, "Probe");
    assert.equal(await project({}).opened.import(broken), false);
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
    assert.deepEqual(
      unpackProjectFile(
        packTabs([{ document: history.document, chat }], "0.1.0"),
      ).chat,
      chat,
    );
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

  it("says in the language of the window why a file doesn't open, and what of one that opens stayed behind", async () => {
    const file = path.join(folder, "Kiste.promptline");
    const said: string[] = [];
    const open = async (bytes: Uint8Array | null) => {
      rmSync(file, { force: true });
      if (bytes) {
        writeFileSync(file, bytes);
      }
      said.length = 0;
      const history = new History(createDocument());
      const say = async (message: string, detail: string) => {
        said.push(message, ...detail.split("\n"));
      };
      const opened = new Project(
        history,
        { ...dialogs({}).fake, failed: say, warned: say },
        "1.9.0",
        () => {},
        textOf("de"),
      );
      return (await opened.open(file)) ? opened : null;
    };
    /** The project with its document or its manifest changed, as another Promptline or a disk leaves it. */
    const changed = (
      name: string,
      change: (data: Record<string, unknown>) => unknown,
    ) => {
      const files = unzipSync(packProject(welcomeDocument(), "1.10.0"));
      const data = JSON.parse(new TextDecoder().decode(files[name]));
      return zipSync({
        ...files,
        [name]: strToU8(JSON.stringify(change(data))),
      });
    };
    assert.equal(await open(null), null);
    assert.deepEqual(said, [
      "„Kiste.promptline“ konnte nicht geöffnet werden.",
      "Die Datei oder ihr Ordner ist nicht da, oder ihr Datenträger ist nicht verbunden.",
    ]);
    // Cut off, as by a copy that broke off.
    const whole = packProject(welcomeDocument(), "1.10.0");
    assert.equal(await open(whole.subarray(0, whole.length / 2)), null);
    assert.match(said[1] ?? "", /^Die Datei ist beschädigt/);
    // Of a newer Promptline: the document in a newer format, or with what this one doesn't know.
    const newer = /^Ein neueres Promptline hat sie gespeichert\./;
    for (const patch of [{ version: FORMAT_VERSION + 1 }, { units: "nm" }]) {
      assert.equal(
        await open(changed("document.json", (data) => ({ ...data, ...patch }))),
        null,
      );
      assert.match(said[1] ?? "", newer);
    }
    // One that opens says what a save would take out of the file.
    const more = await open(
      changed("document.json", (data) => ({ ...data, holograms: [1] })),
    );
    assert.ok(more);
    assert.equal(more.file, file);
    assert.equal(more.dirty, false);
    assert.equal(
      said[0],
      "„Kiste.promptline“ ist offen, aber nicht alles kam herein.",
    );
    assert.match(
      said[1] ?? "",
      /^Promptline 1\.10\.0 hat die Datei gespeichert\./,
    );
    assert.match(
      said[2] ?? "",
      /„Speichern unter …“ lässt die Datei, wie sie ist\.$/,
    );
    // One that the disk damaged and whose chat is gone says so.
    const files = unzipSync(whole);
    const hurt = zipSync({ ...files, "chat.json": strToU8("{") });
    const name = Buffer.from(hurt).lastIndexOf("manifest.json");
    // The checksum of the manifest in the directory of the zip, 30 bytes before its name.
    hurt[name - 30] = (hurt[name - 30] as number) ^ 1;
    assert.ok(await open(hurt));
    assert.match(said[1] ?? "", /^Teile der Datei sind beschädigt/);
    assert.equal(said[2], "Ihr Chat ließ sich nicht lesen.");
    assert.equal(said.length, 4);
    // A project as it should be says nothing, whichever Promptline wrote it.
    assert.ok(await open(whole));
    assert.deepEqual(said, []);
    // Nor does one whose parts say nothing: one plate, no groups, or what is none.
    const bare = { plates: 1, groups: {}, holograms: [], lasers: null };
    assert.ok(
      await open(changed("document.json", (data) => ({ ...data, ...bare }))),
    );
    assert.deepEqual(said, []);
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

describe("a job for xTool Studio without power and speed", () => {
  it("is asked about once, by the names of its layers, before anything is written", async () => {
    const folder = tempFolder("promptline-values-");
    const save = path.join(folder, "Box");
    const files = () => readdirSync(folder).filter((name) => /xs$/.test(name));
    // The user goes back to choose the material: nothing opens and nothing is saved.
    const back = project({ save, folder, withoutValues: false });
    assert.equal(await back.opened.openInXtool(), null);
    assert.equal(await back.opened.saveXtool(), null);
    assert.deepEqual(files(), []);
    const questions = back.asked.filter((each) => /no power/.test(each));
    assert.equal(questions.length, 2);
    assert.match(
      questions[0] as string,
      /^open 2 layers have no power and no speed\. Without values: Cut \(Cut\), Engrave \(Engrave\)\. xTool Studio would start there with 1 % of the power at 20 mm\/s/,
    );
    assert.match(questions[1] as string, /^save 2 layers/);
    // All the same: asked once for these layers, however often they go out.
    const on = project({ save, folder, withoutValues: true });
    assert.equal((await on.opened.saveXtool())?.length, 1);
    assert.equal((await on.opened.saveXtool())?.length, 1);
    assert.equal(on.asked.filter((each) => /no power/.test(each)).length, 1);
    // Where the user told the agent so, the window asks nothing.
    const told = project({ save, folder, withoutValues: false });
    assert.equal((await told.opened.saveXtool(true))?.length, 1);
    // With the values of a material, nobody is asked.
    const ready = project({ save, folder, withoutValues: false });
    ready.history.commit({
      label: "Values",
      author: { kind: "user" },
      operations: ready.history.document.layers.map(({ id }) => ({
        type: "update-layer",
        id,
        patch: { laser: { power: 40, speed: 100, passes: 1 } },
      })),
    });
    assert.equal((await ready.opened.saveXtool())?.length, 1);
  });
});

describe("the plates of an order, saved", () => {
  it("go each into a file of xTool Studio in the folder chosen, never over another file", async () => {
    const folder = tempFolder("promptline-plates-");
    const plate = welcomeDocument();
    const { opened, asked } = project({ folder });
    // Nothing to save asks for nothing.
    assert.equal(await opened.savePlates([]), null);
    assert.deepEqual(asked, []);
    const files = await opened.savePlates([plate, plate]);
    assert.deepEqual(
      files?.map((file) => path.basename(file)),
      ["Untitled – plate 1 of 2.xs", "Untitled – plate 2 of 2.xs"],
    );
    assert.deepEqual(asked, ["folder"]);
    // Each is a project of xTool Studio, a zip.
    const bytes = readFileSync(files?.[0] as string);
    assert.deepEqual([...bytes.subarray(0, 2)], [0x50, 0x4b]);
    // Saved again, the files of before stay, and the new ones take a number.
    const again = await opened.savePlates([plate, plate]);
    assert.deepEqual(
      again?.map((file) => path.basename(file)),
      ["Untitled – plate 1 of 2 (2).xs", "Untitled – plate 2 of 2 (2).xs"],
    );
    // One plate is named after the project alone.
    const one = await opened.savePlates([plate]);
    assert.equal(path.basename(one?.[0] as string), "Untitled.xs");
    assert.equal(readdirSync(folder).length, 5);
    // A cancelled folder saves nothing.
    assert.equal(await project({}).opened.savePlates([plate]), null);
    // A folder that can't be written says why, once, while the next plate was made.
    const lost = project({ folder: path.join(folder, "missing", "deep") });
    assert.equal(await lost.opened.savePlates([plate, plate]), null);
    assert.equal(
      lost.asked.filter((said) => said.startsWith("failed")).length,
      1,
    );
    assert.ok(
      lost.asked.includes(
        "failed The files for xTool Studio couldn't be saved.",
      ),
    );
    // A plate that can't be written after one that was takes that one away again: with
    // its own name, the name of the file is longer than any system lets one be.
    const half = project({ folder });
    half.opened.resume({
      file: null,
      named: { title: "x".repeat(225) },
      saved: 0,
    });
    assert.equal(
      await half.opened.savePlates([plate, plate], ["", "x".repeat(300)]),
      null,
    );
    assert.equal(readdirSync(folder).length, 5);
    assert.ok(
      half.asked.includes(
        "failed The files for xTool Studio couldn't be saved.",
      ),
    );
    // A cut whose kerf the window can't make up for stops the files, and says why.
    const kerfed = applyAll(plate, [
      { type: "update-layer", id: "layer-1", patch: { kerf: 0.1 } },
    ]).document;
    const answered = dialogs({ folder });
    const refusing = new Project(
      new History(plate),
      answered.fake,
      "0.1.0",
      () => {},
      undefined,
      undefined,
      undefined,
      async () => ({ unavailable: "no window" }),
    );
    // No plate is written before every kerf is made up for: an order is saved whole or
    // not at all.
    assert.equal(await refusing.savePlates([plate, kerfed]), null);
    assert.ok(
      answered.asked.includes(
        "failed The files for xTool Studio couldn't be saved.",
      ),
    );
    assert.equal(readdirSync(folder).length, 5);
  });

  it("are made and zipped a few at once, and written in their order", async () => {
    const folder = tempFolder("promptline-plates-at-once-");
    const plate = welcomeDocument();
    const { fake } = dialogs({ folder });
    let making = 0;
    let most = 0;
    // Each plate made a tick later, so that the next ones start meanwhile.
    const work: Work = {
      run: async (job, input, progress) => {
        if (job !== "xs") {
          return inlineWork.run(job, input, progress);
        }
        making += 1;
        most = Math.max(most, making);
        await new Promise((go) => setTimeout(go, 1));
        making -= 1;
        return inlineWork.run(job, input, progress);
      },
    };
    const opened = new Project(
      new History(plate),
      fake,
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
    const count = PLATES_AT_ONCE + 2;
    const files = await opened.savePlates(
      Array.from({ length: count }, () => plate),
    );
    assert.equal(most, PLATES_AT_ONCE);
    assert.deepEqual(
      files?.map((file) => path.basename(file)),
      Array.from(
        { length: count },
        (_, at) => `Untitled – plate ${at + 1} of ${count}.xs`,
      ),
    );
    // A plate that can't be made fails the save, which the user is told, and takes the
    // plate written before it away.
    const answered = dialogs({ folder });
    let plates = 0;
    const failing = new Project(
      new History(plate),
      answered.fake,
      "0.1.0",
      () => {},
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      {
        run: async (job, input, progress) => {
          plates += job === "xs" ? 1 : 0;
          if (job === "xs" && plates > 1) {
            throw new Error("No thread");
          }
          return inlineWork.run(job, input, progress);
        },
      },
    );
    assert.equal(await failing.savePlates([plate, plate]), null);
    assert.ok(
      answered.asked.includes(
        "failed The files for xTool Studio couldn't be saved.",
      ),
    );
    assert.equal(readdirSync(folder).length, count);
  });
});

describe("a PDF imported into the project", () => {
  const folder = tempFolder("promptline-pdf-");

  /** A project whose dialogs record what they say in full, in German where asked. */
  function pdfProject(
    start: Document = welcomeDocument(),
    locale: "en" | "de" = "en",
  ) {
    const history = new History(start);
    const asked: string[] = [];
    const { fake } = dialogs({});
    const opened = new Project(
      history,
      {
        ...fake,
        failed: async (message, detail) => {
          asked.push(`failed ${message} ${detail}`);
        },
        warned: async (message, detail) => {
          asked.push(`warned ${message} ${detail}`);
        },
      },
      "0.1.0",
      () => {},
      textOf(locale),
    );
    return { history, opened, asked };
  }

  const helvetica = (texts: readonly string[]) =>
    pagesPdf(
      [
        {
          width: 100,
          height: 100,
          content: texts
            .map(
              (each, at) =>
                `BT /F1 10 Tf 10 ${10 + at * 10} Td (${each}) Tj ET`,
            )
            .join("\n"),
          resources: `/Font << /F1 ${ref(0)} >>`,
        },
      ],
      ["<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"],
    );

  it("imports a PDF of File → Import true to size, onto a layer of its colour on the plate shown", async () => {
    const file = path.join(folder, "Template.pdf");
    writeFileSync(file, sizedPdf());
    const { history, opened, asked } = pdfProject();
    assert.equal(await opened.import(file), true);
    const layer = history.document.layers.at(-1);
    assert.equal(layer?.name, "Template");
    assert.equal(layer?.process, "none");
    const rect = history.document.objects[layer?.objects[0] as string];
    assert.ok(rect?.kind === "rect");
    assert.deepEqual(
      [rect.width, rect.height, rect.transform[4], rect.transform[5]],
      [100, 50, 10, 10],
    );
    // One step, which undo takes back, and nothing to say.
    assert.deepEqual(asked, []);
    history.undo();
    assert.equal(
      history.document.layers.at(-1)?.name,
      welcomeDocument().layers.at(-1)?.name,
    );
  });

  it("says what came in changed: clips, dashes, and text without an outline", async () => {
    const { opened, asked } = pdfProject();
    assert.equal(await opened.importPdf("Clips.pdf", clippedPdf()), true);
    assert.match(
      asked[0] ?? "",
      /^warned Clips\.pdf came in with some changes\. 1 path reaches beyond a clip and came in whole\.$/,
    );
    const dashed = pdfProject();
    assert.equal(
      await dashed.opened.importPdf(
        "Dash.pdf",
        pagesPdf([
          { width: 50, height: 50, content: "[3 1] 0 d 0 0 m 50 50 l S" },
        ]),
      ),
      true,
    );
    assert.match(
      dashed.asked[0] ?? "",
      /Dashed lines came in solid, on a layer of their own: /,
    );
    const text = pdfProject(welcomeDocument(), "de");
    assert.equal(await text.opened.importPdf("Text.pdf", textPdf()), true);
    assert.match(
      text.asked[0] ?? "",
      /^warned „Text\.pdf“ kam mit einigen Änderungen\. Text ohne Kontur blieb draußen, weil das PDF seine Schrift nicht enthält: Hello\./,
    );
  });

  it("puts further pages onto new plates, and names the pages that stay out", async () => {
    const many = pagesPdf(
      Array.from({ length: 52 }, () => ({
        width: 20,
        height: 20,
        content: "0 0 m 10 10 l S",
      })),
    );
    const { history, opened, asked } = pdfProject();
    assert.equal(await opened.importPdf("Many.pdf", many), true);
    assert.equal(history.document.plates, 50);
    assert.match(
      asked[0] ?? "",
      /Pages 51, 52 stayed out: a drawing has 50 plates at most/,
    );
  });

  it("pastes the data of a PDF as a pasted PDF, and imports a file of one by its name", async () => {
    const file = path.join(folder, "Copied.pdf");
    writeFileSync(file, twoPagesPdf());
    const { history, opened } = pdfProject();
    assert.equal(await opened.import(file), true);
    assert.equal(history.document.plates, 2);
    assert.deepEqual(
      history.document.layers.slice(-2).map((layer) => layer.name),
      ["Copied #ff0000", "Copied #0000ff"],
    );
    assert.equal(await opened.pastePdf(sizedPdf()), true);
    assert.equal(history.document.layers.at(-1)?.name, "Pasted PDF");
  });

  it("says why a PDF doesn't come in, and changes nothing", async () => {
    const cases: [string, Uint8Array, RegExp][] = [
      [
        "Old.ai",
        new TextEncoder().encode("%!PS-Adobe-3.0"),
        /Old\.ai couldn't be imported\. It holds no PDF: save it in Illustrator/,
      ],
      [
        "Fake.pdf",
        new TextEncoder().encode("Hello"),
        /Fake\.pdf couldn't be imported\. It holds no PDF\.$/,
      ],
      [
        "Locked.pdf",
        lockedPdf(),
        /locked by a password: open it in a PDF viewer/,
      ],
      [
        "Broken.pdf",
        new TextEncoder().encode("%PDF-1.7\nnothing"),
        /The PDF can't be read/,
      ],
      [
        "Blank.pdf",
        pagesPdf([{ width: 10, height: 10, content: "" }]),
        /It has no shapes that Promptline can draw\.$/,
      ],
      [
        "Words.pdf",
        helvetica([
          "One",
          "Two",
          "Three",
          "Four",
          "Five",
          "Six",
          "Seven",
          "Eight",
          "Nine",
          "Ten",
          "Eleven",
        ]),
        /It has no shapes that Promptline can draw\.\n\nText without an outline stayed out, as the PDF doesn't hold its font: One, Two, Three, Four, Five, Six, Seven, Eight, Nine, Ten, …\./,
      ],
      [
        "Huge.pdf",
        pagesPdf([
          {
            width: 10,
            height: 10,
            content: "0 0 m 1 1 l S\n".repeat(MAX_PDF_OBJECTS + 1),
          },
        ]),
        /Page 1 has 20001 paths and pictures/,
      ],
    ];
    for (const [name, bytes, why] of cases) {
      const { history, opened, asked } = pdfProject();
      assert.equal(await opened.importPdf(name, bytes), false, name);
      assert.match(asked[0] ?? "", why, name);
      assert.equal(history.canUndo, false, name);
    }
    // A file of File → Import that isn't a PDF, as its name says it is.
    const file = path.join(folder, "Plain.pdf");
    writeFileSync(file, "plain text");
    const plain = pdfProject();
    assert.equal(await plain.opened.import(file), false);
    assert.match(
      plain.asked[0] ?? "",
      /Plain\.pdf couldn't be imported\. It holds no PDF\./,
    );
  });
});
