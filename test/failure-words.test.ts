import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { failureWords } from "../src/main/failure-words.ts";
import { DocumentError } from "../src/shared/document/model.ts";
import { textOf } from "../src/shared/i18n.ts";

const failed = (code: string) =>
  Object.assign(new Error(`${code}: no luck, open 'C:\\x'`), { code });

describe("why a file couldn't be read or written", () => {
  it("is said in the language of the window for what people meet", () => {
    const [en, de] = [textOf("en"), textOf("de")];
    assert.equal(
      failureWords(failed("ENOSPC"), en),
      "The disk is full. Free some space, or choose another place.",
    );
    assert.equal(
      failureWords(failed("ENOSPC"), de),
      "Der Datenträger ist voll. Schaffe Platz oder wähle einen anderen Ort.",
    );
    for (const [code, why] of [
      ["EDQUOT", /full/],
      ["EACCES", /doesn't let Promptline/],
      ["EBUSY", /another program/i],
      ["EPERM", /another program/i],
      ["EROFS", /only be read/],
      ["ENOENT", /isn't there/],
      ["ENOTDIR", /isn't there/],
      ["ENAMETOOLONG", /too long/],
    ] as const) {
      assert.match(failureWords(failed(code), en), why, code);
    }
  });

  it("is what Promptline says of its own errors, else the words of the error", () => {
    const de = textOf("de");
    assert.equal(
      failureWords(
        new DocumentError("Too large.", {
          key: "file.tooLarge",
          values: { size: 20.5, most: 20 },
        }),
        de,
      ),
      "Sie hat 20,5 MB, und Promptline liest bis zu 20 MB.",
    );
    assert.equal(failureWords(new Error("No thread"), de), "No thread");
    // An error that no list knows, also one named as what every object has.
    for (const code of ["EIO", "constructor"]) {
      assert.equal(failureWords(failed(code), de), failed(code).message);
    }
  });
});
