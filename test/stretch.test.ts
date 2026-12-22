import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Topper } from "../src/shared/document/letters.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  IDENTITY,
  type Matrix,
  type Path,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  stretchBands,
  stretchEdit,
  stretchedPath,
} from "../src/shared/document/stretch.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { cpuClock } from "./cpu-time.ts";
import { germanRefusal } from "./refused.ts";

/** A topper as letters in a box of 60 × 20 mm on two stakes, their points ending at 90 mm. */
const TOPPER =
  "M0 0 L60 0 L60 20 L48 20 L48 80 L45 90 L42 80 L42 20 L18 20 L18 80 L15 90 L12 80 L12 20 L0 20 Z";

const NUMBERS: Topper = {
  text: "Ab",
  fontFamily: "Inter",
  height: 20,
  stakes: 2,
  stakeLength: 70,
  stakeWidth: 6,
  point: 10,
  bar: true,
};

/** A document with a path, as given, on the layer to cut. */
function withPath(
  object: Partial<Path> = {},
  before: Operation[] = [],
): Document {
  return applyAll(welcomeDocument(), [
    ...before,
    {
      type: "add-object",
      layer: "layer-1",
      index: 1,
      object: {
        id: "topper",
        kind: "path",
        name: "Topper",
        transform: [1, 0, 0, 1, 10, 30],
        style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
        process: "cut",
        d: TOPPER,
        ...object,
      } as DrawObject,
    },
  ]).document;
}

const after = (document: Document, operations: Operation[]) =>
  applyAll(document, operations).document;

