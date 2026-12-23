import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { areaOf, middleOf } from "../src/shared/camera/shape-match.ts";
import { inZone } from "../src/shared/document/bed.ts";
import { onBlanksEdit } from "../src/shared/document/blanks.ts";
import {
  boardScanned,
  plateMadeOn,
  scanUnderBoardPlate,
} from "../src/shared/document/board-plate.ts";
import { boxOf } from "../src/shared/document/check.ts";
import {
  cutPlate,
  designParts,
  ontoPartsEdit,
} from "../src/shared/document/cut-parts.ts";
import {
  glideFrames,
  inverse,
  LEFT_STROKE,
  loopsData,
  partOf,
  TAKEN_STROKE,
  withOutlines,
} from "../src/shared/document/glide.ts";
import {
  fillJigEdit,
  jigLayout,
  jigOutline,
  jigsOf,
  makeJigEdit,
  NOTCH,
  ON_BOARD,
  pocketOf,
  STOP_WIDTH,
  stopOutline,
} from "../src/shared/document/jig.ts";
import { jigProblem } from "../src/shared/document/jig-shape.ts";
import { laidCopies, MAX_LAID } from "../src/shared/document/laid-copies.ts";
import {
  bedPlate,
  type Document,
  type DrawObject,
  MAX_PLATES,
  type Matrix,
  plateArtboard,
  plateLeft,
  platesOf,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { plateOf } from "../src/shared/document/plate-objects.ts";
import type { Point } from "../src/shared/document/region.ts";
import {
  drawingSheet,
  sharedSheet,
  sheetMarksEdit,
  sheetName,
} from "../src/shared/document/shared-sheet.ts";
import { projectSteps } from "../src/shared/document/steps.ts";
import {
  circle,
  drawing,
  laid,
  moved,
  pathOf,
  rectangle,
  rectOf,
  scanOf,
} from "./o1-series-fixtures.ts";

/** A drawing with a scan of the O1's board under a plate made on it, the second. */
function scanned(
  document: Document,
  shapes: Parameters<typeof scanOf>[0],
): Document {
  return scanUnderBoardPlate(document, scanOf(shapes), 0).document;
}

/** How far apart two points lie. */
function apart([x0, y0]: Point, [x1, y1]: Point): number {
  return Math.hypot(x1 - x0, y1 - y0);
}

/** The middle of the box of an object. */
function middle(document: Document, id: string): Point {
  const box = boxOf(document.objects[id] as DrawObject);
  assert.ok(box);
  return [box.x + box.width / 2, box.y + box.height / 2];
}

describe("the plate that a scan of the O1's board lies under", () => {
  it("is a plate added on the board, the artboard staying", () => {
    const before = drawing();
    const laidOn = scanUnderBoardPlate(before, scanOf([]), 0);
    assert.equal(laidOn.added, true);
    assert.equal(laidOn.plate, 1);
    assert.equal(platesOf(laidOn.document), 2);
    assert.equal(plateArtboard(laidOn.document, 1).machine, "o1");
    assert.equal(laidOn.document.artboard.machine, "x1");
    assert.equal(bedPlate(laidOn.document), 1);
    assert.equal(laidOn.document.bed?.photo?.camera, "board");
    // The same scan again changes nothing; a newer one lies under the same plate.
    assert.deepEqual(
      scanUnderBoardPlate(laidOn.document, scanOf([]), 1).operations,
      [],
    );
    const newer = scanUnderBoardPlate(
      laidOn.document,
      scanOf([], "o1", "2026-12-15T11:00:00.000Z"),
      0,
    );
    assert.equal(newer.plate, 1);
    assert.equal(newer.operations.length, 1);
    assert.equal(boardScanned(newer.document)?.plate, 1);
    assert.equal(boardScanned(before), null);
  });

  it("is the plate shown where that is made on the board", () => {
    const two = applyAll(drawing(), [
      { type: "set-plates", plates: 3, machines: ["", "o1", "o1"] },
    ]).document;
    assert.equal(plateMadeOn(two, "o1", 2).plate, 2);
    assert.equal(plateMadeOn(two, "o1", 0).plate, 1);
    // An artboard of the O1 is its own plate; a new plate follows it.
    const board = applyAll(drawing(), [
      {
        type: "set-artboard",
        artboard: { width: 330, height: 420, machine: "o1" },
      },
    ]).document;
    assert.equal(plateMadeOn(board, "o1", 0).plate, 0);
    const another = plateMadeOn(board, "o1", 0, []);
    assert.equal(another.plate, 1);
    assert.deepEqual(another.document.plateMachines, undefined);
  });

  it("can't be added to a drawing of the most plates", () => {
    const full = applyAll(drawing(), [
      { type: "set-plates", plates: MAX_PLATES },
    ]).document;
    assert.throws(() => plateMadeOn(full, "o1", 0), /no plate more/);
  });
});

describe("copies laid by matrices", () => {
  const tag: DrawObject = rectOf("tag", 10, 10, 40, 20);
  const name: DrawObject = {
    ...rectOf("name", 20, 15, 20, 10),
    centres: { id: "tag", dx: 0, dy: 0 },
    formulas: { x: "10", width: "20" },
  };

  it("keeps the references of each copy among its own, and the formulas but of x and y", () => {
    const document = drawing([tag, name]);
    const turn: Matrix = [0, 1, -1, 0, 100, 0];
    const made = laidCopies(
      document,
      ["tag", "name"],
      [turn, turn],
      (at) => `Copy ${at + 1}`,
    );
    assert.equal(made.copies.length, 2);
    const [tagCopy, nameCopy] = made.copies[1] as [string, string];
    const copy = made.document.objects[nameCopy] as DrawObject;
    assert.equal(copy.centres?.id, tagCopy);
    assert.deepEqual(copy.formulas, { width: "20" });
    assert.equal(copy.name, "name 2");
    assert.ok(copy.group);
    assert.equal(made.document.groups?.[copy.group]?.name, "Copy 2");
    assert.deepEqual(copy.transform, [0, 1, -1, 0, 85, 20]);
  });

  it("lays the design itself by the first, where asked", () => {
    const document = drawing([tag]);
    const made = laidCopies(
      document,
      ["tag", "gone"],
      [
        [1, 0, 0, 1, 5, 0],
        [1, 0, 0, 1, 0, 50],
      ],
      () => "",
      true,
    );
    assert.deepEqual(made.copies[0], ["tag"]);
    assert.deepEqual(
      made.document.objects.tag?.transform,
      [1, 0, 0, 1, 15, 10],
    );
    // A copy of one object is in no group.
    assert.equal(
      made.document.objects[made.copies[1]?.[0] as string]?.group,
      undefined,
    );
  });

  it("goes onto the top open layer where its own is locked, and not where all are", () => {
    const locked = drawing([tag], [
      { type: "update-layer", id: "engrave", patch: { locked: true } },
    ] as Operation[]);
    const made = laidCopies(locked, ["tag"], [[1, 0, 0, 1, 0, 0]], () => "");
    assert.ok(
      locked.layers.find((layer) => layer.id === "layer-1")?.objects.length ===
        0 &&
        made.document.layers
          .find((layer) => layer.id === "layer-1")
          ?.objects.includes(made.copies[0]?.[0] as string),
    );
    const all = applyAll(locked, [
      { type: "update-layer", id: "layer-1", patch: { locked: true } },
    ] as Operation[]).document;
    assert.throws(
      () => laidCopies(all, ["tag"], [[1, 0, 0, 1, 0, 0]], () => ""),
      /locked/,
    );
  });

  it("refuses a design of nothing and too many copies", () => {
    assert.throws(
      () => laidCopies(drawing(), ["gone"], [], () => ""),
      /no objects/,
    );
    assert.throws(
      () =>
        laidCopies(
          drawing([tag]),
          ["tag"],
          Array.from(
            { length: MAX_LAID + 1 },
            (): Matrix => [1, 0, 0, 1, 0, 0],
          ),
          () => "",
        ),
      /At most/,
    );
  });
});

describe("the look of a glide", () => {
  it("undoes a matrix and takes a share of it", () => {
    const matrix: Matrix = [0, 2, -2, 0, 10, 5];
    const back = inverse(matrix);
    assert.deepEqual(
      moved(back, moved(matrix, [3, 4])).map(
        (value) => Math.round(value * 1e9) / 1e9,
      ),
      [3, 4],
    );
    const none = partOf(matrix, 0, [1, 1]);
    assert.deepEqual(
      none.map((value) => Math.round(value * 1e9) / 1e9 + 0),
      [1, 0, 0, 1, 0, 0],
    );
    const all = partOf(matrix, 1, [1, 1]);
    assert.deepEqual(
      all.map((value) => Math.round(value * 1e9) / 1e9 + 0),
      matrix,
    );
    // Half way, the point lies half way and the turn is half of it.
    const half = partOf([-1, 0, 0, 1, 20, 0], 0.5, [5, 0]);
    assert.deepEqual(moved(half, [5, 0]), [10, 0]);
    assert.ok(Math.abs(half[0]) < 1e-9);
  });

  it("draws the outlines found over the drawing, and each frame of the way", () => {
    const document = drawing([rectOf("tag", 0, 0, 10, 10)]);
    assert.equal(withOutlines(document, [], []), document);
    const outlined = withOutlines(
      document,
      [[rectangle(0, 0, 5, 5)], [rectangle(10, 0, 5, 5)]],
      [true, false],
    );
    const found = Object.values(outlined.objects).filter(
      (object) => object.helper,
    );
    assert.deepEqual(
      found.map((object) => object.style.stroke),
      [TAKEN_STROKE, LEFT_STROKE],
    );
    assert.equal(outlined.layers.at(-1)?.locked, true);
    const frames = glideFrames(
      document,
      [{ ids: ["tag", "gone"], placing: [1, 0, 0, 1, 100, 0], middle: [5, 5] }],
      [],
      [],
      4,
    );
    assert.equal(frames.length, 5);
    assert.deepEqual(frames[0]?.objects.tag?.transform, [1, 0, 0, 1, -100, 0]);
    assert.deepEqual(frames[2]?.objects.tag?.transform, [1, 0, 0, 1, -50, 0]);
    assert.deepEqual(frames[4]?.objects.tag?.transform, [1, 0, 0, 1, 0, 0]);
    assert.equal(
      loopsData([[[0, 0]], rectangle(0, 0, 1, 1)]),
      "M0 0 L1 0 L1 1 L0 1 Z",
    );
  });
});

/** A keychain blank of 30 × 50 mm, its hole near its top, from its corner. */
function keychain(x: number, y: number): Point[][] {
  return [rectangle(x, y, 30, 50), circle(x + 15, y + 8, 3).reverse()];
}

describe("a design on loose blanks", () => {
  it("is laid onto each blank, turned as it lies, a copy for each", () => {
    // The design on the X1's plate, three keychains on the board, the second turned.
    const design = drawing([rectOf("logo", 20, 20, 10, 10)]);
    const board = scanned(design, [
      keychain(20, 20),
      laid(keychain(150, 20), 90, false, 0, 0, [165, 45]),
      [circle(80, 200, 25)],
    ]);
    const edit = onBlanksEdit(board, ["logo"]);
    assert.equal(edit.blanks, 3);
    assert.equal(edit.from, null);
    assert.equal(edit.copies.length, 3);
    assert.equal(edit.label, "Place on 3 blanks");
    const after = applyAll(board, edit.operations).document;
    // The design stays on its plate; each copy lies in the middle of its blank.
    assert.deepEqual(after.objects.logo?.transform, [1, 0, 0, 1, 20, 20]);
    const left = plateLeft(after, 1);
    const wanted: Point[] = [
      [left + 35, 45],
      [left + 165, 45],
      [left + 80, 200],
    ];
    edit.copies.forEach((copy, at) => {
      assert.ok(
        apart(middle(after, copy[0] as string), wanted[at] as Point) < 1,
      );
    });
    assert.equal(edit.frames.length, 11);
  });

  it("fills each blank of its outline as it lies on one, the others in their middle", () => {
    // The logo placed near the hole of the first keychain on the board.
    const shapes = [
      keychain(20, 20),
      laid(keychain(150, 100), 180, false, 0, 0, [165, 125]),
      [rectangle(20, 200, 60, 40)],
    ];
    const plain = drawing();
    const board = scanned(plain, shapes);
    const left = plateLeft(board, 1);
    const withLogo = applyAll(board, [
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: rectOf("logo", left + 30, 50, 10, 10),
      },
    ]).document;
    const edit = onBlanksEdit(withLogo, ["logo"]);
    assert.equal(edit.from, 1);
    const after = applyAll(withLogo, edit.operations).document;
    assert.deepEqual(after.objects.logo?.transform, [
      1,
      0,
      0,
      1,
      left + 30,
      50,
    ]);
    // On the keychain turned half round, the logo lies as far from its hole.
    const turned = middle(after, edit.copies[1]?.[0] as string);
    assert.ok(
      apart(turned, [left + 165, 100 + 50 - 30 - 5 + 0]) < 1.5,
      `${turned}`,
    );
    // The rectangle takes it in its middle.
    assert.ok(
      apart(middle(after, edit.copies[2]?.[0] as string), [left + 50, 220]) < 1,
    );
  });

  it("goes onto the first blank itself where it lies on the board off them", () => {
    const board = scanned(drawing(), [[rectangle(20, 20, 20, 20)]]);
    const left = plateLeft(board, 1);
    const withLogo = applyAll(board, [
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: rectOf("logo", left + 200, 300, 30, 30),
      },
    ]).document;
    const edit = onBlanksEdit(withLogo, ["logo"]);
    assert.deepEqual(edit.copies, [["logo"]]);
    assert.equal(edit.smaller, 1);
    assert.equal(edit.label, "Place on 1 blank");
    const after = applyAll(withLogo, edit.operations).document;
    assert.equal(plateOf(after, "logo"), 1);
  });

  it("refuses without a scan, without blanks and without a design", () => {
    const plain = drawing([rectOf("logo", 20, 20, 10, 10)]);
    assert.throws(() => onBlanksEdit(plain, ["logo"]), /No scan/);
    const bare = scanned(plain, [[rectangle(0, 0, 5, 5)]]);
    assert.throws(() => onBlanksEdit(bare, ["logo"]), /no blanks/);
    const board = scanned(plain, [[rectangle(0, 0, 50, 50)]]);
    assert.throws(() => onBlanksEdit(board, ["gone"]), /draws nothing/);
  });
});

