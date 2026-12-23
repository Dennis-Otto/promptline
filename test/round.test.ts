import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import { joinEdit } from "../src/shared/document/join.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import {
  apply,
  applyAll,
  type Operation,
} from "../src/shared/document/operations.ts";
import { type Draft, parsePath } from "../src/shared/document/path-data.ts";
import { roundCorners, roundEdit } from "../src/shared/document/round.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const square = parsePath("M0 0 L10 0 L10 10 L0 10 Z") as Draft[];
const near = (a: number, b: number) =>
  assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

describe("rounding corners", () => {
  it("turns each sharp corner into an arc of the radius", () => {
    const { parts, rounded } = roundCorners(square, 2);
    assert.equal(rounded, 4);
    const anchors = parts[0]?.anchors ?? [];
    assert.equal(anchors.length, 8);
    // The corner at 0 0 starts 2 mm before it on the left side and ends 2 mm after.
    const [first, second] = anchors;
    near(first?.at[0] ?? Number.NaN, 0);
    near(first?.at[1] ?? Number.NaN, 2);
    near(second?.at[0] ?? Number.NaN, 2);
    near(second?.at[1] ?? Number.NaN, 0);
    // A quarter of a circle: handles of 0.5523 of the radius, along the sides.
    const out = anchors[0]?.out as readonly [number, number];
    near(out[0], 0);
    near(out[1], 2 - (4 / 3) * Math.tan(Math.PI / 8) * 2);
  });

  it("shrinks a radius to half the shorter side, and leaves what isn't a sharp corner", () => {
    const big = roundCorners(square, 100).parts[0]?.anchors ?? [];
    near(big[0]?.at[1] ?? Number.NaN, 5);
    // Of an open part, its ends, a straight point at 5 0 and the corner that a curve
    // leaves at 10 10 stay; only the corner at 10 0 is rounded.
    const open = parsePath(
      "M0 0 L5 0 L10 0 L10 10 C12 12 14 14 20 10",
    ) as Draft[];
    const made = roundCorners(open, 1);
    assert.equal(made.rounded, 1);
    assert.deepEqual(made.parts[0]?.anchors[0]?.at, [0, 0]);
    assert.deepEqual(made.parts[0]?.anchors[1]?.at, [5, 0]);
    // A point twice in a row, and a spike back along itself, round nothing.
    assert.equal(
      roundCorners(parsePath("M0 0 L0 0 L5 5 Z") as Draft[], 1).rounded,
      0,
    );
    assert.equal(
      roundCorners(parsePath("M0 0 L5 0 L0 0") as Draft[], 1).rounded,
      0,
    );
  });

  it("is a step on the selected paths, on the artboard, a polygon losing its numbers", () => {
    const path: DrawObject = {
      id: "p",
      kind: "path",
      name: "Triangle",
      transform: [2, 0, 0, 2, 10, 10],
      style: DEFAULT_STYLE,
      process: "cut",
      d: "M0 0 L10 0 L0 10 Z",
      generator: { type: "polygon", sides: 3, radius: 5 },
    } as DrawObject;
    const document: Document = apply(createDocument(), {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: path,
    }).document;
    const edit = roundEdit(document, ["p"], 1);
    assert.ok(edit);
    assert.equal(edit.label, "Round 3 corner(s)");
    const after = applyAll(document, edit.operations).document.objects.p;
    assert.ok(after?.kind === "path");
    assert.deepEqual(after.transform, [1, 0, 0, 1, 0, 0]);
    assert.equal(after.generator, undefined);
    assert.match(after.d, /^M 10 11 C /);
    // A rectangle has its own corner radius, and a round path nothing to round.
    assert.equal(roundEdit(welcomeDocument(), ["frame"], 1), null);
    const curve = { ...path, d: "M0 0 C5 5 5 5 10 0" } as DrawObject;
    const curved = apply(createDocument(), {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: curve,
    }).document;
    assert.equal(roundEdit(curved, ["p"], 1), null);
  });

  it("keeps what follows a side in its place, and lets go what held the points", () => {
    // A panel drawn at half its size and mirrored, a slot at the middle of its bottom
    // edge, 3 mm in, and a pin at its corner.
    const panel = {
      id: "panel",
      kind: "path",
      name: "Panel",
      transform: [-2, 0, 0, 2, 210, 20],
      style: DEFAULT_STYLE,
      process: "cut",
      d: "M0 0 L50 0 L50 30 L0 30 Z",
      constraints: [{ kind: "horizontal", from: 0 }],
    } as DrawObject;
    const rider = (id: string, follows: DrawObject["follows"]) =>
      ({
        id,
        kind: "rect",
        name: id,
        transform: [1, 0, 0, 1, 0, 0],
        style: DEFAULT_STYLE,
        process: "cut",
        width: 4,
        height: 4,
        cornerRadius: 0,
        follows,
      }) as DrawObject;
    const history = new History(
      applyAll(
        createDocument(),
        [
          panel,
          rider("slot", {
            id: "panel",
            side: 2,
            at: 0.5,
            offset: 1.5,
            turn: 90,
          }),
          rider("pin", { id: "panel", side: 0, at: 0 }),
          {
            ...rider("other", undefined),
            centres: { id: "slot" },
          } as DrawObject,
        ].map((object, index) => ({
          type: "add-object" as const,
          layer: "layer-1",
          index,
          object,
        })),
      ).document,
    );
    const by = { kind: "user" } as const;
    // A step first, which puts each to its side.
    history.commit({
      label: "Name",
      author: by,
      operations: [
        { type: "update-object", id: "panel", patch: { name: "Side" } },
      ],
    });
    const place = (id: string) => {
      const box = boxOf(history.document.objects[id] as DrawObject);
      assert.ok(box);
      return [box.x + box.width / 2, box.y + box.height / 2].map(
        (value) => Math.round(value * 1000) / 1000,
      );
    };
    assert.deepEqual(
      [place("slot"), place("pin")],
      [
        [160, 77],
        [210, 20],
      ],
    );
    const edit = roundEdit(history.document, ["panel"], 4);
    assert.ok(edit);
    history.commit({ ...edit, author: by });
    // The slot stays; the pin goes onto the arc where its corner was.
    assert.deepEqual(place("slot"), [160, 77]);
    const [x, y] = place("pin") as [number, number];
    assert.ok(Math.hypot(x - 210, y - 20) < 3, `${x}, ${y}`);
    const { objects } = history.document;
    assert.equal(objects.slot?.follows?.turn, 90);
    assert.equal(
      (objects.panel as { constraints?: unknown }).constraints,
      undefined,
    );
  });

  it("stands in the inspector of a selection with a path", () => {
    const welcome = welcomeDocument();
    const bounds = () => [0, 0, 10, 10] as const;
    assert.equal(inspect(welcome, ["frame"], bounds).corners, undefined);
    const star = inspect(
      welcome,
      ["star"],
      bounds,
      "de",
      "2",
      undefined,
      undefined,
      "1,5",
    );
    assert.match(
      inspectorHtml(star, "de"),
      /<span class="title">Ecken abrunden<\/span><label class="field field-mm"><span class="label"[^>]*>Radius<\/span><input name="round-radius" value="1,5"[^>]*><span class="unit">mm<\/span><\/label><button type="button" data-act="round">Abrunden<\/button>/,
    );
  });

  it("comes from the chat, as one step of the agent", () => {
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "round_corners");
    assert.ok(tool);
    const result = tool.run(space, { ids: ["star"], radius: 1 } as never) as {
      changed: string[];
    };
    assert.deepEqual(result.changed, ["star"]);
    assert.deepEqual(space.history.steps.at(-1)?.author, {
      kind: "agent",
      client: "Test agent",
    });
    assert.throws(
      () => tool.run(space, { ids: ["frame"], radius: 1 } as never),
      /Nothing would change/,
    );
  });
});

