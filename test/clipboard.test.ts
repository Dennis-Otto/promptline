import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import {
  type ClipboardEntry,
  type ClipboardLike,
  clipboardFiles,
  clipboardPdf,
  MAX_CLIPBOARD,
  readClipboard as read,
  writeClipboard,
} from "../src/main/clipboard.ts";
import { takesDropped } from "../src/main/dropped.ts";
import {
  clipboardMark,
  clipboardSvg,
  pastedEdit,
  pasteSource,
} from "../src/renderer/tools/edit.ts";
import type { Picture } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { importSvg } from "../src/shared/document/svg-import.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { cpuClock } from "./cpu-time.ts";

/** What the clipboard holds, of files those that the window takes. */
const readClipboard = (clipboard: ClipboardLike) =>
  read(clipboard, takesDropped);

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="20mm" height="10mm" viewBox="0 0 20 10"><rect x="1" y="2" width="5" height="4"/></svg>';

/** A clipboard that holds entries and text, and records what goes onto it. */
function fakeClipboard(
  entries: Record<string, Blob>,
  text = "",
  failing: { read?: boolean; text?: boolean; write?: boolean } = {},
) {
  const written: unknown[] = [];
  const clipboard: ClipboardLike = {
    read: async () => {
      if (failing.read) {
        throw new Error("no access");
      }
      const entry: ClipboardEntry = {
        types: Object.keys(entries),
        getType: async (type) => entries[type],
      };
      return Object.keys(entries).length > 0 ? [entry] : [];
    },
    readText: async () => {
      if (failing.text) {
        throw new Error("no access");
      }
      return text;
    },
    write: async (items) => {
      if (failing.write) {
        throw new Error("no SVG here");
      }
      written.push(...items);
    },
    writeText: async (value) => {
      written.push(value);
    },
  };
  return { clipboard, written };
}

