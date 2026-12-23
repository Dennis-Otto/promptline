/** A kit drawn for another board: the check that its slots are too wide, and the step that brings them to it. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { reviewPrompt } from "../src/main/review.ts";
import { checkListHtml } from "../src/renderer/check-list.ts";
import { readSlotsSheet, slotsSheetHtml } from "../src/renderer/slots-sheet.ts";
import { boxEdit } from "../src/shared/document/box.ts";
import { checkDocument, type Finding } from "../src/shared/document/check.ts";
import { fixEdit } from "../src/shared/document/check-fix.ts";
import { History } from "../src/shared/document/history.ts";
import { slotFeatures } from "../src/shared/document/keep-slots.ts";
import {
  MECHANISM_DEFAULTS,
  mechanismEdit,
} from "../src/shared/document/mechanism.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Matrix,
  type Path,
  type Rect,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  type Draft,
  parsePath,
  toPathData,
} from "../src/shared/document/path-data.ts";
import {
  bringSlotsEdit,
  slotsToBoardEdit,
  slotWidthOf,
} from "../src/shared/document/slots-to-board.ts";
import { textOf } from "../src/shared/i18n.ts";
import { assembleParts, withAssembled } from "../src/shared/solid/assemble.ts";
import { buildParts } from "../src/shared/solid/build.ts";
import { solidParts } from "../src/shared/solid/parts.ts";
import {
  type SlotBoard,
  slotBoards,
  slotPlay,
} from "../src/shared/solid/slot-play.ts";

const STYLE = { fill: null, stroke: "#e03131", strokeWidth: 0.1 };

function pathOf(
  id: string,
  d: string,
  transform: Matrix = [1, 0, 0, 1, 0, 0],
  more: Partial<Path> = {},
): DrawObject {
  return {
    id,
    kind: "path",
    name: id,
    d,
    transform,
    style: STYLE,
    process: "cut",
    ...more,
  };
}

function rectOf(
  id: string,
  width: number,
  height: number,
  transform: Matrix,
  more: Partial<Rect> = {},
): DrawObject {
  return {
    id,
    kind: "rect",
    name: id,
    width,
    height,
    cornerRadius: 0,
    transform,
    style: STYLE,
    process: "cut",
    ...more,
  };
}

function drawn(...objects: DrawObject[]): Document {
  const document = createDocument({ width: 600, height: 400 });
  const layer = document.layers[0]?.id as string;
  return applyAll(
    document,
    objects.map((object, index) => ({
      type: "add-object" as const,
      layer,
      index,
      object,
    })),
  ).document;
}

/** Two cards that cross, each in a slot as wide as said from its middle, and half as deep. */
function crossed(width: number): Document {
  const [l, r] = [50 - width / 2, 50 + width / 2];
  return drawn(
    pathOf("card-a", `M0 0 H${l} V30 H${r} V0 H100 V60 H0 Z`),
    pathOf(
      "card-b",
      `M0 0 H100 V60 H${r} V30 H${l} V60 H0 Z`,
      [1, 0, 0, 1, 0, 100],
    ),
  );
}

/** A document put together in 3D of boards so thick. */
function assembled(document: Document, thickness: number): Document {
  const done = assembleParts(document, solidParts(document), thickness);
  return { ...document, assembly: withAssembled(undefined, done, thickness) };
}

const loose = (document: Document): Finding[] =>
  checkDocument(document).filter((each) => each.kind === "slot-loose");
const slotsOfPath = (document: Document, id: string, thickness: number) =>
  slotFeatures((document.objects[id] as Path).d, thickness).map(
    ({ width }) => width,
  );

