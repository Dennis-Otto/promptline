import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { styleOn } from "../src/shared/document/import-plan.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Matrix,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { parsePath } from "../src/shared/document/path-data.ts";
import { outlinesOfData, type Point } from "../src/shared/document/region.ts";
import { documentSvg } from "../src/shared/document/svg.ts";
import { svgFilesEdit } from "../src/shared/document/svg-files.ts";
import { importSvg } from "../src/shared/document/svg-import.ts";
import {
  evenOdd,
  evenOddParts,
  reversedPart,
  turningOf,
} from "../src/shared/document/winding.ts";
import { documentXs } from "../src/shared/document/xs.ts";
import { readXs } from "../src/shared/document/xs-import.ts";
import { cpuClock } from "./cpu-time.ts";

/** The made-up ornament: a ball with a star and letters cut out, a ring and a plate, every part turning the same way. */
const BALL = readFileSync(
  new URL("fixtures/evenodd-ball.svg", import.meta.url),
  "utf8",
);

/**
 * How often the outlines of path data wind round a point, as the canvas, the SVG and
 * xTool Studio count it to fill: 0 for a hole, anything else for what is filled.
 */
function winding(
  d: string,
  [x, y]: Point,
  matrix: Matrix = [1, 0, 0, 1, 0, 0],
) {
  let count = 0;
  for (const loop of outlinesOfData(d, matrix, true).loops) {
    loop.forEach(([x0, y0], at) => {
      const [x1, y1] = loop[(at + 1) % loop.length] as Point;
      const side = (x1 - x0) * (y - y0) - (x - x0) * (y1 - y0);
      if (y0 <= y && y1 > y && side > 0) {
        count += 1;
      } else if (y0 > y && y1 <= y && side < 0) {
        count -= 1;
      }
    });
  }
  return count;
}

/** Places in the ball, in the mm of the file: what is filled, and what is a hole. */
const FILLED: Point[] = [
  [20, 65], // the ball
  [35, 80], // the island in the O
  [52, 80], // the island in the D
];
const HOLES: Point[] = [
  [50, 45], // the star
  [35, 73.5], // the O
  [47.5, 80], // the D
  [63.5, 80], // the L
];

describe("the way the parts of a path turn", () => {
  it("turns the holes against their outlines, as the rule of even and odd fills them", () => {
    // Two squares, one in the other, both clockwise: the winding fills the inner one too.
    const same = "M0 0 L10 0 L10 10 L0 10 Z M2 2 L8 2 L8 8 L2 8 Z";
    assert.equal(winding(same, [5, 5]), 2);
    const turned = evenOdd(same);
    assert.equal(winding(turned, [5, 5]), 0);
    assert.equal(winding(turned, [1, 1]), 1);
    assert.equal(
      turned,
      "M 0 0 L 10 0 L 10 10 L 0 10 Z M 2 2 L 2 8 L 8 8 L 8 2 Z",
    );
    // An outline drawn the other way turns round, an island in the hole as an outline.
    const all = evenOddParts(
      parsePath(
        "M0 0 L0 10 L10 10 L10 0 Z M2 2 L8 2 L8 8 L2 8 Z M4 4 L6 4 L6 6 L4 6 Z M20 0 L30 0",
      ) ?? [],
    );
    // The outline turned clockwise, the hole the other way, the island in it clockwise.
    assert.equal(all.turned, 2);
    const loops = all.parts
      .filter((part) => part.closed)
      .map((part) =>
        Math.sign(
          turningOf(part.anchors.map((anchor) => anchor.at) as Point[]),
        ),
      );
    assert.deepEqual(loops, [1, -1, 1]);
    assert.equal(all.parts.at(-1)?.closed, false);
    // Right already, not a path, or open: as it was.
    assert.equal(evenOdd(turned), turned);
    assert.equal(evenOdd("nothing"), "nothing");
    assert.equal(evenOdd("M0 0 L10 0"), "M0 0 L10 0");
    // A closed part without an area, or of one point, turns nowhere.
    assert.equal(
      evenOddParts(parsePath("M0 0 L10 0 Z M5 5 Z") ?? []).turned,
      0,
    );
  });

  it("turns a traced drawing of 5,000 parts at once, not each by every other one", () => {
    // Rings of three circles in each other, all of them turning the same way.
    const circle = (x: number, y: number, r: number) =>
      `M${Array.from({ length: 40 }, (_, at) => {
        const angle = (at * Math.PI) / 20;
        return `${(x + r * Math.cos(angle)).toFixed(3)} ${(y + r * Math.sin(angle)).toFixed(3)}`;
      }).join("L")}Z`;
    const d = Array.from({ length: 1667 }, (_, at) => {
      const [x, y] = [(at % 41) * 10, Math.floor(at / 41) * 10];
      return circle(x, y, 4) + circle(x, y, 3) + circle(x, y, 2);
    }).join("");
    const spent = cpuClock();
    const made = evenOddParts(parsePath(d) ?? []);
    const took = spent();
    // The circle in the middle of each three is a hole, and turns.
    assert.equal(made.parts.length, 5001);
    assert.equal(made.turned, 1667);
    // Half a minute where each part is asked for every other, well under a second here.
    assert.ok(took < 10_000, `${took} ms`);
  });

  it("runs a part the other way round, its handles on their other sides", () => {
    const [curve] = parsePath("M0 0 C1 2 3 4 5 5 L9 9") ?? [];
    assert.ok(curve);
    assert.deepEqual(reversedPart(curve), {
      closed: false,
      anchors: [
        { at: [9, 9] },
        { at: [5, 5], out: [3, 4] },
        { at: [0, 0], in: [1, 2] },
      ],
    });
    const [loop] = parsePath("M0 0 L4 0 C4 2 2 4 0 4 Z") ?? [];
    assert.ok(loop);
    assert.deepEqual(reversedPart(loop).anchors[0], loop.anchors[0]);
    assert.equal(reversedPart(loop).anchors.length, loop.anchors.length);
  });
});

