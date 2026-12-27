import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { DocumentBlank } from "../src/shared/document/document-blank.ts";
import type { Document } from "../src/shared/document/model.ts";
import { colourByName, colourWord } from "../src/shared/document/own-look.ts";
import {
  drawnBox,
  flatPlates,
  type Goods,
  type GoodsInput,
  goodsKind,
  goodsOf,
  markSpans,
  NOTHING_DRAWN,
  vesselLook,
  vesselTurn,
} from "../src/shared/product/goods.ts";
import {
  backgroundsOf,
  furtherViews,
  goodsBackground,
  goodsPlan,
  goodsReasons,
  goodsScene,
  hidesHandle,
  type MadeGoods,
  showsParts,
} from "../src/shared/product/goods-scene.ts";
import { type ProductInput, productAsk } from "../src/shared/solid/product.ts";
import {
  crystal,
  drawing,
  mug,
  nightLight,
  print,
  shape,
  sign,
  square,
  tumbler,
  twoSided,
  words,
} from "./goods-fixtures.ts";
import { assembledBox, BOX_PARTS, boxDocument } from "./solidcraft-fakes.ts";

/** What a drawing is made into, of a kind that the test names, without a reason against it. */
function made<K extends Goods["kind"]>(
  document: Document,
  kind: K,
  input: GoodsInput = {},
): Goods & { readonly kind: K } {
  const { goods, reasons } = goodsOf(document, input);
  assert.deepEqual(reasons, []);
  assert.equal(goods.kind, kind);
  return goods as Goods & { readonly kind: K };
}

const vesselOf = (document: Document, input: GoodsInput = {}) => {
  const { goods } = goodsOf(document, input);
  assert.ok("vessel" in goods);
  return goods;
};

const planned = (
  document: Document,
  goods: MadeGoods,
  input: ProductInput = {},
) => {
  const { ask, reasons } = productAsk(
    { background: goodsBackground(goods), ...input },
    {},
  );
  assert.ok(ask, reasons.join(" "));
  return goodsPlan(document, goods, ask);
};

const degrees = (yaw: number | undefined) =>
  Math.round(((yaw ?? Number.NaN) * -180) / Math.PI) + 0;

