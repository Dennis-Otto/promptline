import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pendingFilesHtml, userMessageHtml } from "../src/renderer/page.ts";
import {
  admitted,
  attachable,
  attachmentsOf,
  leftOutLine,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS,
  MAX_MESSAGE_BYTES,
  safeName,
  withAttachments,
  withReferences,
  withShownAttachments,
} from "../src/shared/attachments.ts";
import { textOf } from "../src/shared/i18n.ts";

const text = textOf("en");
const file = (name: string, size = 3) => ({
  name,
  data: new Uint8Array(size),
});

describe("files that go with a message of the chat", () => {
  it("are pictures, PDFs, text, models and projects of xTool Studio, by their ending in any case", () => {
    for (const name of [
      "a.PNG",
      "b.jpeg",
      "plan.pdf",
      "Box.ai",
      "parts.csv",
      "x.dxf",
      "Probe.xs",
      "Alt.XCS",
      // A model for papercraft, whose colours are in the file beside it.
      "Lampshade.obj",
      "Lampshade.mtl",
    ]) {
      assert.ok(attachable(name), name);
    }
    for (const name of ["setup.exe", "README", "photo.heic"]) {
      assert.equal(attachable(name), false, name);
    }
  });

  it("go with a message up to 50, each up to 20 MB and 200 MB together, or say why not", () => {
    assert.equal(MAX_ATTACHMENTS, 50);
    assert.equal(MAX_MESSAGE_BYTES, 10 * MAX_ATTACHMENT_BYTES);
    assert.deepEqual(attachmentsOf(undefined, text), []);
    assert.deepEqual(attachmentsOf(null, text), []);
    const two = [file("a.png"), file("b.pdf")];
    assert.equal(attachmentsOf(two, text), two);
    // The parts of a box, each an SVG of its own.
    const parts = Array.from({ length: MAX_ATTACHMENTS }, (_, n) =>
      file(`${String(n).padStart(2, "0")}_Teil.svg`),
    );
    assert.equal(attachmentsOf(parts, text), parts);
    assert.equal(
      attachmentsOf(
        Array.from({ length: MAX_ATTACHMENTS + 1 }, () => file("a.png")),
        text,
      ),
      "At most 50 files go with a message.",
    );
    assert.equal(
      attachmentsOf("a.png", text),
      "At most 50 files go with a message.",
    );
    // Eleven of the largest are more than a message takes together.
    const large = new Uint8Array(MAX_ATTACHMENT_BYTES);
    assert.equal(
      attachmentsOf(
        Array.from({ length: 11 }, (_, n) => ({
          name: `${n}.pdf`,
          data: large,
        })),
        text,
      ),
      "The files of a message have at most 200 MB together.",
    );
    for (const wrong of [
      [null],
      [{ name: "a.png", data: "bytes" }],
      [{ data: new Uint8Array() }],
    ]) {
      assert.equal(
        attachmentsOf(wrong, text),
        "A file came without its name or its content.",
      );
    }
    assert.match(
      String(attachmentsOf([file("run.exe")], text)),
      /run\.exe can't go/,
    );
    assert.equal(
      attachmentsOf([file("huge.pdf", MAX_ATTACHMENT_BYTES + 1)], text),
      "huge.pdf is larger than 20 MB.",
    );
    assert.equal(
      textOf("de")("chat.fileTooLarge", { name: "x.pdf", size: 20 }),
      "x.pdf ist größer als 20 MB.",
    );
  });

  it("are taken as the user adds them, and those that can't go say so in one line", () => {
    const MB = 1024 * 1024;
    // Fourteen parts after 40 that wait: ten go, four stay out.
    const parts = Array.from({ length: 14 }, (_, n) => ({
      name: `${String(n).padStart(2, "0")}_Teil.svg`,
      size: 1000,
    }));
    const some = admitted(parts, { count: 40, bytes: 40_000 });
    assert.deepEqual(some.taken, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    assert.deepEqual(
      some.left.map((each) => each.why),
      ["many", "many", "many", "many"],
    );
    assert.equal(
      leftOutLine(some.left, text),
      "At most 50 files go with a message. Left out: 10_Teil.svg, 11_Teil.svg, 12_Teil.svg and 1 more.",
    );
    assert.equal(
      leftOutLine(some.left, textOf("de")),
      "Höchstens 50 Dateien gehen mit einer Nachricht. Nicht dabei: 10_Teil.svg, 11_Teil.svg, 12_Teil.svg und 1 weitere.",
    );
    // Each reason a sentence of its own, in one line; a file that goes in between.
    const mixed = admitted(
      [
        { name: "setup.exe", size: 10 },
        { name: "huge.pdf", size: 21 * MB },
        { name: "plan.pdf", size: 15 * MB },
        { name: "more.pdf", size: 15 * MB },
        { name: "Skizze.png", size: 10 },
      ],
      { count: 3, bytes: 180 * MB },
    );
    assert.deepEqual(mixed.taken, [2, 4]);
    assert.equal(
      leftOutLine(mixed.left, text),
      "Only pictures, PDFs, text, 3D models and projects of xTool Studio go with a message, such as PNG, JPEG, PDF, AI, SVG, DXF, TXT, STL or XS. Left out: setup.exe. A file has at most 20 MB. Left out: huge.pdf. The files of a message have at most 200 MB together. Left out: more.pdf.",
    );
    assert.equal(
      leftOutLine(admitted([], { count: 0, bytes: 0 }).left, text),
      null,
    );
  });

  it("are saved under safe names of their own, apart from each other", () => {
    const taken = new Set<string>();
    assert.equal(
      safeName(String.raw`C:\Users\me\Skizze Box.png`, taken),
      "Skizze Box.png",
    );
    assert.equal(safeName("skizze box.PNG", taken), "skizze box (2).png");
    assert.equal(safeName("../../etc/passwd.txt", taken), "passwd.txt");
    assert.equal(safeName("Maß:<Plan>?.pdf", taken), "Maß__Plan__.pdf");
    assert.equal(safeName("...hidden.md", taken), "hidden.md");
    assert.equal(safeName(".png", taken), "png");
    assert.equal(safeName("", taken), "file");
    assert.equal(safeName("", taken), "file (2)");
    assert.equal(
      safeName(`${"a".repeat(200)}.pdf`, taken),
      `${"a".repeat(90)}.pdf`,
    );
  });

  it("go with the prompt as paths for the agent to read", () => {
    assert.equal(withAttachments("Draw this", []), "Draw this");
    assert.equal(
      withAttachments("Draw this", ["/a/s.png", "/a/p.txt"]),
      "Draw this\n\nThe user attached these files for reference; read each with the Read tool:\n- /a/s.png\n- /a/p.txt",
    );
    // A PDF or a file of Illustrator the agent places as vectors with import_pdf.
    for (const file of ["/a/p.pdf", "/a/Box.ai"]) {
      assert.match(
        withAttachments("Cut this", [file]),
        /\nWhere the user wants a PDF or an Illustrator file \(\.ai\) on the canvas, such as a template to cut, place it as vectors with import_pdf, true to size/,
      );
    }
    assert.equal(
      withAttachments("", ["/a/s.png"]),
      "The user attached these files for reference; read each with the Read tool:\n- /a/s.png",
    );
    // SVG files the agent reads with read_svg, to build on them, and places with
    // import_svg rather than writing their paths out again, which takes long.
    const svg = withAttachments("Place these", ["/a/Star.SVG", "/a/s.png"]);
    assert.match(
      svg,
      /^Place these\n\nThe user attached these files for reference; read each with the Read tool:\n- \/a\/Star\.SVG\n- \/a\/s\.png\nFor the SVG files, read_svg shows what each holds/,
    );
    assert.match(svg, /build on them, change or improve them/);
    assert.match(svg, /import_svg, with own_size to keep the size/);
    assert.doesNotMatch(svg, /don't read/);
    assert.match(
      withAttachments("Cut it", ["/a/Plate.DXF"]),
      /\nPlace the DXF files with import_svg, with own_size to keep their size and as_in_file/,
    );
    // A project of xTool Studio is a zip, which import_xs reads, as it reads one of
    // xTool Creative Space.
    for (const file of ["/a/Probe.xs", "/a/Alt.xcs"]) {
      assert.match(
        withAttachments("Open it", [file]),
        /\nImport the projects of xTool Studio \(\.xs\) and of xTool Creative Space \(\.xcs\) with import_xs/,
      );
    }
  });

  it("go with a message written meanwhile, the pictures and documents as parts of it", () => {
    assert.equal(withShownAttachments("Look", [], 0), "Look");
    assert.equal(
      withShownAttachments("Look", ["/a/s.png"], 1),
      "Look\n\nThe user attached these files:\n- /a/s.png\nThe picture or document among them comes with this message.",
    );
    assert.equal(
      withShownAttachments("", ["/a/s.png", "/a/p.pdf"], 2),
      "The user attached these files:\n- /a/s.png\n- /a/p.pdf\nThe 2 pictures and documents among them come with this message, in this order.\nWhere the user wants a PDF or an Illustrator file (.ai) on the canvas, such as a template to cut, place it as vectors with import_pdf, true to size, rather than drawing it again or placing a picture of it; tell the user of text without outlines that it reports. Don't read a file .ai yourself: import_pdf reads it.",
    );
    // The SVG files and the projects of xTool Studio the tools read by their paths.
    const tools = withShownAttachments("Place", ["/a/Star.svg", "/a/P.xs"], 0);
    assert.match(
      tools,
      /^Place\n\nThe user attached these files:\n- \/a\/Star\.svg\n- \/a\/P\.xs\nFor the SVG files, read_svg shows/,
    );
    assert.match(tools, /with import_xs/);
    assert.doesNotMatch(tools, /with this message|Read tool:/);
  });

  it("show in the chat as chips that wait, and with the message that took them", () => {
    assert.equal(userMessageHtml("Hi"), '<li class="message user">Hi</li>');
    const sent = userMessageHtml("Box", [{ name: "<b>.png" }]);
    assert.match(
      sent,
      /^<li class="message user">Box<ul class="sent-files"><li class="sent-file"><svg class="lucide file-icon".*<span class="file-name">&lt;b&gt;.png<\/span><\/li><\/ul><\/li>$/,
    );
    const pending = pendingFilesHtml([{ name: "a.png" }, { name: "b.pdf" }]);
    assert.match(pending, /data-remove="1" aria-label="Remove b.pdf"/);
    assert.equal(pending.match(/class="pending-file"/g)?.length, 2);
    assert.match(
      pendingFilesHtml([{ name: "a.png" }], textOf("de")),
      /aria-label="a.png entfernen"/,
    );
    assert.equal(pendingFilesHtml([]), "");
    // An object of the document looks the same, with the icon of its kind.
    const object = pendingFilesHtml([{ name: "Lid", kind: "rect" }]);
    assert.match(
      object,
      /^<li class="pending-file object"><svg class="lucide file-icon".*<span class="file-name">Lid<\/span>/,
    );
    assert.notEqual(
      object.slice(0, object.indexOf("</svg>")),
      pendingFilesHtml([{ name: "Lid" }]).slice(0, object.indexOf("</svg>")),
    );
    assert.match(
      userMessageHtml("", [{ name: "Lid", kind: "path" }]),
      /<li class="sent-file object">/,
    );
    // A picture shows its preview in place of the paperclip.
    assert.match(
      pendingFilesHtml([
        { name: "s.png", thumb: "data:image/png;base64,iVBORw0KGgo=" },
      ]),
      /^<li class="pending-file"><img class="file-thumb" src="data:image\/png;base64,iVBORw0KGgo=" alt="">/,
    );
    // A group shows the folder of the tree.
    const group = pendingFilesHtml([{ name: "Box", kind: "group" }]);
    assert.match(group, /^<li class="pending-file object">/);
    assert.notEqual(group, object.replace("Lid", "Box"));
  });

  it("point to objects of the document by name, id and kind, for the agent to find", () => {
    assert.equal(withReferences("Round it", []), "Round it");
    assert.equal(
      withReferences("Round these", [
        { id: "rect-2", name: "Lid", kind: "rect" },
        { id: "image-1", name: "Photo", kind: "image" },
      ]),
      'Round these\n\nThe user points to these objects of the document, which get_document gives:\n- "Lid" (id rect-2, a rectangle)\n- "Photo" (id image-1, a picture)',
    );
    assert.match(
      withReferences("", [{ id: "e", name: "O", kind: "ellipse" }]),
      /^The user points.*\n- "O" \(id e, an ellipse\)$/s,
    );
    for (const [kind, name] of [
      ["path", "a path"],
      ["group", "a group"],
      ["text", "a text"],
    ] as const) {
      assert.match(
        withReferences("x", [{ id: "i", name: "n", kind }]),
        new RegExp(name),
      );
    }
  });
});
