import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  clearedPicture,
  keptPicture,
  subjectPicture,
} from "../src/renderer/canvas/engrave.ts";
import type { Kit } from "../src/renderer/canvas/kit.ts";
import { contextMenu } from "../src/renderer/menu.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { CUTOUT_SIZE } from "../src/shared/crystal/cutout.ts";
import {
  backgroundOf,
  clearedBackground,
} from "../src/shared/document/background.ts";
import { History } from "../src/shared/document/history.ts";
import { backgroundEdit } from "../src/shared/document/image.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Picture,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import type { GeometryRequest } from "../src/shared/geometry-request.ts";

/** A picture of rows of letters: "." white, "#" black, "o" a white of the inside, "~" near white, "-" clear, "g" grey. */
function picture(rows: readonly string[]): {
  rgba: Uint8Array;
  width: number;
  height: number;
} {
  const colours: Record<string, readonly number[]> = {
    ".": [255, 255, 255, 255],
    "#": [0, 0, 0, 255],
    o: [255, 255, 255, 255],
    "~": [246, 250, 244, 255],
    "-": [0, 0, 0, 0],
    g: [200, 200, 200, 255],
  };
  const width = (rows[0] as string).length;
  return {
    rgba: Uint8Array.from(
      rows.flatMap((row) =>
        [...row].flatMap((letter) => [...(colours[letter] as number[])]),
      ),
    ),
    width,
    height: rows.length,
  };
}

/** The alpha of each pixel, as rows of numbers. */
const alphas = (rgba: Uint8Array, width: number) =>
  Array.from({ length: rgba.length / 4 / width }, (_, y) =>
    Array.from({ length: width }, (_, x) => rgba[(y * width + x) * 4 + 3]),
  );

describe("the plain background of a picture", () => {
  it("finds the colour that the edge shares, near-uniform too, and none in a busy or clear edge", () => {
    const plain = picture(["~.~..", ".###.", ".....", "~...."]);
    assert.deepEqual(backgroundOf(plain.rgba, 5, 4, 31), [255, 255, 255]);
    const busy = picture(["#.#.", ".#.#", "#.#.", ".#.#"]);
    assert.equal(backgroundOf(busy.rgba, 4, 4, 31), null);
    const clear = picture(["---", "-#-", "---"]);
    assert.equal(backgroundOf(clear.rgba, 3, 3, 31), null);
  });

  it("clears the background from the edges inwards, and keeps the inside of a ring", () => {
    const ring = picture([
      ".......",
      ".#####.",
      ".#ooo#.",
      ".#ooo#.",
      ".#####.",
      "~......",
    ]);
    const made = clearedBackground(ring.rgba, 7, 6);
    assert.ok(made);
    const shown = alphas(made.rgba, 7);
    // The edge and the white around the ring go; the ring and its inside stay.
    assert.deepEqual(shown[0], [0, 0, 0, 0, 0, 0, 0]);
    assert.deepEqual(shown[2], [0, 255, 255, 255, 255, 255, 0]);
    assert.deepEqual(shown[5], [0, 0, 0, 0, 0, 0, 0]);
    assert.equal(made.share, 22 / 42);
    // The colours stay as they were.
    assert.equal(made.rgba[(2 * 7 + 1) * 4], 0);
  });

  it("makes the line between them partly clear where a pixel lies near the background", () => {
    // Grey lies 55 off white: within twice a tolerance of 0.12, which is 31.
    const soft = picture([".....", ".ggg.", ".g#g.", ".ggg.", "....."]);
    const made = clearedBackground(soft.rgba, 5, 5, 0.12);
    assert.ok(made);
    const grey = made.rgba[(1 * 5 + 1) * 4 + 3] as number;
    assert.ok(grey > 0 && grey < 255, `${grey}`);
    assert.equal(made.rgba[(2 * 5 + 2) * 4 + 3], 255);
  });

  it("goes on through what is clear already, and clears nothing where nothing of the background is left", () => {
    const half = picture(["--...", "-###.", "....."]);
    const made = clearedBackground(half.rgba, 5, 3);
    assert.ok(made);
    assert.equal(made.share, 9 / 15);
    const done = clearedBackground(made.rgba, 5, 3);
    assert.equal(done, null);
    assert.equal(
      clearedBackground(picture(["#.#", "...", "#.#"]).rgba, 3, 3),
      null,
    );
  });
});

describe("the step that removes a background", () => {
  const PNG = "data:image/png;base64,iVBORw0KGgo=";
  const withPicture = (raster?: object) =>
    applyAll(createDocument({ width: 100, height: 100 }), [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "photo",
          kind: "image",
          name: "Muster",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 10,
          height: 10,
          src: "data:image/png;base64,old",
          ...(raster
            ? { raster, original: "data:image/png;base64,first" }
            : {}),
        },
      },
    ] as never).document;

  it("gives the picture its cleared pixels in one step, engraved again where it was engraved", () => {
    const plain = backgroundEdit(withPicture(), "photo", PNG, null);
    assert.deepEqual(plain, {
      label: "Remove the background of Muster",
      operations: [
        {
          type: "update-object",
          id: "photo",
          patch: { src: PNG, original: undefined, raster: undefined },
        },
      ],
    });
    const raster = { mode: "floyd-steinberg" };
    const engraved = backgroundEdit(
      withPicture(raster),
      "photo",
      PNG,
      "data:image/png;base64,dots",
    );
    assert.deepEqual(engraved?.operations[0], {
      type: "update-object",
      id: "photo",
      patch: {
        src: "data:image/png;base64,dots",
        original: PNG,
        raster,
      },
    });
    assert.equal(backgroundEdit(withPicture(), "layer-1", PNG, null), null);
  });
});

