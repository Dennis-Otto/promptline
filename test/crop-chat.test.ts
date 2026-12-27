import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import { withinPicture } from "../src/shared/document/image.ts";
import { DocumentError, type Picture } from "../src/shared/document/model.ts";
import { apply } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import type { GeometryRequest } from "../src/shared/geometry-request.ts";

const PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const picture = {
  id: "photo",
  kind: "image",
  name: "Photo",
  transform: [1, 0, 0, 1, 0, 0],
  style: { fill: null, stroke: null, strokeWidth: 0 },
  process: null,
  width: 20,
  height: 10,
  src: PIXEL,
} as Picture;

describe("cropping from the chat", () => {
  it("keeps the part within the picture", () => {
    assert.deepEqual(
      withinPicture(picture, { x: -5, y: 2, width: 10, height: 100 }),
      { x: 0, y: 2, width: 5, height: 8 },
    );
    assert.equal(
      withinPicture(picture, { x: 19.8, y: 0, width: 5, height: 5 }),
      null,
    );
  });

  it("asks the window to cut the picture, and refuses what isn't one", async () => {
    const asked: GeometryRequest[] = [];
    const space: Workspace = {
      history: new History(
        apply(welcomeDocument(), {
          type: "add-object",
          layer: "engrave",
          index: 0,
          object: picture,
        }).document,
      ),
      client: "Test agent",
      changed: () => {},
      geometry: async (request) => {
        asked.push(request);
        return {
          label: "Crop Photo",
          operations: [
            {
              type: "update-object",
              id: "photo",
              patch: { width: 5, height: 5 },
            },
          ],
        };
      },
    };
    const tool = TOOLS.find((each) => each.name === "crop_picture");
    assert.ok(tool);
    const call = (args: Record<string, unknown>) =>
      tool.run(space, args as never) as Promise<unknown>;
    assert.deepEqual(
      await call({ id: "Photo", x: 1, y: 2, width: 5, height: 5 }),
      { id: "photo", box: { x: 0, y: 0, width: 5, height: 5 } },
    );
    assert.deepEqual(asked, [
      {
        kind: "crop",
        ids: ["photo"],
        area: { x: 1, y: 2, width: 5, height: 5 },
      },
    ]);
    await assert.rejects(
      call({ id: "star", x: 0, y: 0, width: 1, height: 1 }),
      /only a picture is cropped/,
    );
    await assert.rejects(
      call({ id: "photo", x: 30, y: 0, width: 1, height: 1 }),
      DocumentError,
    );
  });
});
