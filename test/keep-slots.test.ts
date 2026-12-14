import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  keepingSlots,
  keepSlotsEdit,
  slotFeatures,
} from "../src/shared/document/keep-slots.ts";
import { boxOfIds } from "../src/shared/document/measure.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Path,
  type Rect,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { transformedPath } from "../src/shared/document/path-data.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** A fuselage of 3 mm plywood, its slot for the wing open from below. */
const FUSELAGE = "M0 0 L120 0 L120 30 L63 30 L63 15 L60 15 L60 30 L0 30 Z";
/** The same, drawn the other way round. */
const FUSELAGE_BACK = "M0 0 L0 30 L60 30 L60 15 L63 15 L63 30 L120 30 L120 0 Z";
/** A wing with a slot for the fuselage through it. */
const WING =
  "M0 0 L200 0 L200 40 L0 40 Z M98.5 10 L101.5 10 L101.5 30 L98.5 30 Z";
/** A plate with a tab of 10 × 3 mm below it. */
const TAB = "M0 0 L40 0 L40 20 L25 20 L25 23 L15 23 L15 20 L0 20 Z";
/** A plate with the mortise that the tab goes into. */
const MORTISE = "M0 0 L40 0 L40 30 L0 30 Z M15 10 L25 10 L25 13 L15 13 Z";
/** The edge of a wall of a box: two fingers between its corners. */
const FINGERS =
  "M0 0 L60 0 L60 30 L50 30 L50 33 L40 33 L40 30 L20 30 L20 33 L10 33 L10 30 L0 30 Z";
/** The same with fingers at its corners too, as the walls of a box have them. */
const CORNER_FINGERS =
  "M0 0 L60 0 L60 33 L50 33 L50 30 L35 30 L35 33 L25 33 L25 30 L10 30 L10 33 L0 33 Z";
/** A tab upward with a slanted tip, beside a curve. */
const SLANTED =
  "M0 10 L0 40 L40 40 L40 10 L30 10 L30 7 L20 6.5 L20 10 C 15 0 5 0 0 10 Z";
/** Notches from both sides: at the same place, and beside each other. */
const ZIGZAG =
  "M0 0 L60 0 L60 10 L63 10 L63 0 L120 0 L120 30 L63 30 L63 20 L60 20 L60 30 L0 30 Z " +
  "M0 100 L63 100 L63 110 L66 110 L66 100 L120 100 L120 130 L63 130 L63 120 L60 120 L60 130 L0 130 Z";
const CURVE = "M0 0 C 10 -10 20 -10 30 0 C 20 10 10 10 0 0 Z";

const scaled = (d: string, factor: number, widths = {}) =>
  keepingSlots(3, widths)(d, [factor, 0, 0, factor, 0, 0]);

/** A document with the paths, as given, on the layer to cut. */
function withPaths(paths: Record<string, string>, locked: string[] = []) {
  return applyAll(
    welcomeDocument(),
    Object.entries(paths).map(
      ([id, d], index): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index: index + 1,
        object: {
          id,
          kind: "path",
          name: id,
          transform: [1, 0, 0, 1, 10, 10],
          style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
          process: "cut",
          d,
          ...(locked.includes(id) ? { locked: true } : {}),
        } as DrawObject,
      }),
    ),
  ).document;
}

const patchOf = (operations: readonly Operation[], id: string) =>
  (
    operations.find(
      (operation) => operation.type === "update-object" && operation.id === id,
    ) as unknown as { patch: Partial<Path> & Partial<Rect> }
  ).patch;

describe("the slots and tabs of a path", () => {
  it("finds a slot open from an edge, a slot through a plate and tabs", () => {
    assert.deepEqual(slotFeatures(FUSELAGE, 3), [
      { kind: "slot", width: 3, at: [61.5, 22.5], across: [-1, 0] },
    ]);
    assert.deepEqual(slotFeatures(WING, 3), [
      { kind: "slot", width: 3, at: [100, 20], across: [-1, 0] },
    ]);
    assert.deepEqual(slotFeatures(TAB, 3), [
      { kind: "tab", width: 3, at: [20, 21.5], across: [0, 1] },
    ]);
    assert.deepEqual(slotFeatures(SLANTED, 3), [
      { kind: "tab", width: 3.25, at: [25, 8.375], across: [0, -1] },
    ]);
    assert.equal(slotFeatures(FINGERS, 3).length, 2);
    assert.equal(slotFeatures(ZIGZAG, 3).length, 4);
  });

  it("finds none in a slot of another thickness, an open path, curves or data that isn't a path", () => {
    assert.deepEqual(slotFeatures(FUSELAGE, 6), []);
    assert.deepEqual(slotFeatures(FUSELAGE, 1), []);
    assert.deepEqual(slotFeatures("M0 0 L10 0 L10 3 L0 3", 3), []);
    assert.deepEqual(slotFeatures(CURVE, 3), []);
    assert.deepEqual(slotFeatures("M0 0 L", 3), []);
    // A point alone and a closed line have no slot.
    assert.deepEqual(slotFeatures("M5 5 Z M0 0 L3 0 Z", 3), []);
  });
});

