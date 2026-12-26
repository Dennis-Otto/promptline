import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  pictureColors,
  pictureLayers,
  pictureOutline,
  pictureVectorized,
} from "../src/renderer/canvas/engrave.ts";
import type { Kit } from "../src/renderer/canvas/kit.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import {
  DEFAULT_STYLE,
  type Document,
  type Picture,
} from "../src/shared/document/model.ts";
import { parsePath } from "../src/shared/document/path-data.ts";
import {
  holeMask,
  loopsOf,
  MIN_HOLE_AREA,
  maskOf,
  PLAIN_THRESHOLD,
  simplified,
  tracedEdit,
  traceOutline,
  turning,
} from "../src/shared/document/trace.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

/** Pixels in RGBA from rows of characters: # opaque black, w opaque white, . clear. */
function pixels(rows: readonly string[]): {
  rgba: Uint8Array;
  width: number;
  height: number;
} {
  const width = (rows[0] as string).length;
  const height = rows.length;
  const rgba = new Uint8Array(width * height * 4);
  rows.forEach((row, y) => {
    [...row].forEach((cell, x) => {
      rgba.set(
        cell === "#"
          ? [0, 0, 0, 255]
          : cell === "w"
            ? [255, 255, 255, 255]
            : [0, 0, 0, 0],
        (y * width + x) * 4,
      );
    });
  });
  return { rgba, width, height };
}