describe("a background removed in the window", () => {
  /** A CanvasKit that reads a picture of its own size, dark in the middle of white, or busy; and writes PNG. */
  function fakeKit(
    own: readonly [number, number],
    { decodes = true, busy = false, encodes = true, clear = false } = {},
  ) {
    const calls: string[] = [];
    class Paint {
      setAntiAlias() {}
      delete() {}
    }
    const kit = {
      Paint,
      Color4f: (r: number, g: number, b: number, a: number) =>
        `rgba(${r},${g},${b},${a})`,
      XYWHRect: (x: number, y: number, w: number, h: number) => [x, y, w, h],
      ColorType: { RGBA_8888: "rgba" },
      AlphaType: { Unpremul: "unpremul" },
      ColorSpace: { SRGB: "srgb" },
      MakeImageFromEncoded: () =>
        decodes
          ? { width: () => own[0], height: () => own[1], delete: () => {} }
          : null,
      MakeSurface: (width: number, height: number) => {
        calls.push(`surface ${width} ${height}`);
        return {
          getCanvas: () => ({
            clear: (color: string) => calls.push(`clear ${color}`),
            drawImageRect: () => {},
          }),
          makeImageSnapshot: () => ({
            readPixels: () => {
              const rgba = new Uint8Array(width * height * 4).fill(255);
              for (let y = 0; y < height; y += 1) {
                for (let x = 0; x < width; x += 1) {
                  const middle =
                    x > width / 4 &&
                    x < (3 * width) / 4 &&
                    y > height / 4 &&
                    y < (3 * height) / 4;
                  if (middle || (busy && (x + y) % 2 === 0)) {
                    rgba.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
                  } else if (clear) {
                    rgba[(y * width + x) * 4 + 3] = 0;
                  }
                }
              }
              return rgba;
            },
            delete: () => {},
          }),
          delete: () => {},
        };
      },
      MakeImage: (info: { width: number; height: number }) => {
        calls.push(`png ${info.width} ${info.height}`);
        return {
          encodeToBytes: () => (encodes ? new Uint8Array([1, 2, 3]) : null),
          delete: () => {},
        };
      },
    } as unknown as Kit;
    return { kit, calls };
  }
  const picture: Picture = {
    id: "photo",
    kind: "image",
    name: "Muster",
    transform: [1, 0, 0, 1, 0, 0],
    style: DEFAULT_STYLE,
    process: null,
    width: 20,
    height: 20,
    src: "data:image/png;base64,AAAA",
  };

  it("reads the picture at its own pixels on nothing, made larger where asked, and writes it as PNG", () => {
    const plain = fakeKit([8, 8]);
    const made = clearedPicture(plain.kit, picture, 0.12, 1);
    assert.ok(made);
    assert.equal(made.src, "data:image/png;base64,AQID");
    assert.ok(made.share > 0.5 && made.share < 1);
    assert.deepEqual(plain.calls, [
      "surface 8 8",
      "clear rgba(0,0,0,0)",
      "png 8 8",
    ]);
    const larger = fakeKit([8, 8]);
    clearedPicture(larger.kit, picture, 0.12, 3);
    assert.equal(larger.calls.at(-1), "png 24 24");
    // Not beyond 4 million pixels.
    const large = fakeKit([1500, 1000]);
    clearedPicture(large.kit, picture, 0.12, 4);
    assert.equal(large.calls.at(-1), "png 1500 1000");
  });

  it("cuts the subject out by ISNet's mask, as a silhouette where asked, or says it can't", () => {
    const mask = new Float32Array(CUTOUT_SIZE * CUTOUT_SIZE).fill(1);
    const cut = fakeKit([8, 8]);
    assert.deepEqual(subjectPicture(cut.kit, picture, mask, 2, false), {
      src: "data:image/png;base64,AQID",
    });
    assert.deepEqual(cut.calls.at(-1), "png 16 16");
    assert.ok(subjectPicture(fakeKit([8, 8]).kit, picture, mask, 1, true));
    // Nothing to read, nothing of the subject, or nothing written.
    for (const [kit, given] of [
      [fakeKit([8, 8], { decodes: false }).kit, mask],
      [fakeKit([8, 8]).kit, new Float32Array(CUTOUT_SIZE * CUTOUT_SIZE)],
      [fakeKit([8, 8], { encodes: false }).kit, mask],
    ] as const) {
      assert.equal(subjectPicture(kit, picture, given, 1, false), null);
    }
  });

  it("keeps a picture whose background is clear already, and makes its silhouette of its own pixels", () => {
    const clear = fakeKit([8, 8], { clear: true });
    assert.equal(keptPicture(clear.kit, picture, false), true);
    assert.deepEqual(
      keptPicture(fakeKit([8, 8], { clear: true }).kit, picture, true),
      {
        src: "data:image/png;base64,AQID",
      },
    );
    // Not clear, nothing to read, or nothing written.
    for (const kit of [
      fakeKit([8, 8]).kit,
      fakeKit([8, 8], { clear: true, decodes: false }).kit,
      fakeKit([8, 8], { clear: true, encodes: false }).kit,
    ]) {
      assert.equal(keptPicture(kit, picture, true), null);
    }
  });

  it("removes nothing where it can't read the picture or write it, or the edge is busy", () => {
    assert.equal(
      clearedPicture(fakeKit([8, 8], { decodes: false }).kit, picture, 0.12, 1),
      null,
    );
    assert.equal(
      clearedPicture(fakeKit([8, 8], { busy: true }).kit, picture, 0.12, 1),
      null,
    );
    assert.equal(
      clearedPicture(fakeKit([8, 8], { encodes: false }).kit, picture, 0.12, 1),
      null,
    );
  });
});