describe("the slots of an assembled kit", () => {
  it("are named where they are more than half a mm wider than the board in them", () => {
    assert.deepEqual(loose(assembled(crossed(3.4), 3)), []);
    const [finding, ...others] = loose(assembled(crossed(3.7), 3));
    assert.deepEqual(others, []);
    assert.deepEqual(
      [finding?.size, finding?.slots, finding?.places.length],
      [0.7, { from: 3.7, to: 3 }, 2],
    );
    assert.deepEqual([...(finding?.ids ?? [])].sort(), ["card-a", "card-b"]);
  });

  it("come to the board with the button of the finding, in every part", () => {
    const document = assembled(crossed(3.7), 3);
    const [finding] = loose(document) as [Finding];
    const text = textOf("en");
    const html = checkListHtml([finding], document, text);
    assert.match(
      html,
      /2 slots or gaps are 0\.7 mm wider than the board or finger in them: the joint wobbles\./,
    );
    assert.match(html, /data-fix="0">Bring Slots to 3 mm</);
    const fix = fixEdit(document, finding);
    assert.equal(fix?.label, "Bring the slots to 3 mm");
    const after = applyAll(document, fix?.operations ?? []).document;
    assert.deepEqual(slotsOfPath(after, "card-a", 3), [3]);
    assert.deepEqual(slotsOfPath(after, "card-b", 3), [3]);
    assert.deepEqual(loose(after), []);
    // Parts beside the kit keep their slots, and a drawing taken apart has no kit.
    const beside = applyAll(document, [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: pathOf(
          "beside",
          "M0 0 H20 V20 H23.7 V0 H40 V40 H0 Z",
          [1, 0, 0, 1, 300, 0],
        ),
      },
    ]).document;
    assert.deepEqual(
      fixEdit(beside, finding)?.operations.map(
        (operation) => operation.type === "update-object" && operation.id,
      ),
      fix?.operations.map(
        (operation) => operation.type === "update-object" && operation.id,
      ),
    );
    const { assembly: _assembly, ...apart } = document;
    assert.equal(fixEdit(apart, finding), null);
    // Locked, they have no button.
    const locked = applyAll(document, [
      { type: "update-object", id: "card-a", patch: { locked: true } },
      { type: "update-object", id: "card-b", patch: { locked: true } },
    ]).document;
    assert.equal(fixEdit(locked, finding), null);
  });

  it("come to a thicker board with the same button", () => {
    const document = assembled(crossed(2.4), 3);
    const tight = checkDocument(document).find(
      (each) => each.kind === "pin-tight",
    ) as Finding;
    assert.deepEqual(tight.slots, { from: 2.4, to: 3 });
    const after = applyAll(
      document,
      fixEdit(document, tight)?.operations ?? [],
    ).document;
    assert.deepEqual(slotsOfPath(after, "card-a", 3), [3]);
    // A hole that a pin is too large for has no board to go by.
    const { slots: _slots, ...round } = tight;
    assert.equal(fixEdit(document, round), null);
  });

  it("are measured with the fingers of an edge in their gaps", () => {
    let document = createDocument({ width: 600, height: 400 });
    document = applyAll(
      document,
      boxEdit(
        document,
        { width: 80, depth: 60, height: 40, thickness: 3 },
        { x: 0, y: 0, layer: "layer-1" },
      ).operations,
    ).document;
    document = assembled(document, 3);
    const boards = slotBoards(
      buildParts(solidParts(document), document.assembly, 3),
      3,
    );
    assert.ok(
      boards.length > 0 &&
        boards.every(
          (each) =>
            each.kind === "finger" &&
            Math.abs(each.width - each.takes) < 0.1 &&
            each.reach === 0,
        ),
    );
    // One side of the first gap moved: wider than its finger, then narrower.
    const [gap] = boards as [SlotBoard];
    const { object } = gap.part.part.sources[0] as { object: string };
    const moved = (by: number): Document => {
      const path = document.objects[object] as Path;
      const parts = parsePath(path.d) as Draft[];
      const [dx, dy] = [path.transform[4], path.transform[5]];
      const side = gap.at[0] + gap.width / 2;
      return {
        ...document,
        objects: {
          ...document.objects,
          [object]: {
            ...path,
            d: toPathData(
              parts.map((part) => ({
                ...part,
                anchors: part.anchors.map((anchor) =>
                  Math.abs(anchor.at[0] + dx - side) < 0.01 &&
                  Math.abs(anchor.at[1] + dy - gap.at[1]) < 2
                    ? { at: [anchor.at[0] + by, anchor.at[1]] as const }
                    : anchor,
                ),
              })),
            ),
          },
        },
      };
    };
    const [wide] = loose(moved(0.8));
    assert.deepEqual(
      [wide?.size, wide?.places.length, "slots" in (wide ?? {})],
      [0.8, 2, false],
    );
    // A gap between fingers has no board to bring it to: no button.
    assert.equal(fixEdit(document, wide as Finding), null);
    const narrow = checkDocument(moved(-0.6)).filter(
      (each) => each.kind === "pin-tight",
    );
    assert.deepEqual([narrow[0]?.size, narrow.length], [0.6, 1]);
  });

  it("count only where a part stands in them as a joint", () => {
    // The cards where they lay with slots of 3 mm, their slots now a window of 4.85 mm.
    const { assembly } = assembled(crossed(3), 3);
    const wide = crossed(4.85);
    const boards = (document: Document) =>
      slotBoards(buildParts(solidParts(document), assembly, 3), 3);
    assert.equal(boards(crossed(4)).length, 2);
    assert.deepEqual(boards(wide), []);
    // A plain board along the edge of a box runs on past the gaps: no finger of theirs.
    const empty = createDocument({ width: 600, height: 400 });
    const box = applyAll(
      empty,
      boxEdit(
        empty,
        { width: 80, depth: 60, height: 40, thickness: 3 },
        { x: 0, y: 0, layer: "layer-1" },
      ).operations,
    ).document;
    const placed = assembled(box, 3);
    const parts = solidParts(placed);
    const front = parts.find((part) =>
      part.name.endsWith("front"),
    ) as (typeof parts)[number];
    const { object } = front.sources[0] as { object: string };
    const { width, height } = front.box as { width: number; height: number };
    const plain: Document = {
      ...placed,
      objects: {
        ...placed.objects,
        [object]: {
          ...(placed.objects[object] as Path),
          d: `M0 0 H${width} V${height} H0 Z`,
        },
      },
    };
    const inFront = (document: Document) =>
      slotBoards(
        buildParts(solidParts(document), document.assembly, 3),
        3,
      ).filter((each) => each.board.part.id === front.id);
    assert.ok(inFront(placed).length > 0);
    assert.deepEqual(inFront(plain), []);
  });

  it("have play only beyond that of a fit", () => {
    assert.equal(slotPlay({ width: 3.5, takes: 3 }), 0);
    assert.ok(Math.abs(slotPlay({ width: 3.6, takes: 3 }) - 0.6) < 1e-9);
  });
});