describe("what a design is made into", () => {
  it("is chosen by the machine, the material and the drawing", () => {
    const round = (material: string | null, handle = 0) =>
      goodsKind({
        ...tumbler(material),
        artboard: {
          ...tumbler().artboard,
          cup: { top: 80, bottom: 80, handle },
        },
      });
    assert.equal(goodsKind(crystal()), "crystal");
    assert.equal(goodsKind(mug()), "mug");
    assert.equal(round(null), "tumbler");
    assert.equal(round(null, 70), "mug");
    assert.equal(round("Weinglas"), "wine-glass");
    assert.equal(round("Trinkflasche Edelstahl"), "bottle");
    assert.equal(round("Thermobecher schwarz"), "tumbler");
    assert.equal(round("Keramiktasse"), "mug");
    assert.equal(round("Trinkglas"), "glass");
    assert.equal(goodsKind(assembledBox()), "piece");
    // Several parts that are not assembled yet are still one piece.
    assert.equal(goodsKind(boxDocument()), "piece");
    // One part that has its place stands as it was assembled.
    const { bottom } = BOX_PARTS;
    assert.equal(
      goodsKind({
        ...sign(),
        assembly: { parts: { bottom } as typeof BOX_PARTS },
      }),
      "piece",
    );
    assert.equal(goodsKind(drawing({ machine: "x1" }, [])), "flat");
    assert.equal(goodsKind(sign()), "flat");
    assert.equal(goodsKind(nightLight()), "night-light");
    assert.equal(goodsKind(print()), "canvas");
    assert.equal(goodsKind(print("Aluminium 3 mm")), "panel");
    assert.equal(goodsKind(print(null)), "panel");
    assert.equal(goodsKind(print("Birke 4 mm")), "flat");
    // Clear, but too low for a base, or with nothing on it to glow.
    const clear = nightLight();
    const { plate, moon } = clear.objects;
    assert.equal(
      goodsKind({
        ...clear,
        objects: {
          ...clear.objects,
          plate: { ...plate, d: square(20, 10, 140, 40) } as typeof plate & {},
        },
      } as Document),
      "flat",
    );
    assert.ok(moon);
    assert.equal(
      goodsKind(
        drawing({ width: 200, height: 230 }, [], {
          cut: [shape("plate", square(20, 10, 140, 190))],
          material: "Acryl klar 5 mm",
        }),
      ),
      "flat",
    );
  });

  it("gives a vessel its body, its colour and what the laser leaves on it by the name of its material", () => {
    const { vessel, colour, engraved, bare } = vesselOf(mug());
    assert.deepEqual(vessel, {
      kind: "mug",
      body: "ceramic",
      top: 82,
      bottom: 82,
      length: 92,
      handle: 70,
      height: null,
    });
    assert.deepEqual([colour, engraved, bare], ["#f4f3f0", false, false]);
    const look = (
      material: string | null,
      input: GoodsInput = {},
      document = tumbler(material),
    ) => {
      const goods = vesselOf(document, input);
      return [goods.vessel.body, goods.colour, goods.engrave, goods.bare];
    };
    assert.deepEqual(look(null), ["steel", "#1d1e20", "#d3d6da", false]);
    assert.deepEqual(look("Becher Edelstahl"), [
      "steel",
      "#c3c7cb",
      "#36393d",
      true,
    ]);
    assert.deepEqual(look("Tumbler blau"), [
      "steel",
      colourByName("blau"),
      "#d3d6da",
      false,
    ]);
    // Glass keeps its own colour, whatever the name says of it.
    assert.deepEqual(look("Trinkglas grün"), [
      "glass",
      "#c3c7cb",
      "#f3f6f8",
      false,
    ]);
    assert.deepEqual(look("Tasse", { colour: "#101010" }), [
      "ceramic",
      "#101010",
      "#d9d6cf",
      false,
    ]);
    assert.equal(look("Tasse")[2], "#3b3b3d");
    // What an O1 prints goes onto a white coat.
    assert.deepEqual(look(null, { kind: "tumbler", body: "steel" }, mug()), [
      "steel",
      "#eeeeec",
      "#d3d6da",
      false,
    ]);
    // A design on a flat artboard goes round a cup as wide as it is.
    const flat = vesselOf(print(null), { kind: "mug", height: 230 });
    assert.equal(flat.vessel.height, 230);
    assert.ok(Math.abs(flat.vessel.top * Math.PI - 300) < 1e-9);
    assert.deepEqual([flat.engraved, flat.vessel.handle], [false, 0]);
    assert.equal(vesselOf(sign(), { kind: "mug" }).engraved, true);
    assert.equal(vesselLook("#ffffff", "#000000").engrave, "#000000");
    assert.equal(
      vesselLook("#ffffff", "#000000"),
      vesselLook("#ffffff", "#000000"),
    );
  });

  it("gives a crystal its block, on a base where the user wants one", () => {
    assert.deepEqual(made(crystal(), "crystal"), {
      kind: "crystal",
      plate: 0,
      width: 50,
      height: 80,
      depth: 40,
      shape: "block",
      base: null,
    });
    const { base } = made(crystal(), "crystal", { stand: "black" });
    assert.deepEqual(base, {
      stand: "black",
      light: "#eaf2ff",
      lit: true,
      width: 60,
      depth: 50,
      height: 22,
    });
    const size = { width: 90, depth: 90, height: 30 };
    assert.deepEqual(
      made(crystal(), "crystal", {
        stand: "wood",
        light: "#0000ff",
        lit: false,
        base: size,
      }).base,
      { stand: "wood", light: "#0000ff", lit: false, ...size },
    );
    const heart = crystal();
    assert.equal(
      made(
        {
          ...heart,
          artboard: {
            ...heart.artboard,
            crystal: { ...heart.artboard.crystal, shape: "heart" },
          } as Document["artboard"],
        },
        "crystal",
      ).shape,
      "heart",
    );
    assert.match(
      goodsOf(sign(), { kind: "crystal" }).reasons.join(),
      /The artboard is no block of crystal/,
    );
  });

  it("gives a canvas and a panel the size of the sheet, that the user says or that the design fills", () => {
    const canvas = made(print(), "canvas");
    assert.deepEqual(canvas.box, { x: 0, y: 0, width: 300, height: 200 });
    assert.deepEqual([canvas.depth, canvas.sheet], [18, "#f7f5f0"]);
    const panel = made(print("Aludibond"), "panel", {
      depth: 2,
      colour: "#ffffff",
    });
    assert.deepEqual([panel.depth, panel.sheet], [2, "#ffffff"]);
    // Around the middle of the design where the user says a size.
    assert.deepEqual(made(print(), "canvas", { width: 400 }).box, {
      x: -50,
      y: 0,
      width: 400,
      height: 200,
    });
    assert.deepEqual(made(print(), "canvas", { height: 100 }).box, {
      x: 0,
      y: 50,
      width: 300,
      height: 100,
    });
    // As large as the design where it lies small on a large artboard; room round a sheet.
    const small = drawing(
      { width: 600, height: 300, machine: "o1" },
      [shape("mark", square(100, 100, 100))],
      { material: "Leinwand" },
    );
    assert.deepEqual(made(small, "canvas").box, {
      x: 100,
      y: 100,
      width: 100,
      height: 100,
    });
    assert.deepEqual(made(small, "flat", { kind: "flat" }).sheet.box, {
      x: 90,
      y: 90,
      width: 120,
      height: 120,
    });
  });

  it("gives a flat piece its outline as cut, or as traced on a scan", () => {
    const { sheet, colour } = made(sign(), "flat");
    assert.deepEqual(sheet.box, { x: 20, y: 20, width: 220, height: 110 });
    assert.equal(sheet.holes.length, 2);
    assert.equal(colour, null);
    assert.equal(sheet.name, "board");
    assert.equal(
      made(sign(), "flat", { depth: 6, colour: "#112233" }).sheet.thickness,
      6,
    );
    const traced = drawing(
      { width: 200, height: 200, machine: "o1" },
      [
        shape("tag", `${square(30, 30, 60, 90)}${square(50, 35, 5)}`, {
          traced: true,
        }),
        shape("mark", square(40, 60, 30)),
      ],
      { material: "Birke 4 mm" },
    );
    const blank = made(traced, "flat").sheet;
    assert.equal(blank.id, "tag");
    assert.deepEqual(blank.box, { x: 30, y: 30, width: 60, height: 90 });
    assert.equal(blank.holes.length, 1);
    // A sheet of no material has none for its name.
    assert.equal(made(print(null), "flat", { kind: "flat" }).sheet.name, "");
  });

  it("takes a blank of the shelf by its name, its kind, its size and its outline", () => {
    const on = (
      document: Document,
      blank: Partial<DocumentBlank> & Pick<DocumentBlank, "name" | "kind">,
    ): Document => ({
      ...document,
      blank: {
        id: "own",
        width: document.artboard.width,
        height: document.artboard.height,
        ...blank,
      },
    });
    assert.equal(
      goodsKind(on(tumbler(), { name: "Weinglas 350 ml", kind: "cup" })),
      "wine-glass",
    );
    const flat = drawing({ width: 200, height: 160, machine: "o1" }, [
      shape("mark", square(20, 20, 30)),
    ]);
    assert.equal(
      goodsKind(on(flat, { name: "Metal 20 x 16", kind: "picture" })),
      "panel",
    );
    assert.equal(
      goodsKind(on(flat, { name: "Canvas 20 x 16", kind: "picture" })),
      "canvas",
    );
    assert.equal(
      goodsKind(on(flat, { name: "Lamp", kind: "light" })),
      "night-light",
    );
    // The picture is as large as the blank, however little is drawn on it.
    assert.deepEqual(
      made(on(flat, { name: "Metal", kind: "picture" }), "panel").box,
      { x: 0, y: 0, width: 200, height: 160 },
    );
    const outline = [
      [
        [10, 10],
        [90, 10],
        [90, 90],
        [10, 90],
      ],
      [
        [40, 15],
        [50, 15],
        [50, 25],
        [40, 25],
      ],
    ] as DocumentBlank["outline"];
    const tag = on(flat, {
      name: "Tag",
      kind: "flat",
      thickness: 5,
      outline,
    });
    const { sheet } = made(tag, "flat");
    assert.equal(sheet.name, "Tag");
    assert.equal(sheet.thickness, 5);
    assert.deepEqual(sheet.box, { x: 10, y: 10, width: 80, height: 80 });
    assert.equal(sheet.holes.length, 1);
    // A blank that nothing is drawn on is none to show.
    assert.deepEqual(flatPlates({ ...tag, objects: {}, layers: [] }), []);
  });

  it("gives a night light a base to stand in, always with one", () => {
    const { base, sunk, sheet } = made(nightLight(), "night-light");
    assert.deepEqual(base, {
      width: 154,
      depth: 46,
      height: 28,
      stand: "wood",
      light: "#ffd9a0",
      lit: true,
    });
    assert.equal(sunk, 8);
    assert.equal(sheet.box.height, 190);
    const own = made(nightLight(), "night-light", {
      stand: "none",
      light: "#0000ff",
      lit: false,
      base: { width: 100, depth: 50, height: 10 },
    });
    assert.deepEqual(own.base, {
      width: 100,
      depth: 50,
      height: 10,
      stand: "wood",
      light: "#0000ff",
      lit: false,
    });
    assert.equal(own.sunk, 4);
    assert.equal(
      made(nightLight(), "night-light", { stand: "black" }).base.stand,
      "black",
    );
  });

  it("says why it can't be: nothing drawn, or no such piece", () => {
    const nothing = goodsOf(mug([]));
    assert.deepEqual(nothing.reasons, [NOTHING_DRAWN]);
    assert.equal(goodsOf(drawing({}, []), { kind: "flat" }).count, 1);
    const two = drawing({ width: 300, height: 100 }, [], {
      cut: [
        shape("one", square(10, 10, 50)),
        shape("two", square(100, 10, 60)),
      ],
    });
    const second = goodsOf(two, { kind: "flat", piece: 2 });
    assert.equal(second.count, 2);
    assert.ok(second.goods.kind === "flat");
    assert.equal(second.goods.sheet.id, "two");
    assert.deepEqual(goodsOf(two, { kind: "flat", piece: 3 }).reasons, [
      "The design has 2 parts, so there is no 3: give piece from 1 to 2.",
    ]);
    assert.deepEqual(goodsOf(two), {
      goods: { kind: "piece" },
      count: 1,
      reasons: [],
    });
  });

  it("takes only what is made: no helper, no hidden layer, nothing that a layer leaves out", () => {
    const document = drawing({ width: 200, height: 200 }, [
      shape("seen", square(10, 10, 20)),
      shape("helper", square(100, 100, 20), { helper: true }),
      shape("left", square(150, 100, 20), { process: "none" }),
      shape("empty", ""),
    ]);
    assert.deepEqual(drawnBox(document, 0), {
      x: 10,
      y: 10,
      width: 20,
      height: 20,
    });
    const hidden: Document = {
      ...document,
      layers: document.layers.map((layer) => ({ ...layer, visible: false })),
    };
    assert.equal(drawnBox(hidden, 0), null);
    assert.deepEqual(
      markSpans(document, 0).map(({ from, to, weight }) => [from, to, weight]),
      [[0.05, 0.15, 400]],
    );
    assert.equal(vesselTurn(document, 0, 0), -145);
  });

  it("names the colour of a thing in a plain word", () => {
    assert.equal(colourWord("#111111"), "black");
    assert.equal(colourWord("#2255aa"), "blue");
    assert.equal(colourByName("NAVY BLUE"), "#2a5fa8");
    assert.equal(colourByName("clear"), null);
  });
});

