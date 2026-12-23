import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { INSTRUCTIONS } from "../src/main/mcp/server.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import type { DrawObject, Picture } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** A PNG of 20 × 10 pixels, at 10 pixels a mm. */
function png(): Uint8Array {
  const u32 = (value: number) => [0, 0, (value >>> 8) & 255, value & 255];
  const chunk = (type: string, data: number[]) => [
    ...u32(data.length),
    ...[...type].map((character) => character.charCodeAt(0)),
    ...data,
    0,
    0,
    0,
    0,
  ];
  return new Uint8Array([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...chunk("IHDR", [...u32(20), ...u32(10), 8, 6, 0, 0, 0]),
    ...chunk("pHYs", [0, 0, 39, 16, 0, 0, 39, 16, 1]),
    ...chunk("IEND", []),
  ]);
}

const photo = {
  id: "photo",
  kind: "image",
  name: "Photo",
  transform: [1, 0, 0, 1, 20, 20],
  style: { fill: null, stroke: null, strokeWidth: 0 },
  process: null,
  width: 40,
  height: 40,
  src: `data:image/png;base64,${Buffer.from(png()).toString("base64")}`,
} as DrawObject;

/** What the window answers where ISNet cuts the subject out: here, that ISNet didn't come. */
const NO_ISNET = { unavailable: "ISNet didn't come: offline" };

/**
 * A workspace of the welcome drawing with a photo, whose window draws contours, cuts
 * the subject out as `cut` says and whose chat makes pictures.
 */
function workspace(
  generate: Workspace["generate"],
  contour = true,
  cut: unknown = NO_ISNET,
): { space: Workspace; asked: unknown[] } {
  const asked: unknown[] = [];
  let contours = 0;
  const space: Workspace = {
    history: new History(
      applyAll(welcomeDocument(), [
        { type: "add-object", layer: "engrave", index: 0, object: photo },
      ]).document,
    ),
    client: "Test agent",
    changed: () => {},
    attachment: (file) => {
      if (file !== "/chat/free.png") {
        throw new Error("no file of the chat");
      }
      return png();
    },
    generate,
    geometry: async (request) => {
      asked.push(request);
      // The picture bleeds as it is: the window computes its pixels.
      if (request.kind === "bleed") {
        return null;
      }
      if (request.kind === "background") {
        return cut as never;
      }
      contours += 1;
      return contour
        ? {
            label: "Contour",
            operations: [
              {
                type: "add-object",
                layer: "engrave",
                index: 1,
                object: {
                  ...photo,
                  id:
                    contours === 1
                      ? "photo-contour"
                      : `photo-contour-${contours}`,
                  kind: "rect",
                  name: "Contour of the photo",
                  cornerRadius: 0,
                } as DrawObject,
              },
            ],
          }
        : null;
    },
  };
  return { space, asked };
}

const tool = TOOLS.find((each) => each.name === "sticker_from_picture");