/** A base with a slot as a rectangle of its own, a plate with a tab of 4 mm, and one with a mortise in its path. */
const kit = () =>
  drawn(
    rectOf("base", 100, 80, [1, 0, 0, 1, 0, 0]),
    // Turned a quarter: its width of 4 mm lies across y.
    rectOf("slot", 4, 30, [0, 1, -1, 0, 60, 20]),
    pathOf(
      "tab",
      "M0 0 L40 0 L40 20 L25 20 L25 24 L15 24 L15 20 L0 20 Z",
      [1, 0, 0, 1, 120, 0],
    ),
    pathOf(
      "mortise",
      "M0 0 L40 0 L40 30 L0 30 Z M15 10 L25 10 L25 14 L15 14 Z",
      [1, 0, 0, 1, 180, 0],
    ),
    pathOf(
      "large",
      "M0 0 L40 0 L40 30 L0 30 Z M15 10 L25 10 L25 14 L15 14 Z",
      [2, 0, 0, 2, 240, 0],
    ),
    pathOf(
      "shut",
      "M0 0 L40 0 L40 30 L0 30 Z M15 10 L25 10 L25 14 L15 14 Z",
      [1, 0, 0, 1, 0, 200],
      { locked: true },
    ),
  );
const ALL = ["base", "slot", "tab", "mortise", "large", "shut", "gone"];

