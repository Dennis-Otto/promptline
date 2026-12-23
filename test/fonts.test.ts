import assert from "node:assert/strict";
import {
  closeSync,
  copyFileSync,
  fstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, it } from "node:test";
import {
  FONT_CACHE_VERSION,
  faceName,
  fontCacheJson,
  fontFolders,
  fontLibrary,
  fontNames,
  type KnownFont,
  knownFonts,
  loadedFont,
  MAX_FONT,
  MAX_FONT_FILE,
  MAX_SYSTEM_FONT,
  namesOf,
  scanFonts,
  systemFonts,
} from "../src/main/fonts.ts";
import {
  fontMenuHtml,
  fontPreviewSvg,
  inspect,
  inspectorHtml,
} from "../src/renderer/inspector.ts";
import { textEdit } from "../src/renderer/tools/text.ts";
import { packProject, unpackProject } from "../src/shared/document/file.ts";
import { DocumentError, fontProblem } from "../src/shared/document/model.ts";
import { apply } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { textOf } from "../src/shared/i18n.ts";
import { tempFolder } from "./temp.ts";

const resolve = createRequire(import.meta.url).resolve;
const REGULAR = resolve("@fontsource/inter/files/inter-latin-400-normal.woff");
const BOLD = resolve("@fontsource/inter/files/inter-latin-700-normal.woff");
const LIGHT = resolve("@fontsource/inter/files/inter-latin-300-normal.woff");
const MEDIUM = resolve("@fontsource/inter/files/inter-latin-500-normal.woff");
const noPause = async () => {};

