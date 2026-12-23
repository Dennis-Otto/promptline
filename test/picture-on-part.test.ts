import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { attachedFiles } from "../src/main/attached.ts";
import { keptLine, type RunningMcp, startMcp } from "../src/main/mcp/server.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { clippedPicture } from "../src/renderer/canvas/engrave.ts";
import type { Kit } from "../src/renderer/canvas/kit.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import {
  clipEdit,
  clipPixels,
  coverageOf,
  frameArea,
  framePrompt,
  objectsShape,
  PICTURE_SHAPES,
  partShape,
  pictureLoops,
  placeOnPart,
  referenceFrame,
} from "../src/shared/document/clip.ts";
import { History } from "../src/shared/document/history.ts";
import {
  checkObject,
  clipProblem,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  type Frame,
  frameProblem,
  generatedProblem,
  type Picture,
} from "../src/shared/document/model.ts";
import { apply } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import type { GeometryRequest } from "../src/shared/geometry-request.ts";
import { tempFolder } from "./temp.ts";

/** A PNG of the size, at 254 pixels per inch: 10 pixels a mm. */
function pngBytes(width: number, height: number): Uint8Array {
  const u32 = (value: number) => [
    (value >>> 24) & 255,
    (value >>> 16) & 255,
    (value >>> 8) & 255,
    value & 255,
  ];
  const chunk = (type: string, data: number[]) => [
    ...u32(data.length),
    ...type.split("").map((character) => character.charCodeAt(0)),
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
    ...chunk("IHDR", [...u32(width), ...u32(height), 8, 6, 0, 0, 0]),
    ...chunk("pHYs", [...u32(10_000), ...u32(10_000), 1]),
    ...chunk("IDAT", [0]),
    ...chunk("IEND", []),
  ]);
}

const PNG = "data:image/png;base64,iVBORw0KGgo=";

const photo: Picture = {
  id: "photo",
  kind: "image",
  name: "Photo",
  transform: [1, 0, 0, 1, 10, 20],
  style: DEFAULT_STYLE,
  process: null,
  width: 40,
  height: 20,
  src: PNG,
};

const square = (x: number, y: number, side: number) => [
  [x, y] as const,
  [x + side, y] as const,
  [x + side, y + side] as const,
  [x, y + side] as const,
];

/** The welcome document, with a picture on the layer that engraves. */
function withPhoto(object: Picture = photo): Document {
  return apply(welcomeDocument(), {
    type: "add-object",
    layer: "engrave",
    index: 0,
    object,
  }).document;
}

const run = (space: Workspace, name: string, args: Record<string, unknown>) =>
  (TOOLS.find((each) => each.name === name) as (typeof TOOLS)[number]).run(
    space,
    args as never,
  );

describe("the shape that a picture is cut to", () => {
  it("is a part that the laser cuts, by its id or its name, with its holes", () => {
    const document = welcomeDocument();
    const frame = partShape(document, "frame");
    assert.ok(frame);
    assert.equal(frame.part, "frame");
    assert.equal(frame.name, "Frame");
    assert.deepEqual(frame.objects, ["frame"]);
    assert.deepEqual(frame.box, { x: 20, y: 20, width: 260, height: 160 });
    assert.equal(partShape(document, "Frame")?.part, "frame");
    // The star engraves, so it is no part.
    assert.equal(partShape(document, "star"), null);
  });

  it("is any closed shape, but no picture and no open line", () => {
    const document = welcomeDocument();
    const star = objectsShape(
      [document.objects.star as DrawObject],
      "star",
      "Star",
    );
    assert.ok(star);
    assert.equal(star.loops.length, 1);
    assert.equal(objectsShape([photo], "photo", "Photo"), null);
    const line: DrawObject = {
      id: "line",
      kind: "path",
      name: "Line",
      transform: [1, 0, 0, 1, 0, 0],
      style: DEFAULT_STYLE,
      process: null,
      d: "M 0 0 L 10 10",
    };
    assert.equal(objectsShape([line], "line", "Line"), null);
  });
});

