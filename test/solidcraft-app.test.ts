import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { after, describe, it } from "node:test";
import { type ElectronApi, startApp } from "../src/main/app.ts";
import { fileKey, type PictureCodec } from "../src/main/chat-pictures.ts";
import { MaterialStore } from "../src/main/material-store.ts";
import type { McpOptions } from "../src/main/mcp/server.ts";
import type { ReadBack } from "../src/main/solidcraft/back.ts";
import type {
  BuildResult,
  SolidcraftHost,
  ViewAsk,
} from "../src/main/solidcraft/build.ts";
import type { CapturedView } from "../src/main/solidcraft/views.ts";
import type { ChatEntry, ChatLog } from "../src/shared/chat-log.ts";
import type { Document } from "../src/shared/document/model.ts";
import { textOf } from "../src/shared/i18n.ts";
import { tempFolder } from "./temp.ts";

type Listener = (...args: never[]) => unknown;

/** A menu item as the app builds it, with its items below it. */
interface Item {
  readonly label?: string;
  readonly click?: () => void;
  readonly submenu?: readonly Item[];
}

/** The item of a menu by its label, however deep it lies. */
function itemOf(items: readonly Item[], label: string): Item | undefined {
  for (const item of items) {
    if (item.label === label) {
      return item;
    }
    const inner = item.submenu && itemOf(item.submenu, label);
    if (inner) {
      return inner;
    }
  }
  return undefined;
}

/**
 * The parts of Electron that the app uses, as far as these tests need them: its windows,
 * which note what is sent to them, its handlers, its menus and a codec of pictures.
 */
/**
 * Where the save dialog of the fake app saves the project, as the user chooses it; null
 * where the user cancels it.
 */
let savedAs: string | null = null;

/** A folder of its own for a project that a test saves, and the project's file in it. */
function savingIn(): { folder: string; file: string } {
  const folder = tempFolder("promptline-solidcraft-app-");
  const file = path.join(folder, "Box.promptline");
  savedAs = file;
  return { folder, file };
}