describe("the outline of what a picture shows", () => {
  it("takes what isn't clear, or without clear pixels what isn't white", () => {
    const { rgba, width, height } = pixels(["#."]);
    assert.deepEqual([...maskOf(rgba, width, height)], [1, 0]);
    const opaque = new Uint8Array([255, 255, 255, 255, 10, 10, 10, 255]);
    assert.deepEqual([...maskOf(opaque, 2, 1)], [0, 1]);
  });

  it("walks around each shape, outer loops one way and holes the other", () => {
    const one = pixels(["#"]);
    const [square] = loopsOf(maskOf(one.rgba, 1, 1), 1, 1);
    assert.deepEqual(square, [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]);
    assert.ok(turning(square ?? []) > 0);
    const ring = pixels(["###", "#.#", "###"]);
    const loops = loopsOf(maskOf(ring.rgba, 3, 3), 3, 3);
    assert.equal(loops.length, 2);
    assert.deepEqual(
      loops.map((loop) => Math.sign(turning(loop))).sort(),
      [-1, 1],
    );
    // Two pixels that touch at a corner make two loops.
    const corner = pixels(["#.", ".#"]);
    assert.equal(loopsOf(maskOf(corner.rgba, 2, 2), 2, 2).length, 2);
  });

  it("makes the steps of the pixels straight", () => {
    assert.deepEqual(
      simplified(
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [2, 1],
          [2, 2],
        ],
        0.8,
      ),
      [
        [0, 0],
        [2, 2],
      ],
    );
    assert.deepEqual(
      simplified(
        [
          [0, 0],
          [5, 5],
          [10, 0],
        ],
        1,
      ),
      [
        [0, 0],
        [5, 5],
        [10, 0],
      ],
    );
    assert.deepEqual(
      simplified(
        [
          [0, 0],
          [0, 0],
          [0, 0],
        ],
        1,
      ),
      [
        [0, 0],
        [0, 0],
      ],
    );
  });

  it("gives the outer outlines in mm where the picture lies, without its holes", () => {
    const ring = pixels(["####", "#..#", "#..#", "####"]);
    // Four pixels over 8 mm, moved by 10 and 20 mm.
    assert.equal(
      traceOutline(ring.rgba, 4, 4, 8, 8, [1, 0, 0, 1, 10, 20]),
      "M10 20 L18 20 L18 28 L10 28 Z",
    );
    const empty = pixels(["..", ".."]);
    assert.equal(traceOutline(empty.rgba, 2, 2, 2, 2), null);
    // A speck beside it, as the smoothed edge of a picture leaves one, goes: a pixel of
    // 0.5 mm here. Alone, it is what the picture shows, and stays.
    const specked = pixels(["###..", "###..", "###.#"]);
    assert.equal(
      traceOutline(specked.rgba, 5, 3, 2.5, 1.5),
      "M0 0 L1.5 0 L1.5 1.5 L0 1.5 Z",
    );
    const speck = pixels(["...", ".#.", "..."]);
    assert.equal(
      traceOutline(speck.rgba, 3, 3, 1.5, 1.5),
      "M0.5 0.5 L1 0.5 L1 1 L0.5 1 Z",
    );
  });

  it("finds the holes: what is clear or white inside, where the edge can't reach it", () => {
    // A clear inside, and a white one that the clear background was made clear around.
    const clear = pixels(["####", "#..#", "#..#", "####"]);
    assert.deepEqual(
      [...holeMask(clear.rgba, 4, 4)],
      [0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0],
    );
    const white = pixels([".....", ".###.", ".#w#.", ".###.", "....."]);
    assert.deepEqual(
      [...holeMask(white.rgba, 5, 5)].join(""),
      "0000000000001000000000000",
    );
    // White that reaches the edge, as a white border of a sticker, is no hole.
    const border = pixels(["wwwww", "w###w", "w#w#w", "w###w", "wwwww"]);
    assert.deepEqual(
      [...holeMask(border.rgba, 5, 5)].join(""),
      "0000000000001000000000000",
    );
    const open = pixels(["###", "#w.", "###"]);
    assert.deepEqual([...holeMask(open.rgba, 3, 3)].join(""), "000000000");
  });

  it("gives the holes too where asked, each turning the other way, without specks", () => {
    const ring = pixels(["####", "#..#", "#..#", "####"]);
    assert.equal(
      traceOutline(ring.rgba, 4, 4, 8, 8, [1, 0, 0, 1, 10, 20], true),
      "M10 20 L18 20 L18 28 L10 28 Z M14 22 L12 22 L12 26 L16 26 L16 22 Z",
    );
    // The inside of a letter that stayed white, its background clear around it.
    const white = pixels([".....", ".###.", ".#w#.", ".###.", "....."]);
    assert.equal(
      traceOutline(white.rgba, 5, 5, 5, 5, [1, 0, 0, 1, 0, 0], true),
      "M1 1 L4 1 L4 4 L1 4 Z M3 2 L2 2 L2 3 L3 3 Z",
    );
    // A hole of a pixel of 0.5 mm, 0.25 mm², is a speck; a scaled picture counts its scale.
    assert.ok(0.25 < MIN_HOLE_AREA);
    assert.equal(
      traceOutline(white.rgba, 5, 5, 2.5, 2.5, [1, 0, 0, 1, 0, 0], true),
      "M0.5 0.5 L2 0.5 L2 2 L0.5 2 Z",
    );
    assert.match(
      traceOutline(white.rgba, 5, 5, 2.5, 2.5, [2, 0, 0, 2, 0, 0], true) ?? "",
      / Z M/,
    );
    // An island of black in a white hole stays; a speck of one goes with the hole.
    const island = pixels([
      ".......",
      ".#####.",
      ".#www#.",
      ".#w#w#.",
      ".#www#.",
      ".#####.",
      ".......",
    ]);
    assert.equal(
      (
        traceOutline(island.rgba, 7, 7, 7, 7, [1, 0, 0, 1, 0, 0], true) ?? ""
      ).split("M").length - 1,
      3,
    );
    assert.equal(
      (
        traceOutline(island.rgba, 7, 7, 3.5, 3.5, [1, 0, 0, 1, 0, 0], true) ??
        ""
      ).split("M").length - 1,
      2,
    );
    const empty = pixels(["..", ".."]);
    assert.equal(traceOutline(empty.rgba, 2, 2, 2, 2, undefined, true), null);
  });
});

