import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type {
  BuildResult,
  SolidcraftHost,
  ViewAsk,
} from "../src/main/solidcraft/build.ts";
import {
  chatProgress,
  type SolidcraftJobEvent,
} from "../src/main/solidcraft/progress.ts";
import { boxDocument } from "./solidcraft-fakes.ts";

const BUILT = { parts: 2 } as BuildResult;

/** SolidCraft that builds two parts and checks them, or fails where told. */
function host(fails = false): SolidcraftHost {
  return {
    status: async () => ({ installed: true, running: true }),
    busy: () => null,
    idle: async () => {},
    build: async (_document, project) => {
      project.progress?.(1, 2, "Lid");
      project.progress?.(2, 2, "Front");
      project.stage?.("check");
      if (fails) {
        throw new Error("SolidCraft closed.");
      }
      return BUILT;
    },
    view: async () => ({ view: {} as never, built: null }),
    readBack: async () => ({ parts: [], added: [], thickness: 3 }),
  };
}

describe("the row of a build in SolidCraft in the chat", () => {
  it("shows how many parts it built and what it does then, and goes once it is done", async () => {
    const rows: SolidcraftJobEvent[] = [];
    const told: string[] = [];
    const solid = chatProgress(host(), (row) => rows.push(row));
    const built = await solid.build(boxDocument(), {
      name: "Box",
      file: null,
      library: [],
      progress: (done, total, part) => told.push(`${done}/${total} ${part}`),
      stage: (stage) => told.push(stage),
    });
    assert.equal(built, BUILT);
    // What the build tells goes on to whoever asked for it too.
    assert.deepEqual(told, ["1/2 Lid", "2/2 Front", "check"]);
    assert.ok(rows.every((row) => row.id === "solidcraft-1"));
    assert.deepEqual(
      rows.map(({ state, done, total, part, stage }) => [
        state,
        done,
        total,
        part,
        stage,
      ]),
      [
        ["running", 0, 0, null, null],
        ["running", 1, 2, "Lid", null],
        ["running", 2, 2, "Front", null],
        ["running", 2, 2, "Front", "check"],
        ["done", 2, 2, "Front", "check"],
      ],
    );
  });

  it("goes where the build fails, and shows a view's build of its own", async () => {
    const rows: SolidcraftJobEvent[] = [];
    const solid = chatProgress(host(true), (row) => rows.push(row));
    const project = { name: "Box", file: null, library: [] };
    await assert.rejects(solid.build(boxDocument(), project), /closed/);
    assert.equal(rows.at(-1)?.state, "done");
    await solid.view(boxDocument(), project, {} as ViewAsk);
    assert.deepEqual(
      rows.slice(-2).map((row) => [row.id, row.kind, row.state]),
      [
        ["solidcraft-2", "view", "running"],
        ["solidcraft-2", "view", "done"],
      ],
    );
    // What the host does otherwise stays as it is.
    assert.equal(solid.busy(), null);
  });
});