describe("a sticker of a picture in one step", () => {
  it("is taken back by one undo, the picture cut out, its contour and the marks", async () => {
    assert.ok(tool);
    const { space } = workspace(undefined, true, {
      label: "Remove the background of Photo",
      operations: [
        {
          type: "update-object",
          id: "photo",
          patch: { src: `data:image/png;base64,${"B".repeat(8)}` },
        },
      ],
    });
    const { objects, layers } = space.history.document;
    const shown: string[] = [];
    await tool.run({ ...space, changed: () => shown.push("drawn") }, {
      id: "photo",
    } as never);
    assert.deepEqual(
      space.history.steps.map((step) => step.label),
      ["Make a sticker of Photo"],
    );
    assert.ok(space.history.document.objects["photo-contour"]);
    // The window drew each part as it came, and the list of the history last.
    assert.ok(shown.length > 2);
    space.history.undo();
    assert.deepEqual(space.history.document.objects, objects);
    assert.deepEqual(space.history.document.layers, layers);
  });

  it("frees the subject, cuts its contour, prints it and adds marks", async () => {
    assert.ok(tool);
    const prompts: string[] = [];
    const { space, asked } = workspace(async (prompt, count, from) => {
      prompts.push(prompt);
      assert.equal(count, 1);
      assert.equal(from[0], (photo as Picture).src);
      return { files: ["/chat/free.png"] };
    });
    const made = (await tool.run(space, {
      id: "Photo",
      style: "cartoon",
      distance: 3,
    } as never)) as Record<string, unknown>;
    assert.deepEqual(made, {
      background: "removed",
      by: "picture model",
      contours: ["photo-contour"],
      marks: true,
    });
    assert.match(prompts[0] ?? "", /cartoon/);
    // Its print bleeds 1 mm beyond the cut, 3 mm from the picture.
    assert.deepEqual(asked, [
      { kind: "contour", stickers: true, ids: ["photo"], distance: 3 },
      { kind: "bleed", ids: ["photo"], reach: 4 },
    ]);
    const document = space.history.document;
    const picture = document.objects.photo as Picture;
    // The picture of the chat in its place, as wide as it was, printed.
    assert.equal(picture.width, 40);
    assert.equal(picture.height, 20);
    assert.equal(picture.process, "print-and-cut");
    assert.equal(document.layers[0]?.name, "Registration marks");
    // A second sticker adds no second set of marks; its contour cuts the holes where asked.
    await tool.run(space, {
      id: "photo",
      marks: true,
      holes: true,
      bleed: 0,
    } as never);
    assert.deepEqual(asked.at(-1), {
      kind: "contour",
      stickers: true,
      ids: ["photo"],
      distance: 2,
      holes: true,
    });
    assert.equal(space.history.document.layers[0]?.objects.length, 3);
  });

  it("has ISNet cut the subject of a photo out here, without the picture model", async () => {
    assert.ok(tool);
    let drawn = 0;
    const { space, asked } = workspace(
      async () => {
        drawn += 1;
        return { files: ["/chat/free.png"] };
      },
      true,
      {
        label: "Remove the background of Photo",
        operations: [
          {
            type: "update-object",
            id: "photo",
            patch: { src: "data:image/png;base64,cut" },
          },
        ],
      },
    );
    assert.deepEqual(await tool.run(space, { id: "photo" } as never), {
      background: "removed",
      by: "ISNet",
      contours: ["photo-contour"],
      marks: true,
    });
    assert.equal(drawn, 0);
    assert.deepEqual(asked[0], {
      kind: "background",
      ids: ["photo"],
      tolerance: 0.12,
      upscale: 1,
      method: "subject",
    });
    assert.equal(
      (space.history.document.objects.photo as Picture).src,
      "data:image/png;base64,cut",
    );
    // Where ISNet can't and there is no picture model, the picture stays, and why.
    const alone = workspace(undefined).space;
    assert.deepEqual(await tool.run(alone, { id: "photo" } as never), {
      background: "kept",
      why: "The geometry can't be computed: ISNet didn't come: offline.",
      contours: ["photo-contour"],
      marks: true,
    });
    // Where the window reads nothing of it, it says so.
    const unread = workspace(undefined, true, null).space;
    assert.match(
      (
        (await tool.run(unread, { id: "photo" } as never)) as {
          why: string;
        }
      ).why,
      /couldn't be read/,
    );
    // An error of another kind isn't a reason to go on.
    const broken: Workspace = {
      ...workspace(undefined).space,
      geometry: async () => {
        throw new Error("the window broke");
      },
    };
    await assert.rejects(
      tool.run(broken, { id: "photo" } as never) as Promise<unknown>,
      /the window broke/,
    );
  });

  it("keeps the picture where the chat makes none, and leaves the marks out where asked", async () => {
    assert.ok(tool);
    const { space } = workspace(async () => ({ why: "Pictures are off." }));
    assert.deepEqual(
      await tool.run(space, { id: "photo", marks: false } as never),
      {
        background: "kept",
        why: "Pictures are off.",
        contours: ["photo-contour"],
        marks: false,
      },
    );
    assert.equal(
      (space.history.document.objects.photo as Picture).src,
      (photo as Picture).src,
    );
    // An empty layer of marks gets its marks.
    const emptied = workspace(undefined).space;
    emptied.history.commit({
      label: "Marks",
      author: { kind: "user" },
      operations: [
        {
          type: "add-layer",
          layer: {
            id: "marks",
            name: "Registration marks",
            visible: true,
            locked: false,
            process: "print-and-cut",
            objects: [],
          },
          index: 0,
        },
      ],
    });
    await tool.run(emptied, { id: "photo" } as never);
    assert.equal(emptied.history.document.layers[0]?.objects.length, 3);
    // Without pictures of the chat at all, and a picture that gives no file.
    const plain = workspace(undefined).space;
    assert.equal(
      (
        (await tool.run(plain, { id: "photo" } as never)) as {
          background: string;
        }
      ).background,
      "kept",
    );
    const empty = workspace(async () => ({ files: [] })).space;
    assert.equal(
      (
        (await tool.run(empty, { id: "photo" } as never)) as {
          background: string;
        }
      ).background,
      "kept",
    );
  });

  it("is only for pictures, and tells every agent how a turn goes well", async () => {
    assert.ok(tool);
    const { space } = workspace(undefined);
    await assert.rejects(
      tool.run(space, { id: "frame" } as never) as Promise<unknown>,
      /is no picture; a sticker is made of a picture/,
    );
    assert.match(INSTRUCTIONS, /render_preview/);
    assert.match(INSTRUCTIONS, /sticker_from_picture/);
  });
});
