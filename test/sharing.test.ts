import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import type { AppHost } from "../src/main/app/host.ts";
import type { LibrariesPart } from "../src/main/app/libraries.ts";
import type { PictureWorkPart } from "../src/main/app/picture-work.ts";
import type { SettingsPart } from "../src/main/app/settings.ts";
import { libraryFolderIn, startSharing } from "../src/main/app/sharing.ts";
import { Shelves } from "../src/main/library/record-store.ts";
import { MARKER } from "../src/main/library/sync.ts";
import { MaterialStore } from "../src/main/material-store.ts";
import { TemplateLibrary } from "../src/main/templates.ts";
import { MATERIALS, type Material } from "../src/shared/document/materials.ts";
import { startDocument } from "../src/shared/document/start.ts";
import type { SharedLibraryState } from "../src/shared/library/shared-library.ts";
import type { Recipe } from "../src/shared/recipes.ts";
import {
  checkSettings,
  DEFAULT_SETTINGS,
  type Settings,
} from "../src/shared/settings.ts";
import { tempFolder } from "./temp.ts";

const birch = (MATERIALS[0] as Material).id;

/** The sharing of an app with its own data, whose dialog gives the folders of `chosen` one after another. */
function app(chosen: (string | undefined)[], data?: string, alone = false) {
  const handlers = new Map<string, (...args: unknown[]) => unknown>();
  const listeners = new Map<string, () => void>();
  const ticks: (() => void)[] = [];
  const sent: [string, SharedLibraryState][] = [];
  const problems: unknown[] = [];
  const opened: string[] = [];
  const asked: { defaultPath?: string }[] = [];
  let settings: Settings = DEFAULT_SETTINGS;
  let recipes: Recipe[] = [];
  const heard: (() => void)[] = [];
  const recipesHeard: (() => void)[] = [];
  const watched: {
    folder: string;
    hear: () => void;
    fail?: () => void;
    closed: boolean;
  }[] = [];
  const materials = new MaterialStore(null);
  const templates = new TemplateLibrary(null);
  const shelves = new Shelves(null);
  const window = {
    webContents: {
      send: (channel: string, state: SharedLibraryState) =>
        sent.push([channel, state]),
    },
  };
  const keep = (next: Recipe[]) => {
    recipes = next;
    for (const each of recipesHeard) {
      each();
    }
    return next;
  };
  const showOpenDialog = async (...args: unknown[]) => {
    asked.push(args.at(-1) as { defaultPath?: string });
    const folder = chosen.shift();
    return {
      canceled: folder === undefined,
      filePaths: folder ? [folder] : [],
    };
  };
  const part = startSharing(
    {
      electron: {
        app: {
          on: (event: string, listener: () => void) =>
            listeners.set(event, listener),
          getVersion: () => "1.0.0",
        },
        dialog: { showOpenDialog },
        ipcMain: {
          handle: (channel: string, handler: () => unknown) =>
            handlers.set(channel, handler),
        },
        shell: { openPath: async (folder: string) => opened.push(folder) },
      },
      paths: data
        ? {
            sharing: path.join(data, "sharing.json"),
            sharingAside: path.join(data, "aside"),
          }
        : {},
      materials,
      shelves,
      problems: {
        record: (_of: string, error: unknown) => problems.push(error),
      },
      appWindow: () => (alone ? null : window),
      appWindows: () => [window],
      every: (run: () => void) => ticks.push(run),
      current: {
        locale: "de",
        get settings() {
          return settings;
        },
      },
    } as unknown as AppHost,
    {
      text: (key: string) => key,
      changeSettings: (changes: unknown) => {
        settings = checkSettings(settings, changes).settings;
        for (const each of heard) {
          each();
        }
      },
      onSettings: (listener: () => void) => heard.push(listener),
    } as unknown as SettingsPart,
    { templates } as unknown as PictureWorkPart,
    {
      recipes: {
        list: () => recipes,
        keep,
        onChange: (listener: () => void) => recipesHeard.push(listener),
      },
    } as unknown as LibrariesPart,
    ((folder: string, _options: unknown, hear: () => void) => {
      if (!existsSync(folder)) {
        throw new Error("no such folder");
      }
      const one: (typeof watched)[number] = { folder, hear, closed: false };
      watched.push(one);
      return {
        on: (_event: string, fail: () => void) => {
          one.fail = fail;
        },
        close: () => {
          one.closed = true;
        },
        unref: () => {},
      };
    }) as never,
    5,
  );
  const call = async (channel: string, ...args: unknown[]) =>
    (await handlers.get(channel)?.({}, ...args)) as SharedLibraryState;
  return {
    ...part,
    call,
    materials,
    templates,
    shelves,
    keep,
    recipes: () => recipes,
    settings: () => settings,
    change: (changes: Partial<Settings>) => {
      settings = checkSettings(settings, changes).settings;
      for (const each of heard) {
        each();
      }
    },
    focus: () => listeners.get("browser-window-focus")?.(),
    tick: () => {
      for (const run of ticks) {
        run();
      }
    },
    sent,
    problems,
    opened,
    asked,
    watched,
  };
}