describe("the clipboard of the system", () => {
  it("gives the SVG that a drawing program copied, as SVG or as text", async () => {
    const asSvg = fakeClipboard({
      "image/svg+xml": new Blob([SVG], { type: "image/svg+xml" }),
    });
    assert.deepEqual(await readClipboard(asSvg.clipboard), {
      files: [],
      pdf: false,
      svg: SVG,
      picture: null,
    });
    assert.equal(
      (await readClipboard(fakeClipboard({}, SVG).clipboard)).svg,
      SVG,
    );
    assert.equal(
      (await readClipboard(fakeClipboard({}, "just words").clipboard)).svg,
      null,
    );
    const locked = fakeClipboard({}, SVG, { read: true, text: true });
    assert.deepEqual(await readClipboard(locked.clipboard), {
      files: [],
      pdf: false,
      svg: null,
      picture: null,
    });
  });

  it("gives the data of a PDF that a drawing program copied", async () => {
    const PDF = new TextEncoder().encode("%PDF-1.7\n%%EOF\n");
    // Under the names that Illustrator gives it on Windows and macOS.
    for (const type of [
      "application/pdf",
      'electron application/osclipboard;format="Portable Document Format"',
      "electron application/osclipboard;format=com.adobe.pdf",
    ]) {
      const data = fakeClipboard({ [type]: new Blob([PDF]) });
      const found = await clipboardPdf(await data.clipboard.read());
      assert.deepEqual(found && Array.from(found), Array.from(PDF), type);
      assert.equal((await readClipboard(data.clipboard)).pdf, true);
    }
    // Where an SVG comes with the data, as from Illustrator, the SVG is pasted.
    const both = fakeClipboard({
      "application/pdf": new Blob([PDF]),
      "image/svg+xml": new Blob([SVG]),
    });
    assert.equal((await readClipboard(both.clipboard)).pdf, false);
    // No PDF: data that isn't one, or none at all.
    for (const entries of [
      { "application/pdf": new Blob(["no PDF"]) },
      { "text/plain": new Blob(["words"]) },
    ]) {
      assert.equal(
        await clipboardPdf(await fakeClipboard(entries).clipboard.read()),
        null,
      );
    }
  });

  it("gives the files copied in a file manager that the window takes, by their names alone", async () => {
    const at = (name: string) =>
      process.platform === "win32"
        ? `C:\\Templates\\${name}`
        : `/templates/${name}`;
    const names = [
      "Größe 1.svg",
      "Lid.dxf",
      "Box.PDF",
      "Logo.ai",
      "Photo.JPEG",
      "Cut.png",
      "Old.webp",
      "Tray.xs",
      "Older.xcs",
      "Kit.promptline",
      "Vase.stl",
    ];
    const list = [
      "# Copied by a file manager",
      ...[...names, "Letter.docx", "svg", "Lid.dxf"].map(
        (name) => pathToFileURL(at(name)).href,
      ),
      // No file, and an address that is no path on any system.
      "https://example.com/a.svg",
      "file:///C:/a%2Fb.svg",
      "",
    ].join("\r\n");
    const copied = fakeClipboard(
      {
        "text/uri-list": new Blob([list]),
        // The icon that the Finder puts beside them.
        "image/png": new Blob([PNG], { type: "image/png" }),
      },
      names.join("\n"),
    );
    assert.deepEqual(
      await clipboardFiles(await copied.clipboard.read(), takesDropped),
      names.map(at),
    );
    const held = await readClipboard(copied.clipboard);
    assert.deepEqual(held.files, names);
    assert.equal(pasteSource(held, null), "files");
    // Files of another kind leave what else is there.
    const other = await readClipboard(
      fakeClipboard({
        "text/uri-list": new Blob([pathToFileURL(at("Letter.docx")).href]),
      }).clipboard,
    );
    assert.deepEqual(other.files, []);
    assert.equal(pasteSource(other, null), "own");
  });

  it("pastes what is left where an entry goes while it is read", async () => {
    const clipboard: ClipboardLike = {
      ...fakeClipboard({}, SVG).clipboard,
      read: async () => [
        {
          types: ["image/png", "text/uri-list"],
          getType: async () => {
            throw new Error("NotFoundError");
          },
        },
      ],
    };
    assert.deepEqual(await readClipboard(clipboard), {
      files: [],
      pdf: false,
      svg: SVG,
      picture: null,
    });
  });

  it("gives a picture as PNG, as large as it engraves sharply, unless it is too large", async () => {
    const picture = await readClipboard(
      fakeClipboard({ "image/png": new Blob([PNG], { type: "image/png" }) })
        .clipboard,
    );
    assert.match(String(picture.picture?.src), /^data:image\/png;base64,iVBOR/);
    // One pixel of the 254 of an inch.
    assert.equal(picture.picture?.width, 0.1);
    const huge = await readClipboard(
      fakeClipboard({
        "image/png": new Blob([new Uint8Array(MAX_CLIPBOARD + 1)]),
      }).clipboard,
    );
    assert.equal(huge.picture, null);
    const broken = await readClipboard(
      fakeClipboard({ "image/png": new Blob([new Uint8Array(8)]) }).clipboard,
    );
    assert.equal(broken.picture, null);
  });

  it("takes the SVG of what Promptline copied, as SVG and text or as text alone", async () => {
    const made: Record<string, unknown>[] = [];
    const entry = (payloads: Record<string, string | Blob>) => {
      made.push(payloads);
      return payloads;
    };
    const both = fakeClipboard({});
    assert.equal(await writeClipboard(both.clipboard, entry, SVG), true);
    assert.equal(both.written.length, 1);
    assert.deepEqual(Object.keys(made[0] ?? {}), [
      "text/plain",
      "image/svg+xml",
    ]);
    const plain = fakeClipboard({}, "", { write: true });
    assert.equal(await writeClipboard(plain.clipboard, entry, SVG), true);
    assert.deepEqual(plain.written, [SVG]);
    assert.equal(await writeClipboard(both.clipboard, entry, "hello"), false);
    assert.equal(await writeClipboard(both.clipboard, entry, 3), false);
  });
});

