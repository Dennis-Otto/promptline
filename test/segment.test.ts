import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { REFUSED } from "../src/main/mcp/run-tools.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { NOTHING_LEFT, segmentedBy } from "../src/renderer/segment.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { CUTOUT_SIZE } from "../src/shared/crystal/cutout.ts";
import {
  SAM_MASK,
  SAM_SIZE,
  samInput,
  samMask,
  samPoint,
} from "../src/shared/crystal/segment.ts";
import type { DepthLook } from "../src/shared/depth-look.ts";
import { History } from "../src/shared/document/history.ts";
import { objectEdit, pointOnPicture } from "../src/shared/document/image.ts";
import { createDocument, type Picture } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import type { GeometryRequest } from "../src/shared/geometry-request.ts";

describe("the input of SAM", () => {
  it("is the picture on white, square, less the mean of ImageNet and by its spread", () => {
    // One red pixel, opaque, and one that is clear, which becomes white.
    const input = samInput({
      width: 2,
      height: 1,
      rgba: Uint8Array.of(255, 0, 0, 255, 0, 0, 0, 0),
    });
    const plane = SAM_SIZE * SAM_SIZE;
    assert.equal(input.length, 3 * plane);
    const close = (actual: number, expected: number) =>
      assert.ok(Math.abs(actual - expected) < 1e-4, `${actual} ≠ ${expected}`);
    // The left edge is red, the right edge white.
    close(input[0] as number, (1 - 0.485) / 0.229);
    close(input[plane] as number, (0 - 0.456) / 0.224);
    close(input[2 * plane] as number, (0 - 0.406) / 0.225);
    close(input[SAM_SIZE - 1] as number, (1 - 0.485) / 0.229);
    close(input[plane + SAM_SIZE - 1] as number, (1 - 0.456) / 0.224);
  });

  it("takes a point as shares of the picture, in the pixels of the square", () => {
    assert.deepEqual(samPoint([0.25, 1]), [256, 1024]);
  });
});

describe("the mask that SAM gives", () => {
  /** Three masks: a disc of a radius for each, logits of 6 inside and -6 outside. */
  const masks = (...radii: number[]) => {
    const plane = SAM_MASK * SAM_MASK;
    return Float32Array.from({ length: 3 * plane }, (_, at) => {
      const radius = radii[Math.floor(at / plane)] as number;
      const pixel = at % plane;
      const inside =
        Math.hypot(
          (pixel % SAM_MASK) - 128,
          Math.floor(pixel / SAM_MASK) - 128,
        ) < radius;
      return inside ? 6 : -6;
    });
  };
  const share = (mask: Float32Array, x: number, y: number) =>
    mask[
      Math.round(y * CUTOUT_SIZE) * CUTOUT_SIZE + Math.round(x * CUTOUT_SIZE)
    ] as number;

  it("is the largest for the whole object, the middle one for a part, the smallest for a detail", () => {
    const given = masks(20, 100, 50);
    const whole = samMask(given, "whole") as Float32Array;
    assert.equal(whole.length, CUTOUT_SIZE * CUTOUT_SIZE);
    // At 0.8 across, 75 of 256 pixels from the middle: in the disc of 100 alone.
    assert.ok(share(whole, 0.8, 0.5) > 0.99);
    assert.ok(share(whole, 0.02, 0.02) < 0.01);
    const part = samMask(given, "part") as Float32Array;
    assert.ok(share(part, 0.8, 0.5) < 0.01);
    assert.ok(share(part, 0.6, 0.5) > 0.99);
    const detail = samMask(given, "detail") as Float32Array;
    assert.ok(share(detail, 0.6, 0.5) < 0.01);
    assert.ok(share(detail, 0.5, 0.5) > 0.99);
  });

  it("is none where the mask asked holds nothing", () => {
    assert.equal(samMask(masks(0, 40, 0), "detail"), null);
    assert.ok(samMask(masks(0, 40, 0), "whole"));
  });
});