describe("removing a background from the menu and the chat", () => {
  it("offers the command on one picture, in German too", () => {
    const state = {
      selected: 1,
      canPaste: false,
      gridShown: true,
      snapping: true,
      picture: true,
    };
    const ids = contextMenu(state).flatMap((item) =>
      "separator" in item ? [] : [item.id],
    );
    assert.ok(ids.includes("remove-background"));
    assert.ok(
      contextMenu(state, "de").some(
        (item) =>
          !("separator" in item) && item.label === "Hintergrund entfernen",
      ),
    );
    assert.ok(
      !contextMenu({ ...state, picture: false })
        .flatMap((item) => ("separator" in item ? [] : [item.id]))
        .includes("remove-background"),
    );
    // The object under the right click, where it was on the picture.
    assert.ok(!ids.includes("cut-out-object"));
    const here = contextMenu({ ...state, pictureHere: true }, "de").flatMap(
      (item) => ("separator" in item ? [] : [item]),
    );
    assert.equal(
      here.find((item) => item.id === "cut-out-object")?.label,
      "Objekt hier freistellen",
    );
    assert.equal(
      stepLabel("Remove the background of Muster", "de"),
      "Hintergrund von Muster entfernen",
    );
  });

  it("asks the window with the tolerance and the factor, and says why it can't", async () => {
    const document = applyAll(createDocument({ width: 100, height: 100 }), [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "photo",
          kind: "image",
          name: "Muster",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 10,
          height: 10,
          src: "data:image/png;base64,old",
        },
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 1,
        object: {
          id: "line",
          kind: "path",
          name: "Probe",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          d: "M0 0 L10 0",
        },
      },
    ] as never).document;
    const asked: GeometryRequest[] = [];
    let answer: unknown = {
      label: "Remove the background of Muster",
      operations: [
        {
          type: "update-object",
          id: "photo",
          patch: { src: "data:image/png;base64,new" },
        },
      ],
    };
    const space: Workspace = {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
      geometry: async (request) => {
        asked.push(request);
        return answer as never;
      },
    };
    const tool = TOOLS.find((each) => each.name === "remove_background");
    assert.ok(tool);
    const call = (input: object) =>
      tool.run(space, input as never) as Promise<unknown>;
    assert.deepEqual(await call({ id: "Muster" }), {
      id: "photo",
      box: { x: 0, y: 0, width: 10, height: 10 },
    });
    await call({ id: "photo", tolerance: 0.3, upscale: 2, method: "subject" });
    assert.deepEqual(asked, [
      {
        kind: "background",
        ids: ["photo"],
        tolerance: 0.12,
        upscale: 1,
        method: "auto",
      },
      {
        kind: "background",
        ids: ["photo"],
        tolerance: 0.3,
        upscale: 2,
        method: "subject",
      },
    ]);
    assert.equal(
      (space.history.document.objects.photo as Picture).src,
      "data:image/png;base64,new",
    );
    await assert.rejects(
      call({ id: "line" }),
      /only a picture has a background/,
    );
    // Clear already, as SAM or ISNet left it: nothing changes, and no step.
    const steps = space.history.steps.length;
    answer = { label: "Remove the background of Muster", operations: [] };
    assert.deepEqual(await call({ id: "photo" }), {
      id: "photo",
      box: { x: 0, y: 0, width: 10, height: 10 },
    });
    assert.equal(space.history.steps.length, steps);
    answer = null;
    await assert.rejects(
      call({ id: "photo", method: "plain" }),
      /no plain background to remove: .*method subject has ISNet cut its subject out/,
    );
    await assert.rejects(call({ id: "photo" }), /couldn't be read/);
    // Why ISNet didn't come, in the window's words.
    answer = { unavailable: "ISNet didn't come: offline" };
    await assert.rejects(
      call({ id: "photo" }),
      /can't be computed: ISNet didn't come: offline/,
    );
  });
});
