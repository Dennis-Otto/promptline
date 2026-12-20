import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FAL_PIXELS,
  IMAGE3D_LONGEST,
  IMAGE3D_QUIET,
  type Image3dHost,
  image3dOf,
  model3dLook,
  stageOf,
} from "../src/main/image3d.ts";
import type { DepthLook } from "../src/shared/depth-look.ts";
import { DocumentError } from "../src/shared/document/model.ts";

const GLB = Uint8Array.of(0x67, 0x6c, 0x54, 0x46);

describe("the stages of the window's model", () => {
  it("are read from what the window sent, and nothing else", () => {
    assert.deepEqual(stageOf({ stage: "seeing", gpu: true }), {
      stage: "seeing",
      gpu: true,
    });
    assert.deepEqual(stageOf({ stage: "cutting", gpu: true }), {
      stage: "cutting",
      gpu: true,
    });
    assert.deepEqual(stageOf({ stage: "loading", share: 3 }), {
      stage: "loading",
      gpu: false,
    });
    assert.deepEqual(stageOf({ stage: "shaping", share: 0.5 }), {
      stage: "shaping",
      share: 0.5,
      gpu: false,
    });
    for (const sent of [
      null,
      undefined,
      { stage: "shaping", share: 2 },
      { stage: "shaping", share: -1 },
      { stage: "shaping" },
      { stage: "other" },
    ]) {
      assert.equal(stageOf(sent), null);
    }
  });

  it("show on the bar", () => {
    assert.deepEqual(model3dLook({ stage: "seeing", gpu: false }), {
      kind: "model3d",
      stage: "seeing",
      share: 0,
      gpu: false,
    });
    assert.deepEqual(model3dLook({ stage: "shaping", share: 0.3, gpu: true }), {
      kind: "model3d",
      stage: "shaping",
      share: 0.3,
      gpu: true,
    });
  });

  it("leave the window less time than an agent waits", () => {
    assert.ok(IMAGE3D_LONGEST < 15 * 60_000);
    assert.ok(IMAGE3D_QUIET >= 10_000);
    assert.ok(FAL_PIXELS >= 512);
  });
});

describe("a model of a picture", () => {
  it("comes from the window here on the computer, as the bar shows", async () => {
    const looks: (DepthLook | null)[] = [];
    const host: Image3dHost = {
      window: async (src) => {
        assert.equal(src, "data:image/png;base64,AA");
        return GLB;
      },
      showDepth: (look) => looks.push(look),
    };
    assert.equal(
      await image3dOf(host, "data:image/png;base64,AA", "local"),
      GLB,
    );
    assert.deepEqual(looks, [
      { kind: "model3d", stage: "starting", share: 0, gpu: false },
      { kind: "model3d-done", method: "local" },
    ]);
  });

  it("says why the window made none", async () => {
    const looks: (DepthLook | null)[] = [];
    await assert.rejects(
      image3dOf(
        {
          window: async () => ({ unavailable: "the picture shows no subject" }),
          showDepth: (look) => looks.push(look),
        },
        "data:,",
        "local",
      ),
      (error: Error) =>
        error instanceof DocumentError &&
        error.message ===
          "The window made no model: the picture shows no subject.",
    );
    assert.deepEqual(looks.at(-1), {
      kind: "model3d-failed",
      why: "The window made no model: the picture shows no subject.",
    });
    await assert.rejects(
      image3dOf({}, "data:,", "local"),
      /only the window of Promptline runs TripoSR/,
    );
  });

  it("comes from fal.ai with the user's key, the picture smaller", async () => {
    const looks: (DepthLook | null)[] = [];
    const sent: string[][] = [];
    const glb = await image3dOf(
      {
        falKey: () => "key-1",
        online: async (key, picture) => {
          sent.push([key, picture]);
          return GLB;
        },
        shrink: (picture) => `${picture}-small`,
        showDepth: (look) => looks.push(look),
        now: () => 1234,
      },
      "data:,",
      "online",
    );
    assert.equal(glb, GLB);
    assert.deepEqual(sent, [["key-1", "data:,-small"]]);
    assert.deepEqual(looks, [
      { kind: "model3d-online", started: 1234 },
      { kind: "model3d-done", method: "online" },
    ]);
    // Without a shrinker, the picture goes as it is, the time from the clock.
    await image3dOf(
      {
        falKey: () => "key-1",
        online: async (_key, picture) => {
          sent.push(["", picture]);
          return GLB;
        },
      },
      "data:,",
      "online",
    );
    assert.deepEqual(sent.at(-1), ["", "data:,"]);
  });

  it("asks for a key of fal.ai, and says why fal.ai made none", async () => {
    for (const host of [
      {},
      { falKey: () => null, online: async () => GLB },
      { falKey: () => "key" },
    ]) {
      await assert.rejects(
        image3dOf(host, "data:,", "online"),
        /key of fal\.ai/,
      );
    }
    const looks: (DepthLook | null)[] = [];
    await assert.rejects(
      image3dOf(
        {
          falKey: () => "key",
          online: async () => {
            throw new Error("fal.ai answered HTTP 500.");
          },
          showDepth: (look) => looks.push(look),
        },
        "data:,",
        "online",
      ),
      (error: Error) =>
        error instanceof DocumentError &&
        error.message === "fal.ai answered HTTP 500.",
    );
    assert.deepEqual(looks.at(-1), {
      kind: "model3d-failed",
      why: "fal.ai answered HTTP 500.",
    });
  });
});
