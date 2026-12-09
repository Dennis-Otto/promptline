import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mainFont } from "../src/main/font.ts";
import {
  type CodeValues,
  codeParts,
  codePreviewSvg,
  codeRefusal,
  codeSheetHtml,
  codeValues,
  newCodeValues,
  readCodeSheet,
  switchedValues,
  textFieldOf,
} from "../src/renderer/code-sheet.ts";
import type { Code } from "../src/shared/document/code-spec.ts";
import { codeDrawing } from "../src/shared/document/codes.ts";

const wifi: Code = {
  type: "qr",
  content: {
    kind: "wifi",
    ssid: "Muster",
    password: "probe-123",
    security: "WPA",
    hidden: true,
  },
  level: "H",
  quiet: 4,
  invert: true,
  width: 25.5,
  height: 25.5,
};

describe("the sheet of a code", () => {
  it("starts a new code of each kind at its size and its quiet zone", () => {
    assert.deepEqual(newCodeValues(), {
      type: "qr",
      kind: "text",
      text: "",
      size: "30",
      width: "50",
      height: "15",
      level: "M",
      quiet: "4",
      label: "on",
      invert: "",
    });
    assert.deepEqual(newCodeValues("ean13", "de"), {
      type: "ean13",
      kind: "text",
      text: "",
      size: "30",
      width: "31,35",
      height: "22,85",
      level: "M",
      quiet: "11",
      label: "on",
      invert: "",
    });
  });

  it("fills its fields from a code that is there", () => {
    assert.deepEqual(codeValues(wifi, "de"), {
      type: "qr",
      kind: "wifi",
      ssid: "Muster",
      password: "probe-123",
      security: "WPA",
      hidden: "on",
      size: "25,5",
      width: "50",
      height: "15",
      level: "H",
      quiet: "4",
      label: "on",
      invert: "on",
    });
    const contact = codeValues({
      ...wifi,
      content: { kind: "contact", name: "Erika Muster", phone: "0123" },
      invert: false,
    });
    assert.equal(contact.name, "Erika Muster");
    assert.equal(contact.phone, "0123");
    assert.equal(contact.email, "");
    assert.equal(contact.invert, "");
    const open = codeValues({
      ...wifi,
      content: { kind: "wifi", ssid: "Probe", security: "nopass" },
    });
    assert.equal(open.password, "");
    assert.equal(open.hidden, "");
    const bars = codeValues({
      type: "code128",
      content: { kind: "text", text: "Probe" },
      quiet: 10,
      label: false,
      width: 40,
      height: 12,
    });
    assert.deepEqual(
      [bars.size, bars.width, bars.height, bars.label],
      ["30", "40", "12", ""],
    );
  });

  it("moves another kind of code to its own size and quiet zone", () => {
    const values = { ...newCodeValues("qr"), size: "44", quiet: "2" };
    assert.equal(switchedValues(values, "size"), values);
    const square = switchedValues({ ...values, type: "datamatrix" }, "type");
    assert.deepEqual([square.size, square.quiet], ["20", "2"]);
    const bars = switchedValues({ ...values, type: "ean13" }, "type", "de");
    assert.deepEqual(
      [bars.size, bars.width, bars.height, bars.quiet],
      ["44", "31,35", "22,85", "11"],
    );
  });

  it("shows the fields that the kind takes and hides the others", () => {
    assert.deepEqual(codeParts({ type: "qr", kind: "wifi" }), [
      "square",
      "qr",
      "wifi",
    ]);
    assert.deepEqual(codeParts({ type: "datamatrix", kind: "wifi" }), [
      "square",
      "text",
    ]);
    assert.deepEqual(codeParts({ type: "code128" }), ["bars", "text"]);
    assert.deepEqual(codeParts({ type: "aztec", kind: "map" }), [
      "square",
      "qr",
      "text",
    ]);
    const html = codeSheetHtml(codeValues(wifi), true, "de");
    assert.match(
      html,
      /<label class="setting" data-part="wifi"><span>Netzwerk<\/span><input name="ssid" value="Muster" maxlength="32"/,
    );
    assert.match(html, /data-part="contact" hidden><span>Name<\/span>/);
    assert.match(
      html,
      /data-part="bars" hidden><span>Höhe der Striche<\/span>/,
    );
    assert.match(
      html,
      /<option value="H" selected>30 % dürfen fehlen<\/option>/,
    );
    assert.match(html, /name="hidden" checked>/);
    assert.match(html, /name="invert" checked>/);
    assert.match(html, /<span class="unit">Module<\/span>/);
    assert.match(
      html,
      /<button type="submit" class="default">Übernehmen<\/button>/,
    );
    assert.match(html, /<div class="code-preview" aria-hidden="true"><\/div>/);
    const fresh = codeSheetHtml(newCodeValues("ean13"), false);
    assert.match(fresh, /<span data-text-label>Digits<\/span>/);
    assert.match(fresh, /placeholder="12 or 13 digits"/);
    assert.match(
      fresh,
      /name="email" value="" maxlength="200" autocomplete="off" spellcheck="false" type="email"/,
    );
    assert.match(fresh, /<button type="submit" class="default">Add<\/button>/);
  });

  it("names the field of the text by the kind of code", () => {
    assert.deepEqual(textFieldOf("qr"), {
      label: "Text or address",
      placeholder: "https://",
    });
    assert.deepEqual(textFieldOf("code128", "de"), {
      label: "Text",
      placeholder: "",
    });
    assert.deepEqual(textFieldOf("ean13", "de"), {
      label: "Ziffern",
      placeholder: "12 oder 13 Ziffern",
    });
  });

  it("reads a code from its fields", () => {
    assert.deepEqual(readCodeSheet(codeValues(wifi, "de"), "de"), wifi);
    const values: CodeValues = {
      ...newCodeValues("code128"),
      text: "Probe-1",
      width: "40",
      height: "10",
      label: "",
      level: "Q",
    };
    assert.deepEqual(readCodeSheet(values), {
      type: "code128",
      content: { kind: "text", text: "Probe-1" },
      quiet: 10,
      label: false,
      width: 40,
      height: 10,
    });
    assert.deepEqual(
      readCodeSheet({
        ...newCodeValues(),
        kind: "wifi",
        ssid: "Probe",
        password: "geheim",
        security: "nopass",
        level: "Z",
      }),
      {
        type: "qr",
        content: { kind: "wifi", ssid: "Probe", security: "nopass" },
        level: "M",
        quiet: 4,
        width: 30,
        height: 30,
      },
    );
    assert.deepEqual(
      readCodeSheet({
        ...newCodeValues(),
        kind: "wifi",
        ssid: "Probe",
        security: "?",
      }),
      {
        type: "qr",
        content: { kind: "wifi", ssid: "Probe", security: "WPA" },
        level: "M",
        quiet: 4,
        width: 30,
        height: 30,
      },
    );
    assert.deepEqual(
      readCodeSheet({
        ...newCodeValues(),
        kind: "contact",
        name: " Erika Muster ",
        email: "erika@example.com ",
        phone: " ",
      }),
      {
        type: "qr",
        content: {
          kind: "contact",
          name: "Erika Muster",
          email: "erika@example.com",
        },
        level: "M",
        quiet: 4,
        width: 30,
        height: 30,
      },
    );
  });

  it("says what is missing or wrong, in the language", () => {
    const fresh = newCodeValues();
    assert.equal(readCodeSheet(fresh, "de"), "Der Code braucht einen Text.");
    assert.equal(
      readCodeSheet({ ...fresh, kind: "wifi" }),
      "A Wi-Fi code needs the name of the network.",
    );
    assert.equal(
      readCodeSheet({ ...fresh, kind: "contact", name: " " }),
      "A contact needs a name.",
    );
    assert.equal(
      readCodeSheet({ text: "x", size: "0", quiet: "4" }),
      "The size is above 0 and at most 1000 mm.",
    );
    assert.equal(
      readCodeSheet({ type: "code128", text: "x", width: "40", quiet: "4" }),
      "The size is above 0 and at most 1000 mm.",
    );
    assert.equal(
      readCodeSheet({ text: "x", size: "1001", quiet: "4" }, "de"),
      "Die Größe ist über 0 und höchstens 1000 mm.",
    );
    assert.equal(
      readCodeSheet({ text: "x", size: "10", quiet: "2.5" }),
      "The quiet zone is 0 to 20 modules.",
    );
    assert.equal(
      readCodeSheet({ text: "x", size: "10", quiet: "21" }),
      "The quiet zone is 0 to 20 modules.",
    );
    assert.equal(
      readCodeSheet({ text: "x", size: "10" }),
      "The quiet zone is 0 to 20 modules.",
    );
    assert.equal(
      readCodeSheet({ text: "x".repeat(2001), size: "10", quiet: "4" }),
      "These values make no code.",
    );
    assert.equal(
      codeRefusal("check", 7, "de"),
      "Die Prüfziffer dieses EAN-13 ist 7.",
    );
    assert.equal(
      codeRefusal("tooLong", undefined),
      "The text is too long for this code.",
    );
  });
});

