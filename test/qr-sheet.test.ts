import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { qrSheetHtml, readQrSheet } from "../src/renderer/qr-sheet.ts";

describe("the sheet of a QR code", () => {
  it("asks for the text, the size and the correction, in the language", () => {
    const html = qrSheetHtml("de");
    assert.match(html, /<span>Text oder Adresse<\/span><input name="text"/);
    assert.match(
      html,
      /<option value="M" selected>15 % dürfen fehlen<\/option>/,
    );
    assert.match(
      html,
      /<button type="submit" class="default">Hinzufügen<\/button>/,
    );
    assert.match(qrSheetHtml(), /7 % may be lost/);
  });

  it("reads them, or says what is missing", () => {
    assert.deepEqual(
      readQrSheet(
        { text: "https://example.com", size: "25,5", level: "H" },
        "de",
      ),
      { text: "https://example.com", size: 25.5, level: "H" },
    );
    assert.deepEqual(readQrSheet({ text: "x", size: "10", level: "Z" }), {
      text: "x",
      size: 10,
      level: "M",
    });
    assert.match(
      String(readQrSheet({ text: " ", size: "10" })),
      /needs a text/,
    );
    assert.match(String(readQrSheet({ text: "x", size: "0" })), /above 0 mm/);
    assert.match(String(readQrSheet({}, "de")), /braucht einen Text/);
    assert.match(String(readQrSheet({ text: "x" })), /above 0 mm/);
  });
});
