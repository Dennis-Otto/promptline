import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pendingFilesHtml, userMessageHtml } from "../src/renderer/page.ts";
import {
  attachable,
  attachmentsOf,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS,
  safeName,
  withAttachments,
  withReferences,
} from "../src/shared/attachments.ts";
import { textOf } from "../src/shared/i18n.ts";

const text = textOf("en");
const file = (name: string, size = 3) => ({
  name,
  data: new Uint8Array(size),
});

describe("files that go with a message of the chat", () => {
  it("are pictures, PDFs, text and projects of xTool Studio, by their ending in any case", () => {
    for (const name of [
      "a.PNG",
      "b.jpeg",
      "plan.pdf",
      "parts.csv",
      "x.dxf",
      "Probe.xs",
    ]) {
      assert.ok(attachable(name), name);
    }
    for (const name of ["setup.exe", "README", "photo.heic"]) {
      assert.equal(attachable(name), false, name);
    }
  });

  it("go with a message up to ten, each up to 20 MB, or say why not", () => {
    assert.deepEqual(attachmentsOf(undefined, text), []);
    assert.deepEqual(attachmentsOf(null, text), []);
    const two = [file("a.png"), file("b.pdf")];
    assert.equal(attachmentsOf(two, text), two);
    assert.equal(
      attachmentsOf(
        Array.from({ length: MAX_ATTACHMENTS + 1 }, () => file("a.png")),
        text,
      ),
      "At most 10 files go with a message.",
    );
    assert.equal(
      attachmentsOf("a.png", text),
      "At most 10 files go with a message.",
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
      withAttachments("Draw this", ["/a/s.png", "/a/p.pdf"]),
      "Draw this\n\nThe user attached these files for reference; read each with the Read tool:\n- /a/s.png\n- /a/p.pdf",
    );
    assert.equal(
      withAttachments("", ["/a/s.png"]),
      "The user attached these files for reference; read each with the Read tool:\n- /a/s.png",
    );
    // SVG files go to import_svg, as writing their paths out again takes long.
    assert.equal(
      withAttachments("Place these", ["/a/Star.SVG", "/a/s.png"]),
      "Place these\n\nThe user attached these files for reference; read each with the Read tool:\n- /a/Star.SVG\n- /a/s.png\nPlace the SVG files with import_svg, which reads them; don't read them yourself.",
    );
    // A project of xTool Studio is a zip, which import_xs reads.
    assert.match(
      withAttachments("Open it", ["/a/Probe.xs"]),
      /- \/a\/Probe\.xs\nImport the projects of xTool Studio \(\.xs\) with import_xs/,
    );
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
