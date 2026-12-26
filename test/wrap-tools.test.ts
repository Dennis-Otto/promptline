import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  type JobHooks,
  type Made,
  PictureJobs,
} from "../src/main/picture-jobs.ts";
import type { WrapAsk } from "../src/main/wrap-job.ts";
import { cupArtboard } from "../src/shared/document/cup.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Generated,
  type Picture,
} from "../src/shared/document/model.ts";
import { encodePng } from "../src/shared/png.ts";
import { hills } from "./wrap-pixels.ts";

const PNG = encodePng(hills(40, 16));
const URL = `data:image/png;base64,${Buffer.from(PNG).toString("base64")}`;

const run = async (workspace: Workspace, name: string, args: unknown) =>
  (TOOLS.find((tool) => tool.name === name) as (typeof TOOLS)[number]).run(
    workspace,
    args as never,
  );

/** A drawing on the X1 with a picture, Muster, and a client whose pictures a stand-in makes. */
function chat(extra: Partial<Workspace> = {}) {
  const history = new History(createDocument());
  history.commit({
    label: "Add a picture",
    author: { kind: "user" },
    operations: [
      {
        type: "add-object",
        layer: history.document.layers[0]?.id as string,
        index: 0,
        object: {
          id: "photo",
          kind: "image",
          name: "Muster",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 40,
          height: 16,
          src: URL,
        },
      },
    ],
  });
  const asked: { ask: WrapAsk; hooks: JobHooks }[] = [];
  const origins: Record<string, Generated> = {
    "/chat/round.png": { prompt: "Hügel", provider: "chatgpt", wraps: true },
  };
  const workspace: Workspace = {
    history,
    client: "codex",
    changed: () => {},
    attachment: () => PNG,
    origin: (file) => origins[file],
    startWrap: (ask, hooks = {}) => {
      asked.push({ ask, hooks });
      return ask.prompt === "nichts"
        ? { refused: "No picture model is chosen." }
        : { job: "pictures-1" };
    },
    ...extra,
  };
  return { workspace, asked, history };
}

const round = (history: History) =>
  Object.values(history.document.objects).filter(
    (object): object is Picture => object.kind === "image" && !!object.wraps,
  );