describe("an object cut out of a picture", () => {
  const document = applyAll(createDocument({ width: 100, height: 100 }), [
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "photo",
        kind: "image",
        name: "Tisch",
        transform: [1, 0, 0, 1, 10, 30],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: 40,
        height: 20,
        src: "data:image/png;base64,old",
      },
    },
    {
      type: "add-object",
      layer: "layer-1",
      index: 1,
      object: {
        id: "line",
        kind: "path",
        name: "Probe",
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        d: "M0 0 L10 0",
      },
    },
  ] as never).document;
  const picture = document.objects.photo as Picture;

  it("lies at the point of the artboard as shares of the picture, turned or not", () => {
    assert.deepEqual(pointOnPicture(picture, [20, 35]), [0.25, 0.25]);
    assert.deepEqual(pointOnPicture(picture, [10, 30]), [0, 0]);
    assert.equal(pointOnPicture(picture, [9, 35]), null);
    assert.equal(pointOnPicture(picture, [20, 51]), null);
    assert.equal(pointOnPicture(picture, [51, 35]), null);
    assert.equal(pointOnPicture(picture, [20, 29]), null);
    // Turned a quarter: across runs down the artboard, and twice as large.
    const turned = { ...picture, transform: [0, 2, -2, 0, 100, 0] } as Picture;
    assert.deepEqual(pointOnPicture(turned, [90, 20]), [0.25, 0.25]);
  });

  it("puts the picture with the object alone in its place, as one step, named in the user's language", () => {
    const edit = objectEdit(
      document,
      "photo",
      "data:image/png;base64,cut",
      null,
    );
    assert.equal(edit?.label, "Cut out an object of Tisch");
    assert.deepEqual(edit?.operations, [
      {
        type: "update-object",
        id: "photo",
        patch: {
          src: "data:image/png;base64,cut",
          original: undefined,
          raster: undefined,
        },
      },
    ]);
    assert.equal(objectEdit(document, "line", "data:,", null), null);
    assert.equal(
      stepLabel("Cut out an object of Tisch", "de"),
      "Objekt aus Tisch freistellen",
    );
  });

  it("is what cut_out_object asks the window for, at the point in mm, on its own and not in run_tools", async () => {
    const asked: GeometryRequest[] = [];
    let answer: unknown = objectEdit(
      document,
      "photo",
      "data:image/png;base64,cut",
      null,
    );
    const space: Workspace = {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
      geometry: async (request) => {
        asked.push(request);
        return answer as never;
      },
    };
    const tool = TOOLS.find((each) => each.name === "cut_out_object");
    assert.ok(tool);
    assert.match(tool.description, /here on the computer.*SAM.*\(40 MB\)/);
    const call = (input: object) =>
      tool.run(space, input as never) as Promise<unknown>;
    const box = { x: 10, y: 30, width: 40, height: 20 };
    assert.deepEqual(await call({ id: "Tisch", x: 20, y: 35 }), {
      id: "photo",
      box,
    });
    assert.deepEqual(
      await call({ id: "photo", x: 30, y: 40, part: "detail" }),
      { id: "photo", box },
    );
    assert.deepEqual(asked, [
      { kind: "object", ids: ["photo"], point: [0.25, 0.25], part: "whole" },
      { kind: "object", ids: ["photo"], point: [0.5, 0.5], part: "detail" },
    ]);
    assert.equal(
      (space.history.document.objects.photo as Picture).src,
      "data:image/png;base64,cut",
    );
    assert.equal(
      space.history.steps.at(-1)?.label,
      "Cut out an object of Tisch",
    );
    await assert.rejects(
      call({ id: "line", x: 1, y: 1 }),
      /Probe is no picture; only an object of a picture is cut out/,
    );
    await assert.rejects(
      call({ id: "photo", x: 5, y: 35 }),
      /The point 5, 35 mm lies outside Tisch/,
    );
    answer = null;
    await assert.rejects(
      call({ id: "photo", x: 20, y: 35 }),
      /Tisch couldn't be read, so nothing of it was cut out/,
    );
    answer = { unavailable: "SAM didn't come: offline" };
    await assert.rejects(
      call({ id: "photo", x: 20, y: 35 }),
      /SAM didn't come: offline/,
    );
    assert.match(REFUSED.cut_out_object ?? "", /call it on its own/);
  });

  it("shows how it ended in the bar, and why not", async () => {
    const shown: DepthLook[] = [];
    const mask = Float32Array.of(1);
    assert.deepEqual(
      await segmentedBy({
        mask: async () => mask,
        cut: async (given) => (given === mask ? "cut" : null),
        shown: (look) => shown.push(look),
      }),
      { made: "cut" },
    );
    assert.deepEqual(
      await segmentedBy({
        mask: async () => "SAM didn't come",
        cut: async () => assert.fail("nothing to cut"),
        shown: (look) => shown.push(look),
      }),
      { why: "SAM didn't come" },
    );
    assert.deepEqual(
      await segmentedBy({
        mask: async () => mask,
        cut: async () => null,
        shown: (look) => shown.push(look),
      }),
      { why: NOTHING_LEFT },
    );
    assert.deepEqual(shown, [
      { kind: "segment-done" },
      { kind: "segment-failed", why: "SAM didn't come" },
      { kind: "segment-failed", why: NOTHING_LEFT },
    ]);
  });
});
