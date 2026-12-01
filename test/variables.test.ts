import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  insertVariable,
  inspect,
  inspectorHtml,
  variablesMenuHtml,
  variablesOf,
} from "../src/renderer/inspector.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const withParameters = applyAll(welcomeDocument(), [
  {
    type: "set-parameter",
    name: "Width",
    parameter: { name: "Width", expression: "120" },
  },
  {
    type: "set-parameter",
    name: "Gap",
    parameter: { name: "Gap", expression: "Width / 10" },
  },
]).document;
const bounds = () => [0, 0, 1, 1] as const;

describe("the parameters beside a field", () => {
  it("list every parameter with its value, but the one whose expression it is", () => {
    assert.deepEqual(variablesOf(withParameters, "de"), [
      { name: "Gap", value: "12" },
      { name: "Width", value: "120" },
    ]);
    assert.deepEqual(
      variablesOf(withParameters, "en", "Gap").map((each) => each.name),
      ["Width"],
    );
    assert.deepEqual(variablesOf(welcomeDocument()), []);
  });

  it("show as a list of buttons, or say how to make one", () => {
    const html = variablesMenuHtml(variablesOf(withParameters));
    assert.match(
      html,
      /<button type="button" role="menuitem" data-insert="Gap"><span class="name">Gap<\/span><span class="value">12<\/span><\/button>/,
    );
    assert.match(variablesMenuHtml([], "de"), /Noch keine Parameter/);
  });

  it("put the name in where the cursor is, a field without a formula taking it as one", () => {
    assert.deepEqual(insertVariable("120", 3, 3, "Width", true), {
      value: "=Width",
      caret: 6,
    });
    assert.deepEqual(insertVariable("=10 + ", 6, 6, "Gap", true), {
      value: "=10 + Gap",
      caret: 9,
    });
    // Over a selection, which it takes the place of.
    assert.deepEqual(insertVariable("=a*2", 1, 2, "Width", true), {
      value: "=Width*2",
      caret: 6,
    });
    // An expression of a parameter needs no =.
    assert.deepEqual(insertVariable("2 * ", 4, 4, "Width", false), {
      value: "2 * Width",
      caret: 9,
    });
  });

  it("have a button beside each field that takes a formula, and each expression", () => {
    const frame = inspectorHtml(
      inspect(withParameters, ["frame"], bounds, "de"),
      "de",
    );
    assert.match(
      frame,
      /<input name="x"[^>]*><button type="button" class="variables" tabindex="-1" data-variables="x" aria-haspopup="menu" aria-label="Parameter einfügen"/,
    );
    assert.equal(frame.includes('data-variables="fill"'), false);
    const artboard = inspectorHtml(inspect(withParameters, [], bounds));
    assert.match(artboard, /data-variables="parameter-expression"/);
    assert.match(artboard, /data-variables="parameter-new"/);
  });
});