describe("bringing slots to a board", () => {
  it("changes the slots and the tabs of the width drawn, about their middle, and nothing else", () => {
    const plain = kit();
    // A tab that numbers and relations drew, which would draw it back.
    const document: Document = {
      ...plain,
      objects: {
        ...plain.objects,
        tab: {
          ...(plain.objects.tab as Path),
          generator: { type: "dovetail" },
          constraints: [],
        } as unknown as Path,
      },
    };
    const done = slotsToBoardEdit(document, ALL, { from: 4, thickness: 3 });
    assert.deepEqual([done.slots, done.tabs, done.numbers], [2, 1, []]);
    const after = applyAll(document, done.operations).document;
    const slot = after.objects.slot as Rect;
    assert.deepEqual(
      [slot.width, slot.height, slot.transform],
      [3, 30, [0, 1, -1, 0, 60, 20.5]],
    );
    const tab = after.objects.tab as Path;
    assert.deepEqual(
      [tab.d, tab.generator, tab.constraints],
      [
        "M 0 0 L 40 0 L 40 20 L 25 20 L 25 23 L 15 23 L 15 20 L 0 20 Z",
        undefined,
        undefined,
      ],
    );
    assert.equal(
      (after.objects.mortise as Path).d,
      "M 0 0 L 40 0 L 40 30 L 0 30 Z M 15 10.5 L 25 10.5 L 25 13.5 L 15 13.5 Z",
    );
    for (const id of ["base", "large", "shut"]) {
      assert.equal(after.objects[id], document.objects[id], id);
    }
    // With a fit the slots are wider than the board, and the tabs as long as it is thick.
    const fitted = applyAll(
      document,
      slotsToBoardEdit(document, ALL, { from: 4, thickness: 3, fit: 0.1 })
        .operations,
    ).document;
    assert.equal((fitted.objects.slot as Rect).width, 3.1);
    // A slot that lies along x changes its height.
    const flat = drawn(
      rectOf("base", 100, 80, [1, 0, 0, 1, 0, 0]),
      rectOf("slot", 30, 4, [1, 0, 0, 1, 20, 20]),
    );
    const [operation] = slotsToBoardEdit(flat, ["slot"], {
      from: 4,
      thickness: 3,
    }).operations;
    assert.deepEqual(operation, {
      type: "update-object",
      id: "slot",
      patch: { height: 3, transform: [1, 0, 0, 1, 20, 20.5] },
    });
    // One already as wide as the board, drawn otherwise, or a hole as wide as it is long, stays.
    assert.deepEqual(
      slotsToBoardEdit(flat, ["slot"], { from: 4, thickness: 4 }).operations,
      [],
    );
    assert.deepEqual(
      slotsToBoardEdit(document, ["mortise"], { from: 4, thickness: 4 })
        .operations,
      [],
    );
    assert.deepEqual(
      slotsToBoardEdit(flat, ["slot"], { from: 5, thickness: 3 }).operations,
      [],
    );
    const square = drawn(
      rectOf("base", 100, 80, [1, 0, 0, 1, 0, 0]),
      rectOf("hole", 4, 4, [1, 0, 0, 1, 20, 20]),
    );
    assert.deepEqual(
      slotsToBoardEdit(square, ["hole"], { from: 4, thickness: 3 }).operations,
      [],
    );
    assert.equal(slotWidthOf(square, ["hole"], 3), null);
  });

  it("refuses a width, a thickness and a fit that can't be", () => {
    const document = kit();
    for (const [from, thickness] of [
      [0, 3],
      [4, 0],
      [4, Number.POSITIVE_INFINITY],
    ] as const) {
      assert.throws(
        () => slotsToBoardEdit(document, ALL, { from, thickness }),
        /more than 0 mm/,
      );
    }
    assert.throws(
      () => slotsToBoardEdit(document, ALL, { from: 4, thickness: 3, fit: -3 }),
      /leaves the slots wider/,
    );
  });

  it("measures how wide the slots are, that of the most of them", () => {
    const document = kit();
    assert.equal(slotWidthOf(document, ALL, 3), 4);
    assert.equal(slotWidthOf(document, ["base", "tab"], 3), null);
    // A slot beside many of another width, and of as many the one nearer to the board.
    const mixed = drawn(
      pathOf(
        "a",
        "M0 0 H20 V20 H23 V0 H40 V20 H44 V0 H60 V20 H64 V0 H80 V40 H0 Z",
      ),
      pathOf(
        "b",
        "M0 0 H20 V20 H23 V0 H40 V20 H44 V0 H60 V40 H0 Z",
        [1, 0, 0, 1, 100, 0],
      ),
      rectOf("plate", 60, 60, [1, 0, 0, 1, 200, 0]),
      rectOf("wide", 30, 20, [1, 0, 0, 1, 210, 10]),
    );
    assert.equal(slotWidthOf(mixed, ["a"], 3), 4);
    assert.equal(slotWidthOf(mixed, ["b"], 3), 3);
    assert.equal(slotWidthOf(mixed, ["b"], 3.5), 3);
    assert.equal(slotWidthOf(mixed, ["wide"], 3), null);
  });

  it("scales as before without a width, and does both with a size and a width", () => {
    const document = crossed(4);
    const ids = ["card-a", "card-b"];
    const scaled = bringSlotsEdit(document, ids, { scale: 0.5, thickness: 4 });
    assert.deepEqual([scaled.slots, scaled.numbers], [2, []]);
    const only = bringSlotsEdit(document, ids, { from: 4, thickness: 3 });
    assert.deepEqual([only.slots, only.parts, only.locked], [2, [], []]);
    const both = bringSlotsEdit(document, ids, {
      from: 4,
      thickness: 3,
      scale: 0.5,
      fit: 0.1,
    });
    const after = applyAll(document, both.operations).document;
    assert.deepEqual(slotsOfPath(after, "card-a", 3), [3.1]);
    assert.throws(
      () => bringSlotsEdit(document, ids, { from: 6, thickness: 3 }),
      /None of these has a slot or a tab of about 6 mm/,
    );
  });

  it("leaves a box to its numbers", () => {
    const document = createDocument({ width: 600, height: 400 });
    const made = applyAll(
      document,
      boxEdit(
        document,
        { width: 80, depth: 60, height: 40, thickness: 3 },
        { x: 0, y: 0, layer: "layer-1" },
      ).operations,
    ).document;
    const ids = Object.keys(made.objects);
    assert.equal(slotWidthOf(made, ids, 3), null);
    // So does a kit of a hinge, a latch or a lock.
    const hinge = applyAll(
      document,
      mechanismEdit(
        document,
        { ...MECHANISM_DEFAULTS["pin-hinge"], thickness: 3 },
        { x: 0, y: 0, layer: "layer-1" },
      ).operations,
    ).document;
    assert.equal(slotWidthOf(hinge, Object.keys(hinge.objects), 3), null);
    assert.throws(
      () => bringSlotsEdit(made, ids, { from: 3, thickness: 4 }),
      /A box or a kit draws its slots from its numbers/,
    );
  });
});

