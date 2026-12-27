import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { exactParts } from "../src/shared/document/exact.ts";
import {
  LEAST_AREA,
  letteringDraftOf,
  letteringProblem,
  letteringText,
  MAX_LETTERING,
} from "../src/shared/document/lettering.ts";
import {
  letteringAt,
  letteringEdit,
  letteringRoom,
  letterings,
  markAreaEdit,
  outlineBox,
} from "../src/shared/document/lettering-edit.ts";
import {
  LETTERING_PIXELS,
  letteringLaid,
  letteringPath,
  letteringPicture,
  letteringPrompt,
} from "../src/shared/document/lettering-picture.ts";
import {
  checkObject,
  type Document,
  type Path,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { type Draft, parsePath } from "../src/shared/document/path-data.ts";
import {
  drawn,
  JOINED,
  LOOSE,
  MARKED,
  SIGN,
  signDocument,
} from "./lettering-fixtures.ts";

const sign = (document: Document) => document.objects.sign as Path;

/** The sign after a step, which the test expects to be one. */
function after(
  document: Document,
  edit: ReturnType<typeof markAreaEdit>,
): Document {
  assert.ok(edit);
  return applyAll(document, edit.operations).document;
}

describe("a name within the outline of a design", () => {
  it("is a tidy text and a box within the outline", () => {
    assert.equal(letteringText("  Familie \n Muster "), "Familie Muster");
    assert.equal(letteringProblem(MARKED), null);
    // An older drawing may hold a letter and its accent as two characters.
    assert.equal(letteringProblem({ ...MARKED, text: "Zoe\u0308" }), null);
    const { area } = MARKED;
    for (const wrong of [
      undefined,
      {},
      { ...MARKED, text: "" },
      { ...MARKED, text: " Muster" },
      { ...MARKED, text: 5 },
      { ...MARKED, text: "M".repeat(MAX_LETTERING + 1) },
      { ...MARKED, area: undefined },
      { ...MARKED, area: { ...area, x: -0.1 } },
      { ...MARKED, area: { ...area, y: "0" } },
      { ...MARKED, area: { ...area, width: LEAST_AREA / 2 } },
      { ...MARKED, area: { ...area, height: 0 } },
      { ...MARKED, area: { ...area, x: 0.5 } },
      { ...MARKED, area: { ...area, y: 0.9 } },
    ]) {
      assert.match(letteringProblem(wrong) as string, /a name of 1 to 60/);
    }
  });

  it("is checked with the object that holds it", () => {
    const object = sign(signDocument());
    checkObject(object);
    assert.throws(
      () => checkObject({ ...object, lettering: { ...MARKED, text: "" } }),
      /The name within .* is wrong: it has a name of 1 to 60 characters/,
    );
  });

  it("is marked by a box on the artboard, kept within the outline, and unmarked", () => {
    const document = signDocument(null);
    assert.deepEqual(letterings(document), []);
    const lettering = letteringAt(document, "sign", " Muster ", {
      x: 30,
      y: 82,
      width: 80,
      height: 12,
    });
    assert.deepEqual(lettering, MARKED);
    const marked = after(document, markAreaEdit(document, "sign", lettering));
    assert.deepEqual(letterings(marked), [{ id: "sign", lettering: MARKED }]);
    assert.deepEqual(letterings(marked, ["other"]), []);
    assert.deepEqual(letterings(marked, ["sign"]).length, 1);
    // The same mark again is no step, and none taken away neither.
    assert.equal(markAreaEdit(marked, "sign", MARKED), null);
    const edit = markAreaEdit(marked, "sign", null);
    assert.equal(edit?.label, "Take the mark of the name away");
    const bare = after(marked, edit);
    assert.equal(sign(bare).lettering, undefined);
    assert.equal(markAreaEdit(bare, "sign", null), null);
    // A box that runs out of the outline ends at its edge, and a line has a height.
    const wide = letteringAt(document, "sign", "Muster", {
      x: -50,
      y: 109.9,
      width: 500,
      height: 0.05,
    });
    assert.deepEqual(
      [wide.area.x, wide.area.width, wide.area.height],
      [0, 1, LEAST_AREA],
    );
    assert.equal(letteringProblem(wide), null);
  });

  it("stands in a closed outline alone, and not beside it", () => {
    const document = applyAll(signDocument(), [
      {
        type: "add-object",
        layer: signDocument().layers[0]?.id as string,
        index: 0,
        object: {
          ...sign(signDocument()),
          id: "line",
          name: "Linie",
          d: "M0 0 L50 0",
          lettering: undefined,
        },
      },
      {
        type: "add-object",
        layer: signDocument().layers[0]?.id as string,
        index: 0,
        object: {
          id: "plate",
          kind: "rect",
          name: "Platte",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          width: 10,
          height: 10,
          cornerRadius: 0,
        },
      },
    ]).document;
    const room = { x: 30, y: 82, width: 80, height: 12 };
    assert.throws(
      () => letteringAt(document, "plate", "Muster", room),
      /Only an outline can hold a name to change/,
    );
    assert.throws(
      () => letteringAt(document, "gone", "Muster", room),
      /Only an outline can hold a name to change/,
    );
    assert.throws(
      () => letteringAt(document, "line", "Muster", room),
      /Linie is no closed outline/,
    );
    for (const beside of [
      { ...room, x: 200 },
      { ...room, y: 150 },
      { ...room, x: -100 },
      { ...room, y: 0 },
    ]) {
      assert.throws(
        () => letteringAt(document, "sign", "Muster", beside),
        /The room of the name lies beside Schild Muster/,
      );
    }
    assert.throws(
      () => letteringAt(document, "sign", "  ", room),
      /A name has 1 to 60 characters/,
    );
    assert.equal(outlineBox("M0 0 L50 0"), null);
    assert.equal(letteringRoom("M0 0 L50 0", MARKED), null);
  });
});

describe("the picture of a design for another name", () => {
  const picture = letteringPicture(SIGN, MARKED);
  const { original, region, frame } = picture;
  const at = (x: number, y: number) => {
    const pitch = frame.width / original.width;
    return (
      Math.floor((y - frame.y) / pitch) * original.width +
      Math.floor((x - frame.x) / pitch)
    );
  };
  const grey = (x: number, y: number) => original.rgba[at(x, y) * 4];

  it("is black on white, whole within the largest picture that the model makes", () => {
    assert.equal(Math.max(original.width, original.height), LETTERING_PIXELS);
    assert.ok(frame.x < -2 && frame.x + frame.width > 102);
    assert.ok(frame.y < -2 && frame.y + frame.height > 82);
    // The frame, the bar and the name are black, the openings and all around white.
    assert.deepEqual(
      [grey(5, 40), grey(50, 40), grey(50, 58), grey(50, 20), grey(-1, -1)],
      [0, 0, 0, 255, 255],
    );
    assert.equal(picture.pieces, 1);
    assert.deepEqual(picture.area, { x: 10, y: 52, width: 80, height: 12 });
  });

  it("has the room of the name with every opening that its box touches", () => {
    const within = (x: number, y: number) => region[at(x, y)] === 1;
    // The box, and the whole of the openings above and below the strip.
    assert.ok(within(50, 58) && within(50, 53) && within(50, 46));
    assert.ok(within(50, 69) && within(11, 69));
    // Neither the opening above the bar, nor the frame, nor the paper around.
    assert.ok(!within(50, 20) && !within(5, 58) && !within(50, 40));
    assert.ok(!within(-1, 58));
  });

  it("takes an outline that is a line for no design", () => {
    for (const d of ["M0 0 L50 0", "nothing"]) {
      assert.throws(
        () => letteringPicture(d, MARKED),
        /Only a filled outline can hold a name to change/,
      );
    }
  });

  it("asks for the new name by the hand of the old one", () => {
    const prompt = letteringPrompt("Muster", "Sommer");
    assert.match(prompt, /"Sommer" in place of "Muster"/);
    assert.match(prompt, /one connected piece/);
  });

  it("keeps every edge outside the room, whatever the model drew there", () => {
    const made = drawn(picture, frame, [JOINED]);
    // The model also moved the frame at the left and wrote over the upper opening.
    for (let y = 11; y < 34; y += 0.05) {
      made.rgba.fill(255, at(1, y) * 4, at(1, y) * 4 + 3);
      made.rgba.fill(0, at(50, y) * 4, at(50, y) * 4 + 3);
    }
    const laid = letteringLaid(original, region, made);
    const ink = (x: number, y: number) => laid.rgba[at(x, y) * 4];
    assert.equal(ink(1, 20), 0);
    assert.equal(ink(50, 20), 255);
    // The new strip is there, quite black, and where the old one stood is white.
    assert.equal(ink(50, 60), 0);
    assert.equal(ink(50, 55.5), 255);
    // A picture of another size is brought to that of the design first.
    const small = letteringLaid(original, region, {
      width: 2,
      height: 2,
      rgba: new Uint8Array(16).fill(255),
    });
    assert.equal(small.rgba[at(50, 58) * 4], 255);
    assert.equal(small.rgba[at(3, 58) * 4], 0);
  });

  it("is traced where the design was, its straight edges exact, and counts its pieces", () => {
    const joined = letteringPath(
      letteringLaid(original, region, drawn(picture, frame, [JOINED])),
      frame,
    );
    assert.ok(joined);
    assert.equal(joined.pieces, 1);
    const box = outlineBox(joined.d);
    for (const [value, expected] of [
      [box?.x, 0],
      [box?.y, 0],
      [box?.width, 100],
      [box?.height, 80],
    ] as const) {
      assert.ok(Math.abs((value as number) - expected) < 0.1, `${value}`);
    }
    const loose = letteringPath(
      letteringLaid(original, region, drawn(picture, frame, [LOOSE])),
      frame,
    );
    assert.equal(loose?.pieces, 2);
    const white = {
      width: 40,
      height: 40,
      rgba: new Uint8Array(6400).fill(255),
    };
    assert.equal(letteringPath(white, frame), null);
    // A leaf without any round or straight edge stays as it was traced.
    const leaf = { ...white, rgba: new Uint8Array(white.rgba) };
    for (let y = 0; y < 40; y += 1) {
      for (let x = 0; x < 40; x += 1) {
        const [along, across] = [(x + y - 40) / 24, (x - y) / 8];
        if (along ** 2 + across ** 2 < 1) {
          leaf.rgba.fill(0, (y * 40 + x) * 4, (y * 40 + x) * 4 + 3);
        }
      }
    }
    const own = letteringPath(leaf, frame);
    assert.ok(own);
    assert.equal(exactParts(parsePath(own.d) as Draft[]), null);
  });
});

describe("a design with another name", () => {
  const { frame, area } = letteringPicture(SIGN, MARKED);
  const draft = { id: "sign", text: "Sommer", area, frame };
  const NEW = SIGN.replace("M10 62", "M10 63");

  it("takes the new outline in the place of the old one, and its name", () => {
    const document = signDocument();
    const edit = letteringEdit(document, draft, NEW);
    assert.equal(edit?.label, "Change the name to Sommer");
    const { d, name, lettering, transform } = sign(after(document, edit));
    assert.equal(d, NEW);
    assert.equal(name, "Schild Sommer");
    assert.equal(lettering?.text, "Sommer");
    assert.deepEqual(transform, [1, 0, 0, 1, 20, 30]);
    // The room of the next name is where that of this one was.
    const room = letteringRoom(d, lettering as typeof MARKED);
    assert.ok(room && Math.abs(room.y - area.y) < 1e-6);
  });

  it("lays it where the design is now, also in another size", () => {
    const document = applyAll(signDocument(), [
      {
        type: "update-object",
        id: "sign",
        patch: {
          d: SIGN.replace(/[\d.]+/g, (value) => String(Number(value) * 2 + 5)),
        },
      },
    ]).document;
    const edit = letteringEdit(document, draft, NEW);
    const box = outlineBox(sign(after(document, edit)).d);
    assert.deepEqual(
      [box?.x, box?.y, box?.width, box?.height].map((value) =>
        Math.round(value as number),
      ),
      [5, 5, 200, 160],
    );
  });

  it("is none where the object went, or holds no name any more", () => {
    assert.equal(letteringEdit(signDocument(null), draft, NEW), null);
    assert.equal(
      letteringEdit(signDocument(), { ...draft, id: "gone" }, NEW),
      null,
    );
  });
});

describe("what a picture of the chat is drawn for", () => {
  const area = { x: 1, y: 2, width: 3, height: 4 };
  const draft = { id: "sign", text: "Sommer", area, frame: area };

  it("comes back from the file of a chat as it was, and wrong ones don't", () => {
    assert.deepEqual(
      letteringDraftOf(JSON.parse(JSON.stringify(draft))),
      draft,
    );
    for (const wrong of [
      undefined,
      { ...draft, id: "" },
      { ...draft, id: 5 },
      { ...draft, text: "" },
      { ...draft, text: 5 },
      { ...draft, text: "M".repeat(MAX_LETTERING + 1) },
      { ...draft, area: undefined },
      { ...draft, area: { ...area, width: 0 } },
      { ...draft, area: { ...area, height: -1 } },
      { ...draft, frame: { ...area, x: "1" } },
      { ...draft, frame: { ...area, y: Number.NaN } },
    ]) {
      assert.equal(letteringDraftOf(wrong), null);
    }
  });
});
