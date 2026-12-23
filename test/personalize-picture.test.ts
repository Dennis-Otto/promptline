import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  designPrompt,
  MAX_NAMES,
} from "../src/main/mcp/picture-maker-tools.ts";
import { INSTRUCTIONS } from "../src/main/mcp/server.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { PictureJobs } from "../src/main/picture-jobs.ts";
import { History } from "../src/shared/document/history.ts";
import {
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const PNG = new Uint8Array([137, 80, 78, 71]);
/** A picture of the chat: a PNG of one pixel. */
const DOT = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);
const personalize = TOOLS.find((each) => each.name === "personalize_picture");

/** The welcome with a picture of a sign and a group of the star and the circle. */
function signs(): Document {
  return applyAll(welcomeDocument(), [
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "sign",
        name: "Schild",
        kind: "image",
        transform: [1, 0, 0, 1, 10, 10],
        style: DEFAULT_STYLE,
        process: null,
        width: 40,
        height: 20,
        src: "data:image/png;base64,AAAA",
      } as DrawObject,
    },
    { type: "add-group", group: { id: "group-1", name: "Muster" } },
    { type: "update-object", id: "star", patch: { group: "group-1" } },
    { type: "update-object", id: "circle", patch: { group: "group-1" } },
  ]).document;
}

/** A workspace whose picture model answers at once, and what it was asked. */
function workspace(
  document = signs(),
  jobs = true,
  other: Partial<Workspace> = {},
) {
  const asked: { prompt: string; count: number; from: readonly string[] }[] =
    [];
  const drawn: unknown[] = [];
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: () => {},
    generate: async (prompt, count, from) => {
      asked.push({ prompt, count, from });
      return { files: [`/pictures/${asked.length}.png`] };
    },
    picture: async (_document, dpi, _look, view) => {
      drawn.push({ dpi, view });
      return PNG;
    },
    attachment: () => DOT,
    pictureJobs: jobs ? new PictureJobs(() => {}) : undefined,
    ...other,
  };
  const run = async (args: Record<string, unknown>) =>
    (await personalize?.run(space, args as never)) as {
      made: { name: string; job?: string; files?: string[] }[];
      left: string[];
    };
  return { space, asked, drawn, run };
}

describe("a design made anew for other names", () => {
  it("makes the first name as a sample from a picture, and the rest after it", async () => {
    const { asked, run } = workspace();
    assert.deepEqual(
      await run({ template: "Schild", names: ["Anna", "Ben", "Cleo"] }),
      { made: [{ name: "Anna", job: "pictures-1" }], left: ["Ben", "Cleo"] },
    );
    assert.deepEqual(
      await run({
        template: "sign",
        names: ["Ben", "Cleo"],
        all: true,
        count: 3,
        prompt: "Keep the paw prints.",
      }),
      {
        made: [
          { name: "Ben", job: "pictures-2" },
          { name: "Cleo", job: "pictures-3" },
        ],
        left: [],
      },
    );
    // Each name a request of its own, from the picture as it is.
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(
      asked.map(({ count, from }) => [count, from]),
      [
        [2, ["data:image/png;base64,AAAA"]],
        [3, ["data:image/png;base64,AAAA"]],
        [3, ["data:image/png;base64,AAAA"]],
      ],
    );
    assert.equal(asked[1]?.prompt, designPrompt("Ben", "Keep the paw prints."));
    assert.match(
      designPrompt("Anna"),
      /"Anna" in place of its own words, written the way the picture writes them\. Black shapes/,
    );
    assert.equal(MAX_NAMES, 30);
  });

  it("draws a group or a drawing as a picture first, or takes one of the chat", async () => {
    const { asked, drawn, run } = workspace();
    await run({ template: "Muster", names: ["Anna"] });
    await run({ template: "/chat/1/Probe.png", names: ["Ben"] });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(
      asked[0]?.from[0],
      `data:image/png;base64,${Buffer.from(PNG).toString("base64")}`,
    );
    assert.match(asked[1]?.from[0] as string, /^data:image\/png;base64,/);
    assert.equal(drawn.length, 1);
    const [{ view }] = drawn as [{ view: { region: { width: number } } }];
    assert.ok(view.region.width > 0);
    // A text without the outlines of its letters takes the whole artboard.
    const bare = applyAll(signs(), [
      { type: "update-object", id: "title", patch: { d: undefined } },
    ]).document;
    const words = workspace(bare);
    await words.run({ template: "title", names: ["Anna"] });
    assert.deepEqual(words.drawn, [
      {
        dpi: (768 * 25.4) / 300,
        view: { region: { x: 0, y: 0, width: 300, height: 200 }, shrunk: true },
      },
    ]);
  });

  it("waits for each name where the app runs no jobs, and says why it can't", async () => {
    const { run } = workspace(signs(), false);
    assert.deepEqual(await run({ template: "sign", names: ["Anna"] }), {
      made: [{ name: "Anna", files: ["/pictures/1.png"] }],
      left: [],
    });
    const failing = workspace(signs(), false, {
      generate: async () => ({ why: "it is off" }),
    });
    await assert.rejects(
      failing.run({ template: "sign", names: ["Anna"] }),
      /The picture model made no picture: it is off/,
    );
    const mute = workspace(signs(), true, { generate: undefined });
    await assert.rejects(
      mute.run({ template: "sign", names: ["Anna"] }),
      /generates no pictures/,
    );
    const blind = workspace(signs(), true, { picture: undefined });
    await assert.rejects(
      blind.run({ template: "Muster", names: ["Anna"] }),
      /takes the window of Promptline/,
    );
    const closed = workspace(signs(), true, {
      picture: async () => ({ unavailable: "it is closed" }),
    });
    await assert.rejects(
      closed.run({ template: "Muster", names: ["Anna"] }),
      /The window drew no picture of the template: it is closed\./,
    );
  });
});

describe("the rules for the agent", () => {
  it("say how a turn goes well, from what went wrong before", () => {
    for (const rule of [
      /"selber"/,
      /the user chooses: don't take one yourself/,
      /Parts to cut out go on a layer that cuts/,
      /open_in_xtool, or save_xtool_files/,
      /Say that a design is done only after you checked it/,
      /reserve_area/,
      /personalize_picture/,
      /acknowledge_findings/,
      /render_preview and a region around it/,
      /The length of a word, a name or a line of letters is its width/,
    ]) {
      assert.match(INSTRUCTIONS, rule);
    }
  });
});