describe("the pixels of a picture cut to a shape", () => {
  it("covers a pixel as far as it lies inside, even-odd, smooth at the edges", () => {
    // A square of 2 pixels in 4 × 4, from 1 to 3: wholly inside, the rest clear.
    const inside = coverageOf(4, 4, [square(1, 1, 2)]);
    assert.deepEqual(
      [...inside],
      [0, 0, 0, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 0, 0, 0],
    );
    // Half a pixel on each side, and a span within one pixel.
    const half = coverageOf(3, 1, [square(0.5, 0, 1)]);
    assert.deepEqual([...half], [128, 128, 0]);
    const within = coverageOf(2, 1, [square(0.25, 0, 0.5)]);
    assert.deepEqual([...within], [64, 0]);
    // A hole stays clear, and what lies beyond the picture is left out.
    const holed = coverageOf(4, 4, [square(-1, -1, 6), square(1, 1, 2)]);
    assert.deepEqual(
      [...holed],
      [255, 255, 255, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 255, 255, 255],
    );
    // A shape wholly left of the picture covers none of it.
    assert.deepEqual([...coverageOf(2, 1, [square(-4, 0, 1)])], [0, 0]);
    // An edge that ends right of the picture, and one below it.
    const right = coverageOf(2, 1, [square(1, 0, 3)]);
    assert.deepEqual([...right], [0, 255]);
    assert.deepEqual([...coverageOf(2, 2, [square(0, 5, 1)])], [0, 0, 0, 0]);
  });

  it("goes clear outside, white where wholly clear, and counts what shows", () => {
    const rgba = new Uint8Array([10, 20, 30, 255, 40, 50, 60, 200]);
    const made = clipPixels(rgba, 2, 1, [square(0, 0, 1)]);
    assert.deepEqual([...made.rgba], [10, 20, 30, 255, 255, 255, 255, 0]);
    assert.equal(made.shown, 1);
    // A half-covered pixel keeps half of its alpha.
    const edge = clipPixels(new Uint8Array([0, 0, 0, 200]), 1, 1, [
      square(0.5, 0, 1),
    ]);
    assert.deepEqual([...edge.rgba], [0, 0, 0, 100]);
  });

  it("takes the outlines on the artboard into the pixels of the picture", () => {
    assert.deepEqual(
      pictureLoops(photo, [[[10, 20] as const, [50, 40] as const]], {
        width: 80,
        height: 40,
      }),
      [
        [
          [0, 0],
          [80, 40],
        ],
      ],
    );
    // Turned a quarter round, and flat.
    const turned = { ...photo, transform: [0, 1, -1, 0, 10, 0] as const };
    assert.deepEqual(
      pictureLoops(turned, [[[10, 5] as const]], { width: 40, height: 20 }),
      [[[5, 0]]],
    );
    assert.equal(
      pictureLoops(
        { ...photo, transform: [0, 0, 0, 0, 0, 0] },
        [[[1, 1] as const]],
        { width: 1, height: 1 },
      ),
      null,
    );
  });

  it("is one step that keeps the engraving, and names the part", () => {
    const document = withPhoto();
    const shape = { part: "frame", name: "Frame" };
    const plain = clipEdit(document, "photo", shape, "data:a", null);
    assert.equal(plain?.label, "Cut Photo to Frame");
    assert.deepEqual(plain?.operations[0], {
      type: "update-object",
      id: "photo",
      patch: {
        src: "data:a",
        original: undefined,
        raster: undefined,
        clip: "frame",
      },
    });
    const engraved = withPhoto({ ...photo, raster: { mode: "threshold" } });
    const kept = clipEdit(engraved, "photo", shape, "data:a", "data:b");
    assert.deepEqual(kept?.operations[0], {
      type: "update-object",
      id: "photo",
      patch: {
        src: "data:b",
        original: "data:a",
        raster: { mode: "threshold" },
        clip: "frame",
      },
    });
    assert.equal(clipEdit(document, "star", shape, "data:a", null), null);
    assert.equal(
      stepLabel("Cut Photo to Frame", "de"),
      "Photo auf Frame zuschneiden",
    );
    assert.equal(
      stepLabel("Put Photo on Frame", "de"),
      "Photo auf Frame legen",
    );
  });

  it("is made in the window from the picture's own pixels, as PNG", () => {
    const calls: string[] = [];
    const fake = (decodes: boolean, encodes = true) =>
      ({
        Paint: class {
          setAntiAlias() {}
          delete() {}
        },
        Color4f: () => "clear",
        XYWHRect: (x: number, y: number, w: number, h: number) => [x, y, w, h],
        ColorType: { RGBA_8888: "rgba" },
        AlphaType: { Unpremul: "unpremul" },
        ColorSpace: { SRGB: "srgb" },
        MakeImageFromEncoded: () =>
          decodes
            ? { width: () => 4, height: () => 2, delete: () => {} }
            : null,
        MakeSurface: (width: number, height: number) => ({
          getCanvas: () => ({ clear: () => {}, drawImageRect: () => {} }),
          makeImageSnapshot: () => ({
            readPixels: () => new Uint8Array(width * height * 4).fill(255),
            delete: () => {},
          }),
          delete: () => {},
        }),
        MakeImage: (info: { width: number; height: number }) => {
          calls.push(`png ${info.width} ${info.height}`);
          return {
            encodeToBytes: () => (encodes ? new Uint8Array([1, 2, 3]) : null),
            delete: () => {},
          };
        },
      }) as unknown as Kit;
    // The top left of the photo of 40 × 20 mm at 10, 20, of 4 × 2 pixels.
    const left = [square(0, 0, 30).map(([x, y]) => [x, y] as const)];
    const made = clippedPicture(fake(true), photo, left);
    assert.deepEqual(made, { src: "data:image/png;base64,AQID", shown: 2 });
    assert.deepEqual(calls, ["png 4 2"]);
    assert.equal(clippedPicture(fake(false), photo, left), null);
    assert.equal(clippedPicture(fake(true, false), photo, left), null);
    assert.equal(
      clippedPicture(
        fake(true),
        { ...photo, transform: [0, 0, 0, 0, 0, 0] },
        left,
      ),
      null,
    );
  });
});

