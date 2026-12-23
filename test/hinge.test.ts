import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { fieldEdit, inspect } from "../src/renderer/inspector.ts";
import { generatedEdit } from "../src/renderer/tools/shapes.ts";
import { transformEdit } from "../src/renderer/tools/transform.ts";
import { checkDocument } from "../src/shared/document/check.ts";
import {
  generatorPath,
  generatorProblem,
  MAX_SLITS,
} from "../src/shared/document/generator.ts";
import { History } from "../src/shared/document/history.ts";
import type { Path } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const hinge = {
  type: "hinge",
  width: 4,
  height: 10,
  slit: 6,
  bridge: 2,
  spacing: 2,
} as const;
const bounds = () => [0, 0, 1, 1] as const;

describe("a living hinge", () => {
  it("fills its area with columns of slits, every other one half a period on", () => {
    assert.equal(
      generatorPath(hinge),
      "M0 0 L0 6 M0 8 L0 10 M2 0 L2 2 M2 4 L2 10 M4 0 L4 6 M4 8 L4 10",
    );
  });

  it("refuses lengths of nothing, bridges as long as the slits, and too many slits", () => {
    assert.equal(generatorProblem(hinge), null);
    assert.match(
      String(generatorProblem({ ...hinge, spacing: 0 })),
      /more than 0 mm/,
    );
    assert.match(
      String(generatorProblem({ ...hinge, bridge: 6 })),
      /shorter than its slits/,
    );
    assert.match(
      String(generatorProblem({ ...hinge, width: 10_000, height: 10_000 })),
      new RegExp(`at most ${MAX_SLITS} slits`),
    );
  });

  it("comes from the canvas to cut, and changes in the inspector", () => {
    const welcome = welcomeDocument();
    const made = generatedEdit(welcome, "hinge", [10, 20]);
    assert.equal(made?.label, "Draw a living hinge");
    const document = applyAll(welcome, made?.operations ?? []).document;
    const added = document.objects["path-1"] as Path;
    assert.equal(added.process, "cut");
    assert.equal(added.style.stroke, "#e03131");
    assert.equal(added.generator?.type, "hinge");
    // Open lines by their nature: the check doesn't count them as open cuts.
    assert.equal(
      checkDocument(document).some(
        (finding) =>
          finding.kind === "open-cut" && finding.ids.includes("path-1"),
      ),
      false,
    );
    const inspection = inspect(document, ["path-1"], bounds, "de");
    assert.equal(inspection.detail, "Biegescharnier");
    assert.deepEqual(
      inspection.fields.slice(0, 3).map((each) => [each.key, each.value]),
      [
        ["slit", "15"],
        ["bridge", "3"],
        ["spacing", "2"],
      ],
    );
    const longer = fieldEdit(document, ["path-1"], "slit", "20", bounds);
    assert.ok(longer && typeof longer !== "string");
    const changed = applyAll(document, longer.operations).document.objects[
      "path-1"
    ] as Path;
    assert.equal(
      changed.generator?.type === "hinge" && changed.generator.slit,
      20,
    );
    assert.match(
      String(fieldEdit(document, ["path-1"], "bridge", "30", bounds)),
      /bridges shorter/,
    );
  });

  it("fills a new area when scaled, and becomes plain lines where it can't", () => {
    const welcome = welcomeDocument();
    const document = applyAll(
      welcome,
      generatedEdit(welcome, "hinge", [0, 0])?.operations ?? [],
    ).document;
    const scale = (sx: number, sy: number) =>
      applyAll(
        document,
        transformEdit(
          document,
          ["path-1"],
          [sx, 0, 0, sy, 0, 0],
          "Scale",
          (d) => `${d} `,
        )?.operations ?? [],
      ).document.objects["path-1"] as Path;
    const wider = scale(2, 1.5);
    assert.deepEqual(wider.generator, {
      type: "hinge",
      width: 100,
      height: 60,
      slit: 15,
      bridge: 3,
      spacing: 2,
    });
    assert.equal(wider.d, generatorPath(wider.generator as never));
    assert.equal(scale(1000, 1000).generator, undefined);
  });

  it("comes from the chat, with its lengths or those of plywood", () => {
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "add_shape");
    assert.ok(tool);
    const call = (args: Record<string, unknown>) =>
      tool.run(space, args as never) as { id: string };
    const plain = call({ kind: "hinge", x: 10, y: 10 });
    const sized = call({
      kind: "hinge",
      x: 10,
      y: 60,
      width: 30,
      height: 20,
      slit: 10,
      bridge: 2,
      spacing: 1.5,
    });
    const objects = space.history.document.objects;
    assert.deepEqual((objects[plain.id] as Path).generator, {
      type: "hinge",
      width: 50,
      height: 40,
      slit: 15,
      bridge: 3,
      spacing: 2,
    });
    assert.equal(
      (objects[sized.id] as Path).generator?.type === "hinge" &&
        ((objects[sized.id] as Path).generator as { spacing: number }).spacing,
      1.5,
    );
  });
});
