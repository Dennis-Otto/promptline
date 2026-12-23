import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strFromU8, unzipSync } from "fflate";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { layerPatchEdit, layerRows } from "../src/renderer/layers.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import {
  readStickerSheet,
  rememberedSheet,
  stickerSheetHint,
  stickerSheetHtml,
  stickerSheetShown,
} from "../src/renderer/sticker-sheet.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  type Layer,
  newId,
  type Path,
  type Picture,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import {
  KISS_STYLE,
  linesData,
  near,
  type Outline,
} from "../src/shared/document/peel.ts";
import {
  DEFAULT_STICKER_SHEET,
  EDGE,
  lattices,
  MARKS_EDGE,
  printed,
  type StickerSheet,
  sheetSize,
  stickerOf,
  stickerSheetEdit,
  stickerSheetProblem,
} from "../src/shared/document/sticker-sheet.ts";
import { objectLines } from "../src/shared/document/weeding.ts";
import { documentXs } from "../src/shared/document/xs.ts";
import { textOf } from "../src/shared/i18n.ts";
import { germanRefusal } from "./refused.ts";

/** A closed square of a side from its top left corner. */
const square = (x: number, y: number, side = 20): Point[] => [
  [x, y],
  [x + side, y],
  [x + side, y + side],
  [x, y + side],
];

/** A circle of 72 points around a centre. */
const circle = (cx: number, cy: number, radius: number): Point[] =>
  Array.from({ length: 72 }, (_, at) => [
    cx + radius * Math.cos((at * Math.PI) / 36),
    cy + radius * Math.sin((at * Math.PI) / 36),
  ]);

/** A path object of a closed outline, on the artboard. */
const shape = (
  id: string,
  loop: readonly Point[],
  more: Partial<Path> = {},
): Path => ({
  id,
  kind: "path",
  name: id,
  transform: [1, 0, 0, 1, 0, 0],
  style: DEFAULT_STYLE,
  process: null,
  d: linesData([{ points: loop, closed: true }]),
  ...more,
});

/** A picture of a size at a place. */
const picture = (id: string, x: number, y: number, side = 20): Picture => ({
  id,
  kind: "image",
  name: id,
  transform: [1, 0, 0, 1, x, y],
  style: { fill: null, stroke: null, strokeWidth: 0 },
  process: null,
  width: side,
  height: side,
  src: "data:image/png;base64,AAAA",
});

/** A layer of a process. */
const layer = (id: string, process: Layer["process"]): Layer => ({
  id,
  name: id,
  visible: true,
  locked: false,
  process,
  objects: [],
});

/** The artboard of the C1 with a layer to print and one to cut, objects on them, and groups. */
function onC1(
  objects: readonly [string, DrawObject][],
  groups: readonly string[] = [],
  artboard = { width: 304.8, height: 304.8, machine: "c1" as const },
): Document {
  const counts = new Map<string, number>();
  return applyAll(
    {
      ...createDocument(artboard),
      layers: [layer("print", "print-and-cut"), layer("cut", "cut")],
    },
    [
      ...groups.map((id) => ({
        type: "add-group" as const,
        group: { id, name: id },
      })),
      ...objects.map(([on, object]) => {
        const index = counts.get(on) ?? 0;
        counts.set(on, index + 1);
        return { type: "add-object" as const, layer: on, index, object };
      }),
    ],
  ).document;
}

/** A printed picture with its round contour, as making a sticker of it leaves them. */
const sticker = () =>
  onC1([
    ["print", picture("Probe", 50, 50)],
    ["cut", shape("Kontur", circle(60, 60, 12))],
  ]);

/** The outlines of the objects of a layer, each on the artboard. */
const outlinesOn = (document: Document, process: "kiss" | "through") =>
  (
    document.layers.find((each) => each.cutMode === process)?.objects ?? []
  ).flatMap((id) => {
    const object = document.objects[id] as DrawObject;
    return object.helper ? [] : [objectLines(object)];
  });

/** The box of outlines. */
function boxOf(lines: readonly Outline[]) {
  const points = lines.flatMap(({ points }) => points);
  return {
    left: Math.min(...points.map(([x]) => x)),
    right: Math.max(...points.map(([x]) => x)),
    top: Math.min(...points.map(([, y]) => y)),
    bottom: Math.max(...points.map(([, y]) => y)),
  };
}