describe("the frame of a picture of a part", () => {
  it("frames the part with a margin, in the shape that wastes least", () => {
    const wide = referenceFrame("side", { x: 0, y: 0, width: 300, height: 40 });
    assert.equal(wide.shape, "landscape");
    assert.deepEqual(wide.frame, {
      part: "side",
      x: -12,
      y: -88,
      width: 324,
      height: 216,
      box: { width: 300, height: 40 },
    });
    assert.equal(
      referenceFrame("p", { x: 0, y: 0, width: 40, height: 300 }).shape,
      "portrait",
    );
    const small = referenceFrame("p", { x: 5, y: 5, width: 20, height: 20 });
    assert.equal(small.shape, "square");
    // At least 2 mm round a small part.
    assert.deepEqual(small.frame, {
      part: "p",
      x: -2,
      y: -2,
      width: 24,
      height: 24,
      box: { width: 20, height: 20 },
    });
    assert.deepEqual(
      frameArea({ x: 5, y: 5, width: 20, height: 20 }, small.frame),
      {
        x: 3,
        y: 3,
        width: 24,
        height: 24,
      },
    );
    assert.deepEqual(Object.keys(PICTURE_SHAPES), [
      "square",
      "landscape",
      "portrait",
    ]);
  });

  it("lays a picture over its frame on the same part, else over the part and a margin", () => {
    const box = { x: 100, y: 50, width: 20, height: 20 };
    const { frame } = referenceFrame("p", { ...box, x: 0, y: 0 });
    // The part moved, but is the same: the frame goes with it.
    assert.deepEqual(placeOnPart({ part: "p", box }, 1, frame), {
      x: 98,
      y: 48,
      width: 24,
      height: 24,
      framed: true,
    });
    // Another shape of picture covers the frame in its own proportions.
    assert.deepEqual(placeOnPart({ part: "p", box }, 2, frame), {
      x: 86,
      y: 48,
      width: 48,
      height: 24,
      framed: true,
    });
    // Another part, or the part changed: the part and a margin, covered.
    for (const other of [
      { ...frame, part: "q" },
      { ...frame, box: { width: 30, height: 20 } },
      { ...frame, box: { width: 20, height: 30 } },
    ] as Frame[]) {
      assert.equal(placeOnPart({ part: "p", box }, 1, other).framed, false);
    }
    assert.deepEqual(placeOnPart({ part: "p", box }, 0.5), {
      x: 98,
      y: 36,
      width: 24,
      height: 48,
      framed: false,
    });
  });

  it("tells the picture model to keep the framing, in its shape", () => {
    assert.match(framePrompt("square"), /a square picture/);
    assert.match(framePrompt("landscape"), /landscape picture of 3:2/);
    assert.match(framePrompt("portrait"), /portrait picture of 2:3/);
    assert.match(framePrompt("square"), /edge to edge/);
  });

  it("is kept with the picture, and checked as the document is", () => {
    const frame = referenceFrame("frame", {
      x: 0,
      y: 0,
      width: 10,
      height: 10,
    }).frame;
    assert.equal(frameProblem(frame), null);
    assert.equal(
      generatedProblem({ prompt: "metal", provider: "chatgpt", frame }),
      null,
    );
    for (const wrong of [
      null,
      { ...frame, part: "" },
      { ...frame, width: 0 },
      { ...frame, x: Number.NaN },
      { ...frame, y: 1e9 },
      { ...frame, box: { width: 1 } },
    ]) {
      assert.match(frameProblem(wrong) ?? "", /names a part/);
    }
    assert.match(
      generatedProblem({ prompt: "x", provider: "chatgpt", frame: {} }) ?? "",
      /where it lies over its part/,
    );
    assert.equal(clipProblem("frame"), null);
    assert.match(clipProblem("x".repeat(201)) ?? "", /at most 200/);
    assert.match(clipProblem(3) ?? "", /names a part/);
    checkObject({ ...photo, src: "data:image/png;base64,AAAA", clip: "frame" });
    assert.throws(
      () =>
        checkObject({
          ...photo,
          src: "data:image/png;base64,AAAA",
          clip: "" as string,
        }),
      /What the object photo is cut to is wrong/,
    );
  });
});

