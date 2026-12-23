import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { plateDeviceEdit } from "../src/renderer/laser-sheet.ts";
import { canvasSvg, lookSvg, plateFrame } from "../src/renderer/phone/view.ts";
import { plateBarHtml } from "../src/renderer/plate-bar.ts";
import {
  type Bed,
  type BedPhoto,
  bedOnPlate,
} from "../src/shared/document/bed.ts";
import { boxOf, checkDocument } from "../src/shared/document/check.ts";
import { packProject, unpackProject } from "../src/shared/document/file.ts";
import {
  backAt,
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  MAX_PLATES,
  ownPlateMachine,
  plateArtboard,
  plateBacksProblem,
  plateCorner,
  plateCornerOf,
  plateMachinesProblem,
  plateSlot,
} from "../src/shared/document/model.ts";
import { nestEdit } from "../src/shared/document/nest.ts";
import {
  apply,
  applyAll,
  type Operation,
} from "../src/shared/document/operations.ts";
import {
  plateAt,
  plateDocument,
  plateLeft,
  plateMachineEdit,
  plateNestEdit,
  plateObjects,
  plateSummaries,
  platesOf,
  plateTop,
  removePlateEdit,
} from "../src/shared/document/plates.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { phoneCanvas } from "../src/shared/phone.ts";

/** A square of a side at a place, on the layer's process. */
function square(id: Id, x: number, y: number, side: number): DrawObject {
  return {
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
    width: side,
    height: side,
    cornerRadius: 0,
  } as DrawObject;
}

/** A drawing on the X1 with squares on a layer that cuts, and as many plates as asked. */
function drawing(
  squares: DrawObject[],
  plates = 1,
  more: Operation[] = [],
): Document {
  const welcome = welcomeDocument();
  const layer = welcome.layers[0]?.id as string;
  return applyAll(welcome, [
    {
      type: "set-artboard",
      artboard: { width: 615, height: 320, machine: "x1" },
    },
    ...Object.keys(welcome.objects).map(
      (id) => ({ type: "remove-object", id }) as Operation,
    ),
    { type: "update-layer", id: layer, patch: { process: "cut" } },
    ...squares.map(
      (object, index) =>
        ({ type: "add-object", layer, index, object }) as Operation,
    ),
    ...(plates > 1 ? [{ type: "set-plates", plates } as Operation] : []),
    ...more,
  ]).document;
}

/** Where the second plate of the X1 begins. */
/** A photo of the bed from a camera of the X1, the C1's scanner or the O1's board. */
function photoOf(camera: BedPhoto["camera"]): BedPhoto {
  return {
    src: "data:image/png;base64,AAAA",
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    taken: "2026-12-14T10:00:00.000Z",
    camera,
    thickness: 0,
  };
}

const X1 = plateCorner({ width: 615, height: 320 }, 1)[0];

