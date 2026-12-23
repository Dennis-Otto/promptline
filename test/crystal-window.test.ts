import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import type { ElectronApi } from "../src/main/app/host.ts";
import {
  crystalRun,
  crystalShown,
  exportCrystal,
  MOST_SHOWN,
  thinned,
} from "../src/main/crystal-window.ts";
import { inlineWork, type Work } from "../src/main/work/jobs.ts";
import { crystalArtboard } from "../src/shared/document/crystal.ts";
import {
  type Artboard,
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { encodePng, type Pixels } from "../src/shared/png.ts";
import { tempFolder } from "./temp.ts";

/** A small block, its points far apart, so that the engine is quick. */
const BLOCK = crystalArtboard(30, 30, {
  depth: 30,
  margin: 2,
  pitch: 0.5,
  layer: 0.5,
});

/** 2 × 2 white pixels, and their PNG as a data URL. */
const WHITE: Pixels = {
  width: 2,
  height: 2,
  rgba: new Uint8Array(16).fill(255),
};
const WHITE_URL = `data:image/png;base64,${Buffer.from(encodePng(WHITE)).toString("base64")}`;

/** A JPEG as a data URL, which only Electron's codec reads. */
const JPEG_URL = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==";

/** A square filled black, 10 mm on its side, 400 points of the block flat in its middle. */
const SQUARE: DrawObject = {
  id: "rect-1",
  kind: "rect",
  name: "Square",
  transform: [1, 0, 0, 1, 10, 10],
  style: { fill: "#000000", stroke: null, strokeWidth: 0 },
  process: null,
  width: 10,
  height: 10,
  cornerRadius: 0,
};

/** A picture of 8 mm on its side, its corner at x and y. */
function picture(id: string, src: string, x: number, y: number): DrawObject {
  return {
    id,
    kind: "image",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
    width: 8,
    height: 8,
    src,
  };
}

/** A document of the artboard with objects on its first layer, which engraves. */
function documentOf(
  objects: readonly DrawObject[] = [],
  artboard: Artboard = BLOCK,
): Document {
  const operations: Operation[] = [
    {
      type: "update-layer",
      id: "layer-1",
      patch: { process: "engrave-raster" },
    },
    ...objects.map(
      (object, index): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index,
        object,
      }),
    ),
  ];
  return applyAll(createDocument(artboard), operations).document;
}

/** A work that runs the jobs here and notes each by its name. */
function notedWork(): { work: Work; asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    work: {
      run: (job, input, progress) => {
        asked.push(job);
        return inlineWork.run(job, input, progress);
      },
    },
  };
}

/** A fake of Electron's dialog that saves where the user chose, or cancels. */
function electronOf(answer: { canceled: boolean; filePath?: string }) {
  const asked: { defaultPath: string; filters: unknown }[] = [];
  const electron = {
    dialog: {
      showSaveDialog: async (options: {
        defaultPath: string;
        filters: unknown;
      }) => {
        asked.push(options);
        return answer;
      },
    },
  } as unknown as Pick<ElectronApi, "dialog">;
  return { electron, asked };
}

describe("thinned", () => {
  it("keeps every step-th point of those counted, the first among them", () => {
    const points = Float32Array.from(
      Array.from({ length: 6 }, (_, at) => [at, at + 0.5, at + 0.25]).flat(),
    );
    assert.deepEqual(
      [...thinned(points, 5, 2)],
      [0, 0.5, 0.25, 2, 2.5, 2.25, 4, 4.5, 4.25],
    );
    assert.deepEqual([...thinned(points, 2, 1)], [0, 0.5, 0.25, 1, 1.5, 1.25]);
    assert.equal(thinned(points, 0, 3).length, 0);
  });
});

describe("crystalRun", () => {
  it("reads each picture once, a PNG by Promptline's codec, and leaves out one that it can't read", async () => {
    const document = documentOf([
      picture("image-1", WHITE_URL, 4, 4),
      picture("image-2", WHITE_URL, 16, 16),
      picture("image-3", JPEG_URL, 4, 16),
    ]);
    const made = await crystalRun(document, 0, undefined, undefined, {});
    // Each picture of 8 mm, its points 0.5 mm apart, all of its white.
    assert.equal(made.count, 512);
    assert.deepEqual(
      made.pieces.map((piece) => [piece.id, piece.count]),
      [
        ["image-2", 256],
        ["image-1", 256],
      ],
    );
    assert.deepEqual(made.pictures, []);
    assert.equal(made.ply, undefined);
    assert.equal(made.mesh, undefined);
    assert.equal(made.points, undefined);
    // A decoder without a source of its own, as a test's, gives the pixels themselves.
    const read: string[] = [];
    const decode = (src: string) => {
      read.push(src);
      return src === WHITE_URL ? WHITE : null;
    };
    const { work, asked } = notedWork();
    const again = await crystalRun(document, 0, work, decode, {
      points: true,
    });
    // Once each, from the top of the layer down.
    assert.deepEqual(read, [JPEG_URL, WHITE_URL]);
    assert.deepEqual(asked, ["crystal"]);
    assert.equal(again.count, 512);
    assert.equal(again.points?.length, 512 * 3);
  });
});

