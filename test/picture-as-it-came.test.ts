import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DocumentError,
  type Picture,
} from "../src/shared/document/model.ts";
import { asItCame } from "../src/shared/document/ppi.ts";
import { encodePng } from "../src/shared/png.ts";

/** A picture of one grey, and its data URL. */
const png = (grey: number) =>
  encodePng({ width: 40, height: 40, rgba: new Uint8Array(6400).fill(grey) });
const url = (bytes: Uint8Array) =>
  `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`;

const photo = png(200);
const dots = url(png(0));

/** A drawing with a photo that is engraved in dots, and what each model is given of it. */
async function engraved() {
  const seen: string[] = [];
  const space: Workspace = {
    history: new History(createDocument({ width: 100, height: 100 })),
    client: "Test agent",
    changed: () => {},
    attachment: () => photo,
    generate: async (_prompt, _count, from) => {
      seen.push(...from);
      return { why: "enough seen" };
    },
    readText: async (src) => {
      seen.push(src);
      return { lines: [] };
    },
    image3d: async (src) => {
      seen.push(src);
      throw new DocumentError("enough seen");
    },
    // The window engraves the picture; none of its models comes.
    geometry: async (request, document) => {
      const [id] = request.ids;
      return request.kind === "engrave"
        ? {
            label: "Engrave photo",
            operations: [
              {
                type: "update-object",
                id: id as string,
                patch: {
                  src: dots,
                  original: (document.objects[id as string] as Picture).src,
                  raster: request.raster ?? undefined,
                },
              },
            ],
          }
        : { unavailable: "no model came" };
    },
  };
  const call = async (name: string, args: Record<string, unknown>) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return tool.run(space, args as never);
  };
  await call("add_picture", { file: "/chat/photo.png", x: 0, y: 0 });
  await call("engrave_picture", { id: "photo", optimize: "light" });
  assert.equal(
    (space.history.document.objects["image-1"] as Picture).src,
    dots,
  );
  return { call, seen };
}

describe("an engraved picture that a model sees", () => {
  for (const [name, args] of [
    ["generate_pictures", { prompt: "as a cartoon", from: ["photo"] }],
    ["personalize_picture", { template: "photo", names: ["Mia"] }],
    ["vectorize_picture", { id: "photo", prepare: "silhouette" }],
    ["sticker_from_picture", { id: "photo", style: "cartoon" }],
    ["read_text", { id: "photo" }],
    ["add_3d_model", { picture: "photo" }],
  ] as const) {
    it(`goes to ${name} as it came, not as the dots that the laser burns`, async () => {
      const { call, seen } = await engraved();
      if (name === "add_3d_model") {
        await call("set_crystal", { width: 80, height: 50, depth: 50 });
      }
      // Some of them refuse after, as the model gave nothing.
      await call(name, args).catch((error: Error) => {
        assert.ok(error instanceof DocumentError, error.message);
      });
      assert.deepEqual(seen, [url(photo)]);
    });
  }

  it("is the one that it came as, where it was brought to 500 pixels per inch too", () => {
    const picture = { src: "engraved" } as Picture;
    assert.equal(asItCame(picture), "engraved");
    assert.equal(asItCame({ ...picture, original: "made" }), "made");
    assert.equal(
      asItCame({ ...picture, original: "made", unscaled: "came" }),
      "came",
    );
  });
});
