/** Small parts that fall through the bed of the laser: the check that names them, and the tabs that hold them. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { newProblems, reviewPrompt } from "../src/main/review.ts";
import { inlineWork, JOBS } from "../src/main/work/jobs.ts";
import { checkListHtml } from "../src/renderer/check-list.ts";
import { answerCheck, checker } from "../src/renderer/checker.ts";
import { checkDocument, type Finding } from "../src/shared/document/check.ts";
import { fixEdit } from "../src/shared/document/check-fix.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  fallingParts,
  HOLDING_TABS,
  holdEdit,
} from "../src/shared/document/small-parts.ts";
import { textOf } from "../src/shared/i18n.ts";
import { checkSettings, DEFAULT_SETTINGS } from "../src/shared/settings.ts";

const STYLE = { fill: null, stroke: "#e03131", strokeWidth: 0.1 };
const base = (id: string, x: number, y: number) => ({
  id,
  name: id,
  transform: [1, 0, 0, 1, x, y] as const,
  style: STYLE,
  process: "cut" as const,
});
const rect = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
): DrawObject => ({
  ...base(id, x, y),
  kind: "rect",
  width,
  height,
  cornerRadius: 0,
});
const disc = (
  id: string,
  x: number,
  y: number,
  radius: number,
): DrawObject => ({
  ...base(id, x, y),
  kind: "ellipse",
  radiusX: radius,
  radiusY: radius,
});
const path = (id: string, x: number, y: number, d: string): DrawObject => ({
  ...base(id, x, y),
  kind: "path",
  d,
});

function drawn(objects: readonly DrawObject[], machine?: string): Document {
  const start = createDocument({
    width: 300,
    height: 200,
    ...(machine ? { machine } : {}),
  });
  const layer = start.layers[0]?.id as string;
  return applyAll(
    start,
    objects.map((object, index) => ({
      type: "add-object" as const,
      layer,
      index,
      object,
    })),
  ).document;
}

/** A plate with a hole of 5 mm, a disc of 6 mm, a strip of 3 × 40 mm, and a square of 7 mm, 9.9 mm across. */
const PARTS = [
  rect("plate", 10, 10, 60, 60),
  disc("hole", 30, 30, 2.5),
  disc("dot", 100, 30, 3),
  rect("strip", 100, 60, 3, 40),
  rect("square", 130, 30, 7, 7),
];

describe("the parts that fall through the bed", () => {
  const ids = (document: Document, cell: number) =>
    fallingParts(document, cell).map((part) => part.id);

  it("are those smaller than a cell every way, neither waste nor strips", () => {
    const document = drawn(PARTS);
    assert.deepEqual(ids(document, 8), ["dot"]);
    // Across its corners, the square is as long as the cell only from 9.9 mm on.
    assert.deepEqual(ids(document, 9.5), ["dot"]);
    assert.deepEqual(ids(document, 10), ["dot", "square"]);
    assert.deepEqual(ids(document, 5), []);
  });

  it("are none on a machine without a bed, nor where tabs hold them", () => {
    assert.deepEqual(ids(drawn(PARTS, "x1"), 8), ["dot"]);
    assert.deepEqual(ids(drawn(PARTS, "c1"), 8), []);
    const held = drawn(
      PARTS.map((object) =>
        object.id === "dot" ? { ...object, tabs: HOLDING_TABS } : object,
      ),
    );
    assert.deepEqual(ids(held, 8), []);
  });
});

describe("the tabs that hold them", () => {
  it("go onto each object whose parts all fall, and have room for them", () => {
    const document = drawn([
      ...PARTS,
      // Two crosses in one path, a large and a small part in another, a speck, a locked disc.
      path("pair", 160, 30, "M0 0 H5 V5 H0 Z M10 0 H15 V5 H10 Z"),
      path("mixed", 200, 30, "M0 0 H30 V30 H0 Z M40 0 H45 V5 H40 Z"),
      rect("speck", 100, 120, 0.9, 0.9),
      { ...disc("kept", 120, 120, 3), locked: true },
    ]);
    const made = holdEdit(document, 8);
    assert.equal(made?.label, "Hold 2 small part(s) with tabs");
    assert.deepEqual(
      made?.operations.map(
        (operation) =>
          operation.type === "update-object" && [operation.id, operation.patch],
      ),
      [
        ["dot", { tabs: { count: 2, width: 1 } }],
        ["pair", { tabs: { count: 2, width: 1 } }],
      ],
    );
    assert.equal(holdEdit(drawn(PARTS.slice(0, 2)), 8), null);
    // On a locked layer, none.
    const locked = {
      ...document,
      layers: document.layers.map((layer) => ({ ...layer, locked: true })),
    };
    assert.equal(holdEdit(locked, 8), null);
  });
});

