import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strFromU8, unzipSync } from "fflate";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { newProblems, reviewPrompt } from "../src/main/review.ts";
import {
  readVinylSheet,
  vinylNamesOf,
  vinylSheetHtml,
} from "../src/renderer/vinyl-sheet.ts";
import {
  bledPatch,
  bleedEdit,
  bleedPixels,
  bleedReach,
  bleeds,
  stickerGap,
} from "../src/shared/document/bleed.ts";
import { checkDocument } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import { dataUrlOf } from "../src/shared/document/image.ts";
import { ironedDocument } from "../src/shared/document/iron-on.ts";
import { mirroredPixels } from "../src/shared/document/mirror-pixels.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Layer,
  type Picture,
  plateArtboard,
  plateLeft,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  DEFAULT_VINYL,
  markPlaces,
  vinylColor,
  vinylEdit,
  vinylProblem,
} from "../src/shared/document/vinyl.ts";
import { weedingCuts } from "../src/shared/document/weeding.ts";
import { documentXs } from "../src/shared/document/xs.ts";
import { decodePng, encodePng } from "../src/shared/png.ts";
import { germanRefusal } from "./refused.ts";

const C1 = { width: 304.8, height: 304.8, machine: "c1" };

/** A shape of a colour, filled or only drawn. */
function shape(
  id: string,
  x: number,
  color: string,
  filled = true,
): DrawObject {
  return {
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, 40],
    style: filled
      ? { fill: color, stroke: null, strokeWidth: 0 }
      : { fill: null, stroke: color, strokeWidth: 0.2 },
    process: null,
    width: 20,
    height: 12,
    cornerRadius: 0,
  };
}

/** A design of shapes on a layer that cuts, on the C1. */
function design(objects: DrawObject[], artboard: object = C1): Document {
  return applyAll(createDocument(artboard as never), [
    {
      type: "add-layer",
      layer: {
        id: "design",
        name: "Design",
        visible: true,
        locked: false,
        process: "cut",
        objects: [],
      },
      index: 1,
    },
    ...objects.map((object, index) => ({
      type: "add-object" as const,
      layer: "design",
      index,
      object,
    })),
  ]).document;
}

/** A picture of PNG, its pixels red in the middle and clear around. */
function picture(id = "photo"): Picture {
  const size = 4;
  const rgba = new Uint8Array(size * size * 4);
  for (let y = 1; y < 3; y += 1) {
    for (let x = 1; x < 3; x += 1) {
      rgba.set([220, 20, x * 60, 255], (y * size + x) * 4);
    }
  }
  return {
    id,
    kind: "image",
    name: "Photo",
    transform: [1, 0, 0, 1, 100, 100],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
    width: 8,
    height: 8,
    src: dataUrlOf(encodePng({ width: size, height: size, rgba }), "image/png"),
  } as Picture;
}