describe("a path stretched at a cut", () => {
  it("finds the bands that only straight lines cross, the longest first", () => {
    assert.deepEqual(stretchBands(TOPPER, IDENTITY, "y"), [
      { from: 20, to: 80 },
      { from: 0, to: 20 },
      { from: 80, to: 90 },
    ]);
    // On the artboard: the transform moves them.
    assert.deepEqual(stretchBands(TOPPER, [1, 0, 0, 1, 10, 30], "y")[0], {
      from: 50,
      to: 110,
    });
    // A curve crosses the band between its points: none there.
    assert.deepEqual(
      stretchBands(
        "M0 0 C 10 -10 20 -10 30 0 C 20 10 10 10 0 0 Z",
        IDENTITY,
        "x",
      ),
      [],
    );
  });

  it("counts the lines that cross each band as asking each of them for each band does", () => {
    // A side of a hair, less than two coordinates lie apart to count as two, ends in a band.
    const hair =
      "M0 0 L10 0 L10 5 L5 5.0000004 L0 5.0000008 L0 9 C3 9 3 12 0 12 Z";
    assert.deepEqual(stretchBands(hair, IDENTITY, "y"), [
      { from: 0, to: 5 },
      { from: 5, to: 9 },
    ]);
    // Thousands of points take a moment: 3 seconds where each band asked them all.
    const points = Array.from({ length: 20_000 }, (_, at) => {
      const angle = (at * Math.PI) / 10_000;
      return `${(100 * Math.cos(angle)).toFixed(4)} ${(100 * Math.sin(angle)).toFixed(4)}`;
    });
    const spent = cpuClock();
    const bands = stretchBands(`M${points.join("L")}Z`, IDENTITY, "x");
    const took = spent();
    assert.ok(bands.length > 5000);
    assert.ok(took < 3000, `${took} ms`);
  });

  it("lengthens and shortens the straight lines that cross, the rest as it was", () => {
    assert.equal(
      stretchedPath(TOPPER, IDENTITY, "y", 50, 20),
      "M 0 0 L 60 0 L 60 20 L 48 20 L 48 100 L 45 110 L 42 100 L 42 20 L 18 20 L 18 100 L 15 110 L 12 100 L 12 20 L 0 20 Z",
    );
    assert.equal(
      stretchedPath(TOPPER, IDENTITY, "y", 50, -59),
      "M 0 0 L 60 0 L 60 20 L 48 20 L 48 21 L 45 31 L 42 21 L 42 20 L 18 20 L 18 21 L 15 31 L 12 21 L 12 20 L 0 20 Z",
    );
    // Across, the second stake moves to the right with the right end of the letters.
    assert.equal(
      stretchedPath(TOPPER, IDENTITY, "x", 30, 10),
      "M 0 0 L 70 0 L 70 20 L 58 20 L 58 80 L 55 90 L 52 80 L 52 20 L 18 20 L 18 80 L 15 90 L 12 80 L 12 20 L 0 20 Z",
    );
  });

  it("stretches on the artboard, whatever the transform of the path", () => {
    // Turned by a quarter: down on the artboard is along x of the path.
    const turned: Matrix = [0, 1, -1, 0, 100, 0];
    assert.equal(
      stretchedPath(TOPPER, turned, "y", 30, 10),
      "M 0 0 L 70 0 L 70 20 L 58 20 L 58 80 L 55 90 L 52 80 L 52 20 L 18 20 L 18 80 L 15 90 L 12 80 L 12 20 L 0 20 Z",
    );
    // An open path, as a rod alone.
    assert.equal(
      stretchedPath("M0 0 L0 50", IDENTITY, "y", 20, 10),
      "M 0 0 L 0 60",
    );
    // Handles move with their points, on whichever side they lie.
    assert.equal(
      stretchedPath(
        "M0 0 L0 10 C 0 15 10 15 10 10 L10 0 Z",
        IDENTITY,
        "y",
        5,
        10,
      ),
      "M 0 0 L 0 20 C 0 25 10 25 10 20 L 10 0 Z",
    );
  });

  it("refuses a curve across the cut, a fold, a cut that no line crosses and data that isn't a path", () => {
    const curve = "M0 0 C 0 10 10 10 10 0 Z";
    assert.throws(
      () => stretchedPath(curve, IDENTITY, "y", 3, 5),
      (error: Error) =>
        error instanceof DocumentError &&
        /A curve crosses y = 3 mm: only straight lines/.test(error.message),
    );
    assert.throws(
      () => stretchedPath(TOPPER, IDENTITY, "y", 50, -60),
      /run 60 mm without a corner/,
    );
    assert.throws(
      () => stretchedPath(TOPPER, IDENTITY, "x", 200, 5),
      /No line of the path crosses x = 200 mm/,
    );
    assert.throws(
      () => stretchedPath(TOPPER, IDENTITY, "y", -5, 5),
      /crosses y = -5 mm/,
    );
    assert.throws(() => stretchBands("M0 0 L", IDENTITY, "y"), /can't be read/);
    // A transform that flattens the path leaves it nothing to stretch.
    assert.throws(
      () => stretchedPath(TOPPER, [1, 0, 0, 0, 0, 0], "x", 30, 5),
      /flattened to a line/,
    );
  });

  it("says in the window what it refuses, in its language", () => {
    const refused = (
      d: string,
      axis: "x" | "y",
      at: number,
      by: number,
      transform: Matrix = IDENTITY,
    ) => germanRefusal(() => stretchedPath(d, transform, axis, at, by));
    assert.equal(
      refused("M0 0 C 0 10 10 10 10 0 Z", "y", 3.5, 5),
      "Eine Kurve kreuzt den Schnitt bei 3,5 mm, das dürfen nur gerade Linien: Schneide dort, wo gerade Linien laufen, etwa entlang eines Stabs.",
    );
    assert.equal(
      refused(TOPPER, "y", 50, -60),
      "Die geraden Linien bei 50 mm laufen 60 mm ohne Ecke, dort lässt sich der Pfad nur um weniger als das kürzen.",
    );
    assert.equal(
      refused(TOPPER, "x", 200, 5),
      "Keine Linie des Pfads kreuzt den Schnitt bei 200 mm, dort streckt sich nichts.",
    );
    assert.equal(
      refused(TOPPER, "x", 30, 5, [1, 0, 0, 0, 0, 0]),
      "Der Pfad ist zu einer Linie zusammengedrückt und hat keine Länge zum Strecken.",
    );
    const round = withPath({
      d: "M0 0 C 10 -10 20 -10 30 0 C 20 10 10 10 0 0 Z",
    });
    assert.equal(
      germanRefusal(() => stretchEdit(round, "topper", { axis: "x", by: 5 })),
      "Topper hat keine Stelle, die nur gerade Linien kreuzen, und lässt sich in dieser Richtung nicht strecken.",
    );
    assert.equal(
      germanRefusal(() =>
        stretchEdit(withPath({ locked: true }), "topper", { axis: "y", by: 5 }),
      ),
      "Topper ist gesperrt oder liegt auf einer gesperrten Ebene: Entsperre das zuerst.",
    );
    assert.equal(
      germanRefusal(() => stretchEdit(round, "gone", { axis: "y", by: 5 })),
      "Das Objekt ist nicht mehr da.",
    );
  });
});

describe("the step that stretches a path", () => {
  it("cuts in the middle of its longest band, as along the stakes of a topper", () => {
    const document = withPath();
    const made = stretchEdit(document, "topper", { axis: "y", by: 20 });
    assert.equal(made.label, "Stretch Topper");
    assert.equal(made.at, 80);
    assert.deepEqual(made.band, { from: 50, to: 110 });
    assert.deepEqual(made.size, { before: 90, after: 110 });
    assert.deepEqual(made.operations, [
      {
        type: "update-object",
        id: "topper",
        patch: {
          d: "M 0 0 L 60 0 L 60 20 L 48 20 L 48 100 L 45 110 L 42 100 L 42 20 L 18 20 L 18 100 L 15 110 L 12 100 L 12 20 L 0 20 Z",
        },
      },
    ]);
    // Where it is given, shorter.
    const shorter = stretchEdit(document, "topper", {
      axis: "y",
      by: -30,
      at: 60,
    });
    assert.equal(shorter.at, 60);
    assert.deepEqual(shorter.size, { before: 90, after: 60 });
  });

  it("makes a parametric shape a plain path", () => {
    const document = withPath({
      transform: IDENTITY,
      d: "M0 -10 L10 0 L0 10 L-10 0 Z",
      generator: { type: "polygon", sides: 4, radius: 10 },
    });
    const made = stretchEdit(document, "topper", { axis: "y", by: 5, at: 0 });
    assert.deepEqual(made.operations[0], {
      type: "update-object",
      id: "topper",
      patch: { d: "M 0 -10 L 10 0 L 0 15 L -10 0 Z", generator: undefined },
    });
    assert.equal(
      (after(document, made.operations).objects.topper as Path).generator,
      undefined,
    );
  });

  it("keeps the lengths and the pins of its constraints as they are after it, so that the next point moved doesn't undo it", () => {
    const document = withPath({
      d: "M0 0 L100 0 L100 40 L0 40 Z",
      constraints: [
        { kind: "length", from: 0, length: 100 },
        { kind: "length", from: 3, length: 40 },
        { kind: "horizontal", from: 0 },
        { kind: "distance", from: 0, other: 2, length: 107.7033 },
        { kind: "pin", from: 1, at: [100, 0] },
        // Of points that the path hasn't, which stay as they are.
        { kind: "length", from: 9, length: 5 },
        { kind: "pin", from: 9, at: [1, 2] },
      ],
    });
    const made = stretchEdit(document, "topper", { axis: "x", by: 20 });
    const path = after(document, made.operations).objects.topper as Path;
    assert.deepEqual(path.constraints, [
      { kind: "length", from: 0, length: 120 },
      { kind: "length", from: 3, length: 40 },
      { kind: "horizontal", from: 0 },
      { kind: "distance", from: 0, other: 2, length: 126.4911 },
      { kind: "pin", from: 1, at: [120, 0] },
      { kind: "length", from: 9, length: 5 },
      { kind: "pin", from: 9, at: [1, 2] },
    ]);
  });

  it("keeps the numbers of a topper whose stakes it stretches, and drops them elsewhere", () => {
    const group: Operation = {
      type: "add-group",
      group: { id: "group-1", name: "Topper 1", topper: NUMBERS },
    };
    const document = withPath({ group: "group-1" }, [group]);
    const longer = stretchEdit(document, "topper", { axis: "y", by: 20 });
    assert.deepEqual(longer.operations[1], {
      type: "update-group",
      id: "group-1",
      patch: { topper: { ...NUMBERS, stakeLength: 90 } },
    });
    assert.equal(
      after(document, longer.operations).groups?.["group-1"]?.topper
        ?.stakeLength,
      90,
    );
    // Shorter than their points: the numbers no longer make a topper.
    const pointed = withPath({ group: "group-1" }, [
      {
        type: "add-group",
        group: {
          id: "group-1",
          name: "Topper 1",
          topper: { ...NUMBERS, point: 12 },
        },
      },
    ]);
    const stub = stretchEdit(pointed, "topper", { axis: "y", by: -59 });
    assert.deepEqual(stub.operations[1], {
      type: "update-group",
      id: "group-1",
      patch: { topper: undefined },
    });
    assert.equal(
      after(pointed, stub.operations).groups?.["group-1"]?.topper,
      undefined,
    );
    // Through its letters, or across: its numbers no longer draw it.
    for (const request of [
      { axis: "y", by: 5, at: 40 },
      { axis: "x", by: 5 },
    ] as const) {
      const made = stretchEdit(document, "topper", request);
      assert.deepEqual(made.operations[1], {
        type: "update-group",
        id: "group-1",
        patch: { topper: undefined },
      });
    }
    // A plain group stays as it is.
    const plain = withPath({ group: "group-1" }, [
      { type: "add-group", group: { id: "group-1", name: "Group" } },
    ]);
    assert.equal(
      stretchEdit(plain, "topper", { axis: "y", by: 5 }).operations.length,
      1,
    );
  });

  it("refuses another kind, a locked path, no length, no band and a missing object", () => {
    const document = withPath();
    assert.throws(
      () => stretchEdit(document, "frame", { axis: "y", by: 5 }),
      /is a rect, no path: transform_objects scales it/,
    );
    assert.throws(
      () => stretchEdit(document, "nothing", { axis: "y", by: 5 }),
      /no object nothing/,
    );
    assert.throws(
      () =>
        stretchEdit(withPath({ locked: true }), "topper", { axis: "y", by: 5 }),
      /locked/,
    );
    const lockedLayer = after(document, [
      { type: "update-layer", id: "layer-1", patch: { locked: true } },
    ]);
    assert.throws(
      () => stretchEdit(lockedLayer, "topper", { axis: "y", by: 5 }),
      /locked layer/,
    );
    for (const by of [0, Number.NaN]) {
      assert.throws(
        () => stretchEdit(document, "topper", { axis: "y", by }),
        /Give how far it stretches/,
      );
    }
    const round = withPath({
      d: "M0 0 C 10 -10 20 -10 30 0 C 20 10 10 10 0 0 Z",
    });
    assert.throws(
      () => stretchEdit(round, "topper", { axis: "x", by: 5 }),
      /no band that only straight lines cross across/,
    );
    assert.throws(
      () => stretchEdit(round, "topper", { axis: "y", by: 5 }),
      /cross down/,
    );
  });
});