describe("the preview of a code", () => {
  it("shows a square code on the white of its quiet zone", () => {
    const code: Code = { ...wifi, invert: false, width: 21, height: 21 };
    const drawing = codeDrawing(code, null);
    assert.ok(!("why" in drawing));
    const step = 21 / drawing.modules;
    const quiet = 4 * step;
    const svg = codePreviewSvg(code, drawing);
    const view = (svg.match(/viewBox="([^"]+)"/)?.[1] ?? "")
      .split(" ")
      .map(Number);
    assert.deepEqual(
      view.map((value) => Math.round(value * 100) / 100),
      [-quiet, -quiet, 21 + 2 * quiet, 21 + 2 * quiet].map(
        (value) => Math.round(value * 100) / 100,
      ),
    );
    assert.match(svg, /<rect [^>]*fill="#ffffff"\/><path fill="#000000" d="M/);
  });

  it("shows a barcode with a margin above and below, and its text", () => {
    const code: Code = {
      type: "ean13",
      content: { kind: "text", text: "400638133393" },
      quiet: 11,
      label: true,
      width: 19,
      height: 10,
    };
    const drawing = codeDrawing(code, mainFont());
    assert.ok(!("why" in drawing));
    const view = (
      codePreviewSvg(code, drawing).match(/viewBox="([^"]+)"/)?.[1] ?? ""
    )
      .split(" ")
      .map(Number) as [number, number, number, number];
    assert.equal(view[0], -2.2);
    assert.equal(view[1], -0.4);
    assert.equal(view[2], 23.4);
    // The digits reach below the margin of two modules under the bars.
    assert.ok(view[1] + view[3] > 11, String(view[3]));
  });
});
