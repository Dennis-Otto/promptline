import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  localAnswer,
  localRequestOf,
  untilStopped,
} from "../src/main/local-turn.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { textOf } from "../src/shared/i18n.ts";

/** A drawing with pictures of these names, and a square. */
function drawing(names: readonly string[], crystal = false): Document {
  const made = applyAll(createDocument({ width: 100, height: 100 }), [
    ...names.map((name, at) => ({
      type: "add-object",
      layer: "layer-1",
      index: at,
      object: {
        id: `picture-${at}`,
        kind: "image",
        name,
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: 10,
        height: 10,
        src: "data:image/png;base64,AAAA",
      },
    })),
    {
      type: "add-object",
      layer: "layer-1",
      index: names.length,
      object: {
        id: "square",
        kind: "rect",
        name: "Square",
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        width: 5,
        height: 5,
        cornerRadius: 0,
      },
    },
  ] as never).document;
  return crystal
    ? {
        ...made,
        artboard: {
          ...made.artboard,
          crystal: { block: "rectangle-50x80" } as never,
        },
      }
    : made;
}

describe("a message of the chat answered here", () => {
  const one = drawing(["Hund"]);

  it("runs one clear request about the one picture, in German or English, whatever is round it", () => {
    for (const [prompt, tool] of [
      ["Stell das bitte frei!", "remove_background"],
      ["Hintergrund entfernen", "remove_background"],
      ["entferne den Hintergrund", "remove_background"],
      ["remove the background", "remove_background"],
      ["Mach daraus eine Strichzeichnung", "draw_as_lines"],
      ["draw it as lines", "draw_as_lines"],
      ["turn this photo into lines", "draw_as_lines"],
      ["Tiefenkarte erstellen", "make_depth_map"],
      ["make a depth map", "make_depth_map"],
      ["vektorisieren", "vectorize_picture"],
      ["Lies den Text", "read_text"],
      ["Text erkennen", "read_text"],
      ["Was steht auf dem Bild?", "read_text"],
      ["OCR", "read_text"],
      ["read the text", "read_text"],
      ["What does it say?", "read_text"],
    ] as const) {
      assert.deepEqual(
        localRequestOf(prompt, one, []),
        {
          tool,
          input: { id: "picture-0" },
          picture: { id: "picture-0", name: "Hund" },
        },
        prompt,
      );
    }
  });

  it("takes the picture that it names, or points to, among several", () => {
    const two = drawing(["Hund", "Kleine Katze"]);
    assert.equal(
      localRequestOf("Stell die kleine Katze frei", two, [])?.picture.id,
      "picture-1",
    );
    assert.equal(
      localRequestOf("Stell sie frei", two, [
        { id: "picture-0", name: "Hund", kind: "image" },
      ])?.picture.id,
      "picture-0",
    );
    // Several, and none named or pointed to; or two pointed to.
    assert.equal(localRequestOf("Stell sie frei", two, []), null);
    assert.equal(
      localRequestOf("Stell sie frei", two, [
        { id: "picture-0", name: "Hund", kind: "image" },
        { id: "picture-1", name: "Kleine Katze", kind: "image" },
      ]),
      null,
    );
    // A name only as part of a word names nothing.
    assert.equal(localRequestOf("Stell Hundehütte frei", one, []), null);
  });

  it("leaves to the agent what asks for more, for something else, or for no picture", () => {
    for (const prompt of [
      "",
      "Stell den Hund frei und mach ihn größer",
      "Zeichne einen Kreis",
      // Lines beside the picture, not the picture as lines.
      "draw lines",
      "Stell den Text frei",
      "Kannst du mir bitte den Hintergrund von diesem schönen alten Foto entfernen",
      "3D",
    ]) {
      assert.equal(localRequestOf(prompt, one, []), null, prompt);
    }
    assert.equal(localRequestOf("Stell frei", drawing([]), []), null);
  });

  it("makes a model of 3D here only in a crystal", () => {
    assert.deepEqual(
      localRequestOf("Mach daraus ein 3D-Modell", drawing(["Hund"], true), []),
      {
        tool: "add_3d_model",
        input: { picture: "picture-0", method: "local" },
        picture: { id: "picture-0", name: "Hund" },
      },
    );
    assert.equal(localRequestOf("make it 3D", drawing(["Hund"]), []), null);
  });
});

describe("what the chat says of a request that ran here", () => {
  const picture = { id: "picture-0", name: "Schild" };

  it("shows the text that Tesseract read, or that it found none", () => {
    const de = textOf("de");
    const read = { tool: "read_text", input: {}, picture } as const;
    assert.equal(
      localAnswer(de, read, { text: "EINGANG\nTür 2" }),
      "Text von Schild, hier auf dem Computer gelesen, ohne Agent und ohne Kontingent:\n\nEINGANG\nTür 2",
    );
    for (const result of [{ text: "  " }, { text: 3 }, null]) {
      assert.equal(
        localAnswer(textOf("en"), read, result),
        "Tesseract found no text in Schild, here on the computer. For anything more, write what you want.",
      );
    }
    assert.equal(
      textOf("de")("local.read_text", { name: "Schild" }),
      "Text von Schild gelesen",
    );
  });

  it("says what was made, for the other tools", () => {
    assert.equal(
      localAnswer(
        textOf("en"),
        { tool: "make_depth_map", input: {}, picture },
        { id: "picture-0" },
      ),
      "Depth map of Schild made, here on the computer, without the agent and its quota. For anything more, write what you want.",
    );
  });
});

describe("a tool that runs here", () => {
  it("gives its answer, or ends as soon as it is stopped, however long it would take", async () => {
    const stop = new AbortController();
    assert.equal(await untilStopped(Promise.resolve(7), stop.signal), 7);
    const never = untilStopped(new Promise(() => {}), stop.signal);
    stop.abort(new Error("stopped"));
    await assert.rejects(never, /stopped/);
    await assert.rejects(
      untilStopped(new Promise(() => {}), stop.signal),
      /stopped/,
    );
  });
});
