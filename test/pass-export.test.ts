import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { strFromU8, unzipSync } from "fflate";
import {
  alignedToScan,
  PASS_PICTURES_AT_ONCE,
  passPrints,
  pictureDecoder,
  printsInPasses,
} from "../src/main/print-passes.ts";
import { Project } from "../src/main/project.ts";
import { inlineWork, type Work } from "../src/main/work/jobs.ts";
import { SIDE_THREADS } from "../src/main/work/thread.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type Picture,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  newPass,
  type PrintPasses,
  presetPasses,
} from "../src/shared/document/print-passes.ts";
import type { DeviceStep } from "../src/shared/document/steps.ts";
import { decodePng, type Pixels } from "../src/shared/png.ts";
import {
  boardScan,
  nightPicture,
  pngData,
  printOnScan,
} from "./pass-fixtures.ts";
import { tempFolder } from "./temp.ts";

const NIGHT = nightPicture().src;

function photo(passes?: PrintPasses, more: Partial<Picture> = {}): Picture {
  return {
    id: "night",
    kind: "image",
    name: "Night",
    transform: [1, 0, 0, 1, 50, 60],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
    width: 40,
    height: 20,
    src: NIGHT,
    ...(passes ? { passes } : {}),
    ...more,
  };
}

/** A drawing of the O1 that prints, with the picture, a box and more pictures. */
function onO1(objects: readonly Picture[], machine = "o1"): Document {
  return applyAll(createDocument({ width: 330, height: 420, machine }), [
    {
      type: "update-layer",
      id: "layer-1",
      patch: { process: "print-and-cut" },
    },
    ...objects.map((object, index) => ({
      type: "add-object" as const,
      layer: "layer-1",
      index,
      object,
    })),
    {
      type: "add-object",
      layer: "layer-1",
      index: objects.length,
      object: {
        id: "box",
        kind: "rect",
        name: "Box",
        transform: [1, 0, 0, 1, 5, 5],
        style: { fill: "#ff0000", stroke: null, strokeWidth: 0.1 },
        process: null,
        width: 10,
        height: 10,
        cornerRadius: 0,
      },
    },
  ]).document;
}

/** The files of a project of xTool Studio. */
function unpacked(bytes: Uint8Array) {
  const files = unzipSync(bytes);
  const json = (name: string) =>
    JSON.parse(strFromU8(files[name] as Uint8Array));
  const project = json("project.json");
  return {
    displays: json(`canvases/${project.activeCanvasId}/displays-0.json`)
      .displays as {
      name: string;
      base64?: string;
      customData: { processingType?: string };
    }[],
    profiles: Object.values(json("profiles.json").profiles) as {
      processingType: string;
      values: Record<string, unknown>;
    }[],
  };
}

