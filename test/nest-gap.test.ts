/** The space that a nesting keeps between the parts and to the edges, and the least that the kerf of their cuts needs. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  DEFAULT_NEST_SPACE,
  inspectorHtml,
  readNestSpace,
} from "../src/renderer/inspector.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { leastGap } from "../src/shared/document/nest-gap.ts";
import { nestJob } from "../src/shared/document/nest-job.ts";
import { applyAll } from "../src/shared/document/operations.ts";

/** Two squares of 40 mm on a layer to cut with a kerf, and one on a layer that engraves. */
function squares(kerf?: number): Document {
  const start = createDocument({ width: 300, height: 200 });
  const layer = (id: string, process: "cut" | "engrave-vector") => ({
    type: "add-layer" as const,
    index: 0,
    layer: {
      id,
      name: id,
      visible: true,
      locked: false,
      process,
      ...(kerf ? { kerf } : {}),
      objects: [],
    },
  });
  const square = (id: string, on: string, x: number) => ({
    type: "add-object" as const,
    layer: on,
    index: 0,
    object: {
      id,
      kind: "rect" as const,
      name: id,
      width: 40,
      height: 40,
      cornerRadius: 0,
      transform: [1, 0, 0, 1, x, 100] as const,
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
    },
  });
  return applyAll(start, [
    layer("cuts", "cut"),
    layer("marks", "engrave-vector"),
    square("a", "cuts", 20),
    square("b", "cuts", 120),
    square("mark", "marks", 220),
  ]).document;
}

/** How far the two squares lie apart after a nesting, in mm. */
function apart(document: Document): number {
  const [a, b] = ["a", "b"].map(
    (id) =>
      boxOf(document.objects[id] as DrawObject) as NonNullable<
        ReturnType<typeof boxOf>
      >,
  ) as [
    NonNullable<ReturnType<typeof boxOf>>,
    NonNullable<ReturnType<typeof boxOf>>,
  ];
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) - 40;
}

function nested(document: Document, gap?: number) {
  const steps = nestJob({ document, parts: [["a"], ["b"]], gap });
  for (;;) {
    const next = steps.next();
    if (next.done) {
      assert.ok(next.value);
      return {
        gap: next.value.gap,
        apart: apart(applyAll(document, next.value.operations).document),
      };
    }
  }
}

describe("the gap of a nesting", () => {
  it("is no less than two kerfs of the layers that cut its parts", () => {
    assert.equal(leastGap(squares(0.15), ["a", "b"]), 0.3);
    assert.equal(leastGap(squares(0.15), ["mark"]), 0);
    assert.equal(leastGap(squares(), ["a", "b"]), 0);
    // Less than the kerf needs is raised to it, and more is kept.
    const near = nested(squares(0.4), 0.1);
    assert.equal(near.gap, 0.8);
    assert.ok(near.apart >= 0.8 - 0.01, String(near.apart));
    assert.equal(nested(squares(0.4), 5).gap, 5);
    assert.equal(nested(squares(0.4)).gap, 2);
    assert.equal(nested(squares(), 0).gap, 0);
  });

  it("is told to the agent where it is more than asked", async () => {
    const space: Workspace = {
      history: new History(squares(0.4)),
      client: "Test agent",
      changed: () => {},
    };
    const nest = TOOLS.find((each) => each.name === "nest_objects");
    const made = (await nest?.run(space, {
      ids: ["a", "b"],
      gap: 0.1,
    } as never)) as Record<string, unknown>;
    assert.equal(made.gap, 0.8);
    assert.equal(
      made.note,
      "The parts lie 0.8 mm apart, not 0.1: each cut burns 0.4 mm away beside its part.",
    );
    const enough = (await nest?.run(space, {
      ids: ["a", "b"],
      gap: 3,
    } as never)) as Record<string, unknown>;
    assert.equal("gap" in enough, false);
  });
});

describe("the fields of the nesting", () => {
  const html = (gap: string, margin: string, least = 0.3) =>
    inspectorHtml(
      {
        kind: "several",
        title: "2 objects",
        detail: "",
        fields: [],
        actions: [
          { act: "nest", label: "Nest" },
          { act: "nest:turn", label: "Turn parts", check: true },
        ],
        nest: { space: { gap, margin }, least },
      } as never,
      "en",
    );

  it("are read in mm, with the one that is wrong", () => {
    assert.deepEqual(readNestSpace(DEFAULT_NEST_SPACE), { gap: 2, margin: 3 });
    assert.deepEqual(readNestSpace({ gap: "0,5", margin: "0" }), {
      gap: 0.5,
      margin: 0,
    });
    for (const wrong of ["", "near", "-1", "101"]) {
      assert.equal(readNestSpace({ gap: wrong, margin: "3" }), "gap");
      assert.equal(readNestSpace({ gap: "2", margin: wrong }), "margin");
    }
  });

  it("stand below the button and its switch, and say where the kerf needs more", () => {
    const enough = html("2", "3");
    assert.match(
      enough,
      /data-act="nest:turn"><span>Turn parts<\/span><\/label><div class="nest-space">/,
    );
    assert.match(
      enough,
      /<span class="label">Gap<\/span><input name="nest-gap" value="2" spellcheck/,
    );
    assert.match(enough, /<input name="nest-margin" value="3" spellcheck/);
    assert.match(enough, /<p class="nest-least" role="status" hidden>/);
    assert.match(
      html("0.1", "3"),
      /<p class="nest-least" role="status">The parts lie 0\.3 mm apart at least: the laser burns 0\.15 mm away beside each\.</,
    );
    assert.match(
      html("near", "3"),
      /name="nest-gap" value="near" aria-invalid="true"/,
    );
    assert.match(
      html("near", "3"),
      /<p class="nest-least" role="status" hidden>/,
    );
    assert.doesNotMatch(
      inspectorHtml({ title: "", detail: "", fields: [] } as never),
      /nest-space/,
    );
  });
});
