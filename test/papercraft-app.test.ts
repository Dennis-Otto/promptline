import assert from "node:assert/strict";
import { rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inProcessThread, Nesting } from "../src/main/nesting.ts";
import {
  besideFiles,
  designModel,
  fileModel,
  freeTitle,
  fromCrystal,
  librariesOf,
  makePaper,
  PAPER_COLOR,
  type PaperHost,
  PIECE_PAUSE,
  PIECES_LONGEST,
  piecePause,
} from "../src/main/papercraft.ts";
import {
  besideFile,
  paperAskOf,
  paperIpc,
  paperParts,
  picturePixels,
} from "../src/main/papercraft-ipc.ts";
import { solidcraftHost } from "../src/main/solidcraft/build.ts";
import { bodyMesh } from "../src/main/solidcraft/mesh.ts";
import { inlineWork, type Work } from "../src/main/work/jobs.ts";
import {
  type Mesh as CrystalMesh,
  writeModel,
} from "../src/shared/crystal/mesh.ts";
import { bytesUrl, MESH_URL } from "../src/shared/crystal/model3d.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
} from "../src/shared/document/model.ts";
import type { NestLook } from "../src/shared/nest-look.ts";
import { objLibraries, tooMany } from "../src/shared/papercraft/formats.ts";
import { PAPER_NAMES } from "../src/shared/papercraft/paper.ts";
import { shapeMesh } from "../src/shared/papercraft/shapes.ts";
import { encodePng } from "../src/shared/png.ts";
import { refusalWords } from "../src/shared/refusal.ts";
import type { SolidModel } from "../src/shared/solid/model.ts";
import { fakeCodec, fakeLink } from "./solidcraft-fakes.ts";
import { tempFolder } from "./temp.ts";

