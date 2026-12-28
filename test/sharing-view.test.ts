import assert from "node:assert/strict";
import { test } from "node:test";
import { sharingHtml } from "../src/renderer/sharing-view.ts";
import {
  type SharedLibraryState,
  sharedFolderName,
} from "../src/shared/library/shared-library.ts";

const off: SharedLibraryState = {
  state: "off",
  folder: null,
  at: null,
  counts: {},
  aside: [],
};
const on: SharedLibraryState = {
  state: "ready",
  folder: "D:/Cloud/<Promptline>",
  at: Date.UTC(2026, 11, 27, 12, 0),
  counts: { templates: 3, materials: 2, recipes: 0 },
  aside: [],
};

test("without a folder the section says what it brings and asks for one", () => {
  const html = sharingHtml(off);
  assert.match(html, /On several computers/);
  assert.match(html, /data-sharing="choose"/);
  assert.doesNotMatch(html, /data-sharing="leave"|role="alert"/);
  assert.match(sharingHtml({ ...off, state: "refused" }, "de"), /role="alert"/);
  assert.match(sharingHtml(off, "en", true), /data-sharing="choose" disabled/);
});

test("with a folder it says how both stand and what the library holds", () => {
  const html = sharingHtml(on, "de");
  assert.match(html, /D:\/Cloud\/&lt;Promptline&gt;/);
  assert.match(html, /abgeglichen am 27\.12\./);
  assert.match(html, /2 geänderte Materialien · 3 Vorlagen/);
  assert.doesNotMatch(html, /Rezepte|<details/);
  const one = { ...on, counts: { materials: 1, stock: 1 } };
  assert.match(sharingHtml(one, "de"), /1 Material · 1 Lagerposten</);
  assert.match(sharingHtml(one), /1 material · 1 stock item</);
  assert.match(sharingHtml({ ...on, counts: {} }), /The same as the folder/);
  assert.match(sharingHtml({ ...on, at: null }), /Being compared/);
  assert.match(sharingHtml({ ...on, state: "waiting" }), /class="hint" role/);
  for (const state of ["missing", "newer", "refused"] as const) {
    assert.match(sharingHtml({ ...on, state }), /class="refusal" role/);
  }
});

test("the versions kept aside are named, each to take back or delete", () => {
  const aside = (shelf: "templates" | "settings", name: string) => ({
    file: `${shelf}.a.1.json`,
    shelf,
    name: { en: name, de: name },
    changed: 5,
  });
  const html = sharingHtml(
    {
      ...on,
      aside: [
        aside("templates", "Muster <1>"),
        aside("settings", "hourlyRate"),
        aside("settings", "somethingNew"),
      ],
    },
    "de",
  );
  assert.match(html, /Aufgehobene Fassungen: 3/);
  assert.match(html, /Vorlage: Muster &lt;1&gt;/);
  assert.doesNotMatch(html, /Einstellung: hourlyRate/);
  assert.match(html, /Einstellung: somethingNew/);
  assert.match(html, /data-sharing="back" data-file="templates\.a\.1\.json"/);
  assert.match(html, /aria-label="Diese Fassung löschen"/);
});

test("the folder bears a name in the language of the app", () => {
  assert.equal(sharedFolderName("de"), "Promptline-Bibliothek");
  assert.equal(sharedFolderName("en"), "Promptline Library");
});