describe("pictures of the tools as files of the chat", () => {
  it("keeps each in a folder of the app's own, which the chat reads", () => {
    const folder = tempFolder("promptline-kept-test-");
    let made = 0;
    const attached = attachedFiles(undefined, () => {
      made += 1;
      return folder;
    });
    const png = attached.keep(new Uint8Array([1]), "image/png");
    const jpeg = attached.keep(new Uint8Array([2]), "image/jpeg");
    const gif = attached.keep(new Uint8Array([3]), "image/gif");
    assert.deepEqual(
      [png, jpeg, gif].map((file) => path.basename(file)),
      ["picture-1.png", "picture-2.jpg", "picture-3.gif"],
    );
    assert.equal(made, 1);
    assert.deepEqual([...attached.read(jpeg)], [2]);
    assert.deepEqual([...readFileSync(gif)], [3]);
    // In a folder of its own in the temp folder where none is given, which goes after.
    const own = attachedFiles().keep(new Uint8Array([4]), "image/png");
    assert.ok(existsSync(own));
    assert.equal(path.dirname(path.dirname(own)), tmpdir());
    rmSync(path.dirname(own), { recursive: true, force: true });
    assert.match(keptLine([png]), /^The picture is kept as a file of the chat/);
    assert.match(keptLine([png, jpeg]), /^The pictures are kept as files/);
  });
});