describe("an SVG file filled by the rule of even and odd", () => {
  it("keeps its holes open, by the rule in a class, an attribute or a style", () => {
    const { shapes } = importSvg(BALL);
    assert.deepEqual(
      shapes.map((shape) => shape.name),
      ["Probe ball", "Probe ring", "Probe plate"],
    );
    const [ball, ring, plate] = shapes.map(
      (shape) => shape as Extract<typeof shape, { kind: "path" }>,
    );
    assert.ok(ball && ring && plate);
    for (const point of FILLED) {
      assert.notEqual(winding(ball.d, point, ball.transform), 0, `${point}`);
    }
    for (const point of HOLES) {
      assert.equal(winding(ball.d, point, ball.transform), 0, `${point}`);
    }
    assert.equal(winding(ring.d, [50, 18], ring.transform), 0);
    assert.equal(winding(ring.d, [45, 18], ring.transform), 1);
    assert.equal(winding(plate.d, [50, 113], plate.transform), 0);
    assert.equal(winding(plate.d, [42, 113], plate.transform), 1);
    // As the file has them, every part turns the same way, so the winding fills the holes.
    const raw = /class="cls-1"[^>]* d="([^"]+)"/.exec(BALL)?.[1] as string;
    assert.notEqual(winding(raw, [50, 45]), 0);
    // Every part is still there.
    assert.equal((ball.d.match(/M/g) ?? []).length, 7);
  });

  it("fills by the winding where a part says nonzero, and inherits the rule of its group", () => {
    const square = "M0 0 L10 0 L10 10 L0 10 Z M2 2 L8 2 L8 8 L2 8 Z";
    const { shapes } = importSvg(
      `<svg viewBox="0 0 10 10" width="10mm" height="10mm"><g fill-rule="evenodd"><path d="${square}"/><path style="fill-rule: NonZero" d="${square}"/><path fill-rule="inherit" d="${square}"/><polygon fill-rule="bogus" points="0,0 10,0 10,10 0,10"/></g><path d="${square}"/></svg>`,
    );
    const holes = shapes.map((shape) =>
      shape.kind === "path" ? winding(shape.d, [5, 5]) : null,
    );
    assert.deepEqual(holes, [0, 2, 0, 1, 2]);
  });
});

describe("a drawing placed on a layer", () => {
  it("is outlines without a fill on a layer that cuts or scores, and as painted elsewhere", () => {
    const filled = { fill: "#1a1a1a", stroke: null, strokeWidth: 0.3 };
    assert.deepEqual(styleOn(filled, "cut"), {
      fill: null,
      stroke: "#1a1a1a",
      strokeWidth: 0.1,
    });
    assert.deepEqual(
      styleOn(
        { fill: "#ffffff", stroke: "#ff0000", strokeWidth: 0.5 },
        "score",
      ),
      { fill: null, stroke: "#ff0000", strokeWidth: 0.5 },
    );
    assert.deepEqual(
      styleOn({ fill: null, stroke: null, strokeWidth: 0 }, "cut"),
      {
        fill: null,
        stroke: "#000000",
        strokeWidth: 0.1,
      },
    );
    assert.equal(styleOn(filled, "engrave-vector"), filled);
    assert.equal(styleOn(filled, "none"), filled);
  });

  it("takes the process of its layer: lines to cut, a fill to engrave", () => {
    const base = applyAll(createDocument({ width: 300, height: 200 }), [
      {
        type: "update-layer",
        id: "layer-1",
        patch: { process: "engrave-vector", name: "Gravur" },
      },
    ] as Operation[]).document;
    const file = [{ name: "Probe.svg", markup: BALL }];
    // Onto a new layer that cuts, with no fill, so that each outline shows.
    const cut = applyAll(base, [
      ...svgFilesEdit(base, file, 100).operations,
    ]).document;
    const cutting = cut.layers.find((layer) => layer.process === "cut");
    assert.ok(cutting && cutting.objects.length === 3);
    for (const id of cutting.objects) {
      const object = cut.objects[id] as DrawObject;
      assert.equal(object.process, null);
      assert.equal(object.style.fill, null);
      assert.ok(object.style.stroke);
    }
    // Onto the layer named, which engraves: filled, the holes open.
    const engraved = applyAll(base, [
      ...svgFilesEdit(base, file, 100, { layer: "Gravur" }).operations,
    ]).document;
    const ball = Object.values(engraved.objects).find((object) =>
      object.name.endsWith("Probe ball"),
    ) as DrawObject & { kind: "path" };
    assert.equal(ball.style.fill, "#1a1a1a");
  });
});