describe("the machines of the plates", () => {
  it('are a list of x1, c1, o1, o1-small or "", the first always ""', () => {
    assert.equal(plateMachinesProblem([]), null);
    assert.equal(
      plateMachinesProblem(["", "o1", "c1", "", "x1", "o1-small"]),
      null,
    );
    for (const wrong of [
      "o1",
      ["o1"],
      ["", "o1-rotary"],
      ["", 3],
      Array.from({ length: MAX_PLATES + 1 }, () => ""),
    ]) {
      assert.match(plateMachinesProblem(wrong) ?? "", /the first always ""/);
    }
  });

  it("give a plate the working area of its machine, and the first the artboard", () => {
    const two = drawing([], 3, [
      { type: "set-plates", plates: 3, machines: ["", "o1"] },
    ]);
    assert.deepEqual(two.plateMachines, ["", "o1"]);
    assert.equal(ownPlateMachine(two, 0), "");
    assert.equal(ownPlateMachine(two, 1), "o1");
    assert.equal(ownPlateMachine(two, 2), "");
    assert.deepEqual(plateArtboard(two, 1), {
      width: 330,
      height: 420,
      machine: "o1",
    });
    assert.equal(plateArtboard(two, 0), two.artboard);
    assert.equal(plateArtboard(two, 2), two.artboard);
    // Each place is as large as the largest plate, the O1's 420 mm high.
    assert.deepEqual(plateSlot(two), { width: 615, height: 420 });
    assert.equal(plateSlot(two), plateSlot(two));
    assert.deepEqual(plateCornerOf(two, 1), [X1, 0]);
    assert.equal(plateLeft(two, 2), 2 * X1);
    // A document without machines of its own takes the artboard as its place.
    const plain = drawing([], 2);
    assert.equal(plateSlot(plain), plain.artboard);
    // An object lies on the plate under its middle, the places of the larger size.
    assert.equal(plateAt(two, X1 + 100, 400), 1);
  });

  it("keep only what the plates take, trailing ones dropped, and come back as they were with undo", () => {
    const three = drawing([], 3);
    const set = apply(three, {
      type: "set-plates",
      plates: 2,
      machines: ["", "c1", "o1", ""],
    });
    assert.deepEqual(set.document.plateMachines, ["", "c1"]);
    const back = apply(set.document, set.inverse);
    assert.equal(back.document.plates, 3);
    assert.equal(back.document.plateMachines, undefined);
    const none = apply(set.document, {
      type: "set-plates",
      plates: 2,
      machines: ["", ""],
    });
    assert.equal(none.document.plateMachines, undefined);
    assert.throws(
      () => apply(three, { type: "set-plates", plates: 3, machines: ["o1"] }),
      DocumentError,
    );
  });

  it("are saved with the project, and wrong ones are dropped as it opens", () => {
    const made = drawing([square("a", 10, 10, 20)], 2, [
      { type: "set-plates", plates: 2, machines: ["", "o1-small"] },
    ]);
    const opened = unpackProject(packProject(made, "test"));
    assert.deepEqual(opened.plateMachines, ["", "o1-small"]);
    const raw = JSON.parse(JSON.stringify(made));
    raw.plateMachines = ["x1"];
    raw.plateBacks = [{ plate: 0 }];
    const kept = unpackProject(packProject(raw as Document, "test"));
    assert.equal(kept.plateMachines, undefined);
    assert.equal(kept.plateBacks, undefined);
    // Backs that are right open with the project.
    const sided = JSON.parse(JSON.stringify(made));
    sided.plateBacks = [{ plate: 1, flip: "sideways", align: "frame" }];
    assert.deepEqual(
      unpackProject(packProject(sided as Document, "test")).plateBacks,
      [{ plate: 1, flip: "sideways", align: "frame" }],
    );
  });
});