describe("the fonts of the system", () => {
  it("lie in the folders of each system and of the user", () => {
    assert.deepEqual(
      fontFolders(
        "win32",
        { WINDIR: "D:\\Win", LOCALAPPDATA: "D:\\Local" },
        "h",
      ),
      [
        path.join("D:\\Win", "Fonts"),
        path.join("D:\\Local", "Microsoft", "Windows", "Fonts"),
      ],
    );
    assert.deepEqual(fontFolders("win32", {}, "h"), [
      path.join("C:\\Windows", "Fonts"),
    ]);
    assert.ok(fontFolders("darwin", {}, "/Users/a").includes("/Library/Fonts"));
    assert.ok(
      fontFolders("linux", {}, "/home/a").includes(
        path.join("/home/a", ".fonts"),
      ),
    );
  });

  it("are read by their names, each style once, a regular one by its family alone", async () => {
    assert.deepEqual(fontNames(readFileSync(REGULAR)), {
      family: "Inter",
      style: "Regular",
    });
    assert.equal(fontNames(new Uint8Array([1, 2, 3])), null);
    /** The names of a font that says them in English, for Windows alone. */
    const named = (names: Record<string, string>) =>
      namesOf({
        windows: Object.fromEntries(
          Object.entries(names).map(([name, en]) => [name, { en }]),
        ),
      });
    assert.deepEqual(
      named({ typographicFamily: "Big ", typographicSubfamily: "Light" }),
      { family: "Big", style: "Light" },
    );
    assert.deepEqual(named({ fontFamily: "Small" }), {
      family: "Small",
      style: "Regular",
    });
    assert.equal(named({ fontFamily: " " }), null);
    assert.equal(named({}), null);
    assert.equal(namesOf({}), null);
    // MS Gothic names itself for Windows, and for the Mac no more than its licence.
    assert.deepEqual(
      namesOf({
        macintosh: { license: { en: "Microsoft supplied font." } },
        windows: {
          fontFamily: { ja: "ＭＳ ゴシック", en: "MS Gothic" },
          fontSubfamily: { ja: "標準", en: "Regular" },
        },
      }),
      { family: "MS Gothic", style: "Regular" },
    );
    // The first system with a family says the style too, as before.
    assert.deepEqual(
      namesOf({
        unicode: { fontFamily: { en: "Big Light" } },
        windows: {
          typographicFamily: { en: "Big" },
          typographicSubfamily: { en: "Light" },
        },
      }),
      { family: "Big Light", style: "Regular" },
    );
    // A font without a name in English goes by the one that it has.
    assert.deepEqual(
      namesOf({
        windows: {
          fontFamily: { zh: "站酷快乐体" },
          fontSubfamily: { zh: "Regular" },
        },
      }),
      { family: "站酷快乐体", style: "Regular" },
    );
    const folder = tempFolder("promptline-fonts-");
    mkdirSync(path.join(folder, "nested"));
    copyFileSync(BOLD, path.join(folder, "a-bold.woff"));
    copyFileSync(REGULAR, path.join(folder, "nested", "b-regular.woff"));
    copyFileSync(REGULAR, path.join(folder, "c-again.woff"));
    writeFileSync(path.join(folder, "broken.ttf"), "no font");
    writeFileSync(path.join(folder, "notes.txt"), "no font either");
    writeFileSync(
      path.join(folder, "large.otf"),
      new Uint8Array(MAX_SYSTEM_FONT + 1),
    );
    const found = await systemFonts(
      [folder, path.join(folder, "missing")],
      noPause,
    );
    assert.deepEqual(found, [
      {
        family: "Inter",
        style: "Regular",
        file: path.join(folder, "c-again.woff"),
      },
      {
        family: "Inter Bold",
        style: "Bold",
        file: path.join(folder, "a-bold.woff"),
      },
    ]);
    assert.equal(
      faceName({ family: "Arial", style: "Bold Italic" }),
      "Arial Bold Italic",
    );
    // The bytes only of a family that it found.
    let looks = 0;
    const library = fontLibrary(
      () => [folder],
      null,
      async (folders, known) => {
        looks += 1;
        return scanFonts(folders, known, noPause);
      },
    );
    assert.deepEqual(await library.families(), [
      { family: "Inter", style: "Regular" },
      { family: "Inter Bold", style: "Bold" },
    ]);
    assert.equal(
      (await library.bytes("Inter"))?.length,
      readFileSync(REGULAR).length,
    );
    assert.equal(looks, 1);
    // A family that it doesn't know is looked for once more, as it may be new.
    assert.equal(await library.bytes("../secret"), null);
    assert.equal(looks, 2);
    rmSync(path.join(folder, "c-again.woff"));
    assert.equal(await library.bytes("Inter"), null);
    // Without their own pause and reader, a file at a time as the app does it.
    const one = tempFolder("promptline-fonts-");
    copyFileSync(REGULAR, path.join(one, "inter.woff"));
    assert.equal((await systemFonts([one])).length, 1);
    assert.equal((await fontLibrary(() => [one]).families()).length, 1);
  });

  it("keep their names between the starts, and read only the files that came or changed", async () => {
    const folder = tempFolder("promptline-fonts-");
    const cache = path.join(tempFolder("promptline-cache-"), "font-cache.json");
    copyFileSync(REGULAR, path.join(folder, "regular.woff"));
    copyFileSync(BOLD, path.join(folder, "bold.woff"));
    writeFileSync(path.join(folder, "broken.ttf"), "no font");
    // As long as the largest file and one byte more, without a byte written to the disk.
    writeFileSync(path.join(folder, "huge.otf"), "");
    truncateSync(path.join(folder, "huge.otf"), MAX_FONT_FILE + 1);
    const read: string[] = [];
    // A start of the app: a library of its own on the same cache file.
    const start = () =>
      fontLibrary(
        () => [folder],
        cache,
        (folders, known) =>
          scanFonts(folders, known, noPause, async (file) => {
            read.push(path.basename(file));
            return new Uint8Array(readFileSync(file));
          }),
      );
    const names = async (library: ReturnType<typeof start>) =>
      (await library.families()).map((each) => each.family);
    const first = start();
    assert.deepEqual(await names(first), ["Inter", "Inter Bold"]);
    // Each file read once, the one larger than MAX_FONT_FILE not at all.
    assert.deepEqual(read.sort(), ["bold.woff", "broken.ttf", "regular.woff"]);
    const kept = JSON.parse(readFileSync(cache, "utf8"));
    assert.equal(kept.version, FONT_CACHE_VERSION);
    assert.deepEqual(kept.files[path.join(folder, "huge.otf")], {
      size: MAX_FONT_FILE + 1,
      mtime: statSync(path.join(folder, "huge.otf")).mtimeMs,
      fonts: [],
    });
    assert.deepEqual(kept.files[path.join(folder, "broken.ttf")].fonts, []);
    assert.deepEqual(kept.files[path.join(folder, "regular.woff")].fonts, [
      { family: "Inter", style: "Regular" },
    ]);
    // Asked again, and after a new start: nothing read, the cache as it was.
    read.length = 0;
    // When the cache was written last, read through the open file, as a look at its
    // name and then a read of it could find two files.
    const writtenAt = () => {
      const opened = openSync(cache, "r");
      try {
        return fstatSync(opened).mtimeMs;
      } finally {
        closeSync(opened);
      }
    };
    const written = writtenAt();
    assert.deepEqual(await names(first), ["Inter", "Inter Bold"]);
    const again = start();
    assert.deepEqual(await names(again), ["Inter", "Inter Bold"]);
    assert.deepEqual(read, []);
    assert.equal(writtenAt(), written);
    // A font that came: only it is read, and the cache keeps it.
    copyFileSync(LIGHT, path.join(folder, "light.woff"));
    assert.deepEqual(await names(again), [
      "Inter",
      "Inter Bold",
      "Inter Light",
    ]);
    assert.deepEqual(read, ["light.woff"]);
    // A file that changed is read again; one that went goes from the list and the cache.
    read.length = 0;
    writeFileSync(path.join(folder, "broken.ttf"), "still no font");
    rmSync(path.join(folder, "bold.woff"));
    assert.deepEqual(await names(again), ["Inter", "Inter Light"]);
    assert.deepEqual(read, ["broken.ttf"]);
    const files = Object.keys(JSON.parse(readFileSync(cache, "utf8")).files);
    assert.equal(files.length, 4);
    assert.equal(files.includes(path.join(folder, "bold.woff")), false);
    // A family new since the last look gives its bytes, looked for anew.
    copyFileSync(BOLD, path.join(folder, "bold-again.woff"));
    assert.equal(
      (await again.bytes("Inter Bold"))?.length,
      readFileSync(BOLD).length,
    );
    // Asks at the same time share one look.
    read.length = 0;
    copyFileSync(MEDIUM, path.join(folder, "medium.woff"));
    const [one, two] = await Promise.all([names(again), names(again)]);
    assert.deepEqual(one, two);
    assert.deepEqual(read, ["medium.woff"]);
    // A cache that can't be written, or read, leaves the fonts as they are.
    const lost = fontLibrary(
      () => [folder],
      path.join(folder, "missing", "font-cache.json"),
    );
    assert.equal((await lost.families()).length, 4);
    writeFileSync(cache, "{ no json");
    assert.equal((await start().families()).length, 4);
  });

  it("look at each file once, read again what changed or couldn't be read, and leave out what went", async () => {
    const folder = tempFolder("promptline-fonts-");
    copyFileSync(REGULAR, path.join(folder, "regular.woff"));
    const file = path.join(folder, "regular.woff");
    const { size, mtimeMs } = statSync(file);
    const fonts = [{ family: "Old", style: "Regular" }];
    const read = async () => new Uint8Array(readFileSync(file));
    // Known with the same size and time: its names as they were, nothing read.
    const kept = await scanFonts(
      [folder],
      new Map([[file, { size, mtime: mtimeMs, fonts }]]),
      noPause,
      async () => assert.fail("read"),
    );
    assert.deepEqual(kept.fonts, [{ family: "Old", style: "Regular", file }]);
    // The same size at another time, or another size: read again.
    for (const known of [
      { size, mtime: mtimeMs - 1000, fonts },
      { size: size + 1, mtime: mtimeMs, fonts },
    ]) {
      const scanned = await scanFonts(
        [folder],
        new Map([[file, known]]),
        noPause,
        read,
      );
      assert.equal(scanned.fonts[0]?.family, "Inter");
    }
    // A file that can't be read now isn't kept, so that the next look reads it.
    const unread = await scanFonts(
      [folder],
      new Map(),
      noPause,
      async () => null,
    );
    assert.deepEqual(unread, { fonts: [], known: new Map() });
    // A file that goes between the listing and its look is left out.
    for (const name of ["b.woff", "c.woff", "d.woff"]) {
      copyFileSync(REGULAR, path.join(folder, name));
    }
    const gone = await scanFonts(
      [folder],
      new Map(),
      async () => {
        for (const name of readdirSync(folder)) {
          rmSync(path.join(folder, name), { force: true });
        }
      },
      read,
    );
    assert.equal(gone.known.size, 1);
  });

  it("read a cache of its version alone, and of it the entries that are ones", () => {
    const known = new Map<string, KnownFont>([
      [
        "/a.ttf",
        { size: 1, mtime: 2, fonts: [{ family: "A", style: "Bold" }] },
      ],
      ["/b.ttf", { size: 3, mtime: 4, fonts: [] }],
      [
        "/c.ttc",
        {
          size: 5,
          mtime: 6,
          fonts: [
            { family: "C", style: "Regular", face: 0 },
            { family: "C", style: "Bold", face: 2 },
          ],
        },
      ],
    ]);
    assert.deepEqual(knownFonts(JSON.parse(fontCacheJson(known))), known);
    assert.equal(knownFonts(null).size, 0);
    assert.equal(knownFonts({ version: 0, files: {} }).size, 0);
    assert.equal(knownFonts({ version: FONT_CACHE_VERSION }).size, 0);
    assert.equal(
      knownFonts({ version: FONT_CACHE_VERSION, files: null }).size,
      0,
    );
    assert.deepEqual(
      [
        ...knownFonts({
          version: FONT_CACHE_VERSION,
          files: {
            "/none": null,
            "/size": { size: "1", mtime: 2, fonts: [] },
            "/time": { size: 1, fonts: [] },
            "/fonts": { size: 1, mtime: 2 },
            "/style": { size: 1, mtime: 2, fonts: [{ family: "A" }] },
            "/family": { size: 1, mtime: 2, fonts: [{ style: "Bold" }] },
            "/face": {
              size: 1,
              mtime: 2,
              fonts: [{ family: "A", style: "Bold", face: "1" }],
            },
            "/null": { size: 1, mtime: 2, fonts: [null] },
            "/ok": {
              size: 1,
              mtime: 2,
              fonts: [{ family: "A", style: "Bold" }],
            },
          },
        }).keys(),
      ],
      ["/ok"],
    );
  });

  it("take a file that the user loads, as a data URL, or say why not", () => {
    const bytes = new Uint8Array(readFileSync(REGULAR));
    // A bold file goes by its family and its style.
    const bold = loadedFont(new Uint8Array(readFileSync(BOLD)), "Bold.woff");
    assert.equal(typeof bold !== "string" && bold.family, "Inter Bold");
    const woff = loadedFont(bytes, "Inter.woff");
    assert.ok(typeof woff !== "string");
    assert.equal(woff.family, "Inter");
    assert.match(woff.src, /^data:font\/woff;base64,/);
    assert.match(
      String((loadedFont(bytes, "Inter.otf") as { src: string }).src),
      /^data:font\/otf;/,
    );
    assert.match(
      String((loadedFont(bytes, "Inter.ttf") as { src: string }).src),
      /^data:font\/ttf;/,
    );
    assert.match(String(loadedFont(new Uint8Array(4), "x.ttf")), /no font/);
    assert.match(
      String(loadedFont(new Uint8Array(MAX_FONT + 1), "big.ttf")),
      /larger than 10 MB/,
    );
    assert.equal(loadedFont(null, "gone.ttf"), "gone.ttf couldn't be read.");
    // In the language of the window.
    const de = textOf("de");
    assert.equal(
      loadedFont(null, "weg.ttf", de),
      "weg.ttf lässt sich nicht lesen.",
    );
    assert.equal(
      loadedFont(new Uint8Array(MAX_FONT + 1), "groß.ttf", de),
      "groß.ttf ist größer als 10 MB.",
    );
    assert.match(
      String(loadedFont(new Uint8Array(4), "x.ttf", de)),
      /^x\.ttf ist keine Schrift, die Promptline liest/,
    );
  });
});