/** Waits until something holds, or fails after a few seconds. */
async function until(holds: () => boolean, what: string) {
  for (let at = 0; at < 500; at += 1) {
    if (holds()) {
      return;
    }
    await setTimeout(10);
  }
  assert.fail(`${what} never came`);
}

test("two computers share materials, templates, recipes, prices and shelves through one folder", async () => {
  const cloud = tempFolder("promptline-cloud-");
  writeFileSync(path.join(cloud, "Muster.txt"), "");
  const library = path.join(cloud, "Promptline-Bibliothek");
  const one = app([cloud]);
  const two = app([cloud], undefined, true);
  assert.equal((await one.call("library-sharing")).state, "off");
  one.templates.save("Schild", startDocument("de"));
  one.change({ hourlyRate: 55 });
  one.keep([{ id: "r", name: "Schild", prompts: ["Ein Schild"] }]);
  const shared = await one.call("library-sharing-choose");
  assert.equal(shared.state, "ready");
  assert.equal(shared.folder, library);
  // Among the files of others, the library has a folder of its own.
  assert.deepEqual(readdirSync(cloud).sort(), [
    "Muster.txt",
    "Promptline-Bibliothek",
  ]);
  // The other computer finds it in the folder around it.
  assert.equal((await two.call("library-sharing-choose")).folder, library);
  assert.equal(two.templates.list()[0]?.name, "Schild");
  assert.equal(two.settings().hourlyRate, 55);
  assert.equal(two.recipes()[0]?.name, "Schild");
  // A change goes there by itself, and comes as the system says that a file came.
  two.materials.save({
    ...two.materials.find(birch),
    thickness: 3.1,
  });
  const file = path.join(library, "materials", `${birch}.json`);
  await until(() => existsSync(file), "the material");
  one.watched.at(-1)?.hear();
  await until(
    () => one.materials.find(birch).thickness === 3.1,
    "the thickness",
  );
  assert.equal(one.sent.at(-1)?.[0], "library-sharing");
  // Another one, as the window comes to the front.
  two.change({ hourlyRate: 60 });
  await two.call("library-sharing-now");
  one.focus();
  await until(() => one.settings().hourlyRate === 60, "the rate");
  const cups = one.shelves.open("blanks", (raw) => raw as { id: string });
  two.shelves.open("blanks", (raw) => raw as { id: string });
  cups.save({ id: "cup" });
  await one.call("library-sharing-now");
  assert.equal((await two.call("library-sharing-now")).counts.blanks, 1);
  assert.deepEqual([...one.problems, ...two.problems], []);
});