describe("crystalShown", () => {
  it("is null where the artboard is no crystal", async () => {
    assert.equal(
      await crystalShown(
        documentOf([SQUARE], { width: 210, height: 297 }),
        0,
        undefined,
        undefined,
      ),
      null,
    );
  });

  it("gives the window the block and every point of the plate", async () => {
    const shown = await crystalShown(
      documentOf([SQUARE]),
      0,
      undefined,
      undefined,
    );
    assert.ok(shown);
    assert.deepEqual(shown.block, {
      width: 30,
      height: 30,
      depth: 30,
      shape: "block",
      margin: 2,
      pitch: 0.5,
      layer: 0.5,
    });
    assert.equal(shown.count, 400);
    assert.equal(shown.shown, 400);
    assert.equal(shown.points.length, 1200);
    assert.equal(shown.outside, 0);
    assert.equal(shown.full, false);
    assert.ok(shown.box);
    assert.ok(shown.box.z[0] >= 14.5 && shown.box.z[1] <= 15.5);
    assert.equal(MOST_SHOWN, 2_000_000);
  });

  it("shows an even share of more points than the most, and the heart of a heart", async () => {
    const heart = crystalArtboard(30, 30, {
      shape: "heart",
      depth: 30,
      margin: 2,
      pitch: 0.5,
      layer: 0.5,
    });
    const document = documentOf([SQUARE], heart);
    const all = await crystalRun(document, 0, undefined, undefined, {
      points: true,
    });
    const shown = await crystalShown(document, 0, undefined, undefined, 150);
    assert.ok(shown);
    assert.equal(shown.block.shape, "heart");
    assert.equal(shown.count, all.count);
    // Every third of them, so that no more than 150 show.
    const step = Math.ceil(all.count / 150);
    assert.equal(step, 3);
    assert.equal(shown.shown, Math.ceil(all.count / 3));
    assert.deepEqual(
      shown.points,
      thinned(all.points as Float32Array, all.count, 3),
    );
  });
});

describe("exportCrystal", () => {
  const square = () => documentOf([SQUARE]);

  it("asks nothing where the artboard is no crystal", async () => {
    const { electron, asked } = electronOf({ canceled: true });
    assert.equal(
      await exportCrystal(electron, createDocument(), 0, undefined, undefined),
      null,
    );
    assert.deepEqual(asked, []);
  });

  it("asks where to save a PLY of the name, offering every format, and saves nothing where the user cancels", async () => {
    const file = path.join(tempFolder("promptline-crystal-"), "Gift.ply");
    const cancelled = electronOf({ canceled: true, filePath: file });
    assert.equal(
      await exportCrystal(
        cancelled.electron,
        square(),
        0,
        undefined,
        undefined,
        "Gift",
      ),
      null,
    );
    assert.deepEqual(cancelled.asked, [
      {
        defaultPath: "Gift.ply",
        filters: [
          { name: "STL", extensions: ["stl"] },
          { name: "OBJ", extensions: ["obj"] },
          { name: "PLY", extensions: ["ply"] },
          { name: "3MF", extensions: ["3mf"] },
          { name: "AMF", extensions: ["amf"] },
          { name: "GLB", extensions: ["glb"] },
        ],
      },
    ]);
    const unnamed = electronOf({ canceled: false });
    assert.equal(
      await exportCrystal(unnamed.electron, square(), 0, undefined, undefined),
      null,
    );
    assert.equal(unnamed.asked[0]?.defaultPath, "Crystal.ply");
    assert.equal(existsSync(file), false);
  });

  it("saves the points as a PLY in text where the user chose", async () => {
    const file = path.join(tempFolder("promptline-crystal-"), "Gift.ply");
    const { electron } = electronOf({ canceled: false, filePath: file });
    const { work, asked } = notedWork();
    assert.equal(
      await exportCrystal(electron, square(), 0, work, undefined),
      "Gift.ply",
    );
    const text = readFileSync(file, "latin1");
    assert.match(text, /^ply\nformat ascii 1\.0\n/);
    assert.match(text, /element vertex 400\n/);
    assert.deepEqual(asked, ["crystal"]);
  });

  it("saves a mesh of the bodies in the format of the extension chosen", async () => {
    const folder = tempFolder("promptline-crystal-");
    const saved = async (name: string) => {
      const file = path.join(folder, name);
      const { electron } = electronOf({ canceled: false, filePath: file });
      assert.equal(
        await exportCrystal(electron, square(), 0, undefined, undefined),
        name,
      );
      return readFileSync(file);
    };
    // A binary STL: 84 bytes of its head and 50 of each triangle.
    const stl = await saved("Gift.STL");
    assert.equal(stl.length, 84 + stl.readUInt32LE(80) * 50);
    assert.ok(stl.readUInt32LE(80) > 0);
    assert.match(stl.toString("latin1"), /^Promptline crystal, mm/);
    assert.match(
      (await saved("Gift.obj")).toString("latin1"),
      /^# Promptline, in mm\no Promptline\nv /,
    );
    assert.equal((await saved("Gift.glb")).toString("latin1", 0, 4), "glTF");
  });

  it("saves a file of another extension as a PLY beside its name", async () => {
    const folder = tempFolder("promptline-crystal-");
    const { electron } = electronOf({
      canceled: false,
      filePath: path.join(folder, "Gift.txt"),
    });
    assert.equal(
      await exportCrystal(electron, square(), 0, undefined, undefined),
      "Gift.txt.ply",
    );
    assert.match(
      readFileSync(path.join(folder, "Gift.txt.ply"), "latin1"),
      /^ply\nformat ascii 1\.0\n/,
    );
    assert.equal(existsSync(path.join(folder, "Gift.txt")), false);
  });

  it("throws where nothing in the crystal makes points, and saves nothing", async () => {
    const folder = tempFolder("promptline-crystal-");
    for (const name of ["Empty.ply", "Empty.stl"]) {
      const file = path.join(folder, name);
      const { electron } = electronOf({ canceled: false, filePath: file });
      await assert.rejects(
        exportCrystal(electron, documentOf(), 0, undefined, undefined),
        /^Error: nothing in the crystal makes points yet$/,
      );
      assert.equal(existsSync(file), false);
    }
  });
});
