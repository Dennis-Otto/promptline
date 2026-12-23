import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as language from "../src/renderer/language.ts";
import { textOf } from "../src/shared/i18n.ts";

describe("the language of the window", () => {
  it("is that of now for every part of it, also after another was chosen", () => {
    const { speak } = language;
    assert.equal(language.locale, "en");
    assert.equal(language.text("file.ok"), textOf("en")("file.ok"));
    speak("de");
    assert.equal(language.locale, "de");
    assert.equal(language.text("file.cancel"), textOf("de")("file.cancel"));
    speak("en");
    assert.equal(language.text("file.cancel"), textOf("en")("file.cancel"));
  });
});
