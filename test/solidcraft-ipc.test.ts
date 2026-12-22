import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type {
  BuildResult,
  SolidcraftHost,
} from "../src/main/solidcraft/build.ts";
import {
  type ShownProject,
  type SolidcraftBuilt,
  solidcraftHandlers,
} from "../src/main/solidcraft/ipc.ts";
import { SolidcraftError } from "../src/main/solidcraft/link.ts";
import { DocumentError } from "../src/shared/document/model.ts";
import { textOf } from "../src/shared/i18n.ts";
import { boxDocument } from "./solidcraft-fakes.ts";

/** What a build gave, as SolidCraft built the box with Lid refused. */
const BUILT: BuildResult = {
  parts: 2,
  rebuilt: 0,
  kept: 2,
  incremental: true,
  thickness: 3,
  assembled: true,
  file: "/projects/Box.sc",
  spared: null,
  refused: [{ part: "Lid", why: "The sketch doesn't close." }],
  problems: [
    { kind: "body-missing", part: "Lid" },
    { kind: "loose-marks", plate: 0, plateName: "1", count: 2 },
  ],
  picture: null,
  views: [],
  joints: [],
};

/** The handler of the page's build, with a host that builds as it is told, noting what it was given. */
function handled(build: SolidcraftHost["build"], saved = true) {
  const handlers = new Map<string, () => Promise<SolidcraftBuilt>>();
  const given: unknown[] = [];
  const project: ShownProject = {
    document: boxDocument(),
    name: "Box",
    file: "/projects/Box.sc",
  };
  const host = {
    build: async (...args: Parameters<SolidcraftHost["build"]>) => {
      given.push(args);
      return build(...args);
    },
  } as SolidcraftHost;
  const library = [{ id: "plywood-3", thickness: 3 }];
  solidcraftHandlers(
    {
      handle: (channel: string, handler: () => Promise<SolidcraftBuilt>) =>
        handlers.set(channel, handler),
    } as never,
    host,
    async () => (saved ? project : null),
    () => library,
    () => textOf("de"),
  );
  const run = handlers.get("solidcraft-build");
  assert.ok(run);
  return { run, given, project, library };
}

describe("the build in SolidCraft from the menu File", () => {
  it("builds the design of the tab that shows, and says what it built, anew and kept, in the window's language", async () => {
    const { run, given, project, library } = handled(async () => BUILT);
    assert.deepEqual(await run(), {
      ok: true,
      parts: 2,
      rebuilt: 0,
      kept: 2,
      incremental: true,
      summary: "0 Teile neu gebaut, 2 unverändert übernommen.",
      assembled: true,
      file: "/projects/Box.sc",
      refused: ["Lid"],
      problems: [
        textOf("de")("solidcraft.problem.body-missing", { part: "Lid" }),
        textOf("de")("solidcraft.problem.loose-marks", {
          plate: 1,
          plateName: "1",
          count: 2,
        }),
      ],
    });
    assert.deepEqual(given, [
      [project.document, { name: "Box", file: "/projects/Box.sc", library }],
    ]);
  });

  it("says why SolidCraft built nothing: its own problem, or one of the design", async () => {
    const missing = handled(async () => {
      throw new SolidcraftError("missing", "SolidCraft isn't installed.");
    });
    assert.deepEqual(await missing.run(), {
      ok: false,
      problem: "missing",
      detail: "SolidCraft isn't installed.",
    });
    const closed = handled(async () => {
      throw new SolidcraftError("closed", "Connection closed");
    });
    assert.deepEqual(await closed.run(), {
      ok: false,
      problem: "closed",
      detail:
        "SolidCraft wurde beim Bauen geschlossen oder antwortete nicht mehr. Wähle noch einmal „In SolidCraft bauen (3D)“.",
    });
    const odd = handled(async () => {
      throw new DocumentError("Odd.");
    });
    assert.deepEqual(await odd.run(), {
      ok: false,
      problem: "design",
      detail: "Odd.",
    });
    // What Promptline knows itself, in the language of the window, without the tools of
    // the agent that the words for the chat name.
    const said = async (error: Error) => {
      const answer = await handled(async () => {
        throw error;
      }).run();
      assert.equal(answer.ok, false);
      return answer.ok ? "" : answer.detail;
    };
    assert.match(
      await said(
        new DocumentError("give it to place_parts", {
          key: "solidcraft.noThickness",
        }),
      ),
      /^Promptline weiß nicht, wie dick das Material ist\./,
    );
    assert.match(
      await said(
        new DocumentError("Nothing is cut out.", {
          key: "solidcraft.nothingCut",
        }),
      ),
      /^Nichts wird ausgeschnitten\./,
    );
    assert.match(
      await said(new SolidcraftError("start", "didn't open")),
      /^SolidCraft hat sein Fenster nicht innerhalb von 60 Sekunden geöffnet\./,
    );
  });

  it("builds nothing where the user didn't save a project without a file, and says why", async () => {
    let built = false;
    const unsaved = handled(async () => {
      built = true;
      return BUILT;
    }, false);
    assert.deepEqual(await unsaved.run(), {
      ok: false,
      problem: "design",
      detail: "Speichere das Projekt zuerst: Das 3D-Modell kommt daneben",
    });
    assert.equal(built, false);
  });
});
