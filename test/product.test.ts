import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  LOOKS as MATERIAL_LOOKS,
  mixColour,
} from "../src/shared/document/look.ts";
import type {
  Document,
  DrawObject,
  Layer,
} from "../src/shared/document/model.ts";
import { solidModel } from "../src/shared/solid/model.ts";
import {
  burnIn,
  easeIn,
  formatKind,
  GRAIN_PIXELS,
  grainOffset,
  grainTile,
  HERO_TILT,
  HERO_TURN,
  MAX_FRAMES,
  MIN_FRAMES,
  MOST_PIXELS,
  PRODUCT_TYPES,
  type ProductAsk,
  productAngles,
  productAsk,
  productDocument,
  productFileName,
  productLook,
  productPlan,
  productSize,
  SHOWN_PIXELS,
  TURN_FRAMES,
  TURN_SECONDS,
  VIDEO_FPS,
} from "../src/shared/solid/product.ts";
import { MOST_ALIKE, stillOrder } from "../src/shared/solid/stills.ts";
import { LOOK_ANGLES } from "../src/shared/solid/views.ts";
import { flat, plate, plateModel } from "./plates-fakes.ts";
import { assembledBox, boxDocument } from "./solidcraft-fakes.ts";

/** The box of the fakes, assembled: its bottom, its front standing on it and its lid. */
const BOX = solidModel(assembledBox(), []);
const ORDER = stillOrder(BOX, ["bottom", "front", "lid"]);

/** The ask of a picture as the tool makes it without options, with some changed. */
function asked(more: Partial<ProductAsk> = {}): ProductAsk {
  const made = productAsk({}, {}).ask;
  assert.ok(made);
  return { ...made, ...more };
}