// Parts of a design that the X1 cuts on its plate, each with a print on it.
const ELL: Point[] = [
  [0, 0],
  [40, 0],
  [40, 12],
  [14, 12],
  [14, 34],
  [0, 34],
];
const FLAG: Point[] = [
  [0, 0],
  [36, 6],
  [30, 22],
  [8, 30],
];
const BOOT: Point[] = [
  [0, 0],
  [18, 0],
  [18, 26],
  [44, 26],
  [44, 40],
  [0, 40],
];

/** The design: the three parts side by side on the X1's plate, a print on each but the boot. */
function design(): Document {
  return drawing([
    pathOf("ell", laid([ELL], 0, false, 20, 20), "cut"),
    pathOf("flag", laid([FLAG], 0, false, 100, 20), "cut"),
    pathOf("boot", laid([BOOT], 0, false, 180, 20), "cut"),
    // A hole of the boot, cut on its own.
    pathOf("hole", [circle(190, 30, 3)], "cut"),
    rectOf("ell print", 22, 22, 8, 8),
    rectOf("flag print", 110, 30, 6, 6),
    // A print off every part, and a speck cut out.
    rectOf("stray", 400, 200, 5, 5),
    pathOf("speck", [rectangle(500, 200, 2, 2)], "cut"),
  ]);
}

