import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import type { Bed } from "../src/shared/document/bed.ts";
import { coverBox, KEEPS } from "../src/shared/document/fill-box.ts";
import { History } from "../src/shared/document/history.ts";
import { cropEdit } from "../src/shared/document/image.ts";
import { boxOfIds } from "../src/shared/document/measure.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  type Picture,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import type { GeometryAnswer } from "../src/shared/geometry-request.ts";
import { encodePng } from "../src/shared/png.ts";

/** A picture of 30 × 40 mm at 5 and 7 mm. */
const picture = {
  id: "photo",
  kind: "image",
  name: "Photo",
  transform: [1, 0, 0, 1, 5, 7],
  style: DEFAULT_STYLE,
  process: null,
  width: 30,
  height: 40,
  src: "data:image/png;base64,V0hPTEU=",
} as Picture;

const CANVAS = { x: 10, y: 20, width: 60, height: 60 };

const square = (id: string, more: object = {}): DrawObject =>
  ({
    id,
    kind: "rect",
    name: "Lid",
    transform: [1, 0, 0, 1, 10, 20],
    style: DEFAULT_STYLE,
    process: null,
    width: 60,
    height: 60,
    cornerRadius: 0,
    ...more,
  }) as DrawObject;

const drawing = (bed?: Partial<Bed>, object: Picture = picture): Document => ({
  ...applyAll(createDocument({ width: 200, height: 100 }), [
    { type: "add-object", layer: "layer-1", index: 0, object },
    { type: "add-object", layer: "layer-1", index: 1, object: square("lid") },
    {
      type: "add-object",
      layer: "layer-1",
      index: 2,
      object: {
        ...square("line"),
        kind: "path",
        name: "Line",
        d: "M0 0L10 0",
      } as unknown as DrawObject,
    },
  ] as Operation[]).document,
  ...(bed ? { bed: { shown: true, kept: false, ...bed } } : {}),
});

const outline = (x: number, y: number, width: number, height: number) =>
  [
    [
      [x, y],
      [x + width, y],
      [x + width, y + height],
      [x, y + height],
    ],
  ] as const;

/** The file of the chat: 76.2 × 101.6 mm at 96 pixels per inch. */
const FILE = "/chat/1/Photo.png";
const bytes = encodePng({
  width: 288,
  height: 384,
  rgba: new Uint8ClampedArray(288 * 384 * 4).fill(255) as never,
});

/** A workspace whose window crops as Promptline's does, and the tools run in it. */
function chat(
  document: Document,
  geometry: Workspace["geometry"] = async (request, given) =>
    request.kind === "crop"
      ? (cropEdit(
          given,
          request.ids[0] as string,
          request.area,
          "data:image/png;base64,UEFSVA==",
          null,
        ) as GeometryAnswer)
      : {
          label: "Engrave",
          operations: [
            {
              type: "update-object",
              id: "photo",
              patch: {
                original: (given.objects.photo as Picture).src,
                src: "data:image/png;base64,RE9UUw==",
                raster: { mode: "atkinson" },
              },
            },
          ],
        },
) {
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: () => {},
    geometry,
    attachment: () => bytes,
  };
  return {
    space,
    run: async (name: string, input: object) =>
      (await TOOLS.find((each) => each.name === name)?.run(
        space,
        input as never,
      )) as Record<string, unknown>,
    now: () => space.history.document.objects.photo as Picture,
  };
}