describe("the check of small parts", () => {
  const document = drawn(PARTS);
  const falls = (findings: readonly Finding[]) =>
    findings.filter((each) => each.kind === "falls-through");

  it("says nothing until the user measured the cells of the bed", () => {
    assert.deepEqual(falls(checkDocument(document)), []);
    assert.deepEqual(falls(checkDocument(document, [], { cell: null })), []);
    const [finding] = falls(checkDocument(document, [], { cell: 10 }));
    assert.deepEqual(
      [finding?.severity, finding?.ids, finding?.size, finding?.places.length],
      ["warning", ["dot", "square"], 10, 2],
    );
  });

  it("holds them with the button of the finding, and is quiet then", () => {
    const [finding] = falls(checkDocument(document, [], { cell: 10 })) as [
      Finding,
    ];
    const html = checkListHtml([finding], document, textOf("en"));
    assert.match(
      html,
      /2 parts to cut fall through the cells of your bed of 10 mm, or stand up in one, where the head runs into them: hold them with tabs, or lay a board below\./,
    );
    assert.match(html, /data-fix="0">Hold with Tabs</);
    assert.match(
      checkListHtml([finding], document, textOf("de"), "de"),
      /Mit Haltestegen halten</,
    );
    const after = applyAll(
      document,
      fixEdit(document, finding)?.operations ?? [],
    ).document;
    assert.deepEqual(after.objects.dot?.tabs, HOLDING_TABS);
    assert.deepEqual(falls(checkDocument(after, [], { cell: 10 })), []);
    // The gaps of the tabs are no open cuts.
    assert.deepEqual(
      checkDocument(after).map((each) => each.kind),
      checkDocument(document).map((each) => each.kind),
    );
  });

  it("runs with the cell in the worker of the page", () => {
    assert.equal(
      falls(answerCheck({ id: 1, document, machines: [], cell: 10 }).findings)
        .length,
      1,
    );
    const jobs: unknown[] = [];
    const check = checker(
      () => ({
        postMessage: (job) => jobs.push(job),
        onmessage: null,
        onerror: null,
        terminate: () => {},
      }),
      (run) => run(),
    );
    check(document, [], () => {}, 10);
    assert.equal((jobs[0] as { cell: number }).cell, 10);
  });

  it("tells the agent, of a turn and when it asks", async () => {
    const [problem] = newProblems(drawn([]), document, [], new Set(), 8);
    assert.equal(problem?.kind, "falls-through");
    assert.match(
      reviewPrompt([problem as Finding], document),
      /less than 8 mm across, so that it falls through the cells of the user's bed/,
    );
    assert.deepEqual(
      JOBS.newProblems({
        before: drawn([]),
        after: document,
        machines: [],
        told: [],
        cell: 8,
      }).map((each) => each.kind),
      ["falls-through"],
    );
    const space = (bedCell?: number | null): Workspace => ({
      history: new History(document),
      client: "Test agent",
      changed: () => {},
      ...(bedCell === undefined ? {} : { bedCell: () => bedCell }),
    });
    const call = async (name: string, on: Workspace, args = {}) =>
      (await TOOLS.find((each) => each.name === name)?.run(
        on,
        args as never,
      )) as { findings: Finding[] };
    const asked = async (on: Workspace, args = {}) =>
      falls((await call("check_document", on, args)).findings);
    assert.deepEqual(await asked(space()), []);
    assert.equal((await asked(space(), { bed_cell: 10 }))[0]?.places.length, 2);
    const settled = space(8);
    assert.equal((await asked(settled))[0]?.places.length, 1);
    // Let stand, it is quiet there as well, worked out here or beside the main process.
    for (const on of [settled, { ...space(8), work: inlineWork }]) {
      await call("acknowledge_findings", on, { kind: "falls-through" });
      assert.deepEqual(await asked(on), []);
    }
  });
});

describe("the setting of the cell", () => {
  it("is empty until the user measured it, and takes 1 to 200 mm", () => {
    assert.equal(DEFAULT_SETTINGS.bedCell, null);
    const to = (bedCell: unknown) =>
      checkSettings(DEFAULT_SETTINGS, { bedCell });
    assert.equal(to("8,5").settings.bedCell, 8.5);
    assert.equal(to("").settings.bedCell, null);
    for (const wrong of ["0.5", "201", "wide"]) {
      assert.deepEqual(to(wrong).refused, ["bedCell"], wrong);
    }
  });
});
