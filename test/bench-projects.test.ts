// The large projects of the performance benchmark (test/bench/projects.ts): each a
// project that the app opens as it opens a user's, its pictures at 500 pixels per
// inch, its parts clean for the check, its printed plates framed by alignment marks,
// the same for the same size each time.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { crc32 } from "node:zlib";
import { checkReport } from "../src/main/work/jobs.ts";
import { unpackProjectFile } from "../src/shared/document/file.ts";
import { pictureSize } from "../src/shared/document/image.ts";
import { MACHINES } from "../src/shared/document/machines.ts";
import { ppiStale } from "../src/shared/document/ppi.ts";
import { srcPixels } from "../src/shared/document/sharpness.ts";
import { staleCovers } from "../src/shared/document/step-prints.ts";
import {
  BENCH_SHAPES,
  BENCH_SIZES,
  type BenchSize,
  benchChat,
  benchDocument,
  benchPictures,
  benchProject,
  letterBoxes,
  type MadePicture,
  markedPicture,
  partPath,
  pictureBytes,
  pictureLooks,
  pictureSpecs,
  randomOf,
} from "./bench/projects.ts";

/** The head of a PNG of a size alone, as the check reads its pixels from it. */
function header(width: number, height: number, alpha = true): string {
  const head = new Uint8Array(33);
  head.set([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48,
    0x44, 0x52,
  ]);
  const view = new DataView(head.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  head[24] = 8;
  head[25] = alpha ? 6 : 2;
  return `data:image/png;base64,${Buffer.from(head).toString("base64")}`;
}

/** The start of a JPEG of a size, as a camera writes it: JFIF, then the frame. */
function jpegHeader(width: number, height: number): string {
  const head = Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0,
    1, 0, 0, 0xff, 0xc0, 0, 17, 8, 0, 0, 0, 0, 3,
  ]);
  head.writeUInt16BE(height, 25);
  head.writeUInt16BE(width, 27);
  return `data:image/jpeg;base64,${head.toString("base64")}`;
}

/** The pixels of a picture as the check reads them from its header. */
function pictureOf(url: string): [number, number] | null {
  const size = srcPixels(url, pictureSize);
  return size && [size.width, size.height];
}

/** Pictures of a size as heads of their pixels alone, as the unit tests can make them. */
function madeOf(size: BenchSize): MadePicture[] {
  return benchPictures(
    size,
    pictureLooks().map((look) => ({
      src: header(look.width, look.height, look.alpha),
      unscaled: header(look.unscaledWidth, look.unscaledHeight, look.alpha),
    })),
  );
}

