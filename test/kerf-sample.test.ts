import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, it } from "node:test";
import { pageKerf } from "../src/main/geometry.ts";
import { type Dialogs, Project } from "../src/main/project.ts";
import { sampleDocument } from "../src/main/sample.ts";
import { kitGeometry } from "../src/renderer/canvas/geometry.ts";
import type { Kit } from "../src/renderer/canvas/kit.ts";
import { outlinesHere } from "../src/renderer/combiner.ts";
import { kerfEdit } from "../src/renderer/tools/kerf.ts";
import {
  generatorPath,
  PART_DEFAULTS,
} from "../src/shared/document/generator.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  IDENTITY,
  withOnly,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  type Bounds,
  boundsOf,
  moved,
  outlinesOf,
  type Point,
} from "../src/shared/document/region.ts";
import { SINGLE_LINE_FAMILIES } from "../src/shared/document/single-line.ts";
import { importSvg } from "../src/shared/document/svg-import.ts";
import { tabbedPolylines } from "../src/shared/document/tabs.ts";
import { readXs } from "../src/shared/document/xs-import.ts";
import { solidParts } from "../src/shared/solid/parts.ts";
import { tempFolder } from "./temp.ts";

const require = createRequire(import.meta.url);
const kit = await (
  require("canvaskit-wasm") as (options: {
    locateFile(file: string): string;
  }) => Promise<Kit>
)({ locateFile: (file) => require.resolve(`canvaskit-wasm/bin/${file}`) });
/** The window, which makes up for the kerf as the export asks it, with the real CanvasKit. */
const outlines = outlinesHere(kitGeometry(kit));

const KERF = 0.15;

/** The box of a line: its middle, its width and its height. */
interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const boxOf = (line: readonly Point[]): Box => {
  const { x, y, width, height } = boundsOf([line]) as Box;
  return { x: x + width / 2, y: y + height / 2, width, height };
};

/** What a file has a machine follow: the box of each closed line, and how many open ones. */
interface Lines {
  readonly closed: readonly Box[];
  readonly open: number;
}

/** The lines of the shapes of a file as Promptline reads them back. */
function linesOf(objects: readonly DrawObject[]): Lines {
  const all = objects.map((object) => outlinesOf(object, false));
  return {
    closed: all.flatMap(({ loops }) => loops.map(boxOf)),
    open: all.reduce((sum, { lines }) => sum + lines.length, 0),
  };
}

/** The polylines of a DXF of ours, whose lines are more than an import takes. */
function dxfLines(dxf: string): Lines {
  const rows = dxf.split(/\r?\n/);
  const lines: { closed: boolean; points: [number, number][] }[] = [];
  let at = "";
  for (let row = 0; row + 1 < rows.length; row += 2) {
    const [code, value = ""] = [rows[row]?.trim(), rows[row + 1]];
    if (code === "0") {
      at = value;
      if (at === "POLYLINE") {
        lines.push({ closed: false, points: [] });
      }
      continue;
    }
    const line = lines.at(-1);
    if (line && at === "POLYLINE" && code === "70") {
      line.closed = value.trim() === "1";
    } else if (line && at === "VERTEX" && code === "10") {
      line.points.push([Number(value), 0]);
    } else if (line && at === "VERTEX" && code === "20") {
      (line.points.at(-1) as [number, number])[1] = Number(value);
    }
  }
  return {
    closed: lines
      .filter((line) => line.closed)
      .map((line) => boxOf(line.points)),
    open: lines.filter((line) => !line.closed).length,
  };
}

