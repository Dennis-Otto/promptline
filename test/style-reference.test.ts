import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  firstStyleStep,
  STYLE_PIXELS,
  styleReferenceOf,
  styleReferenceState,
} from "../src/main/style-reference.ts";
import {
  createDocument,
  type Document,
  generatedProblem,
  MAX_STYLE_URL,
  styleReferenceProblem,
} from "../src/shared/document/model.ts";
import { apply } from "../src/shared/document/operations.ts";

const SMALL = new Uint8Array([0xff, 0xd8, 1, 2, 3]);
const SRC = `data:image/jpeg;base64,${Buffer.from(SMALL).toString("base64")}`;

describe("the style reference of a project", () => {
  it("is the chosen picture made small, as a JPEG, with what it was asked for", () => {
    const given: Uint8Array[] = [];
    const shrink = (bytes: Uint8Array) => {
      given.push(bytes);
      return SMALL;
    };
    const picture = new Uint8Array([9, 9, 9]);
    assert.deepEqual(styleReferenceOf(picture, shrink, "a fox"), {
      src: SRC,
      prompt: "a fox",
    });
    assert.deepEqual(given, [picture]);
    // A picture that the user sent has no prompt.
    assert.deepEqual(styleReferenceOf(picture, shrink), { src: SRC });
    assert.deepEqual(styleReferenceOf(picture, shrink, ""), { src: SRC });
    // A long prompt is kept to its first 4000 characters.
    const long = styleReferenceOf(picture, shrink, "x".repeat(5000));
    assert.equal(long?.prompt?.length, 4000);
    assert.equal(STYLE_PIXELS, 512);
  });

  it("is none where the picture can't be made small, or stays too large", () => {
    assert.equal(
      styleReferenceOf(new Uint8Array([1]), () => null, "a fox"),
      null,
    );
    // Base64 makes four characters of three bytes: this is longer than a reference may be.
    const large = new Uint8Array(Math.ceil((MAX_STYLE_URL * 3) / 4));
    assert.equal(
      styleReferenceOf(new Uint8Array([1]), () => large),
      null,
    );
  });

  it("is set by the first picture chosen in the chat alone", () => {
    const reference = { src: SRC, prompt: "a fox" };
    const fresh = createDocument();
    assert.deepEqual(firstStyleStep(fresh, reference), {
      label: "Keep the style of the project",
      operations: [{ type: "set-style-reference", reference }],
    });
    // A project that has one keeps it.
    const kept: Document = { ...fresh, styleReference: { src: SRC } };
    assert.equal(firstStyleStep(kept, reference), null);
    // A picture that can't be one sets none.
    assert.equal(firstStyleStep(fresh, null), null);
  });

  it("goes into the document as a picture alone, never as the address of one", () => {
    const set = (src: string) =>
      apply(createDocument(), {
        type: "set-style-reference",
        reference: { src },
      }).document.styleReference;
    assert.deepEqual(set(SRC), { src: SRC });
    assert.throws(
      () => set("https://example.com/fox.jpg"),
      /The style reference is wrong: it is a picture as a data URL/,
    );
  });

  it("tells the agent whether there is one, whether it is on, and its prompt", () => {
    const fresh = createDocument();
    assert.deepEqual(styleReferenceState(fresh), { styleReference: null });
    assert.deepEqual(
      styleReferenceState({
        ...fresh,
        styleReference: { src: SRC, prompt: "a fox" },
      }),
      { styleReference: { on: true, prompt: "a fox" } },
    );
    assert.deepEqual(
      styleReferenceState({
        ...fresh,
        styleReference: { src: SRC, off: true },
      }),
      { styleReference: { on: false } },
    );
  });
});

describe("the style of a picture and of the project, as a file keeps them", () => {
  const PNG = "data:image/png;base64,iVBORw0KGgo=";

  it("takes the name of a style of the list with a generated picture, and nothing else", () => {
    const generated = { prompt: "a fox", provider: "chatgpt" };
    assert.equal(generatedProblem({ ...generated, style: "woodcut" }), null);
    for (const style of [3, "Woodcut", "", "a".repeat(21)]) {
      assert.match(
        generatedProblem({ ...generated, style }) ?? "",
        /the name of its style/,
      );
    }
  });

  it("takes a small PNG or JPEG with its prompt, turned off or not", () => {
    assert.equal(styleReferenceProblem({ src: PNG }), null);
    assert.equal(
      styleReferenceProblem({ src: PNG, prompt: "a fox", off: true }),
      null,
    );
    for (const wrong of [
      undefined,
      {},
      { src: 3 },
      { src: "data:image/gif;base64,R0lGOD==" },
      { src: `data:image/png;base64,${"A".repeat(MAX_STYLE_URL)}` },
      { src: PNG, prompt: 3 },
      { src: PNG, prompt: "a".repeat(4001) },
      { src: PNG, off: false },
    ]) {
      assert.match(
        styleReferenceProblem(wrong) ?? "",
        /a data URL of PNG or JPEG/,
      );
    }
  });
});