describe("the projects of the benchmark", () => {
  it("grow from S to XL, XL twice L", () => {
    assert.deepEqual(BENCH_SIZES, ["S", "M", "L", "XL"]);
    for (const [smaller, larger] of [
      ["S", "M"],
      ["M", "L"],
      ["L", "XL"],
    ] as const) {
      assert.ok(BENCH_SHAPES[smaller].pictures < BENCH_SHAPES[larger].pictures);
      assert.ok(BENCH_SHAPES[smaller].paths < BENCH_SHAPES[larger].paths);
    }
    assert.equal(BENCH_SHAPES.XL.pictures, 2 * BENCH_SHAPES.L.pictures);
    assert.equal(BENCH_SHAPES.XL.paths, 2 * BENCH_SHAPES.L.paths);
    assert.equal(BENCH_SHAPES.XL.plates, 2 * BENCH_SHAPES.L.plates);
    assert.equal(BENCH_SHAPES.L.pictures, 45);
    assert.equal(BENCH_SHAPES.L.paths, 10_000);
    assert.equal(BENCH_SHAPES.L.chat, 2_000);
  });

  it("open as a user's project does, the same each time", () => {
    const made = madeOf("S");
    const bytes = benchProject("S", made);
    assert.deepEqual(benchProject("S", made), bytes);
    const { document, chat } = unpackProjectFile(bytes);
    // Every object as it was made, in the order of its layer, and one plate as none.
    const made1 = benchDocument("S", made);
    assert.deepEqual(document.objects, made1.objects);
    assert.deepEqual(document.layers, made1.layers);
    assert.deepEqual(document.groups, made1.groups);
    const shape = BENCH_SHAPES.S;
    const kinds = Object.values(document.objects).map((each) => each.kind);
    assert.equal(kinds.filter((kind) => kind === "image").length, 5);
    assert.equal(kinds.filter((kind) => kind === "path").length, shape.paths);
    assert.equal(kinds.filter((kind) => kind === "text").length, shape.texts);
    assert.equal(chat.entries.length, shape.chat);
    assert.equal(chat.session, "bench-session");
  });

  it("keep every picture at 500 pixels per inch, with the picture it came as", () => {
    for (const size of ["S", "M"] as const) {
      const document = benchDocument(size, madeOf(size));
      assert.deepEqual(
        ppiStale(document, (src) => srcPixels(src, pictureSize)),
        [],
      );
      const pictures = Object.values(document.objects).filter(
        (each) => each.kind === "image",
      );
      assert.ok(pictures.every((each) => each.unscaled !== undefined));
      assert.equal(
        pictureBytes(document),
        pictures.reduce(
          (all, each) => all + each.src.length + (each.unscaled?.length ?? 0),
          0,
        ),
      );
    }
    // A picture that keeps the one it was engraved from counts it too.
    const document = benchDocument("S", madeOf("S"));
    const picture = document.objects["picture-1"];
    assert.equal(picture?.kind, "image");
    const engraved = {
      ...document,
      objects: {
        ...document.objects,
        "picture-1": { ...picture, original: "data:," },
      },
    } as typeof document;
    assert.equal(pictureBytes(engraved), pictureBytes(document) + 6);
  });

  it("print the last plates on the O1 in passes, framed by alignment marks", () => {
    const document = benchDocument("M", madeOf("M"));
    assert.equal(document.plates, BENCH_SHAPES.M.plates);
    assert.deepEqual(document.plateMachines, ["", "", "", "o1"]);
    const marks = Object.values(document.groups ?? {}).filter(
      (group) => group.marks,
    );
    assert.equal(marks.length, BENCH_SHAPES.M.printed);
    const printed = Object.values(document.objects).filter(
      (each) => each.kind === "image" && each.passes,
    );
    assert.ok(printed.length > 0);
    // What each mask covers is measured already, as the app keeps it.
    assert.deepEqual(staleCovers(document), []);
    // The plates of the X1 alone have no machines of their own.
    assert.equal(benchDocument("S", madeOf("S")).plateMachines, undefined);
  });

  it("are clean for the check: no part too close, no web too thin", () => {
    for (const size of ["S", "M"] as const) {
      const report = checkReport(benchDocument(size, madeOf(size)), MACHINES);
      assert.deepEqual(report.findings, []);
    }
  });

  it("give each text an outline, a box for each letter", () => {
    assert.equal(
      letterBoxes("A b", 4),
      "M0 -2.8h1.76v2.8h-1.76Z M4.4 -2.8h1.76v2.8h-1.76Z",
    );
  });

  it("keep the drawing's pictures in the chat, as many as the size says", () => {
    const made = madeOf("M");
    const kept = benchChat("M", made).entries.filter(
      (entry) =>
        entry.type === "picture" &&
        made.some((picture) => picture.unscaled === entry.src),
    );
    assert.equal(kept.length, BENCH_SHAPES.M.chatPictures);
  });

  it("draw four looks, each picture one of them with bytes of its own", () => {
    const looks = pictureLooks();
    assert.deepEqual(
      looks.map((look) => [look.width, look.height, look.alpha]),
      [
        [1378, 984, false],
        [886, 1280, false],
        [1181, 1181, false],
        [1083, 1083, true],
      ],
    );
    assert.deepEqual(
      looks.map((look) => Math.max(look.unscaledWidth, look.unscaledHeight)),
      [1024, 1024, 1024, 1024],
    );
    const specs = pictureSpecs("M");
    assert.deepEqual(
      specs.slice(0, 9).map((spec) => [spec.id, spec.look, spec.plate]),
      [
        ["picture-1", 0, 0],
        ["picture-2", 1, 1],
        ["picture-3", 2, 2],
        ["picture-4", 3, 3],
        ["picture-5", 1, 0],
        ["picture-6", 2, 1],
        ["picture-7", 3, 2],
        ["picture-8", 0, 3],
        ["picture-9", 2, 0],
      ],
    );
    // The printed plate, the last, has every look.
    assert.deepEqual(
      new Set(
        specs.filter((spec) => spec.plate === 3).map((spec) => spec.look),
      ),
      new Set([0, 1, 2, 3]),
    );
    const made = madeOf("M");
    assert.equal(new Set(made.map((each) => each.src)).size, made.length);
    assert.equal(
      new Set(made.map((each) => each.src.slice(-32))).size,
      made.length,
    );
    // A PNG gets a chunk of text whose sum is right after its header and before its
    // end, and still says its size.
    const end = Buffer.from([
      0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
    ]);
    const head = Buffer.from(header(40, 30).split(",")[1] ?? "", "base64");
    const png = Buffer.from(
      markedPicture(
        `data:image/png;base64,${Buffer.concat([head, end]).toString("base64")}`,
        "picture-4",
      ).split(",")[1] ?? "",
      "base64",
    );
    const chunk = 4 + 12 + 15 + 4;
    assert.equal(png.length, 33 + 2 * chunk + 12);
    for (const at of [33, 33 + chunk]) {
      assert.equal(png.readUInt32BE(at), 8 + 15);
      assert.equal(
        png.subarray(at + 4, at + 15).toString("latin1"),
        "tEXtComment",
      );
      assert.equal(
        png.subarray(at + 16, at + 31).toString("latin1"),
        "Bench picture-4",
      );
      assert.equal(
        png.readUInt32BE(at + 31),
        crc32(png.subarray(at + 4, at + 31)),
      );
    }
    assert.deepEqual(png.subarray(-12), end);
    assert.deepEqual(
      pictureOf(`data:image/png;base64,${png.toString("base64")}`),
      [40, 30],
    );
    // A JPEG gets its comment after JFIF and its name after its end, and still says
    // its size; one without JFIF gets the comment after its start.
    const marked = markedPicture(jpegHeader(300, 200), "x");
    const bytes = Buffer.from(marked.split(",")[1] ?? "", "base64");
    assert.deepEqual([...bytes.subarray(20, 24)], [0xff, 0xfe, 0, 9]);
    assert.equal(bytes.subarray(24, 31).toString("latin1"), "Bench x");
    assert.equal(bytes.subarray(-7).toString("latin1"), "Bench x");
    assert.deepEqual(pictureOf(marked), [300, 200]);
    const bare = Buffer.concat([
      Buffer.from([0xff, 0xd8]),
      Buffer.from(jpegHeader(300, 200).split(",")[1] ?? "", "base64").subarray(
        20,
      ),
    ]);
    const plain = markedPicture(
      `data:image/jpeg;base64,${bare.toString("base64")}`,
      "y",
    );
    const read = Buffer.from(plain.split(",")[1] ?? "", "base64");
    assert.deepEqual([...read.subarray(0, 4)], [0xff, 0xd8, 0xff, 0xfe]);
    assert.deepEqual(pictureOf(plain), [300, 200]);
  });

  it("refuse pictures of another count", () => {
    assert.throws(
      () => benchDocument("S", madeOf("S").slice(1)),
      /Size S has 5 pictures, not 4/,
    );
  });

  it("draw parts with teeth and holes from numbers alone", () => {
    const one = randomOf(5);
    const other = randomOf(5);
    assert.deepEqual([one(), one(), one()], [other(), other(), other()]);
    const random = randomOf(11);
    const wide = partPath(random, 40, 30);
    assert.match(wide, /^M1\.5 0 L/);
    assert.equal(wide.match(/Z/g)?.length, 2);
    // A part too small for a hole has its outline alone, and one tooth at its top and
    // one at its bottom, each of four lines, with a line along each of its four sides.
    const small = partPath(randomOf(3), 6, 5);
    assert.equal(small.match(/Z/g)?.length, 1);
    assert.equal(small.match(/L/g)?.length, 4 + 4 + 4);
  });
});
