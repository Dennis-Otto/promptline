import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { languageNote, messageLanguage } from "../src/main/language.ts";

describe("the language of the chat", () => {
  it("is the one the user writes in", () => {
    assert.equal(
      messageLanguage(
        "Zeichne ein Namensschild von 200 × 80 mm mit abgerundeten Ecken",
        "en",
      ),
      "de",
    );
    assert.equal(
      messageLanguage("Draw a name plate with round corners", "de"),
      "en",
    );
    // Umlauts are German, even without a known word.
    assert.equal(messageLanguage("Größere Blätter", "en"), "de");
  });

  it("is the app's where the words don't tell", () => {
    assert.equal(messageLanguage("Coaster 90 mm", "de"), "de");
    assert.equal(messageLanguage("Coaster 90 mm", "en"), "en");
    assert.equal(messageLanguage("", "de"), "de");
  });

  it("goes with every message to the agent, its notes between the tools too", () => {
    assert.match(languageNote("de"), /every message of this turn in German/);
    assert.match(languageNote("en"), /in English, the language of the user/);
    assert.match(languageNote("de"), /notes between your tool calls/);
  });
});
