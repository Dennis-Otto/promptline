import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DocumentError } from "../src/shared/document/model.ts";
import { refusalWords } from "../src/shared/refusal.ts";

describe("what the window says of a refusal", () => {
  it("is its own text, with numbers and names as the language writes them", () => {
    const error = new DocumentError("Place it further away (distance).", {
      key: "refused.ironOver",
      values: {
        number: 1.5,
        name: "Fox",
        edge: { key: "ironTemplate.edge.neck" },
      },
    });
    assert.equal(error.message, "Place it further away (distance).");
    assert.equal(
      refusalWords(error, "de"),
      "Teil 1,5 von Fox ragt über den Kragen oder die Kerbe des Mittelbruchs: Setze das Motiv weiter weg davon.",
    );
    assert.equal(
      refusalWords(error, "en"),
      "Piece 1.5 of Fox comes over the collar or the notch of the crease: place the design further from it.",
    );
    assert.equal(
      refusalWords(
        new DocumentError("No object fox.", { key: "refused.gone" }),
        "de",
      ),
      "Das Objekt ist nicht mehr da.",
    );
  });

  it("is the words of an error that has no other", () => {
    assert.equal(refusalWords(new DocumentError("No."), "de"), "No.");
    assert.equal(
      refusalWords(new Error("Nothing came."), "en"),
      "Nothing came.",
    );
  });
});
