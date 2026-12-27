import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MOST_NAMES, nameListRequestOf } from "../src/main/local-names.ts";
import { localAnswer } from "../src/main/local-turn.ts";
import type { Document, Path } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { signDocument } from "./lettering-fixtures.ts";
import { datedSign } from "./names-fixtures.ts";

const TEMPLATES = [
  { name: "Kuchenstecker", field: "Name" },
  { name: "Türschild", field: null },
];

const NAMES = ["Anna", "Ben", "Clara"];
const LIST = "Mach das für diese Namen: Anna, Ben, Clara";

/** What draw_names is asked for a message; null where the agent takes it. */
const asked = (
  prompt: string,
  document: Document = signDocument(),
  ids: readonly string[] = [],
) =>
  nameListRequestOf(
    prompt,
    document,
    ids.map((id) => ({ id, name: id })) as never,
    () => TEMPLATES as never,
  );

describe("a message that asks for a list of names", () => {
  it("runs here for the design of the drawing", () => {
    for (const prompt of [
      "Mach das für diese Namen: Anna, Ben, Clara",
      "Mach das bitte für die Namen\nAnna\nBen\nClara",
      "Bitte mach mir das mit den Namen Anna; Ben; Clara, bitte",
      "Das Gleiche für die Namen Anna, Ben und Clara.",
      "Zeichne das Motiv auch für folgende Namen: Anna, Ben und Clara!",
      "please make it for these names: Anna, Ben, Clara",
      "The same for the names Anna, Ben and Clara please",
    ]) {
      const request = asked(prompt);
      assert.equal(request?.tool, "draw_names", prompt);
      assert.deepEqual(request?.input, { names: NAMES }, prompt);
      assert.equal(request?.picture, null);
    }
    assert.deepEqual(asked(LIST, signDocument(), ["sign"])?.input, {
      ids: ["sign"],
      names: NAMES,
    });
    // They may be written in any way, and each may be more than a word.
    assert.deepEqual(
      asked("Mach das für diese Namen: anna, Ben von Muster")?.input,
      { names: ["anna", "Ben von Muster"] },
    );
  });

  it("runs here for a template of the library", () => {
    for (const prompt of [
      "Nimm die Vorlage Kuchenstecker für diese Namen: Anna, Ben, Clara",
      "Nimm meine Vorlage „Kuchenstecker“ mit den Namen Anna, Ben und Clara",
      "Nimm bitte die Vorlage kuchenstecker für diese Namen:\n\nAnna\nBen\nClara",
      "Use my template Kuchenstecker for the names Anna, Ben and Clara",
    ]) {
      assert.deepEqual(
        asked(prompt)?.input,
        { template: "Kuchenstecker", names: NAMES },
        prompt,
      );
    }
  });

  it("goes to the agent where it isn't plainly one", () => {
    for (const prompt of [
      // Without the word, it reads the same as what a design is made of, or has.
      "Mach das für Anna, Ben und Clara",
      "Mach das für Birke, Buche und Eiche",
      "Mach das mit Herzen, Blumen und Sternen",
      "Mach das Schild mit Datum, Uhrzeit und Ort",
      "Nimm die Vorlage Kuchenstecker mit Herz, Stern und Mond",
      "Make this with Hearts, Stars and Flowers",
      // A couple is one name on a cake.
      "Mach das für die Namen Anna und Ben",
      "Mach das für den Namen Anna",
      "Mach das für die Namen Anna, Größe 20",
      "Mach das für die Namen Anna, Ben und Clara in Rot",
      "Mach das für die Namen Anna, Ben und Clara und schneide es dann aus",
      "Nimm die Vorlage Türschild für die Namen Anna, Ben",
      "Nimm die Vorlage Stern für die Namen Anna, Ben",
      "Schreib die Namen Anna, Ben und Clara",
    ]) {
      assert.equal(asked(prompt), null, prompt);
    }
    const many = Array.from({ length: MOST_NAMES + 1 }, (_, at) =>
      String.fromCharCode(65 + at).padEnd(4, "a"),
    );
    assert.equal(asked(`Mach das für diese Namen: ${many.join(", ")}`), null);
    assert.notEqual(
      asked(`Mach das für diese Namen: ${many.slice(1).join(", ")}`),
      null,
    );
  });

  it("goes to the agent where the design holds no name, several, or texts to fill too", () => {
    const prompt = LIST;
    assert.equal(asked(prompt, signDocument(null)), null);
    const one = signDocument();
    const two = applyAll(one, [
      {
        type: "add-object",
        layer: one.layers[0]?.id as string,
        index: 0,
        object: { ...(one.objects.sign as Path), id: "other" },
      },
    ]).document;
    assert.equal(asked(prompt, two), null);
    assert.equal(asked(prompt, datedSign()), null);
    // A text that says {Name} takes the same names.
    assert.notEqual(asked(prompt, datedSign(undefined, "{Name}")), null);
  });
});

describe("the answer to such a message", () => {
  const request = asked(LIST);
  const answer = (locale: "de" | "en", result: object) =>
    localAnswer(locale, request as never, result);

  it("says what the names take and where they show", () => {
    const words = answer("en", {
      names: [1, 2, 3],
      toDraw: { names: 2, pictures: 4, seconds: 110 },
    });
    assert.match(words, /^2 names are new: 4 pictures .* 2 minutes\. 1 was/);
    assert.match(words, /\n\n.*Names from a List/);
  });

  it("says that all of them are there", () => {
    assert.match(
      answer("de", { names: [1, 2, 3] }),
      /^Alle 3 Namen sind schon gezeichnet/,
    );
  });
});