describe("the sticker contour of a picture", () => {
  /** A kit whose picture has a size of its own in pixels, 40 × 20 unless given: 20 per mm across the picture of 2 × 1 mm. */
  function fakeKit(
    readable = true,
    grey = 255,
    own = [40, 20],
    clear: (x: number, y: number) => boolean = () => false,
  ) {
    const calls: string[] = [];
    class Paint {
      setAntiAlias() {}
      delete() {}
    }
    const kit = {
      Paint,
      parseColorString: (color: string) => color,
      Color4f: (r: number, g: number, b: number, a: number) =>
        `rgba(${r},${g},${b},${a})`,
      XYWHRect: (x: number, y: number, w: number, h: number) => [x, y, w, h],
      ColorType: { RGBA_8888: "rgba" },
      AlphaType: { Unpremul: "unpremul" },
      ColorSpace: { SRGB: "srgb" },
      MakeImageFromEncoded: () =>
        readable
          ? { width: () => own[0], height: () => own[1], delete: () => {} }
          : null,
      MakeSurface: (width: number, height: number) => {
        calls.push(`surface ${width} ${height}`);
        return {
          getCanvas: () => ({
            clear: (color: string) => calls.push(`clear ${color}`),
            drawImageRect: () => {},
          }),
          // All of it shows, as an opaque picture would, but what is clear.
          makeImageSnapshot: () => ({
            readPixels: () =>
              new Uint8Array(width * height * 4).map((_, at) => {
                const pixel = Math.floor(at / 4);
                const [x, y] = [pixel % width, Math.floor(pixel / width)];
                return at % 4 < 3 ? grey : clear(x, y) ? 0 : 255;
              }),
            delete: () => {},
          }),
          delete: () => {},
        };
      },
    } as unknown as Kit;
    return { kit, calls };
  }
  const picture: Picture = {
    id: "photo",
    kind: "image",
    name: "Photo",
    transform: [1, 0, 0, 1, 5, 5],
    style: DEFAULT_STYLE,
    process: null,
    width: 2,
    height: 1,
    src: PIXEL,
  };

  it("traces the picture at 5 dots per mm on nothing, where it lies", () => {
    const fake = fakeKit();
    // Opaque white throughout: without a clear pixel, white shows nothing.
    assert.equal(pictureOutline(fake.kit, picture), null);
    assert.deepEqual(fake.calls, ["surface 10 5", "clear rgba(0,0,0,0)"]);
    assert.equal(pictureOutline(fakeKit(false).kit, picture), null);
    // Grey throughout, with its holes asked for: it has none.
    assert.equal(
      pictureOutline(fakeKit(true, 200).kit, picture, true),
      "M5 5 L7 5 L7 6 L5 6 Z",
    );
    // A large one is traced at fewer dots.
    const large = fakeKit();
    pictureOutline(large.kit, { ...picture, width: 1000, height: 1000 });
    assert.deepEqual(large.calls[0], "surface 2000 2000");
  });

  it("vectorizes a picture at 10 dots per mm, on white, at most 4 million pixels", () => {
    const options = {
      mode: "outline",
      threshold: 128,
      smoothness: "medium",
    } as const;
    const white = fakeKit();
    assert.deepEqual(pictureVectorized(white.kit, picture, options), {
      d: null,
      what: "dark",
      threshold: 128,
    });
    assert.deepEqual(white.calls, ["surface 20 10", "clear rgba(0,0,0,0)"]);
    assert.equal(
      pictureVectorized(fakeKit(true, 0).kit, picture, options)?.d,
      "M7 5 L7 6 L5 6 L5 5 L7 5 Z",
    );
    // A grey of 100 is dark below 128, and light below 50; a picture without an edge
    // says nothing of what is dark.
    const grey = (threshold: number | null) =>
      pictureVectorized(fakeKit(true, 100).kit, picture, {
        ...options,
        threshold,
      });
    assert.ok(grey(128)?.d);
    assert.equal(grey(50)?.d, null);
    assert.equal(grey(null)?.threshold, PLAIN_THRESHOLD);
    // An area of 2 mm² is a speck where asked.
    assert.equal(
      pictureVectorized(fakeKit(true, 0).kit, picture, {
        ...options,
        speck: 3,
      })?.d,
      null,
    );
    assert.equal(pictureVectorized(fakeKit(false).kit, picture, options), null);
    const large = fakeKit(true, 255, [20_000, 20_000]);
    pictureVectorized(
      large.kit,
      { ...picture, width: 1000, height: 1000 },
      options,
    );
    assert.deepEqual(large.calls[0], "surface 2000 2000");
  });

  it("traces the whole shape of a light body, its straight edges exact and strongly smooth", () => {
    // A light plate on nothing, whose upper edge is a step lower at its right half.
    const plate = () =>
      fakeKit(
        true,
        200,
        [2000, 1000],
        (x, y) =>
          x < 100 || x >= 1900 || y < (x < 1000 ? 100 : 102) || y >= 900,
      ).kit;
    const large = { ...picture, width: 200, height: 100 };
    const ask = { mode: "outline", threshold: null, smoothness: null } as const;
    const made = pictureVectorized(plate(), large, ask);
    assert.equal(made?.what, "shape");
    assert.equal(made?.threshold, null);
    assert.equal(made?.exact?.lines, 4);
    assert.equal(parsePath(made?.d ?? "")?.[0]?.anchors.length, 4);
    // As drawn where not asked for exact, and nothing where what is dark is asked for.
    const drawn = pictureVectorized(plate(), large, { ...ask, exact: false });
    assert.equal(drawn?.exact, undefined);
    assert.ok(drawn?.d);
    const dark = { ...ask, what: "dark", threshold: 128 } as const;
    assert.equal(pictureVectorized(plate(), large, dark)?.d, null);
  });

  it("traces a coarse picture at its own pixels, made larger", () => {
    // 10 × 5 pixels over 2 × 1 mm: 5 per mm, read as they are, then made twice as large.
    const coarse = fakeKit(true, 0, [10, 5]);
    const d = pictureVectorized(coarse.kit, picture, {
      mode: "outline",
      threshold: 128,
      smoothness: "medium",
    });
    assert.deepEqual(coarse.calls, ["surface 10 5", "clear rgba(0,0,0,0)"]);
    // Its four sides, straight, with the corners of the picture.
    assert.equal(d?.d, "M7 5 L7 6 L5 6 L5 5 L7 5 Z");
    assert.deepEqual(
      pictureColors(fakeKit(true, 128, [10, 5]).kit, picture, 4),
      [{ color: "#808080", d: "M7 5 L7 6 L5 6 L5 5 L7 5 Z" }],
    );
    // A picture of a single pixel is no speck: it shows that pixel, all over.
    assert.ok(
      pictureVectorized(fakeKit(true, 0, [1, 1]).kit, picture, {
        mode: "outline",
        threshold: 128,
        smoothness: "medium",
      })?.d,
    );
  });

  it("makes the sheets of a layered picture at 10 dots per mm, or at the density asked", () => {
    const options = { count: 3, mode: "levels", frame: 4 } as const;
    const white = fakeKit();
    // A white picture keeps all of each sheet: three plates in their frames.
    assert.deepEqual(pictureLayers(white.kit, picture, options), [
      "M0 0 L10 0 L10 9 L0 9 Z",
      "M0 0 L10 0 L10 9 L0 9 Z",
      "M0 0 L10 0 L10 9 L0 9 Z",
    ]);
    assert.deepEqual(white.calls, ["surface 20 10", "clear #ffffff"]);
    const rough = fakeKit();
    pictureLayers(rough.kit, picture, options, 3);
    assert.deepEqual(rough.calls[0], "surface 6 3");
    // One tone only makes no layers of its tones.
    assert.equal(
      pictureLayers(fakeKit().kit, picture, { ...options, mode: "tones" }),
      null,
    );
    assert.equal(pictureLayers(fakeKit(false).kit, picture, options), null);
    const large = fakeKit();
    pictureLayers(
      large.kit,
      { ...picture, width: 1000, height: 1000 },
      options,
    );
    assert.deepEqual(large.calls[0], "surface 2000 2000");
  });

  it("traces a picture in colours at 10 dots per mm, on white", () => {
    // The fake fills each byte with the grey, its alpha too: 128 is opaque.
    const grey = fakeKit(true, 128);
    assert.deepEqual(pictureColors(grey.kit, picture, 4), [
      { color: "#808080", d: "M7 5 L7 6 L5 6 L5 5 L7 5 Z" },
    ]);
    assert.deepEqual(
      pictureColors(fakeKit(true, 128).kit, picture, 4, 3),
      [],
      "a speck of 2 mm²",
    );
    assert.deepEqual(grey.calls, ["surface 20 10", "clear #ffffff"]);
    // White is the paper, and nothing else shows.
    assert.deepEqual(pictureColors(fakeKit().kit, picture, 4), []);
    assert.deepEqual(pictureColors(fakeKit(false).kit, picture, 4), []);
    const large = fakeKit(true, 128, [20_000, 20_000]);
    pictureColors(large.kit, { ...picture, width: 1000, height: 1000 }, 2);
    assert.deepEqual(large.calls[0], "surface 2000 2000");
  });

  it("puts the drawing right above the picture, in its group, as one step", () => {
    const layer = {
      id: "l",
      name: "Layer",
      visible: true,
      locked: false,
      process: "engrave-vector",
      objects: ["photo", "other"],
    };
    const document = {
      version: 1,
      units: "mm",
      artboard: { width: 100, height: 100 },
      layers: [layer],
      objects: {
        photo: { ...picture, group: "g" },
        other: { ...picture, id: "other", kind: "rect", cornerRadius: 0 },
      },
      groups: { g: { id: "g", name: "Group" } },
    } as unknown as Document;
    const made = tracedEdit(document, "photo", "M0 0 L1 1 Z", "Photo traced");
    assert.ok(made);
    assert.equal(made.label, "Trace Photo");
    const added = made.operations[0] as {
      index: number;
      object: { name: string; group: string; style: { fill: string } };
    };
    assert.equal(added.index, 1);
    assert.equal(added.object.group, "g");
    assert.equal(added.object.style.fill, "#000000");
    assert.equal(tracedEdit(document, "other", "M0 0", "x"), null);
    assert.equal(tracedEdit(document, "gone", "M0 0", "x"), null);
    const loose = {
      ...document,
      objects: { ...document.objects, photo: picture },
    } as Document;
    assert.equal(
      (
        (
          tracedEdit(loose, "photo", "M0 0", "x") as {
            operations: { object: { group?: string } }[];
          }
        ).operations[0] as { object: { group?: string } }
      ).object.group,
      undefined,
    );
  });

  it("has a contour in the inspector, as shapes do, with a box for its holes", () => {
    const document = {
      version: 1,
      units: "mm",
      artboard: { width: 100, height: 100 },
      layers: [
        {
          id: "l",
          name: "L",
          visible: true,
          locked: false,
          process: "none",
          objects: ["photo"],
        },
      ],
      objects: { photo: picture },
    } as never;
    const inspection = inspect(
      document,
      ["photo"],
      () => [0, 0, 1, 1] as const,
    );
    assert.equal(inspection.contour, "2");
    assert.equal(inspection.contourHoles, true);
    assert.match(
      inspectorHtml(inspection, "de"),
      /<label class="action-check" title="Auch um die Löcher[^"]*"><input type="checkbox" data-act="contour:holes"><span>Innen auch<\/span><\/label><\/div>/,
    );
    // A shape keeps its holes anyway: no box.
    const shape = inspect(welcomeDocument(), ["frame"], () => [0, 0, 1, 1]);
    assert.equal(shape.contour, "2");
    assert.equal(shape.contourHoles, undefined);
    assert.equal(
      inspectorHtml(shape, "en").includes('data-act="contour:holes"'),
      false,
    );
    // Without a selection, nothing to cut around.
    assert.equal(
      inspect(welcomeDocument(), [], () => [0, 0, 1, 1]).contourHoles,
      undefined,
    );
  });
});