describe("vinyl in colours", () => {
  it("knows its choices and the colour of a shape", () => {
    assert.equal(vinylProblem(DEFAULT_VINYL), null);
    for (const wrong of [
      { align: "glue" },
      { weeding: "up" },
      { margin: 0 },
      { margin: 31 },
      { iron: "yes" },
    ]) {
      assert.match(
        vinylProblem({ ...DEFAULT_VINYL, ...wrong }) as string,
        /align by/,
      );
    }
    assert.match(vinylProblem(null) as string, /align by/);
    assert.equal(vinylColor(shape("a", 0, "#E03131")), "#e03131");
    assert.equal(vinylColor(shape("a", 0, "#1971C2", false)), "#1971c2");
    assert.equal(
      markPlaces({ x: 10, y: 10, width: 50, height: 20 }, 3).length,
      3,
    );
  });

  it("splits a design by colour into a layer and a plate each, with marks and weeding", () => {
    const document = design([
      shape("red", 20, "#e03131"),
      shape("blue", 60, "#1971c2"),
      shape("red2", 100, "#e03131"),
    ]);
    const made = vinylEdit(document, ["red", "blue", "red2"], {
      ...DEFAULT_VINYL,
      iron: true,
    });
    assert.equal(made.colors.length, 2);
    assert.deepEqual(
      made.colors.map((color) => [color.color, color.plate]),
      [
        ["#e03131", 0],
        ["#1971c2", 1],
      ],
    );
    const after = applyAll(document, made.operations).document;
    assert.equal(after.plates, 2);
    const layers = after.layers.filter((layer) => layer.ironOn === "vinyl");
    assert.equal(layers.length, 2);
    assert.ok(layers.every((layer) => layer.cutMode === "kiss"));
    // The design's layer, emptied, is gone.
    assert.equal(
      after.layers.find((layer) => layer.id === "design"),
      undefined,
    );
    // A frame of its own where no weeding frames the colour.
    const framed = vinylEdit(document, ["red", "blue"], {
      ...DEFAULT_VINYL,
      align: "frame",
      weeding: "none",
    });
    assert.ok(
      framed.operations.some(
        (operation) =>
          operation.type === "add-object" && operation.object.kind === "rect",
      ),
    );
    const plain = vinylEdit(document, ["red"], {
      ...DEFAULT_VINYL,
      align: "none",
      weeding: "none",
    });
    assert.equal(plain.colors.length, 1);
    assert.equal(
      plain.operations.some((operation) => operation.type === "set-plates"),
      false,
    );
  });

  it("is refused for a picture, nothing, no outline, variants and too many plates", () => {
    const document = design([shape("red", 20, "#e03131")]);
    assert.throws(() => vinylEdit(document, []), /Choose the shapes/);
    assert.throws(
      () => vinylEdit(document, ["red"], { ...DEFAULT_VINYL, margin: -1 }),
      /is wrong/,
    );
    const pictured = applyAll(document, [
      { type: "add-object", layer: "design", index: 1, object: picture() },
    ]).document;
    assert.throws(() => vinylEdit(pictured, ["photo"]), /vectorize_picture/);
    assert.match(
      germanRefusal(() => vinylEdit(pictured, ["photo"])),
      / ist ein Bild und lässt sich nicht aus Folie schneiden: Zeichne es zuerst in Farben nach\.$/,
    );
    const empty = applyAll(document, [
      {
        type: "add-object",
        layer: "design",
        index: 1,
        object: {
          ...shape("flat", 0, "#000000"),
          kind: "text",
          text: "A",
          fontFamily: "Inter",
          fontSize: 10,
        } as DrawObject,
      },
    ]).document;
    assert.throws(() => vinylEdit(empty, ["flat"]), /has an outline/);
    assert.equal(
      germanRefusal(() => vinylEdit(empty, ["flat"])),
      "Keines der Objekte hat einen Umriss zum Schneiden.",
    );
    const variants = applyAll(
      design([shape("red", 20, "#e03131"), shape("blue", 60, "#1971c2")]),
      [{ type: "update-object", id: "blue", patch: { variant: "A" } }],
    ).document;
    const drafted = applyAll(variants, [
      {
        type: "add-object",
        layer: "design",
        index: 2,
        object: {
          ...shape("draft", 400, "#2f9e44"),
          variant: "B",
        } as DrawObject,
      },
    ]).document;
    assert.throws(
      () => vinylEdit(drafted, ["red", "blue"]),
      /Pick a variant first/,
    );
    assert.match(
      germanRefusal(() => vinylEdit(drafted, ["red", "blue"])),
      /^Nimm zuerst eine Variante/,
    );
    const many = applyAll(
      design([shape("red", 20, "#e03131"), shape("blue", 60, "#1971c2")]),
      [{ type: "set-plates", plates: 50 }],
    ).document;
    assert.throws(() => vinylEdit(many, ["red", "blue"]), /more plates/);
  });

  it("asks in its sheet, and refuses a wrong margin", () => {
    const html = vinylSheetHtml("de");
    assert.match(html, /name="align"/);
    assert.match(html, /role="switch" name="iron"/);
    assert.deepEqual(
      readVinylSheet({
        align: "frame",
        weeding: "down",
        margin: "2",
        iron: true,
      }),
      { align: "frame", weeding: "down", margin: 2, iron: true },
    );
    assert.deepEqual(
      readVinylSheet({ align: "x", weeding: "y", margin: "3" }),
      {
        ...DEFAULT_VINYL,
      },
    );
    assert.equal(typeof readVinylSheet({ margin: "0" }), "string");
    assert.equal(typeof readVinylSheet({}, "de"), "string");
    assert.match(vinylNamesOf("de").layer, /\{color\}/);
    assert.equal(vinylNamesOf().weeding.group, "Weeding");
    assert.match(vinylSheetHtml(), /name="margin"/);
  });

  it("weeds within a frame around all colours", () => {
    const cuts = weedingCuts(
      [
        {
          points: [
            [10, 10],
            [20, 10],
            [20, 20],
          ],
          closed: true,
        } as never,
      ],
      { margin: 2, lines: "both" },
      { x: 0, y: 0, width: 50, height: 30 },
    );
    assert.deepEqual(cuts?.frame, { x: -2, y: -2, width: 54, height: 34 });
  });

  it("is made from the chat on the C1, refused on the X1 and the O1", async () => {
    const tool = TOOLS.find((each) => each.name === "make_vinyl");
    assert.ok(tool);
    const space = (document: Document): Workspace => ({
      history: new History(document),
      client: "Test agent",
      changed: () => {},
    });
    const document = design([
      shape("red", 20, "#e03131"),
      shape("blue", 60, "#1971c2"),
    ]);
    const made = (await tool.run(space(document), {
      ids: ["red", "blue"],
      iron: true,
    } as never)) as { colors: { plate: number }[]; note: string };
    assert.deepEqual(
      made.colors.map((color) => color.plate),
      [1, 2],
    );
    assert.match(made.note, /mirrored/);
    const plain = (await tool.run(space(document), {
      ids: ["red"],
    } as never)) as object;
    assert.equal("note" in plain, false);
    await assert.rejects(
      async () =>
        tool.run(
          space(
            design([shape("red", 20, "#e03131")], {
              width: 615,
              height: 320,
              machine: "x1",
            }),
          ),
          {
            ids: ["red"],
          } as never,
        ),
      /chlorine/,
    );
    await assert.rejects(
      async () =>
        tool.run(
          space(
            design([shape("red", 20, "#e03131")], {
              width: 300,
              height: 300,
              machine: "o1",
            }),
          ),
          {
            ids: ["red"],
          } as never,
        ),
      /prints and cuts nothing/,
    );
  });

  it("goes by the machine of the plate that the design lies on, never by the artboard's", async () => {
    const X1 = { width: 615, height: 320, machine: "x1" };
    /** A drawing of two plates, the second on a machine of its own with the design on it. */
    const twoPlates = (artboard: object, second: string) => {
      const drawing = applyAll(
        design(
          [shape("red", 20, "#e03131"), shape("blue", 60, "#1971c2")],
          artboard,
        ),
        [{ type: "set-plates", plates: 2, machines: ["", second] }],
      ).document;
      const across = plateLeft(drawing, 1);
      return applyAll(
        drawing,
        ["red", "blue"].map((id) => ({
          type: "update-object" as const,
          id,
          patch: {
            transform: [
              1,
              0,
              0,
              1,
              across + (id === "red" ? 20 : 60),
              40,
            ] as const,
          },
        })),
      ).document;
    };
    // On the X1's plate of a project of the C1, a laser would cut PVC.
    assert.throws(
      () => vinylEdit(twoPlates(C1, "x1"), ["red"]),
      /laser of the xTool X1 must never cut.*chlorine.*plate 2.*set_plate_machine/,
    );
    assert.throws(
      () =>
        vinylEdit(
          twoPlates(C1, "o1"),
          ["red"],
          DEFAULT_VINYL,
          vinylNamesOf("de"),
        ),
      /Der xTool O1 druckt und schneidet nichts: Stell Platte 2/,
    );
    // Where any part of the design lies on such a plate, too.
    const across = applyAll(design([shape("red", 20, "#e03131")]), [
      { type: "set-plates", plates: 2, machines: ["", "x1"] },
      {
        type: "add-object",
        layer: "design",
        index: 1,
        object: shape("far", 700, "#e03131"),
      },
    ]).document;
    assert.throws(() => vinylEdit(across, ["red", "far"]), /chlorine/);
    // On the C1's plate of a project of the X1, the plates of the other colours are the
    // C1's as well: a new plate of the artboard's machine would be the laser's.
    const document = applyAll(twoPlates(X1, "c1"), [
      { type: "set-plates", plates: 3 },
    ]).document;
    const made = vinylEdit(document, ["red", "blue"]);
    assert.deepEqual(
      made.colors.map((color) => color.plate),
      [1, 3],
    );
    const after = applyAll(document, made.operations).document;
    assert.deepEqual(
      [0, 1, 2, 3].map((plate) => plateArtboard(after, plate).machine),
      ["x1", "c1", "x1", "c1"],
    );
    assert.deepEqual(
      checkDocument(after).filter((finding) => finding.kind === "vinyl-laser"),
      [],
    );
  });

  it("is an error of the check on each plate that a laser cuts", () => {
    const X1 = { width: 615, height: 320, machine: "x1" };
    const found = (document: Document) =>
      checkDocument(document).filter(
        (finding) => finding.kind === "vinyl-laser",
      );
    for (const iron of [false, true]) {
      const document = design([shape("red", 20, "#e03131")]);
      const cut = applyAll(
        document,
        vinylEdit(document, ["red"], {
          ...DEFAULT_VINYL,
          align: "none",
          weeding: "none",
          iron,
        }).operations,
      ).document;
      assert.deepEqual(found(cut), []);
      // The machine changes afterwards: the vinyl stays vinyl.
      const lasered = applyAll(cut, [
        { type: "set-artboard", artboard: X1 },
      ]).document;
      const [finding] = found(lasered);
      assert.equal(finding?.severity, "error");
      assert.deepEqual(finding?.ids, ["red"]);
      assert.equal(finding?.machine, "xTool X1");
      // What the O1's plate cuts, the X1 cuts, unless the project names the C1.
      const printed = applyAll(cut, [
        {
          type: "set-artboard",
          artboard: { width: 330, height: 420, machine: "o1" },
        },
      ]).document;
      assert.equal(found(printed).length, 1);
      assert.deepEqual(
        found(
          applyAll(printed, [
            { type: "set-workflow", workflow: { cutters: ["c1"] } },
          ]).document,
        ),
        [],
      );
      assert.match(
        reviewPrompt(newProblems(cut, lasered), lasered),
        /red \(red\) is vinyl on a plate that the xTool X1 cuts.*chlorine/,
      );
    }
  });

  it("is nothing that an agent lets stand under a laser", async () => {
    const document = design([shape("red", 20, "#e03131")]);
    const history = new History(
      applyAll(document, [
        ...vinylEdit(document, ["red"], {
          ...DEFAULT_VINYL,
          align: "none",
          weeding: "none",
        }).operations,
        {
          type: "set-artboard",
          artboard: { width: 615, height: 320, machine: "x1" },
        },
      ]).document,
    );
    const tool = TOOLS.find((each) => each.name === "acknowledge_findings");
    for (const args of [
      { kind: "vinyl-laser" },
      { keys: ["vinyl-laser:red"] },
      { ids: ["red"] },
    ]) {
      await assert.rejects(
        async () =>
          tool?.run(
            { history, client: "Test agent", changed: () => {} },
            args as never,
          ),
        /never stands: it is PVC, which gives off chlorine/,
      );
    }
    assert.equal(history.steps.length, 0);
  });

  it("stays the mark of its layer, which no change takes away", () => {
    const document = design([shape("red", 20, "#e03131")]);
    const made = vinylEdit(document, ["red"]);
    const [color] = made.colors;
    const after = applyAll(document, made.operations).document;
    const layer = after.layers.find((each) => each.id === color?.layer);
    assert.equal(layer?.vinyl, true);
    assert.throws(
      () =>
        applyAll(after, [
          {
            type: "update-layer",
            id: color?.layer as string,
            patch: { vinyl: undefined } as never,
          },
        ]),
      /can't change its vinyl/,
    );
    assert.throws(
      () =>
        applyAll(document, [
          {
            type: "add-layer",
            layer: {
              ...(layer as Layer),
              id: "wrong",
              vinyl: "yes" as never,
              objects: [],
            },
            index: 0,
          },
        ]),
      /is cut in vinyl is true/,
    );
  });
});