describe("a scale that keeps the slots", () => {
  it("keeps the slots of a plane 3 mm wide in their scaled middle while the parts scale", () => {
    assert.equal(
      scaled(FUSELAGE, 1.5),
      "M 0 0 L 180 0 L 180 45 L 93.75 45 L 93.75 22.5 L 90.75 22.5 L 90.75 45 L 0 45 Z",
    );
    assert.equal(
      scaled(FUSELAGE_BACK, 0.5),
      "M 0 0 L 0 15 L 29.25 15 L 29.25 7.5 L 32.25 7.5 L 32.25 15 L 60 15 L 60 0 Z",
    );
    assert.equal(
      scaled(WING, 1.5),
      "M 0 0 L 300 0 L 300 60 L 0 60 Z M 148.5 15 L 151.5 15 L 151.5 45 L 148.5 45 Z",
    );
    assert.equal(
      scaled(WING, 0.5),
      "M 0 0 L 100 0 L 100 20 L 0 20 Z M 48.5 5 L 51.5 5 L 51.5 15 L 48.5 15 Z",
    );
    // The translation of the matrix moves it as well.
    assert.equal(
      keepingSlots(3)(TAB, [2, 0, 0, 2, 5, -5]),
      "M 5 -5 L 85 -5 L 85 35 L 55 35 L 55 38 L 35 38 L 35 35 L 5 35 Z",
    );
  });

  it("keeps a tab as long as its mortise is wide, so that they still fit", () => {
    const tab = scaled(TAB, 2) as string;
    const mortise = scaled(MORTISE, 2) as string;
    assert.equal(
      tab,
      "M 0 0 L 80 0 L 80 40 L 50 40 L 50 43 L 30 43 L 30 40 L 0 40 Z",
    );
    assert.equal(
      mortise,
      "M 0 0 L 80 0 L 80 60 L 0 60 Z M 30 21.5 L 50 21.5 L 50 24.5 L 30 24.5 Z",
    );
    assert.deepEqual(slotFeatures(tab, 3)[0]?.width, 3);
    assert.deepEqual(slotFeatures(mortise, 3)[0]?.width, 3);
  });

  it("keeps the fingers of a joint as deep as the material, at the corners too", () => {
    assert.equal(
      scaled(FINGERS, 1.5),
      "M 0 0 L 90 0 L 90 45 L 75 45 L 75 48 L 60 48 L 60 45 L 30 45 L 30 48 L 15 48 L 15 45 L 0 45 Z",
    );
    assert.equal(
      scaled(CORNER_FINGERS, 2),
      "M 0 0 L 120 0 L 120 63 L 100 63 L 100 60 L 70 60 L 70 63 L 50 63 L 50 60 L 20 60 L 20 63 L 0 63 Z",
    );
    // Each side of a slanted tab keeps its own length; the curve scales with its ends.
    assert.equal(
      scaled(SLANTED, 2),
      "M 0 20 L 0 80 L 80 80 L 80 20 L 60 20 L 60 17 L 40 16.5 L 40 20 C 30 0 10 0 0 20 Z",
    );
  });

  it("keeps slots that share a line with another slot beside it", () => {
    assert.equal(
      scaled(ZIGZAG, 2),
      "M 0 0 L 121.5 0 L 121.5 20 L 124.5 20 L 124.5 0 L 240 0 L 240 60 L 124.5 60 L 124.5 40 L 121.5 40 L 121.5 60 L 0 60 Z " +
        "M 0 200 L 127.5 200 L 127.5 220 L 130.5 220 L 130.5 200 L 240 200 L 240 260 L 127.5 260 L 127.5 240 L 124.5 240 L 124.5 260 L 0 260 Z",
    );
  });

  it("makes the slots and the tabs as wide as given", () => {
    assert.equal(
      scaled(FUSELAGE, 1.5, { width: 4 }),
      "M 0 0 L 180 0 L 180 45 L 94.25 45 L 94.25 22.5 L 90.25 22.5 L 90.25 45 L 0 45 Z",
    );
    assert.equal(
      scaled(TAB, 2, { width: 3.2, depth: 4 }),
      "M 0 0 L 80 0 L 80 40 L 50 40 L 50 44 L 30 44 L 30 40 L 0 40 Z",
    );
  });

  it("scales curves and plain outlines as any scale does", () => {
    for (const d of [CURVE, "M0 0 L50 0 L50 20 L0 20 Z", "M0 0 L10 10"]) {
      assert.equal(
        keepingSlots(3)(d, [2, 0, 0, 2, 5, 5]),
        transformedPath(d, [2, 0, 0, 2, 5, 5]),
      );
    }
    assert.equal(keepingSlots(3)("M0 0 L", [2, 0, 0, 2, 0, 0]), null);
  });

  it("refuses to scale one way more than the other", () => {
    for (const matrix of [
      [1.5, 0, 0, 2, 0, 0],
      [1, 0.1, 0, 1, 0, 0],
      [1, 0, 0.1, 1, 0, 0],
      [-1, 0, 0, -1, 0, 0],
    ] as const) {
      assert.throws(
        () => keepingSlots(3)(FUSELAGE, matrix),
        (error: Error) =>
          error instanceof DocumentError &&
          /keeps slots only when it scales the same both ways/.test(
            error.message,
          ),
      );
    }
  });
});

