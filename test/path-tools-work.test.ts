import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inlineWork, type Work } from "../src/main/work/jobs.ts";
import { withSource } from "../src/shared/document/acknowledge.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { normalizeEdit } from "../src/shared/document/normalize.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { smoothEdit } from "../src/shared/document/smooth-path.ts";
import { svgFilesEdit } from "../src/shared/document/svg-files.ts";

/** A drawing of paths, with a picture whose pixels no job may be sent. */
function drawing(): Document {
  const drawn = (id: string, d: string) => ({
    type: "add-object" as const,
    layer: "layer-1",
    index: 0,
    object: {
      id,
      kind: "path",
      name: id,
      transform: [1, 0, 0, 1, 0, 0],
      style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
      process: null,
      d,
    } as DrawObject,
  });
  return applyAll(createDocument({ width: 200, height: 200 }), [
    drawn(
      "stairs",
      "M0 0 L0.2 0 L0.2 0.2 L0.4 0.2 L0.4 0.4 L9 0.4 L9 9 L0 9 Z",
    ),
    drawn("again", "M20 20 L30 20 L30 30 L20 30 Z"),
    drawn("twice", "M20 20 L30 20 L30 30 L20 30 Z"),
    {
      ...drawn("photo", ""),
      object: {
        id: "photo",
        kind: "image",
        name: "photo",
        transform: [1, 0, 0, 1, 50, 50],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: 10,
        height: 10,
        src: `data:image/png;base64,${"A".repeat(4000)}`,
      } as DrawObject,
    },
  ]).document;
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="40mm" height="20mm" viewBox="0 0 40 20"><path d="M1 1h0.2v0.2h-0.2z" stroke="#f00" fill="none"/><path d="M5 5h10v10h-10z" stroke="#f00" fill="none"/></svg>`;

/** A workspace whose jobs go to a thread, as copies, each noted; `meanwhile` runs as one is worked on. */
function workspace(meanwhile: (space: Workspace) => void = () => {}) {
  const jobs: string[] = [];
  const work: Work = {
    run: async (job, input, progress) => {
      const sent = JSON.stringify(input);
      assert.ok(!sent.includes("AAAA"), `${job} got the pixels of a picture`);
      jobs.push(job);
      const made = await inlineWork.run(job, structuredClone(input), progress);
      meanwhile(space);
      return structuredClone(made);
    },
  };
  const space: Workspace = {
    history: new History(drawing()),
    client: "Test agent",
    changed: () => {},
    attachment: () => Buffer.from(svg),
    work,
  };
  const call = async (name: string, args: Record<string, unknown>) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return (await tool.run(space, args as never)) as Record<string, unknown>;
  };
  return { space, call, jobs };
}

/** A step of the user, as one that comes while the thread works. */
const userStep = (space: Workspace, x: number) =>
  space.history.commit({
    label: "Move",
    author: { kind: "user" },
    operations: [
      {
        type: "update-object",
        id: "again",
        patch: { transform: [1, 0, 0, 1, x, 0] },
      },
    ],
  });

describe("the tools of many paths", () => {
  it("work in the thread of the work, without the pixels of the pictures, and make the same step", async () => {
    const before = drawing();
    const smooth = workspace();
    await smooth.call("smooth_path", { ids: ["stairs"], tolerance: 0.3 });
    assert.deepEqual(smooth.jobs, ["smooth"]);
    assert.deepEqual(
      smooth.space.history.steps.at(-1)?.operations,
      smoothEdit(before, ["stairs"], 0.3)?.operations,
    );

    const clean = workspace();
    await clean.call("normalize_paths", { check: true });
    await clean.call("normalize_paths", {});
    assert.deepEqual(clean.jobs, ["pathTrouble", "normalize", "pathTrouble"]);
    assert.deepEqual(
      clean.space.history.steps.at(-1)?.operations,
      normalizeEdit(before)?.operations,
    );

    const placed = workspace();
    const answer = await placed.call("import_svg", {
      files: ["/chat/tag.svg"],
      own_size: true,
      x: 100,
    });
    assert.deepEqual(placed.jobs, ["svgFiles"]);
    const made = svgFilesEdit(
      before,
      [{ name: "tag.svg", markup: svg }],
      null,
      { x: 100 },
    );
    assert.deepEqual(answer.groups, made.groups);
    // With what the check says of a shape too small, which came so with the file.
    const step = placed.space.history.steps.at(-1);
    assert.deepEqual(step?.operations, withSource(before, made.operations));
    assert.equal(step?.operations.at(-1)?.type, "set-check");
  });

  it("begin again with the drawing as it is where the user changed it meanwhile", async () => {
    let moved = 0;
    const { space, call, jobs } = workspace((space) => {
      if (moved === 0) {
        moved = 1;
        userStep(space, 60);
      }
    });
    await call("normalize_paths", {});
    // The square that the user moved off the other is no line on it any more.
    assert.deepEqual(jobs, ["normalize", "normalize"]);
    assert.deepEqual(
      space.history.steps.map((step) => step.label),
      ["Move"],
    );
    assert.ok(space.history.document.objects.twice);
  });

  it("change nothing where the drawing changes each time", async () => {
    let at = 0;
    const { space, call, jobs } = workspace((space) => {
      at += 1;
      userStep(space, at);
    });
    await assert.rejects(
      call("smooth_path", { ids: ["stairs"], tolerance: 0.3 }),
      /The drawing changed while this was worked out, so nothing was done/,
    );
    assert.equal(jobs.length, 3);
    assert.ok(space.history.steps.every((step) => step.label === "Move"));
  });
});