describe("a picture over a whole area", () => {
  it("covers it in its proportions, and is cut at the end that isn't kept", () => {
    const cuts = KEEPS.map((keep) => coverBox(picture, CANVAS, keep)?.cut);
    assert.deepEqual(cuts, [
      { top: 10, bottom: 10, left: 0, right: 0 },
      { top: 0, bottom: 20, left: 0, right: 0 },
      { top: 20, bottom: 0, left: 0, right: 0 },
      { top: 10, bottom: 10, left: 0, right: 0 },
      { top: 10, bottom: 10, left: 0, right: 0 },
    ]);
    const wide = { ...CANVAS, width: 15 };
    assert.deepEqual(
      KEEPS.map((keep) => coverBox(picture, wide, keep)?.cut.left),
      [15, 15, 15, 0, 30],
    );
    const bottom = coverBox(picture, CANVAS, "bottom");
    assert.deepEqual(bottom?.place, {
      width: 60,
      height: 80,
      transform: [1, 0, 0, 1, 10, 0],
    });
    assert.deepEqual(bottom?.area, { x: 0, y: 20, width: 60, height: 60 });
    // Nothing is cut of one of the same proportions.
    assert.equal(
      coverBox(picture, { x: 0, y: 0, width: 60, height: 80 })?.area,
      null,
    );
  });

  it("covers it turned by a quarter or mirrored too, and no other way", () => {
    // Turned clockwise: its top lies at the right, so that 40 mm go across.
    for (const [transform, area] of [
      [[0, 1, -1, 0, 0, 0], { x: 0, y: 0, width: 60, height: 60 }],
      [[-1, 0, 0, 1, 0, 0], { x: 0, y: 20, width: 60, height: 60 }],
    ] as const) {
      const turned = { ...picture, transform } as Picture;
      const keep = transform[0] === 0 ? "right" : "bottom";
      const covering = coverBox(turned, CANVAS, keep);
      assert.deepEqual(covering?.area, area);
      const after = cropEdit(
        drawing(undefined, { ...turned, ...covering?.place } as Picture),
        "photo",
        area,
        "data:image/png;base64,UEFSVA==",
        null,
      );
      const { document } = applyAll(
        drawing(undefined, { ...turned, ...covering?.place } as Picture),
        after?.operations ?? [],
      );
      assert.deepEqual(boxOfIds(document, ["photo"]), CANVAS);
    }
    const askew = {
      ...picture,
      transform: [0.8, 0.6, -0.6, 0.8, 0, 0],
    } as Picture;
    assert.equal(coverBox(askew, CANVAS), null);
  });

  it("is placed so in one step, over a box, the plate, the material or a shape", async () => {
    const bed = { zone: outline(100, 10, 60, 60) };
    for (const [fill, x, y] of [
      [CANVAS, 10, 20],
      ["Lid", 10, 20],
      ["material", 100, 10],
    ] as const) {
      const { space, run } = chat(drawing(bed));
      const placed = await run("add_picture", {
        file: FILE,
        name: "Baby",
        fill,
        keep: "bottom",
      });
      assert.deepEqual(
        [placed.width, placed.height, placed.cut],
        [60, 60, { top: 20 }],
      );
      assert.equal(space.history.steps.length, 1);
      assert.equal(space.history.steps[0]?.label, "Place Baby");
      assert.deepEqual(
        boxOfIds(space.history.document, [placed.id as string]),
        { x, y, width: 60, height: 60 },
      );
    }
    const { run } = chat(drawing());
    const plate = await run("add_picture", {
      file: FILE,
      name: "Baby",
      fill: "plate",
    });
    assert.deepEqual(
      [plate.width, plate.height, plate.cut],
      [200, 100, { top: 83.33, bottom: 83.33 }],
    );
    await assert.rejects(
      run("add_picture", { file: FILE, name: "Two", x: 3 }),
      /Give the place by x and y, or what the picture fills/,
    );
    await assert.rejects(
      run("add_picture", { file: FILE, name: "Two", fill: "Line" }),
      /Line has no area to fill/,
    );
  });

  it("knows the one piece of material on the bed, and asks which of several", async () => {
    const pieces = [outline(100, 10, 60, 60), outline(10, 10, 30, 40)];
    const fill = { id: "photo", fill: "material" };
    await assert.rejects(
      chat(drawing()).run("crop_picture", fill),
      /No photo of the bed found material here/,
    );
    await assert.rejects(
      chat(drawing({ pieces })).run("crop_picture", fill),
      /found 2 pieces of material, so give the box of the one: x 100, y 10, 60 × 60 mm; x 10, y 10, 30 × 40 mm\./,
    );
    const one = await chat(drawing({ pieces: pieces.slice(0, 1) })).run(
      "crop_picture",
      fill,
    );
    assert.deepEqual(one, {
      id: "photo",
      box: { x: 100, y: 10, width: 60, height: 60 },
      cut: { top: 10, bottom: 10 },
    });
    // The zone that the user set counts more than what the photo found.
    const zone = outline(20, 10, 30, 40);
    assert.deepEqual(
      await chat(drawing({ pieces, zone, zoneBy: "user" })).run(
        "crop_picture",
        fill,
      ),
      { id: "photo", box: { x: 20, y: 10, width: 30, height: 40 } },
    );
  });

  it("is cut anew from its file in place of the old one, at the other end", async () => {
    const { space, run, now } = chat(drawing());
    await run("crop_picture", { id: "photo", fill: CANVAS, keep: "top" });
    assert.equal(now().height, 60);
    const again = await run("replace_picture", {
      id: "photo",
      file: FILE,
      keep: "bottom",
    });
    assert.deepEqual(again, {
      id: "photo",
      width: 60,
      height: 60,
      cut: { top: 20 },
    });
    assert.equal(space.history.steps.length, 2);
    assert.deepEqual(boxOfIds(space.history.document, ["photo"]), CANVAS);
    // An engraved one is engraved again, from the part that stays.
    space.history.commit({
      label: "Engrave Photo",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "photo",
          patch: {
            original: now().src,
            raster: { mode: "atkinson" },
          } as never,
        },
      ],
    });
    const engraved = await run("replace_picture", {
      id: "photo",
      file: FILE,
      keep: "top",
    });
    assert.deepEqual(
      [engraved.cut, engraved.engraved],
      [{ bottom: 20 }, "atkinson"],
    );
    assert.equal(now().original, "data:image/png;base64,UEFSVA==");
    assert.equal(now().src, "data:image/png;base64,RE9UUw==");
  });

  it("says why it can't be cut, and changes nothing then", async () => {
    const fill = { id: "photo", fill: CANVAS };
    const askew = {
      ...picture,
      transform: [0.8, 0.6, -0.6, 0.8, 0, 0],
    } as Picture;
    for (const [document, geometry, why] of [
      [drawing(undefined, askew), undefined, /Photo is turned/],
      [drawing(), null, /takes the window of Promptline, which cuts/],
      [drawing(), async () => null, /Photo couldn't be cut\./],
      [
        drawing(),
        async () => ({ unavailable: "offline" }),
        /Photo couldn't be cut: offline\./,
      ],
    ] as const) {
      const { space, run } = chat(
        document,
        geometry === null ? undefined : (geometry as Workspace["geometry"]),
      );
      const asked =
        geometry === null
          ? TOOLS.find((each) => each.name === "crop_picture")?.run(
              { ...space, geometry: undefined },
              fill as never,
            )
          : run("crop_picture", fill);
      await assert.rejects(async () => asked, why);
      assert.equal(space.history.steps.length, 0);
    }
    await assert.rejects(
      chat(drawing()).run("crop_picture", { id: "photo", x: 1, y: 1 }),
      /Give the part that stays by x, y, width and height, or what the picture fills/,
    );
  });
});