/** The document in each file that the export writes of it: as SVG, as DXF and for xTool Studio. */
async function exported(document: Document): Promise<Record<string, Lines>> {
  const folder = tempFolder("promptline-kerf-sample-");
  const project = (file: string) =>
    new Project(
      new History(document),
      {
        exportTo: async () => path.join(folder, file),
        folder: async () => folder,
        failed: async (message: string, detail: string) =>
          assert.fail(`${message} ${detail}`),
        withoutValues: async () => true,
        warned: async () => {},
      } as unknown as Dialogs,
      "0.1.0",
      () => {},
      undefined,
      undefined,
      undefined,
      pageKerf((request, asked) => kerfEdit(asked, outlines, request.ids)),
    );
  await project("clock.svg").export();
  await project("clock.dxf").export();
  const [xs = ""] = (await project("clock").saveXtool()) ?? [];
  const drawn = (shapes: readonly object[]) =>
    linesOf(
      shapes.map(
        (each) => ({ transform: IDENTITY, ...each }) as unknown as DrawObject,
      ),
    );
  const read = (file: string) => readFileSync(path.join(folder, file), "utf8");
  return {
    svg: drawn(importSvg(read("clock.svg")).shapes),
    dxf: dxfLines(read("clock.dxf")),
    xs: linesOf(Object.values(readXs(readFileSync(xs)).document.objects)),
  };
}

describe("the kerf of the sample project", () => {
  it("leaves as many holes and tabs in every file as it has without, each cut on the side of its waste", async () => {
    const whole = await sampleDocument("en");
    const cut = whole.layers.find((layer) => layer.process === "cut");
    const sample = withOnly(whole, cut?.objects ?? []);
    assert.equal(cut?.kerf, KERF);
    const plain = applyAll(sample, [
      { type: "update-layer", id: cut?.id ?? "", patch: { kerf: undefined } },
    ]).document;
    const [before, after] = [await exported(plain), await exported(sample)];
    const parts = solidParts(sample);
    // The bores, the spokes and the slots of the wheels, the hands and the pendulum.
    assert.ok(parts.reduce((sum, part) => sum + part.holes, 0) > 25);
    const sizes = (lines: Lines) =>
      lines.closed
        .map(({ width, height }) => [width, height])
        .sort(([a = 0, b = 0], [c = 0, d = 0]) => a - c || b - d);
    for (const format of ["svg", "dxf", "xs"]) {
      const [one, two] = [before[format] as Lines, after[format] as Lines];
      assert.equal(two.closed.length, one.closed.length, `${format}: closed`);
      assert.equal(two.open, one.open, `${format}: open, as between tabs`);
      // Every file has the lines of the SVG, whose places are those of the drawing.
      const wanted = sizes(after.svg as Lines);
      sizes(two).forEach((size, at) => {
        assert.ok(
          size.every((mm, axis) => {
            return Math.abs(mm - (wanted[at]?.[axis] ?? 0)) < 0.03;
          }),
          `${format}: ${size} instead of ${wanted[at]}`,
        );
      });
    }
    /** How much wider and higher than a line the line of the SVG is that lies nearest to it. */
    const grown = (line: readonly Point[]) => {
      const box = boxOf(line);
      const away = (other: Box) =>
        Math.hypot(
          other.x - box.x,
          other.y - box.y,
          other.width - box.width,
          other.height - box.height,
        );
      const nearest = (after.svg as Lines).closed.reduce((best, each) =>
        away(each) < away(best) ? each : best,
      );
      return [nearest.width - box.width, nearest.height - box.height];
    };
    for (const part of parts) {
      const by = grown(part.outline);
      const tabs = sample.objects[part.id]?.tabs;
      // The dial is open lines between its tabs; the comb tells the kerf, cut as drawn.
      const wanted = part.name === "Test comb" ? 0 : KERF;
      assert.ok(
        tabs?.count === 4 || by.every((mm) => Math.abs(mm - wanted) < 0.02),
        `${part.name} grew by ${by}`,
      );
      for (const hole of part.holeLines) {
        // A hole with sharp corners loses a little more there.
        const less = grown(hole);
        assert.ok(
          less.every((mm) => mm < -KERF + 0.02 && mm > -0.4),
          `A hole of ${part.name} grew by ${less}`,
        );
      }
    }
  });
});

/** An object to cut on the one layer of a drawing, with a kerf of 0.2 mm. */
function cutting(
  objects: readonly (Partial<DrawObject> & Record<string, unknown>)[],
): Document {
  return applyAll(createDocument(), [
    {
      type: "update-layer",
      id: "layer-1",
      patch: { process: "cut", kerf: 0.2 },
    },
    ...objects.map(
      (object, index): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index,
        object: {
          name: object.id,
          transform: IDENTITY,
          style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
          process: null,
          ...object,
        } as unknown as DrawObject,
      }),
    ),
  ]).document;
}