describe("the sheet of the slots", () => {
  it("shows how wide the slots are, and asks no size for another board", () => {
    assert.match(
      slotsSheetHtml("de", { thickness: 3, from: 4.1 }),
      /<span>Breite der Schlitze jetzt<\/span><span class="with-unit"><input name="from" value="4,1"/,
    );
    assert.match(
      slotsSheetHtml("en", { thickness: 3, from: null }),
      /name="from" value="" inputmode="decimal" autocomplete="off" placeholder="No slots"/,
    );
    assert.deepEqual(readSlotsSheet({ from: "4", thickness: "3" }), {
      thickness: 3,
      from: 4,
    });
    assert.deepEqual(
      readSlotsSheet({ from: "3", thickness: "3", fit: "0.1" }),
      { thickness: 3, fit: 0.1, from: 3 },
    );
    // Slots as wide as the material keep it with a size, and change nothing without one.
    assert.deepEqual(
      readSlotsSheet({ from: "3", thickness: "3", scale: "50" }),
      { thickness: 3, scale: 0.5 },
    );
    assert.match(
      String(readSlotsSheet({ from: "3", thickness: "3" })),
      /^Give one size/,
    );
    assert.equal(
      readSlotsSheet({ from: "0", thickness: "3" }),
      "Width of the slots now takes a number more than 0.",
    );
    assert.equal(
      readSlotsSheet({ from: "x", thickness: "3" }),
      "Width of the slots now takes a number more than 0.",
    );
  });
});

describe("the tool of the chat", () => {
  it("hears after its turn which slots are loose, and how to bring them", () => {
    const document = assembled(crossed(3.7), 3);
    const said = reviewPrompt(loose(document), document);
    assert.match(
      said,
      /0\.7 mm narrower than the slot, so that the joint wobbles: scale_keeping_slots with from 3\.7 brings/,
    );
    const [{ slots: _slots, ...finger }] = loose(document) as [Finding];
    assert.match(reviewPrompt([finger], document), /the joint wobbles(?!:)/);
  });

  it("brings the slots of a kit to the material with from alone", () => {
    const space: Workspace = {
      history: new History(crossed(4)),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "scale_keeping_slots");
    const done = tool?.run(space, {
      ids: ["card-a", "card-b"],
      from: 4,
      thickness: 3,
    } as never) as { slots: number };
    assert.equal(done.slots, 2);
    assert.deepEqual(slotsOfPath(space.history.document, "card-b", 3), [3]);
    // A box in the call stays and says so.
    let document = crossed(4);
    document = applyAll(
      document,
      boxEdit(
        document,
        { width: 80, depth: 60, height: 40, thickness: 4 },
        { x: 200, y: 200, layer: "layer-1", name: "Box" },
      ).operations,
    ).document;
    const other: Workspace = {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
    };
    const kept = tool?.run(other, {
      ids: ["card-a", "Box"],
      from: 4,
      thickness: 3,
    } as never) as { stayed: string[]; note: string };
    assert.equal(kept.stayed.length, 1);
    assert.match(kept.note, /update_box/);
  });
});