describe("the options of a product picture", () => {
  it("takes a JPEG on white in a square unless asked, a PNG on clear and a GIF that moves", () => {
    assert.deepEqual(productAsk({}, { Lid: 30 }), {
      reasons: [],
      ask: {
        motion: "still",
        format: "jpeg",
        background: "white",
        shape: "square",
        pixels: null,
        parts: null,
        look: null,
        turn: null,
        tilt: null,
        pose: { Lid: 30 },
        apart: false,
        frames: null,
        seconds: null,
      },
    });
    assert.equal(
      productAsk({ background: "transparent" }, {}).ask?.format,
      "png",
    );
    assert.equal(productAsk({ motion: "turntable" }, {}).ask?.format, "gif");
    const full = productAsk(
      {
        motion: "assembly",
        format: "mp4",
        background: "grey",
        shape: "story",
        pixels: 1920,
        parts: 2,
        turn: 10,
        tilt: 40,
        seconds: 4,
      },
      {},
    ).ask;
    assert.deepEqual(
      [full?.format, full?.shape, full?.pixels, full?.parts, full?.turn],
      ["mp4", "story", 1920, 2, 10],
    );
    assert.deepEqual(
      productAsk({ look: "front", apart: true, frames: 12 }, {}).reasons,
      [
        "frames and seconds are for an animation: give motion turntable or assembly.",
      ],
    );
  });

  it("names every reason why it can't be made at once", () => {
    assert.deepEqual(productAsk({ format: "gif" }, {}).reasons, [
      "A GIF moves: give motion turntable or assembly, or take jpeg or png for a picture.",
    ]);
    assert.deepEqual(
      productAsk(
        { motion: "turntable", format: "jpeg", background: "transparent" },
        {},
      ).reasons,
      [
        "A turntable moves, which a JPEG doesn't: take gif, webm or mp4.",
        "Only a PNG has a clear background: take png, or the background white or grey for a JPEG, a GIF or a video.",
      ],
    );
    const many = productAsk(
      {
        motion: "assembly",
        format: "webm",
        pixels: 2400,
        look: "top",
        tilt: 10,
        apart: true,
        parts: 1,
        frames: 60,
        seconds: 1,
      },
      {},
    );
    assert.equal(many.ask, null);
    assert.deepEqual(many.reasons, [
      "A video takes 1920 pixels on its longer side at most, not 2400.",
      "Give look, or turn and tilt for a view of your own, not both.",
      "An assembly brings the parts together, so it can't show them apart: leave apart out.",
      "An assembly takes 2 parts at least.",
      `A video has ${VIDEO_FPS} frames a second: give seconds, not frames.`,
      "60 frames in 1 s show for less than 20 ms each, which a browser slows down: give fewer frames or more seconds.",
    ]);
    assert.deepEqual(
      productAsk({ motion: "turntable", pixels: 1200, look: "top" }, {})
        .reasons,
      ["A gif takes 1080 pixels on its longer side at most, not 1200."],
    );
    assert.deepEqual(productAsk({ seconds: 3 }, {}).reasons, [
      "frames and seconds are for an animation: give motion turntable or assembly.",
    ]);
  });

  it("knows the kind, the type and the size of each format and shape", () => {
    assert.deepEqual(
      (["jpeg", "png", "gif", "webm", "mp4"] as const).map(formatKind),
      ["picture", "picture", "gif", "video", "video"],
    );
    assert.equal(PRODUCT_TYPES.mp4, "video/mp4");
    assert.deepEqual(productSize("square", "jpeg", null), {
      width: SHOWN_PIXELS.picture,
      height: SHOWN_PIXELS.picture,
    });
    assert.deepEqual(productSize("portrait", "png", 1000), {
      width: 800,
      height: 1000,
    });
    assert.deepEqual(productSize("landscape", "gif", null), {
      width: 720,
      height: 480,
    });
    // A video takes even sides, as its codecs do, and never more than it can.
    assert.deepEqual(productSize("story", "mp4", null), {
      width: 608,
      height: 1080,
    });
    assert.deepEqual(productSize("story", "webm", 4000), {
      width: 1080,
      height: MOST_PIXELS.video,
    });
    assert.deepEqual(productSize("landscape", "gif", 5000), {
      width: 1080,
      height: 720,
    });
  });

  it("looks from the front right a little above unless asked, from a look or from a turn and a tilt", () => {
    const [yaw, pitch] = productAngles({ look: null, turn: null, tilt: null });
    assert.ok(Math.abs(yaw + (HERO_TURN * Math.PI) / 180) < 1e-12);
    assert.ok(Math.abs(pitch - (HERO_TILT * Math.PI) / 180) < 1e-12);
    assert.deepEqual(
      productAngles({ look: "back", turn: null, tilt: null }),
      LOOK_ANGLES.back,
    );
    assert.deepEqual(productAngles({ look: null, turn: -90, tilt: 0 }), [
      Math.PI / 2,
      0,
    ]);
  });

  it("names its file after the title", () => {
    assert.equal(productFileName("Box: oak?", "jpeg"), "Box_ oak_.jpg");
    assert.equal(productFileName("  ", "webm"), "Promptline.webm");
    assert.equal(productFileName("a".repeat(90), "gif").length, 84);
  });
});

