import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { productFromWindow } from "../src/main/mcp/product-pictures.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { ToolImage, Workspace } from "../src/main/mcp/workspace.ts";
import type { AskProduct } from "../src/main/product.ts";
import { History } from "../src/shared/document/history.ts";
import { LOOKS } from "../src/shared/document/look.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";
import { SHOWN_PIXELS } from "../src/shared/solid/product.ts";
import { assembledBox, BOX_PARTS, boxDocument } from "./solidcraft-fakes.ts";

/** The bytes of a file that the window made, and of its preview. */
const FILE = new Uint8Array([0xff, 0xd8, 1, 2, 3]);
const PREVIEW = new Uint8Array([0xff, 0xd8, 9]);

/**
 * The tools with a workspace of a document whose window draws product pictures, as a
 * file of 5 bytes and its preview, and notes what it was asked and what it offered; or
 * says why not.
 */
function workspace(
  document: Document = assembledBox(),
  more: Partial<Workspace> = {},
  why: string | null = null,
) {
  const asked: Parameters<AskProduct>[0][] = [];
  const offered: { bytes: Uint8Array; name: string }[] = [];
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: () => {},
    product: async (request) => {
      asked.push(request);
      return why === null
        ? {
            bytes: FILE,
            type: "image/jpeg",
            preview: PREVIEW,
            frames: request.plan.frames.length,
          }
        : { unavailable: why };
    },
    offerFile: async (bytes, name) => {
      offered.push({ bytes, name });
      return `/chat/exports/${name}`;
    },
    ...more,
  };
  const call = (args: Record<string, unknown>) => {
    const tool = TOOLS.find((each) => each.name === "render_product");
    assert.ok(tool);
    return tool.run(space, args as never) as Promise<ToolImage>;
  };
  return { call, asked, offered, space };
}

/** The plates put together of a request, with their look. */
function platesOf(request: Parameters<AskProduct>[0] | undefined) {
  const scene = request?.scene;
  assert.ok(scene?.kind === "plates");
  return scene;
}

