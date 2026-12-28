import assert from "node:assert/strict";
import { existsSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import {
  materialSource,
  recipeSource,
  settingSource,
  templateSource,
} from "../src/main/library/sources.ts";
import { MaterialStore } from "../src/main/material-store.ts";
import { TemplateLibrary } from "../src/main/templates.ts";
import { documentFrom } from "../src/shared/document/file.ts";
import { MACHINES, type Machine } from "../src/shared/document/machines.ts";
import {
  MAX_OWN_MATERIALS,
  startOfMaterial,
} from "../src/shared/document/material-library.ts";
import { MATERIALS, type Material } from "../src/shared/document/materials.ts";
import { startDocument } from "../src/shared/document/start.ts";
import type { Recipe } from "../src/shared/recipes.ts";
import {
  checkSettings,
  DEFAULT_SETTINGS,
  isSharedSetting,
  type Settings,
} from "../src/shared/settings.ts";
import { tempFolder } from "./temp.ts";

const birch = MATERIALS[0] as Material;

test("the materials share what the user changed, and what of Promptline's was deleted", () => {
  const one = new MaterialStore(null);
  const two = new MaterialStore(null);
  const from = materialSource(one);
  const to = materialSource(two);
  assert.equal(from.marks().size, 0);
  const own = one.add("Kork 4 mm", startOfMaterial(birch));
  one.save({ ...birch, thickness: 3.2 });
  const other = MATERIALS[1] as Material;
  one.remove(other.id);
  assert.deepEqual([...from.marks().keys()].sort(), [
    ...[birch.id, own.id, other.id].sort(),
  ]);
  assert.deepEqual(from.value(other.id), { hidden: true });
  assert.equal(from.value("nothing"), undefined);
  const all = new Map(
    [...from.marks().keys()].map((id) => [id, from.value(id)]),
  );
  to.take(all);
  assert.deepEqual(two.stored(), one.stored());
  // Gone again: its own goes, Promptline's are as they came.
  to.take(new Map([...all.keys()].map((id) => [id, undefined])));
  assert.deepEqual(two.view(), new MaterialStore(null).view());
});

test("a material that is wrong, or one too many, waits in the folder", () => {
  const store = new MaterialStore(null);
  const source = materialSource(store);
  source.take(
    new Map<string, unknown>([
      ["cork", { id: "cork" }],
      ["felt", { ...birch, id: "other" }],
      ["not-ours", { hidden: true }],
    ]),
  );
  assert.deepEqual(store.stored(), { materials: [], hidden: [] });
  const many = new Map(
    Array.from({ length: MAX_OWN_MATERIALS + 1 }, (_, at) => {
      const id = `own-${at}`;
      const name = { en: `Own ${at}`, de: `Eigenes ${at}` };
      return [id, { ...birch, id, name }] as const;
    }),
  );
  source.take(many);
  assert.equal(store.stored().materials.length, MAX_OWN_MATERIALS);
});

test("the templates share their names and drawings, and one name stays one template's", () => {
  const one = new TemplateLibrary(tempFolder("promptline-templates-"));
  const two = new TemplateLibrary(tempFolder("promptline-templates-"));
  const from = templateSource(one);
  const to = templateSource(two);
  let heard = 0;
  two.onChange(() => {
    heard += 1;
  });
  const sign = one.save("Schild", startDocument("de"));
  const [id] = [...from.marks().keys()];
  assert.equal(id, sign.id);
  assert.equal(from.value("nothing"), undefined);
  to.take(new Map([[sign.id, from.value(sign.id)]]));
  assert.equal(heard, 1);
  assert.deepEqual(two.get(sign.id), sign);
  assert.deepEqual(to.value(sign.id), from.value(sign.id));
  // The same template under another id, and another one of the same name.
  const c1 = MACHINES.find((each) => each.id === "c1") as Machine;
  const tag = startDocument("de", c1);
  to.take(
    new Map([
      ["zz-same", { name: "schild", document: startDocument("de") }],
      ["zz-tag", { name: "Schild", document: tag }],
    ]),
  );
  assert.deepEqual(
    two.list().map((each) => each.name),
    ["Schild", "Schild (2)"],
  );
  assert.deepEqual(two.get("zz-tag")?.document, documentFrom(tag));
  assert.equal(two.get("zz-same"), undefined);
  to.take(new Map([[sign.id, undefined]]));
  assert.equal(two.get(sign.id), undefined);
});

test("a template that this Promptline can't read stays out", () => {
  const library = new TemplateLibrary(null);
  const source = templateSource(library);
  source.take(
    new Map<string, unknown>([
      ["a", { name: "", document: startDocument() }],
      ["b", { name: "Muster", document: { version: 999 } }],
      ["../c", { name: "Muster", document: startDocument() }],
    ]),
  );
  assert.deepEqual(library.list(), []);
  assert.equal(source.marks().size, 0);
  const kept = library.save("Muster", startDocument());
  assert.deepEqual([...source.marks().keys()], [kept.id]);
  assert.deepEqual(library.get(kept.id), kept);
});

test("a folder of templates that isn't there, and a file that went, have no marks", () => {
  const folder = path.join(tempFolder("promptline-templates-"), "none");
  const library = new TemplateLibrary(folder);
  assert.equal(library.marks().size, 0);
  assert.equal(existsSync(folder), false);
  mkdirSync(folder);
  // A link to nothing stands for a file that goes between the list and the look.
  symlinkSync(
    path.join(folder, "gone"),
    path.join(folder, "a.json"),
    "junction",
  );
  assert.equal(library.marks().size, 0);
  writeFileSync(path.join(folder, "b.json"), "{");
  assert.deepEqual([...library.marks().keys()], ["b"]);
  assert.equal(templateSource(library).value("b"), undefined);
});

test("the recipes share their messages, and one name stays one recipe's", () => {
  let recipes: Recipe[] = [
    { id: "a", name: "Schild", prompts: ["Ein Schild"] },
  ];
  const source = recipeSource(
    () => recipes,
    (next) => {
      recipes = next;
    },
  );
  assert.deepEqual([...source.marks().keys()], ["a"]);
  assert.deepEqual(source.value("a"), recipes[0]);
  source.take(
    new Map<string, unknown>([
      ["b", { id: "b", name: "Schild", prompts: ["Ein anderes"] }],
      ["c", { id: "c", name: "" }],
      ["d", { id: "e", name: "Falsch", prompts: ["x"] }],
    ]),
  );
  assert.deepEqual(
    recipes.map(({ id, name }) => [id, name]),
    [
      ["a", "Schild"],
      ["b", "Schild (2)"],
    ],
  );
  source.take(new Map([["a", undefined]]));
  assert.deepEqual(
    recipes.map(({ id }) => id),
    ["b"],
  );
});

test("only the settings of the workshop are shared, never a program or how the window looks", () => {
  let settings: Settings = DEFAULT_SETTINGS;
  const source = settingSource(
    () => settings,
    (changes) => {
      settings = checkSettings(settings, changes).settings;
    },
  );
  for (const own of [
    "claudeCommand",
    "theme",
    "language",
    "mcpPort",
    "webAccess",
    "pictureModel",
    "checkForUpdates",
  ]) {
    assert.equal(isSharedSetting(own), false, own);
    assert.equal(source.marks().has(own), false);
    assert.equal(source.value(own), undefined);
    assert.equal(source.untouched?.(own), false);
  }
  assert.equal(source.untouched?.("hourlyRate"), true);
  source.take(
    new Map<string, unknown>([
      ["hourlyRate", { is: 55 }],
      ["vatRate", { is: null }],
      ["margin", { is: "viel" }],
      ["claudeCommand", { is: "rm" }],
      ["setupCost", undefined],
    ]),
  );
  assert.equal(settings.hourlyRate, 55);
  assert.equal(settings.margin, DEFAULT_SETTINGS.margin);
  assert.equal(settings.setupCost, DEFAULT_SETTINGS.setupCost);
  assert.equal(settings.claudeCommand, "claude");
  assert.equal(source.untouched?.("hourlyRate"), false);
  assert.deepEqual(source.value("hourlyRate"), { is: 55 });
});
