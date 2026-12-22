import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { zipSync } from "fflate";
import { asJson, fromJson } from "../src/shared/as-json.ts";
import {
  documentFrom,
  packProject,
  unpackProjectFile,
} from "../src/shared/document/file.ts";
import {
  MIGRATIONS,
  migrated,
  platesInRows,
} from "../src/shared/document/migrations.ts";
import { FORMAT_VERSION } from "../src/shared/document/model.ts";
import { plateOf } from "../src/shared/document/plates.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

// Each fixture is a folder of the files of a project, which Git keeps as text to
// read; the tests zip it as Promptline saves a project.
const FIXTURES = new URL("fixtures/formats/", import.meta.url);
const fixtures = readdirSync(FIXTURES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

/**
 * A fixture as the file of a project: the files of its folder, zipped, those of its
 * folders too, as the pictures of the format 3 in blobs/. Git keeps a picture with the
 * suffix of its type, by which a person reviews it; the file of a project names its
 * entry by the digest alone.
 */
function fixtureFile(name: string): Uint8Array {
  const folder = new URL(`${name}/`, FIXTURES);
  return zipSync(
    Object.fromEntries(
      readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => {
          const file = path
            .relative(
              fileURLToPath(folder),
              path.join(entry.parentPath, entry.name),
            )
            .replaceAll(path.sep, "/");
          return [
            file.replace(/^(blobs\/[0-9a-f]{64})\.png$/, "$1"),
            new Uint8Array(readFileSync(new URL(file, folder))),
          ];
        }),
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
      // The window gets both as their JSON, and makes the very same of it.
      assert.deepEqual(fromJson(asJson(document)), document, name);
      assert.deepEqual(fromJson(asJson(chat)), chat, name);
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

describe("the pictures of the format 3, entries of their own", () => {
  it("open as data URLs, the same string in the drawing and in the chat", () => {
    const { document, chat } = unpackProjectFile(fixtureFile("v3-pictures"));
    const noise = document.objects.noise as { src: string };
    assert.match(noise.src, /^data:image\/png;base64,iVBOR/);
    const picture = chat.entries.find((entry) => entry.type === "picture") as {
      src: string;
    };
    assert.equal(picture.src, noise.src);
  });
});

describe("the plates of the format 1, side by side in one row", () => {
  it("move into rows of three, each object with its plate", () => {
    const old = unpackProjectFile(fixtureFile("v1-plates")).document;
    const today = unpackProjectFile(fixtureFile("v2-plates")).document;
    assert.deepEqual(old, today);
    assert.deepEqual(
      Object.keys(old.objects).map((id) => plateOf(old, id)),
      [0, 1, 2, 3],
    );
    // The first plate stays; the second moves by the wider space, without its
    // formulas of x and y; a path by the middle of its outline; the fourth under the
    // first.
    assert.deepEqual(old.objects.base?.transform, [1, 0, 0, 1, 20, 20]);
    assert.deepEqual(old.objects.side?.transform, [1, 0, 0, 1, 495, 20]);
    assert.deepEqual(old.objects.side?.formulas, { width: "100" });
    assert.deepEqual(old.objects.back?.transform, [1, 0, 0, 1, 50, 0]);
    assert.deepEqual(old.objects.lid?.transform, [1, 0, 0, 1, 50, 570]);
  });

  it("leave a drawing of one plate, the drafts of variants and data that is no drawing as they are", () => {
    const one = { version: 1, plates: 1, objects: {} };
    assert.equal(platesInRows(one), one);
    for (const raw of [
      { plates: 2, objects: {} },
      { plates: 2, artboard: { width: 100 }, objects: {} },
      { plates: 2, artboard: { width: 100, height: 100 } },
      { plates: 2, artboard: { width: 100, height: 100 }, objects: "none" },
    ]) {
      assert.equal(platesInRows(raw), raw);
    }
    const square = (x: number, more: object = {}) => ({
      kind: "rect",
      transform: [1, 0, 0, 1, x, 0],
      width: 10,
      height: 10,
      ...more,
    });
    const moved = platesInRows({
      plates: 3,
      artboard: { width: 100, height: 100 },
      objects: {
        draft: square(130, { variant: "B" }),
        chosen: square(130, { variant: "A" }),
        odd: { kind: "rect" },
        broken: { kind: "path", transform: [1, 0, 0, 1, 250, 0], d: 5 },
        empty: { kind: "path", transform: [1, 0, 0, 1, 260, 0], d: "" },
        plain: square(10),
      },
    }).objects as Record<string, { transform?: number[] }>;
    // A small plate keeps the space of 20 mm beside it, so that the second row is
    // the first to move; an object that can't be measured counts by its origin.
    assert.deepEqual(moved.draft?.transform, [1, 0, 0, 1, 130, 0]);
    assert.deepEqual(moved.chosen?.transform, [1, 0, 0, 1, 130, 0]);
    assert.deepEqual(moved.odd, { kind: "rect" });
    assert.deepEqual(moved.broken?.transform, [1, 0, 0, 1, 250, 0]);
    // A path of nothing has no box: its origin counts too.
    assert.deepEqual(moved.empty?.transform, [1, 0, 0, 1, 260, 0]);
    assert.deepEqual(moved.plain?.transform, [1, 0, 0, 1, 10, 0]);
    const four = platesInRows({
      plates: 4,
      artboard: { width: 100, height: 100 },
      objects: { last: square(370) },
    }).objects as Record<string, { transform?: number[] }>;
    assert.deepEqual(four.last?.transform, [1, 0, 0, 1, 10, 140]);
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
