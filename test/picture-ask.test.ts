import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  NO_PICTURE_DEFAULTS,
  pictureAsk,
  styleModuleOf,
} from "../src/main/picture-ask.ts";
import { framePrompt } from "../src/shared/document/clip.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";
import { REFERENCE_WORDS, styleWords } from "../src/shared/picture-styles.ts";

/** A drawing on the X1, or on another machine, of a material and with a style reference where given. */
function drawing(
  extra: Partial<Pick<Document, "material" | "styleReference">> = {},
  machine = "x1",
): Document {
  return {
    ...createDocument(),
    artboard: { width: 300, height: 200, machine },
    ...extra,
  };
}

const frame = {
  part: "lid",
  x: -2,
  y: -2,
  width: 24,
  height: 36,
  box: { width: 20, height: 32 },
};

const REFERENCE = "data:image/jpeg;base64,AAAA";

describe("what a request for pictures asks the picture model", () => {
  it("words a style for what makes the picture: the ink of the O1, a CO2 laser or a diode", () => {
    const o1 = drawing({}, "o1");
    assert.equal(styleModuleOf(o1, "55@co2"), "print");
    assert.equal(styleModuleOf(o1, "20@blue"), "print");
    const x1 = drawing();
    assert.equal(styleModuleOf(x1, "55@co2"), "co2");
    assert.equal(styleModuleOf(x1, "20@blue"), "diode");
    // Another module, such as the infrared one, has no words of its own.
    assert.equal(styleModuleOf(x1, "30@red"), null);
  });

  it("asks only the prompt where neither the agent nor the user chose more", () => {
    assert.deepEqual(
      pictureAsk(drawing(), { prompt: "a fox" }, NO_PICTURE_DEFAULTS),
      { prompt: "a fox", clear: false },
    );
    assert.deepEqual(NO_PICTURE_DEFAULTS, {
      style: "",
      clear: false,
      module: "55@co2",
    });
  });

  it("adds the user's style for the material and the module, the style reference of the project, and the shape of the place", () => {
    const document = drawing({
      material: { id: "birch", name: "Birch plywood 3 mm" },
      styleReference: { src: REFERENCE, prompt: "a lid" },
    });
    assert.deepEqual(
      pictureAsk(
        document,
        { prompt: "a fox", place: { width: 300, height: 100 } },
        { style: "line", clear: true, module: "20@blue" },
      ),
      {
        prompt: [
          "a fox",
          styleWords("line", "wood", "diode"),
          REFERENCE_WORDS,
        ].join("\n\n"),
        shape: "landscape",
        clear: true,
        style: "line",
        reference: REFERENCE,
      },
    );
  });

  it("follows the agent where it leaves the style, the reference and the background out, and the frame of a part over all", () => {
    const document = drawing({ styleReference: { src: REFERENCE } });
    assert.deepEqual(
      pictureAsk(
        document,
        {
          prompt: "metal",
          style: "none",
          styleReference: false,
          transparent: false,
          format: "square",
          place: { width: 300, height: 100 },
          framed: { frame, shape: "portrait" },
        },
        { style: "line", clear: true, module: "55@co2" },
      ),
      {
        prompt: ["metal", framePrompt("portrait")].join("\n\n"),
        shape: "portrait",
        clear: false,
      },
    );
  });

  it("takes the agent's style and format before the user's, and no reference that the user turned off", () => {
    const document = drawing({ styleReference: { src: REFERENCE, off: true } });
    assert.deepEqual(
      pictureAsk(
        document,
        {
          prompt: "a fox",
          style: "woodcut",
          format: "landscape",
          place: { width: 100, height: 300 },
        },
        { style: "line", clear: false, module: "55@co2" },
      ),
      {
        prompt: ["a fox", styleWords("woodcut", null, "co2")].join("\n\n"),
        shape: "landscape",
        clear: false,
        style: "woodcut",
      },
    );
  });

  it("keeps the proportions of the picture that it starts from, where the place has no height", () => {
    assert.equal(
      pictureAsk(
        drawing(),
        {
          prompt: "a fox",
          place: { width: 100 },
          source: { width: 100, height: 300 },
        },
        NO_PICTURE_DEFAULTS,
      ).shape,
      "portrait",
    );
    assert.equal(
      "shape" in
        pictureAsk(
          drawing(),
          { prompt: "a fox", place: { width: 100 } },
          NO_PICTURE_DEFAULTS,
        ),
      false,
    );
  });
});
