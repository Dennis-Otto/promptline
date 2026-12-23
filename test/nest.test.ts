import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inspect } from "../src/renderer/inspector.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { nestEdit } from "../src/shared/document/nest.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import type { NestLook } from "../src/shared/nest-look.ts";

/** Rectangles of the sizes, far off the artboard, on an artboard of 100 × 60. */
function parts(sizes: readonly [number, number][]): Document {
  return applyAll(
    createDocument({ width: 100, height: 60 }),
    sizes.map(([width, height], index) => ({
      type: "add-object" as const,
      layer: "layer-1",
      index,
      object: {
        id: `p${index}`,
        kind: "rect" as const,
        name: `p${index}`,
        transform: [1, 0, 0, 1, 500 + index * 50, 500] as const,
        style: DEFAULT_STYLE,
        process: null,
        width,
        height,
        cornerRadius: 0,
      },
    })),
  ).document;
}

/** Where each part lies after the step, by its id. */
function placed(document: Document, made: ReturnType<typeof nestEdit>) {
  const after = applyAll(document, made?.operations ?? []).document;
  return Object.fromEntries(
    Object.values(after.objects).map((object) => [
      object.id,
      [object.transform[4], object.transform[5]],
    ]),
  );
}

describe("nesting", () => {
  it("turns a part a quarter where asked and it leaves less over, its box where it lands", () => {
    // On an artboard of 100 × 60, a part of 80 × 30 and one of 20 × 50: as they are,
    // the second fits neither beside nor below the first; a quarter turned, it lies
    // below it.
    const document = parts([
      [80, 30],
      [20, 50],
    ]);
    const flat = nestEdit(document, ["p0", "p1"], boxOf, 2);
    assert.equal(flat?.turned, 0);
    assert.equal(flat?.left, 1);
    const made = nestEdit(document, ["p0", "p1"], boxOf, 2, true);
    assert.equal(made?.left, 0);
    assert.equal(made?.turned, 1);
    const after = applyAll(document, made?.operations ?? []).document;
    const boxes = Object.fromEntries(
      Object.values(after.objects).map((object) => {
        const box = boxOf(object as DrawObject);
        assert.ok(box);
        return [
          object.id,
          [box.x, box.y, box.width, box.height].map(
            (value) => Math.round(value * 1000) / 1000,
          ),
        ];
      }),
    );
    assert.deepEqual(boxes, {
      p0: [0, 0, 80, 30],
      p1: [0, 32, 50, 20],
    });
  });

  it("keeps the turn of a part that lands no higher turned", () => {
    // A square lands as high either way, and a flat part higher as it is.
    for (const size of [
      [10, 10],
      [40, 10],
    ] as [number, number][]) {
      const document = parts([size]);
      assert.equal(nestEdit(document, ["p0"], boxOf, 2, true)?.turned, 0);
    }
    // A part standing upright lies down, as its top lands higher so.
    assert.equal(
      nestEdit(parts([[10, 40]]), ["p0"], boxOf, 2, true)?.turned,
      1,
    );
  });

  it("packs the tallest first from the top left, a gap between the parts", () => {
    const document = parts([
      [30, 20],
      [40, 40],
      [20, 10],
    ]);
    const made = nestEdit(document, ["p0", "p1", "p2"], boxOf, 2);
    assert.equal(made?.label, "Nest 3 part(s)");
    assert.equal(made?.left, 0);
    assert.deepEqual(placed(document, made), {
      // The tallest at the corner; the next beside it with the gap; the smallest
      // beside that, as there is room.
      p1: [0, 0],
      p0: [42, 0],
      p2: [74, 0],
    });
  });

  it("fills the room under a short part before it starts lower", () => {
    const document = parts([
      [60, 50],
      [30, 10],
      [30, 10],
    ]);
    const made = nestEdit(document, ["p0", "p1", "p2"], boxOf, 2);
    assert.deepEqual(placed(document, made), {
      p0: [0, 0],
      p1: [62, 0],
      p2: [62, 12],
    });
  });

  it("leaves where they are the parts that don't fit, and says how many", () => {
    const document = parts([
      [90, 50],
      [50, 50],
    ]);
    const made = nestEdit(document, ["p0", "p1"], boxOf);
    assert.equal(made?.left, 1);
    assert.deepEqual(placed(document, made).p1, [550, 500]);
    // A part wider than the artboard doesn't fit at all.
    const wide = parts([[120, 10]]);
    assert.equal(nestEdit(wide, ["p0"], boxOf)?.left, 1);
    assert.equal(nestEdit(document, ["gone"], boxOf), null);
    assert.equal(
      nestEdit(document, ["p0"], () => null),
      null,
    );
  });

  it("moves a group as one, and comes from the inspector and the chat", async () => {
    const grouped = applyAll(
      parts([
        [10, 10],
        [10, 10],
        [20, 30],
      ]),
      [
        { type: "add-group", group: { id: "g", name: "Pair" } },
        { type: "update-object", id: "p0", patch: { group: "g" } },
        { type: "update-object", id: "p1", patch: { group: "g" } },
      ],
    ).document;
    const made = nestEdit(grouped, ["p0", "p1", "p2"], boxOf, 2);
    // The pair reaches from 500 to 560: 60 wide, beside the tall part.
    assert.deepEqual(placed(grouped, made), {
      p0: [22, 0],
      p1: [72, 0],
      p2: [0, 0],
    });
    // The pair alone: its parts are nested, side by side on one level.
    const pair = nestEdit(grouped, ["p0", "p1"], boxOf, 2);
    const both = placed(grouped, pair);
    assert.deepEqual(
      [both.p0, both.p1],
      [
        [0, 0],
        [12, 0],
      ],
    );
    // A third of their height lands beside them, on the level they make together.
    const level = parts([
      [10, 10],
      [10, 10],
      [10, 10],
    ]);
    assert.deepEqual(
      Object.values(
        placed(level, nestEdit(level, ["p0", "p1", "p2"], boxOf, 2)),
      ),
      [
        [0, 0],
        [12, 0],
        [24, 0],
      ],
    );
    const bounds = () => [0, 0, 10, 10] as const;
    assert.ok(
      inspect(grouped, ["p0", "p1", "p2"], bounds).actions?.some(
        (action) => action.act === "nest",
      ),
    );
    const space: Workspace = {
      history: new History(grouped),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "nest_objects");
    assert.ok(tool);
    const result = (await tool.run(space, {
      ids: ["p2"],
      gap: 0,
      margin: 0,
    } as never)) as {
      moved: string[];
      left: number;
    };
    assert.deepEqual(
      {
        ...result,
        parts: undefined,
        remnant: undefined,
      },
      {
        moved: ["p2"],
        left: 0,
        turned: 0,
        plates: 1,
        parts: undefined,
        remnant: undefined,
      },
    );
    // The window sees each way that it tries, counted, and that it ended.
    const looks: (NestLook | null)[] = [];
    const watched: Workspace = {
      history: new History(grouped),
      client: "Test agent",
      changed: () => {},
      progress: (look) => looks.push(look),
    };
    await tool.run(watched, { ids: ["p0", "p1", "p2"] } as never);
    assert.equal(looks.at(-1), null);
    const tries = looks.flatMap((look) =>
      look?.kind === "nesting" && look.tries > 0 ? [look.tries] : [],
    );
    assert.deepEqual(
      tries,
      tries.map((_, at) => at + 1),
    );
    assert.ok(tries.length > 1);
    assert.deepEqual(
      (space.history.document.objects.p2 as DrawObject).transform.slice(4),
      [0, 0],
    );
    // A text without its outline has no size to nest.
    space.history.commit({
      label: "Write",
      author: { kind: "user" },
      operations: [
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: {
            id: "t",
            kind: "text",
            name: "t",
            transform: [1, 0, 0, 1, 0, 0],
            style: DEFAULT_STYLE,
            process: null,
            text: "Hi",
            fontFamily: "Inter",
            fontSize: 5,
          },
        },
      ],
    });
    await assert.rejects(
      async () => tool.run(space, { ids: ["t"] } as never),
      /size to nest/,
    );
    // Where it refuses at once, the window sees no nesting at all.
    looks.length = 0;
    await assert.rejects(
      async () =>
        tool.run({ ...watched, history: space.history }, {
          ids: ["t"],
        } as never),
      /size to nest/,
    );
    assert.deepEqual(looks, []);
  });
});