describe("a sticker sheet", () => {
  it("takes sizes within their bounds", () => {
    assert.equal(stickerSheetProblem(DEFAULT_STICKER_SHEET), null);
    assert.deepEqual(sheetSize(DEFAULT_STICKER_SHEET), [210, 297]);
    const own = { ...DEFAULT_STICKER_SHEET, size: "custom" as const };
    assert.deepEqual(sheetSize({ ...own, width: 100, height: 50 }), [100, 50]);
    assert.match(
      stickerSheetProblem({ ...own, width: 5 }) as string,
      /20 to 2000 mm/,
    );
    assert.notEqual(stickerSheetProblem({ ...own, height: 5000 }), null);
    assert.notEqual(stickerSheetProblem(null), null);
    for (const wrong of [
      { gap: 0 },
      { gap: 60 },
      { cut: "deep" },
      { peel: "slit" },
      { border: 0 },
      { border: 11 },
      { marks: "yes" },
    ]) {
      assert.notEqual(
        stickerSheetProblem({ ...DEFAULT_STICKER_SHEET, ...wrong }),
        null,
      );
    }
  });

  it("sets the copies of a square in a grid, and shifts the rows of circles to come closer", () => {
    const [plain] = lattices([square(0, 0)], 3);
    assert.equal(plain?.pitch, 23);
    assert.equal(plain?.shift, 0);
    assert.ok((plain?.down as number) >= 23 && (plain?.down as number) < 23.3);
    const round = lattices([circle(0, 0, 15)], 3);
    const half = round[1];
    assert.ok(half && half.shift === half.pitch / 2);
    // Half a pitch over, the next row sits about as low as a honeycomb lets it.
    assert.ok(half.down < (round[0]?.down as number) - 3);
    assert.ok(half.down > 33 * Math.sin(Math.PI / 3) - 0.01);
  });

  it("finds the contour around a printed picture, or says to make a sticker first", () => {
    const document = sticker();
    assert.deepEqual(stickerOf(document, ["Kontur", "Probe"]), {
      objects: ["Probe", "Kontur"],
      contours: ["Kontur"],
    });
    assert.deepEqual(stickerOf(document, ["Probe"]).contours, ["Kontur"]);
    assert.equal(printed(document, stickerOf(document, ["Probe"])), true);
    const alone = onC1([["print", picture("Probe", 50, 50)]]);
    assert.throws(
      () => stickerOf(alone, ["Probe"]),
      /make a sticker of the design first/,
    );
    assert.throws(() => stickerOf(alone, []), /closed contour to cut/);
    assert.match(
      germanRefusal(() => stickerOf(alone, ["Probe"])),
      /^Der Sticker braucht eine geschlossene Kontur zum Schneiden/,
    );
    // A contour that doesn't hold the picture isn't its.
    const beside = onC1([
      ["print", picture("Probe", 50, 50)],
      ["cut", shape("Kontur", circle(160, 60, 12))],
    ]);
    assert.throws(() => stickerOf(beside, ["Probe"]), /closed contour/);
    // Of two around it, the smaller one.
    const two = onC1([
      ["print", picture("Probe", 50, 50)],
      ["cut", shape("Groß", square(0, 0, 100))],
      ["cut", shape("Kontur", circle(60, 60, 15))],
    ]);
    assert.deepEqual(stickerOf(two, ["Probe"]).contours, ["Kontur"]);
  });

  it("fills A4 with copies cut through, each with a peel tab and its kiss line, the kiss cuts first", () => {
    const document = sticker();
    const history = new History(document);
    const made = stickerSheetEdit(document, ["Probe"]);
    history.commit({
      label: made.label,
      author: { kind: "user" },
      operations: made.operations,
    });
    const after = history.document;
    assert.equal(
      made.label,
      `Fill a sticker sheet with ${made.count} stickers`,
    );
    assert.equal(
      stepLabel(made.label, "de"),
      `Stickerbogen mit ${made.count} Stickern füllen`,
    );
    // Circles of 24 mm with a tab, 3 mm apart, within 15 mm of the edges of A4.
    assert.ok(made.count >= 40, `${made.count} stickers`);
    assert.equal(made.turned, false);
    // The sticker gave way to its copies.
    assert.equal(after.objects.Probe, undefined);
    assert.equal(after.objects.Kontur, undefined);
    const ids = after.layers.map((each) => [each.name, each.cutMode]);
    assert.deepEqual(ids, [
      ["Registration marks", undefined],
      ["print", undefined],
      ["Kiss cut", "kiss"],
      ["cut", "through"],
    ]);
    const through = outlinesOn(after, "through");
    const kiss = outlinesOn(after, "kiss");
    assert.equal(through.length, made.count);
    assert.equal(kiss.length, made.count);
    // Each sticker a group of its picture, its outline and its kiss line.
    const groups = Object.values(after.groups ?? {}).filter((group) =>
      group.name.startsWith("Sticker "),
    );
    assert.equal(groups.length, made.count + 1);
    const first = Object.values(after.objects).filter(
      (object) => object.group === "group-1",
    );
    assert.deepEqual(first.map((object) => object.kind).sort(), [
      "image",
      "path",
      "path",
    ]);
    // Every cut lies within the edges of the sheet, the marks at its corners outside them.
    const all = boxOf(through.flat());
    assert.ok(all.left >= MARKS_EDGE - 1e-6 && all.top >= MARKS_EDGE - 1e-6);
    assert.ok(all.right <= 210 - MARKS_EDGE + 1e-6);
    assert.ok(all.bottom <= 297 - MARKS_EDGE + 1e-6);
    // The outlines cut through keep the gap from each other.
    const boxes = through.map(boxOf);
    for (let one = 0; one < through.length; one += 1) {
      for (let two = one + 1; two < through.length; two += 1) {
        const [a, b] = [boxes[one], boxes[two]] as [
          ReturnType<typeof boxOf>,
          ReturnType<typeof boxOf>,
        ];
        if (
          a.left > b.right + 4 ||
          b.left > a.right + 4 ||
          a.top > b.bottom + 4 ||
          b.top > a.bottom + 4
        ) {
          continue;
        }
        assert.equal(
          near(
            through[one]?.[0] as Outline,
            through[two]?.[0] as Outline,
            3 - 1e-6,
          ),
          false,
        );
      }
    }
    // The sheet as a helper, and three marks.
    const sheet = Object.values(after.objects).find(
      (object) => object.helper === true,
    );
    assert.equal(sheet?.name, "Sticker sheet");
    assert.equal(after.layers[0]?.objects.length, 3);
    history.undo();
    assert.deepEqual(
      JSON.parse(JSON.stringify(history.document)),
      JSON.parse(JSON.stringify({ ...document, groups: {} })),
    );
  });

  it("kiss cuts the stickers on the sheet, and cuts its border through around them", () => {
    const document = sticker();
    const made = stickerSheetEdit(document, ["Probe", "Kontur"], {
      ...DEFAULT_STICKER_SHEET,
      size: "a5",
      cut: "kiss",
      marks: false,
    });
    const after = applyAll(document, made.operations).document;
    const kiss = outlinesOn(after, "kiss");
    assert.equal(kiss.length, made.count);
    const contour = after.objects[
      after.layers.find((each) => each.cutMode === "kiss")?.objects[0] as string
    ] as Path;
    assert.deepEqual(contour.style, KISS_STYLE);
    assert.equal(contour.name, "Kontur 1");
    const [frame] = outlinesOn(after, "through");
    const block = boxOf(kiss.flat());
    const border = boxOf(frame as Outline[]);
    assert.ok(Math.abs(border.left - (block.left - 3)) < 1e-3);
    assert.ok(Math.abs(border.bottom - (block.bottom + 3)) < 1e-3);
    assert.ok(block.left >= EDGE - 1e-6);
    assert.equal(
      after.layers.some((each) => each.name === "Registration marks"),
      false,
    );
    // To xTool Studio the stickers go as half cuts, first, and the border as a full cut.
    let counter = 0;
    const files = unzipSync(
      documentXs(after, "Probe", 1000, () => {
        counter += 1;
        return `id-${counter}`;
      }).bytes,
    );
    const profiles = Object.values(
      (
        JSON.parse(strFromU8(files["profiles.json"] as Uint8Array)) as {
          profiles: Record<string, { values: { cutMode?: string } }>;
        }
      ).profiles,
    ).map((profile) => profile.values.cutMode);
    assert.deepEqual(profiles.filter(Boolean), ["halfCut", "fullCut"]);
  });

  it("cuts each sticker through without a peel help, on no layer of kiss cuts", () => {
    const document = sticker();
    const made = stickerSheetEdit(document, ["Probe"], {
      ...DEFAULT_STICKER_SHEET,
      size: "c1",
      peel: "none",
      gap: 2,
    });
    const after = applyAll(document, made.operations).document;
    assert.equal(
      after.layers.some((each) => each.cutMode === "kiss"),
      false,
    );
    assert.equal(outlinesOn(after, "through").length, made.count);
    // Half a pitch over, more rows fit than in a plain grid of ten by ten.
    assert.ok(made.count > 100, `${made.count} stickers`);
  });

  it("with a peel border, cuts its outline at the distance through and kiss cuts the contour", () => {
    const document = sticker();
    const border = linesData([{ points: circle(60, 60, 13.5), closed: true }]);
    const sheet: StickerSheet = {
      ...DEFAULT_STICKER_SHEET,
      peel: "border",
      marks: false,
    };
    const made = stickerSheetEdit(
      document,
      ["Probe"],
      sheet,
      undefined,
      new Map([["Kontur", border]]),
    );
    const after = applyAll(document, made.operations).document;
    const cuts = outlinesOn(after, "through");
    const kiss = outlinesOn(after, "kiss");
    assert.equal(cuts.length, made.count);
    assert.equal(kiss.length, made.count);
    // Each border lies 1.5 mm around its contour.
    const [ring, contour] = [
      boxOf(cuts[0] as Outline[]),
      boxOf(kiss[0] as Outline[]),
    ];
    assert.ok(Math.abs(contour.left - ring.left - 1.5) < 1e-3);
    assert.ok(Math.abs(ring.bottom - contour.bottom - 1.5) < 1e-3);
    const named =
      after.objects[
        after.layers.find((each) => each.cutMode === "through")
          ?.objects[0] as string
      ];
    assert.equal(named?.name, "Kontur 1 peel border");
    assert.throws(
      () => stickerSheetEdit(document, ["Probe"], sheet),
      /peel border of the sticker can't be computed/,
    );
  });

  it("turns the sticker a quarter where that fits more", () => {
    const document = onC1([
      [
        "cut",
        shape(
          "Streifen",
          square(0, 0, 40).map(([x, y]): Point => [x * 3, y]),
        ),
      ],
    ]);
    const made = stickerSheetEdit(document, ["Streifen"], {
      ...DEFAULT_STICKER_SHEET,
      size: "custom",
      width: 100,
      height: 300,
      peel: "none",
      marks: false,
    });
    assert.equal(made.turned, true);
    assert.equal(made.count, 4);
    const after = applyAll(document, made.operations).document;
    const box = boxOf(outlinesOn(after, "through").flat());
    assert.ok(box.right - box.left < 90 && box.bottom - box.top > 120);
  });

  it("keeps the links among the objects of a sticker to its own copies, and drops a formula of the place", () => {
    const document = onC1(
      [
        ["print", { ...picture("Probe", 50, 50), group: "Muster" }],
        [
          "cut",
          shape("Kontur", circle(60, 60, 12), {
            group: "Muster",
            formulas: { x: "48", strokeWidth: "0.1" },
          }),
        ],
        [
          "print",
          shape("Punkt", square(58, 58, 4), { centres: { id: "Probe" } }),
        ],
        [
          "print",
          shape("Fremd", square(200, 200, 4), { centres: { id: "Rest" } }),
        ],
        ["print", shape("Rest", square(250, 250, 4), { group: "Rest" })],
      ],
      ["Muster", "Rest"],
    );
    const made = stickerSheetEdit(
      document,
      ["Probe", "Kontur", "Punkt", "Fremd"],
      {
        ...DEFAULT_STICKER_SHEET,
        size: "a5",
        peel: "none",
        marks: false,
      },
    );
    const after = applyAll(document, made.operations).document;
    const dot = Object.values(after.objects).find(
      (object) => object.name === "Punkt 2",
    );
    const own = Object.values(after.objects).find(
      (object) => object.name === "Probe 2",
    );
    assert.equal(dot?.centres?.id, own?.id);
    // The history puts each object where its link says after every step: one that stays
    // to an object beside the sticker would lay each copy onto that one.
    const history = new History(document);
    history.commit({
      label: made.label,
      author: { kind: "user" },
      operations: made.operations,
    });
    const far = Object.values(history.document.objects).filter((object) =>
      object.name.startsWith("Fremd "),
    );
    assert.equal(far.length, made.count);
    assert.ok(far.every((object) => object.centres === undefined));
    assert.equal(
      new Set(far.map((object) => object.transform.join(" "))).size,
      made.count,
    );
    const contour = Object.values(after.objects).find(
      (object) => object.name === "Kontur 2",
    );
    assert.deepEqual(contour?.formulas, { strokeWidth: "0.1" });
    // The group of the sticker went with it; that of the rest stays.
    assert.equal(after.groups?.Muster, undefined);
    assert.ok(after.groups?.Rest);
  });

  it("pins a line on its own copy of the sticker, and takes the distance of a dot along as the sticker turns", () => {
    const document = onC1([
      [
        "print",
        shape("Pfahl", [
          [10, 10],
          [20, 10],
          [20, 20],
        ]),
      ],
      [
        "print",
        {
          ...shape("Linie", []),
          d: "M50 30 L10 10",
          constraints: [
            {
              kind: "pin",
              from: 1,
              at: [10, 10],
              on: { id: "Pfahl", point: 0 },
            },
          ],
        },
      ],
      [
        "print",
        shape("Punkt", square(98, 18, 4), {
          centres: { id: "Kontur", dx: 40 },
        }),
      ],
      [
        "cut",
        shape(
          "Kontur",
          square(0, 0, 40).map(([x, y]): Point => [x * 3, y]),
        ),
      ],
    ]);
    const made = stickerSheetEdit(
      document,
      ["Pfahl", "Linie", "Punkt", "Kontur"],
      {
        ...DEFAULT_STICKER_SHEET,
        size: "custom",
        width: 100,
        height: 300,
        peel: "none",
        marks: false,
      },
    );
    assert.equal(made.turned, true);
    const history = new History(document);
    history.commit({
      label: made.label,
      author: { kind: "user" },
      operations: made.operations,
    });
    const after = Object.values(history.document.objects);
    const boxes = (name: string) =>
      after
        .filter((each) => each.name.startsWith(`${name} `))
        .map((each) => boxOf(objectLines(each)));
    const [contours, posts, lines, dots] = [
      boxes("Kontur"),
      boxes("Pfahl"),
      boxes("Linie"),
      boxes("Punkt"),
    ];
    assert.equal(contours.length, 4);
    // Turned a quarter, what lay to the right lies below, in each copy alike.
    const lies = (value: number | undefined, at: number) =>
      assert.ok(Math.abs((value as number) - at) < 1e-3, `${value}, not ${at}`);
    contours.forEach(({ right, top }, at) => {
      lies(posts[at]?.right, right - 10);
      lies(lines[at]?.right, right - 10);
      lies(lines[at]?.top, top + 10);
      lies(dots[at]?.top, top + 98);
      lies(dots[at]?.right, right - 18);
    });
  });

  it("links no print to the contour that a peel tab made anew, so that it stays when a shape is drawn after it", () => {
    const history = new History(
      onC1([
        [
          "print",
          shape("Punkt", square(58, 58, 4), { centres: { id: "path-1" } }),
        ],
        [
          "print",
          {
            ...shape("Wort", square(52, 56, 8)),
            kind: "text",
            text: "Hallo",
            fontFamily: "Inter",
            fontSize: 5,
            arc: 12,
            arcFrom: { id: "Rest" },
          } as DrawObject,
        ],
        ["cut", shape("path-1", circle(60, 60, 12))],
        ["print", shape("Rest", circle(250, 250, 12))],
      ]),
    );
    const user = { kind: "user" } as const;
    const made = stickerSheetEdit(history.document, [
      "Punkt",
      "Wort",
      "path-1",
    ]);
    history.commit({ label: "", author: user, operations: made.operations });
    const objects = Object.values(history.document.objects);
    const dots = objects.filter(({ name }) => name.startsWith("Punkt "));
    assert.equal(dots.length, made.count);
    assert.ok(dots.every((dot) => dot.centres === undefined));
    // The radius that a text bends by moves nothing, so it still comes from the circle.
    assert.ok(
      objects.some(
        (each) => each.kind === "text" && each.arcFrom?.id === "Rest",
      ),
    );
    const places = () =>
      dots.map(({ id }) => history.document.objects[id]?.transform.join(" "));
    const before = places();
    for (let drawn = 0; drawn < 5; drawn += 1) {
      const id = newId(history.document, "path");
      history.commit({
        label: "",
        author: user,
        operations: [
          {
            type: "add-object",
            layer: "print",
            index: 0,
            object: shape(id, square(280, 280)),
          },
        ],
      });
    }
    assert.deepEqual(places(), before);
  });

  it("takes ids that no object, group or layer has, and a contour that cuts of its own", () => {
    const document = applyAll(
      onC1(
        [
          ["print", shape("Kontur", circle(60, 60, 12), { process: "cut" })],
          ["print", shape("path-2", square(280, 280, 2))],
        ],
        ["group-1"],
      ),
      [{ type: "add-layer", layer: layer("path-1", "none"), index: 0 }],
    ).document;
    const made = stickerSheetEdit(document, ["Kontur"], {
      ...DEFAULT_STICKER_SHEET,
      size: "a5",
      peel: "none",
      marks: false,
    });
    assert.ok(made.ids.includes("path-3"));
    assert.ok(!made.ids.includes("path-2"));
    const after = applyAll(document, made.operations).document;
    // The first layer that cuts takes the copies, as the contour's own doesn't cut.
    assert.equal(
      after.layers.find((each) => each.id === "cut")?.objects.length,
      made.count + 1,
    );
    assert.ok(after.groups?.["group-2"]);
  });

  it("makes no more objects than a sheet takes", () => {
    const document = onC1([["cut", shape("Punkt", square(0, 0, 1))]]);
    const made = stickerSheetEdit(document, ["Punkt"], {
      ...DEFAULT_STICKER_SHEET,
      size: "c1",
      gap: 0.5,
    });
    assert.equal(made.count, 500);
    const one = stickerSheetEdit(document, ["Punkt"], {
      ...DEFAULT_STICKER_SHEET,
      size: "custom",
      width: 20,
      height: 20,
      peel: "none",
      marks: false,
    });
    assert.equal(one.label, `Fill a sticker sheet with ${one.count} stickers`);
  });

  it("refuses a sheet that is wrong, larger than the artboard, or smaller than the sticker", () => {
    const document = sticker();
    assert.throws(
      () =>
        stickerSheetEdit(document, ["Probe"], {
          ...DEFAULT_STICKER_SHEET,
          gap: 0,
        }),
      /The sticker sheet is wrong/,
    );
    const small = onC1(
      [
        ["print", picture("Probe", 50, 50)],
        ["cut", shape("Kontur", circle(60, 60, 12))],
      ],
      [],
      { width: 200, height: 200, machine: "c1" as const },
    );
    assert.throws(
      () => stickerSheetEdit(small, ["Probe"]),
      /The sheet of 210 × 297 mm is larger than the artboard/,
    );
    assert.equal(
      germanRefusal(() => stickerSheetEdit(small, ["Probe"])),
      "Der Bogen von 210 × 297 mm ist größer als die Arbeitsfläche.",
    );
    assert.match(
      germanRefusal(() =>
        stickerSheetEdit(document, ["Probe"], {
          ...DEFAULT_STICKER_SHEET,
          cut: "through",
          peel: "border",
        }),
      ),
      /^Der Abziehrand des Stickers lässt sich nicht berechnen/,
    );
    assert.equal(
      germanRefusal(() =>
        stickerSheetEdit(document, ["Probe"], {
          ...DEFAULT_STICKER_SHEET,
          size: "custom",
          width: 30,
          height: 30,
        }),
      ),
      "Der Sticker ist größer als der Bogen innerhalb seiner Ränder.",
    );
    assert.throws(
      () =>
        stickerSheetEdit(document, ["Probe"], {
          ...DEFAULT_STICKER_SHEET,
          size: "custom",
          width: 30,
          height: 30,
        }),
      /The sticker is larger than the sheet/,
    );
    const lone = onC1([["cut", shape("Kontur", circle(60, 60, 5))]]);
    const one = stickerSheetEdit(lone, ["Kontur"], {
      ...DEFAULT_STICKER_SHEET,
      size: "custom",
      width: 22,
      height: 22,
      peel: "none",
      marks: false,
    });
    assert.equal(one.label, "Fill a sticker sheet with 1 sticker");
    assert.equal(
      stepLabel(one.label, "de"),
      "Stickerbogen mit 1 Sticker füllen",
    );
  });
});

