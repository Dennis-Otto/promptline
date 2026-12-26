import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { type Dialogs, Project } from "../src/main/project.ts";
import {
  documentDxf,
  dxfName,
  linesBytes,
  outlinesToMake,
  polylines,
  STEP,
  withoutPixels,
} from "../src/shared/document/dxf.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { movedBy, plateLeft } from "../src/shared/document/plates.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { documentXs } from "../src/shared/document/xs.ts";
import { KEPT_BYTES } from "../src/shared/kept.ts";
import { tempFolder } from "./temp.ts";

const welcome = welcomeDocument();
const object = (id: string) => welcome.objects[id] as DrawObject;

describe("the export of DXF", () => {
  it("turns each kind of shape into polylines in its own coordinates", () => {
    const sharp = { ...object("frame"), cornerRadius: 0 } as DrawObject;
    assert.deepEqual(polylines(sharp), [
      {
        points: [
          [0, 0],
          [260, 0],
          [260, 160],
          [0, 160],
        ],
        closed: true,
      },
    ]);
    const round = polylines(object("frame"))?.[0];
    assert.equal(round?.closed, true);
    assert.ok((round?.points.length ?? 0) > 16);
    const circle = polylines(object("circle"))?.[0];
    // An arc of short lines, each at most a quarter of a mm or so.
    assert.ok(
      (circle?.points.length ?? 0) >= Math.ceil((40 * 2 * Math.PI) / STEP),
    );
    assert.deepEqual(circle?.points[0], [40, 0]);
    const star = polylines(object("star"))?.[0];
    assert.equal(star?.points.length, 10);
    assert.equal(star?.closed, true);
    // Curves of a text in short lines; an open path stays open.
    assert.ok((polylines(object("title"))?.length ?? 0) > 5);
    const open = {
      ...object("star"),
      d: "M0 0 C 10 0 10 10 20 10",
    } as DrawObject;
    const line = polylines(open)?.[0];
    assert.equal(line?.closed, false);
    assert.deepEqual(line?.points.at(-1), [20, 10]);
    assert.equal(polylines({ ...object("star"), d: "M" } as DrawObject), null);
    // An object keeps its outline, a path that isn't one too.
    const broken = { ...object("star"), d: "M" } as DrawObject;
    assert.equal(polylines(broken), null);
    assert.equal(polylines(broken), null);
    assert.equal(polylines(open), polylines(open));
  });

  it("writes R12 in mm, a layer for each visible one, colours by process, y upward", () => {
    const { dxf, skipped } = documentDxf(welcome);
    assert.deepEqual(skipped, []);
    assert.match(
      dxf,
      /^0\nSECTION\n2\nHEADER\n9\n\$ACADVER\n1\nAC1009\n9\n\$INSUNITS\n70\n4\n/,
    );
    assert.match(dxf, /0\nLAYER\n2\nCut\n70\n0\n62\n1\n6\nCONTINUOUS/);
    assert.match(dxf, /0\nLAYER\n2\nEngrave\n70\n0\n62\n5\n/);
    // The top left corner of the frame, 20 mm from the left and from the top of 200.
    assert.match(dxf, /0\nVERTEX\n8\nCut\n10\n\d+(\.\d+)?\n20\n180\n/);
    assert.ok(dxf.endsWith("0\nEOF\n"));
    assert.equal(dxfName("Gravur & Schnitt"), "Gravur_Schnitt");
    assert.equal(dxfName("!!!"), "_");
    assert.equal(dxfName(""), "Layer");
  });

  it("writes a text made larger in lines as short as any other, for xTool Studio too", () => {
    // A circle of 80 mm, as a text of 4 mm scaled by 20 on the canvas.
    const [r, k] = [2, 2 * 0.5522847498];
    const circle = `M${r} 0 C${r} ${k} ${k} ${r} 0 ${r} C${-k} ${r} ${-r} ${k} ${-r} 0 C${-r} ${-k} ${-k} ${-r} 0 ${-r} C${k} ${-r} ${r} ${-k} ${r} 0 Z`;
    const drawn = applyAll(createDocument(), [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "o",
          kind: "text",
          name: "O",
          transform: [20, 0, 0, 20, 50, 50],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: "cut",
          text: "o",
          fontFamily: "Inter",
          fontSize: 4,
          d: circle,
        },
      },
    ]).document;
    const [outline] = outlinesToMake(drawn.objects.o as DrawObject) ?? [];
    const points = (outline?.points ?? []).map(([x, y]) => [x * 20, y * 20]);
    const lengths = points.map(([x = 0, y = 0], at) => {
      const [nx = 0, ny = 0] = points[(at + 1) % points.length] ?? [];
      return Math.hypot(nx - x, ny - y);
    });
    assert.ok(Math.max(...lengths) < 0.3, `${Math.max(...lengths)}`);
    assert.equal(
      documentDxf(drawn).dxf.split("\nVERTEX\n").length - 1,
      points.length,
    );
    const file = documentXs(drawn, "O", 0, () => "id").bytes;
    assert.ok(file.length > 0);
  });

  it("names two layers of one name apart, leaves hidden ones and pictures out", () => {
    const document = applyAll(welcome, [
      { type: "update-layer", id: "engrave", patch: { name: "Cut" } },
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: {
          id: "photo",
          kind: "image",
          name: "Photo",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 10,
          height: 10,
          src: "data:image/png;base64,iVBORw0KGgo=",
        },
      },
    ]).document;
    const { dxf, skipped } = documentDxf(document);
    assert.match(dxf, /2\nCut_2\n/);
    // Nor by capitals alone, which the programs that read DXF don't tell apart.
    const capitals = applyAll(welcome, [
      { type: "update-layer", id: "engrave", patch: { name: "CUT" } },
    ]).document;
    assert.match(documentDxf(capitals).dxf, /2\nCUT_2\n|2\nCut_2\n/);
    assert.deepEqual(skipped, ["Photo"]);
    // Without the pixels of its pictures, its fonts and its photo, as the thread gets
    // it, the drawing makes the same DXF.
    const heavy = {
      ...document,
      objects: {
        ...document.objects,
        photo: {
          ...(document.objects.photo as DrawObject),
          original: "data:image/png;base64,iVBORw0KGgoA",
          unscaled: "data:image/png;base64,iVBORw0KGgoB",
        } as DrawObject,
      },
      fonts: { Serif: { family: "Serif", data: "AAAA" } },
      bed: { photo: { src: "data:image/jpeg;base64,/9j/" } },
      styleReference: { src: "data:image/png;base64,iVBORw0KGgoC" },
    } as unknown as typeof document;
    const lean = withoutPixels(heavy);
    assert.deepEqual(documentDxf(lean), documentDxf(heavy));
    assert.ok(!JSON.stringify(lean).includes("base64"));
    assert.ok(!JSON.stringify(lean).includes("AAAA"));
    const shape = Object.keys(heavy.objects).find((id) => id !== "photo");
    assert.ok(shape);
    assert.equal(lean.objects[shape], heavy.objects[shape]);
    assert.equal(withoutPixels(welcome).bed, undefined);
    // An id such as "__proto__" stays an object of its own, never the prototype.
    const objects = { ...welcome.objects };
    Object.defineProperty(objects, "__proto__", {
      value: object("frame"),
      writable: true,
      enumerable: true,
      configurable: true,
    });
    const odd = withoutPixels({ ...welcome, objects });
    assert.ok(Object.hasOwn(odd.objects, "__proto__"));
    assert.equal(Object.getPrototypeOf(odd.objects), Object.prototype);
    assert.deepEqual(Object.keys(odd.objects), Object.keys(objects));
    const hidden = applyAll(welcome, [
      { type: "update-layer", id: "engrave", patch: { visible: false } },
    ]).document;
    assert.ok(!documentDxf(hidden).dxf.includes("Engrave"));
  });

  it("goes to a file whose name ends in .dxf, from the menu File", async () => {
    const folder = tempFolder("promptline-dxf-");
    const asked: string[] = [];
    const dialogs = {
      exportTo: async () => path.join(folder, "Plate.dxf"),
      withoutValues: async () => true,
      warned: async (message: string) => {
        asked.push(message);
      },
      failed: async () => {},
    } as unknown as Dialogs;
    const project = new Project(
      new History(welcome),
      dialogs,
      "0.1.0",
      () => {},
    );
    assert.equal(await project.export(), true);
    assert.match(
      readFileSync(path.join(folder, "Plate.dxf"), "utf8"),
      /AC1009/,
    );
    assert.deepEqual(asked, []);
    // A picture stays out of DXF, which the export says.
    const pictured = applyAll(welcome, [
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: {
          id: "photo",
          kind: "image",
          name: "Photo",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 10,
          height: 10,
          src: "data:image/png;base64,iVBORw0KGgo=",
        },
      },
    ]).document;
    const withPhoto = new Project(
      new History(pictured),
      dialogs,
      "0.1.0",
      () => {},
    );
    assert.equal(await withPhoto.export(), true);
    assert.match(asked.at(-1) ?? "", /Plate\.dxf lacks 1/);
  });

  it("takes the plate that the window shows, alone, of a drawing of several plates", async () => {
    const folder = tempFolder("promptline-plates-");
    let file = "";
    const dialogs = {
      exportTo: async () => file,
      withoutValues: async () => true,
      warned: async () => {},
      failed: async () => {},
    } as unknown as Dialogs;
    const moved = Object.keys(welcome.objects)[0] as string;
    // Two plates, the second holding one object of the welcome.
    const drawing = applyAll(welcome, [
      { type: "set-plates", plates: 2 },
      ...movedBy(welcome, [moved], plateLeft(welcome, 1), 0),
    ]).document;
    const project = new Project(
      new History(drawing),
      dialogs,
      "0.1.0",
      () => {},
    );
    const exported = async (name: string) => {
      file = path.join(folder, name);
      assert.equal(await project.export(), true);
      return readFileSync(file, "utf8");
    };
    const first = await exported("First.svg");
    // The objects that the first plate's file holds, its layers aside.
    const ids = [...first.matchAll(/ id="([^"]+)"/g)]
      .map((match) => match[1] as string)
      .filter((id) => id in welcome.objects);
    assert.ok(ids.length > 0);
    assert.ok(!ids.includes(moved));
    project.plate = 1;
    const second = await exported("Second.svg");
    assert.match(second, new RegExp(` id="${moved}"`));
    for (const id of ids) {
      assert.doesNotMatch(second, new RegExp(` id="${id}"`));
    }
  });
});