describe("the plans of product pictures and animations", () => {
  it("plans a picture of the piece whole, its middle and the floor it stands on", () => {
    const plan = productPlan(BOX, ORDER, asked());
    assert.equal(plan.frames.length, 1);
    assert.equal(plan.delay, 0);
    assert.equal(plan.turning, false);
    assert.deepEqual(plan.frames[0]?.shown, ["bottom", "front", "lid"]);
    assert.deepEqual(plan.frames[0]?.moves, {});
    assert.equal(plan.floor, 0);
    assert.ok(plan.radius > 50);
    assert.deepEqual(
      plan.target.map((value) => Math.round(value)),
      [50, 30, 23],
    );
    // Two parts, and the parts apart, the floor under where they show.
    const two = productPlan(BOX, ORDER, asked({ parts: 2, apart: true }));
    assert.deepEqual(two.frames[0]?.shown, ["bottom", "front"]);
    assert.deepEqual(Object.keys(two.frames[0]?.moves ?? {}).sort(), [
      "bottom",
      "front",
    ]);
    assert.ok(two.floor < 0);
    // So for a turn round the parts apart: the shadow lies under them, not among them.
    const turned = productPlan(
      BOX,
      ORDER,
      asked({ motion: "turntable", format: "gif", parts: 2, apart: true }),
    );
    assert.equal(turned.floor, two.floor);
    // More parts asked than the model has shows all of them.
    assert.equal(
      productPlan(BOX, ORDER, asked({ parts: 9 })).frames[0]?.shown.length,
      3,
    );
  });

  it("plans a turn once round, the last frame just before the first, at one distance", () => {
    const plan = productPlan(
      BOX,
      ORDER,
      asked({ motion: "turntable", format: "gif" }),
    );
    assert.equal(plan.turning, true);
    assert.equal(plan.frames.length, TURN_FRAMES);
    assert.equal(plan.delay, (TURN_SECONDS * 1000) / TURN_FRAMES);
    const yaws = plan.frames.map((frame) => frame.yaw);
    const step = (yaws[1] as number) - (yaws[0] as number);
    assert.ok(Math.abs(step - (2 * Math.PI) / TURN_FRAMES) < 1e-12);
    assert.ok(
      Math.abs(
        (yaws.at(-1) as number) + step - (yaws[0] as number) - 2 * Math.PI,
      ) < 1e-9,
    );
    // Frames and seconds as asked, apart; a video by its seconds.
    const own = productPlan(
      BOX,
      ORDER,
      asked({
        motion: "turntable",
        format: "gif",
        frames: 8,
        seconds: 2,
        apart: true,
      }),
    );
    assert.equal(own.frames.length, 8);
    assert.equal(own.delay, 250);
    assert.equal(Object.keys(own.frames[3]?.moves ?? {}).length, 3);
    const short = productPlan(
      BOX,
      ORDER,
      asked({ motion: "turntable", format: "gif", seconds: 3 }),
    );
    assert.equal(short.frames.length, 30);
    const video = productPlan(
      BOX,
      ORDER,
      asked({ motion: "turntable", format: "webm", seconds: 2 }),
    );
    assert.equal(video.frames.length, 2 * VIDEO_FPS);
    assert.equal(video.delay, Math.round(1000 / VIDEO_FPS));
  });

  it("brings the parts in one after another, each from the way it goes in, then shows the piece whole", () => {
    const plan = productPlan(
      BOX,
      ORDER,
      asked({ motion: "assembly", format: "gif" }),
    );
    assert.equal(plan.turning, false);
    // 2.4 s: two parts of 0.6 s and the piece whole for 1.2 s, about 12 frames a second.
    assert.equal(plan.frames.length, 29);
    assert.equal(plan.delay, Math.round(2400 / 29));
    const [first] = plan.frames;
    assert.deepEqual(first?.shown, ["bottom"]);
    assert.deepEqual(first?.moves, {});
    const coming = plan.frames.slice(1, 12);
    assert.ok(coming.every((frame) => frame.shown.length === 2));
    const heights = coming.map(
      (frame) => Math.hypot(...(frame.moves.front ?? [0, 0, 0])) as number,
    );
    // Nearer and nearer, slowing as it meets its place, where it ends.
    for (let at = 1; at < heights.length; at += 1) {
      assert.ok((heights[at] as number) < (heights[at - 1] as number));
    }
    assert.equal(heights.at(-1), 0);
    assert.ok(plan.frames.slice(12, 23).every((frame) => "lid" in frame.moves));
    assert.deepEqual(plan.frames.at(-1), {
      shown: ["bottom", "front", "lid"],
      moves: {},
      yaw: first?.yaw,
      pitch: first?.pitch,
    });
    // Few frames for many parts: they come in together.
    const quick = productPlan(
      BOX,
      ORDER,
      asked({ motion: "assembly", format: "gif", frames: MIN_FRAMES }),
    );
    assert.equal(quick.frames.length, 6);
    assert.deepEqual(Object.keys(quick.frames[1]?.moves ?? {}).sort(), [
      "front",
      "lid",
    ]);
    // A video takes its frames by its seconds.
    const video = productPlan(
      BOX,
      ORDER,
      asked({ motion: "assembly", format: "mp4", seconds: 2 }),
    );
    assert.equal(video.frames.length, 2 * VIDEO_FPS);
    assert.ok(MAX_FRAMES >= TURN_FRAMES);
  });

  it("brings each of many alike parts in, also where they come together", () => {
    // Staves on a drum, more of one shape than a picture of a guide lifts.
    const staves = Array.from({ length: MOST_ALIKE + 2 }, (_, at) => ({
      ...plate(`stave-${at}`, flat([-36 + at * 9, -10, 63], 20), 5, 20),
      form: "stave",
    }));
    const model = plateModel([
      plate("drum", flat([-40, -40, 60], 80), 80, 80),
      ...staves,
    ]);
    const ids = model.parts.map(({ id }) => id);
    const quick = productPlan(
      model,
      stillOrder(model, ids),
      asked({ motion: "assembly", format: "gif", frames: MIN_FRAMES }),
    );
    assert.deepEqual(
      Object.keys(quick.frames[1]?.moves ?? {}).sort(),
      ids.slice(1).sort(),
    );
  });

  it("eases each part into its place", () => {
    assert.equal(easeIn(0), 0);
    assert.equal(easeIn(1), 1);
    assert.equal(easeIn(2), 1);
    assert.equal(easeIn(-1), 0);
    assert.equal(easeIn(0.5), 0.875);
  });
});