describe("the sheet of a sticker sheet", () => {
  it("starts with the last choice, cut through with a peel tab, in German that fits", () => {
    const html = stickerSheetHtml("de");
    assert.match(
      html,
      /<option value="through" selected>Durchschneiden \(einzeln\)/,
    );
    assert.match(html, /Abziehhilfe/);
    assert.match(html, /<option value="tab" selected>Abziehlasche/);
    assert.match(html, /<option value="border">Abziehrand/);
    assert.match(html, /<option value="none">Keine/);
    assert.match(html, /name="marks" checked/);
    assert.match(html, /Teste beide Tiefen/);
    const kept = stickerSheetHtml("en", {
      ...DEFAULT_STICKER_SHEET,
      cut: "kiss",
      marks: false,
    });
    assert.match(kept, /<option value="kiss" selected>Kiss cut on the sheet/);
    assert.doesNotMatch(kept, /name="marks" checked/);
    assert.match(kept, /then the border of the sheet is cut through/);
  });

  it("keeps the last sheet, or the default where none or a wrong one is kept", () => {
    assert.deepEqual(rememberedSheet(null), DEFAULT_STICKER_SHEET);
    assert.deepEqual(rememberedSheet("{"), DEFAULT_STICKER_SHEET);
    assert.deepEqual(rememberedSheet('{"gap":-1}'), DEFAULT_STICKER_SHEET);
    assert.deepEqual(rememberedSheet('{"cut":"kiss","size":"a5"}'), {
      ...DEFAULT_STICKER_SHEET,
      cut: "kiss",
      size: "a5",
    });
  });

  it("shows the fields of a size of its own, the peel help and the border only where they count", () => {
    assert.deepEqual(
      stickerSheetShown({ size: "custom", cut: "through", peel: "border" }),
      { custom: true, peel: true, border: true },
    );
    assert.deepEqual(
      stickerSheetShown({ size: "a4", cut: "kiss", peel: "border" }),
      { custom: false, peel: false, border: false },
    );
    assert.match(
      stickerSheetHint({ cut: "through", peel: "border" }),
      /Weeding the rim first/,
    );
    assert.match(
      stickerSheetHint({ cut: "through", peel: "none" }, "de"),
      /loses Stück/,
    );
    assert.match(stickerSheetHint({ cut: "through" }), /small tab/);
    assert.match(
      stickerSheetHint({ cut: "kiss", peel: "tab" }),
      /kiss cut on the sheet/,
    );
  });

  it("reads the sheet from its fields, or says why not", () => {
    assert.deepEqual(
      readStickerSheet(
        {
          size: "custom",
          width: "100,5",
          height: "150",
          gap: "2",
          cut: "through",
          peel: "border",
          border: "2",
        },
        false,
        "de",
      ),
      {
        size: "custom",
        width: 100.5,
        height: 150,
        gap: 2,
        cut: "through",
        peel: "border",
        border: 2,
        marks: false,
      },
    );
    assert.deepEqual(
      readStickerSheet(
        {
          size: "a5",
          width: "x",
          gap: "3",
          cut: "kiss",
          peel: "tab",
          border: "x",
        },
        true,
      ),
      { ...DEFAULT_STICKER_SHEET, size: "a5", cut: "kiss" },
    );
    // A wrong border of a sheet that is kiss cut hides, and stops nothing.
    assert.deepEqual(
      readStickerSheet(
        { size: "a5", gap: "3", cut: "kiss", peel: "border", border: "x" },
        true,
      ),
      {
        ...DEFAULT_STICKER_SHEET,
        size: "a5",
        cut: "kiss",
        peel: "border",
      },
    );
    assert.equal(
      typeof readStickerSheet(
        { size: "a5", gap: "3", cut: "through", peel: "border", border: "x" },
        true,
      ),
      "string",
    );
    assert.match(
      readStickerSheet(
        {
          size: "custom",
          width: "5",
          height: "150",
          gap: "2",
          cut: "through",
          peel: "tab",
        },
        true,
        "de",
      ) as string,
      /20 bis 2000 mm je Seite/,
    );
  });

  it("opens from the contour section of the inspector on the artboard of the C1", () => {
    const document = sticker();
    const bounds = () => [48, 48, 72, 72] as const;
    const html = inspectorHtml(
      inspect(document, ["Kontur"], bounds, "de"),
      "de",
    );
    assert.match(html, /data-act="sticker-sheet"[^>]*>Stickerbogen …</);
    assert.match(html, /data-act="peel-tabs"[^>]*>Abziehlasche hinzufügen</);
    const laser = { ...document, artboard: { width: 615, height: 320 } };
    assert.doesNotMatch(
      inspectorHtml(inspect(laser, ["Kontur"], bounds)),
      /sticker-sheet/,
    );
  });
});