/** A binary STL of a model's triangles. */
function stlOf(kind: "box" | "pyramid"): Uint8Array {
  const mesh = shapeMesh({ kind });
  const bytes = new Uint8Array(84 + 50 * mesh.triangles.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(80, mesh.triangles.length, true);
  mesh.triangles.forEach(({ corners }, at) => {
    corners.forEach((corner, index) => {
      (mesh.positions[corner] as readonly number[]).forEach((value, axis) => {
        view.setFloat32(84 + at * 50 + 12 + index * 12 + axis * 4, value, true);
      });
    });
  });
  return bytes;
}

/** A box of 10 mm as the crystal's readers give it. */
function crystalBox(): CrystalMesh {
  const box = shapeMesh({ kind: "box", width: 10, depth: 10, height: 10 });
  return {
    positions: Float32Array.from(box.positions.flat()),
    triangles: Uint32Array.from(
      box.triangles.flatMap(({ corners }) => corners),
    ),
  };
}

/** The step that adds a picture of the drawing, with a model of 3D where given. */
function pictureOf(id: string, name: string, model?: object) {
  return {
    type: "add-object",
    layer: "layer-1",
    index: 0,
    object: {
      id,
      kind: "image",
      name,
      transform: [1, 0, 0, 1, 0, 0],
      style: { fill: null, stroke: null, strokeWidth: 0 },
      process: null,
      width: 20,
      height: 20,
      src: `data:image/png;base64,${id}`,
      ...(model ? { model } : {}),
    },
  };
}

/** An OBJ of a box whose sides show a picture of the MTL beside it. */
function objOf(): string {
  const mesh = shapeMesh({ kind: "box" });
  return [
    "mtllib box.mtl",
    "mtllib missing.mtl",
    ...mesh.positions.map((point) => `v ${point.join(" ")}`),
    "vt 0 0",
    "vt 1 0",
    "vt 1 1",
    "usemtl wood",
    ...mesh.triangles.map(
      ({ corners }) =>
        `f ${corners.map((at, index) => `${at + 1}/${index + 1}`).join(" ")}`,
    ),
  ].join("\n");
}

const PNG = encodePng({
  width: 1,
  height: 1,
  rgba: new Uint8Array([200, 100, 50, 255]),
});

/** A host of papercraft on a drawing of its own, nesting in this process. */
function hostOf(extra: Partial<PaperHost> = {}): PaperHost & {
  history: History;
  shown: (NestLook | null)[];
  steps: string[];
} {
  const history = new History(createDocument());
  const shown: (NestLook | null)[] = [];
  const steps: string[] = [];
  return {
    history,
    shown,
    steps,
    commit: (label, operations) => {
      steps.push(label);
      history.commit({ label, author: { kind: "user" }, operations });
    },
    work: inlineWork,
    // Nested at once where the test doesn't watch the nesting itself.
    nesting: {
      run: async () => ({ kind: "done", result: null }),
    } as unknown as Nesting,
    show: (look) => shown.push(look),
    pause: 0,
    ...extra,
  } as PaperHost & {
    history: History;
    shown: (NestLook | null)[];
    steps: string[];
  };
}

function objectsOf(document: Document): DrawObject[] {
  return Object.values(document.objects);
}

/** A 3D view of two plates, put together or not. */
function viewOf(assembled: boolean, thickness = 3): SolidModel {
  const frame = (
    origin: [number, number, number],
    normal: [number, number, number],
  ) => ({
    origin,
    x: [1, 0, 0] as const,
    down: [0, -1, 0] as const,
    normal,
  });
  return {
    parts: [
      {
        id: "path-1",
        name: "Lid",
        outline: [
          [0, 0],
          [40, 0],
          [40, 30],
          [0, 30],
        ],
        frame: frame([0, 0, 20], [0, 0, 1]),
      },
      {
        id: "path-2",
        name: "Floor",
        outline: [
          [0, 0],
          [40, 0],
          [40, 30],
          [0, 30],
        ],
        frame: frame([0, 0, 0], [0, 0, 1]),
      },
    ],
    joints: [],
    thickness,
    thicknessKnown: true,
    assembled,
    min: [0, 0, 0],
    max: [40, 30, 20],
  } as unknown as SolidModel;
}

describe("the models of papercraft", () => {
  it("reads an STL, and an OBJ with its materials and pictures beside it", () => {
    const stl = fileModel("box.stl", stlOf("box"), () => null);
    assert.equal(stl.mesh.triangles.length, 12);
    const mtl = new TextEncoder().encode(
      "newmtl wood\nKd 1 0 0\nmap_Kd wood.png\n",
    );
    const beside = (pictures: Record<string, Uint8Array>) => (name: string) =>
      name === "box.mtl" ? mtl : (pictures[name] ?? null);
    const obj = new TextEncoder().encode(objOf());
    const png = fileModel("box.obj", obj, beside({ "wood.png": PNG }));
    assert.equal(png.pictures[0]?.width, 1);
    // A picture other than a PNG is left to the codec of the app.
    const jpeg = new Uint8Array([255, 216, 255]);
    assert.equal(
      fileModel("box.obj", obj, beside({ "wood.png": jpeg })).pictures[0],
      null,
    );
    assert.equal(fileModel("box.obj", obj, beside({})).pictures[0], null);
  });

  it("finds the files beside an OBJ that reading it takes, its pictures only where they are printed", () => {
    const text = (words: string) => new TextEncoder().encode(words);
    // The libraries that objLibraries finds, wherever their lines stand.
    for (const obj of [
      "mtllib a.mtl",
      "v 0 0 0\r\n  mtllib  Holz hell.mtl # mtllib no.mtl\r\nv 1 1 1\nmtllib b.mtl\n",
      "# mtllib no.mtl\nmtllib\nusemtl mtllib\nmtllib Größe.mtl",
      "v 0 0 0",
      "",
    ]) {
      assert.deepEqual(librariesOf(text(obj)), objLibraries(obj), obj);
    }
    // A view of a part of a larger buffer is read as that part alone.
    const whole = text("mtllib x.mtl\nmtllib y.mtl");
    assert.deepEqual(librariesOf(whole.subarray(13)), ["y.mtl"]);
    const files: Record<string, Uint8Array> = {
      "box.mtl": text(
        "newmtl wood\nmap_Kd wood.png\nnewmtl red\nKd 1 0 0\nnewmtl gone\nmap_Kd gone.png",
      ),
      "wood.png": PNG,
    };
    const beside = (name: string) => files[name] ?? null;
    const obj = text(objOf());
    assert.deepEqual(
      [...besideFiles("box.obj", obj, beside, true).keys()],
      ["box.mtl", "wood.png"],
    );
    assert.deepEqual(
      [...besideFiles("box.obj", obj, beside, false).keys()],
      ["box.mtl"],
    );
    assert.equal(besideFiles("box.stl", obj, beside, true).size, 0);
  });

  it("shows each piece alone for a moment, and many not for long in all", () => {
    assert.equal(piecePause(1), PIECE_PAUSE);
    assert.equal(piecePause(93), PIECES_LONGEST / 93);
    assert.equal(piecePause(93, 0), 0);
  });

  it("reads a PLY, a 3MF, an AMF and a GLB as the crystal reads them", () => {
    for (const format of ["ply", "3mf", "amf", "glb"] as const) {
      const read = fileModel(
        `box.${format}`,
        writeModel(crystalBox(), format),
        () => null,
      );
      assert.equal(read.mesh.triangles.length, 12, format);
      assert.equal(read.mesh.positions.length, 8, format);
      assert.deepEqual(read.pictures, []);
    }
    assert.throws(
      () => fileModel("box.glb", Uint8Array.of(1, 2, 3), () => null),
      DocumentError,
    );
  });

  it("takes a model of the crystal's readers with its triangles, not a cloud or one too large", () => {
    const box = fromCrystal(crystalBox());
    assert.deepEqual(box.positions[1], [10, 0, 0]);
    assert.deepEqual(box.triangles[0], { corners: [0, 3, 2] });
    assert.throws(
      () =>
        fromCrystal({
          positions: Float32Array.of(0, 0, 0),
          triangles: new Uint32Array(0),
        }),
      /cloud of points, which makes no paper/,
    );
    assert.throws(
      () =>
        fromCrystal({
          positions: new Float32Array(3),
          triangles: new Uint32Array(3 * 500_001),
        }),
      /holds 500001 triangles, more than the 500000/,
    );
    // An error of another kind than the reader's goes on as it is.
    assert.throws(
      () =>
        fileModel(
          "box.glb",
          new Proxy(new Uint8Array(0), {
            get: () => {
              throw new TypeError("broken bytes");
            },
          }),
          () => null,
        ),
      (error: Error) => error instanceof TypeError,
    );
  });

  it("refuses a file of another kind, or one that holds no model", () => {
    assert.throws(() => fileModel("box.png", PNG, () => null), DocumentError);
    assert.throws(
      () =>
        fileModel("box.stl", new TextEncoder().encode("solid x"), () => null),
      (error: Error) =>
        error instanceof DocumentError && /no triangles/.test(error.message),
    );
  });

  it("makes the 3D view a hull, or one part a plate", () => {
    const hull = designModel(viewOf(true));
    assert.equal(hull.positions.length, 16);
    // A wheel of 2,000 short lines counts by the few that its hull needs.
    const round = viewOf(true);
    const wheel = Array.from({ length: 2000 }, (_, at): [number, number] => {
      const angle = (at * Math.PI) / 1000;
      return [20 + 20 * Math.cos(angle), 20 + 20 * Math.sin(angle)];
    });
    const wheels = designModel({
      ...round,
      parts: round.parts.map((part) => ({ ...part, outline: wheel })),
    });
    assert.ok(wheels.positions.length < 800, `${wheels.positions.length}`);
    assert.equal(designModel(viewOf(false), "Lid").triangles.length, 12);
    assert.equal(designModel(viewOf(false), "path-2").triangles.length, 12);
    assert.throws(
      () => designModel(viewOf(false), "Wall"),
      /no part Wall: Lid, Floor/,
    );
    assert.throws(
      () => designModel({ ...viewOf(false), parts: [] }, "Wall"),
      /none/,
    );
    assert.throws(() => designModel(viewOf(false)), /place_parts/);
    assert.throws(
      () => designModel({ ...viewOf(true), parts: [] }),
      /place_parts/,
    );
    // Two plates in one plane, without thickness: no body.
    const flat = viewOf(true, 0);
    assert.throws(
      () =>
        designModel({
          ...flat,
          parts: flat.parts.map((part) => ({
            ...part,
            frame: { ...part.frame, origin: [0, 0, 0] },
          })),
        }),
      (error: Error) =>
        error instanceof DocumentError && /flat/.test(error.message),
    );
  });

  it("names the paper after what the drawing lacks", () => {
    const document = {
      ...createDocument(),
      groups: {
        a: { id: "a", name: "Ball piece 1" },
        b: { id: "b", name: "Box" },
      },
    } as Document;
    assert.equal(freeTitle(document, "Ball"), "Ball 2");
    assert.equal(freeTitle(document, "Box"), "Box 2");
    assert.equal(freeTitle(document, "Cone"), "Cone");
    assert.equal(freeTitle(createDocument(), "Box"), "Box");
  });
});

describe("the paper made as one step", () => {
  it("lays a low-poly ball onto the C1's mat, showing its pieces as they come", async () => {
    const host = hostOf({ nesting: new Nesting(() => inProcessThread(25, 0)) });
    const made = await makePaper(host, {
      source: { kind: "shape", shape: { kind: "ball", sides: 8, rings: 4 } },
      fit: true,
    });
    assert.ok(made);
    assert.equal(made.name, "Ball");
    assert.equal(made.machine, "c1");
    assert.equal(made.sheet, "mat");
    assert.equal(made.sheets, 1);
    assert.equal(made.report.pieces, 1);
    assert.equal(made.stopped, false);
    assert.deepEqual(host.steps, ["Add papercraft of Ball"]);
    const document = host.history.document;
    assert.deepEqual(document.artboard, {
      width: 304.8,
      height: 304.8,
      machine: "c1",
    });
    assert.deepEqual(
      document.layers.map((layer) => layer.process),
      ["none", "cut", "score", "engrave-vector"],
    );
    // The only piece stays whole: its outline, its folds and its numbers lie together.
    const places = new Set(
      Object.values(document.objects).map((object) =>
        JSON.stringify(object.transform),
      ),
    );
    assert.equal(Object.keys(document.objects).length, 3);
    // In the corner of the mat, just its margin of 3 mm in.
    assert.deepEqual([...places], ["[1,0,0,1,3,3]"]);
    assert.ok(host.shown.some((look) => look?.kind === "unfolding"));
    assert.equal(host.shown.at(-1), null);
    // Once more: the same sheet, the next name, and printed in colours.
    const again = await makePaper(host, {
      source: { kind: "shape", shape: { kind: "box" } },
      print: "colors",
      color: PAPER_COLOR,
      name: "Ball",
    });
    assert.equal(again?.name, "Ball 2");
    assert.equal(host.history.document.layers[0]?.process, "print-and-cut");
    // The window names the paper, its layers and its step in its language.
    const german = await makePaper(host, {
      source: { kind: "shape", shape: { kind: "box" } },
      name: "Quader",
      names: {
        ...PAPER_NAMES,
        outline: "Umriss",
        cutLayer: "Schneiden",
        step: "Papercraft von {name} hinzufügen",
      },
    });
    assert.equal(german?.name, "Quader");
    assert.equal(host.steps.at(-1), "Papercraft von Quader hinzufügen");
    assert.ok(
      Object.values(host.history.document.objects).some(
        (object) => object.name === "Quader Umriss",
      ),
    );
  });

  it("unfolds a file, SolidCraft's body and the 3D view", async () => {
    const files: Record<string, Uint8Array> = {
      "C:/models/box.stl": stlOf("box"),
      "C:/models/tower.obj": new TextEncoder().encode(objOf()),
    };
    const host = hostOf({
      file: {
        read: (file) => files[file] as Uint8Array,
        beside: () => null,
      },
      solidcraft: async (body) => {
        assert.equal(body, "Body1");
        return shapeMesh({ kind: "pyramid" });
      },
      model: () => viewOf(true),
      window: true,
    });
    const box = await makePaper(host, {
      source: { kind: "file", file: "C:/models/box.stl" },
      machine: "x1",
      folds: "perforate",
    });
    assert.equal(box?.name, "box");
    assert.equal(box?.sheet, "a4");
    assert.ok(
      host.shown.some(
        (look) => look !== null && "window" in look && look.window,
      ),
    );
    const tower = await makePaper(host, {
      source: { kind: "file", file: "C:/models/tower.obj" },
      machine: "o1",
      print: "picture",
    });
    assert.equal(tower?.pictureLost, true);
    assert.ok(tower?.notes.some((note) => /no picture/.test(note)));
    const body = await makePaper(host, {
      source: { kind: "solidcraft", body: "Body1" },
      tabs: false,
      numbers: false,
    });
    assert.equal(body?.name, "Body1");
    const design = await makePaper(host, { source: { kind: "design" } });
    assert.equal(design?.name, "Model");
    const lid = await makePaper(host, {
      source: { kind: "design", part: "Lid" },
      size: 50,
    });
    assert.equal(lid?.name, "Lid");
    assert.equal(Math.max(...(lid?.report.size ?? [])), 50);
  });

  it("has the thread read a file with its pictures, a JPEG by the codec of the app", async () => {
    const mtl = new TextEncoder().encode("newmtl wood\nmap_Kd wood.png\n");
    const jpeg = new Uint8Array([255, 216, 255]);
    const printed = async (
      picture: Uint8Array | null,
      extra: Partial<PaperHost> = {},
    ) => {
      const jobs: string[] = [];
      const host = hostOf({
        file: {
          read: () => new TextEncoder().encode(objOf()),
          beside: (_file, name) =>
            name === "box.mtl" ? mtl : name === "wood.png" ? picture : null,
        },
        work: {
          run: (job, input, progress) => {
            jobs.push(job);
            return inlineWork.run(job, input, progress);
          },
        },
        ...extra,
      });
      const made = await makePaper(host, {
        source: { kind: "file", file: "box.obj" },
        machine: "o1",
        print: "picture",
      });
      assert.deepEqual(jobs, ["unfoldFile"]);
      return {
        lost: made?.pictureLost,
        pictures: objectsOf(host.history.document).flatMap((object) =>
          object.kind === "image" ? [object.src] : [],
        ),
      };
    };
    const png = await printed(PNG);
    assert.equal(png.lost, false);
    assert.ok(png.pictures.length > 0);
    // The JPEG of the same pixels makes the same paper.
    const read: Uint8Array[] = [];
    const same = await printed(jpeg, {
      pixels: (bytes) => {
        read.push(bytes);
        return {
          width: 1,
          height: 1,
          rgba: new Uint8Array([200, 100, 50, 255]),
        };
      },
    });
    assert.deepEqual(read, [jpeg]);
    assert.deepEqual(same, png);
    // One that nothing reads, without a codec or with one, and one that isn't there.
    assert.equal((await printed(jpeg)).lost, true);
    assert.equal((await printed(jpeg, { pixels: () => null })).lost, true);
    assert.equal((await printed(null)).lost, true);
  });

  it("unfolds the model that a picture holds, or one that TripoSR makes of its subject first", async () => {
    const made: string[] = [];
    const host = hostOf({
      image3d: async (src) => {
        made.push(src);
        return writeModel(crystalBox(), "glb");
      },
    });
    host.history.commit({
      label: "Pictures",
      author: { kind: "user" },
      operations: [
        pictureOf("owl", "Owl", {
          src: bytesUrl(MESH_URL, writeModel(crystalBox(), "glb")),
        }),
        pictureOf("fox", "Fox"),
        pictureOf("pair", "Pair", { solid: { shape: "sphere", r: 5 } }),
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: {
            id: "line",
            kind: "path",
            name: "Line",
            transform: [1, 0, 0, 1, 0, 0],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: null,
            d: "M0 0 L10 0",
          },
        },
      ] as never,
    });
    const owl = await makePaper(host, {
      source: { kind: "picture", id: "owl" },
    });
    assert.equal(owl?.name, "Owl");
    assert.deepEqual(made, []);
    const fox = await makePaper(host, {
      source: { kind: "picture", id: "fox" },
    });
    assert.equal(fox?.name, "Fox");
    assert.deepEqual(made, ["data:image/png;base64,fox"]);
    assert.ok(
      fox?.notes.some((note) =>
        /TripoSR made the model of Fox here first/.test(note),
      ),
    );
    await assert.rejects(
      makePaper(host, { source: { kind: "picture", id: "pair" } }),
      /model of Pair is joined of several/,
    );
    await assert.rejects(
      makePaper(host, { source: { kind: "picture", id: "line" } }),
      /Line is no picture/,
    );
    await assert.rejects(
      makePaper(host, { source: { kind: "picture", id: "gone" } }),
      /gone is no picture/,
    );
    await assert.rejects(
      makePaper(hostOf({ history: host.history }), {
        source: { kind: "picture", id: "fox" },
      }),
      /makes no models of pictures/,
    );
  });

  it("names SolidCraft's only body as SolidCraft, and keeps a picture of a file", async () => {
    const mtl = new TextEncoder().encode("newmtl wood\nmap_Kd wood.png\n");
    const host = hostOf({
      file: {
        read: () => new TextEncoder().encode(objOf()),
        beside: (_file, name) =>
          name === "box.mtl" ? mtl : name === "wood.png" ? PNG : null,
      },
      solidcraft: async () => shapeMesh({ kind: "box" }),
    });
    const pictured = await makePaper(host, {
      source: { kind: "file", file: "box.obj" },
      print: "picture",
    });
    assert.equal(pictured?.pictureLost, false);
    assert.ok(
      objectsOf(host.history.document).some(
        (object) => object.kind === "image",
      ),
    );
    const only = await makePaper(host, { source: { kind: "solidcraft" } });
    assert.equal(only?.name, "SolidCraft");
  });

  it("refuses what it can't make", async () => {
    const host = hostOf();
    await assert.rejects(
      makePaper(host, {
        source: { kind: "shape", shape: { kind: "box" } },
        machine: "x1",
        sheet: "mat",
      }),
      /mat is the C1/,
    );
    await assert.rejects(
      makePaper(host, {
        source: { kind: "shape", shape: { kind: "box", width: 0 } },
      }),
      (error: Error) =>
        error instanceof DocumentError && /width/.test(error.message),
    );
    await assert.rejects(
      makePaper(host, { source: { kind: "file", file: "a.stl" } }),
      /reads no files/,
    );
    await assert.rejects(
      makePaper(host, { source: { kind: "solidcraft" } }),
      /no SolidCraft/,
    );
    await assert.rejects(
      makePaper(host, { source: { kind: "design" } }),
      /no 3D view/,
    );
    await assert.rejects(
      makePaper(host, {
        source: { kind: "shape", shape: { kind: "box" } },
        size: 2000,
      }),
      (error: Error) =>
        error instanceof DocumentError && /doesn't fit/.test(error.message),
    );
    assert.deepEqual(host.steps, []);
  });

  it("tells what the user should know of the model", async () => {
    const work: Work = {
      run: async (job, input) => {
        const made = (await inlineWork.run(job, input)) as Awaited<
          ReturnType<typeof inlineWork.run<"unfold">>
        >;
        return {
          ...made,
          report: { ...made.report, simplified: 10, open: 3, crowded: 2 },
        } as never;
      },
    };
    const host = hostOf({ work });
    const made = await makePaper(host, {
      source: { kind: "shape", shape: { kind: "box" } },
      print: "picture",
    });
    assert.equal(made?.notes.length, 4);
    assert.equal(made?.pictureLost, true);
  });

  it("makes nothing where the drawing changes meanwhile, and leaves the pieces in a row where the nesting stops", async () => {
    const host = hostOf();
    const changing = hostOf({
      show: (look) => {
        if (look?.kind === "unfolding") {
          changing.history.commit({
            label: "Other",
            author: { kind: "user" },
            operations: [
              { type: "set-artboard", artboard: { width: 100, height: 100 } },
            ],
          });
        }
      },
    });
    assert.equal(
      await makePaper(changing, {
        source: { kind: "shape", shape: { kind: "box" } },
        size: 200,
      }),
      null,
    );
    const late = hostOf({
      nesting: {
        run: async () => {
          late.history.commit({
            label: "Other",
            author: { kind: "user" },
            operations: [
              { type: "set-artboard", artboard: { width: 100, height: 100 } },
            ],
          });
          return { kind: "cancelled" };
        },
      } as unknown as Nesting,
    });
    assert.equal(
      await makePaper(late, {
        source: { kind: "shape", shape: { kind: "box" } },
      }),
      null,
    );
    // A drawing without plates left for all the pieces: none lies across the others.
    const full = hostOf({
      nesting: {
        run: async () => ({
          kind: "done",
          result: { left: 1, placed: [], operations: [], plates: 50 },
        }),
      } as unknown as Nesting,
    });
    await assert.rejects(
      makePaper(full, { source: { kind: "shape", shape: { kind: "box" } } }),
      (error: Error) => {
        assert.ok(error instanceof DocumentError);
        assert.match(
          error.message,
          /takes more sheets than this drawing has room for: 1 of its \d+ pieces found none/,
        );
        return true;
      },
    );
    assert.deepEqual(full.steps, []);
    assert.equal(full.shown.at(-1), null);
    const stopped = hostOf({
      nesting: {
        run: async () => ({ kind: "cancelled" }),
      } as unknown as Nesting,
    });
    const row = await makePaper(stopped, {
      source: { kind: "shape", shape: { kind: "box" } },
    });
    assert.equal(row?.stopped, true);
    assert.equal(row?.sheets, 1);
    assert.ok(row?.notes.some((note) => /stopped/.test(note)));
    const empty = hostOf();
    assert.equal(
      (
        await makePaper(empty, {
          source: { kind: "shape", shape: { kind: "box" } },
        })
      )?.sheets,
      1,
    );
    // Paper nested after the sheets that the drawing fills: its own sheets, from the first.
    const after = hostOf({ nesting: laterSheets });
    const later = await makePaper(after, {
      source: { kind: "shape", shape: { kind: "box" } },
    });
    assert.equal(later?.sheets, 2);
    assert.equal(later?.plate, 1);
    assert.ok(later?.notes.some((note) => /from sheet 2 on/.test(note)));
    // Shown with the pause it waits unless given.
    const paused = hostOf({ pause: undefined });
    const start = Date.now();
    await makePaper(paused, {
      source: { kind: "shape", shape: { kind: "box" } },
    });
    assert.ok(Date.now() - start >= 100);
    assert.equal(host.steps.length, 0);
  });
});