describe("the look of a piece made of its material", () => {
  it("takes the colours of plywood, its grain, its burn and its dark edges, and burns in the engraved pictures", () => {
    const look = productLook(boxDocument());
    const ply = MATERIAL_LOOKS["plywood-3"];
    assert.ok(ply);
    assert.deepEqual(
      [look.wood, look.grain, look.burn, look.finish],
      [ply.sheet, ply.grain, ply.engrave, "wood"],
    );
    assert.equal(look.edge, mixColour(ply.cut, ply.engrave, 0.45));
    assert.deepEqual([...look.burnt].sort(), ["odd", "photo", "snap"]);
    assert.equal(mixColour("#000000", "#ffffff", 0.5), "#808080");
  });

  it("prints what lies on a layer of prints in its colours, and leaves hidden layers and loose objects out", () => {
    const document = boxDocument();
    const photo = document.objects.photo as DrawObject;
    const loose: DrawObject = { ...photo, id: "loose" };
    const printed: Document = {
      ...document,
      layers: document.layers.map((layer) =>
        layer.id === "engrave" ? { ...layer, visible: false } : layer,
      ),
      objects: {
        ...document.objects,
        snap: { ...(document.objects.snap as DrawObject) },
        loose,
      },
    };
    assert.deepEqual(productLook(printed).burnt, []);
    const own: Document = {
      ...document,
      objects: {
        ...document.objects,
        photo: { ...photo, process: "print-and-cut" },
      },
    };
    assert.deepEqual([...productLook(own).burnt].sort(), ["odd", "snap"]);
  });

  it("knows the finish of acrylic, aluminium and plain sheets, and plywood where it knows no material", () => {
    const of = (id: string) =>
      productLook({ ...boxDocument(), material: { id, name: id } }).finish;
    assert.equal(of("acrylic-3"), "gloss");
    assert.equal(of("anodised-aluminium"), "metal");
    assert.equal(of("mdf-3"), "matte");
    assert.equal(of("rest-9"), "wood");
    // One that only its name tells of, as one of the user's own.
    assert.equal(of("cork-9"), "matte");
  });

  it("leaves the edges of slate and aluminium as they are, which no laser cuts, and those of acrylic clear", () => {
    const of = (id: string) =>
      productLook({ ...boxDocument(), material: { id, name: id } });
    for (const id of ["slate", "anodised-aluminium"]) {
      assert.equal(of(id).edge, MATERIAL_LOOKS[id]?.sheet);
    }
    assert.equal(of("acrylic-3").edge, MATERIAL_LOOKS["acrylic-3"]?.cut);
    // One of the user's own looks as its name says.
    const own = productLook({
      ...boxDocument(),
      material: { id: "own-1", name: "Schiefer rund" },
    });
    assert.deepEqual(own, of("slate"));
  });

  it("burns a picture in as deep as it is dark, on slate as on wood, and leaves its light and its clear parts", () => {
    for (const id of ["slate", "plywood-3"]) {
      const { sheet, engrave } = MATERIAL_LOOKS[id] as {
        sheet: string;
        engrave: string;
      };
      // White, black, a grey, black half clear, and nothing.
      const pixels = Uint8ClampedArray.of(
        ...[255, 255, 255, 255],
        ...[0, 0, 0, 255],
        ...[128, 128, 128, 255],
        ...[0, 0, 0, 128],
        ...[0, 0, 0, 0],
      );
      burnIn(pixels, engrave);
      const shown = [0, 1, 2, 3, 4].map((at) =>
        mixColour(
          sheet,
          `#${[0, 1, 2].map((channel) => (pixels[at * 4 + channel] as number).toString(16).padStart(2, "0")).join("")}`,
          (pixels[at * 4 + 3] as number) / 255,
        ),
      );
      const half = mixColour(sheet, engrave, 127 / 255);
      assert.deepEqual(
        [shown[0], shown[1], shown[2], shown[4]],
        [sheet, engrave, half, sheet],
        id,
      );
      assert.equal(shown[3], mixColour(sheet, engrave, 128 / 255));
    }
  });

  it("keeps the colours of what the O1 prints, and the C1 with its ink, each by the machine of its plate", () => {
    const document = boxDocument();
    const on = (
      machine: "o1" | "c1" | "x1",
      change: (layer: Layer) => Layer = (layer) => layer,
    ): Document => ({
      ...document,
      artboard: { ...document.artboard, machine },
      layers: document.layers.map(change),
    });
    const filled: DrawObject = {
      ...(document.objects.mark as DrawObject),
      process: "engrave-vector",
      style: { fill: "#d02020", stroke: null, strokeWidth: 0 },
    };
    const marked = (from: Document): Document => ({
      ...from,
      objects: { ...from.objects, mark: filled },
    });
    const engrave = MATERIAL_LOOKS["plywood-3"]?.engrave;
    const x1 = marked(on("x1"));
    assert.equal(productDocument(x1).objects.mark?.style.fill, engrave);
    assert.equal(productLook(x1).burnt.length, 3);
    for (const machine of ["o1", "c1"] as const) {
      const printed = marked(on(machine));
      assert.equal(productDocument(printed).objects.mark, filled, machine);
      assert.deepEqual(productLook(printed).burnt, [], machine);
    }
    // The C1 presses with another tool than its ink.
    const pressed = marked(
      on("c1", (layer) => ({ ...layer, c1: { tool: "emboss-fill" } })),
    );
    assert.equal(productDocument(pressed).objects.mark?.style.fill, engrave);
    // What is scored round a print of the O1 burns, as the X1 scores it.
    const board = on("o1");
    const scored: Document = {
      ...board,
      objects: { ...board.objects, mark: { ...filled, process: "score" } },
    };
    assert.equal(
      productDocument(scored).objects.mark?.style.stroke,
      MATERIAL_LOOKS["plywood-3"]?.score,
    );
  });

  it("shows no picture to score, of which no machine makes anything", () => {
    const document = boxDocument();
    const photo = {
      ...(document.objects.photo as DrawObject),
      process: "score" as const,
    };
    const scored: Document = {
      ...document,
      objects: { ...document.objects, photo },
    };
    const pictures = (from: Document) =>
      solidModel(productDocument(from), [])
        .parts.flatMap((part) => part.front ?? [])
        .flatMap((layer) => (layer.kind === "picture" ? [layer.id] : []))
        .sort();
    assert.ok(pictures(document).includes("photo"));
    assert.ok(!pictures(scored).includes("photo"));
    assert.ok(!productLook(scored).burnt.includes("photo"));
    assert.equal(scored.objects.photo, photo);
  });

  it("burns the engraved drawings into the faces of the model, and leaves the rest as it is", () => {
    const document = boxDocument();
    const burnt = productDocument(document);
    // The same design burns the same, so that its model keeps what it worked out.
    assert.equal(productDocument(document), burnt);
    const ply = MATERIAL_LOOKS["plywood-3"];
    const mark = burnt.objects.mark as DrawObject & {
      style: { stroke: string };
    };
    assert.equal(mark.style.stroke, ply?.engrave);
    assert.equal(burnt.objects.front, document.objects.front);
    assert.equal(burnt.objects.photo, document.objects.photo);
    // A helper isn't made, and an object of no layer neither: they stay as they are.
    const helper = { ...(document.objects.mark as DrawObject), helper: true };
    const plain: Document = {
      ...document,
      objects: {
        ...document.objects,
        mark: helper,
        stray: { ...helper, id: "stray", helper: false },
      },
    };
    assert.equal(productDocument(plain), plain);
    const model = solidModel(burnt, []);
    assert.ok(
      model.parts.some((part) =>
        part.front?.some(
          (layer) =>
            layer.kind === "svg" && layer.svg.includes(ply?.engrave ?? "?"),
        ),
      ),
    );
  });

  it("burns the greys of an engraving into a face as deep as they are, with its gradient", () => {
    const document = boxDocument();
    const mark: DrawObject = {
      ...(document.objects.mark as DrawObject),
      process: "engrave-raster",
      style: {
        fill: "#000000",
        stroke: null,
        strokeWidth: 0,
        gradient: {
          kind: "linear",
          angle: 0,
          stops: [
            { offset: 0, color: "#000000" },
            { offset: 1, color: "#808080" },
          ],
        },
      },
    };
    const burnt = productDocument({
      ...document,
      objects: { ...document.objects, mark },
    });
    const ply = MATERIAL_LOOKS["plywood-3"];
    assert.ok(ply);
    const svg = solidModel(burnt, [])
      .parts.flatMap((part) => part.front ?? [])
      .map((layer) => (layer.kind === "svg" ? layer.svg : ""))
      .join("");
    assert.match(svg, /<linearGradient/);
    assert.ok(svg.includes(`stop-color="${ply.engrave}"`));
    assert.ok(
      svg.includes(
        `stop-color="${mixColour(ply.sheet, ply.engrave, 127 / 255)}"`,
      ),
    );
  });

  it("draws a grain that repeats, the same each time, white where wood and grain are one", () => {
    const tile = grainTile("#e8d1a4", "#cfae78", 32);
    assert.equal(tile.length, 32 * 32 * 4);
    assert.deepEqual(tile, grainTile("#e8d1a4", "#cfae78", 32));
    let darkest = 255;
    for (let at = 0; at < tile.length; at += 4) {
      assert.equal(tile[at + 3], 255);
      // Blue darkens most, as the grain of wood is warmer than the wood.
      assert.ok((tile[at + 2] as number) <= (tile[at] as number));
      darkest = Math.min(darkest, tile[at + 2] as number);
    }
    assert.ok(darkest < 230);
    assert.ok(
      grainTile("#808080", "#808080", 8).every((value) => value === 255),
    );
    assert.equal(grainTile("#000000", "#101010", 4)[0], 255);
    assert.ok(GRAIN_PIXELS >= 512);
    const [across, down] = grainOffset("lid");
    assert.deepEqual(grainOffset("lid"), [across, down]);
    assert.ok(across >= 0 && across < 1 && down >= 0 && down < 1);
    assert.notDeepEqual(grainOffset("front"), grainOffset("lid"));
  });
});