describe("the scene and the camera of what a design is made into", () => {
  it("shows each with its marks, in its look", () => {
    const cup = goodsScene(mug(), made(mug(), "mug"), { second: true });
    assert.ok(cup.kind === "vessel");
    assert.equal(cup.second, 72);
    assert.equal(cup.face.layers.length, 1);
    const alone = goodsScene(tumbler(), made(tumbler(), "tumbler"));
    assert.ok(alone.kind === "vessel" && alone.second === null);
    // Engraved in the colour that the laser leaves.
    assert.ok(JSON.stringify(alone.face.layers).includes("#d3d6da"));
    const points = new Float32Array([1, 2, 3]);
    const lit = goodsScene(
      crystal(),
      made(crystal(), "crystal", { stand: "wood" }),
      { points },
    );
    assert.ok(lit.kind === "crystal");
    assert.equal(lit.points, points);
    assert.ok(lit.base?.grain);
    const bare = goodsScene(crystal(), made(crystal(), "crystal"));
    assert.ok(bare.kind === "crystal" && bare.base === null);
    assert.equal(bare.points.length, 0);
    const black = goodsScene(
      nightLight(),
      made(nightLight(), "night-light", { stand: "black" }),
    );
    assert.ok(black.kind === "night-light");
    assert.deepEqual([black.base.wood, black.base.grain], ["#2a2b2e", null]);
    const [plate] = black.model.parts;
    assert.deepEqual([plate?.width, plate?.height], [140, 190]);
    assert.equal(plate?.front?.length, 1);
    const canvas = goodsScene(print(), made(print(), "canvas"));
    assert.ok(canvas.kind === "panel" && canvas.made === "canvas");
    assert.equal(canvas.face.layers.length, 1);
    const board = goodsScene(sign(), made(sign(), "flat"));
    assert.ok(board.kind === "plates" && board.alone);
    assert.equal(board.model.parts[0]?.holes.length, 2);
    const red = goodsScene(sign(), made(sign(), "flat", { colour: "#aa0000" }));
    assert.ok(red.kind === "plates");
    assert.deepEqual([red.look.wood, red.look.grain], ["#aa0000", null]);
    // A canvas with nothing printed on it is a bare one.
    const empty = drawing({ width: 30, height: 20 }, [
      shape("far", square(100, 100, 5), { helper: true }),
    ]);
    const scene = goodsScene(
      empty,
      goodsOf(empty, { kind: "canvas" }).goods as MadeGoods,
    );
    assert.ok(scene.kind === "panel" && scene.face.layers.length === 0);
  });

  it("stands before the background that suits it, a wall only behind what hangs", () => {
    const back = (document: Document, input: GoodsInput = {}) =>
      goodsBackground(goodsOf(document, input).goods);
    assert.equal(back(crystal()), "dark");
    assert.equal(back(nightLight()), "dark");
    assert.equal(back(nightLight(), { lit: false }), "grey");
    assert.equal(back(print()), "wall");
    assert.equal(back(print(null)), "wall");
    assert.equal(back(sign()), "white");
    assert.equal(back(assembledBox()), "white");
    assert.equal(back(mug()), "white");
    assert.equal(back(tumbler("Weinglas")), "dark");
    assert.equal(back(mug([words("a", "A", 80, 40)], "Trinkglas")), "grey");
    const all = (document: Document, input: GoodsInput = {}) =>
      backgroundsOf(goodsOf(document, input).goods).join();
    assert.equal(all(sign()), "white,grey,transparent,dark,wall");
    assert.equal(all(mug()), "white,grey,transparent,dark");
    assert.equal(all(nightLight()), "white,grey,dark");
    assert.equal(
      all(nightLight(), { lit: false }),
      "white,grey,transparent,dark",
    );
  });

  it("is seen from its best side, or from where the user says", () => {
    const from = (
      document: Document,
      input: ProductInput = {},
      goods: GoodsInput = {},
    ) => {
      const plan = planned(
        document,
        goodsOf(document, goods).goods as MadeGoods,
        input,
      );
      return [
        degrees(plan.frames[0]?.yaw),
        Math.round(((plan.frames[0]?.pitch ?? 0) * 180) / Math.PI),
        Math.round(plan.radius),
      ];
    };
    assert.deepEqual(from(crystal()), [24, 11, 51]);
    assert.deepEqual(from(crystal(), {}, { stand: "wood" })[2], 60);
    assert.deepEqual(from(nightLight()).slice(0, 2), [20, 9]);
    assert.deepEqual(from(print()).slice(0, 2), [20, 3]);
    assert.deepEqual(
      from(print(), { background: "white" }).slice(0, 2),
      [26, 9],
    );
    assert.deepEqual(from(sign()).slice(0, 2), [26, 9]);
    assert.equal(from(mug())[1], 15);
    assert.deepEqual(
      from(mug(), { turn: -40, tilt: 30 }).slice(0, 2),
      [-40, 30],
    );
    assert.deepEqual(from(mug(), { look: "front" }).slice(0, 2), [0, 0]);
  });

  it("turns all the way round, or sways before a wall", () => {
    const goods = made(mug(), "mug");
    const round = planned(mug(), goods, { motion: "turntable", frames: 12 });
    assert.equal(round.frames.length, 12);
    assert.equal(round.turning, true);
    const heading = (at: number) => round.frames[at]?.yaw ?? 0;
    assert.ok(Math.abs(heading(6) - heading(0) - Math.PI) < 1e-9);
    const canvas = made(print(), "canvas");
    const sway = planned(print(), canvas, { motion: "turntable", frames: 12 });
    const ways = sway.frames.map(({ yaw }) => degrees(yaw));
    assert.deepEqual([Math.max(...ways), Math.min(...ways)], [20, -20]);
  });

  it("shows a second mug where the first hides its handle", () => {
    const goods = made(mug(), "mug");
    assert.equal(hidesHandle(goods, 0), true);
    assert.equal(hidesHandle(goods, -20), true);
    assert.equal(hidesHandle(goods, 60), false);
    assert.equal(hidesHandle(goods, 350), true);
    assert.equal(hidesHandle(made(tumbler(), "tumbler"), 0), false);
    assert.equal(hidesHandle(made(sign(), "flat"), 0), false);
  });

  it("shows a customer the sides that the first picture hides", () => {
    const views = (document: Document, input: GoodsInput = {}, turn?: number) =>
      furtherViews(document, goodsOf(document, input).goods, turn);
    assert.deepEqual(views(assembledBox()), []);
    assert.deepEqual(views(mug()), []);
    const [back] = views(mug(), {}, 180);
    assert.ok(back && Math.abs(back.turn) < 40);
    assert.deepEqual(views(nightLight()), [
      { turn: 0, tilt: 3, lit: false, background: "grey" },
    ]);
    assert.deepEqual(views(nightLight(), { lit: false }), []);
    for (const document of [crystal(), print(), sign()]) {
      assert.deepEqual(views(document), [{ turn: 0, tilt: 0 }]);
    }
    // A board that is engraved on both sides is one piece, which shows both.
    assert.deepEqual(views(twoSided("sideways")), [
      { turn: 0, tilt: 0 },
      { turn: 0, tilt: 0, back: true },
    ]);
  });

  it("refuses the parts of a piece for what has none, and a wall for what doesn't hang", () => {
    assert.equal(showsParts({}), false);
    assert.equal(showsParts({ motion: "assembly" }), true);
    assert.equal(showsParts({ apart: true }), true);
    assert.equal(showsParts({ parts: 2 }), true);
    assert.equal(showsParts({ pose: { lid: 30 } }), true);
    const why = (
      document: Document,
      input: ProductInput,
      goods: GoodsInput = {},
    ) => {
      const { ask } = productAsk(input, {});
      assert.ok(ask);
      return goodsReasons(goodsOf(document, goods).goods, ask).join(" ");
    };
    assert.equal(why(mug(), {}), "");
    assert.match(why(mug(), { apart: true }), /made into a mug, which has no/);
    assert.match(why(mug(), { background: "wall" }), /A mug doesn't hang/);
    assert.match(
      why(nightLight(), { background: "transparent" }),
      /shows in the dark/,
    );
    assert.equal(why(assembledBox(), { apart: true }), "");
  });
});