describe("the fonts of a document", () => {
  const src = `data:font/woff;base64,${readFileSync(REGULAR).toString("base64")}`;

  it("are kept by their families, which a step adds and undo takes back", () => {
    const document = welcomeDocument();
    const added = apply(document, {
      type: "set-font",
      family: "Mine",
      font: { family: "Mine", src },
    });
    assert.equal(added.document.fonts?.Mine?.src, src);
    assert.equal(
      apply(added.document, added.inverse).document.fonts?.Mine,
      undefined,
    );
    const removed = apply(added.document, {
      type: "set-font",
      family: "Mine",
      font: null,
    });
    assert.equal(removed.document.fonts?.Mine, undefined);
    assert.throws(
      () =>
        apply(document, {
          type: "set-font",
          family: "Mine",
          font: { family: "Other", src },
        }),
      DocumentError,
    );
    assert.match(
      String(fontProblem("Mine", { family: "Mine", src: "data:text/plain,x" })),
      /data URL/,
    );
    assert.match(String(fontProblem(" ", null)), /family/);
    // A family named like what every object of JavaScript has is one like any other.
    for (const family of ["constructor", "__proto__"]) {
      const odd = apply(document, {
        type: "set-font",
        family,
        font: { family, src },
      });
      assert.deepEqual(Object.keys(odd.document.fonts ?? {}), [family]);
      const undone = apply(odd.document, odd.inverse).document;
      assert.deepEqual(Object.keys(undone.fonts ?? {}), []);
    }
    // A project file keeps them.
    const file = packProject(added.document, "0.1.0");
    assert.equal(unpackProject(file).fonts?.Mine?.src, src);
  });

  it("change the font of a text, which its button shows", () => {
    const document = welcomeDocument();
    const outline = (
      _text: string,
      _size: number,
      _layout?: unknown,
      family?: string,
    ) => `M0 0 L1 1 ${family}`;
    const edit = textEdit(document, "title", { fontFamily: "Arial" }, outline, {
      size: "no size",
      empty: "no letter",
    });
    assert.ok(edit && typeof edit !== "string");
    assert.equal(edit.label, "Change the font of the text");
    const patch = (
      edit.operations[0] as unknown as {
        patch: { fontFamily: string; d: string };
      }
    ).patch;
    assert.equal(patch.fontFamily, "Arial");
    assert.match(patch.d, /Arial$/);
    const bounds = () => [0, 0, 1, 1] as const;
    const inspection = inspect(document, ["title"], bounds, "de");
    assert.equal(inspection.font, "Inter");
    assert.match(
      inspectorHtml(inspection, "de"),
      /<div class="font-choice"><button type="button" data-font aria-haspopup="listbox" aria-expanded="false"><span class="label">Schrift<\/span><span class="family">Inter<\/span>/,
    );
    assert.equal(inspect(document, ["frame"], bounds).font, undefined);
  });
});