describe("prints onto the parts that the X1 cut", () => {
  it("finds the parts of a plate, each with its print and holes", () => {
    const parts = designParts(design(), 0);
    assert.equal(parts.length, 3);
    assert.deepEqual(
      parts.map((part) => part.prints),
      [["ell print"], ["flag print"], []],
    );
    assert.equal(parts[2]?.loops.length, 2);
    assert.equal(cutPlate(design(), 1), 0);
    // The scan lies on the only plate that cuts.
    assert.equal(cutPlate(design(), 0), 0);
    assert.equal(cutPlate(drawing(), 0), null);
  });

  it("lays each print onto its part, wherever it lies, and says what is left over", () => {
    const board = scanned(design(), [
      laid([ELL], 33, false, 60, 60, [20, 17]),
      laid([FLAG], -70, true, 60, 200, [18, 15]),
      // The boot lies in the corner, a decoy beside it; the ell's twin is missing.
      [
        ...laid([BOOT], 180, false, 200, 300, [22, 20]),
        circle(222 - 10, 320 - 10 + 0, 3),
      ],
      [circle(250, 100, 20)],
    ]);
    const left = plateLeft(board, 1);
    const edit = ontoPartsEdit(board);
    assert.equal(edit.parts, 3);
    assert.equal(edit.printed, 1);
    assert.deepEqual(edit.turned, [2]);
    assert.equal(edit.strangers, 1);
    assert.deepEqual(edit.missing, []);
    const after = applyAll(board, edit.operations).document;
    const copy = edit.copies[1]?.[0] as string;
    // The print of the ell went with the ell: its middle turned with it.
    const angle = (33 * Math.PI) / 180;
    // Its middle, 6 mm into the ell each way, about the point that the ell turned about.
    const [x, y] = [6 - 20, 6 - 17];
    const wanted: Point = [
      left + 60 + 20 + Math.cos(angle) * x - Math.sin(angle) * y,
      60 + 17 + Math.sin(angle) * x + Math.cos(angle) * y,
    ];
    assert.ok(apart(middle(after, copy), wanted) < 1, `${middle(after, copy)}`);
    // Mirrored, the flag turned over takes its print too, onto its back.
    const mirrored = ontoPartsEdit(board, { mirrored: true });
    assert.equal(mirrored.printed, 2);
    const flag = applyAll(board, mirrored.operations).document.objects[
      mirrored.copies[2]?.[0] as string
    ] as DrawObject;
    const [a, b, c, d] = flag.transform;
    assert.ok(a * d - b * c < 0);
    assert.equal(mirrored.label, "Print onto 2 cut parts");
    assert.equal(edit.label, "Print onto 1 cut part");
  });

  it("marks the steps of the cut plate done, so that the bar goes on with the board's print", () => {
    const board = scanned(design(), [laid([ELL], 33, false, 60, 60, [20, 17])]);
    const plate = boardScanned(board)?.plate as number;
    const edit = ontoPartsEdit(board);
    const after = applyAll(board, edit.operations).document;
    const all = projectSteps(after);
    assert.deepEqual(
      all.map((step) => `${step.plate}:${step.device}:${step.state}`),
      ["0:o1:done", "0:x1:done", `${plate}:o1:open`],
    );
    // Steps already done stay as they are, and nothing laid marks nothing.
    const again = ontoPartsEdit(after);
    assert.ok(
      again.operations.every((operation) => operation.type !== "set-workflow"),
    );
    const turned = scanned(design(), [laid([FLAG], 0, true, 60, 60, [18, 15])]);
    const none = ontoPartsEdit(turned);
    assert.equal(none.printed, 0);
    assert.deepEqual(none.operations, []);
  });

  it("says which parts the scan didn't find", () => {
    const board = scanned(design(), [laid([FLAG], 10, false, 0, 100)]);
    const edit = ontoPartsEdit(board, {
      plate: 0,
      ids: ["ell", "flag", "ell print", "flag print"],
    });
    assert.deepEqual(edit.missing, [1]);
    assert.equal(edit.printed, 1);
    // A print that draws nothing lies on no part.
    const empty = applyAll(board, [
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: {
          id: "blank print",
          kind: "text",
          name: "Blank print",
          transform: [1, 0, 0, 1, 30, 30],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          text: "",
          fontFamily: "Inter",
          fontSize: 8,
        } as never,
      },
    ]).document;
    assert.equal(
      ontoPartsEdit(empty, {
        plate: 0,
        ids: ["ell", "flag", "flag print", "blank print"],
      }).printed,
      1,
    );
  });

  it("refuses without a scan, parts, prints or anything found", () => {
    assert.throws(() => ontoPartsEdit(design()), /No scan of the O1's board/);
    const bare = scanned(drawing(), [[rectangle(0, 0, 50, 50)]]);
    assert.throws(() => ontoPartsEdit(bare), /no parts that the X1 cuts/);
    assert.throws(
      () => ontoPartsEdit(bare, { plate: 0 }),
      /Plate 1 has no parts/,
    );
    assert.throws(
      () => ontoPartsEdit(bare, { plate: 7 }),
      /no parts that the X1 cuts/,
    );
    const unprinted = scanned(drawing([pathOf("ell", [ELL], "cut")]), [
      [rectangle(0, 0, 50, 50)],
    ]);
    assert.throws(() => ontoPartsEdit(unprinted), /Nothing is printed/);
    const nothing = scanned(design(), [[rectangle(0, 0, 3, 3)]]);
    assert.throws(() => ontoPartsEdit(nothing), /found no parts/);
  });

  it("knows the middle of the area of a part", () => {
    assert.deepEqual(middleOf(rectangle(0, 0, 10, 20)), [5, 10]);
  });
});

