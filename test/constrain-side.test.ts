import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { pointHtml } from "../src/renderer/inspector.ts";
import {
  constrainEdit,
  pointIndex,
  pointsOf,
  type SideConstraint,
  type Solver,
} from "../src/shared/document/constraints.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  DocumentError,
} from "../src/shared/document/model.ts";
import { apply, applyAll } from "../src/shared/document/operations.ts";
import { type Draft, parsePath } from "../src/shared/document/path-data.ts";
import { makeSolver } from "../src/shared/document/solver.ts";

function withPath(d: string): Document {
  return apply(createDocument(), {
    type: "add-object",
    layer: "layer-1",
    index: 0,
    object: {
      id: "p",
      kind: "path",
      name: "Bracket",
      transform: [1, 0, 0, 1, 0, 0],
      style: DEFAULT_STYLE,
      process: "cut",
      d,
      generator: { type: "polygon", sides: 3, radius: 5 },
    } as never,
  }).document;
}
const near = (actual: number | undefined, expected: number) =>
  assert.ok(
    actual !== undefined && Math.abs(actual - expected) < 1e-3,
    `${actual} is not ${expected}`,
  );

describe("constraining a side of a path", () => {
  let solve: Solver;
  before(async () => {
    solve = await makeSolver();
  });

  it("keeps the side as one step, the path keeping its constraints and losing its numbers", () => {
    const document = withPath("M0 0 L30 7 L30 40");
    const edit = constrainEdit(
      document,
      "p",
      { kind: "horizontal", from: 0 },
      solve,
    );
    assert.ok(typeof edit !== "string");
    assert.equal(edit.label, "Keep a side horizontal");
    const after = applyAll(document, edit.operations).document.objects.p;
    assert.ok(after?.kind === "path");
    assert.equal(after.generator, undefined);
    assert.deepEqual(after.constraints, [{ kind: "horizontal", from: 0 }]);
    const [a, b] = pointsOf(parsePath(after.d) as Draft[]);
    near(a?.[1], 0);
    near(b?.[1], 0);
    // Vertical takes the place of horizontal on that side; a length goes beside it.
    const turned = applyAll(document, edit.operations).document;
    const vertical = constrainEdit(
      turned,
      "p",
      { kind: "vertical", from: 0 },
      solve,
    );
    assert.ok(typeof vertical !== "string");
    const long = applyAll(turned, vertical.operations).document;
    const sized = constrainEdit(
      long,
      "p",
      { kind: "length", from: 0, length: 20 },
      solve,
    );
    assert.ok(typeof sized !== "string");
    assert.equal(sized.label, "Keep a side 20 mm long");
    const kept = applyAll(long, sized.operations).document.objects.p;
    assert.ok(kept?.kind === "path");
    assert.deepEqual(kept.constraints, [
      { kind: "vertical", from: 0 },
      { kind: "length", from: 0, length: 20 },
    ]);
  });

  it("turns a side the way it points, and a side of no length to the right", () => {
    const back = withPath("M10 10 L0 9 L1 0");
    const left = constrainEdit(
      back,
      "p",
      { kind: "horizontal", from: 0 },
      solve,
    );
    assert.ok(typeof left !== "string");
    const leftward = pointsOf(
      parsePath(
        (applyAll(back, left.operations).document.objects.p as { d: string }).d,
      ) as Draft[],
    );
    assert.ok((leftward[1]?.[0] ?? 0) < 10);
    const pointsAfter = (document: Document, constraint: SideConstraint) => {
      const made = constrainEdit(document, "p", constraint, solve);
      assert.ok(typeof made !== "string", String(made));
      const after = applyAll(document, made.operations).document.objects.p;
      return pointsOf(parsePath((after as { d: string }).d) as Draft[]);
    };
    // Up the page, as its points did, and straight.
    const [, foot, head] = pointsAfter(back, { kind: "vertical", from: 1 });
    near(head?.[0], foot?.[0] as number);
    assert.ok((head?.[1] as number) < (foot?.[1] as number) - 1);
    const flat = withPath("M0 0 L0 0 L5 5");
    for (const [constraint, length] of [
      [{ kind: "horizontal", from: 0 }, 1],
      [{ kind: "length", from: 0, length: 3 }, 3],
    ] as const) {
      const [from, to] = pointsAfter(flat, constraint);
      near(from?.[0], 0);
      near(to?.[0], length);
      near(to?.[1], 0);
    }
  });

  it("says why where there is no side, or the constraints contradict each other", () => {
    const document = withPath("M0 0 L10 0");
    assert.match(
      String(
        constrainEdit(document, "p", { kind: "vertical", from: 1 }, solve),
      ),
      /starts no side/,
    );
    assert.match(
      String(
        constrainEdit(document, "gone", { kind: "vertical", from: 0 }, solve),
      ),
      /starts no side/,
    );
    const both = {
      ...document,
      objects: {
        p: {
          ...(document.objects.p as object),
          constraints: [{ kind: "length", from: 0, length: 10 }],
        },
      },
    } as unknown as Document;
    // A direction goes beside a length, as neither says what the other does.
    const flat = constrainEdit(
      both,
      "p",
      { kind: "horizontal", from: 0 },
      solve,
    );
    assert.ok(typeof flat !== "string");
    // Two sides of 10 mm never reach the ends of a third of 30 mm.
    const triangle = applyAll(withPath("M0 0 L10 0 L5 8 Z"), [
      {
        type: "update-object",
        id: "p",
        patch: {
          constraints: [
            { kind: "length", from: 0, length: 10 },
            { kind: "length", from: 1, length: 10 },
          ],
        } as never,
      },
    ]).document;
    assert.match(
      String(
        constrainEdit(
          triangle,
          "p",
          { kind: "length", from: 2, length: 30 },
          solve,
        ),
      ),
      /contradict/,
    );
    assert.throws(
      () =>
        applyAll(document, [
          {
            type: "update-object",
            id: "p",
            patch: { constraints: [{ kind: "round", from: 0 }] } as never,
          },
        ]),
      DocumentError,
    );
  });

  it("comes from the chat, as one step of the agent", async () => {
    const space: Workspace = {
      history: new History(withPath("M0 0 L30 7 L30 40")),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "constrain_side");
    assert.ok(tool);
    const call = (args: Record<string, unknown>) =>
      tool.run(space, args as never) as Promise<unknown>;
    assert.deepEqual(
      await call({ id: "Bracket", from: 0, kind: "length", length: 50 }),
      { id: "p", constraints: 1, freedom: 3 },
    );
    assert.deepEqual(await call({ id: "p", from: 1, kind: "vertical" }), {
      id: "p",
      constraints: 2,
      freedom: 2,
    });
    await assert.rejects(
      call({ id: "p", from: 0, kind: "length" }),
      /needs its length/,
    );
    await assert.rejects(
      call({ id: "p", from: 5, kind: "vertical" }),
      DocumentError,
    );
  });

  it("names a point by its place among all, and shows its side in the inspector", () => {
    const parts = parsePath("M0 0 L1 0 L1 1 Z M5 5 L6 5") as Draft[];
    assert.equal(pointIndex(parts, 0, 2), 2);
    assert.equal(pointIndex(parts, 1, 1), 4);
    const html = pointHtml([1, 2], "Bracket", "de", {
      kinds: ["vertical"],
      length: "12,5",
    });
    assert.match(
      html,
      /<span class="title">Seite zum nächsten Punkt<\/span><button type="button" data-act="constrain:horizontal" aria-pressed="false">Waagerecht<\/button><button type="button" data-act="constrain:vertical" aria-pressed="true">Senkrecht<\/button>/,
    );
    assert.match(html, /name="constrain-length" value="12,5"/);
    assert.equal(pointHtml([1, 2], "Bracket").includes("constraints"), false);
  });
});