describe("the cut mode of a layer", () => {
  it("is chosen in the row of a layer that cuts on the C1, in place of the kerf", () => {
    const document = sticker();
    const rows = layerRows(document, textOf("de"));
    assert.match(
      rows,
      /data-act="cut-mode" aria-label="Wie der C1 cut schneidet"/,
    );
    assert.match(
      rows,
      /<option value="" selected>Material<\/option><option value="kiss">Halbschnitt<\/option><option value="through">Durchschnitt<\/option>/,
    );
    const laser = { ...document, artboard: { width: 615, height: 320 } };
    assert.doesNotMatch(layerRows(laser), /cut-mode/);
    assert.match(layerRows(laser), /data-act="kerf"/);
    const kiss = layerPatchEdit(document, "cut", { cutMode: "kiss" });
    assert.equal(kiss?.label, "Set the cut of cut to a kiss cut");
    assert.equal(
      stepLabel(kiss?.label as string, "de"),
      "cut im Halbschnitt schneiden",
    );
    const through = layerPatchEdit(document, "cut", { cutMode: "through" });
    assert.equal(
      stepLabel(through?.label as string, "de"),
      "cut durchschneiden",
    );
    const kissing = applyAll(document, kiss?.operations ?? []).document;
    const material = layerPatchEdit(kissing, "cut", { cutMode: undefined });
    assert.equal(
      stepLabel(material?.label as string, "de"),
      "cut schneiden, wie das Material sagt",
    );
    assert.throws(
      () =>
        applyAll(document, [
          {
            type: "update-layer",
            id: "cut",
            patch: { cutMode: "deep" as never },
          },
        ]),
      /kiss or through/,
    );
  });

  it("is set from the chat, and taken away with null", () => {
    const space: Workspace = {
      history: new History(sticker()),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "update_layer");
    assert.ok(tool);
    tool.run(space, { id: "cut", cutMode: "kiss" } as never);
    assert.equal(space.history.document.layers[1]?.cutMode, "kiss");
    tool.run(space, { id: "cut", cutMode: null } as never);
    assert.equal(space.history.document.layers[1]?.cutMode, undefined);
  });
});