function fakeElectron(codec?: PictureCodec) {
  const handlers = new Map<string, Listener>();
  const sent: unknown[][] = [];
  const windows: BrowserWindow[] = [];
  const menus: { template: Item[] }[] = [];
  const applicationMenus: unknown[] = [];
  let ready: () => void = () => {};

  class BrowserWindow {
    static getAllWindows = () => windows;
    static getFocusedWindow = () => windows[0] ?? null;
    static fromWebContents = () => windows[0] ?? null;
    readonly listeners = new Map<string, Listener>();
    webContents = {
      id: 1,
      send: (...args: unknown[]) => sent.push(args),
      on: () => {},
      once: () => {},
      removeListener: () => {},
      isLoading: () => true,
      getURL: () => "",
    };
    constructor() {
      windows.push(this);
    }
    isDestroyed() {
      return false;
    }
    removeListener() {}
    once() {}
    maximize() {}
    show() {}
    isMaximized() {
      return false;
    }
    isMinimized() {
      return false;
    }
    restore() {}
    focus() {}
    isFullScreen() {
      return false;
    }
    setFullScreen() {}
    getNormalBounds() {
      return { x: 10, y: 20, width: 1000, height: 700 };
    }
    getBounds() {
      return { x: 10, y: 20, width: 1000, height: 700 };
    }
    getParentWindow() {
      return null;
    }
    setContentSize() {}
    loadURL() {
      return Promise.resolve();
    }
    loadFile() {
      return Promise.resolve();
    }
    destroy() {}
    on(event: string, listener: Listener) {
      this.listeners.set(event, listener);
    }
    close() {}
    setDocumentEdited() {}
    setRepresentedFilename() {}
  }

  const electron = {
    app: {
      isPackaged: false,
      enableSandbox: () => {},
      on: () => {},
      quit: () => {},
      getVersion: () => "0.1.0",
      getLocale: () => "en-US",
      whenReady: () =>
        new Promise<void>((resolve) => {
          ready = resolve;
        }),
    },
    BrowserWindow,
    ipcMain: {
      handle: (channel: string, handler: Listener) =>
        handlers.set(channel, handler),
      on: () => {},
      removeListener: () => {},
    },
    net: { fetch: () => Promise.resolve(new Response("file")) },
    protocol: {
      registerSchemesAsPrivileged: () => {},
      handle: () => {},
    },
    session: {
      defaultSession: { setPermissionRequestHandler: () => {} },
    },
    systemPreferences: { getAccentColor: () => "ff2d55ff" },
    nativeTheme: { themeSource: "system" },
    screen: {
      getAllDisplays: () => [
        { workArea: { x: 0, y: 0, width: 1920, height: 1040 } },
      ],
    },
    Menu: {
      buildFromTemplate: (template: Item[]) => {
        const menu = { template, popup: () => {} };
        menus.push(menu);
        return menu;
      },
      setApplicationMenu: (menu: unknown) => applicationMenus.push(menu),
    },
    dialog: {
      showSaveDialog: async () =>
        savedAs ? { canceled: false, filePath: savedAs } : { canceled: true },
      showOpenDialog: async () => ({ canceled: true, filePaths: [] }),
      showMessageBox: async () => ({ response: 2 }),
    },
    clipboard: {
      read: async () => [],
      readText: async () => "",
      write: async () => {},
      writeText: async () => {},
    },
    ClipboardItem: class {},
    autoUpdater: {
      autoDownload: true,
      autoInstallOnAppQuit: false,
      on: () => {},
      checkForUpdates: () => Promise.resolve(null),
      downloadUpdate: () => Promise.resolve([]),
      quitAndInstall: () => {},
    },
    shell: {
      openExternal: async () => {},
      showItemInFolder: () => {},
      openPath: async () => "",
    },
    ...(codec ? { nativeImage: codec } : {}),
  } as unknown as ElectronApi;

  const served: McpOptions[] = [];
  const mcp = async (options: McpOptions) => {
    served.push(options);
    return { url: "http://127.0.0.1:1/mcp", close: async () => {} };
  };
  return {
    electron,
    mcp,
    served,
    sent,
    handlers,
    menus,
    applicationMenus,
    becomeReady: async () => {
      ready();
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
}

// The list of the files written for xTool Studio, in a folder of its own that no other
// test or program writes in.
const writtenFolder = tempFolder("promptline-written-");
after(() => rmSync(writtenFolder, { recursive: true, force: true }));

const paths = {
  renderer: path.resolve("dist", "renderer"),
  preload: path.resolve("dist", "preload", "index.cjs"),
  written: path.join(writtenFolder, "xtool-files.json"),
  chatFiles: path.join(writtenFolder, "chat-files"),
};

/** What a build of the box gave, with a problem of its check. */
const BUILT: BuildResult = {
  parts: 3,
  rebuilt: 3,
  kept: 0,
  incremental: false,
  thickness: 3,
  assembled: false,
  file: "/builds/Untitled.sc",
  spared: null,
  refused: [],
  problems: [{ kind: "body-missing", part: "Lid" }],
  picture: null,
  views: [],
  joints: [],
};

/** What the app asked SolidCraft, without the functions that tell the chat how far a build came. */
function withoutProgress(asked: unknown): unknown {
  if (typeof asked !== "object" || asked === null || !("progress" in asked)) {
    return asked;
  }
  const { progress, stage, ...rest } = asked as {
    progress: unknown;
    stage: unknown;
  };
  assert.equal(typeof progress, "function");
  assert.equal(typeof stage, "function");
  return rest;
}

/** SolidCraft as the app takes it, which answers as it is told and notes what it was asked. */
function fakeHost(view: CapturedView) {
  const asked: unknown[][] = [];
  const read: ReadBack = { parts: [], added: [], thickness: 3 };
  const host: SolidcraftHost = {
    status: async () => ({ installed: true, running: true }),
    busy: () => null,
    idle: async () => {},
    build: async (document, project) => {
      asked.push(["build", document, project]);
      // SolidCraft builds a part, then checks the model.
      project.progress?.(1, 3, "Lid");
      project.stage?.("check");
      return BUILT;
    },
    view: async (document, project, ask) => {
      asked.push(["view", document, project, ask]);
      return { view, built: null };
    },
    readBack: async (document, project) => {
      asked.push(["readBack", document, project]);
      return read;
    },
  };
  return { host, asked, read };
}

/** The app started with SolidCraft, or without it, on a platform. */
async function started(
  solid: SolidcraftHost | undefined,
  platform: NodeJS.Platform = "linux",
  codec?: PictureCodec,
) {
  const fake = fakeElectron(codec);
  startApp(
    fake.electron,
    paths,
    platform,
    undefined,
    fake.mcp,
    {},
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    [],
    process.cwd(),
    // No O1.
    undefined,
    solid,
  );
  await fake.becomeReady();
  return fake;
}

const ASK: ViewAsk = {
  look: "front-right",
  pose: {},
  moves: [],
  orbit: false,
  apart: false,
  steps: false,
  seconds: null,
  upTo: null,
  focus: [],
  pictures: true,
};

/** The label of the menu item that builds in SolidCraft. */
const MENU = textOf("en")("solidcraft.menu");

/** The materials of the app, as a library without the user's own has them. */
const library = new MaterialStore(null).list();

describe("SolidCraft in the app", () => {
  it("builds, reads back and shows the design for the chat, the views kept in the chat", async () => {
    const animation: CapturedView = {
      kind: "animation",
      bytes: new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]),
      still: new Uint8Array([0xff, 0xd8, 0xff]),
      frames: 12,
    };
    const { host, asked, read } = fakeHost(animation);
    const saving = savingIn();
    // A codec that makes a small preview of the first frame.
    const fake = await started(host, "linux", {
      createFromBuffer: () => ({
        isEmpty: () => false,
        getSize: () => ({ width: 20, height: 10 }),
        resize: () => ({ toJPEG: () => Buffer.from([0xff, 0xd8, 1]) }),
      }),
    });
    const solid = fake.served[0]?.solidcraft;
    assert.ok(solid);
    const document = fake.served[0]?.history.document as Document;
    assert.equal(await solid.build(document), BUILT);
    assert.equal(await solid.readBack(document), read);
    const shown = await solid.view(document, ASK, "Der Deckel öffnet sich");
    try {
      // The project saved first, where the user chose, and the model beside it, with
      // the library of materials.
      const design = path.join(saving.folder, "Box.sc");
      const [build, readBack, view] = asked;
      assert.deepEqual(build?.slice(1).map(withoutProgress), [
        document,
        { name: "Box", file: design, library },
      ]);
      // How far the build came, in the chat of each window, the row gone once it is done.
      const rows = fake.sent
        .filter(
          ([channel, event]) =>
            channel === "chat-event" &&
            (event as { type: string }).type === "solidcraft-job",
        )
        .map(([, event]) => {
          const { started, ...row } = event as { started: number };
          assert.equal(typeof started, "number");
          return row;
        });
      const row = {
        type: "solidcraft-job",
        id: "solidcraft-1",
        kind: "build",
        state: "running",
        done: 0,
        total: 0,
        part: null,
        stage: null,
      };
      assert.deepEqual(rows.slice(0, 4), [
        row,
        { ...row, done: 1, total: 3, part: "Lid" },
        { ...row, done: 1, total: 3, part: "Lid", stage: "check" },
        {
          ...row,
          done: 1,
          total: 3,
          part: "Lid",
          stage: "check",
          state: "done",
        },
      ]);
      // The view's own row, as it may build.
      assert.deepEqual(rows.slice(4), [
        { ...row, id: "solidcraft-2", kind: "view" },
        { ...row, id: "solidcraft-2", kind: "view", state: "done" },
      ]);
      // What SolidCraft does now, which the chat's calls don't wait behind.
      assert.equal(solid.busy?.(), null);
      await solid.idle?.();
      assert.deepEqual(readBack?.slice(1), [
        document,
        { file: design, library },
      ]);
      assert.deepEqual(view?.slice(1).map(withoutProgress), [
        document,
        { name: "Box", file: design, library },
        ASK,
      ]);
      // The view as a GIF and its first frame as a JPEG, each a file of the chat,
      // kept with the files of the chat rather than in a temporary folder.
      assert.equal(path.basename(shown.file), "view.gif");
      assert.equal(
        path.basename(path.dirname(path.dirname(shown.file))),
        "views",
      );
      assert.equal(path.basename(shown.still), "still.jpg");
      assert.deepEqual([...readFileSync(shown.file)], [...animation.bytes]);
      assert.equal(shown.view, animation);
      const log = fake.handlers.get("chat-log")?.() as ChatLog;
      const entry = log.entries.at(-1) as Extract<ChatEntry, { type: "views" }>;
      assert.deepEqual(entry, {
        type: "views",
        title: "Der Deckel öffnet sich",
        pictures: [
          {
            path: shown.file,
            key: fileKey(animation.bytes),
            thumb: "data:image/jpeg;base64,/9gB",
          },
        ],
      });
      // Each window gets it whole, as a GIF.
      const [channel, event] = fake.sent.at(-1) as [
        string,
        { type: string; pictures: { url: string }[] },
      ];
      assert.equal(channel, "chat-event");
      assert.equal(event.type, "views");
      assert.equal(
        event.pictures[0]?.url,
        `data:image/gif;base64,${Buffer.from(animation.bytes).toString("base64")}`,
      );
      // The chat may read the file of the view, as a picture it shows.
      assert.match(
        String(
          await fake.handlers.get("chat-picture")?.(
            ...([{}, shown.file] as never[]),
          ),
        ),
        /^data:image\/gif;base64,/,
      );
    } finally {
      rmSync(path.dirname(shown.file), { recursive: true, force: true });
      rmSync(saving.folder, { recursive: true, force: true });
      savedAs = null;
    }
  });

  it("shows a picture as a JPEG, without a preview where no codec makes one", async () => {
    const picture: CapturedView = {
      kind: "picture",
      bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
      still: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
      frames: 1,
    };
    const saving = savingIn();
    const fake = await started(fakeHost(picture).host);
    const solid = fake.served[0]?.solidcraft;
    const shown = await solid?.view(
      fake.served[0]?.history.document as Document,
      ASK,
      "Assembled",
    );
    try {
      assert.equal(shown?.still, shown?.file);
      const log = fake.handlers.get("chat-log")?.() as ChatLog;
      const entry = log.entries.at(-1) as Extract<ChatEntry, { type: "views" }>;
      assert.equal(entry.pictures[0]?.thumb, undefined);
      const [, event] = fake.sent.at(-1) as [
        string,
        { pictures: { url: string }[] },
      ];
      assert.match(event.pictures[0]?.url ?? "", /^data:image\/jpeg;base64,/);
    } finally {
      rmSync(path.dirname(shown?.file as string), {
        recursive: true,
        force: true,
      });
      rmSync(saving.folder, { recursive: true, force: true });
      savedAs = null;
    }
  });

  it("keeps a view in the chat of the project that it shows, wherever the user is by then", async () => {
    const { host } = fakeHost({
      kind: "picture",
      bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
      still: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
      frames: 1,
    });
    let begun: () => void = () => {};
    const begins = new Promise<void>((resolve) => {
      begun = resolve;
    });
    let draw: () => void = () => {};
    const drawn = new Promise<void>((resolve) => {
      draw = resolve;
    });
    const saving = savingIn();
    const fake = await started({
      ...host,
      view: async (...args) => {
        begun();
        await drawn;
        return host.view(...args);
      },
    });
    const call = (channel: string, ...args: unknown[]) =>
      fake.handlers.get(channel)?.(...([{}, ...args] as never[]));
    const showing = fake.served[0]?.solidcraft?.view(
      fake.served[0]?.history.document as Document,
      ASK,
      "Assembled",
    );
    try {
      await begins;
      await call("project", "new-tab");
      draw();
      await showing;
      assert.deepEqual((call("chat-log") as ChatLog).entries, []);
      assert.equal(call("tab-select", 1), true);
      assert.equal((call("chat-log") as ChatLog).entries.at(-1)?.type, "views");
    } finally {
      rmSync(saving.folder, { recursive: true, force: true });
      savedAs = null;
    }
  });

  it("builds the design of the tab from the menu File, and says the problems in the window's words", async () => {
    const { host, asked } = fakeHost({
      kind: "picture",
      bytes: new Uint8Array(),
      still: new Uint8Array(),
      frames: 1,
    });
    const saving = savingIn();
    const fake = await started(host);
    const built = await fake.handlers.get("solidcraft-build")?.();
    rmSync(saving.folder, { recursive: true, force: true });
    savedAs = null;
    assert.deepEqual(built, {
      ok: true,
      parts: 3,
      rebuilt: 3,
      kept: 0,
      incremental: false,
      summary: "Built 3 parts in SolidCraft.",
      assembled: false,
      file: "/builds/Untitled.sc",
      refused: [],
      problems: [
        textOf("en")("solidcraft.problem.body-missing", { part: "Lid" }),
      ],
    });
    assert.deepEqual(withoutProgress(asked[0]?.[2]), {
      name: "Box",
      file: path.join(saving.folder, "Box.sc"),
      library,
    });
    // The menu of the window has the item, which tells the page.
    await fake.handlers.get("file-menu")?.(
      ...([{ sender: {} }, 10, 20] as never[]),
    );
    const item = itemOf(fake.menus.at(-1)?.template ?? [], MENU);
    assert.ok(item?.click);
    item.click();
    assert.deepEqual(fake.sent.at(-1), ["menu-command", "solidcraft"]);
  });

  it("builds and shows nothing where the user doesn't save the project, and says why", async () => {
    const { host, asked } = fakeHost({
      kind: "picture",
      bytes: new Uint8Array(),
      still: new Uint8Array(),
      frames: 1,
    });
    const fake = await started(host);
    const solid = fake.served[0]?.solidcraft;
    assert.ok(solid);
    const document = fake.served[0]?.history.document as Document;
    for (const step of [
      () => solid.build(document),
      () => solid.view(document, ASK, "Assembled"),
    ]) {
      await assert.rejects(step(), /ask the user to save it first/);
    }
    // From the menu File, the window says it in its words.
    assert.deepEqual(await fake.handlers.get("solidcraft-build")?.(), {
      ok: false,
      problem: "design",
      detail: textOf("en")("solidcraft.saveFirst"),
    });
    assert.deepEqual(asked, []);
  });

  it("has the item in the menu bar of macOS too", async () => {
    const fake = await started(
      fakeHost({
        kind: "picture",
        bytes: new Uint8Array(),
        still: new Uint8Array(),
        frames: 1,
      }).host,
      "darwin",
    );
    const bar = fake.applicationMenus.at(-1) as { template: Item[] };
    const item = itemOf(bar.template, MENU);
    assert.ok(item?.click);
    item.click();
    assert.deepEqual(fake.sent.at(-1), ["menu-command", "solidcraft"]);
  });

  it("leaves SolidCraft out where the app has none", async () => {
    for (const platform of ["linux", "darwin"] as const) {
      const fake = await started(undefined, platform);
      assert.equal(fake.served[0]?.solidcraft, undefined);
      assert.equal(fake.handlers.has("solidcraft-build"), false);
      await fake.handlers.get("file-menu")?.(
        ...([{ sender: {} }, 0, 0] as never[]),
      );
      assert.equal(itemOf(fake.menus.at(-1)?.template ?? [], MENU), undefined);
      const bar = fake.applicationMenus.at(-1) as { template: Item[] } | null;
      assert.equal(itemOf(bar?.template ?? [], MENU), undefined);
    }
  });
});
