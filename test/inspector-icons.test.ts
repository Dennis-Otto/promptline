import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

// The bounds of a path, which these shapes and texts don't need.
const bounds = () => null;

describe("the buttons of the inspector that are icons", () => {
  const document = welcomeDocument("de");

  it("combine shapes by icons with their names as tooltips, and turn parts by a checkbox", () => {
    const html = inspectorHtml(
      inspect(document, ["frame", "star"], bounds, "de"),
      "de",
    );
    assert.match(
      html,
      /<span class="section-title">Kombinieren<\/span><div class="icon-actions"><button type="button" class="icon-action" data-act="boolean:union" aria-label="Vereinen" title="Vereinen"><svg/,
    );
    assert.match(
      html,
      /<button type="button" data-act="nest" title="Die gewählten Teile nach ihrer Form[^"]+">[^<]+<\/button><label class="action-check" title="Die Teile dürfen sich gradweise drehen[^"]+"><input type="checkbox" data-act="nest:turn"><span>Teile drehen<\/span><\/label>/,
    );
    assert.match(html, /<span class="section-title">Ausrichten<\/span>/);
  });

  it("line up the lines of a text by icons, and align one object on the artboard", () => {
    const html = inspectorHtml(
      inspect(document, ["title"], bounds, "de"),
      "de",
    );
    assert.match(
      html,
      /<span class="section-title">Zeilen<\/span><div class="icon-actions"><button type="button" class="icon-action" data-act="textAlign:left" aria-label="Links" title="Links" aria-pressed="true">/,
    );
    assert.match(
      html,
      /<span class="section-title">An der Arbeitsfläche ausrichten<\/span><div class="align">/,
    );
  });

  it("title three or more objects as aligned and distributed", () => {
    const html = inspectorHtml(
      inspect(document, ["frame", "star", "circle"], bounds, "de"),
      "de",
    );
    assert.match(html, /Ausrichten und verteilen/);
  });

  it("stand below an empty title where an inspection names none", () => {
    const {
      iconsTitle: _icons,
      alignTitle: _align,
      ...untitled
    } = inspect(document, ["frame", "star"], bounds);
    const html = inspectorHtml(untitled);
    assert.match(
      html,
      /<span class="section-title"><\/span><div class="align">.*<span class="section-title"><\/span><div class="icon-actions">/,
    );
  });
});
