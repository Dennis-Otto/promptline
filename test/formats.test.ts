import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { zipSync } from "fflate";
import {
  documentFrom,
  packProject,
  unpackProjectFile,
} from "../src/shared/document/file.ts";
import { MIGRATIONS, migrated } from "../src/shared/document/migrations.ts";
import { FORMAT_VERSION } from "../src/shared/document/model.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

// Each fixture is a folder of the files of a project, which Git keeps as text to
// read; the tests zip it as Promptline saves a project.
const FIXTURES = new URL("fixtures/formats/", import.meta.url);
const fixtures = readdirSync(FIXTURES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

/** A fixture as the file of a project: the files of its folder, zipped. */
function fixtureFile(name: string): Uint8Array {
  const folder = new URL(`${name}/`, FIXTURES);
  return zipSync(
    Object.fromEntries(
      readdirSync(folder).map((file) => [
        file,
        new Uint8Array(readFileSync(new URL(file, folder))),
      ]),
    ),
  );
}

describe("the files of every format so far", () => {
  it("are kept as fixtures, at least one of each format", () => {
    for (let version = 1; version <= FORMAT_VERSION; version += 1) {
      assert.ok(
        fixtures.some((name) => name.startsWith(`v${version}-`)),
        `No fixture of the format ${version} in test/fixtures/formats.`,
      );
    }
  });

  it("open in this Promptline, and save as they open", () => {
    for (const name of fixtures) {
      const { document, chat } = unpackProjectFile(fixtureFile(name));
      assert.equal(document.version, FORMAT_VERSION, name);
      assert.ok(document.layers.length > 0, name);
      const again = unpackProjectFile(packProject(document, "test", chat));
      assert.deepEqual(again.document, document, name);
      assert.deepEqual(again.chat, chat, name);
    }
  });

  it("keep every part of a document: groups, parameters, guides, the bed and the chat", () => {
    const { document, chat } = unpackProjectFile(fixtureFile("v1-parts"));
    assert.deepEqual(Object.keys(document.groups ?? {}), ["group-1"]);
    assert.equal(document.objects.frame?.group, "group-1");
    assert.equal(document.parameters?.width?.expression, "40");
    assert.deepEqual(document.guides, [
      { axis: "x", at: 100 },
      { axis: "y", at: 50 },
    ]);
    assert.deepEqual(document.bed?.heights, [{ x: 150, y: 100, height: 49.3 }]);
    assert.equal(chat.entries.length, 3);
    // The start of the C1 keeps its working area.
    const c1 = unpackProjectFile(fixtureFile("v1-blank-c1")).document;
    assert.deepEqual(c1.artboard, { width: 304.8, height: 304.8 });
  });
});

describe("the way from an older format", () => {
  it("goes step by step to the format of today", () => {
    const steps = {
      1: (raw: Readonly<Record<string, unknown>>) => ({
        ...raw,
        sheets: raw.pages,
        pages: undefined,
      }),
      2: (raw: Readonly<Record<string, unknown>>) => ({
        ...raw,
        unit: "mm",
      }),
    };
    assert.deepEqual(migrated({ version: 1, pages: 2 }, 3, steps), {
      version: 3,
      sheets: 2,
      pages: undefined,
      unit: "mm",
    });
    assert.deepEqual(migrated({ version: 2, sheets: 1 }, 3, steps), {
      version: 3,
      sheets: 1,
      unit: "mm",
    });
    // The format of today goes through as it is.
    const today = { version: 3, sheets: 1 };
    assert.equal(migrated(today, 3, steps), today);
  });

  it("refuses a format that is newer, none, or one without a way", () => {
    assert.throws(
      () => migrated({ version: 4 }, 3, {}),
      /format 4; this Promptline reads up to the format 3\. A newer Promptline reads it\./,
    );
    assert.throws(() => migrated({ version: 1 }, 3, { 1: (raw) => raw }), {
      message:
        "The document has the format 1, for which this Promptline knows no way to the format 3.",
    });
    for (const version of [undefined, "1", 0, 1.5, -1]) {
      assert.throws(
        () => migrated({ version }, 3, {}),
        /no format that Promptline knows/,
      );
    }
  });

  it("has a step from each older format to the next", () => {
    for (let version = 1; version < FORMAT_VERSION; version += 1) {
      assert.equal(typeof MIGRATIONS[version], "function", `step ${version}`);
    }
    // A document read from a file passes through it.
    const welcome = welcomeDocument();
    assert.deepEqual(
      documentFrom(JSON.parse(JSON.stringify(welcome))),
      welcome,
    );
    assert.throws(
      () => documentFrom({ ...welcome, version: 0 }),
      /no format that Promptline knows: 0/,
    );
  });
});