describe("product pictures and animations, from the chat", () => {
  it("draws a picture on white in a square, in the colours of the wood, its engravings burnt in, and offers it to download", async () => {
    const { call, asked, offered } = workspace();
    const answer = await call({ title: "Die Box" });
    assert.equal(answer.image, PREVIEW);
    assert.equal(answer.type, "image/jpeg");
    assert.deepEqual(answer.files, ["/chat/exports/Die Box.jpg"]);
    assert.deepEqual(offered, [{ bytes: FILE, name: "Die Box.jpg" }]);
    const [request] = asked;
    assert.ok(request);
    assert.deepEqual(
      [request.format, request.background, request.width, request.height],
      ["jpeg", "white", SHOWN_PIXELS.picture, SHOWN_PIXELS.picture],
    );
    assert.equal(request.plan.frames.length, 1);
    assert.equal(platesOf(request).look.wood, LOOKS["plywood-3"]?.sheet);
    // The mark on the front burnt in, in the colour of the burn of plywood.
    assert.ok(
      platesOf(request).model.parts.some((part) =>
        part.front?.some(
          (layer) =>
            layer.kind === "svg" &&
            layer.svg.includes(LOOKS["plywood-3"]?.engrave ?? "?"),
        ),
      ),
    );
    const text = JSON.parse(answer.text);
    assert.equal(text.title, "Die Box");
    assert.equal(text.file, "/chat/exports/Die Box.jpg");
    assert.equal(text.format, "jpeg");
    assert.equal(text.bytes, 5);
    assert.equal(text.frames, undefined);
    assert.equal(typeof text.ms, "number");
    assert.match(text.note, /shows the picture on a card with Download/);
  });

  it("turns round the piece as a GIF of the frames, the size, the shape, the background and the pose asked", async () => {
    const { call, asked } = workspace();
    const answer = await call({
      title: "Turning",
      motion: "turntable",
      frames: 12,
      seconds: 2,
      pixels: 600,
      shape: "portrait",
      background: "grey",
      pose: [{ joint: "Lid", at: "max" }],
      turn: 20,
      tilt: 30,
    });
    const [request] = asked;
    assert.ok(request);
    assert.deepEqual(
      [request.format, request.background, request.width, request.height],
      ["gif", "grey", 480, 600],
    );
    assert.equal(request.plan.frames.length, 12);
    assert.deepEqual(request.plan.pose, { Lid: 110 });
    assert.ok(
      Math.abs((request.plan.frames[0]?.yaw ?? 0) + (20 * Math.PI) / 180) <
        1e-12,
    );
    const text = JSON.parse(answer.text);
    assert.deepEqual(
      [text.frames, text.seconds, text.name],
      [12, 2, "Turning.gif"],
    );
    assert.match(text.note, /shows the animation on a card/);
    assert.match(text.note, /a small frame of it/);
  });

  it("leaves the marks out only where the user asked for it in so many words", async () => {
    const words = "without the engravings, please";
    const { call, asked } = workspace(assembledBox(), {
      said: (said) => said === words,
    });
    await call({ title: "Bare", bare: words });
    assert.ok(
      platesOf(asked[0]).model.parts.every(
        (part) => part.front === null && part.back === null,
      ),
    );
    await assert.rejects(
      call({ title: "Bare", bare: "no pictures on it at all" }),
      /The user didn't write "no pictures on it at all" in the chat/,
    );
  });

  it("names every reason at once, and why the window drew none", async () => {
    await assert.rejects(
      workspace(assembledBox(), { product: undefined }).call({ title: "Box" }),
      {
        name: "DocumentError",
        message:
          "This client draws no 3D pictures: the window of Promptline does.",
      },
    );
    await assert.rejects(
      workspace(assembledBox(), { offerFile: undefined }).call({
        title: "Box",
      }),
      /This client draws no 3D pictures/,
    );
    await assert.rejects(
      workspace(createDocument()).call({ title: "None", motion: "assembly" }),
      /The laser cuts no part out of the design yet/,
    );
    await assert.rejects(
      workspace().call({
        title: "Box",
        format: "gif",
        background: "transparent",
        pose: [{ joint: "Drawer", at: 10 }],
      }),
      (error: Error) =>
        error.message.startsWith(
          "The product picture waits for 3 things, which all need mending before you call it again: (1) No joint is named Drawer",
        ) &&
        error.message.includes("(2) A GIF moves") &&
        error.message.includes("(3) Only a PNG has a clear background"),
    );
    // A box of one part comes together from nothing.
    const one = boxDocument();
    const single: Document = {
      ...one,
      layers: one.layers.map((layer) =>
        layer.id === "cut" ? { ...layer, objects: ["bottom"] } : layer,
      ),
    };
    await assert.rejects(
      workspace(single).call({ title: "One", motion: "assembly" }),
      {
        message:
          "An assembly takes 2 parts at least, and the model shows 1: place the parts with place_parts, or take a picture or a turntable.",
      },
    );
    await assert.rejects(
      workspace(assembledBox(), {}, "WebGL isn't available").call({
        title: "Box",
      }),
      { message: "The product picture wasn't drawn: WebGL isn't available." },
    );
    // The page's own reason is a sentence already, which gets no second full stop.
    await assert.rejects(
      workspace(
        assembledBox(),
        {},
        "this system gives it no WebGL to draw with.",
      ).call({ title: "Box" }),
      {
        message:
          "The product picture wasn't drawn: this system gives it no WebGL to draw with.",
      },
    );
  });

  it("makes a picture for the command of the 3D view, by the same checks", async () => {
    const { space, offered } = workspace();
    assert.deepEqual(
      await productFromWindow(space, {
        title: "From the view",
        background: "transparent",
        turn: 40,
        tilt: 20,
      }),
      { file: "/chat/exports/From the view.png", name: "From the view.png" },
    );
    assert.equal(offered[0]?.name, "From the view.png");
    assert.deepEqual(await productFromWindow(space, { title: 3 }), {
      error: "The window asked for a product picture that it can't make.",
    });
    assert.deepEqual(
      await productFromWindow(space, {
        title: "Clear",
        format: "jpeg",
        background: "transparent",
      }),
      {
        error:
          "Only a PNG has a clear background: take png, or another background for a JPEG, a GIF or a video.",
      },
    );
    // Without parts, or with some that lie nowhere yet, in the words of the window.
    assert.deepEqual(
      await productFromWindow(
        workspace(createDocument()).space,
        { title: "None" },
        "de",
      ),
      {
        error:
          "Noch nichts zu zeigen: Zeichne zuerst den Entwurf, auf einer Ebene, die gefertigt wird.",
      },
    );
    // The 3D view asks for the parts put together, whatever is drawn beside them.
    assert.deepEqual(
      await productFromWindow(
        workspace(createDocument()).space,
        { title: "None", made_into: "piece" },
        "de",
      ),
      {
        error:
          "Noch nichts zu zeigen: Der Laser schneidet kein Teil aus dem Entwurf.",
      },
    );
    const { bottom } = BOX_PARTS;
    const loose: Document = {
      ...boxDocument(),
      assembly: { parts: { bottom } as typeof BOX_PARTS },
    };
    const waits = await productFromWindow(
      workspace(loose).space,
      { title: "Loose" },
      "de",
    );
    assert.ok("error" in waits);
    assert.match(
      waits.error,
      /^Das Teil ist noch nicht vollständig: 2 Teile .* fehlen aber im Modell .*bitte den Chat darum\.$/,
    );
    assert.doesNotMatch(waits.error, /place_parts|leave_out/);
    const broken = workspace(assembledBox(), {
      offerFile: async () => {
        throw new Error("The disk is full.");
      },
    });
    await assert.rejects(
      productFromWindow(broken.space, { title: "Full" }),
      /The disk is full/,
    );
  });
});