describe("the outlines that are kept", () => {
  /** The outlines of a path of its data, as each copy of it that a thread gets asks. */
  const linesOf = (d: string) =>
    polylines({
      id: "p",
      kind: "path",
      name: "p",
      transform: [1, 0, 0, 1, 0, 0],
      style: DEFAULT_STYLE,
      process: null,
      d,
    });

  it("hold a drawing of twice the objects of the largest known, each read once", () => {
    // As many paths as the largest project of the benchmark has, of twice its points.
    const data = Array.from(
      { length: 19_000 },
      (_, at) => `M${at} 0 C ${at} 7 ${at + 3} 7 ${at + 3} 0 Z`,
    );
    const lines = data.map(linesOf);
    const points = lines.reduce(
      (sum, each) => sum + (each?.[0]?.points.length ?? 0),
      0,
    );
    assert.ok(points > 1_000_000, `${points}`);
    assert.ok(linesBytes(lines.flatMap((each) => each ?? [])) < KEPT_BYTES);
    // The very same lists again, from the first to the last.
    assert.ok(data.every((d, at) => linesOf(d) === lines[at]));
  });

  it("let go of the outlines of steps long past", () => {
    // 300 long curves, of 256 points each.
    const path = (step: number) =>
      `M0 ${step} ${`C 0 100 100 100 100 ${step} `.repeat(300)}`;
    const first = linesOf(path(0));
    assert.equal(linesOf(path(0)), first);
    // Each of these takes some 4 MB of the 128 that are kept.
    for (let step = 1; step <= 40; step += 1) {
      linesOf(path(step));
    }
    assert.notEqual(linesOf(path(0)), first);
    assert.deepEqual(linesOf(path(0)), first);
    assert.equal(linesBytes(null), 0);
  });
});