describe("material ironed onto fabric in the export", () => {
  it("mirrors vinyl and paper for light fabric, a PNG by its pixels, and leaves paper for dark fabric", () => {
    const document = design([shape("red", 20, "#e03131")]);
    const layer = (ironOn: string): Document =>
      applyAll(document, [
        { type: "update-layer", id: "design", patch: { ironOn } as never },
        { type: "add-object", layer: "design", index: 1, object: picture() },
      ]).document;
    assert.equal(ironedDocument(document), document);
    const vinyl = ironedDocument(layer("vinyl"));
    const red = vinyl.objects.red as DrawObject;
    assert.deepEqual(red.transform.slice(0, 4), [-1, 0, 0, 1]);
    const turned = vinyl.objects.photo as Picture;
    assert.deepEqual(turned.transform.slice(0, 4), [1, 0, 0, 1]);
    assert.notEqual(turned.src, picture().src);
    const dark = ironedDocument(layer("dark-paper"));
    assert.deepEqual(
      (dark.objects.red as DrawObject).transform,
      [1, 0, 0, 1, 20, 40],
    );
    // A JPEG is turned by its transform alone.
    const jpeg = applyAll(layer("light-paper"), [
      {
        type: "update-object",
        id: "photo",
        patch: { src: "data:image/jpeg;base64,/9j/" },
      },
    ]).document;
    assert.equal(
      (ironedDocument(jpeg).objects.photo as Picture).transform[0],
      -1,
    );
    // The pixels turn left for right; a broken PNG stays as it is.
    const pixels = decodePng(
      Uint8Array.from(
        atob((mirroredPixels(picture().src) as string).split(",")[1] as string),
        (c) => c.charCodeAt(0),
      ),
    );
    assert.equal(pixels?.rgba[(1 * 4 + 2) * 4 + 2], 60);
    assert.equal(mirroredPixels("data:image/png;base64,AAAA"), null);
    assert.equal(mirroredPixels("data:image/jpeg;base64,AAAA"), null);
    // Hidden layers, and a layer without objects with a box, stay.
    const hidden = applyAll(layer("vinyl"), [
      { type: "update-layer", id: "design", patch: { visible: false } },
    ]).document;
    assert.equal(ironedDocument(hidden), hidden);
  });

  it("gives xTool Studio the tools of the C1 and the mirrored layers", () => {
    const flag: DrawObject = {
      ...shape("flag", 20, "#e03131"),
      kind: "path",
      d: "M0 0 L20 0 L0 10 Z",
    } as DrawObject;
    /** The files of the export of the design, its layer patched. */
    const exported = (patch: object) => {
      let counter = 0;
      const ids = () => {
        counter += 1;
        return `id-${counter}`;
      };
      const document = applyAll(design([flag]), [
        { type: "update-layer", id: "design", patch },
      ]).document;
      return Object.fromEntries(
        Object.entries(
          unzipSync(documentXs(document, "Plate", 1000, ids).bytes),
        ).map(([name, data]) => [
          name,
          name.endsWith(".json") ? JSON.parse(strFromU8(data)) : data,
        ]),
      ) as Record<string, unknown>;
    };
    const flagOf = (files: Record<string, unknown>) =>
      JSON.stringify(
        (
          files["canvases/id-1/displays-0.json"] as {
            displays: { name: string }[];
          }
        ).displays.find((display) => display.name === "flag"),
      );
    const ironed = exported({
      c1: { tool: "rotary", pressure: 900 },
      ironOn: "vinyl",
    });
    const profiles = Object.values(
      (
        ironed["profiles.json"] as {
          profiles: Record<
            string,
            { processingType: string; values: Record<string, unknown> }
          >;
        }
      ).profiles,
    );
    const disc = profiles.find(
      (profile) => profile.processingType === "DQ_DISC",
    );
    assert.equal(disc?.values.cutValue, 900);
    assert.match(flagOf(ironed), /DQ_DISC/);
    // Mirrored, the flag is another shape than as drawn.
    assert.notEqual(
      flagOf(ironed).replace("DQ_DISC", "DQ_FINE_CUT"),
      flagOf(exported({})),
    );
  });
});