describe("the step that scales and keeps the slots", () => {
  const document: Document = withPaths(
    { fuselage: FUSELAGE, tab: TAB, mortise: MORTISE, kept: WING },
    ["kept"],
  );

  it("scales the paths keeping their slots, and other objects as they scale", () => {
    const done = keepSlotsEdit(document, ["fuselage", "frame", "kept"], {
      scale: 1.5,
      thickness: 3,
    });
    assert.equal(done.label, "Scale 2 objects");
    assert.deepEqual([done.slots, done.tabs], [1, 0]);
    assert.deepEqual(done.locked, ["kept"]);
    assert.equal(
      patchOf(done.operations, "fuselage").d,
      "M 0 0 L 180 0 L 180 45 L 93.75 45 L 93.75 22.5 L 90.75 22.5 L 90.75 45 L 0 45 Z",
    );
    assert.deepEqual(
      [
        patchOf(done.operations, "frame").width,
        patchOf(done.operations, "frame").height,
      ],
      [390, 240],
    );
    // As wide as it was asked, the box of what it draws.
    const wider = keepSlotsEdit(document, ["fuselage"], {
      width: 180,
      thickness: 3,
    });
    const after = applyAll(document, wider.operations).document;
    assert.deepEqual(
      [
        boxOfIds(after, ["fuselage"])?.width,
        boxOfIds(after, ["fuselage"])?.height,
      ],
      [180, 45],
    );
    const higher = keepSlotsEdit(document, ["fuselage"], {
      height: 15,
      thickness: 3,
    });
    assert.equal(
      patchOf(higher.operations, "fuselage").d,
      "M 0 0 L 60 0 L 60 15 L 32.25 15 L 32.25 7.5 L 29.25 7.5 L 29.25 15 L 0 15 Z",
    );
  });

  it("counts the slots and tabs, and makes them fit a new allowance", () => {
    const done = keepSlotsEdit(document, ["fuselage", "tab", "mortise"], {
      scale: 2,
      thickness: 3,
      fit: 0.2,
    });
    assert.deepEqual([done.slots, done.tabs], [2, 1]);
    assert.equal(
      patchOf(done.operations, "tab").d,
      "M 0 0 L 80 0 L 80 40 L 50 40 L 50 43 L 30 43 L 30 40 L 0 40 Z",
    );
    assert.equal(
      patchOf(done.operations, "mortise").d,
      "M 0 0 L 80 0 L 80 60 L 0 60 Z M 30 21.4 L 50 21.4 L 50 24.6 L 30 24.6 Z",
    );
  });

  it("changes only the fit at a scale of 1, and nothing without one", () => {
    const fitted = keepSlotsEdit(document, ["fuselage", "frame"], {
      scale: 1,
      thickness: 3,
      fit: 0.2,
    });
    assert.equal(
      patchOf(fitted.operations, "fuselage").d,
      "M 0 0 L 120 0 L 120 30 L 63.1 30 L 63.1 15 L 59.9 15 L 59.9 30 L 0 30 Z",
    );
    assert.equal("width" in patchOf(fitted.operations, "frame"), true);
    const same = keepSlotsEdit(document, ["fuselage"], {
      scale: 1,
      thickness: 3,
    });
    assert.equal("d" in patchOf(same.operations, "fuselage"), false);
  });

  it("refuses a thickness or a fit that make no slot, no size, and a width with a height", () => {
    const refuses = (reshape: object, pattern: RegExp) =>
      assert.throws(
        () =>
          keepSlotsEdit(document, ["fuselage"], {
            thickness: 3,
            ...reshape,
          }),
        (error: Error) =>
          error instanceof DocumentError && pattern.test(error.message),
      );
    for (const thickness of [0, -3, Number.NaN]) {
      refuses({ scale: 2, thickness }, /thickness of the material/);
    }
    for (const fit of [-3, Number.NaN]) {
      refuses({ scale: 2, fit }, /The fit is added to the thickness/);
    }
    refuses({ mirror: "horizontal" }, /goes with a size/);
    refuses({ rotate: 90 }, /goes with a size/);
    refuses({ width: 100, height: 20 }, /not both/);
    // A diameter scales the same both ways: a path that isn't round has none.
    assert.throws(
      () =>
        keepSlotsEdit(document, ["fuselage"], { diameter: 10, thickness: 3 }),
      (error: Error) =>
        error instanceof DocumentError &&
        !/goes with a size/.test(error.message),
    );
  });
});