describe("papercraft as the app wires it", () => {
  it("reads pictures with Electron's codec, its blue and red swapped", () => {
    assert.equal(picturePixels(undefined)(PNG), null);
    const image = (empty: boolean, bitmap?: Buffer) => ({
      createFromBuffer: () => ({
        isEmpty: () => empty,
        getSize: () => ({ width: 1, height: 1 }),
        ...(bitmap ? { toBitmap: () => bitmap } : {}),
      }),
    });
    assert.equal(
      picturePixels(image(true, Buffer.from([1, 2, 3, 4])))(PNG),
      null,
    );
    assert.equal(picturePixels(image(false))(PNG), null);
    assert.deepEqual(
      [
        ...(picturePixels(image(false, Buffer.from([1, 2, 3, 4])))(PNG)?.rgba ??
          []),
      ],
      [3, 2, 1, 4],
    );
  });

  it("lends SolidCraft where it has the meshes, and the drawing's 3D view", async () => {
    const history = { document: createDocument() };
    const materials = { list: () => [] };
    const none = paperParts({ history, materials });
    assert.equal(none.solidcraft, undefined);
    assert.equal(none.model().parts.length, 0);
    assert.equal(none.pixels(PNG), null);
    assert.equal(
      paperParts({ solid: {}, history, materials }).solidcraft,
      undefined,
    );
    const solid = {
      box: shapeMesh({ kind: "box" }),
      async mesh(body: string | undefined) {
        assert.equal(body, "B");
        return this.box;
      },
    };
    const lent = paperParts({ solid, history, materials });
    assert.equal((await lent.solidcraft?.("B"))?.triangles.length, 12);
  });

  it("reads a file beside another only in its folder", () => {
    const asked: string[] = [];
    const read = (file: string) => {
      asked.push(file);
      if (file.endsWith("missing.mtl")) {
        throw new Error("ENOENT");
      }
      return new Uint8Array([1]);
    };
    assert.deepEqual(
      besideFile(read, "/m/box.obj", "../../secret/box.mtl"),
      new Uint8Array([1]),
    );
    assert.equal(asked[0], path.join("/m", "box.mtl"));
    assert.equal(besideFile(read, "/m/box.obj", "missing.mtl"), null);
  });

  it("checks the window's ask", () => {
    assert.deepEqual(
      paperAskOf(
        { source: { kind: "shape", shape: { kind: "box", width: 20 } } },
        null,
      ),
      {
        source: { kind: "shape", shape: { kind: "box", width: 20 } },
      },
    );
    assert.equal(paperAskOf(undefined, null), "That is no model to unfold.");
    assert.equal(
      paperAskOf({ source: { kind: "shape" } }, null),
      "That is no shape.",
    );
    assert.equal(
      paperAskOf(
        { source: { kind: "shape", shape: { kind: "box", width: "20" } } },
        null,
      ),
      "That is no shape.",
    );
    assert.equal(
      paperAskOf({ source: { kind: "file" } }, null),
      "Choose a file of STL or OBJ first.",
    );
    assert.deepEqual(paperAskOf({ source: { kind: "file" } }, "C:/a.stl"), {
      source: { kind: "file", file: "C:/a.stl" },
    });
    assert.deepEqual(
      paperAskOf({ source: { kind: "solidcraft", body: "B" } }, null),
      {
        source: { kind: "solidcraft", body: "B" },
      },
    );
    assert.equal(
      paperAskOf({ source: { kind: "solidcraft", body: " " } }, null),
      "That is no model to unfold.",
    );
    assert.deepEqual(paperAskOf({ source: { kind: "design" } }, null), {
      source: { kind: "design", part: undefined },
    });
    assert.equal(
      paperAskOf({ source: { kind: "design", part: 3 } }, null),
      "That is no model to unfold.",
    );
    const full = {
      source: { kind: "design", part: "Lid" },
      machine: "o1",
      sheet: "a3",
      folds: "score",
      print: "colors",
      color: "#AABBCC",
      tabs: false,
      numbers: true,
      fit: false,
      size: 120,
      faces: 200,
      name: "Lid",
      names: PAPER_NAMES,
    };
    assert.deepEqual(paperAskOf(full, null), {
      ...full,
      source: { kind: "design", part: "Lid" },
    });
    for (const [key, value] of [
      ["machine", "x2"],
      ["sheet", "a5"],
      ["folds", "cut"],
      ["print", "all"],
      ["color", "red"],
      ["tabs", "yes"],
      ["numbers", 1],
      ["fit", null],
      ["size", 1],
      ["faces", 2.5],
      ["name", "x".repeat(201)],
      ["names", null],
      ["names", { ...PAPER_NAMES, step: 3 }],
    ] as const) {
      assert.equal(
        paperAskOf({ ...full, [key]: value }, null),
        `The ${key} is wrong.`,
      );
    }
  });

  it("chooses a file in the window and makes the paper of the sheet as one step of the user", async () => {
    const handlers = new Map<
      string,
      (event: { sender: unknown }, ...args: unknown[]) => unknown
    >();
    const history = new History(createDocument());
    const changed: Document[] = [];
    const answers = [
      { canceled: true, filePaths: [] },
      { canceled: false, filePaths: [] },
      { canceled: false, filePaths: ["C:/models/box.obj"] },
    ];
    const windows: unknown[] = [];
    const folder = tempFolder("papercraft-");
    try {
      const file = path.join(folder, "pyramid.stl");
      writeFileSync(file, stlOf("pyramid"));
      paperIpc({
        ipcMain: {
          handle: (channel, listener) => handlers.set(channel, listener),
        },
        dialog: {
          showOpenDialog: async (...args: unknown[]) => {
            windows.push(args.length);
            return answers.shift() ?? { canceled: false, filePaths: [file] };
          },
        },
        BrowserWindow: { fromWebContents: (sender: never) => sender },
        history,
        changed: (document) => changed.push(document),
        work: inlineWork,
        nesting: new Nesting(() => inProcessThread(25, 0)),
        show: () => {},
        parts: {
          model: () => viewOf(true),
          pixels: () => null,
        },
        read: (name) =>
          name === "C:/models/box.obj"
            ? new TextEncoder().encode(objOf())
            : new Uint8Array(),
        pause: 0,
      });
      const choose = handlers.get("papercraft-file");
      const make = handlers.get("papercraft");
      assert.deepEqual(
        await make?.({ sender: null }, { source: { kind: "file" } }),
        {
          refused: "Choose a file of STL or OBJ first.",
        },
      );
      assert.equal(await choose?.({ sender: null }), null);
      assert.equal(await choose?.({ sender: {} }), null);
      assert.deepEqual(await choose?.({ sender: {} }), { name: "box.obj" });
      assert.deepEqual(windows, [1, 2, 2]);
      const made = (await make?.(
        { sender: null },
        { source: { kind: "file" } },
      )) as {
        made: { name: string };
      };
      assert.equal(made.made.name, "box");
      assert.equal(changed.length, 1);
      assert.equal(history.document, changed[0]);
      // The file on the disk, read as the app reads it.
      const disk = (await import("../src/main/papercraft-ipc.ts")).paperIpc;
      const local = new Map<
        string,
        (event: { sender: unknown }, ...args: unknown[]) => unknown
      >();
      disk({
        ipcMain: {
          handle: (channel, listener) => local.set(channel, listener),
        },
        dialog: {
          showOpenDialog: async () => ({ canceled: false, filePaths: [file] }),
        },
        BrowserWindow: { fromWebContents: () => null },
        history,
        changed: () => {},
        work: inlineWork,
        nesting: new Nesting(() => inProcessThread(25, 0)),
        show: () => {},
        parts: { model: () => viewOf(true), pixels: () => null },
        pause: 0,
      });
      await local.get("papercraft-file")?.({ sender: null });
      const pyramid = (await local.get("papercraft")?.(
        { sender: null },
        { source: { kind: "file" } },
      )) as {
        made: { name: string };
      };
      assert.equal(pyramid.made.name, "pyramid");
      assert.deepEqual(
        await local.get("papercraft")?.(
          { sender: null },
          { source: { kind: "solidcraft" } },
        ),
        { refused: "This client has no SolidCraft." },
      );
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it("tells the window in its language why no paper came, and the agent in its own words", async () => {
    const files: Record<string, string> = {
      "flat.obj": "v 0 0 0\nv 9 0 0\nv 0 9 0\nv 9 9 0\nf 1 2 3\nf 2 4 3\n",
      "empty.stl": "solid nothing",
      "broken.obj": "v 0 0 0\nf 1 2 3\n",
      "cloud.ply":
        "ply\nformat ascii 1.0\nelement vertex 1\nproperty float x\nproperty float y\nproperty float z\nend_header\n1 2 3\n",
      "odd.ply": "ply",
    };
    let file = "";
    const handlers = new Map<
      string,
      (event: { sender: unknown }, ...args: unknown[]) => unknown
    >();
    paperIpc({
      ipcMain: {
        handle: (channel, listener) => handlers.set(channel, listener),
      },
      dialog: {
        showOpenDialog: async () => ({ canceled: false, filePaths: [file] }),
      },
      BrowserWindow: { fromWebContents: () => null },
      history: new History(createDocument()),
      changed: () => {},
      work: inlineWork,
      nesting: new Nesting(() => inProcessThread(25, 0)),
      show: () => {},
      parts: { model: () => viewOf(false), pixels: () => null },
      read: (name) => new TextEncoder().encode(files[name]),
      pause: 0,
      locale: () => "de",
    });
    const refused = async (ask: object) => {
      const answer = await handlers.get("papercraft")?.({ sender: null }, ask);
      return (answer as { refused: string }).refused;
    };
    const ofFile = async (name: string) => {
      file = name;
      await handlers.get("papercraft-file")?.({ sender: null });
      return refused({ source: { kind: "file" } });
    };
    assert.match(await ofFile("flat.obj"), /^Das Modell hat zu wenige Flächen/);
    assert.match(await ofFile("empty.stl"), /^Die Datei enthält keine Flächen/);
    assert.match(await ofFile("broken.obj"), /^Die Datei ist beschädigt/);
    assert.match(await ofFile("cloud.ply"), /^Es ist eine Punktwolke/);
    assert.match(await ofFile("odd.ply"), /^Promptline kann die Datei nicht/);
    assert.match(
      await refused({
        source: { kind: "shape", shape: { kind: "box" } },
        size: 2000,
      }),
      /^Eine Fläche des Modells ist größer als der Bogen: .*„So groß wie der Bogen“/,
    );
    assert.match(
      await refused({ source: { kind: "design", part: "Deckel" } }),
      /^Die Zeichnung hat kein Teil „Deckel“/,
    );
    assert.match(
      await refused({ source: { kind: "design" } }),
      /^Die Teile sind noch nicht zusammengesetzt: .*„In 3D zusammensetzen“/,
    );
    assert.deepEqual(
      [tooMany(600_000).message, refusalWords(tooMany(600_000), "de")],
      [
        "The file holds 600000 triangles, more than the 500000 that papercraft reads.",
        "Das Modell hat 600000 Dreiecke, mehr als die 500000, die Promptline auffaltet: Vereinfache es in dem Programm, aus dem es kommt.",
      ],
    );
  });

  it("makes nothing where the drawing changed meanwhile", async () => {
    const handlers = new Map<
      string,
      (event: { sender: unknown }, ...args: unknown[]) => unknown
    >();
    const history = new History(createDocument());
    paperIpc({
      ipcMain: {
        handle: (channel, listener) => handlers.set(channel, listener),
      },
      dialog: {
        showOpenDialog: async () => ({ canceled: true, filePaths: [] }),
      },
      BrowserWindow: { fromWebContents: () => null },
      history,
      changed: () => {},
      work: inlineWork,
      nesting: new Nesting(() => inProcessThread(25, 0)),
      show: (look) => {
        if (look?.kind === "unfolding") {
          history.commit({
            label: "Other",
            author: { kind: "user" },
            operations: [
              { type: "set-artboard", artboard: { width: 100, height: 100 } },
            ],
          });
        }
      },
      parts: { model: () => viewOf(true), pixels: () => null },
      pause: 0,
    });
    assert.equal(
      await handlers.get("papercraft")?.(
        { sender: null },
        { source: { kind: "shape", shape: { kind: "box" } } },
      ),
      null,
    );
  });
});

describe("a body of SolidCraft as a model", () => {
  it("takes the only body, or the one named, and drops triangles of points it lacks", async () => {
    const box = shapeMesh({ kind: "box" });
    const fake = fakeLink({
      "inspect.measure": () => ({ bodies: [{ name: "Body1" }, { name: 3 }] }),
      "model.mesh": () => ({
        positions: box.positions,
        triangles: [
          ...box.triangles.map((triangle) => triangle.corners),
          [0, 1, 99],
          [0, 1.5, 2],
        ],
      }),
    });
    const mesh = await bodyMesh(fake.link, undefined);
    assert.equal(mesh.triangles.length, 12);
    assert.deepEqual(fake.asked.at(-1), {
      tool: "model.mesh",
      args: { body: "Body1" },
    });
    const host = solidcraftHost(fake.link, "C:/designs", {
      write: () => {},
      read: () => new Uint8Array(),
      codec: fakeCodec,
    });
    assert.equal((await host.mesh?.("Body1"))?.triangles.length, 12);
  });

  it("refuses a design without bodies, of several unnamed, or without a model", async () => {
    await assert.rejects(
      bodyMesh(fakeLink({ "inspect.measure": () => ({}) }).link, undefined),
      /has no body/,
    );
    await assert.rejects(bodyMesh(fakeLink().link, undefined), /has no body/);
    const two = fakeLink({
      "inspect.measure": () => ({ bodies: [{ name: "A" }, { name: "B" }] }),
    });
    await assert.rejects(
      bodyMesh(two.link, undefined),
      /Name one body of SolidCraft's open design: A, B/,
    );
    await assert.rejects(bodyMesh(two.link, "C"), /Name one body/);
    await assert.rejects(bodyMesh(two.link, "A"), /no model of the body A/);
    const wrong = fakeLink({
      "inspect.measure": () => ({ bodies: [{ name: "A" }] }),
      "model.mesh": () => ({ positions: [[0, 0]], triangles: [] }),
    });
    await assert.rejects(bodyMesh(wrong.link, "A"), /no model/);
    const loose = fakeLink({
      "inspect.measure": () => ({ bodies: [{ name: "A" }] }),
      "model.mesh": () => ({
        positions: [[0, 0, Number.NaN]],
        triangles: "none",
      }),
    });
    await assert.rejects(bodyMesh(loose.link, "A"), /no model/);
  });
});

/** A nesting that lays the paper onto the second and third sheets, after the drawing's first. */
const laterSheets = {
  run: async () => ({
    kind: "done",
    result: {
      operations: [],
      plates: 3,
      placed: [2, 1, 1].map((plate, at) => ({
        id: `part-${at}`,
        plate,
        x: 0,
        y: 0,
        degrees: 0,
      })),
      left: 0,
      turned: 0,
      remnant: null,
      rest: null,
    },
  }),
} as unknown as Nesting;

describe("unfold_model, the tool of the chat", () => {
  const quick = {
    run: async () => ({ kind: "done", result: null }),
  } as unknown as Nesting;
  const spaceOf = (more: Partial<Workspace> = {}) => {
    const looks: string[] = [];
    const space: Workspace = {
      history: new History(createDocument()),
      client: "Test agent",
      changed: () => {},
      nesting: quick,
      progress: (look) => looks.push(look ? look.kind : "none"),
      ...more,
    };
    const tool = TOOLS.find((each) => each.name === "unfold_model");
    assert.ok(tool);
    const call = (args: Record<string, unknown>) =>
      tool.run(space, args as never) as Promise<{
        name: string;
        report: { size: readonly number[] };
      }>;
    return { space, call, looks };
  };

  it("unfolds a picture by its name, its model made here by TripoSR, and says why where no model comes", async () => {
    const asked: [string, string][] = [];
    const { space, call } = spaceOf({
      image3d: async (src, method) => {
        asked.push([src, method]);
        return writeModel(crystalBox(), "glb");
      },
    });
    space.history.commit({
      label: "A photo",
      author: { kind: "user" },
      operations: [pictureOf("fox", "Fox")] as never,
    });
    const made = await call({ picture: "Fox", size: 60 });
    assert.equal(made.name, "Fox");
    assert.deepEqual(asked, [["data:image/png;base64,fox", "local"]]);
    assert.equal(Math.max(...made.report.size), 60);
    const without = spaceOf();
    without.space.history.commit({
      label: "A photo",
      author: { kind: "user" },
      operations: [pictureOf("fox", "Fox")] as never,
    });
    await assert.rejects(
      without.call({ picture: "fox" }),
      /This client makes no models of pictures/,
    );
    await assert.rejects(
      without.call({ picture: "fox", shape: "box" }),
      /a shape, a file, a picture, solidcraft or design/,
    );
  });

  it("unfolds a shape of the numbers given, as a step of the agent shown as it comes", async () => {
    const { space, call, looks } = spaceOf();
    const made = await call({
      shape: "box",
      width: 40,
      depth: undefined,
      size: undefined,
    });
    assert.equal(made.name, "Box");
    assert.deepEqual(made.report.size, [40, 40, 30]);
    assert.equal(space.history.steps.at(-1)?.label, "Add papercraft of Box");
    assert.ok(looks.includes("unfolding"));
    // Without a window to show it, and with the work thread given.
    const { call: bare } = spaceOf({ progress: undefined, work: inlineWork });
    assert.equal((await bare({ shape: "pyramid" })).name, "Pyramid");
  });

  it("unfolds a file sent with the chat, SolidCraft's body and the 3D view", async () => {
    const mtl = new TextEncoder().encode("newmtl wood\nKd 0 1 0\n");
    const { call } = spaceOf({
      attachment: (file) => {
        if (file.endsWith("box.mtl")) {
          return mtl;
        }
        if (file.endsWith("tower.obj")) {
          return new TextEncoder().encode(objOf());
        }
        throw new Error("Not sent with the chat.");
      },
      papercraft: {
        solidcraft: async () => shapeMesh({ kind: "cone" }),
        model: () => viewOf(true),
        pixels: () => null,
      },
    });
    assert.equal(
      (await call({ file: "C:/chat/tower.obj", print: "colors" })).name,
      "tower",
    );
    assert.equal((await call({ solidcraft: true, body: "Cone" })).name, "Cone");
    // While SolidCraft builds, its body would wait behind the build: refused at once.
    const busy = spaceOf({
      papercraft: {
        solidcraft: async () => shapeMesh({ kind: "cone" }),
        model: () => viewOf(true),
        pixels: () => null,
      },
      solidcraft: {
        build: async () => {
          throw new Error("no build");
        },
        view: async () => {
          throw new Error("no view");
        },
        readBack: async () => {
          throw new Error("no read");
        },
        busy: () => ({
          kind: "build",
          started: Date.now(),
          done: 3,
          total: 40,
          part: "Lid",
          stage: null,
        }),
      },
    });
    await assert.rejects(
      busy.call({ solidcraft: true }),
      /SolidCraft is still busy with something else \(for \d+ s: the build built 3 of 40 parts, the last Lid\)/,
    );
    // The 3D view of the drawing itself, which has no parts.
    await assert.rejects(call({ design: true }), /place_parts/);
  });

  it("refuses no model or two, a file without the chat's files, and a drawing changed meanwhile", async () => {
    const { call, space } = spaceOf();
    await assert.rejects(call({}), /Give one model/);
    await assert.rejects(
      call({ shape: "box", design: true }),
      /Give one model/,
    );
    await assert.rejects(call({ file: "a.stl" }), /reads no files/);
    await assert.rejects(call({ solidcraft: true }), /no SolidCraft/);
    const changing = spaceOf({
      nesting: {
        run: async () => {
          changing.space.history.commit({
            label: "Other",
            author: { kind: "user" },
            operations: [
              { type: "set-artboard", artboard: { width: 100, height: 100 } },
            ],
          });
          return { kind: "cancelled" };
        },
      } as unknown as Nesting,
    });
    await assert.rejects(
      changing.call({ shape: "box" }),
      /changed while the model unfolded/,
    );
    assert.equal(space.history.steps.length, 0);
  });

  it("shows the sheet where the paper lies after those the drawing fills", async () => {
    const shown: number[] = [];
    const { call } = spaceOf({
      nesting: laterSheets,
      showPlate: (at) => shown.push(at),
    });
    const made = (await call({ shape: "box" })) as unknown as {
      plate: number;
      sheets: number;
    };
    assert.equal(made.plate, 1);
    assert.equal(made.sheets, 2);
    assert.deepEqual(shown, [1]);
  });
});