describe("making a plate on another machine", () => {
  it("moves every plate with what lies on it into the new size of the places", () => {
    const made = drawing(
      [
        square("one", 10, 10, 20),
        square("two", X1 + 10, 10, 20),
        square("three", 2 * X1 + 30, 30, 20),
      ],
      3,
    );
    const edit = plateMachineEdit(made, 1, "o1") as {
      label: string;
      operations: readonly Operation[];
    };
    assert.equal(edit.label, "Make plate 2 on the xTool O1");
    const after = applyAll(made, edit.operations).document;
    assert.deepEqual(after.plateMachines, ["", "o1"]);
    // The places stay as wide, the plates keep where their parts lie on them.
    assert.deepEqual(plateObjects(after, 1), ["two"]);
    assert.deepEqual(plateObjects(after, 2), ["three"]);
    // The C1 makes them no larger than the X1: none moves.
    const c1 = plateMachineEdit(made, 2, "c1") as {
      operations: readonly Operation[];
    };
    assert.deepEqual(
      c1.operations.map((operation) => operation.type),
      ["set-plates"],
    );
    // A wider place: the O1 under a drawing of paper moves the later plates right.
    const paper = applyAll(made, [
      { type: "set-artboard", artboard: { width: 100, height: 100 } },
    ]).document;
    const wider = plateMachineEdit(paper, 1, "o1") as {
      operations: readonly Operation[];
    };
    const moved = applyAll(paper, wider.operations).document;
    assert.equal(
      plateLeft(moved, 1),
      plateCorner({ width: 330, height: 420 }, 1)[0],
    );
    assert.deepEqual(plateObjects(moved, 2), plateObjects(paper, 2));
  });

  it("takes the artboard's machine or \"\" as the artboard's again, and does nothing where it is so", () => {
    const made = drawing([], 2, [
      { type: "set-plates", plates: 2, machines: ["", "o1"] },
    ]);
    const again = plateMachineEdit(made, 1, "x1") as {
      operations: readonly Operation[];
      label: string;
    };
    assert.equal(
      applyAll(made, again.operations).document.plateMachines,
      undefined,
    );
    assert.equal(plateMachineEdit(made, 1, "o1"), null);
    const paper = applyAll(made, [
      { type: "set-artboard", artboard: { width: 100, height: 100 } },
    ]).document;
    const like = plateMachineEdit(paper, 1, "") as { label: string };
    assert.equal(like.label, "Make plate 2 on the artboard's machine");
  });

  it("gives a plate engraved on both sides the artboard's machine again, but not where that is the O1", () => {
    const back: Operation = {
      type: "set-plates",
      plates: 3,
      machines: ["", "c1", "c1"],
      backs: [{ plate: 2, flip: "sideways", align: "jig" }],
    };
    const made = drawing([], 3, [back]);
    const again = plateMachineEdit(made, 1, "") as {
      operations: readonly Operation[];
    };
    assert.equal(
      applyAll(made, again.operations).document.plateMachines,
      undefined,
    );
    const printed = applyAll(made, [
      {
        type: "set-artboard",
        artboard: { width: 330, height: 420, machine: "o1" },
      },
    ]).document;
    assert.throws(
      () => plateMachineEdit(printed, 1, ""),
      /engraved on both sides, which the O1 doesn't do/,
    );
  });

  it("refuses the first plate, a plate that isn't, another machine, and a back", () => {
    const made = drawing([], 3, [
      {
        type: "set-plates",
        plates: 3,
        backs: [{ plate: 2, flip: "sideways", align: "jig" }],
      },
    ]);
    assert.throws(() => plateMachineEdit(made, 0, "o1"), /set_artboard/);
    assert.throws(() => plateMachineEdit(made, 3, "o1"), /no plate 4/);
    assert.throws(() => plateMachineEdit(made, 1.5, "o1"), /no plate/);
    assert.throws(() => plateMachineEdit(made, 1, "o1-rotary"), /none of them/);
    assert.throws(() => plateMachineEdit(made, 2, "c1"), /back of plate 2/);
    // The front of a back can't go onto the O1, which turns nothing over.
    assert.throws(() => plateMachineEdit(made, 1, "o1"), /both sides/);
    assert.ok(plateMachineEdit(made, 1, "c1"));
  });

  it("takes the photo of the bed away where it came from another device", () => {
    const bed: Bed = { photo: photoOf("far"), shown: true, kept: true };
    const made = drawing([], 2, [{ type: "set-bed", bed: bedOnPlate(bed, 1) }]);
    const o1 = plateMachineEdit(made, 1, "o1") as {
      operations: readonly Operation[];
    };
    assert.ok(
      o1.operations.some(
        (operation) => operation.type === "set-bed" && operation.bed === null,
      ),
    );
    const c1 = plateMachineEdit(made, 1, "c1") as {
      operations: readonly Operation[];
    };
    assert.ok(c1.operations.some((operation) => operation.type === "set-bed"));
    // A scan of the C1 stays under a plate of the C1, a board of the O1 under one of the O1.
    for (const [camera, machine] of [
      ["scan", "c1"],
      ["board", "o1"],
    ] as const) {
      const lying = drawing([], 2, [
        {
          type: "set-bed",
          bed: bedOnPlate(
            { photo: photoOf(camera), shown: true, kept: true },
            1,
          ),
        },
      ]);
      const edit = plateMachineEdit(lying, 1, machine) as {
        operations: readonly Operation[];
      };
      assert.ok(
        !edit.operations.some((operation) => operation.type === "set-bed"),
      );
    }
    // Back on the artboard's X1, a photo of the X1's camera stays.
    const printed = drawing([], 2, [
      { type: "set-plates", plates: 2, machines: ["", "o1"] },
      { type: "set-bed", bed: bedOnPlate(bed, 1) },
    ]);
    const again = plateMachineEdit(printed, 1, "") as {
      operations: readonly Operation[];
    };
    assert.ok(
      !again.operations.some((operation) => operation.type === "set-bed"),
    );
    // Under another plate, the photo stays.
    const other = plateMachineEdit(
      drawing([], 3, [{ type: "set-bed", bed: bedOnPlate(bed, 2) }]),
      1,
      "o1",
    ) as { operations: readonly Operation[] };
    assert.ok(
      !other.operations.some((operation) => operation.type === "set-bed"),
    );
  });

  it("makes the job, the check, the nesting and the summary of the plate go by its machine", () => {
    const made = drawing(
      [square("x1", 10, 10, 20), square("big", X1 + 2, 2, 325)],
      2,
      [{ type: "set-plates", plates: 2, machines: ["", "o1"] }],
    );
    // The square of 325 mm fits the O1's 330 × 420 mm, not the X1's 320 mm high.
    const job = plateDocument(made, 1);
    assert.deepEqual(job.artboard, { width: 330, height: 420, machine: "o1" });
    assert.equal(job.plateMachines, undefined);
    // The O1 cuts nothing: the X1 cuts the square out of its plate after the print, and
    // the square's 325 mm fit the X1's 320 mm no way round, which the check says, of the X1.
    const findings = checkDocument(made);
    assert.deepEqual(
      findings
        .filter((each) => each.ids.includes("big"))
        .map((each) => [each.kind, each.machine]),
      [["too-large", "xTool X1"]],
    );
    // A text whose letters aren't drawn yet has no box, and lies on the first plate.
    const bare = applyAll(made, [
      {
        type: "add-object",
        layer: made.layers[0]?.id as string,
        index: 2,
        object: {
          id: "bare",
          kind: "text",
          name: "bare",
          transform: [1, 0, 0, 1, X1 + 50, 50],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          text: "A",
          fontFamily: "Inter",
          fontSize: 8,
        } as unknown as DrawObject,
      },
    ]).document;
    assert.ok(
      !checkDocument(bare).some(
        (each) => each.kind === "not-offered" && each.ids.includes("bare"),
      ),
    );
    const summaries = plateSummaries(made);
    assert.equal(summaries[0]?.machine, "x1");
    assert.equal(summaries[1]?.machine, "o1");
    // Nesting takes the O1's area for its plate.
    const seen: { width: number; height: number }[] = [];
    const nested = plateNestEdit(made, [["big"]], (view, ids) => {
      seen.push(view.artboard);
      return nestEdit(view, ids, (object) => boxOf(object), 2, false, false);
    });
    assert.ok(nested);
    assert.ok(
      seen.some((size) => size.height === 420),
      JSON.stringify(seen),
    );
  });

  it("goes with its plate where a plate before it is removed", () => {
    const made = drawing([square("c", 2 * X1 + 10, 10, 20)], 3, [
      { type: "set-plates", plates: 3, machines: ["", "", "c1"] },
    ]);
    const edit = removePlateEdit(made, 1) as {
      operations: readonly Operation[];
    };
    const after = applyAll(made, edit.operations).document;
    assert.equal(platesOf(after), 2);
    assert.deepEqual(after.plateMachines, ["", "c1"]);
    assert.deepEqual(plateObjects(after, 1), ["c"]);
  });
});

