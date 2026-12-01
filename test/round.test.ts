import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS, type Workspace } from "../src/main/mcp/tools.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { apply, applyAll } from "../src/shared/document/operations.ts";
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
