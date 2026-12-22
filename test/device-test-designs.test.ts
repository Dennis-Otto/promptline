// The drawings of the guided test of the devices: that each is what its test needs, made
// by the tools of the chat, as the user's own designs are.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  nightPng,
  testDesignDocument,
} from "../src/main/device-test-designs.ts";
import {
  bladeSettings,
  TEST_BLADES,
  TEST_DESIGNS,
  type TestBlade,
  type TestDesign,
} from "../src/shared/device-tests.ts";
import { onBlanksEdit } from "../src/shared/document/blanks.ts";
import { scanUnderBoardPlate } from "../src/shared/document/board-plate.ts";
import { boxOf } from "../src/shared/document/check.ts";
import {
  type DesignPart,
  designParts,
  ontoPartsEdit,
} from "../src/shared/document/cut-parts.ts";
import { makeJigEdit } from "../src/shared/document/jig.ts";
import {
  type Document,
  type DrawObject,
  platesOf,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { projectSteps } from "../src/shared/document/steps.ts";
import { xsFiles } from "../src/shared/document/xs.ts";
import { decodePng } from "../src/shared/png.ts";
import { laid, scanOf } from "./o1-series-fixtures.ts";

/** The files of the project of xTool Studio of a drawing as text, and what it left out. */
function written(document: Document): { text: string; skipped: string[] } {
  let id = 0;
  const { files, skipped } = xsFiles(document, "Test", 0, () => {
    id += 1;
    return `id-${id}`;
  });
  return {
    text: Object.values(files)
      .map((file) => Buffer.from(file as Uint8Array).toString("utf8"))
      .join("\n"),
    skipped,
  };
}
/** The box round everything that a drawing cuts, prints or scores on its first plate, in mm. */
function reach(document: Document): { right: number; bottom: number } {
  const boxes = Object.values(document.objects).flatMap((object) => {
    const box = object.helper ? null : boxOf(object);
    return box && box.x < document.artboard.width ? [box] : [];
  });
  return {
    right: Math.max(...boxes.map((box) => box.x + box.width)),
    bottom: Math.max(...boxes.map((box) => box.y + box.height)),
  };
}
const layersOf = (document: Document) =>
  document.layers
    .filter((layer) => layer.objects.length > 0)
    .map(({ name, process, cutMode, c1 }) => ({ name, process, cutMode, c1 }));
/** A part of the design as it lies on the board, turned by degrees about its middle. */
const lies = (part: DesignPart, turn: number, flip: boolean, x: number) => {
  const { bounds } = part;
  const middle = [
    bounds.x + bounds.width / 2,
    bounds.y + bounds.height / 2,
  ] as const;
  return laid(part.loops, turn, flip, x - middle[0], 60 - middle[1], [
    ...middle,
  ]);
};

describe("the drawings of the tests of the devices", () => {
  it("lie on the machine that they test, in both languages, and go to xTool Studio whole", async () => {
    const machines: Partial<Record<TestDesign, string>> = {
      crystal: "x1-crystal",
      cup: "o1-rotary",
      "cup-x1": "x1-rotary",
      logo: "o1-small",
      acrylic: "o1-small",
      parts: "o1",
      "marks-x1": "o1",
      "marks-c1": "o1",
      label: "x1",
      cross: "x1",
      x1: "x1",
      o1: "o1",
    };
    for (const design of TEST_DESIGNS) {
      const [english, german] = [
        await testDesignDocument(design, "en"),
        await testDesignDocument(design, "de"),
      ];
      assert.equal(english.artboard.machine, machines[design] ?? "c1", design);
      assert.equal(
        Object.keys(english.objects).length,
        Object.keys(german.objects).length,
        design,
      );
      if (Object.keys(english.objects).length > 0 && design !== "crystal") {
        assert.deepEqual(written(german).skipped, [], design);
      }
    }
  });

  it("have a label with a cross in its middle, and a test cross on card for the X1", async () => {
    const label = await testDesignDocument("label", "de");
    const [frame] = Object.values(label.objects) as [DrawObject];
    assert.deepEqual(boxOf(frame), { x: 20, y: 20, width: 40, height: 20 });
    assert.equal(layersOf(label)[0]?.process, "score");
    assert.ok(label.layers.find((layer) => layer.name === "Ritzen")?.laser);
    const cross = await testDesignDocument("cross", "en");
    assert.equal(cross.material?.id, "card-1");
    assert.equal(layersOf(cross)[0]?.process, "score");
  });

  it("have parts that the scan tells apart, one turned over too, and tags for the next tests", async () => {
    const parts = await testDesignDocument("parts", "de");
    const own = designParts(parts, 0);
    assert.deepEqual(
      own.map(({ prints }) => prints.length),
      [1, 1, 1, 0, 0, 0],
    );
    assert.ok(reach(parts).right <= 220 && reach(parts).bottom <= 110);
    assert.deepEqual(
      projectSteps(parts).map(({ device, role }) => `${device} ${role}`),
      ["o1 print", "x1 cut"],
    );
    const at = [30, 200, -40].map((turn, index) =>
      lies(own[index] as DesignPart, turn, index === 2, 50 + index * 90),
    );
    const scanned = scanUnderBoardPlate(parts, scanOf(at, "o1-small"), 0);
    const edit = ontoPartsEdit(scanned.document);
    assert.equal(edit.printed, 2);
    assert.deepEqual([edit.turned, edit.missing], [[3], [4, 5, 6]]);

    // The three tags, lying any way, take the sign of the next test each.
    const logo = await testDesignDocument("logo", "de");
    const tags = [0, 90, 200].map((turn, index) =>
      lies(own[index + 3] as DesignPart, turn, false, 50 + index * 90),
    );
    const onTags = scanUnderBoardPlate(logo, scanOf(tags, "o1-small"), 0);
    const placed = onBlanksEdit(onTags.document, Object.keys(logo.objects));
    assert.deepEqual([placed.blanks, placed.smaller], [3, 0]);
    // The jig for them fits the plywood that its test names, 42 × 11 cm.
    const jig = makeJigEdit(
      onTags.document,
      tags[0]?.[0] as [number, number][],
      0,
      { board: "o1-small" },
    );
    assert.ok(jig.jig.width + 95 <= 420 && jig.jig.height + 6 <= 110);
    assert.ok(jig.jig.pockets.length >= 3);
  });

  it("have a night whose white leaves out the sky, in two prints and one of varnish", async () => {
    const picture = decodePng(nightPng());
    assert.equal(picture?.width, 300);
    const acrylic = await testDesignDocument("acrylic", "de");
    const [night] = Object.values(acrylic.objects) as [DrawObject];
    assert.equal(night.kind, "image");
    const passes = night.kind === "image" ? night.passes : undefined;
    assert.equal(passes?.mirror, true);
    assert.deepEqual(
      passes?.passes.map(({ ink, mask }) => [ink, mask.picks?.length ?? 0]),
      [
        ["color", 0],
        ["white", 1],
        ["varnish", 1],
      ],
    );
    assert.deepEqual(passes?.passes[1]?.mask.picks?.[0]?.color, "#16285a");
  });

  it("have a cup with a line at each edge, which meet once round, and what stands upright", async () => {
    const cup = await testDesignDocument("cup", "de");
    assert.ok(Math.abs(cup.artboard.width - 80 * Math.PI) < 0.02);
    const seams = Object.values(cup.objects).filter(({ name }) =>
      name.startsWith("Naht"),
    );
    assert.deepEqual(
      seams.map((seam) => Math.round((boxOf(seam)?.x ?? 0) * 10) / 10),
      [0, 250.7],
    );
    const words = Object.values(cup.objects).find(
      (object) => object.kind === "text",
    );
    assert.equal(words?.kind === "text" ? words.text : "", "OBEN");
  });

  it("have a print and its cut for the device that cuts it", async () => {
    for (const [design, cutter] of [
      ["marks-x1", "x1"],
      ["marks-c1", "c1"],
    ] as const) {
      const marks = await testDesignDocument(design, "en");
      assert.deepEqual(
        projectSteps(marks).map(({ device }) => device),
        ["o1", cutter],
      );
      assert.equal(
        marks.layers.find(({ process }) => process === "cut")?.c1?.pressure,
        cutter === "c1" ? 250 : undefined,
      );
      // An A5 sheet across takes it with its three marks round it.
      assert.ok(reach(marks).right < 148 && reach(marks).bottom < 100);
    }
  });

  it("run the ink, then the kiss cuts, then the cuts through on the sticker sheet", async () => {
    const stickers = await testDesignDocument("stickers", "de");
    assert.deepEqual(
      layersOf(stickers).map(({ process, cutMode, c1 }) => [
        process,
        cutMode,
        c1?.pressure,
      ]),
      [
        ["print-and-cut", undefined, undefined],
        ["cut", "kiss", 100],
        ["cut", "through", 250],
      ],
    );
    // Both sheets on one of A5, one below the other.
    const { right, bottom } = reach(stickers);
    assert.ok(right <= 148 && bottom <= 210 && bottom > 100, `${bottom}`);
  });

  it("have vinyl in two plates, one mirrored for the iron with its template, and paper that folds", async () => {
    const vinyl = await testDesignDocument("vinyl", "en");
    assert.equal(platesOf(vinyl), 2);
    assert.ok(reach(vinyl).right <= 130 && reach(vinyl).bottom <= 130);
    const iron = await testDesignDocument("iron", "en");
    assert.equal(platesOf(iron), 2);
    assert.equal(
      iron.layers.filter((layer) => layer.ironOn === "vinyl").length,
      1,
    );
    assert.ok(reach(iron).right <= 150 && reach(iron).bottom <= 150);
    for (const [design, tool] of [
      ["envelope", "pen-line"],
      ["card", "foil-line"],
    ] as const) {
      const paper = layersOf(await testDesignDocument(design, "de"));
      assert.ok(paper.some(({ c1 }) => c1?.tool === tool));
      // The outline comes last, so that the paper lies whole until then.
      assert.equal(paper.at(-1)?.process, "cut");
      assert.equal(paper.at(-1)?.c1?.pressure, 250);
    }
  });

  it("have a file for each blade of the C1 with the values that the guide lists", async () => {
    for (const blade of Object.keys(TEST_BLADES) as TestBlade[]) {
      const drawn = await testDesignDocument(`blade-${blade}`, "en");
      const layers = layersOf(drawn);
      assert.equal(
        layers.length,
        blade === "fine-cut" || blade === "chop" ? 2 : 1,
      );
      for (const { c1, cutMode } of layers) {
        const { tool, ...values } = c1 ?? {};
        assert.ok(tool?.startsWith(blade === "chop" ? "ultrasonic-" : blade));
        assert.deepEqual(
          values,
          bladeSettings(blade, cutMode === "kiss" ? "kiss" : "through"),
        );
      }
      // Small words show the finest detail, but not of a wheel, nor of a chop.
      assert.equal(
        Object.values(drawn.objects).some(({ kind }) => kind === "text"),
        blade !== "rotary" && blade !== "chop",
      );
      const { right, bottom } = reach(drawn);
      assert.ok(right <= 230 && bottom <= 130, `${blade}: ${right} ${bottom}`);
    }
    const { text } = written(await testDesignDocument("blade-fine-cut", "de"));
    for (const words of ["DQ_FINE_CUT", "halfCut", "fullCut"]) {
      assert.ok(text.includes(words), words);
    }
    const knife = written(await testDesignDocument("blade-knife", "de")).text;
    assert.match(knife, /"cutValue":\s*600/);
    assert.match(knife, /"cut_times":\s*6/);
  });

  it("have a star in front of words in the crystal", async () => {
    const crystal = await testDesignDocument("crystal", "de");
    assert.deepEqual(
      Object.values(crystal.objects).map(({ name }) => name),
      ["Stern", "Schrift"],
    );
    assert.equal(crystal.artboard.crystal?.depth, 50);
  });

  it("start empty for photos and scans, the C1's cut with the pressure that goes through paper", async () => {
    const empty = await testDesignDocument("c1", "de");
    assert.equal(Object.keys(empty.objects).length, 0);
    assert.equal(
      applyAll(empty, []).document.layers.find(
        ({ process }) => process === "cut",
      )?.c1?.pressure,
      250,
    );
  });
});