describe("a jig for a series", () => {
  const blank = rectangle(0, 0, 30, 50);

  it("draws a pocket round its blank, a notch at its top", () => {
    const pocket = pocketOf(rectangle(-15, -25, 30, 50), 0.3);
    const xs = pocket.map(([x]) => x);
    const ys = pocket.map(([, y]) => y);
    assert.ok(Math.abs(Math.max(...xs) - 15.3) < 0.1, `${Math.max(...xs)}`);
    assert.ok(Math.abs(Math.max(...ys) - 25.3) < 0.1);
    // The notch reaches NOTCH above the top less the clearance.
    assert.ok(
      Math.abs(Math.min(...ys) - (-25.3 - NOTCH)) < 0.15,
      `${Math.min(...ys)}`,
    );
    assert.equal(jigOutline(100, 60).length, 5);
    assert.equal(stopOutline().length, 6);
  });

  it("draws one pocket round a blank that begins lower in the middle, its notch there", () => {
    // The head of a cat, whose top lies between its ears, a heart and a U.
    const blanks: Record<string, Point[]> = {
      cat: [
        [0, 0],
        [12, 10],
        [28, 10],
        [40, 0],
        [40, 28],
        [30, 40],
        [10, 40],
        [0, 28],
      ],
      heart: [
        [0, -12],
        [10, -22],
        [25, -25],
        [40, -18],
        [48, -5],
        [45, 10],
        [0, 45],
        [-45, 10],
        [-48, -5],
        [-40, -18],
        [-25, -25],
        [-10, -22],
      ],
      u: [
        [0, 0],
        [10, 0],
        [10, 30],
        [40, 30],
        [40, 0],
        [50, 0],
        [50, 40],
        [0, 40],
      ],
    };
    for (const [name, outline] of Object.entries(blanks)) {
      const pocket = pocketOf(outline, 0.3);
      assert.ok(
        outline.every((point) => inZone([pocket], point)),
        `the ${name} lies in its pocket`,
      );
      const room = areaOf(pocket) - areaOf(outline);
      assert.ok(room > 40 && room < 200, `${name}: ${room}`);
    }
    // The notch of the cat's head lies between the ears, NOTCH above its forehead.
    const forehead = pocketOf(blanks.cat as Point[], 0.3)
      .filter(([x]) => Math.abs(x - 20) < 1)
      .map(([, y]) => y);
    assert.ok(Math.abs(Math.min(...forehead) - (9.7 - NOTCH)) < 0.15);
  });

  it("lays out as many pockets as the sheet of both machines takes, turned where more fit", () => {
    const { jig } = jigLayout(blank);
    assert.equal(jig.board, "o1");
    assert.deepEqual(jig.corner, [STOP_WIDTH, STOP_WIDTH]);
    assert.ok(jig.width <= 320 && jig.height <= 310);
    // Upright, pockets of about 31 × 56 mm: 8 across and 5 down fit 320 × 310 mm.
    assert.equal(jig.pockets.length, 40);
    const few = jigLayout(blank, { count: 3, clearance: 0.5, stop: false });
    assert.equal(few.jig.pockets.length, 3);
    assert.deepEqual(few.jig.corner, [0, 0]);
    assert.equal(few.jig.clearance, 0.5);
    // On the small board, a long blank lies across.
    const small = jigLayout(rectangle(0, 0, 20, 90), { board: "o1-small" });
    assert.ok(small.jig.height <= 112, `${small.jig.height}`);
    assert.ok(small.jig.pockets.length >= 1);
  });

  it("refuses a blank too large or without an outline", () => {
    // Longer than the sheet either way. A strip, as a pocket is drawn 4000 pixels
    // across whatever its size: a square of 400 mm took sixteen million of them.
    assert.throws(() => jigLayout(rectangle(0, 0, 400, 20)), /too large/);
    assert.throws(
      () =>
        jigLayout([
          [0, 0],
          [1, 1],
        ]),
      /closed outline/,
    );
  });

  it("is made on a plate of the X1 with its pockets and corner stop, one group", () => {
    const made = makeJigEdit(drawing(), blank, 0, { count: 4 });
    const after = applyAll(drawing(), made.operations).document;
    assert.equal(made.plate, 0);
    const group = after.groups?.[made.group];
    assert.equal(group?.name, "Jig for 4 blanks");
    assert.equal(group?.jig?.pockets.length, 4);
    const members = Object.values(after.objects).filter(
      (object) => object.group === made.group,
    );
    assert.deepEqual(
      members.map((object) => object.name),
      ["Jig", "Pocket 1", "Pocket 2", "Pocket 3", "Pocket 4", "Corner stop"],
    );
    // A second jig goes onto a new plate of the X1, without a stop, on a new layer
    // that cuts where none is open.
    const locked = applyAll(after, [
      { type: "update-layer", id: "layer-1", patch: { locked: true } },
    ] as Operation[]).document;
    const again = makeJigEdit(locked, blank, 0, { count: 1, stop: false });
    const twice = applyAll(locked, again.operations).document;
    assert.equal(again.plate, 1);
    assert.equal(again.label, "Make a jig for 1 blank");
    assert.equal(twice.groups?.[again.group]?.name, "Jig for 1 blank");
    assert.equal(twice.layers.at(-1)?.process, "cut");
  });

  it("is kept by its group, and refused where it is wrong", () => {
    const { jig } = jigLayout(blank, { count: 2 });
    assert.equal(jigProblem(jig), null);
    for (const wrong of [
      null,
      { ...jig, blank: [[0, 0]] },
      { ...jig, pockets: [] },
      { ...jig, pockets: [[0, "1"]] },
      { ...jig, width: 0 },
      { ...jig, clearance: -1 },
      { ...jig, board: "x1" },
      { ...jig, corner: [0] },
    ]) {
      assert.notEqual(jigProblem(wrong), null, JSON.stringify(wrong));
    }
    assert.throws(
      () =>
        applyAll(drawing(), [
          {
            type: "add-group",
            group: { id: "g", name: "Jig", jig: { ...jig, width: -1 } },
          },
        ]),
      /The jig of the group g is wrong/,
    );
    const kept = applyAll(drawing(), [
      { type: "add-group", group: { id: "g", name: "Jig", jig } },
      { type: "update-group", id: "g", patch: { name: "Jig 2" } },
    ]).document;
    assert.deepEqual(kept.groups?.g?.jig, jig);
  });

  it("is filled with a design against its corner stop, the helpers shown once", () => {
    const made = makeJigEdit(
      drawing([rectOf("logo", 400, 100, 10, 10)]),
      blank,
      0,
      {
        count: 2,
      },
    );
    const withJig = applyAll(
      drawing([rectOf("logo", 400, 100, 10, 10)]),
      made.operations,
    ).document;
    const filled = fillJigEdit(
      withJig,
      ["logo", ...Object.keys(withJig.objects)],
      0,
    );
    assert.equal(filled.by, "stop");
    assert.equal(filled.pockets, 2);
    assert.equal(filled.copies.length, 2);
    assert.equal(filled.label, "Print into 2 pockets of the jig");
    const after = applyAll(withJig, filled.operations).document;
    const plate = filled.plate;
    assert.equal(plateArtboard(after, plate).machine, "o1");
    const jig = after.groups?.[made.group]?.jig;
    assert.ok(jig);
    const [px, py] = jig.pockets[0] as [number, number];
    const left = plateLeft(after, plate);
    assert.ok(
      apart(middle(after, filled.copies[0]?.[0] as string), [
        left + STOP_WIDTH + px,
        STOP_WIDTH + py,
      ]) < 0.5,
    );
    const helpers = Object.values(after.objects).filter(
      (object) => object.helper && plateOf(after, object.id) === plate,
    );
    assert.equal(helpers.length, 3);
    // A design larger than a blank goes in smaller.
    const large = applyAll(withJig, [
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: rectOf("poster", 400, 150, 80, 80),
      },
    ]).document;
    assert.equal(fillJigEdit(large, ["poster"], 0).smaller, 2);
    const again = fillJigEdit(after, ["logo"], plate, {
      group: made.group,
      by: "stop",
    });
    assert.ok(
      again.operations.every(
        (operation) =>
          operation.type !== "add-group" || operation.group.name !== ON_BOARD,
      ),
    );
  });

  it("is filled with prints that are all as large", () => {
    const logo = rectOf("logo", 400, 150, 21.7, 18.3);
    const drawn = drawing([logo]);
    const made = makeJigEdit(drawn, rectangle(0, 0, 30, 20), 0, {});
    const withJig = applyAll(drawn, made.operations).document;
    const filled = fillJigEdit(withJig, ["logo"], 0);
    assert.ok(filled.pockets > 50);
    assert.equal(filled.smaller, filled.pockets);
    const after = applyAll(withJig, filled.operations).document;
    // As large as the 16 mm between the margins of a blank let it be.
    const heights = filled.copies.map(([id]) => {
      const box = boxOf(after.objects[id as string] as DrawObject);
      return Math.min(box?.width ?? 0, box?.height ?? 0);
    });
    assert.ok(Math.min(...heights) > 15.99, `${Math.min(...heights)}`);
    assert.ok(Math.max(...heights) < 16.01, `${Math.max(...heights)}`);
  });

  it("is filled where the scan of the board finds it, turned", () => {
    const base = drawing([rectOf("logo", 400, 100, 10, 10)]);
    const made = makeJigEdit(base, blank, 0, { count: 2, stop: false });
    const withJig = applyAll(base, made.operations).document;
    const jig = withJig.groups?.[made.group]?.jig;
    assert.ok(jig);
    const outline = laid(
      [jigOutline(jig.width, jig.height)],
      90,
      false,
      200,
      20,
    );
    const board = scanned(withJig, [outline]);
    const plate = boardScanned(board)?.plate as number;
    const filled = fillJigEdit(board, ["logo"], plate, { by: "scan" });
    assert.equal(filled.by, "scan");
    assert.equal(filled.plate, plate);
    // The first pocket turned a quarter with the jig.
    const [px, py] = jig.pockets[0] as [number, number];
    const after = applyAll(board, filled.operations).document;
    const wanted = moved([0, 1, -1, 0, 200, 20], [px, py]);
    assert.ok(
      apart(middle(after, filled.copies[0]?.[0] as string), [
        plateLeft(board, plate) + wanted[0],
        wanted[1],
      ]) < 1,
    );
    assert.equal(fillJigEdit(board, ["logo"], plate).by, "scan");
    assert.equal(
      fillJigEdit(board, ["logo"], plate, { by: "stop" }).by,
      "stop",
    );
    // A scan that shows no jig.
    const bare = scanned(withJig, [[rectangle(0, 0, 40, 40)]]);
    assert.throws(
      () => fillJigEdit(bare, ["logo"], plate, { by: "scan" }),
      /doesn't find the jig/,
    );
    assert.equal(fillJigEdit(bare, ["logo"], plate).by, "stop");
    assert.throws(
      () => fillJigEdit(withJig, ["logo"], 0, { by: "scan" }),
      /No scan of the O1's board lies under the plate/,
    );
  });

  it("refuses without a jig and without a design", () => {
    assert.throws(() => fillJigEdit(drawing(), [], 0), /has no jig/);
    assert.throws(
      () => fillJigEdit(drawing(), [], 0, { group: "group-9" }),
      /group-9 is no jig/,
    );
    const made = makeJigEdit(drawing(), blank, 0, { count: 1 });
    const withJig = applyAll(drawing(), made.operations).document;
    assert.deepEqual(
      jigsOf(withJig).map((group) => group.id),
      [made.group],
    );
    assert.throws(() => fillJigEdit(withJig, [], 0), /draws nothing/);
  });
});

