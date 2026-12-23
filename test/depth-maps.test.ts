import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { type DepthHost, makeDepthMap } from "../src/main/depth-maps.ts";
import { DepthModelError } from "../src/main/depth-model.ts";
import type { AskGeometry } from "../src/main/geometry.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { type JobEvent, PictureJobs } from "../src/main/picture-jobs.ts";
import { standInPictures } from "../src/main/pictures.ts";
import type { DepthLook } from "../src/shared/depth-look.ts";
import {
  DEPTH_PROMPT,
  depthEdit,
  remadeDepthEdit,
} from "../src/shared/document/depth.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type Picture,
} from "../src/shared/document/model.ts";
import type { Operation } from "../src/shared/document/operations.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import type { GeometryRequest } from "../src/shared/geometry-request.ts";
import { tempFolder } from "./temp.ts";

const PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

/** A document with a picture and a rectangle. */
function sample(): Document {
  return applyAll(createDocument({ width: 100, height: 100 }), [
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "photo",
        kind: "image",
        name: "Muster",
        transform: [1, 0, 0, 1, 10, 10],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: 20,
        height: 10,
        src: PIXEL,
      },
    },
    {
      type: "add-object",
      layer: "layer-1",
      index: 1,
      object: {
        id: "box",
        kind: "rect",
        name: "Probe",
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        width: 5,
        height: 5,
        cornerRadius: 0,
      },
    },
  ]).document;
}

/** The window, which makes the step of a depth map as the page does, with a map of its own. */
function fakeWindow(asked: GeometryRequest[]): AskGeometry {
  return async (request, document) => {
    asked.push(request);
    if (request.kind !== "depth") {
      return null;
    }
    const made = {
      src: request.drawn ?? "data:image/png;base64,bWFw",
      engraved: null,
      method: request.method,
      invert: request.invert,
    };
    const edit = request.replace
      ? remadeDepthEdit(document, request.replace, made)
      : depthEdit(
          document,
          request.ids[0] as string,
          made,
          "Depth map of Muster",
        );
    return edit && { label: edit.label, operations: edit.operations };
  };
}

/** A host for depth maps with a history, a window, a model and what it shows. */
function host(extra: Partial<DepthHost> = {}) {
  const history = new History(sample());
  const asked: GeometryRequest[] = [];
  const looks: (DepthLook | null)[] = [];
  const steps: string[] = [];
  const commit = (label: string, operations: Operation[]) => {
    steps.push(label);
    history.commit({ label, author: { kind: "user" }, operations });
  };
  const space: DepthHost = {
    history,
    geometry: fakeWindow(asked),
    depthModel: {
      bytes: async (progress) => {
        progress(10, 27);
        progress(27, 27);
        return new Uint8Array();
      },
    },
    showDepth: (look) => looks.push(look),
    now: () => 5000,
    ...extra,
  };
  return { space, history, asked, looks, steps, commit };
}