describe("make_wrap_picture", () => {
  it("starts a picture for the cup that it names, and lays it round the cup once it is there", async () => {
    const { workspace, asked, history } = chat({
      pictureModel: () => "nano-banana-3",
    });
    const answer = (await run(workspace, "make_wrap_picture", {
      prompt: "Hügel im Nebel",
      top: 80,
      length: 90,
      machine: "o1-rotary",
    })) as { job: string; width: number; height: number; estimate: number };
    assert.equal(answer.job, "pictures-1");
    assert.equal(answer.width, 251.33);
    assert.equal(answer.height, 90);
    // The picture and a bridge between its ends, at most.
    assert.ok(Math.abs(answer.estimate - 2 * 0.0336) < 0.001);
    assert.deepEqual(asked[0]?.ask, {
      prompt: "Hügel im Nebel",
      cup: { top: 80, bottom: 80, handle: 0 },
      length: 90,
      machine: "o1-rotary",
      edge: "full",
      join: "auto",
      style: undefined,
    });
    // Nothing came, or a file that nobody made: the drawing stays as it is.
    const ready = asked[0]?.hooks.ready as (made: Made) => void;
    const steps = history.steps.length;
    ready({ why: "Refused by its rules." });
    ready({ files: ["/chat/other.png"] });
    assert.equal(history.steps.length, steps);
    ready({ files: ["/chat/round.png"] });
    const [picture] = round(history);
    assert.equal(picture?.name, "Round the cup");
    assert.equal(history.document.artboard.machine, "o1-rotary");
    assert.equal(picture?.width, history.document.artboard.width);
    assert.ok(history.document.objects.photo);
  });

  it("joins the ends of a picture of the drawing or of the chat, in the place of the one that it was", async () => {
    const { workspace, asked, history } = chat();
    const artboard = cupArtboard(
      { top: 80, bottom: 60, handle: 40 },
      90,
      "o1-rotary",
    );
    history.commit({
      label: "Cup",
      author: { kind: "user" },
      operations: [{ type: "set-artboard", artboard }],
    });
    // The cup of the artboard, with what the call says of it.
    await run(workspace, "make_wrap_picture", { picture: "Muster" });
    assert.deepEqual(asked[0]?.ask.cup, { top: 80, bottom: 60, handle: 40 });
    assert.equal(asked[0]?.ask.length, 90);
    assert.equal(asked[0]?.ask.picture, URL);
    assert.equal(asked[0]?.ask.instead, "photo");
    asked[0]?.hooks.ready?.({ files: ["/chat/round.png"] });
    assert.equal(history.document.objects.photo, undefined);
    assert.equal(round(history)[0]?.name, "Muster");
    await run(workspace, "make_wrap_picture", {
      picture: "/chat/own.png",
      from: ["/chat/dog.png"],
      bottom: 70,
      handle: 0,
      length: 80,
      edge: "flowing",
      join: "here",
      place: false,
    });
    assert.deepEqual(asked[1]?.ask.cup, { top: 80, bottom: 70, handle: 0 });
    assert.equal(asked[1]?.ask.length, 80);
    assert.equal(asked[1]?.ask.instead, undefined);
    assert.deepEqual(asked[1]?.ask.from, [URL]);
    assert.deepEqual(
      [asked[1]?.ask.edge, asked[1]?.ask.join],
      ["flowing", "here"],
    );
    // It stays in the chat.
    assert.deepEqual(asked[1]?.hooks, {});
    // A cup of its own is straight and without a handle, unless the call says so.
    await run(workspace, "make_wrap_picture", { prompt: "Wald", top: 70 });
    assert.deepEqual(asked[2]?.ask.cup, { top: 70, bottom: 70, handle: 0 });
  });

  it("puts nothing on a drawing that the user left meanwhile", async () => {
    const stopped = AbortSignal.abort();
    const { workspace, asked, history } = chat({ signal: stopped });
    await run(workspace, "make_wrap_picture", {
      prompt: "Wald",
      top: 80,
      length: 90,
    });
    asked[0]?.hooks.ready?.({ files: ["/chat/round.png"] });
    assert.deepEqual(round(history), []);
  });

  it("says what it lacks", async () => {
    const { workspace } = chat();
    const refused = (args: object, why: RegExp, of = workspace) =>
      assert.rejects(async () => run(of, "make_wrap_picture", args), why);
    await refused({ prompt: "Wald" }, /lies round no cup: give top/);
    await refused({ prompt: "Wald", top: 80 }, /Give length/);
    await refused(
      { prompt: "nichts", top: 80, length: 90 },
      /No picture model is chosen/,
    );
    await refused(
      { prompt: "Wald", top: 80, length: 90 },
      /only the chat of Promptline does/,
      { ...workspace, startWrap: undefined },
    );
  });
});

describe("a picture that goes round, in the other tools", () => {
  it("says how its ends join once the agent waited for it", async () => {
    const pictureJobs = new PictureJobs(() => {});
    const join = {
      visible: false,
      tone: 0.4,
      line: 0.6,
      by: "here",
      shown: 0.9,
    } as const;
    const job = pictureJobs.start(1, async () => ({
      files: ["/chat/round.png"],
      join,
    }));
    const { workspace } = chat({ pictureJobs });
    const waited = JSON.stringify(
      await run(workspace, "wait_for_pictures", { job }),
    );
    assert.match(waited, /visible/);
  });

  it("stays one that goes round where it is added, and only one made for it takes its place so", async () => {
    const { workspace, history } = chat();
    const { id } = (await run(workspace, "add_picture", {
      file: "/chat/round.png",
      x: 0,
      y: 0,
      width: 40,
    })) as { id: string };
    const wraps = () => (history.document.objects[id] as Picture).wraps;
    assert.equal(wraps(), true);
    await run(workspace, "replace_picture", { id, file: "/chat/other.png" });
    assert.equal(wraps(), undefined);
    await run(workspace, "replace_picture", { id, file: "/chat/round.png" });
    assert.equal(wraps(), true);
  });
});