describe("the pictures of the print passes", () => {
  it("read a PNG here, and the rest by Electron's codec, its blue and red swapped back", () => {
    const decode = pictureDecoder();
    assert.equal(decode(NIGHT)?.width, 40);
    assert.equal(decode("data:image/jpeg;base64,AAAA"), null);
    const codec = {
      createFromDataURL: (url: string) => ({
        isEmpty: () => url.endsWith("empty"),
        getSize: () => ({ width: 1, height: 1 }),
        toBitmap: () => Buffer.from([1, 2, 3, 4]),
      }),
    };
    assert.deepEqual(
      [...(pictureDecoder(codec)("data:image/jpeg;base64,x")?.rgba ?? [])],
      [3, 2, 1, 4],
    );
    assert.equal(pictureDecoder(codec)("data:image/jpeg;empty"), null);
  });

  it("print on the O1 only, each print a document of its own with its inks", async () => {
    const plain = onO1([photo()]);
    assert.equal(printsInPasses(plain), false);
    assert.equal(
      printsInPasses(onO1([photo(presetPasses("acrylic"))], "x1")),
      false,
    );
    const depth = photo(undefined, {
      id: "depth",
      name: "Depth",
      depth: { from: "relief", method: "local", invert: true },
    });
    const document = onO1([
      photo(presetPasses("acrylic")),
      photo({ passes: [newPass("relief")] }, { id: "relief", name: "Relief" }),
      depth,
      // A relief without its depth map, which xTool Studio is told of in no field.
      photo({ passes: [newPass("relief")] }, { id: "flat", name: "Flat" }),
    ]);
    assert.equal(printsInPasses(document), true);
    const prints = await passPrints(document, inlineWork, pictureDecoder());
    assert.ok(Array.isArray(prints));
    assert.deepEqual(
      prints.map((print) => [print.at, print.pass?.ink]),
      [
        [0, "color"],
        [1, "white"],
      ],
    );
    const [first, second] = prints;
    assert.deepEqual(Object.keys(first?.document.objects ?? {}).sort(), [
      "box",
      "flat",
      "night",
      "relief",
    ]);
    assert.equal(first?.inks.depths.get("relief")?.inverted, true);
    assert.equal(first?.inks.depths.has("flat"), false);
    // The white of the night light: the picture where it isn't paper white, mirrored,
    // as white alone.
    const white = second?.document.objects.night as Picture;
    const pixels = decodePng(
      new Uint8Array(
        Buffer.from(white.src.slice(white.src.indexOf(",") + 1), "base64"),
      ),
    ) as Pixels;
    assert.equal(pixels.width, 40);
    assert.equal(second?.inks.passes.get("night")?.ink, "white");
    assert.deepEqual(Object.keys(second?.document.objects ?? {}), ["night"]);
    // One print alone, and a picture that can't be read is named.
    const only = await passPrints(document, inlineWork, pictureDecoder(), 1);
    assert.ok(Array.isArray(only) && only.length === 1);
    assert.deepEqual(await passPrints(document, inlineWork, () => null), {
      unreadable: "Night",
    });
    // A depth map that can't be read is named too.
    const jpeg = applyAll(document, [
      {
        type: "update-object",
        id: "depth",
        patch: { src: "data:image/jpeg;base64,AAAA" },
      },
    ]).document;
    assert.deepEqual(await passPrints(jpeg, inlineWork, pictureDecoder()), {
      unreadable: "Depth",
    });
    // A PNG goes to the thread unread, which names it where it can't read it.
    const broken = (id: string) =>
      applyAll(document, [
        {
          type: "update-object",
          id,
          patch: { src: "data:image/png;base64,AAAA" },
        },
      ]).document;
    assert.deepEqual(
      await passPrints(broken("night"), inlineWork, pictureDecoder()),
      { unreadable: "Night" },
    );
    assert.deepEqual(
      await passPrints(broken("depth"), inlineWork, pictureDecoder()),
      { unreadable: "Depth" },
    );
  });

  it("are made side by side, a few at a time, and come in their order", async () => {
    assert.equal(PASS_PICTURES_AT_ONCE, SIDE_THREADS + 1);
    // More pictures than are made at once, each with three passes.
    const many = Array.from({ length: PASS_PICTURES_AT_ONCE + 2 }, (_, at) =>
      photo(presetPasses("acrylic"), {
        id: `night-${at}`,
        name: `Night ${at}`,
      }),
    );
    const document = onO1(many);
    let making = 0;
    let most = 0;
    const done: string[] = [];
    // The work makes each picture a tick later, the last one first.
    const work: Work = {
      run: async (job, input, progress) => {
        making += 1;
        most = Math.max(most, making);
        await new Promise((go) => setTimeout(go, 1));
        making -= 1;
        done.push(job);
        return inlineWork.run(job, input, progress);
      },
    };
    const prints = await passPrints(document, work, pictureDecoder());
    assert.ok(Array.isArray(prints));
    assert.equal(most, PASS_PICTURES_AT_ONCE);
    assert.equal(done.length, many.length * prints.length);
    // Each the same as made one after the other.
    const alone = await passPrints(document, inlineWork, pictureDecoder());
    assert.deepEqual(
      prints.map((print) => Object.keys(print.document.objects)),
      (alone as typeof prints).map((print) =>
        Object.keys(print.document.objects),
      ),
    );
    assert.deepEqual(
      prints.map((print) =>
        Object.values(print.document.objects).map(
          (object) => (object as Picture).src,
        ),
      ),
      (alone as typeof prints).map((print) =>
        Object.values(print.document.objects).map(
          (object) => (object as Picture).src,
        ),
      ),
    );
  });

  it("lay a picture onto its print by the scan of the board, or say why not", async () => {
    const passes = presetPasses("acrylic");
    // A picture large enough for edges of its own: 60 × 40 mm, the print 2 mm off,
    // mirrored as the passes are.
    const scene = printOnScan(true);
    const picture = photo(passes, {
      src: scene.src,
      width: scene.width,
      height: scene.height,
    });
    const document = onO1([picture]);
    const scanned = { ...document, bed: boardScan(scene.scan) } as Document;
    const decode = pictureDecoder();
    assert.deepEqual(
      await alignedToScan(document, picture, decode, inlineWork),
      { problem: "scan" },
    );
    assert.deepEqual(
      await alignedToScan(scanned, picture, () => null, inlineWork),
      { problem: "unreadable" },
    );
    const found = await alignedToScan(scanned, picture, decode, inlineWork);
    assert.ok("dx" in found, JSON.stringify(found));
    assert.ok(
      Math.abs(found.dx - 2) <= 0.3 && Math.abs(found.dy + 1) <= 0.3,
      `${found.dx}, ${found.dy}`,
    );
    // A PNG that the thread can't read either.
    assert.deepEqual(
      await alignedToScan(
        scanned,
        { ...picture, src: "data:image/png;base64,AAAA" },
        decode,
        inlineWork,
      ),
      { problem: "unreadable" },
    );
    // The main process reads neither, and the thread finds the same place as from pixels.
    const pixels = await alignedToScan(
      scanned,
      picture,
      (src) => decode(src),
      inlineWork,
    );
    assert.deepEqual(pixels, found);
    const posted: Record<string, unknown>[] = [];
    await alignedToScan(scanned, picture, decode, {
      run: async (job, input, progress) => {
        posted.push(input as unknown as Record<string, unknown>);
        return inlineWork.run(job, input, progress);
      },
    });
    assert.deepEqual(
      posted.map((ask) => [
        Object.keys(ask.source as object),
        Object.keys(ask.scan as object),
      ]),
      [[["png"], ["png"]]],
    );
    const blank = {
      ...scanned,
      bed: boardScan(
        pngData({ width: 4, height: 4, rgba: new Uint8Array(64).fill(200) }),
      ),
    } as Document;
    assert.deepEqual(await alignedToScan(blank, picture, decode, inlineWork), {
      problem: "none",
    });
  });
});