/** A workspace of the welcome document with a picture of the chat and the window's geometry. */
function onParts(
  more: Partial<Workspace> = {},
  origin?: Record<string, unknown>,
) {
  const chat = "/chat/1/Metal.png";
  const attached = attachedFiles(() => pngBytes(300, 300));
  attached.add(chat, origin as never);
  const asked: { request: GeometryRequest; document: Document }[] = [];
  const space: Workspace = {
    history: new History(withPhoto()),
    client: "Codex",
    changed: () => {},
    attachment: attached.read,
    origin: attached.origin,
    geometry: async (request, document) => {
      asked.push({ request, document });
      const id = request.ids[0] as string;
      const edit = clipEdit(
        document,
        id,
        request as { part: string; name: string },
        "data:image/png;base64,Q0xJUA==",
        (document.objects[id] as Picture).raster
          ? "data:image/png;base64,RU5HUg=="
          : null,
      );
      return edit;
    },
    ...more,
  };
  return { space, chat, asked };
}

describe("a picture put on a part", () => {
  it("lies over the frame that it was drawn in, cut to the part, engraved, in one step", async () => {
    const { frame } = referenceFrame("frame", {
      x: 0,
      y: 0,
      width: 260,
      height: 160,
    });
    const { space, chat, asked } = onParts(
      {},
      { prompt: "metal", provider: "chatgpt", frame },
    );
    const before = space.history.steps.length;
    const put = (await run(space, "put_picture_on_part", {
      picture: chat,
      part: "Frame",
      name: "Hull",
    })) as Record<string, unknown>;
    assert.deepEqual(put, {
      id: put.id,
      layer: put.layer,
      part: "frame",
      framed: true,
      x: 9.6,
      y: -40.4,
      width: 280.8,
      height: 280.8,
      engraved: "floyd-steinberg",
    });
    const made = space.history.document.objects[put.id as string] as Picture;
    assert.equal(made.clip, "frame");
    assert.equal(made.original, "data:image/png;base64,Q0xJUA==");
    assert.equal(made.src, "data:image/png;base64,RU5HUg==");
    assert.equal(made.generated?.frame?.part, "frame");
    assert.equal(space.history.steps.length, before + 1);
    assert.equal(space.history.steps.at(-1)?.label, "Put Hull on Frame");
    const request = asked[0]?.request as Extract<
      GeometryRequest,
      { kind: "clip" }
    >;
    assert.equal(request.kind, "clip");
    assert.equal(request.part, "frame");
    assert.equal(request.loops.length, 1);
    // A picture made for a part goes on with this tool alone.
    assert.throws(
      () => run(space, "add_picture", { file: chat, x: 0, y: 0 }),
      /put it on with put_picture_on_part/,
    );
    // A picture cut to a part is replaced by putting another on it.
    await assert.rejects(
      async () =>
        run(space, "replace_picture", { id: put.id, file: "/chat/1/x.png" }),
      /is cut to the outline of frame/,
    );
  });

  it("covers a part with any picture, or cuts a picture of the drawing where it is", async () => {
    const { space, chat } = onParts();
    const put = (await run(space, "put_picture_on_part", {
      picture: chat,
      part: "star",
      engrave: false,
    })) as Record<string, unknown>;
    assert.equal(put.framed, false);
    assert.equal(put.engraved, "none");
    assert.equal(put.part, "star");
    const kept = (await run(space, "put_picture_on_part", {
      picture: "Photo",
      part: "Frame",
      keep_place: true,
    })) as Record<string, unknown>;
    assert.deepEqual(
      [kept.x, kept.y, kept.width, kept.height],
      [10, 20, 40, 20],
    );
    assert.equal(space.history.steps.at(-1)?.label, "Cut Photo to Frame");
    // An engraved picture of the drawing keeps its engraving, laid over the part.
    const engraved = onParts();
    engraved.space.history.commit({
      label: "Engrave",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "photo",
          patch: { raster: { mode: "jarvis" } },
        },
      ],
    });
    const laid = (await run(engraved.space, "put_picture_on_part", {
      picture: "photo",
      part: "frame",
    })) as Record<string, unknown>;
    assert.equal(laid.engraved, "jarvis");
    assert.deepEqual([laid.width, laid.height], [361.6, 180.8]);
  });

  it("cuts a picture to a group of closed shapes, by the group's name", async () => {
    const { space, chat, asked } = onParts();
    space.history.commit({
      label: "Group",
      author: { kind: "user" },
      operations: [
        { type: "add-group", group: { id: "badge", name: "Badge" } },
        { type: "update-object", id: "star", patch: { group: "badge" } },
        { type: "update-object", id: "circle", patch: { group: "badge" } },
      ],
    });
    const put = (await run(space, "put_picture_on_part", {
      picture: chat,
      part: "Badge",
      engrave: false,
    })) as Record<string, unknown>;
    assert.equal(put.part, "Badge");
    const request = asked.at(-1)?.request as Extract<
      GeometryRequest,
      { kind: "clip" }
    >;
    assert.equal(request.name, "Badge");
    assert.ok(request.loops.length >= 2);
  });

  it("puts on of the new pictures of a slideshow only the one that the user chose or named", async () => {
    const chosen = { now: false as boolean | null };
    const { space, chat } = onParts({
      chosen: () => chosen.now,
      said: (words) => "nimm das metall".includes(words.toLowerCase()),
    });
    await assert.rejects(
      async () =>
        run(space, "put_picture_on_part", { picture: chat, part: "frame" }),
      /The user hasn't chosen this picture: .*Use This One/,
    );
    await assert.rejects(
      async () =>
        run(space, "put_picture_on_part", {
          picture: chat,
          part: "frame",
          said: "the shiny one",
        }),
      /The user didn't write "the shiny one" in the chat/,
    );
    const named = (await run(space, "put_picture_on_part", {
      picture: chat,
      part: "frame",
      said: "Nimm das Metall",
    })) as Record<string, unknown>;
    assert.equal(named.part, "frame");
    // Chosen with Use This One, it goes without words; a picture of the drawing always.
    chosen.now = true;
    assert.equal(
      (
        (await run(space, "put_picture_on_part", {
          picture: chat,
          part: "star",
        })) as Record<string, unknown>
      ).part,
      "star",
    );
    chosen.now = false;
    assert.equal(
      (
        (await run(space, "put_picture_on_part", {
          picture: "photo",
          part: "circle",
        })) as Record<string, unknown>
      ).part,
      "circle",
    );
  });

  it("refuses what it can't cut, and says why", async () => {
    const { space, chat } = onParts();
    await assert.rejects(
      async () =>
        run(space, "put_picture_on_part", { picture: chat, part: "Nothing" }),
      /There is no part or shape Nothing/,
    );
    await assert.rejects(
      async () =>
        run(space, "put_picture_on_part", { picture: chat, part: "Photo" }),
      /Photo has no closed outline/,
    );
    await assert.rejects(
      async () =>
        run({ ...space, geometry: undefined }, "put_picture_on_part", {
          picture: chat,
          part: "frame",
        }),
      /which cuts the picture/,
    );
    await assert.rejects(
      async () =>
        run(space, "put_picture_on_part", {
          picture: chat,
          part: "frame",
          keep_place: true,
        }),
      /a picture of the chat has no place yet/,
    );
    await assert.rejects(
      async () =>
        run(
          { ...space, geometry: async () => ({ unavailable: "it is closed" }) },
          "put_picture_on_part",
          { picture: chat, part: "frame" },
        ),
      /can't be cut: it is closed/,
    );
    await assert.rejects(
      async () =>
        run({ ...space, geometry: async () => null }, "put_picture_on_part", {
          picture: "photo",
          part: "circle",
          keep_place: true,
        }),
      /Nothing of Photo lies on Circle/,
    );
  });
});