describe("copy and paste with other programs", () => {
  it("copies the selection alone as SVG in mm", () => {
    const svg = clipboardSvg(welcomeDocument(), ["frame", "gone"]);
    assert.match(svg, /<svg /);
    assert.equal(importSvg(svg).shapes.length, 1);
  });

  it("pastes what another program copied since, also a picture after a copy of its own", () => {
    const own = SVG;
    const picture = { src: "data:image/png;base64,AAAA", width: 5, height: 5 };
    const none = { svg: null, picture: null, pdf: false, files: [] };
    // Its own SVG on the clipboard stands for its own copy.
    assert.equal(pasteSource({ ...none, svg: own }, own), "own");
    // A picture without an SVG is always of another program.
    assert.equal(pasteSource({ ...none, picture }, own), "picture");
    assert.equal(pasteSource({ ...none, picture }, null), "picture");
    assert.equal(pasteSource({ ...none, svg: "<svg/>", picture }, own), "svg");
    assert.equal(pasteSource({ ...none, pdf: true }, own), "pdf");
    // A text, which pastes nothing, leaves Promptline's own copy.
    assert.equal(pasteSource(none, own), "own");
    assert.equal(pasteSource(none, null), "own");
  });

  it("pastes its own copy that didn't fit onto the clipboard, not what still lies there", () => {
    const held = {
      svg: "<svg id='before'/>",
      picture: null,
      pdf: false,
      files: [],
    };
    const picture = {
      ...held,
      svg: null,
      picture: { src: "data:image/png;base64,AAAA", width: 5, height: 5 },
    };
    const pdf = { ...held, svg: null, pdf: true };
    const files = { ...held, svg: null, files: ["Lid.dxf", "Box.svg"] };
    for (const before of [held, picture, pdf, files]) {
      assert.equal(pasteSource(before, clipboardMark(before)), "own");
    }
    // What is copied after it comes first again.
    assert.equal(pasteSource(picture, clipboardMark(held)), "picture");
    assert.equal(
      pasteSource({ ...files, files: ["Base.svg"] }, clipboardMark(files)),
      "files",
    );
  });

  it("pastes shapes where they lay, or a picture at the corner, onto the top open layer", () => {
    const document = welcomeDocument();
    const shapes = importSvg(SVG).shapes;
    const made = pastedEdit(document, { shapes });
    assert.equal(made?.edit.label, "Paste Rectangle 1");
    const after = applyAll(document, made?.edit.operations ?? []).document;
    assert.deepEqual(
      after.objects[made?.ids[0] as string]?.transform,
      [1, 0, 0, 1, 1, 2],
    );
    const picture = pastedEdit(document, {
      shapes: [],
      picture: {
        src: `data:image/png;base64,${PNG.toString("base64")}`,
        width: 5,
        height: 5,
      },
    });
    assert.equal(picture?.edit.label, "Paste Picture");
    const pasted = applyAll(document, picture?.edit.operations ?? []).document
      .objects[picture?.ids[0] as string] as Picture;
    assert.equal(pasted.kind, "image");
    assert.equal(pasted.width, 5);
    assert.equal(pastedEdit(document, { shapes: [] }), null);
    const locked = applyAll(document, [
      { type: "update-layer", id: "layer-1", patch: { locked: true } },
      { type: "update-layer", id: "engrave", patch: { locked: true } },
    ]).document;
    assert.equal(pastedEdit(locked, { shapes }), null);
    // Several are named by their count.
    const two = pastedEdit(document, { shapes: [...shapes, ...shapes] });
    assert.equal(two?.edit.label, "Paste 2 objects");
  });

  it("gives each shape an id of its own, thousands of them within a moment", () => {
    const document = welcomeDocument();
    const [shape] = importSvg(SVG).shapes;
    assert.ok(shape);
    const taken = pastedEdit(document, { shapes: [shape] });
    const before = applyAll(document, taken?.edit.operations ?? []).document;
    const spent = cpuClock();
    const made = pastedEdit(before, { shapes: Array(5_000).fill(shape) });
    // Before, each took a drawing of its own: a quarter of a minute.
    assert.ok(spent() < 5_000);
    assert.equal(new Set(made?.ids).size, 5_000);
    assert.equal(made?.ids.includes(taken?.ids[0] as string), false);
    const after = applyAll(before, made?.edit.operations ?? []).document;
    assert.equal(
      Object.keys(after.objects).length,
      Object.keys(before.objects).length + 5_000,
    );
    // A shape that no drawing takes is refused as before.
    assert.throws(
      () =>
        pastedEdit(document, {
          shapes: [{ ...shape, transform: [1, 0, 0, 1, Number.NaN, 0] }],
        }),
      /six finite numbers/,
    );
  });
});
