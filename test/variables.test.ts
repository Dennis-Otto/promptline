import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  inspect,
  inspectorHtml,
  matchingVariables,
  typedName,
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
      /<button type="button" role="menuitem" tabindex="-1" data-insert="Gap"><span class="name">Gap<\/span><span class="value">12<\/span><\/button>/,
    );
    assert.match(variablesMenuHtml([], "de"), /Noch keine Parameter/);
    // The one that Enter takes is marked, and no other.
    const marked = variablesMenuHtml(variablesOf(withParameters), "en", 1);
    assert.deepEqual(
      [...marked.matchAll(/data-insert="([^"]+)" aria-selected="true"/g)].map(
        ([, name]) => name,
      ),
      ["Width"],
    );
  });

  it("know the name being typed in a formula, and none outside one", () => {
    assert.deepEqual(typedName("=", 1, true), { start: 1, typed: "" });
    assert.deepEqual(typedName("=Br", 3, true), { start: 1, typed: "Br" });
    assert.deepEqual(typedName("=10 + Gä", 8, true), { start: 6, typed: "Gä" });
    // A name before the cursor, not after it.
    assert.deepEqual(typedName("=Br*2", 3, true), { start: 1, typed: "Br" });
    // Not in a field without a formula, nor the exponent of a number.
    assert.equal(typedName("Br", 2, true), null);
    assert.equal(typedName("=2e", 3, true), null);
    assert.equal(typedName("=2 + ", 5, true), null);
    // An expression of a parameter needs no =.
    assert.deepEqual(typedName("2 * W", 5, false), { start: 4, typed: "W" });
  });

  it("offer the parameters whose names fit, those that begin with it first", () => {
    const all = [
      { name: "Breite", value: "120" },
      { name: "Gap", value: "12" },
      { name: "Innenbreite", value: "100" },
    ];
    assert.deepEqual(
      matchingVariables(all, "br").map((each) => each.name),
      ["Breite", "Innenbreite"],
    );
    assert.equal(matchingVariables(all, "").length, 3);
    // One typed whole needs no list.
    assert.deepEqual(matchingVariables(all, "Gap"), []);
    assert.deepEqual(matchingVariables(all, "x"), []);
  });

  it("mark the fields that take a formula, in place of a button", () => {
    const frame = inspectorHtml(
      inspect(withParameters, ["frame"], bounds, "de"),
      "de",
    );
    assert.match(frame, /<input name="x"[^>]* data-formula="field"/);
    assert.equal(frame.includes("data-variables"), false);
    assert.equal(/<input name="fill"[^>]* data-formula/.test(frame), false);
    const artboard = inspectorHtml(inspect(withParameters, [], bounds));
    assert.match(
      artboard,
      /<input name="parameter-expression"[^>]* data-formula="parameter"/,
    );
    assert.match(
      artboard,
      /<input name="parameter-new"[^>]* data-formula="parameter"/,
    );
  });
});
