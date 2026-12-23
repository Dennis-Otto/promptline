import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { claudeArgs } from "../src/main/agents/claude.ts";
import { contentBox, PREVIEW_PIXELS } from "../src/main/mcp/picture-help.ts";
import { type RunningMcp, startMcp } from "../src/main/mcp/server.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import { isToolImage, type Workspace } from "../src/main/mcp/workspace.ts";
import { LATE } from "../src/main/page.ts";
import type { BedPhoto } from "../src/shared/document/bed.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const PNG = new Uint8Array([137, 80, 78, 71]);
const preview = TOOLS.find((each) => each.name === "render_preview");

describe("a preview of the canvas for the agent", () => {
  it("draws the artboard by the window, its longer side 768 pixels, or only some objects", async () => {
    assert.ok(preview);
    assert.equal(preview.readOnly, true);
    const asked: [Document, number][] = [];
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
      picture: async (document, dpi) => {
        asked.push([document, dpi]);
        return PNG;
      },
    };
    const whole = await preview.run(space, {} as never);
    assert.ok(isToolImage(whole));
    assert.equal(whole.image, PNG);
    const { width, height } = space.history.document.artboard;
    const dpi = (PREVIEW_PIXELS * 25.4) / Math.max(width, height);
    assert.equal(asked[0]?.[1], dpi);
    assert.equal(
      whole.text,
      `The artboard of ${width} × ${height} mm at ${Math.round(dpi)} dpi, ${Math.round((dpi / 25.4) * 10) / 10} pixels per mm.`,
    );
    const star = await preview.run(space, { ids: ["Star"] } as never);
    assert.ok(isToolImage(star));
    assert.match(star.text, /, only Star\.$/);
    assert.deepEqual(Object.keys(asked[1]?.[0].objects ?? {}), ["star"]);
    assert.equal(isToolImage({ image: "png" }), false);
    assert.equal(isToolImage(null), false);
  });

  it("shows a region or the box of some objects at full size, in the mode asked for", async () => {
    assert.ok(preview);
    const asked: [Document, number, boolean | undefined, unknown][] = [];
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
      picture: async (document, dpi, look, view) => {
        asked.push([document, dpi, look, view]);
        return PNG;
      },
    };
    const run = async (args: Record<string, unknown>) => {
      const result = await preview.run(space, args as never);
      assert.ok(isToolImage(result));
      return result.text;
    };
    // A region of 30 mm at 768 pixels: 25.6 pixels per mm.
    assert.equal(
      await run({ region: { x: 10, y: 20, width: 30, height: 15 } }),
      "The region from 10, 20 mm of 30 × 15 mm at 650 dpi, 25.6 pixels per mm.",
    );
    // Its pictures at the size that it shows them, not whole, as an export takes them.
    assert.deepEqual(asked[0]?.slice(2), [
      false,
      { region: { x: 10, y: 20, width: 30, height: 15 }, shrunk: true },
    ]);
    // A tiny region no sharper than 100 pixels per mm, in fewer pixels where asked.
    assert.match(
      await run({ region: { x: 0, y: 0, width: 1, height: 1 }, pixels: 128 }),
      / at 2540 dpi, 100 pixels per mm\.$/,
    );
    // The box of the star alone, with a margin, as its outline by process.
    const star = await run({ ids: ["Star"], zoom: true, mode: "outline" });
    assert.match(
      star,
      /^The region from [\d.]+, [\d.]+ mm of [\d.]+ × [\d.]+ mm at \d+ dpi, [\d.]+ pixels per mm, only Star, as outline\.$/,
    );
    const [shown, , , view] = asked[2] as [
      Document,
      number,
      boolean,
      { region: object; outline: boolean },
    ];
    assert.deepEqual(Object.keys(shown.objects), ["star"]);
    assert.equal(view.outline, true);
    // As burnt into its material, and over the bed, which this document has no photo of.
    await run({ mode: "as-lasered" });
    assert.deepEqual(asked[3]?.slice(2), [true, { shrunk: true }]);
    assert.match(
      await run({ mode: "material" }),
      /, as material without a photo of the bed, which capture_bed takes\.$/,
    );
    assert.deepEqual(asked[4]?.slice(2), [false, { bed: true, shrunk: true }]);
    assert.match(await run({ mode: "drawing" }), /pixels per mm\.$/);
    // Over the photo of the bed, where the document has one.
    space.history.reset({
      ...welcomeDocument(),
      bed: { photo: {} as BedPhoto, shown: false, kept: true },
    });
    assert.match(await run({ mode: "material" }), /, as material\.$/);
    // Zoomed to nothing, the whole artboard.
    space.history.reset(createDocument());
    assert.match(await run({ zoom: true }), /^The artboard of 210 × 297 mm/);
  });

  it("goes as a smaller JPEG where one is, but as lasered or as outlines", async () => {
    assert.ok(preview);
    const JPEG = new Uint8Array([0xff, 0xd8]);
    const compacted: Uint8Array[] = [];
    let smaller = true;
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
      picture: async () => PNG,
      compact: (png) => {
        compacted.push(png);
        return smaller ? { image: JPEG, type: "image/jpeg" } : null;
      },
    };
    const drawn = await preview.run(space, {} as never);
    assert.ok(isToolImage(drawn));
    assert.equal(drawn.image, JPEG);
    assert.equal(drawn.type, "image/jpeg");
    assert.deepEqual(compacted, [PNG]);
    const lasered = await preview.run(space, { mode: "as-lasered" } as never);
    assert.ok(isToolImage(lasered));
    assert.equal(lasered.image, PNG);
    assert.equal(lasered.type, undefined);
    assert.equal(compacted.length, 1);
    const outlined = await preview.run(space, { mode: "outline" } as never);
    assert.ok(isToolImage(outlined));
    assert.equal(outlined.type, undefined);
    assert.equal(compacted.length, 1);
    smaller = false;
    const kept = await preview.run(space, { mode: "material" } as never);
    assert.ok(isToolImage(kept));
    assert.equal(kept.image, PNG);
    assert.equal(kept.type, undefined);
  });

  it("measures the box of what a document draws, with a margin", () => {
    assert.equal(contentBox(createDocument()), null);
    const box = contentBox(welcomeDocument()) as {
      x: number;
      width: number;
    };
    assert.ok(box.width > 0);
  });

  it("says why without the window, or where the window draws nothing", async () => {
    assert.ok(preview);
    const bare: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
    };
    await assert.rejects(
      Promise.resolve(preview.run(bare, {} as never)),
      /takes the window of Promptline/,
    );
    await assert.rejects(
      Promise.resolve(
        preview.run(
          { ...bare, picture: async () => ({ unavailable: "it is closed" }) },
          {} as never,
        ),
      ),
      /The window drew no picture: it is closed\./,
    );
    // One that took too long was busy: the agent asks again, never the user.
    await assert.rejects(
      Promise.resolve(
        preview.run(
          { ...bare, picture: async () => ({ unavailable: LATE }) },
          {} as never,
        ),
      ),
      /The window drew no picture: the window is busy, as with a 3D view, .* Ask again yourself in a moment, one picture at a time; never ask the user to free the window/,
    );
  });

  it("goes to the agent as an image through the server", async () => {
    const running: RunningMcp = await startMcp({
      history: new History(welcomeDocument()),
      clients: new Map([["secret", "Claude Code"]]),
      changed: () => {},
      picture: async () => PNG,
    });
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(running.url), {
        requestInit: { headers: { authorization: "Bearer secret" } },
      }),
    );
    const result = await client.callTool({
      name: "render_preview",
      arguments: {},
    });
    const [image, text] = result.content as {
      type: string;
      data?: string;
      mimeType?: string;
      text?: string;
    }[];
    assert.deepEqual(image, {
      type: "image",
      data: Buffer.from(PNG).toString("base64"),
      mimeType: "image/png",
    });
    assert.match(text?.text ?? "", /^The artboard of/);
    await client.close();
    await running.close();
  });

  it("asks Claude Code for the model that the settings name, before its session", () => {
    const args = claudeArgs("mcp.json", "s-1", false, "opus");
    assert.deepEqual(args.slice(-4), ["--model", "opus", "--resume", "s-1"]);
    assert.ok(!claudeArgs("mcp.json", null).includes("--model"));
  });
});