/** Waits until something holds, as a job in the background ends. */
async function until(holds: () => boolean) {
  for (let tries = 0; tries < 200 && !holds(); tries += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.ok(holds());
}

describe("making a depth map", () => {
  it("downloads the model, has the window estimate it, makes it one step and shows each stage", async () => {
    const { space, history, asked, looks, steps, commit } = host();
    const made = await makeDepthMap(space, { id: "photo" }, commit);
    assert.deepEqual(made, { id: "image-1", method: "local" });
    assert.deepEqual(asked, [
      { kind: "depth", ids: ["photo"], method: "local", invert: false },
    ]);
    assert.deepEqual(steps, ["Make a depth map of Muster"]);
    assert.equal(
      (history.document.objects["image-1"] as Picture).name,
      "Depth map of Muster",
    );
    assert.deepEqual(looks, [
      { kind: "download", received: 10, total: 27 },
      { kind: "download", received: 27, total: 27 },
      { kind: "estimating" },
      { kind: "done", id: "image-1", method: "local" },
    ]);
  });

  it("makes a depth map again in its place, inverted as it was unless asked", async () => {
    const { space, history, asked, steps, commit } = host();
    await makeDepthMap(space, { id: "photo", invert: true }, commit);
    const again = await makeDepthMap(space, { id: "image-1" }, commit);
    assert.deepEqual(again, { id: "image-1", method: "local" });
    assert.deepEqual(asked[1], {
      kind: "depth",
      ids: ["photo"],
      method: "local",
      invert: true,
      replace: "image-1",
    });
    await makeDepthMap(space, { id: "image-1", invert: false }, commit);
    assert.equal(asked[2]?.kind === "depth" && asked[2].invert, false);
    assert.equal(
      steps.at(-1),
      "Remake Depth map of Muster here on the computer",
    );
    assert.equal(Object.keys(history.document.objects).length, 3);
  });

  it("says why there is none: no picture, no window, no model, or a window that made none", async () => {
    const { space, looks, commit } = host();
    await assert.rejects(
      makeDepthMap(space, { id: "box" }, commit),
      /Probe is no picture/,
    );
    await assert.rejects(
      makeDepthMap({ ...space, geometry: undefined }, { id: "photo" }, commit),
      /takes the window of Promptline/,
    );
    await assert.rejects(
      makeDepthMap(
        { ...space, depthModel: undefined },
        { id: "photo" },
        commit,
      ),
      /no model of depth maps.*method picture-model/,
    );
    looks.length = 0;
    await assert.rejects(
      makeDepthMap(
        { ...space, geometry: async () => null },
        { id: "photo" },
        commit,
      ),
      /The window made no depth map, as it couldn't read the picture\./,
    );
    assert.deepEqual(looks.at(-1), { kind: "failed", reason: "window" });
    await assert.rejects(
      makeDepthMap(
        { ...space, geometry: async () => ({ unavailable: "it is closed" }) },
        { id: "photo" },
        commit,
      ),
      /The window made no depth map: it is closed\./,
    );
    // A depth map whose picture is gone can't be made again.
    const { space: other, history, commit: commitOther } = host();
    await makeDepthMap(other, { id: "photo" }, commitOther);
    history.commit({
      label: "Remove",
      author: { kind: "user" },
      operations: [{ type: "remove-object", id: "photo" }],
    });
    await assert.rejects(
      makeDepthMap(other, { id: "image-1" }, commitOther),
      /was made from is gone/,
    );
  });

  it("says why the model didn't come, and that the picture model makes one too", async () => {
    for (const reason of ["offline", "mismatch"] as const) {
      const { space, looks, commit } = host({
        depthModel: {
          bytes: async () => {
            throw new DepthModelError(reason, `No model (${reason}).`);
          },
        },
      });
      await assert.rejects(
        makeDepthMap(space, { id: "photo" }, commit),
        new RegExp(`No model \\(${reason}\\)`),
      );
      assert.deepEqual(looks, [{ kind: "failed", reason }]);
    }
    const { space, looks, commit } = host({
      depthModel: {
        bytes: async () => {
          throw new Error("disk full");
        },
      },
    });
    await assert.rejects(
      makeDepthMap(space, { id: "photo" }, commit),
      /disk full/,
    );
    // The bar says so too, where it stayed at the download before.
    const broke = { kind: "failed", reason: "broke", why: "disk full" };
    assert.deepEqual(looks, [broke]);
    // So does a step that the drawing refuses.
    const refused = host();
    await assert.rejects(
      makeDepthMap(refused.space, { id: "photo" }, () => {
        throw new Error("The layer is locked.");
      }),
      /The layer is locked/,
    );
    assert.deepEqual(refused.looks.at(-1), {
      ...broke,
      why: "The layer is locked.",
    });
  });

  it("works without a window to tell, and by the clock of the app", async () => {
    const { space, commit } = host({ showDepth: undefined, now: undefined });
    assert.deepEqual(await makeDepthMap(space, { id: "photo" }, commit), {
      id: "image-1",
      method: "local",
    });
    await assert.rejects(
      makeDepthMap(
        { ...space, geometry: async () => null },
        { id: "photo" },
        commit,
      ),
      /made no depth map/,
    );
    const prompts: string[] = [];
    const drawn = await makeDepthMap(
      {
        ...space,
        generate: async (prompt) => {
          prompts.push(prompt);
          return { files: ["drawn.png"] };
        },
        attachment: () => new Uint8Array([137, 80, 78, 71]),
      },
      { id: "photo", method: "picture-model" },
      commit,
    );
    assert.deepEqual(drawn, { id: "image-2", method: "picture-model" });
    assert.deepEqual(prompts, [DEPTH_PROMPT]);
  });
});

describe("a depth map by the picture model", () => {
  /** A picture model that makes one picture of the pictures it is given, or none. */
  function pictureModel(made: { files: string[] } | { why: string }) {
    const asked: { prompt: string; count: number; from: readonly string[] }[] =
      [];
    return {
      asked,
      generate: async (
        prompt: string,
        count: number,
        from: readonly string[],
      ) => {
        asked.push({ prompt, count, from });
        return made;
      },
    };
  }
  const read = (file: string) =>
    file === "drawn.png"
      ? new Uint8Array(
          Buffer.from(PIXEL.slice(PIXEL.indexOf(",") + 1), "base64"),
        )
      : new Uint8Array();

  it("draws it in the background as a job of pictures, then makes it one step", async () => {
    const events: JobEvent[] = [];
    const jobs = new PictureJobs((event) => events.push(event));
    const model = pictureModel({ files: ["drawn.png"] });
    const { space, asked, looks, steps, commit } = host({
      generate: model.generate,
      attachment: read,
      pictureJobs: jobs,
      pictureModel: () => "chatgpt",
    });
    const made = await makeDepthMap(
      space,
      { id: "photo", method: "picture-model" },
      commit,
    );
    assert.deepEqual(made, { job: "pictures-1", from: "photo" });
    assert.deepEqual(looks, [{ kind: "drawing", started: 5000 }]);
    await jobs.wait("pictures-1");
    await until(() => steps.length === 1);
    assert.deepEqual(model.asked, [
      { prompt: DEPTH_PROMPT, count: 1, from: [PIXEL] },
    ]);
    assert.deepEqual(asked, [
      {
        kind: "depth",
        ids: ["photo"],
        method: "picture-model",
        invert: false,
        drawn: PIXEL,
      },
    ]);
    assert.deepEqual(looks.at(-1), {
      kind: "done",
      id: "image-1",
      method: "picture-model",
    });
    assert.deepEqual(
      events.map((event) => event.state),
      ["running", "done"],
    );
  });

  it("starts from the picture as it came, and remakes a local depth map in its place", async () => {
    const model = pictureModel({ files: ["drawn.png"] });
    const { space, history, asked, steps, commit } = host({
      generate: model.generate,
      attachment: read,
    });
    history.commit({
      label: "Engrave",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "photo",
          patch: {
            original: PIXEL,
            src: "data:image/png;base64,ZG90cw==",
            raster: { mode: "atkinson" },
          },
        },
      ],
    });
    await makeDepthMap(space, { id: "photo" }, commit);
    const again = await makeDepthMap(
      space,
      { id: "image-1", method: "picture-model" },
      commit,
    );
    assert.deepEqual(again, { id: "image-1", method: "picture-model" });
    assert.deepEqual(model.asked[0]?.from, [PIXEL]);
    assert.equal(asked[1]?.kind === "depth" && asked[1].replace, "image-1");
    assert.equal(
      steps.at(-1),
      "Remake Depth map of Muster with the picture model",
    );
  });

  it("says why it can't: no picture model here, one that is off, one that made none, a picture gone", async () => {
    const { space, looks, commit } = host();
    await assert.rejects(
      makeDepthMap(space, { id: "photo", method: "picture-model" }, commit),
      /no picture model: only the chat of Promptline has one\. make_depth_map with method local/,
    );
    const off = host({
      generate: pictureModel({ files: [] }).generate,
      attachment: read,
      pictureModel: () => "off",
    });
    await assert.rejects(
      makeDepthMap(
        off.space,
        { id: "photo", method: "picture-model" },
        off.commit,
      ),
      /The picture model is off: the user chooses one under the chat\. make_depth_map with method local/,
    );
    assert.deepEqual(off.looks, [{ kind: "failed", reason: "picture-off" }]);
    const none = host({
      generate: pictureModel({ why: "The quota is used up." }).generate,
      attachment: read,
    });
    await assert.rejects(
      makeDepthMap(
        none.space,
        { id: "photo", method: "picture-model" },
        none.commit,
      ),
      /made no depth map: The quota is used up\. make_depth_map with method local/,
    );
    assert.deepEqual(none.looks.at(-1), {
      kind: "failed",
      reason: "picture",
      why: "The quota is used up.",
    });
    // In the background, the window shows why, and the job is over.
    const jobs = new PictureJobs(() => {});
    const failing = host({
      generate: pictureModel({ why: "No connection." }).generate,
      attachment: read,
      pictureJobs: jobs,
    });
    await makeDepthMap(
      failing.space,
      { id: "photo", method: "picture-model" },
      failing.commit,
    );
    await jobs.wait("pictures-1");
    await until(() => failing.looks.at(-1)?.kind === "failed");
    // The file of the picture went before the depth map was made of it.
    const unread = host({
      generate: pictureModel({ files: ["gone.png"] }).generate,
      attachment: () => {
        throw new Error("The picture is gone.");
      },
      pictureJobs: jobs,
    });
    await makeDepthMap(
      unread.space,
      { id: "photo", method: "picture-model" },
      unread.commit,
    );
    await until(() => unread.looks.at(-1)?.kind === "failed");
    assert.deepEqual(unread.looks.at(-1), {
      kind: "failed",
      reason: "broke",
      why: "The picture is gone.",
    });
    // The picture went while the picture model drew.
    const gone = host({ attachment: read });
    const goneSpace: DepthHost = {
      ...gone.space,
      generate: async () => {
        gone.history.commit({
          label: "Remove",
          author: { kind: "user" },
          operations: [{ type: "remove-object", id: "photo" }],
        });
        return { files: ["drawn.png"] };
      },
    };
    await assert.rejects(
      makeDepthMap(
        goneSpace,
        { id: "photo", method: "picture-model" },
        gone.commit,
      ),
      /no picture/,
    );
    assert.deepEqual(gone.looks.at(-1), { kind: "failed", reason: "gone" });
    assert.equal(looks.length, 0);
  });
});