describe("the bleed of a print", () => {
  it("carries the edge pixels outward as far as the reach", () => {
    const rgba = new Uint8Array(3 * 3 * 4);
    rgba.set([10, 200, 30, 255], (1 * 3 + 1) * 4);
    const bled = bleedPixels(rgba, 3, 3, 2);
    assert.equal(bled.width, 7);
    assert.deepEqual([...bled.rgba.subarray(0, 4)], [0, 0, 0, 0]);
    assert.deepEqual(
      [...bled.rgba.subarray((1 * 7 + 1) * 4, (1 * 7 + 1) * 4 + 4)],
      [10, 200, 30, 255],
    );
    // Nothing shown: nothing to carry.
    assert.equal(bleedPixels(new Uint8Array(4), 1, 1, 3).rgba[3], 0);
    const photo = picture();
    assert.equal(bleedReach(photo, 4, 1), 1);
    assert.equal(bleedReach(photo, 4000, 100), 600);
    const patch = bledPatch(photo, { width: 4, height: 4 }, 1, "data:x");
    assert.equal(patch.width, 12);
    assert.deepEqual(patch.transform, [1, 0, 0, 1, 98, 98]);
    assert.equal(patch.bleed, 2);
    assert.equal(
      bledPatch({ ...photo, bleed: 1 }, { width: 4, height: 4 }, 1, "x").bleed,
      3,
    );
    assert.equal(bleeds(photo), true);
    assert.equal(bleeds({ ...photo, bleed: 1 }), false);
    const document = applyAll(design([shape("red", 20, "#e03131")]), [
      { type: "add-object", layer: "design", index: 1, object: photo },
    ]).document;
    assert.equal(bleedEdit(document, new Map([["red", patch]])), null);
    assert.equal(
      bleedEdit(document, new Map([["photo", patch]]))?.label,
      "Let 1 picture(s) bleed",
    );
    assert.equal(
      stickerGap(document, { objects: ["red"], contours: ["red"] }),
      0,
    );
    const around = applyAll(document, [
      {
        type: "update-object",
        id: "red",
        patch: { transform: [1, 0, 0, 1, 97, 97] },
      },
    ]).document;
    assert.equal(
      stickerGap(around, { objects: ["photo"], contours: ["red"] }),
      9,
    );
  });
});