describe("a sheet that both machines take", () => {
  it("is as wide as the narrower and as high as the lower", () => {
    assert.deepEqual(sharedSheet(["o1", "x1"]), {
      width: 330,
      height: 320,
      machines: ["o1", "x1"],
    });
    assert.equal(sharedSheet(["o1-small", "x1"]).height, 122);
    assert.equal(sharedSheet(["o1", "c1"]).width, 304.8);
    assert.throws(() => sharedSheet([]), /one machine/);
    assert.throws(() => sharedSheet(["x9" as "x1"]), /no machine/);
    assert.equal(
      sheetName(sharedSheet(["o1-small", "c1"])),
      "O1 small board + C1",
    );
  });

  it("is that of the drawing's machines", () => {
    assert.deepEqual(drawingSheet(drawing()).machines, ["o1", "x1"]);
    const small = applyAll(drawing(), [
      { type: "set-plates", plates: 3, machines: ["", "o1-small", "c1"] },
    ]).document;
    // A drawing on the X1 cuts on the X1 even with a plate of the C1.
    assert.deepEqual(drawingSheet(small).machines, ["o1-small", "x1"]);
    const cutter = applyAll(drawing(), [
      {
        type: "set-artboard",
        artboard: { width: 330, height: 420, machine: "o1" },
      },
      { type: "set-plates", plates: 2, machines: ["", "c1"] },
    ]).document;
    assert.deepEqual(drawingSheet(cutter).machines, ["o1", "c1"]);
  });

  it("is marked at its corners once, by lines that nothing nests around", () => {
    const sheet = sharedSheet(["o1", "x1"]);
    const marks = sheetMarksEdit(drawing(), sheet, 0);
    assert.equal(marks.operations.length, 5);
    const after = applyAll(drawing(), marks.operations).document;
    const group = after.groups?.[marks.group as string];
    assert.equal(group?.name, "Sheet 330 × 320 · O1 + X1");
    assert.deepEqual(sheetMarksEdit(after, sheet, 0).operations, []);
    const locked = applyAll(drawing(), [
      { type: "update-layer", id: "layer-1", patch: { locked: true } },
      { type: "update-layer", id: "engrave", patch: { locked: true } },
    ] as Operation[]).document;
    assert.equal(sheetMarksEdit(locked, sheet, 0).group, null);
  });
});