describe("a path whose transform scales it", () => {
  it("keeps its stroke as wide as it was drawn once its points are placed", () => {
    const start = welcomeDocument();
    const line = (id: string, d: string, transform: number[]) => ({
      type: "add-object",
      layer: start.layers[0]?.id,
      index: 0,
      object: {
        id,
        kind: "path",
        name: id,
        transform,
        style: { fill: null, stroke: "#000000", strokeWidth: 1 },
        process: null,
        d,
      },
    });
    const document = applyAll(start, [
      line("corner", "M0 0 L10 0 L10 10", [3, 0, 0, 3, 0, 0]),
      line("one", "M0 0 L10 0", [2, 0, 0, 2, 0, 100]),
      line("two", "M10 0 L20 0", [2, 0, 0, 2, 0, 100]),
      line("turned", "M0 0 L10 0 L10 10", [0, 1, -1, 0, 0, 0]),
    ] as never).document;
    const width = (made: { operations: readonly Operation[] } | null) => {
      assert.ok(made);
      const after = applyAll(document, made.operations).document;
      return (id: string) => after.objects[id]?.style.strokeWidth;
    };
    assert.equal(width(roundEdit(document, ["corner"], 2))("corner"), 3);
    // One that only turns keeps the number that it has.
    assert.equal(width(roundEdit(document, ["turned"], 2))("turned"), 1);
    const joined = joinEdit(document, ["one", "two"]);
    assert.equal(width(joined?.edit ?? null)(joined?.id ?? ""), 2);
  });

  it("leaves the points of other paths that are pinned on it where they lie, on no other point of it", () => {
    const start = createDocument();
    const path = (id: string, d: string, constraints?: object[]) => ({
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id,
        kind: "path",
        name: id,
        transform: [1, 0, 0, 1, 0, 0],
        style: DEFAULT_STYLE,
        process: null,
        d,
        ...(constraints ? { constraints } : {}),
      },
    });
    const pin = (id: string, from: number) => ({
      kind: "pin",
      from,
      at: from === 0 ? [20, 20] : [40, 40],
      on: { id, point: 2 },
      offset: [0, 0],
    });
    const document = applyAll(start, [
      path("frame", "M0 0 L20 0 L20 20 L0 20 Z"),
      path("other", "M0 0 L5 0 L5 5"),
      path("pinned", "M20 20 L40 40", [pin("frame", 0), pin("other", 1)]),
    ] as never).document;
    const made = roundEdit(document, ["frame"], 2);
    assert.ok(made);
    const { pinned } = applyAll(document, made.operations).document.objects;
    assert.ok(pinned?.kind === "path");
    assert.deepEqual(
      pinned.constraints?.map(({ on }) => on?.id),
      [undefined, "other"],
    );
    // Rounded as well, the pinned path has its points anew and keeps none of them.
    const both = roundEdit(
      applyAll(document, [
        {
          type: "update-object",
          id: "pinned",
          patch: { d: "M20 20 L40 20 L40 40" },
        },
      ]).document,
      ["frame", "pinned"],
      2,
    );
    assert.equal(
      both?.operations.filter(
        (each) => each.type === "update-object" && each.id === "pinned",
      ).length,
      1,
    );
  });
});
