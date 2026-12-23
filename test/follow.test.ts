import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { boxOf } from "../src/shared/document/check.ts";
import {
  followOperations,
  followPoint,
  followWith,
  nearestSide,
  slideFollow,
  slideOperations,
  turnOf,
} from "../src/shared/document/follow.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  plateTop,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { spreadEdit } from "../src/shared/document/spread.ts";

const base = { style: DEFAULT_STYLE, process: null };

/** A panel of 100 × 60 mm at 10, 20, and a hole of 10 mm far off it. */
function plate(): Document {
  return applyAll(createDocument(), [
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "panel",
        kind: "path",
        name: "Panel",
        transform: [1, 0, 0, 1, 10, 20],
        d: "M0 0 L100 0 L100 60 L0 60 Z",
        ...base,
      } as never,
    },
    {
      type: "add-object",
      layer: "layer-1",
      index: 1,
      object: {
        id: "hole",
        kind: "ellipse",
        name: "Hole",
        transform: [1, 0, 0, 1, 200, 200],
        radiusX: 5,
        radiusY: 5,
        ...base,
      } as never,
    },
  ]).document;
}

const centre = (document: Document, id: string) => {
  const box = boxOf(document.objects[id] as DrawObject);
  assert.ok(box);
  return [box.x + box.width / 2, box.y + box.height / 2];
};

function chat(document: Document) {
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: () => {},
  };
  const tool = TOOLS.find((each) => each.name === "follow_side");
  assert.ok(tool);
  return {
    space,
    call: (args: Record<string, unknown>) => tool.run(space, args as never),
  };
}