describe("the tool that fills a sticker sheet", () => {
  it("fills one from the chat, with marks where the sticker is printed, the border from the window", async () => {
    const asked: unknown[] = [];
    const space: Workspace = {
      history: new History(sticker()),
      client: "Test agent",
      changed: () => {},
      geometry: async (request) => {
        asked.push(request);
        if (request.kind === "bleed") {
          return { unavailable: "no page" };
        }
        return {
          label: "Offset",
          operations: [
            {
              type: "add-object",
              layer: "cut",
              index: 0,
              object: shape("around", circle(60, 60, 14)),
            },
          ],
        };
      },
    };
    const tool = TOOLS.find((each) => each.name === "add_sticker_sheet");
    assert.ok(tool);
    const call = (args: Record<string, unknown>) =>
      tool.run(space, args as never) as Promise<Record<string, unknown>>;
    await assert.rejects(
      () => call({ ids: ["Probe"], size: "custom", width: 100 }),
      /takes a width and a height/,
    );
    await assert.rejects(
      () => call({ ids: ["Probe"], size: "custom" }),
      /takes a width and a height/,
    );
    const filled = await call({ ids: ["Probe"], size: "a5" });
    assert.equal(filled.turned, false);
    assert.ok((filled.stickers as number) > 10);
    assert.ok(
      space.history.document.layers.some(
        (each) => each.name === "Registration marks",
      ),
    );
    // Its picture bleeds first, where the window can.
    assert.deepEqual(asked, [{ kind: "bleed", ids: ["Probe"], reach: 3 }]);
    space.history.undo();
    const bordered = await call({
      ids: ["Kontur"],
      peel: "border",
      border: 2,
      marks: false,
      bleed: 0,
    });
    assert.ok((bordered.stickers as number) > 10);
    assert.deepEqual(asked.slice(1), [
      { kind: "contour", ids: ["Kontur"], distance: 2 },
    ]);
  });
});