describe("the window and the phone with plates on other machines", () => {
  it("say the machine of each plate in the bar where they differ", () => {
    const made = drawing([square("a", 10, 10, 20)], 3, [
      { type: "set-plates", plates: 3, machines: ["", "o1", "c1"] },
    ]);
    const html = plateBarHtml(plateSummaries(made), 0, "de");
    assert.match(html, /· X1</);
    assert.match(html, /· C1</);
    assert.match(html, /O1/);
    // A plate of two sides says which side it is.
    const sided = drawing([square("a", 10, 10, 20)], 2, [
      {
        type: "set-plates",
        plates: 2,
        backs: [{ plate: 1, flip: "sideways", align: "jig" }],
      },
    ]);
    const sidedHtml = plateBarHtml(plateSummaries(sided), 0, "en");
    assert.match(sidedHtml, /· front</);
    assert.match(sidedHtml, /· back</);
    // One machine for all: none named.
    const same = plateBarHtml(plateSummaries(drawing([], 2)), 0, "en");
    assert.doesNotMatch(same, /X1/);
  });

  it("sets the plate shown up for a device from the sheet of the devices", () => {
    const made = drawing([], 3, [
      {
        type: "set-plates",
        plates: 3,
        backs: [{ plate: 2, flip: "sideways", align: "jig" }],
      },
    ]);
    // The first plate, the whole drawing.
    const first = plateDeviceEdit(made, 0, "c1") as {
      operations: readonly Operation[];
    };
    assert.equal(first.operations[0]?.type, "set-artboard");
    // The back of plate 2 sets up its front.
    const back = plateDeviceEdit(made, 2, "c1") as {
      operations: readonly Operation[];
    };
    assert.deepEqual(applyAll(made, back.operations).document.plateMachines, [
      "",
      "c1",
    ]);
    // The O1 engraves no plate of two sides; on another plate it keeps its board.
    assert.equal(plateDeviceEdit(made, 1, "o1"), null);
    const small = drawing([], 2, [
      { type: "set-plates", plates: 2, machines: ["", "o1-small"] },
    ]);
    assert.equal(plateDeviceEdit(small, 1, "o1"), null);
  });

  it("draws each plate on the phone at its own size in the places of the largest", () => {
    const made = drawing([], 2, [
      { type: "set-plates", plates: 2, machines: ["", "c1"] },
    ]);
    const canvas = phoneCanvas(made);
    assert.equal(canvas.width, 615);
    assert.deepEqual(canvas.sizes, [
      { width: 615, height: 320 },
      { width: 304.8, height: 304.8 },
    ]);
    assert.match(canvasSvg(canvas), /width="304.8" height="304.8"/);
    assert.deepEqual(plateFrame(canvas, 1), {
      x: X1,
      y: 0,
      width: 304.8,
      height: 304.8,
    });
    assert.match(lookSvg(canvas, 1), /width="615" height="320"/);
    const plain = phoneCanvas(drawing([], 2));
    assert.equal(plain.sizes, undefined);
    assert.deepEqual(plateFrame(plain, 1), {
      x: X1,
      y: 0,
      width: 615,
      height: 320,
    });
  });
});