describe("new pictures drawn from a picture of a part", () => {
  const generating = (keep?: Workspace["keep"]) => {
    const asked: unknown[] = [];
    const drawn: unknown[] = [];
    const { space } = onParts({
      picture: async (document, dpi, look, view) => {
        drawn.push({ objects: Object.keys(document.objects), dpi, look, view });
        return new Uint8Array([7, 7]);
      },
      generate: async (prompt, count, from, framed) => {
        asked.push({ prompt, count, from, framed });
        return { files: ["/codex/metal.png"] };
      },
      keep,
    });
    return { space, asked, drawn };
  };

  it("draws the part and what lies on it, framed, and keeps the frame", async () => {
    const kept: string[] = [];
    const { space, asked, drawn } = generating((bytes, type) => {
      kept.push(`${bytes.length} ${type}`);
      return "/kept/picture-1.png";
    });
    const answer = await run(space, "generate_pictures", {
      prompt: "Brushed aluminium with rivets",
      from: ["frame"],
    });
    assert.deepEqual(answer, {
      files: ["/codex/metal.png"],
      part: "frame",
      reference: "/kept/picture-1.png",
      shape: "landscape",
      transparent: false,
      styleReference: false,
    });
    assert.deepEqual(kept, ["2 image/png"]);
    const [{ prompt, from, framed }] = asked as [
      {
        prompt: string;
        from: string[];
        framed: { frame: Frame; shape: string };
      },
    ];
    assert.match(
      prompt,
      /^Brushed aluminium with rivets\n\nThe attached picture/,
    );
    assert.deepEqual(from, ["data:image/png;base64,Bwc="]);
    assert.equal(framed.shape, "landscape");
    assert.equal(framed.frame.part, "frame");
    const [{ objects, dpi, look, view }] = drawn as [
      {
        objects: string[];
        dpi: number;
        look: boolean;
        view: { region: { width: number } };
      },
    ];
    // The frame and all that lies on it, the photo too, but nothing beside it.
    assert.deepEqual(objects.sort(), ["circle", "frame", "star", "title"]);
    assert.equal(look, false);
    assert.equal(dpi, (1024 * 25.4) / view.region.width);
  });

  it("takes one part at a time, without a place, and draws it by the window", async () => {
    const { space } = generating();
    assert.deepEqual(
      await run(space, "generate_pictures", { prompt: "x", from: ["star"] }),
      {
        files: ["/codex/metal.png"],
        part: "star",
        shape: "square",
        transparent: false,
        styleReference: false,
      },
    );
    await assert.rejects(
      async () =>
        run(space, "generate_pictures", {
          prompt: "x",
          from: ["frame", "star"],
        }),
      /Give one part at a time/,
    );
    await assert.rejects(
      async () =>
        run(space, "generate_pictures", {
          prompt: "x",
          from: ["frame"],
          place: { x: 0, y: 0, width: 10 },
        }),
      /leave place out/,
    );
    await assert.rejects(
      async () =>
        run(
          { ...space, picture: async () => ({ unavailable: "it is closed" }) },
          "generate_pictures",
          { prompt: "x", from: ["frame"] },
        ),
      /drew no picture of Frame: it is closed/,
    );
  });
});

describe("the pictures of tools through the server", () => {
  it("go to the agent as images and as files of the chat, which it can give on", async () => {
    const kept: string[] = [];
    const running: RunningMcp = await startMcp({
      history: new History(welcomeDocument()),
      clients: new Map([["secret", "Codex"]]),
      changed: () => {},
      picture: async () => new Uint8Array([137, 80, 78, 71]),
      keep: (_bytes, type) => {
        kept.push(type);
        return "/kept/picture-1.png";
      },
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
    const texts = (result.content as { type: string; text?: string }[])
      .filter((each) => each.type === "text")
      .map((each) => each.text);
    assert.equal(texts.length, 2);
    assert.match(
      texts[1] ?? "",
      /a file of the chat.*: \/kept\/picture-1\.png$/,
    );
    assert.deepEqual(kept, ["image/png"]);
    await client.close();
    await running.close();
  });
});
