import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  boxActionEdit,
  fieldEdit,
  inspect,
} from "../src/renderer/inspector.ts";
import {
  type BoxSize,
  boxProblem,
  boxRebuild,
  keptBox,
  MAX_FINGERS,
  selectedBox,
} from "../src/shared/document/box.ts";
import { packProject, unpackProject } from "../src/shared/document/file.ts";
import { History } from "../src/shared/document/history.ts";
import { DocumentError } from "../src/shared/document/model.ts";
import { apply, applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** A document with a box of 100 × 80 × 50 mm, and a way to call the tools. */
function withBox() {
  const space: Workspace = {
    history: new History(welcomeDocument()),
    client: "Test agent",
    changed: () => {},
  };
  const call = (name: string, args: Record<string, unknown>) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool);
    return tool.run(space, args as never) as {
      group: string;
      panels: string[];
    };
  };
  const added = call("add_finger_box", {
    width: 100,
    depth: 80,
    height: 50,
    thickness: 3,
    x: 20,
    y: 220,
  });
  return { space, call, added };
}

const bounds = () => [0, 0, 10, 10] as const;

describe("a box that keeps its numbers", () => {
  it("checks numbers, and keeps only those given", () => {
    const size = { width: 100, depth: 80, height: 50, thickness: 3 };
    assert.equal(boxProblem(size), null);
    assert.match(String(boxProblem(null)), /width, depth, height/);
    assert.match(String(boxProblem("box")), /width, depth, height/);
    assert.match(
      String(boxProblem({ ...size, width: "100" })),
      /width, depth, height/,
    );
    assert.match(
      String(boxProblem({ ...size, finger: Number.NaN })),
      /width, depth/,
    );
    assert.match(String(boxProblem({ ...size, lid: "yes" })), /width, depth/);
    assert.match(
      String(boxProblem({ ...size, width: 100_000, finger: 1 })),
      new RegExp(`at most ${MAX_FINGERS} fingers`),
    );
    assert.match(String(boxProblem({ ...size, width: 2 })), /too small/);
    assert.deepEqual(keptBox({ ...size, lid: undefined, kerf: 0.1 }), {
      ...size,
      kerf: 0.1,
    });
  });

  it("are kept by its group, which a step changes and undo brings back", () => {
    const { space, added } = withBox();
    const document = space.history.document;
    assert.deepEqual(document.groups?.[added.group]?.box, {
      width: 100,
      depth: 80,
      height: 50,
      thickness: 3,
    });
    // A new name keeps the numbers; numbers taken away leave a plain group.
    const renamed = applyAll(document, [
      { type: "update-group", id: added.group, patch: { name: "Kiste" } },
    ]);
    assert.equal(renamed.document.groups?.[added.group]?.box?.width, 100);
    const plain = apply(document, {
      type: "update-group",
      id: added.group,
      patch: { box: undefined },
    });
    assert.equal("box" in (plain.document.groups?.[added.group] ?? {}), false);
    assert.deepEqual(
      apply(plain.document, plain.inverse).document.groups?.[added.group],
      document.groups?.[added.group],
    );
    // Numbers that make no box are refused, on the way in and on a change.
    assert.throws(
      () =>
        apply(document, {
          type: "update-group",
          id: added.group,
          patch: { box: { width: 1, depth: 1, height: 1, thickness: 3 } },
        }),
      /The box of the group group-1 is wrong: The box is too small/,
    );
    assert.throws(
      () =>
        apply(document, {
          type: "add-group",
          group: { id: "g", name: "G", box: { width: 1 } as never },
        }),
      DocumentError,
    );
    // A project file keeps them.
    const file = packProject(document, "0.1.0");
    assert.deepEqual(
      unpackProject(file).groups?.[added.group]?.box,
      document.groups?.[added.group]?.box,
    );
  });

  it("draw its panels again in a row from the first, a lid added and taken away", () => {
    const { space, added } = withBox();
    const document = space.history.document;
    const size = document.groups?.[added.group]?.box as BoxSize;
    const wider = boxRebuild(document, added.group, {
      ...size,
      width: 120,
      lid: true,
    });
    assert.equal(wider.label, "Change Box 1");
    const changed = applyAll(document, wider.operations).document;
    const panels = Object.values(changed.objects).filter(
      (object) => object.group === added.group,
    );
    assert.deepEqual(
      panels.map((panel) => panel.name),
      [
        "Box 1 bottom",
        "Box 1 front",
        "Box 1 back",
        "Box 1 left",
        "Box 1 right",
        "Box 1 lid",
      ],
    );
    // The bottom, now 126 mm wide, then the front 5 mm to its right.
    assert.deepEqual(panels[0]?.transform, [1, 0, 0, 1, 20, 220]);
    assert.deepEqual(panels[1]?.transform, [1, 0, 0, 1, 151, 220]);
    assert.equal(changed.groups?.[added.group]?.box?.lid, true);
    // Without a lid again, the lid goes.
    const closed = boxRebuild(changed, added.group, {
      ...(changed.groups?.[added.group]?.box as BoxSize),
      lid: false,
    });
    const back = applyAll(changed, closed.operations).document;
    assert.equal(
      Object.values(back.objects).filter(
        (object) => object.group === added.group,
      ).length,
      5,
    );
    // No box, no panels, or numbers that make none.
    assert.throws(
      () => boxRebuild(document, "group-9", size),
      /no box with its panels/,
    );
    const empty = applyAll(
      document,
      added.panels.map((id) => ({ type: "remove-object", id }) as const),
    ).document;
    assert.throws(
      () => boxRebuild(empty, added.group, size),
      /no box with its panels/,
    );
    assert.throws(
      () => boxRebuild(document, added.group, { ...size, thickness: 0 }),
      RangeError,
    );
  });

  it("is selected as a whole, which the inspector shows and changes", () => {
    const { space, added } = withBox();
    const document = space.history.document;
    assert.equal(selectedBox(document, added.panels), added.group);
    assert.equal(selectedBox(document, added.panels.slice(1)), null);
    assert.equal(selectedBox(document, [...added.panels, "frame"]), null);
    assert.equal(selectedBox(document, ["frame"]), null);
    const grouped = applyAll(document, [
      { type: "add-group", group: { id: "plain", name: "Plain" } },
      { type: "update-object", id: "frame", patch: { group: "plain" } },
    ]).document;
    assert.equal(selectedBox(grouped, ["frame"]), null);
    const inspection = inspect(document, added.panels, bounds, "de");
    assert.equal(inspection.title, "Box 1");
    assert.equal(inspection.detail, "Box mit Fingerzinken");
    assert.deepEqual(
      inspection.fields.map((each) => each.key),
      [
        "boxWidth",
        "depth",
        "boxHeight",
        "thickness",
        "finger",
        "kerf",
        "x",
        "y",
      ],
    );
    assert.deepEqual(
      inspection.fields.slice(0, 6).map((each) => each.value),
      ["100", "80", "50", "3", "9", "0"],
    );
    assert.deepEqual(
      inspection.actions?.map((each) => [each.act, each.pressed]),
      [
        ["box:lid", false],
        ["box:hinged", false],
        ["box:outer", false],
        ["nest", undefined],
        ["nest:turn", undefined],
      ],
    );
    const deeper = fieldEdit(document, added.panels, "depth", "90", bounds);
    assert.ok(deeper && typeof deeper !== "string");
    assert.equal(
      applyAll(document, deeper.operations).document.groups?.[added.group]?.box
        ?.depth,
      90,
    );
    assert.match(
      String(fieldEdit(document, added.panels, "thickness", "0", bounds)),
      /larger than its material/,
    );
    assert.match(
      String(fieldEdit(document, added.panels, "kerf", "x", bounds)),
      /larger than its material/,
    );
    assert.equal(fieldEdit(document, ["frame"], "kerf", "1", bounds), null);
    // The buttons turn the lid and the outside sizes on and off.
    const lid = boxActionEdit(document, added.panels, "box:lid");
    assert.ok(lid && typeof lid !== "string");
    const withLid = applyAll(document, lid.operations).document;
    const panels = Object.values(withLid.objects)
      .filter((object) => object.group === added.group)
      .map((object) => object.id);
    assert.equal(panels.length, 6);
    assert.equal(inspect(withLid, panels, bounds).actions?.[0]?.pressed, true);
    // A lid on a hinge is a lid, without fingers; the lid off takes the hinge away.
    const hinged = boxActionEdit(document, added.panels, "box:hinged");
    assert.ok(hinged && typeof hinged !== "string");
    const withHinge = applyAll(document, hinged.operations).document;
    assert.deepEqual(
      [
        withHinge.groups?.[added.group]?.box?.lid,
        withHinge.groups?.[added.group]?.box?.hinged,
      ],
      [true, true],
    );
    const hingedPanels = Object.values(withHinge.objects)
      .filter((object) => object.group === added.group)
      .map((object) => object.id);
    assert.equal(
      inspect(withHinge, hingedPanels, bounds).actions?.[1]?.pressed,
      true,
    );
    const lidOff = boxActionEdit(withHinge, hingedPanels, "box:lid");
    assert.ok(lidOff && typeof lidOff !== "string");
    const without = applyAll(withHinge, lidOff.operations).document;
    assert.deepEqual(
      [
        without.groups?.[added.group]?.box?.lid,
        without.groups?.[added.group]?.box?.hinged,
      ],
      [false, false],
    );
    const unhinged = boxActionEdit(withHinge, hingedPanels, "box:hinged");
    assert.ok(unhinged && typeof unhinged !== "string");
    assert.deepEqual(
      [
        applyAll(withHinge, unhinged.operations).document.groups?.[added.group]
          ?.box?.lid,
        applyAll(withHinge, unhinged.operations).document.groups?.[added.group]
          ?.box?.hinged,
      ],
      [true, false],
    );
    const small = boxRebuild(document, added.group, {
      width: 7,
      depth: 7,
      height: 7,
      thickness: 3,
    });
    const smallBox = applyAll(document, small.operations).document;
    assert.match(
      String(boxActionEdit(smallBox, added.panels, "box:outer", "de")),
      /größer als ihr Material/,
    );
    assert.equal(boxActionEdit(document, added.panels, "box:other"), null);
    assert.equal(boxActionEdit(document, ["frame"], "box:lid"), null);
  });

  it("changes from the chat by its name or id, only the numbers given", () => {
    const { space, call, added } = withBox();
    const changed = call("update_box", { group: "Box 1", lid: true });
    assert.equal(changed.group, added.group);
    assert.equal(changed.panels.length, 6);
    assert.deepEqual(space.history.document.groups?.[added.group]?.box, {
      width: 100,
      depth: 80,
      height: 50,
      thickness: 3,
      lid: true,
    });
    call("update_box", { group: added.group, height: 60 });
    assert.equal(space.history.document.groups?.[added.group]?.box?.height, 60);
    assert.throws(() => call("update_box", { group: "Frame" }), /no box Frame/);
    // A document without groups has no box either.
    const tool = TOOLS.find((each) => each.name === "update_box");
    const bare: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
    };
    assert.equal(bare.history.document.groups, undefined);
    assert.throws(() => tool?.run(bare, { group: "Box 1" } as never), /no box/);
    assert.throws(
      () => call("update_box", { group: "Box 1", width: 1 }),
      DocumentError,
    );
  });
});