describe("an object that follows a side of a path", () => {
  it("goes onto the side at once, and with it in the same step whenever the path changes", () => {
    const { space, call } = chat(plate());
    assert.deepEqual(call({ id: "Hole", path: "Panel", side: 0 }), {
      id: "hole",
      at: [60, 20],
    });
    assert.deepEqual(centre(space.history.document, "hole"), [60, 20]);
    // The panel moves; the hole moves with it, as one step that undo takes back.
    space.history.commit({
      label: "Move",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "panel",
          patch: { transform: [1, 0, 0, 1, 30, 50] },
        },
      ],
    });
    assert.deepEqual(centre(space.history.document, "hole"), [80, 50]);
    assert.equal(space.history.steps.at(-1)?.operations.length, 2);
    space.history.undo();
    assert.deepEqual(centre(space.history.document, "hole"), [60, 20]);
    space.history.redo();
    assert.deepEqual(centre(space.history.document, "hole"), [80, 50]);
    // A side that gets longer takes the hole to its new middle; a quarter in, too.
    call({ id: "hole", path: "panel", side: 1, at: 0.25 });
    assert.deepEqual(centre(space.history.document, "hole"), [130, 65]);
  });

  it("lets go, and then stays where it is", () => {
    const { space, call } = chat(plate());
    // Without a side, the first side, from the first point.
    call({ id: "hole", path: "panel" });
    assert.deepEqual(centre(space.history.document, "hole"), [60, 20]);
    assert.deepEqual(call({ id: "hole" }), { id: "hole", at: null });
    space.history.commit({
      label: "Move",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "panel",
          patch: { transform: [1, 0, 0, 1, 0, 0] },
        },
      ],
    });
    assert.deepEqual(centre(space.history.document, "hole"), [60, 20]);
  });

  it("keeps a distance across the side, inside a path drawn clockwise", () => {
    const { space, call } = chat(plate());
    // The top side runs to the right; 5 mm in is 5 mm down on the screen.
    call({ id: "hole", path: "panel", side: 0, offset: 5 });
    assert.deepEqual(centre(space.history.document, "hole"), [60, 25]);
    assert.equal(space.history.document.objects.hole?.follows?.offset, 5);
    // The right side runs down; inside is to the left, and outside where negative.
    call({ id: "hole", path: "panel", side: 1, offset: -5 });
    assert.deepEqual(centre(space.history.document, "hole"), [115, 50]);
    // None, or 0, keeps the centre on the side.
    call({ id: "hole", path: "panel", side: 1, offset: 0 });
    assert.equal(
      space.history.document.objects.hole?.follows?.offset,
      undefined,
    );
    assert.deepEqual(centre(space.history.document, "hole"), [110, 50]);
    // A side without length has no way across it; the centre stays on its point.
    const flat = applyAll(plate(), [
      {
        type: "update-object",
        id: "panel",
        patch: { d: "M0 0 L0 0 L100 0 Z" },
      },
    ]).document;
    assert.deepEqual(
      followPoint(flat, { id: "panel", side: 0, at: 0.5, offset: 5 }),
      [10, 20],
    );
  });

  it("goes onto any plate, however far from its side, and keeps to it from there", () => {
    const history = new History(
      applyAll(plate(), [
        { type: "set-plates", plates: 30 },
        {
          type: "update-object",
          id: "hole",
          patch: { follows: { id: "panel", side: 0, at: 0.5 } },
        },
      ]).document,
    );
    // The tenth row of plates lies more than three metres below the first.
    const down = plateTop(history.document, 28) + 50;
    assert.ok(down > 3000);
    const move = (id: string, e: number, f: number) =>
      history.commit({
        label: "Move",
        author: { kind: "user" },
        operations: [
          {
            type: "update-object",
            id,
            patch: { transform: [1, 0, 0, 1, e, f] },
          },
        ],
      });
    move("hole", 60, down);
    assert.deepEqual(centre(history.document, "hole"), [60, down]);
    move("panel", 20, 20);
    assert.deepEqual(centre(history.document, "hole"), [70, down]);
  });

  it("names another path and one of its sides, at a share from 0 to 1", () => {
    const { call } = chat(plate());
    for (const wrong of [
      { id: "hole", path: "panel", side: 4 },
      { id: "panel", path: "panel", side: 0 },
      { id: "panel", path: "hole", side: 1 },
    ]) {
      assert.throws(() => call(wrong), /starts no side of another path/);
    }
    for (const follows of [
      { id: "panel", side: 0, at: 2 },
      { id: "hole", side: 0, at: 0.5 },
      { id: "panel", side: -1, at: 0.5 },
      { id: "panel", side: 0, at: 0.5, offset: 10_001 },
      { id: "panel", side: 0, at: 0.5, offset: "5" },
      null,
    ]) {
      assert.throws(
        () =>
          applyAll(plate(), [
            { type: "update-object", id: "hole", patch: { follows } as never },
          ]),
        /The side that the object hole follows is wrong/,
      );
    }
  });

  it("follows one that follows, and a ring of them stops after a few rounds", () => {
    const history = new History(
      applyAll(plate(), [
        {
          type: "add-object",
          layer: "layer-1",
          index: 2,
          object: {
            id: "tab",
            kind: "path",
            name: "Tab",
            transform: [1, 0, 0, 1, 0, 0],
            d: "M0 0 L10 0 L10 10 Z",
            ...base,
          } as never,
        },
      ]).document,
    );
    // The tab follows the panel, and the hole follows the tab.
    history.commit({
      label: "Follow",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "tab",
          patch: { follows: { id: "panel", side: 0, at: 0 } },
        },
        {
          type: "update-object",
          id: "hole",
          patch: { follows: { id: "tab", side: 0, at: 0 } },
        },
      ],
    });
    const tab = history.document.objects.tab as DrawObject;
    assert.deepEqual(centre(history.document, "tab"), [10, 20]);
    assert.deepEqual(
      centre(history.document, "hole"),
      followPoint(history.document, { id: "tab", side: 0, at: 0 }),
    );
    assert.ok(tab);
    // A ring: the panel follows the tab, which follows the panel; it stops all the same.
    history.commit({
      label: "Ring",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "panel",
          patch: { follows: { id: "tab", side: 1, at: 0.5 } },
        },
      ],
    });
    assert.ok(history.steps.at(-1));
    // Where the path is gone, nothing moves.
    assert.equal(followPoint(plate(), { id: "gone", side: 0, at: 0 }), null);
    assert.deepEqual(followOperations(plate()), []);
  });

  it("slides along its side where a step moves it, so that a drag keeps it there", () => {
    const { space, call } = chat(plate());
    call({ id: "hole", path: "panel", side: 0 });
    const move = (id: string, e: number, f: number) =>
      space.history.commit({
        label: "Move",
        author: { kind: "user" },
        operations: [
          {
            type: "update-object",
            id,
            patch: { transform: [1, 0, 0, 1, e, f] },
          },
        ],
      });
    // A quarter along the top side, 6 mm in: it stays there and keeps both.
    move("hole", 35, 26);
    assert.deepEqual(centre(space.history.document, "hole"), [35, 26]);
    assert.deepEqual(space.history.document.objects.hole?.follows, {
      id: "panel",
      side: 0,
      at: 0.25,
      offset: 6,
    });
    // One undo takes the move and the slide back.
    space.history.undo();
    assert.deepEqual(centre(space.history.document, "hole"), [60, 20]);
    assert.equal(space.history.document.objects.hole?.follows?.at, 0.5);
    // Beyond the end of the side, it stops at the end, on the side.
    move("hole", 150, 20);
    assert.deepEqual(centre(space.history.document, "hole"), [110, 20]);
    assert.deepEqual(space.history.document.objects.hole?.follows, {
      id: "panel",
      side: 0,
      at: 1,
    });
    // A step that says what it follows keeps that, wherever it puts it.
    space.history.commit({
      label: "Follow",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "hole",
          patch: {
            transform: [1, 0, 0, 1, 0, 0],
            follows: { id: "panel", side: 0, at: 0.5 },
          },
        },
      ],
    });
    assert.deepEqual(centre(space.history.document, "hole"), [60, 20]);
    // Moved with its path, it keeps its place on the side.
    space.history.commit({
      label: "Move both",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "panel",
          patch: { transform: [1, 0, 0, 1, 20, 20] },
        },
        {
          type: "update-object",
          id: "hole",
          patch: { transform: [1, 0, 0, 1, 70, 20] },
        },
      ],
    });
    assert.deepEqual(space.history.document.objects.hole?.follows, {
      id: "panel",
      side: 0,
      at: 0.5,
    });
    assert.equal(space.history.steps.at(-1)?.operations.length, 2);
  });

  it("slides nothing that is gone, has no box, or whose side is gone", () => {
    const document = plate();
    const follows = { id: "panel", side: 0, at: 0.5 };
    const moved = [
      {
        type: "update-object" as const,
        id: "hole",
        patch: { transform: [1, 0, 0, 1, 0, 0] as const },
      },
    ];
    // Removed in the same step.
    assert.deepEqual(
      slideOperations(
        { ...document, objects: { panel: document.objects.panel } } as never,
        moved as never,
      ),
      [],
    );
    // A text without its outline yet has no box.
    assert.deepEqual(
      slideOperations(
        {
          ...document,
          objects: {
            ...document.objects,
            hole: { ...document.objects.hole, kind: "text", follows },
          },
        } as never,
        moved as never,
      ),
      [],
    );
    // The path is gone; one that can't be turned back; a side without length.
    assert.equal(
      slideFollow(document, { ...follows, id: "gone" }, [0, 0]),
      null,
    );
    const squashed = applyAll(document, [
      {
        type: "update-object",
        id: "panel",
        patch: { transform: [0, 0, 0, 0, 0, 0] },
      },
    ]).document;
    assert.equal(slideFollow(squashed, follows, [0, 0]), null);
    const flat = applyAll(document, [
      {
        type: "update-object",
        id: "panel",
        patch: { d: "M0 0 L0 0 L100 0 Z" },
      },
    ]).document;
    assert.deepEqual(slideFollow(flat, { ...follows, offset: 3 }, [50, 50]), {
      ...follows,
      offset: 3,
      at: 0,
    });
  });

  it("turns with its side at the angle given, and keeps a new one that a step gives it", () => {
    const { space, call } = chat(plate());
    const angle = () => {
      const [a, b] = space.history.document.objects.hole?.transform ?? [];
      return Math.round((Math.atan2(b as number, a as number) * 180) / Math.PI);
    };
    /** The hole keeps its size and its shape, however it turns. */
    const whole = () => {
      const { hole } = space.history.document.objects;
      const [a, b, c, d] = (hole as DrawObject).transform;
      for (const [value, expected] of [
        [Math.hypot(a, b), 1],
        [Math.hypot(c, d), 1],
        [a * d - b * c, 1],
      ] as const) {
        assert.ok(Math.abs(value - expected) < 1e-9, `${[a, b, c, d]}`);
      }
    };
    // The right side runs down the screen: along it is 90°.
    call({ id: "hole", path: "panel", side: 1, turn: 0 });
    assert.equal(angle(), 90);
    whole();
    // At an angle to it of its own.
    call({ id: "hole", path: "panel", side: 1, turn: 30 });
    assert.equal(angle(), 120);
    whole();
    call({ id: "hole", path: "panel", side: 1, turn: 0 });
    assert.deepEqual(centre(space.history.document, "hole"), [110, 50]);
    // The panel turns a quarter; the hole turns with it, in the same step.
    space.history.commit({
      label: "Turn",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "panel",
          patch: { transform: [0, 1, -1, 0, 100, 0] },
        },
      ],
    });
    assert.equal(Math.abs(angle()), 180);
    assert.deepEqual(centre(space.history.document, "hole"), [70, 100]);
    // Turned by hand, it keeps its new angle to the side.
    const r = Math.SQRT1_2;
    space.history.commit({
      label: "Turn the hole",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "hole",
          patch: { transform: [-r, -r, r, -r, 70, 100] },
        },
      ],
    });
    assert.equal(space.history.document.objects.hole?.follows?.turn, 45);
    assert.equal(angle(), -135);
    // Without a side there is no angle to it.
    assert.equal(
      turnOf(
        space.history.document,
        { id: "gone", side: 0, at: 0 },
        [1, 0, 0, 1, 0, 0],
      ),
      null,
    );
  });

  it("takes an angle of at most 360° either way, and none to let it go", () => {
    const follow = { id: "panel", side: 0, at: 0.5, turn: 10 };
    assert.deepEqual(followWith(follow, "turn", 270), { ...follow, turn: -90 });
    assert.deepEqual(followWith(follow, "turn", null), {
      id: "panel",
      side: 0,
      at: 0.5,
    });
    assert.equal(followWith(follow, "turn", 361), null);
    assert.throws(
      () =>
        applyAll(plate(), [
          {
            type: "update-object",
            id: "hole",
            patch: { follows: { id: "panel", side: 0, at: 0.5, turn: 400 } },
          },
        ]),
      /an angle to it of at most 360/,
    );
  });

  it("follows a side of a rectangle too, clockwise from its top", () => {
    const document = applyAll(plate(), [
      {
        type: "add-object",
        layer: "layer-1",
        index: 2,
        object: {
          id: "board",
          kind: "rect",
          name: "Board",
          transform: [1, 0, 0, 1, 10, 20],
          width: 100,
          height: 60,
          cornerRadius: 0,
          ...base,
        } as never,
      },
    ]).document;
    const { space, call } = chat(document);
    // A quarter along each: from the left, down, from the right and up.
    for (const [side, at] of [
      [35, 20],
      [110, 35],
      [85, 80],
      [10, 65],
    ].entries()) {
      call({ id: "hole", path: "Board", side, at: 0.25 });
      assert.deepEqual(centre(space.history.document, "hole"), at);
    }
    // The bottom side runs to the left; 5 mm inside is 5 mm up.
    call({ id: "hole", path: "Board", side: 2, offset: 5 });
    assert.deepEqual(centre(space.history.document, "hole"), [60, 75]);
    // The board gets wider; the hole stays at the middle of its bottom side.
    space.history.commit({
      label: "Wider",
      author: { kind: "user" },
      operations: [
        { type: "update-object", id: "board", patch: { width: 140 } },
      ],
    });
    assert.deepEqual(centre(space.history.document, "hole"), [80, 75]);
    // A rectangle has four sides only.
    assert.throws(
      () => call({ id: "hole", path: "board", side: 4 }),
      /starts no side of another path/,
    );
  });

  it("stays the same object in a step that doesn't move its side", () => {
    // A third of a slanted side, whose place no number of a few digits meets.
    const start = applyAll(plate(), [
      {
        type: "update-object",
        id: "panel",
        patch: { d: "M0 0 L100 0 L50 77 Z" } as never,
      },
      {
        type: "update-object",
        id: "hole",
        patch: { follows: { id: "panel", side: 1, at: 1 / 3 } },
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 2,
        object: {
          id: "label",
          kind: "rect",
          name: "Label",
          transform: [1, 0, 0, 1, 0, 0],
          width: 7.77777,
          height: 3.33333,
          cornerRadius: 0,
          centres: { id: "hole", dx: 1 / 3 },
          ...base,
        } as never,
      },
    ]).document;
    const history = new History(start);
    const author = { kind: "user" } as const;
    history.commit({
      label: "Settle",
      author,
      operations: [
        { type: "update-object", id: "label", patch: { name: "Name" } },
      ],
    });
    const settled = history.document;
    history.commit({
      label: "Add a line",
      author,
      operations: [
        {
          type: "add-object",
          layer: "layer-1",
          index: 3,
          object: {
            id: "line",
            kind: "path",
            name: "Line",
            transform: [1, 0, 0, 1, 0, 0],
            d: "M0 0 L1 1",
            ...base,
          } as never,
        },
      ],
      joins: "words",
    });
    assert.equal(history.steps.at(-1)?.operations.length, 1);
    assert.equal(history.document.objects.hole, settled.objects.hole);
    assert.equal(history.document.objects.label, settled.objects.label);
    // So a step that takes away what it added leaves no step behind.
    const steps = history.steps.length;
    history.commit({
      label: "Take it away",
      author,
      operations: [{ type: "remove-object", id: "line" }],
      joins: "words",
    });
    assert.equal(history.steps.length, steps - 1);
  });

  it("stays where it is dropped beside an ellipse, however long that is", () => {
    const start = applyAll(plate(), [
      {
        type: "add-object",
        layer: "layer-1",
        index: 2,
        object: {
          id: "plaque",
          kind: "ellipse",
          name: "Plaque",
          transform: [1, 0, 0, 1, 100, 100],
          radiusX: 50,
          radiusY: 10,
          ...base,
        } as never,
      },
      {
        type: "update-object",
        id: "hole",
        patch: { follows: { id: "plaque", side: 0, at: 0 } },
      },
    ]).document;
    const history = new History(start);
    for (const [x, y] of [
      [140, 130],
      [60, 108],
      [120, 85],
      [155, 99],
      [130, 104],
      [100, 130],
    ] as const) {
      history.commit({
        label: "Move",
        author: { kind: "user" },
        operations: [
          {
            type: "update-object",
            id: "hole",
            patch: { transform: [1, 0, 0, 1, x, y] },
          },
        ],
      });
      const [cx, cy] = centre(history.document, "hole") as [number, number];
      // To a thousandth of the way round, as its place is kept.
      assert.ok(Math.hypot(cx - x, cy - y) < 0.2, `${x}, ${y}: ${cx}, ${cy}`);
    }
    // A line of an ellipse without a height, whose ends are its sides.
    const flat = applyAll(start, [
      {
        type: "update-object",
        id: "plaque",
        patch: { radiusY: 0.001 } as never,
      },
    ]).document;
    assert.ok(
      Math.abs(
        (nearestSide(flat.objects.plaque as DrawObject, [120, 105])?.distance ??
          0) - 5,
      ) < 0.01,
    );
  });

  it("follows the way round a circle, clockwise from its right, and spreads round it", () => {
    const document = applyAll(plate(), [
      {
        type: "add-object",
        layer: "layer-1",
        index: 2,
        object: {
          id: "lid",
          kind: "ellipse",
          name: "Lid",
          transform: [1, 0, 0, 1, 100, 100],
          radiusX: 50,
          radiusY: 50,
          ...base,
        } as never,
      },
    ]).document;
    const { space, call } = chat(document);
    // A quarter round is at the bottom of the screen; 5 mm inside is 5 mm up.
    call({ id: "hole", path: "Lid", side: 0, at: 0.25, offset: 5 });
    assert.deepEqual(centre(space.history.document, "hole"), [100, 145]);
    // The lid gets bigger; the hole stays 5 mm inside its bottom.
    space.history.commit({
      label: "Bigger",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "lid",
          patch: { radiusX: 80, radiusY: 80 },
        },
      ],
    });
    assert.deepEqual(centre(space.history.document, "hole"), [100, 175]);
    // Dragged to 60 mm right of the centre, it slides to the start, 20 mm inside.
    space.history.commit({
      label: "Drag",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "hole",
          patch: { transform: [1, 0, 0, 1, 160, 100] },
        },
      ],
    });
    assert.deepEqual(space.history.document.objects.hole?.follows, {
      id: "lid",
      side: 0,
      at: 0,
      offset: 20,
    });
    // Four round it, at even angles, all 60 mm from the centre.
    const made = spreadEdit(space.history.document, "hole", 4);
    assert.ok(typeof made !== "string");
    space.history.commit({ ...made, author: { kind: "user" } });
    for (const id of made.ids) {
      const [x, y] = centre(space.history.document, id) as [number, number];
      assert.ok(Math.abs(Math.hypot(x - 100, y - 100) - 60) < 1e-3);
    }
    // A circle has one way round, and its nearest place to a point above it is 3/4 round.
    const lid = space.history.document.objects.lid as DrawObject;
    assert.deepEqual(nearestSide(lid, [100, 0]), {
      side: 0,
      at: 0.75,
      distance: 20,
    });
    assert.equal(
      nearestSide({ ...lid, radiusX: 0, radiusY: 0 } as DrawObject, [100, 0])
        ?.at,
      0.75,
    );
    assert.throws(
      () => call({ id: "hole", path: "lid", side: 1 }),
      /starts no side of another path/,
    );
  });
});