/** How much the ornament, 106 mm high in its file, is scaled to be 100 mm. */
const SCALE = 100 / 106;

/** The ornament placed by the chat at 100 mm, on a layer that engraves it filled, or that cuts it. */
function placed(process: "engrave-vector" | "cut"): Document {
  const base = applyAll(createDocument({ width: 615, height: 320 }), [
    { type: "update-layer", id: "layer-1", patch: { process } },
  ] as Operation[]).document;
  return applyAll(base, [
    ...svgFilesEdit(base, [{ name: "Probe.svg", markup: BALL }], 100, {
      layer: "layer-1",
    }).operations,
  ]).document;
}

describe("the export of a drawing with holes", () => {
  it("keeps every inner outline for xTool Studio, turned so that its holes stay open", () => {
    for (const process of ["engrave-vector", "cut"] as const) {
      const document = placed(process);
      let counter = 0;
      const { bytes } = documentXs(document, "Probe", 0, () => {
        counter += 1;
        return `id-${counter}`;
      });
      const files = unzipSync(bytes);
      const name = Object.keys(files).find((each) =>
        /displays-0\.json$/.test(each),
      ) as string;
      const { displays } = JSON.parse(strFromU8(files[name] as Uint8Array)) as {
        displays: {
          name: string;
          x: number;
          y: number;
          dPath: string;
          fillRule: string;
          isCompoundPath: boolean;
          isFill: boolean;
        }[];
      };
      const ball = displays.find((each) =>
        each.name.endsWith("Probe ball"),
      ) as (typeof displays)[0];
      // All seven outlines in one compound path, which xTool Studio fills by the winding.
      assert.equal((ball.dPath.match(/M/g) ?? []).length, 7);
      assert.equal(ball.isCompoundPath, true);
      assert.equal(ball.fillRule, "nonzero");
      assert.equal(ball.isFill, process === "engrave-vector");
      // The star is a hole where xTool Studio fills it, the ball around it filled.
      // From the top left corner of the ball, at 10, 25 in its file.
      assert.equal(winding(ball.dPath, [40 * SCALE, 20 * SCALE]), 0);
      assert.notEqual(winding(ball.dPath, [10 * SCALE, 40 * SCALE]), 0);
    }
  });

  it("keeps every inner outline in the SVG, which fills by the winding too", () => {
    const { svg } = documentSvg(placed("engrave-vector"));
    const d = /data-name="Probe Probe ball"[^>]* d="([^"]+)"/.exec(svg)?.[1];
    assert.ok(d);
    assert.equal((d.match(/M/g) ?? []).length, 7);
    assert.doesNotMatch(svg, /fill-rule/);
    const [ball] = importSvg(svg).shapes.filter((shape) =>
      shape.name.endsWith("Probe ball"),
    );
    assert.ok(ball?.kind === "path");
    const box = outlinesOfData(ball.d, ball.transform).loops[0] as Point[];
    const left = Math.min(...box.map(([x]) => x));
    const top = Math.min(...box.map(([, y]) => y));
    assert.equal(
      winding(ball.d, [left + 40 * SCALE, top + 20 * SCALE], ball.transform),
      0,
    );
    assert.notEqual(
      winding(ball.d, [left + 10 * SCALE, top + 40 * SCALE], ball.transform),
      0,
    );
  });
});

describe("a project of xTool Studio filled by the rule of even and odd", () => {
  it("keeps its holes open, and a path it fills by the winding as it is", () => {
    // Two squares, one in the other, both clockwise.
    const frame = "M0 0 L40 0 L40 40 L0 40 Z M10 10 L30 10 L30 30 L10 30 Z";
    const project = (fillRule: string) =>
      zipSync(
        Object.fromEntries(
          Object.entries({
            "project.json": { activeCanvasId: "c1" },
            "canvases/c1.json": { id: "c1", groupData: {} },
            "canvases/c1/displays-0.json": {
              canvasId: "c1",
              displays: [
                {
                  id: "d1",
                  type: "PATH",
                  transform: [1, 0, 0, 1, 0, 0],
                  dPath: frame,
                  fillRule,
                  layerColor: "#FF0000",
                },
              ],
            },
          }).map(([name, value]) => [name, strToU8(JSON.stringify(value))]),
        ),
      );
    const read = (fillRule: string) => {
      const object = Object.values(
        readXs(project(fillRule)).document.objects,
      )[0];
      assert.ok(object?.kind === "path");
      return object;
    };
    const evenodd = read("evenodd");
    assert.equal(winding(evenodd.d, [20, 20], evenodd.transform), 0);
    assert.equal(winding(evenodd.d, [5, 5], evenodd.transform), 1);
    const nonzero = read("nonzero");
    assert.equal(winding(nonzero.d, [20, 20], nonzero.transform), 2);
  });
});