describe("the backs of the plates as the document keeps them", () => {
  it("are plates after their fronts, each turning and found in one of the ways", () => {
    assert.equal(plateBacksProblem([]), null);
    assert.equal(
      plateBacksProblem([
        { plate: 1, flip: "sideways", align: "jig" },
        {
          plate: 3,
          flip: "upside-down",
          align: "frame",
          blank: { x: 0, y: 0, width: 10, height: 10 },
          margin: 0,
        },
      ]),
      null,
    );
    const wrong: [unknown, RegExp][] = [
      ["1", /at most/],
      [Array.from({ length: MAX_PLATES + 1 }, () => ({})), /at most/],
      [[null], /counted from 0/],
      [[{ plate: 0, flip: "sideways", align: "jig" }], /counted from 0/],
      [
        [{ plate: MAX_PLATES, flip: "sideways", align: "jig" }],
        /counted from 0/,
      ],
      [[{ plate: 1.5, flip: "sideways", align: "jig" }], /counted from 0/],
      [
        [
          { plate: 1, flip: "sideways", align: "jig" },
          { plate: 1, flip: "sideways", align: "jig" },
        ],
        /counted from 0/,
      ],
      [
        [
          { plate: 2, flip: "sideways", align: "jig" },
          { plate: 1, flip: "sideways", align: "jig" },
        ],
        /counted from 0/,
      ],
      [
        [
          { plate: 1, flip: "sideways", align: "jig" },
          { plate: 2, flip: "sideways", align: "jig" },
        ],
        /counted from 0/,
      ],
      [[{ plate: 1, flip: "over", align: "jig" }], /turns/],
      [[{ plate: 1, flip: "sideways", align: "glue" }], /turns/],
      [[{ plate: 1, flip: "sideways", align: "jig", blank: 3 }], /x, y, width/],
      [
        [
          {
            plate: 1,
            flip: "sideways",
            align: "jig",
            blank: { x: 0, y: 0, width: 0, height: 10 },
          },
        ],
        /x, y, width/,
      ],
      [
        [
          {
            plate: 1,
            flip: "sideways",
            align: "jig",
            blank: { x: Number.NaN, y: 0, width: 1, height: 10 },
          },
        ],
        /x, y, width/,
      ],
      [[{ plate: 1, flip: "sideways", align: "jig", margin: -1 }], /margin/],
      [[{ plate: 1, flip: "sideways", align: "jig", margin: 51 }], /margin/],
      [[{ plate: 1, flip: "sideways", align: "jig", margin: "5" }], /margin/],
    ];
    for (const [backs, problem] of wrong) {
      assert.match(
        plateBacksProblem(backs) ?? "",
        problem,
        JSON.stringify(backs),
      );
    }
  });

  it("follow the plates that the drawing takes, a back's own machine the front's", () => {
    const made = drawing([], 3);
    const set = apply(made, {
      type: "set-plates",
      plates: 3,
      machines: ["", "c1", "o1"],
      backs: [
        { plate: 2, flip: "sideways", align: "frame" },
        { plate: 4, flip: "sideways", align: "frame" },
      ],
    });
    assert.deepEqual(set.document.plateBacks, [
      { plate: 2, flip: "sideways", align: "frame" },
    ]);
    // The back takes its front's machine, which it follows.
    assert.deepEqual(set.document.plateMachines, ["", "c1"]);
    assert.equal(backAt(set.document, 2)?.align, "frame");
    assert.equal(ownPlateMachine(set.document, 2), "c1");
    assert.deepEqual(
      plateArtboard(set.document, 2),
      plateArtboard(set.document, 1),
    );
    const undone = apply(set.document, set.inverse).document;
    assert.equal(undone.plateBacks, undefined);
    assert.throws(
      () =>
        apply(made, {
          type: "set-plates",
          plates: 3,
          backs: [{ plate: 0 } as never],
        }),
      DocumentError,
    );
    // A second change keeps what was there, and undo brings it back.
    const again = apply(set.document, {
      type: "set-plates",
      plates: 3,
      backs: [],
    });
    assert.equal(again.document.plateBacks, undefined);
    assert.deepEqual(
      apply(again.document, again.inverse).document.plateBacks,
      set.document.plateBacks,
    );
    assert.equal(plateTop(set.document, 2), 0);
  });
});