/** The boxes of the closed lines of each object once the kerf is made up for, as left, top, right and bottom. */
async function cutLines(
  document: Document,
  only: readonly string[] = [],
): Promise<Record<string, number[][]>> {
  const made = await kerfEdit(document, outlines, only);
  const after = applyAll(document, made?.operations ?? []).document;
  return Object.fromEntries(
    Object.values(after.objects).map((object) => [
      object.id,
      outlinesOf(object).loops.map((loop) => {
        const { x, y, width, height } = boundsOf([loop]) as Bounds;
        return [x, y, x + width, y + height].map(
          (mm) => Math.round(mm * 100) / 100 + 0,
        );
      }),
    ]),
  );
}

const rect = (
  id: string,
  [x, y, width, height]: readonly [number, number, number, number],
  extra: Record<string, unknown> = {},
) => ({
  id,
  kind: "rect" as const,
  transform: [1, 0, 0, 1, x, y] as const,
  width,
  height,
  cornerRadius: 0,
  ...extra,
});
/** A closed rectangle as path data, clockwise. */
const square = (x: number, y: number, width: number, height = width) =>
  `M${x} ${y}h${width}v${height}h${-width}Z`;

describe("what the kerf moves", () => {
  it("is every hole inwards, whichever way it runs, in the path of its part or an object of its own", async () => {
    const lines = await cutLines(
      cutting([
        {
          id: "part",
          kind: "path",
          d: `${square(0, 0, 40, 30)}${square(2, 2, 10)}`,
        },
        rect("bore", [20, 5, 4, 4]),
        // What a hole of the part holds is a part again.
        rect("island", [4, 4, 5, 5]),
        rect("beside", [60, 0, 10, 10]),
      ]),
    );
    assert.deepEqual(lines, {
      part: [
        [-0.1, -0.1, 40.1, 30.1],
        [2.1, 2.1, 11.9, 11.9],
      ],
      bore: [[20.1, 5.1, 23.9, 8.9]],
      island: [[3.9, 3.9, 9.1, 9.1]],
      beside: [[59.9, -0.1, 70.1, 10.1]],
    });
  });

  it("tells the parts of one path apart where some lie in another shape", async () => {
    const lines = await cutLines(
      cutting([
        rect("plate", [0, 0, 40, 30]),
        {
          id: "both",
          kind: "path",
          transform: [1, 0, 0, 1, 1, 1],
          d: `${square(1, 1, 10)}${square(50, 1, 10)}${square(52, 3, 4)}`,
        },
      ]),
    );
    assert.deepEqual(lines.both, [
      [2.1, 2.1, 11.9, 11.9],
      [50.9, 1.9, 61.1, 12.1],
      [53.1, 4.1, 56.9, 7.9],
    ]);
  });

  it("keeps a hole narrower than the cut as it is drawn, and a shape of nothing else", async () => {
    const lines = await cutLines(
      cutting([
        {
          id: "part",
          kind: "path",
          d: `${square(0, 0, 40, 30)}${square(2, 2, 0.15, 10)}${square(5, 2, 10)}`,
        },
        rect("slit", [20, 5, 0.1, 10]),
      ]),
    );
    assert.deepEqual(lines.part, [
      [-0.1, -0.1, 40.1, 30.1],
      [2, 2, 2.15, 12],
      [5.1, 2.1, 14.9, 11.9],
    ]);
    assert.deepEqual(lines.slit, [[20, 5, 20.1, 15]]);
  });

  it("grows a part that shares a line with another, or lies across it, as a part", async () => {
    const lines = await cutLines(
      cutting([
        rect("left", [0, 0, 10, 10]),
        // Its line starts on that of the other, whose inside begins there.
        { id: "right", kind: "path", d: "M10 4V10H20V0H10Z" },
        { id: "edge", kind: "path", d: "M2 8H6V12H2Z" },
      ]),
    );
    assert.deepEqual(lines, {
      left: [[-0.1, -0.1, 10.1, 10.1]],
      right: [[9.9, -0.1, 20.1, 10.1]],
      edge: [[1.9, 7.9, 6.1, 12.1]],
    });
  });

  it("grows the parts of a kit that tabs hold in their card, and shrinks their holes", async () => {
    const tabs = { count: 2, width: 1 };
    const document = cutting([
      rect("card", [0, 0, 60, 40]),
      { id: "wheel", kind: "path", d: square(5, 5, 20), tabs },
      rect("bore", [10, 10, 4, 4]),
      rect("eye", [50, 5, 4, 4]),
    ]);
    const lines = await cutLines(document);
    assert.deepEqual(lines, {
      card: [[-0.1, -0.1, 60.1, 40.1]],
      wheel: [[4.9, 4.9, 25.1, 25.1]],
      bore: [[10.1, 10.1, 13.9, 13.9]],
      eye: [[50.1, 5.1, 53.9, 8.9]],
    });
  });

  it("keeps the tabs of a shape where they are drawn", async () => {
    const tabs = { count: 3, width: 2 };
    const document = cutting([
      rect("panel", [10, 10, 40, 30], { tabs, cornerRadius: 4 }),
      {
        id: "disc",
        kind: "ellipse",
        transform: [1, 0, 0, 1, 100, 60],
        radiusX: 30,
        radiusY: 30,
        tabs,
      },
      {
        id: "ring",
        kind: "path",
        d: `M150 10 L190 10 L190 50 L150 50 Z ${square(160, 20, 12)}`,
        tabs,
      },
    ]);
    const made = await kerfEdit(document, outlines);
    const after = applyAll(document, made?.operations ?? []).document;
    for (const id of ["panel", "disc", "ring"]) {
      const [one, two] = [document, after].map((each) => {
        const object = each.objects[id] as DrawObject;
        assert.deepEqual(object.tabs, tabs);
        return tabbedPolylines(object, tabs)?.map(({ points }) =>
          points.map((point) => moved(object.transform, point)),
        );
      });
      assert.equal(two?.length, one?.length);
      // Each end of a line beside a gap lies where it was drawn, moved by the kerf alone.
      const ends = (lines: Point[][] | undefined) =>
        (lines ?? []).flatMap((line) => [line[0], line.at(-1)] as Point[]);
      for (const end of ends(two)) {
        const nearest = Math.min(
          ...ends(one).map(([x, y]) => Math.hypot(x - end[0], y - end[1])),
        );
        assert.ok(nearest < 0.5, `${id}: ${nearest} mm away`);
      }
    }
  });

  it("unites letters that touch, and shrinks those cut out of a plate", async () => {
    const letters = {
      kind: "text" as const,
      text: "oo",
      fontFamily: "Inter",
      fontSize: 10,
      // Two letters that overlap, each with its counter the other way round.
      d: "M0 0H10V10H0ZM3 3V7H7V3ZM9 0H19V10H9ZM12 3V7H16V3Z",
    };
    const alone = await cutLines(cutting([{ id: "t", ...letters }]));
    assert.deepEqual(
      alone.t?.sort(([a = 0], [b = 0]) => a - b),
      [
        [-0.1, -0.1, 19.1, 10.1],
        [3.1, 3.1, 6.9, 6.9],
        [12.1, 3.1, 15.9, 6.9],
      ],
    );
    const plate = await cutLines(
      cutting([
        rect("plate", [-5, -5, 40, 30]),
        { id: "t", ...letters },
        // The single strokes of a font to engrave are no outlines to move.
        {
          id: "line",
          ...letters,
          fontFamily: SINGLE_LINE_FAMILIES[0] ?? "",
          transform: [1, 0, 0, 1, 50, 0],
          d: "M0 0L5 5L0 10",
        },
        // Nor has a text whose font isn't there any.
        { id: "none", ...(({ d: _d, ...rest }) => rest)(letters) },
      ]),
    );
    assert.deepEqual(
      plate.t?.sort(([a = 0], [b = 0]) => a - b),
      [
        [0.1, 0.1, 18.9, 9.9],
        [2.9, 2.9, 7.1, 7.1],
        [11.9, 2.9, 16.1, 7.1],
      ],
    );
    assert.deepEqual([plate.line, plate.none], [[], []]);
    // Letters whose small counter the cut would close keep it.
    const small = await cutLines(
      cutting([
        {
          id: "t",
          ...letters,
          d: "M0 0H10V10H0ZM3 3V7H3.1V3ZM9 0H19V10H9ZM12 3V7H16V3Z",
        },
      ]),
    );
    assert.equal(small.t?.length, 3);
  });

  it("leaves a comb that tells the kerf as it is, and takes the objects asked for among all", async () => {
    const generator = PART_DEFAULTS.comb;
    const document = cutting([
      { id: "comb", kind: "path", d: generatorPath(generator), generator },
      rect("plate", [100, 0, 40, 30]),
      rect("bore", [110, 5, 4, 4]),
      { id: "open", kind: "path", d: "M0 60H10V70H0" },
    ]);
    const all = await kerfEdit(document, outlines);
    const ids = (made: typeof all) =>
      made?.operations.flatMap((operation) =>
        operation.type === "remove-object" ? [operation.id] : [],
      );
    assert.deepEqual(ids(all), ["plate", "bore"]);
    let heard = 0;
    const bore = await kerfEdit(document, outlines, ["bore"], () => {
      heard += 1;
    });
    assert.deepEqual(ids(bore), ["bore"]);
    assert.equal(heard, 1);
    assert.deepEqual((await cutLines(document, ["bore"])).bore, [
      [110.1, 5.1, 113.9, 8.9],
    ]);
    // What a hidden layer cuts lies round nothing, as no file takes it.
    const hidden = applyAll(document, [
      {
        type: "add-layer",
        index: 1,
        layer: {
          id: "hidden",
          name: "Hidden",
          visible: false,
          locked: false,
          process: "cut",
          objects: [],
        },
      },
      { type: "move-object", id: "plate", layer: "hidden", index: 0 },
    ]).document;
    assert.deepEqual((await cutLines(hidden, ["bore"])).bore, [
      [109.9, 4.9, 114.1, 9.1],
    ]);
  });

  it("shrinks a hole that an export or xTool Studio takes without its part", async () => {
    const folder = tempFolder("promptline-kerf-only-");
    const opened: string[] = [];
    const document = cutting([
      rect("plate", [0, 0, 40, 30]),
      rect("bore", [10, 5, 4, 4]),
    ]);
    const project = (of: Document) =>
      new Project(
        new History(of),
        {
          exportTo: async () => path.join(folder, "bore.svg"),
          save: async () => path.join(folder, "Plate.promptline"),
          withoutValues: async () => true,
          warned: async () => {},
        } as unknown as Dialogs,
        "0.1.0",
        () => {},
        undefined,
        undefined,
        undefined,
        pageKerf((request, asked) => kerfEdit(asked, outlines, request.ids)),
        (file) => {
          opened.push(file);
          return null;
        },
      );
    const plate = project(document);
    assert.equal(await plate.export(["bore"]), true);
    const svg = importSvg(
      readFileSync(path.join(folder, "bore.svg"), "utf8"),
    ).shapes;
    const xs = async (of: Project) => {
      assert.ok(await of.openInXtool(undefined, ["bore"]));
      return Object.values(
        readXs(readFileSync(opened.at(-1) ?? "")).document.objects,
      );
    };
    for (const shapes of [svg, await xs(plate)]) {
      const { closed } = linesOf(shapes as unknown as DrawObject[]);
      assert.equal(closed.length, 1);
      assert.ok(Math.abs((closed[0]?.width ?? 0) - 3.8) < 0.01);
    }
    // Without a kerf, the file takes the hole alone as it is drawn.
    const plain = applyAll(document, [
      { type: "update-layer", id: "layer-1", patch: { kerf: undefined } },
    ]).document;
    const { closed } = linesOf(await xs(project(plain)));
    assert.deepEqual(
      closed.map(({ width }) => Math.round(width * 100) / 100),
      [4],
    );
  });
});