describe("the list of the fonts", () => {
  it("offers loading, the fonts of the document, Inter and those of the system", () => {
    const html = fontMenuHtml(
      { document: ["Mine"], system: ["Arial", "Inter", "Mine"] },
      "Arial",
      "de",
    );
    assert.match(
      html,
      /^<button type="button" class="load" data-load-font>Schriftdatei laden …<\/button>/,
    );
    assert.match(html, /aria-label="In diesem Dokument".*data-family="Mine"/s);
    assert.match(html, /aria-label="Mit Promptline".*data-family="Inter"/s);
    assert.match(
      html,
      /data-family="Arial" aria-selected="true"><span class="family">Arial<\/span><span class="preview" data-preview="Arial"><\/span>/,
    );
    // Inter and the fonts of the document stand once.
    assert.equal(html.split('data-family="Inter"').length, 2);
    assert.equal(html.split('data-family="Mine"').length, 2);
    const reading = fontMenuHtml({ document: [], system: null }, "Inter");
    assert.match(reading, /Reading the fonts of this computer/);
    assert.equal(reading.includes("In this document"), false);
  });

  it("previews the text in a font as its outline, fitted to its box", () => {
    assert.equal(fontPreviewSvg(null, null), "");
    assert.equal(fontPreviewSvg("M0 0", null), "");
    assert.equal(
      fontPreviewSvg("M0 0 L10 5", [0, -2, 10, 5]),
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -2 10 7" preserveAspectRatio="xMinYMid meet" aria-hidden="true"><path d="M0 0 L10 5" fill="currentColor"/></svg>',
    );
    assert.match(
      fontPreviewSvg("M0 0", [1, 1, 1, 1]),
      /viewBox="1 1 0.01 0.01"/,
    );
  });
});