describe("the series with designs of several objects", () => {
  it("groups each copy of a design of two objects on the blanks", () => {
    const board = scanned(
      drawing([rectOf("logo", 20, 20, 10, 10), rectOf("dot", 35, 20, 4, 4)]),
      [keychain(20, 20), keychain(100, 20)],
    );
    const edit = onBlanksEdit(board, ["logo", "dot"]);
    const after = applyAll(board, edit.operations).document;
    const names = Object.values(after.groups ?? {})
      .map((group) => group.name)
      .sort();
    assert.deepEqual(names, ["Blank 1", "Blank 2"]);
  });

  it("gives a part its two prints, each the part it lies on, and finds parts that touch", () => {
    // Two plates cut on the X1, the small one lying inside the hole of the large one.
    const nested = drawing([
      pathOf(
        "frame",
        [rectangle(20, 20, 60, 60), rectangle(30, 30, 40, 40).reverse()],
        "cut",
      ),
      pathOf("inner", [rectangle(35, 35, 30, 30)], "cut"),
      rectOf("inner print", 45, 45, 4, 4),
      rectOf("frame print", 22, 22, 4, 4),
      rectOf("frame print 2", 70, 72, 4, 4),
    ]);
    const parts = designParts(nested, 0);
    assert.deepEqual(
      parts.map((part) => [...part.prints].sort()),
      [["frame print", "frame print 2"], ["inner print"]],
    );
    // A bar and a slab cut on the X1, touching on the board by a corner.
    const design = drawing([
      pathOf("bar", [rectangle(20, 20, 30, 20)], "cut"),
      pathOf("slab", [rectangle(100, 20, 30, 40)], "cut"),
      rectOf("bar print", 25, 25, 4, 4),
      rectOf("bar print 2", 40, 25, 4, 4),
      rectOf("slab print", 105, 25, 4, 4),
    ]);
    const touching: Point[] = [
      [100, 100],
      [130, 100],
      [130, 115],
      [159, 115],
      [159, 155],
      [129, 155],
      [129, 120],
      [100, 120],
    ];
    const board = scanned(design, [[touching]]);
    const edit = ontoPartsEdit(board);
    assert.equal(edit.parts, 2);
    assert.deepEqual(edit.touching, [1, 2]);
    assert.equal(edit.printed, 2);
    const after = applyAll(board, edit.operations).document;
    assert.ok(
      Object.values(after.groups ?? {}).some(
        (group) => group.name === "Print on part 1",
      ),
    );
  });

  it("fills a jig of one pocket, a design of two objects, the design on the board already", () => {
    const base = drawing([
      rectOf("logo", 400, 100, 10, 10),
      rectOf("dot", 415, 100, 4, 4),
    ]);
    const made = makeJigEdit(base, rectangle(0, 0, 30, 50), 0, { count: 1 });
    const withJig = applyAll(base, made.operations).document;
    const filled = fillJigEdit(withJig, ["logo", "dot"], 0);
    assert.equal(filled.label, "Print into the jig's pocket");
    const after = applyAll(withJig, filled.operations).document;
    assert.ok(
      Object.values(after.groups ?? {}).some(
        (group) => group.name === "Pocket 1",
      ),
    );
    // Filled again, with a sticker of its own on the board: the helpers come once.
    const onBoard = applyAll(after, [
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: rectOf(
          "sticker",
          plateLeft(after, filled.plate) + 300,
          300,
          10,
          10,
        ),
      },
    ]).document;
    const again = fillJigEdit(onBoard, ["logo"], filled.plate);
    assert.equal(again.pockets, 1);
    assert.ok(
      again.operations.every(
        (operation) =>
          operation.type !== "add-group" || operation.group.name !== ON_BOARD,
      ),
    );
  });

  it("shows the jig where a scan finds it from then on, its helpers of before gone and never printed", () => {
    // A helper of the user's own, in no group, which stays as it is.
    const rule: DrawObject = {
      ...rectOf("rule", 500, 200, 5, 5),
      helper: true,
    };
    const base = drawing([rectOf("logo", 400, 100, 10, 10), rule]);
    const made = makeJigEdit(base, rectangle(0, 0, 30, 50), 0, { count: 2 });
    const withJig = applyAll(base, made.operations).document;
    const jig = withJig.groups?.[made.group]?.jig;
    assert.ok(jig);
    const board = scanned(withJig, [
      laid([jigOutline(jig.width, jig.height)], 90, false, 200, 100),
    ]);
    const plate = boardScanned(board)?.plate as number;
    const helpersOf = (document: Document) =>
      Object.values(document.objects)
        .filter((object) => object.helper && object.id !== "rule")
        .map((object) => {
          const box = boxOf(object);
          return [object.name, Math.round(box?.width ?? 0)];
        });
    const byStop = fillJigEdit(board, ["logo"], plate, { by: "stop" });
    const first = applyAll(board, byStop.operations).document;
    assert.deepEqual(helpersOf(first), [
      [ON_BOARD, Math.round(jig.width)],
      ["Blank 1", 30],
      ["Blank 2", 30],
    ]);
    // Found lying across: its outline and its blanks lie across too, once each. The
    // selection of all on the board holds helpers, which are no part of the design.
    const byScan = fillJigEdit(
      first,
      [
        "logo",
        ...Object.keys(first.objects).filter((id) => first.objects[id]?.helper),
      ],
      plate,
    );
    assert.equal(byScan.by, "scan");
    assert.equal(byScan.smaller, 0);
    assert.ok(byScan.copies.every((copy) => copy.length === 1));
    // What the user put beside them, on another plate even, stays in their group.
    const [helper] = Object.values(first.objects).filter(
      (object) => object.helper && object.group,
    );
    const joined = applyAll(first, [
      {
        type: "update-object",
        id: "logo",
        patch: { group: helper?.group as string },
      },
    ]).document;
    const beside = applyAll(
      joined,
      fillJigEdit(joined, ["logo"], plate).operations,
    ).document;
    assert.equal(beside.objects.logo?.group, helper?.group);
    assert.equal(helpersOf(beside).length, 3);
    const second = applyAll(first, byScan.operations).document;
    assert.equal(second.objects.rule, first.objects.rule);
    assert.deepEqual(helpersOf(second), [
      [ON_BOARD, Math.round(jig.height)],
      ["Blank 1", 50],
      ["Blank 2", 50],
    ]);
    assert.equal(
      Object.values(second.groups ?? {}).filter(
        (group) => group.name === ON_BOARD,
      ).length,
      1,
    );
  });

  it("finds the jig on a scan that shows two, the closer one", () => {
    const base = drawing([rectOf("logo", 400, 100, 10, 10)]);
    const made = makeJigEdit(base, rectangle(0, 0, 30, 50), 0, {
      count: 2,
      stop: false,
    });
    const withJig = applyAll(base, made.operations).document;
    const jig = withJig.groups?.[made.group]?.jig;
    assert.ok(jig);
    const board = scanned(withJig, [
      // Another jig, a mm wider than this one.
      laid([jigOutline(jig.width + 1, jig.height)], 0, false, 20, 20),
      laid([jigOutline(jig.width, jig.height)], 0, false, 20, 200),
      // A board as large, which is no jig.
      [circle(220, 320, 50)],
    ]);
    const plate = boardScanned(board)?.plate as number;
    const filled = fillJigEdit(board, ["logo"], plate);
    assert.equal(filled.by, "scan");
    const after = applyAll(board, filled.operations).document;
    const [x, y] = jig.pockets[0] as [number, number];
    assert.ok(
      apart(middle(after, filled.copies[0]?.[0] as string), [
        plateLeft(board, plate) + 20 + x,
        200 + y,
      ]) < 0.5,
    );
  });
});