describe("the prints of the passes in xTool Studio", () => {
  const dialogs = () => {
    const asked: string[] = [];
    const folder = tempFolder("promptline-passes-");
    const fake = {
      save: async () => path.join(folder, "Night.promptline"),
      folder: async () => folder,
      failed: async (message: string, detail?: string) => {
        asked.push(`failed ${message} ${detail ?? ""}`);
      },
      withoutValues: async () => true,
      warned: async (message: string) => {
        asked.push(`warned ${message}`);
      },
    };
    return { fake: fake as never, asked, folder };
  };
  const opening = (history: History, fake: never, opened: string[]) =>
    new Project(
      history,
      fake,
      "0.1.0",
      () => {},
      undefined,
      undefined,
      undefined,
      undefined,
      (file) => {
        opened.push(file);
        return null;
      },
    );

  it("opens each print as a project of its own on the same place, its inks set, and one alone", async () => {
    const { fake, asked, folder } = dialogs();
    const opened: string[] = [];
    const named = presetPasses("acrylic");
    const history = new History(
      onO1([
        photo({
          ...named,
          passes: [named.passes[0], { ...named.passes[1], name: "Back/white" }],
        } as PrintPasses),
      ]),
    );
    const project = opening(history, fake, opened);
    const went = await project.openInXtool();
    assert.deepEqual(went, {
      tab: "Night – Print 2 (Back_white)",
      tabs: ["Night – Print 1 (Colour)", "Night – Print 2 (Back_white)"],
    });
    assert.deepEqual(asked, []);
    const white = unpacked(readFileSync(opened[1] as string));
    assert.deepEqual(
      white.profiles.map((profile) => [
        profile.processingType,
        profile.values.inkMode,
        profile.values.whiteEdgeReduction,
      ]),
      [["BITMAP_PRINT", "W", 0.2]],
    );
    assert.deepEqual(
      white.displays.map((display) => display.name),
      ["Night"],
    );
    const colour = unpacked(readFileSync(opened[0] as string));
    assert.deepEqual(
      colour.profiles.map((profile) => profile.values.inkMode).sort(),
      ["C", "WC"],
    );
    // The same state opens its files again; print 2 alone opens alone.
    assert.deepEqual(await project.openInXtool(undefined, undefined, 1), {
      tab: "Night – Print 2 (Back_white)",
    });
    assert.equal(
      opened.at(-1),
      path.join(folder, "Night – Print 2 (Back_white).xs"),
    );
    assert.equal(opened.length, 3);
    // A print that nothing has is said; so is a picture that can't be read.
    assert.equal(await project.openInXtool(undefined, undefined, 5), null);
    assert.match(String(asked.at(-1)), /Print 6 prints nothing/);
    project.decodePicture = () => null;
    assert.equal(await project.openInXtool(), null);
    assert.match(String(asked.at(-1)), /The picture Night couldn't be read/);
  });

  it("opens a drawing without passes as before, and refuses a print of it after the first", async () => {
    const { fake, asked, folder } = dialogs();
    const opened: string[] = [];
    const project = opening(new History(onO1([photo()])), fake, opened);
    assert.deepEqual(await project.openInXtool(undefined, undefined, 0), {
      tab: "Night",
    });
    assert.deepEqual(opened, [path.join(folder, "Night.xs")]);
    assert.equal(await project.openInXtool(undefined, undefined, 1), null);
    assert.match(asked.at(-1) as string, /Print 2 prints nothing/);
  });

  it("names a print whose pictures all skip it by its number, and fails as the file fails", async () => {
    const { fake, asked } = dialogs();
    const opened: string[] = [];
    const history = new History(
      onO1([
        photo({
          passes: [
            { ...newPass("color-white"), hidden: true },
            newPass("white"),
          ],
        }),
      ]),
    );
    const project = opening(history, fake, opened);
    const went = await project.openInXtool();
    assert.deepEqual(went?.tabs, [
      "Night – Print 1",
      "Night – Print 2 (White)",
    ]);
    // xTool Studio refused: said, nothing more opened.
    const refusing = new Project(
      history,
      fake,
      "0.1.0",
      () => {},
      undefined,
      undefined,
      undefined,
      undefined,
      () => "xTool Studio isn't there.",
    );
    assert.equal(await refusing.openInXtool(), null);
    assert.match(asked.at(-1) as string, /xTool Studio isn't there/);
  });

  it("opens each print as a step of its own where the X1 cuts the plate out after, the marks with the first", async () => {
    const { fake, asked, folder } = dialogs();
    const opened: string[] = [];
    // The night light on acrylic: printed in two passes, its outline cut by the X1, the
    // box within it, so that the alignment marks find room around it.
    const history = new History(
      applyAll(onO1([photo(presetPasses("acrylic"))]), [
        {
          type: "update-object",
          id: "box",
          patch: { transform: [1, 0, 0, 1, 60, 65] },
        },
        {
          type: "add-layer",
          index: 1,
          layer: {
            id: "cuts",
            name: "Cuts",
            visible: true,
            locked: false,
            process: "cut",
            objects: [],
          },
        },
        {
          type: "add-object",
          layer: "cuts",
          index: 0,
          object: {
            id: "outline",
            kind: "rect",
            name: "Outline",
            transform: [1, 0, 0, 1, 45, 55],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: null,
            width: 50,
            height: 30,
            cornerRadius: 0,
          },
        },
      ]).document,
    );
    const project = opening(history, fake, opened);
    const title = (step: DeviceStep) =>
      `${step.at + 1} · ${step.device}${step.pass === undefined ? "" : ` pass ${step.pass + 1}`}`;
    // The white alone, with its inks, under the name of its step; opening a print of the
    // O1 places the alignment marks first, which print with the first print alone.
    assert.deepEqual(await project.openStepInXtool("0:o1:1", {}, title), {
      tab: "Night – 2 · o1 pass 2",
      marks: { result: "placed", again: false },
    });
    const white = unpacked(readFileSync(opened[0] as string));
    assert.deepEqual(
      white.profiles.map((profile) => [
        profile.values.inkMode,
        profile.values.whiteEdgeReduction,
      ]),
      [["W", 0.2]],
    );
    assert.deepEqual(
      white.displays.map((each) => each.name),
      ["Night"],
    );
    // The colour with the box and the three marks, then the cut of the X1 as it was.
    assert.deepEqual(await project.openStepInXtool("0:o1:0", {}, title), {
      tab: "Night – 1 · o1 pass 1",
    });
    const colour = unpacked(readFileSync(opened[1] as string));
    assert.deepEqual(
      colour.profiles.map((profile) => profile.values.inkMode).sort(),
      ["C", "WC"],
    );
    assert.deepEqual(
      colour.displays.map((each) => each.name),
      [
        "Night",
        "Box",
        ...[1, 2, 3].flatMap((at) => [
          `Alignment mark ${at} white`,
          `Alignment mark ${at}`,
        ]),
      ],
    );
    assert.deepEqual(await project.openStepInXtool("0:x1", {}, title), {
      tab: "Night – 3 · x1",
    });
    assert.equal(opened.at(-1), path.join(folder, "Night – 3 · x1.xs"));
    // A picture that can't be read opens no print, and says so.
    project.decodePicture = () => null;
    assert.equal(await project.openStepInXtool("0:o1:1", {}, title), null);
    assert.match(String(asked.at(-1)), /The picture Night couldn't be read/);
  });

  it("saves a file for each print beside those of the other plates", async () => {
    const { fake, folder, asked } = dialogs();
    const history = new History(onO1([photo(presetPasses("transfer-gold"))]));
    const project = opening(history, fake, []);
    const files = await project.saveXtool();
    assert.deepEqual(
      files?.map((file) => path.relative(folder, file)),
      [
        "Untitled – Print 1 (Colour on white).xs",
        "Untitled – Print 2 (Varnish).xs",
      ],
    );
    const gold = unpacked(readFileSync((files as string[])[1] as string));
    assert.deepEqual(gold.profiles[0]?.values.glossType, "goldStamping");
    // A picture that can't be read saves nothing, and says so.
    project.decodePicture = () => null;
    assert.equal(await project.saveXtool(), null);
    assert.match(
      String(asked.at(-1)),
      /failed The files for xTool Studio couldn't be saved\. The picture Night/,
    );
    // Where the work fails, the save fails too, the prints of the other plates made
    // meanwhile not awaited.
    const failing = new Project(
      history,
      fake,
      "0.1.0",
      () => {},
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      {
        run: async (job, input, progress) => {
          if (job === "passPicture") {
            throw new Error("No thread");
          }
          return inlineWork.run(job, input, progress);
        },
      },
    );
    await assert.rejects(failing.saveXtool(), /No thread/);
    // Without passes, as before.
    const plain = opening(new History(onO1([photo()])), fake, []);
    assert.deepEqual(
      (await plain.saveXtool())?.map((file) => path.basename(file)),
      ["Untitled.xs"],
    );
  });
});