describe("make_depth_map in the chat", () => {
  it("makes the depth map of a picture by its name as a step of the agent, inverted where asked", async () => {
    const asked: GeometryRequest[] = [];
    const space: Workspace = {
      history: new History(sample()),
      client: "Test agent",
      changed: () => {},
      geometry: fakeWindow(asked),
      depthModel: { bytes: async () => new Uint8Array() },
    };
    const tool = TOOLS.find((each) => each.name === "make_depth_map");
    assert.ok(tool);
    assert.equal(tool.readOnly, false);
    const call = (input: object) =>
      tool.run(space, input as never) as Promise<unknown>;
    assert.deepEqual(await call({ id: "Muster", invert: true }), {
      id: "image-1",
      method: "local",
    });
    assert.deepEqual(asked, [
      { kind: "depth", ids: ["photo"], method: "local", invert: true },
    ]);
    const step = space.history.steps.at(-1);
    assert.equal(step?.label, "Make a depth map of Muster");
    assert.equal(step?.author.kind, "agent");
    await assert.rejects(
      call({ id: "Probe" }),
      /only a picture has a depth map/,
    );
    await assert.rejects(
      call({ id: "Muster", method: "picture-model" }),
      /no picture model/,
    );
  });
});

describe("the picture that stands in for the picture model", () => {
  it("copies the file of the test as the one new picture, shown as the chat shows new ones", async () => {
    const folder = tempFolder("promptline-stand-in-");
    try {
      const file = path.join(folder, "drawn.png");
      writeFileSync(
        file,
        Buffer.from(PIXEL.slice(PIXEL.indexOf(",") + 1), "base64"),
      );
      const into = mkdtempSync(path.join(folder, "made-"));
      const added: { file: string; origin: unknown }[] = [];
      const shown: { path: string; url: string }[][] = [];
      const made = await standInPictures(
        {
          program: async () => null,
          home: folder,
          attached: {
            add: (file, origin) => added.push({ file, origin }),
            read: (file) => new Uint8Array(readFileSync(file)),
          },
          show: (pictures) => shown.push([...pictures]),
          folder: () => into,
        },
        file,
        { prompt: DEPTH_PROMPT, count: 1, from: [] },
      );
      const copy = path.join(into, "drawn.png");
      assert.deepEqual(made, { files: [copy] });
      assert.deepEqual(added, [
        { file: copy, origin: { prompt: DEPTH_PROMPT, provider: "stand-in" } },
      ]);
      assert.deepEqual(shown, [[{ path: copy, url: PIXEL }]]);
      // The pictures that it starts from lie beside it, and a frame goes with it.
      const frame = {
        part: "frame",
        x: -2,
        y: -2,
        width: 24,
        height: 24,
        box: { width: 20, height: 20 },
      };
      const beside = mkdtempSync(path.join(folder, "framed-"));
      const origins: unknown[] = [];
      await standInPictures(
        {
          program: async () => null,
          home: folder,
          attached: {
            add: (_file, origin) => origins.push(origin),
            read: (file) => new Uint8Array(readFileSync(file)),
          },
          show: () => {},
          folder: () => beside,
        },
        file,
        {
          prompt: "metal",
          count: 1,
          from: [PIXEL],
          framed: { frame, shape: "square" },
          shape: "square",
        },
      );
      assert.deepEqual(
        readFileSync(path.join(beside, "from-1.png")),
        readFileSync(file),
      );
      assert.deepEqual(origins, [
        {
          prompt: "metal",
          provider: "stand-in",
          frame,
        },
      ]);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
