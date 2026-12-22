import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fieldEdit, parameterRows } from "../src/renderer/inspector.ts";
import { parameterValues } from "../src/shared/document/formula.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type Path,
} from "../src/shared/document/model.ts";
import {
  formulaEdit,
  parameterEdit,
} from "../src/shared/document/parametric.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { refusalWords } from "../src/shared/refusal.ts";
import { germanRefusal } from "./refused.ts";

const german = (error: unknown) => refusalWords(error, "de");

describe("what the window says of a refusal", () => {
  it("is its own text, with numbers and names as the language writes them", () => {
    const error = new DocumentError("Use set_text (12.5).", {
      key: "formula.needs",
      values: { has: 12.5, needs: { key: "formula.numberOrName" } },
    });
    assert.equal(error.message, "Use set_text (12.5).");
    assert.equal(
      german(error),
      "In der Formel steht 12,5, wo sie eine Zahl oder einen Namen braucht.",
    );
    assert.equal(
      refusalWords(error, "en"),
      "The formula has 12.5 where it needs a number or a name.",
    );
    assert.equal(
      german(new DocumentError("Empty.", { key: "formula.empty" })),
      "Die Formel ist leer.",
    );
  });

  it("is the words of an error that has no other", () => {
    assert.equal(german(new DocumentError("No.")), "No.");
    assert.equal(german(new Error("Nothing came.")), "Nothing came.");
  });
});

describe("a formula or a parameter that is wrong, in German", () => {
  const document: Document = {
    ...createDocument(),
    parameters: { dicke: { name: "dicke", expression: "3" } },
  };
  const set = (expression: string, name = "dicke") =>
    parameterEdit(document, name, expression, undefined, german);

  it("says why", () => {
    for (const [expression, why] of [
      ["", "Die Formel ist leer."],
      ["1 +", "Die Formel endet, wo sie eine Zahl oder einen Namen braucht."],
      ["(1", "Die Formel endet, wo sie ) braucht."],
      ["(1 2", "In der Formel steht 2, wo sie ) braucht."],
      ["1 2", "In der Formel steht 2, wo sie enden sollte."],
      ["1 $ 2", "Die Formel hat ein Zeichen, das sie nicht kennt: $"],
      [
        ")",
        "In der Formel steht ), wo sie eine Zahl oder einen Namen braucht.",
      ],
      ["nichts", "Die Zeichnung hat keinen Parameter nichts."],
      ["1/0", "Die Formel teilt durch 0."],
      ["foo(1)", "Eine Funktion foo gibt es nicht."],
      [
        "sqrt(1; 2)",
        "sqrt nimmt eine andere Anzahl an Werten, mit Strichpunkten getrennt: 1.",
      ],
      ["sqrt(-1)", "Die Formel ergibt keine endliche Zahl."],
      [
        "dicke + 1",
        "Die Parameter verweisen im Kreis aufeinander: dicke → dicke.",
      ],
    ] as const) {
      assert.equal(set(expression), why, expression);
    }
    assert.equal(
      set("3", "2 breit"),
      "Der Name eines Parameters besteht aus Buchstaben, Ziffern und Unterstrichen, mit einem Buchstaben am Anfang, nicht 2 breit.",
    );
  });

  it("says so in the inspector, and keeps the words of an agent in English", () => {
    const wrong = {
      ...document,
      parameters: { dicke: { name: "dicke", expression: "2 *" } },
    };
    assert.equal(
      parameterRows(wrong, "de")[0]?.value,
      "Die Formel endet, wo sie eine Zahl oder einen Namen braucht.",
    );
    assert.equal(
      fieldEdit(welcomeDocument(), ["frame"], "width", "=b", () => null, "de"),
      "Die Zeichnung hat keinen Parameter b.",
    );
    assert.equal(
      parameterEdit(document, "dicke", "1/0"),
      "The formula divides by 0.",
    );
    assert.equal(
      germanRefusal(() => parameterValues(new Map([["a", "b"]]))),
      "Die Zeichnung hat keinen Parameter b.",
    );
  });

  it("names the number that a shape can't have", () => {
    const star: Path = {
      id: "stern",
      kind: "path",
      name: "Stern",
      transform: [1, 0, 0, 1, 0, 0],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
      d: "M0 0 L1 0 L1 1 Z",
      generator: { type: "star", points: 5, outer: 20, inner: 10 },
    };
    const drawing = { ...document, objects: { stern: star } };
    assert.equal(
      formulaEdit(drawing, ["stern"], "inner", "=0-0.5", german),
      "Innenradius kann hier nicht -0,5 sein.",
    );
    assert.equal(
      formulaEdit(drawing, ["stern"], "inner", "=0-0.5"),
      "The shape takes no inner of -0.5.",
    );
  });
});