test("a folder that goes is watched again once it is back, and one that is left no more", async () => {
  const cloud = tempFolder("promptline-cloud-");
  const data = tempFolder("promptline-data-");
  const one = app([cloud], data);
  one.tick();
  one.focus();
  await one.call("library-sharing-show");
  assert.deepEqual(one.opened, []);
  const joined = await one.call("library-sharing-choose");
  // An empty folder is the library itself.
  assert.equal(joined.folder, cloud);
  await one.call("library-sharing-show");
  assert.deepEqual(one.opened, [cloud]);
  assert.equal(one.watched.length, 1);
  one.tick();
  assert.equal(one.watched.length, 1);
  one.watched[0]?.fail?.();
  assert.equal(one.watched[0]?.closed, true);
  one.tick();
  assert.equal(one.watched.length, 2);
  // A failure of one that is watched no more says nothing of the next.
  await one.sync.sync();
  rmSync(cloud, { recursive: true });
  const later = app([undefined, cloud], data);
  assert.equal(later.watched.length, 0);
  assert.equal((await later.call("library-sharing-now")).state, "missing");
  assert.equal((await later.call("library-sharing-choose")).state, "missing");
  assert.equal(later.asked[0]?.defaultPath, path.dirname(cloud));
  mkdirSync(cloud);
  assert.equal((await later.call("library-sharing-choose")).state, "ready");
  assert.equal((await later.call("library-sharing-leave")).folder, null);
  assert.equal(later.watched.at(-1)?.closed, true);
});

test("a version kept aside is taken back or thrown away by the window", async () => {
  const cloud = tempFolder("promptline-cloud-");
  const one = app([cloud], tempFolder("promptline-data-"));
  const two = app([cloud], tempFolder("promptline-data-"));
  one.change({ hourlyRate: 50, setupCost: 7 });
  two.change({ hourlyRate: 70, setupCost: 9 });
  await one.call("library-sharing-choose");
  const { aside } = await two.call("library-sharing-choose");
  assert.equal(two.settings().hourlyRate, 50);
  assert.equal(aside.length, 2);
  const rate = aside.find((each) => each.name.en === "hourlyRate");
  const cost = aside.find((each) => each.name.en === "setupCost");
  await two.call("library-sharing-back", rate?.file);
  assert.equal(two.settings().hourlyRate, 70);
  const left = await two.call("library-sharing-forget", cost?.file);
  assert.deepEqual(left.aside, []);
  assert.equal(two.settings().setupCost, 7);
});

test("a folder that takes no library is said, and nothing is shared", async () => {
  const cloud = tempFolder("promptline-cloud-");
  const file = path.join(cloud, "file");
  writeFileSync(file, "");
  const one = app([file]);
  const refused = await one.call("library-sharing-choose");
  assert.equal(refused.state, "refused");
  assert.equal(refused.folder, null);
  assert.equal(one.problems.length, 1);
});

test("a disk that takes nothing is a problem of the app, not an end of it", async () => {
  const cloud = tempFolder("promptline-cloud-");
  const data = tempFolder("promptline-data-");
  const one = app([cloud], data);
  await one.call("library-sharing-choose");
  // The memory can't be written over a folder of its name.
  rmSync(path.join(data, "sharing.json"));
  mkdirSync(path.join(data, "sharing.json", "x"), { recursive: true });
  one.change({ hourlyRate: 51 });
  assert.equal(one.settings().hourlyRate, 51);
  assert.equal(one.problems.length, 1);
  await one.call("library-sharing-now");
  assert.ok(one.problems.length > 1);
});

test("the library goes into the folder chosen, one in it that is a library, or a new one", async () => {
  const cloud = tempFolder("promptline-cloud-");
  assert.equal(await libraryFolderIn(cloud, "Bibliothek"), cloud);
  writeFileSync(path.join(cloud, "a.txt"), "");
  const inside = path.join(cloud, "Bibliothek");
  assert.equal(await libraryFolderIn(cloud, "Bibliothek"), inside);
  assert.equal(await libraryFolderIn(inside, "Bibliothek"), inside);
  mkdirSync(path.join(cloud, "Other"));
  mkdirSync(path.join(cloud, "Library"));
  writeFileSync(path.join(cloud, "Library", MARKER), "{}");
  // One that another computer made in another language.
  const made = path.join(cloud, "Library");
  assert.equal(await libraryFolderIn(cloud, "Bibliothek"), made);
  assert.equal(await libraryFolderIn(made, "Bibliothek"), made);
});