describe("the check on the C1", () => {
  it("notes a layer ironed on, without a place of its own", () => {
    const document = applyAll(design([shape("red", 20, "#e03131")]), [
      { type: "update-layer", id: "design", patch: { ironOn: "vinyl" } },
    ]).document;
    const found = checkDocument(document).filter(
      (finding) => finding.kind === "iron-on",
    );
    assert.equal(found.length, 1);
    const layer = document.layers[1] as Layer;
    assert.equal(layer.ironOn, "vinyl");
  });
});

describe("the rest of vinyl", () => {
  it("cuts a shape that had a process of its own, such as a print", () => {
    const document = design([
      { ...shape("red", 20, "#e03131"), process: "print-and-cut" },
      shape("red2", 60, "#e03131"),
    ]);
    const after = applyAll(
      document,
      vinylEdit(document, ["red", "red2"]).operations,
    ).document;
    const layer = after.layers.find((each) => each.vinyl);
    assert.equal(layer?.process, "cut");
    assert.ok(layer?.objects.includes("red"));
    assert.equal(after.objects.red?.process, null);
    assert.equal(after.objects.red2?.process, null);
  });

  it("cuts a shape without colour in black, and keeps the names of the plates there", () => {
    const bare = {
      ...shape("bare", 0, "#000000"),
      style: { fill: null, stroke: null, strokeWidth: 0 },
    } as DrawObject;
    assert.equal(vinylColor(bare), "#000000");
    const named = applyAll(
      design([shape("red", 20, "#e03131"), shape("blue", 60, "#1971c2")]),
      [{ type: "set-plates", plates: 2, names: ["Front", "Back"] }],
    ).document;
    const made = vinylEdit(named, ["red", "blue"]);
    const plates = made.operations.find(
      (operation) => operation.type === "set-plates",
    ) as unknown as { names: string[] };
    assert.deepEqual(plates.names, ["Front", "Back", "Colour 2: #1971c2"]);
  });

  it("leaves a text without letters where it is in the mirror", () => {
    const document = applyAll(design([shape("red", 20, "#e03131")]), [
      { type: "update-layer", id: "design", patch: { ironOn: "vinyl" } },
      {
        type: "add-object",
        layer: "design",
        index: 1,
        object: {
          ...shape("empty", 0, "#000000"),
          kind: "text",
          text: "",
          fontFamily: "Inter",
          fontSize: 10,
        } as DrawObject,
      },
    ]).document;
    const ironed = ironedDocument(document);
    assert.deepEqual(
      (ironed.objects.red as DrawObject).transform,
      [-1, 0, 0, 1, 40, 40],
    );
  });
});
