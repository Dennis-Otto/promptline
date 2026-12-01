import assert from "node:assert/strict";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  faceName,
  fontFolders,
  fontLibrary,
  fontNames,
  loadedFont,
  MAX_FONT,
  namesOf,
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

const resolve = createRequire(import.meta.url).resolve;
const REGULAR = resolve("@fontsource/inter/files/inter-latin-400-normal.woff");
const BOLD = resolve("@fontsource/inter/files/inter-latin-700-normal.woff");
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
    const named = (names: Record<string, string>) =>
      namesOf({ getEnglishName: (name) => names[name] });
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
    const folder = mkdtempSync(path.join(tmpdir(), "promptline-fonts-"));
    mkdirSync(path.join(folder, "nested"));
    copyFileSync(BOLD, path.join(folder, "a-bold.woff"));
    copyFileSync(REGULAR, path.join(folder, "nested", "b-regular.woff"));
    copyFileSync(REGULAR, path.join(folder, "c-again.woff"));
    writeFileSync(path.join(folder, "broken.ttf"), "no font");
    writeFileSync(path.join(folder, "notes.txt"), "no font either");
    writeFileSync(path.join(folder, "huge.otf"), new Uint8Array(MAX_FONT + 1));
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
    // Read once; the bytes only of a family that it found.
    let reads = 0;
    const library = fontLibrary(
      () => [folder],
      async (folders) => {
        reads += 1;
        return systemFonts(folders, noPause);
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
    assert.equal(await library.bytes("../secret"), null);
    rmSync(path.join(folder, "c-again.woff"));
    assert.equal(await library.bytes("Inter"), null);
    assert.equal(reads, 1);
    // Without their own pause and reader, a file at a time as the app does it.
    const one = mkdtempSync(path.join(tmpdir(), "promptline-fonts-"));
    copyFileSync(REGULAR, path.join(one, "inter.woff"));
    assert.equal((await systemFonts([one])).length, 1);
    assert.equal((await fontLibrary(() => [one]).families()).length, 1);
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
      /<div class="font-choice"><span class="label"[^>]*>Schrift<\/span><button type="button" data-font aria-haspopup="listbox" aria-expanded="false"><span class="family">Inter<\/span>/,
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
