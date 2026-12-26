import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inlineWork } from "../src/main/work/jobs.ts";
import { unit } from "../src/shared/document/cubics.ts";
import { exactEdit, exactParts } from "../src/shared/document/exact.ts";
import { History } from "../src/shared/document/history.ts";
import { inkOf, onWhite, shapeInk } from "../src/shared/document/ink.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  type Draft,
  type Point,
  parsePath,
  toPathData,
} from "../src/shared/document/path-data.ts";
import { roundCurves } from "../src/shared/document/round-curves.ts";
import { vectorized } from "../src/shared/document/vectorize.ts";

/** How far a point lies from a line between two others. */
function toLine([x, y]: Point, [ax, ay]: Point, [bx, by]: Point): number {
  const [dx, dy] = [bx - ax, by - ay];
  const along = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1);
  const t = Math.min(1, Math.max(0, along));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

const [W, H] = [300, 300];

/**
 * A sign as a picture model draws one: a ring that is a little oval, a bar across it, a
 * hole to hang it by, and strokes that go from the bar to the ring as letters do.
 */
function sign(x: number, y: number): boolean {
  const oval = Math.hypot((x - 150) / 1.015, (y - 150) * 1.0);
  const inRing = oval < 140 && oval > 124;
  const hole = Math.hypot(x - 150, y - 18) < 3.4;
  const bar = Math.abs(y - 200) < 5 && oval < 130;
  const stroke = (from: Point, to: Point) =>
    toLine([x, y], from, to) < 6 && oval < 130;
  return (
    (inRing ||
      bar ||
      stroke([110, 200], [80, 40]) ||
      stroke([170, 200], [200, 120]) ||
      stroke([200, 120], [230, 200]) ||
      // One that bends from the ring to the ring, as a wide U.
      (Math.abs(Math.hypot(x - 150, y - 60) - 75) < 6 && oval < 130)) &&
    !hole
  );
}

/** A picture in RGBA of what a test of its points says, each pixel by 16 of them, in a colour on nothing or on a paper. */
function drawn(
  inside: (x: number, y: number) => boolean,
  colour: readonly number[] = [214, 178, 130],
  paper?: readonly number[],
): Uint8Array {
  const rgba = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      let share = 0;
      for (let part = 0; part < 16; part += 1) {
        share += inside(
          x + ((part % 4) + 0.5) / 4,
          y + (Math.floor(part / 4) + 0.5) / 4,
        )
          ? 1 / 16
          : 0;
      }
      const at = (y * W + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        const own = colour[channel] as number;
        rgba[at + channel] = paper
          ? own * share + (paper[channel] as number) * (1 - share)
          : own;
      }
      rgba[at + 3] = paper ? 255 : 255 * share;
    }
  }
  return rgba;
}

const signPicture = { rgba: drawn(sign), width: W, height: H };

/** The sign as traced: its shape, strongly smooth, a pixel being a mm. */
const traced = parsePath(
  vectorized(inkOf(signPicture), W, H, W, H, [1, 0, 0, 1, 0, 0], {
    mode: "outline",
    smoothness: "strong",
  }) as string,
) as Draft[];

describe("what of a picture is traced", () => {
  it("is the shape of a sign of light wood on nothing or on plain paper, and what is dark of a drawing", () => {
    const onNothing = inkOf(signPicture);
    assert.equal(onNothing.what, "shape");
    assert.equal(onNothing.threshold, null);
    const paper = {
      ...signPicture,
      rgba: drawn(sign, [214, 178, 130], [250, 250, 246]),
    };
    const onPaper = inkOf(paper);
    assert.equal(onPaper.what, "shape");
    // Both show the same shape, whatever lies behind it.
    let apart = 0;
    onNothing.ink.forEach((each, at) => {
      apart +=
        each > onNothing.level === (onPaper.ink[at] as number) > onPaper.level
          ? 0
          : 1;
    });
    assert.ok(apart < 0.002 * W * H, `${apart} pixels`);
    // Asked for what is dark, or with a threshold, it is what is dark.
    assert.equal(inkOf(paper, "dark").what, "dark");
    const below = inkOf(paper, "auto", 90);
    assert.deepEqual(
      [below.what, below.level, below.threshold],
      ["dark", 165, 90],
    );
  });

  it("is what is dark of a face drawn in a body, of a white sticker and of a photo", () => {
    const body = (x: number, y: number) => Math.hypot(x - 150, y - 150) < 120;
    const eyes = (x: number, y: number) =>
      Math.hypot(Math.abs(x - 150) - 40, y - 120) < 18;
    const skin = drawn(body);
    const face = drawn((x, y) => body(x, y) && !eyes(x, y));
    // Dark eyes within the body rather than holes.
    for (let at = 0; at < W * H; at += 1) {
      if ((skin[at * 4 + 3] as number) > (face[at * 4 + 3] as number)) {
        face.set([20, 20, 20, 255], at * 4);
      }
    }
    assert.equal(inkOf({ rgba: skin, width: W, height: H }).what, "shape");
    assert.equal(inkOf({ rgba: face, width: W, height: H }).what, "dark");
    const sticker = drawn(body, [252, 252, 252]);
    assert.equal(inkOf({ rgba: sticker, width: W, height: H }).what, "dark");
    // The shape of either all the same, where asked for.
    assert.equal(
      inkOf({ rgba: face, width: W, height: H }, "shape").what,
      "shape",
    );
    const photo = new Uint8Array(W * H * 4);
    photo.forEach((_, at) => {
      photo[at] = at % 4 === 3 ? 255 : (at * 7919) % 256;
    });
    assert.equal(shapeInk({ rgba: photo, width: W, height: H }), null);
    assert.equal(
      inkOf({ rgba: photo, width: W, height: H }, "shape").what,
      "dark",
    );
  });

  it("is nothing of an empty picture", () => {
    const clear = { rgba: new Uint8Array(W * H * 4), width: W, height: H };
    assert.equal(shapeInk(clear), null);
    const white = { ...clear, rgba: new Uint8Array(W * H * 4).fill(255) };
    assert.equal(shapeInk(white), null);
    // Half clear on white is a light grey.
    assert.deepEqual(
      [...onWhite({ rgba: Uint8Array.of(0, 0, 0, 51), width: 1, height: 1 })],
      [204, 204, 204, 255],
    );
  });
});

/** The distances of the points of a part from a point. */
const awayFrom = (part: Draft, [x, y]: Point) =>
  part.anchors.map(({ at }) => Math.hypot(at[0] - x, at[1] - y));

describe("round and straight edges made exact", () => {
  it("makes an oval ring round, a bar straight and a hole a circle, and leaves the strokes between them", () => {
    const made = exactParts(traced);
    assert.ok(made);
    const { circles, bars, ring, oval, moved } = made.found;
    const [outer] = circles as [(typeof circles)[number]];
    assert.ok(Math.abs(outer.cx - 150) < 0.3 && Math.abs(outer.cy - 150) < 0.3);
    assert.ok(Math.abs(outer.r - 141) < 1.2, `${outer.r}`);
    assert.ok(Math.abs((ring as number) - 16) < 0.4, `${ring}`);
    assert.equal(bars.length, 1);
    assert.ok(Math.abs((bars[0] as number) - 10) < 0.2, `${bars}`);
    // The picture drew it 2.1 mm per half more across than down.
    assert.ok(oval > 1 && oval < 5, `${oval}`);
    assert.ok(moved > 0.3 && moved < 3, `${moved}`);
    // The outline is one true circle about the middle of the ring.
    const outline = made.parts
      .map((part) => awayFrom(part, [outer.cx, outer.cy]))
      .find((away) => Math.max(...away) > 130 && Math.min(...away) > 130);
    for (const away of outline as number[]) {
      assert.ok(Math.abs(away - outer.r) < 1e-3, `${away}`);
    }
    // The hole to hang it by, a circle of its own.
    const hole = made.parts.find((part) =>
      part.anchors.every(({ at }) => at[1] < 26),
    ) as Draft;
    const middle = hole.anchors.reduce<Point>(
      (sum, { at }) => [
        sum[0] + at[0] / hole.anchors.length,
        sum[1] + at[1] / hole.anchors.length,
      ],
      [0, 0],
    );
    const radii = awayFrom(hole, middle);
    assert.ok(Math.max(...radii) - Math.min(...radii) < 0.01, `${radii}`);
    // As many openings as before, and hardly more points.
    assert.equal(made.parts.length, traced.length);
  });

  it("gives the ring and the bars a width", () => {
    const made = exactParts(traced, { ring: 12, bar: 8 });
    assert.ok(Math.abs((made?.found.ring as number) - 12) < 1e-6);
    assert.ok(Math.abs((made?.found.bars[0] as number) - 8) < 1e-6);
  });

  it("keeps the ends of a slot that runs round with the ring, and takes a level bar of any drawing", () => {
    const slot = parsePath(
      "M200 100 A100 100 0 1 1 0 100 A100 100 0 1 1 200 100 Z M180.5 100 A80.5 80.5 0 0 1 19.5 100 L23.5 100 A76.5 76.5 0 0 0 176.5 100 Z",
    ) as Draft[];
    const made = exactParts(slot);
    assert.ok(made);
    assert.deepEqual(
      made.found.circles.map(({ r }) => Math.round(r * 10) / 10),
      [100, 80.5, 76.5],
    );
    const [, opening] = made.parts as [Draft, Draft];
    for (const away of awayFrom(opening, [100, 100])) {
      assert.ok(away > 76.4 && away < 80.6, `${away}`);
    }
    // A plate is no ring: its edges are lines, a hair off in the picture.
    const plate = parsePath(
      "M0 0 L200 0.6 L200.4 100 L0 99.7 Z M20 40 L180 40.5 L180 60 L20 59.6 Z",
    ) as Draft[];
    const straight = exactParts(plate);
    assert.ok(straight);
    assert.equal(straight.found.circles.length, 0);
    assert.equal(straight.found.oval, 1);
    assert.equal(straight.found.ring, undefined);
    const [outer] = straight.parts as [Draft];
    assert.equal(outer.anchors.length, 4);
    const ys = outer.anchors.map(({ at }) => at[1]).sort((a, b) => a - b);
    assert.ok(Math.abs((ys[0] as number) - (ys[1] as number)) < 1e-6);
    assert.ok(Math.abs((ys[2] as number) - (ys[3] as number)) < 1e-6);
  });

  it("takes an uneven stretch and a notch of an edge as its flaws, and leaves what is no edge as it is", () => {
    const wavy = parsePath(
      // The top begins within itself, waves 3 mm off its line and has a notch of 1 mm.
      "M60 0 L70 0 C80 0 85 3 95 3 C105 3 110 0 120 0 L139 0 L140 1 L141 0 L200 0 L200 100 L0 100 L0 0 Z " +
        // A free shape in it, and a sliver along the line of a slot beside it.
        "M20 30 C40 20 50 60 70 45 C80 40 60 70 40 60 C25 55 10 40 20 30 Z M100 40 L190 40 L190 60 L100 60 Z M30 40 L80 40 L80 41 L30 41 Z",
    ) as Draft[];
    const made = exactParts(wavy);
    assert.ok(made);
    const [outline, free, , sliver] = made.parts as [
      Draft,
      Draft,
      Draft,
      Draft,
    ];
    assert.equal(outline.anchors.length, 4, toPathData([outline]));
    assert.ok(made.found.moved > 2.5 && made.found.moved < 3.5);
    assert.deepEqual(
      free.anchors.map(({ at }) => at).sort(),
      (wavy[1] as Draft).anchors.map(({ at }) => at).sort(),
    );
    assert.equal(sliver.anchors.length, 4, toPathData([sliver]));
    // The slot is no bar: what lies between its edges is cut out.
    assert.deepEqual(made.found.bars, []);
  });

  it("tells circles about one middle apart, one after the other", () => {
    // Two openings, the first of which ends on its arc and the second begins on one.
    const rings = parsePath(
      "M200 100 A100 100 0 1 1 0 100 A100 100 0 1 1 200 100 Z " +
        "M180 100 L160 100 A60 60 0 0 1 40 100 L20 100 A80 80 0 0 0 180 100 Z " +
        "M150 100 A50 50 0 0 0 50 100 L70 100 A30 30 0 0 1 130 100 Z",
    ) as Draft[];
    const made = exactParts(rings);
    assert.deepEqual(
      made?.found.circles.map(({ r }) => Math.round(r)),
      [100, 80, 60, 50, 30],
    );
  });

  it("takes a bar at a slant across the ring, and leaves an open line, a dot and a sliver of a plate", () => {
    const slanted = parsePath(
      "M200 100 A100 100 0 1 1 0 100 A100 100 0 1 1 200 100 Z " +
        // Within 90 mm of the middle, above and below a bar of 8 mm at 30 degrees.
        "M24.107 51.499 A90 90 0 0 1 179.95 141.475 Z M20.05 58.525 A90 90 0 0 0 175.893 148.501 Z " +
        "M50 50 L50.1 50 L50 50.1 Z M90 20 L110 20",
    ) as Draft[];
    const made = exactParts(slanted, { bar: 6 });
    assert.ok(made);
    assert.deepEqual(made.found.bars, [6]);
    assert.equal(toPathData(made.parts.slice(3)), toPathData(slanted.slice(3)));
    const plate = parsePath(
      "M0 0 L200 0.4 L200 100 L0 100 Z M30 40 L80 40 L80 41 L30 41 Z",
    ) as Draft[];
    assert.equal(exactParts(plate)?.parts[1]?.anchors.length, 4);
  });

  it("finds nothing to make exact in a free shape, a small one or an open line", () => {
    const blob = parsePath(
      "M10 10 C30 0 50 25 70 12 C90 0 95 40 80 55 C60 75 40 50 25 60 C5 72 -5 30 10 10 Z",
    ) as Draft[];
    assert.equal(exactParts(blob), null);
    assert.equal(exactParts([]), null);
    // One that lies there and back on a line that others make.
    const flat = exactParts(
      parsePath(
        "M0 0 L200 0 L200 100 L0 100 Z M20 1 L60 1.2 L100 1 Z",
      ) as Draft[],
    );
    assert.ok(flat);
    assert.equal(toPathData([flat.parts[1] as Draft]).includes("1.2"), true);
    // A star of four points is no ellipse.
    assert.equal(
      exactParts(
        parsePath(
          "M0 0 L100 98 L200 0 L150 100 L200 200 L100 102 L0 200 L50 100 Z",
        ) as Draft[],
      )?.found.circles.length ?? 0,
      0,
    );
    // One without any area.
    assert.equal(
      exactParts(parsePath("M0 0 L5 5 L9 9 Z") as Draft[])?.found.circles
        .length,
      0,
    );
    assert.equal(exactParts(parsePath("M0 0 L50 3 L90 80") as Draft[]), null);
  });

  it("is a step on the paths, or none where nothing is round or straight", async () => {
    const document = withPath(toPathData(traced));
    const made = exactEdit(document, ["sign", "nothing"]);
    assert.ok(made);
    assert.deepEqual(made.ids, ["sign"]);
    assert.equal(made.operations.length, 1);
    assert.equal(
      exactEdit(
        withPath(
          "M10 10 C30 0 50 25 70 12 C90 0 95 40 80 55 C60 75 40 50 25 60 C5 72 -5 30 10 10 Z",
        ),
        ["sign"],
      ),
      null,
    );
    // From the chat, with the width of the ring, on the thread of the work or here.
    const tool = TOOLS.find((each) => each.name === "make_exact");
    const workspace = {
      history: new History(document),
      work: inlineWork,
      changed: () => {},
    } as unknown as Workspace;
    const answer = (await tool?.run(workspace, {
      ids: ["Sign"],
      ring: 12,
    })) as {
      ids: string[];
      exact: { ring: number; bars: number[]; circles: object[] }[];
    };
    assert.deepEqual(answer.ids, ["sign"]);
    assert.equal(answer.exact[0]?.ring, 12);
    assert.equal(workspace.history.steps.length, 1);
    const free = {
      history: new History(
        withPath(
          "M10 10 C30 0 50 25 70 12 C90 0 95 40 80 55 C60 75 40 50 25 60 C5 72 -5 30 10 10 Z",
        ),
      ),
    } as Workspace;
    await assert.rejects(
      async () => tool?.run(free, { ids: ["Sign"] }),
      /no round or straight edge long enough/,
    );
  });
});

/** A document with a path of a name. */
function withPath(d: string): Document {
  return applyAll(createDocument({ width: 400, height: 400 }), [
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "sign",
        kind: "path",
        name: "Sign",
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
        process: null,
        d,
      },
    },
  ]).document;
}

describe("corners between curves", () => {
  // A leaf with two pointed ends, and one like it as a hole within a square.
  const leaf = "M20 50 C30 20 70 20 80 50 C70 80 30 80 20 50 Z";
  const square = `M0 0 L100 0 L100 100 L0 100 Z ${leaf}`;

  it("become round by a circle that touches both sides", () => {
    const { parts, rounded } = roundCurves(parsePath(leaf) as Draft[], 3);
    assert.equal(rounded, 2);
    const [part] = parts as [Draft];
    const xs = part.anchors.map(({ at }) => at[0]);
    assert.ok(Math.min(...xs) > 20.1 && Math.max(...xs) < 79.9, `${xs}`);
    // An arc lies on a circle of the radius, and touches both sides.
    const [from, to] = part.anchors as [
      (typeof part.anchors)[number],
      (typeof part.anchors)[number],
    ];
    assert.ok(
      Math.abs(Math.hypot(to.at[0] - from.at[0], to.at[1] - from.at[1])) < 6,
    );
    // A leaf of short straight sides, as of an imported drawing, all the same.
    const fine = Array.from({ length: 1200 }, (_, at): Point => {
      const turn = (at / 1200) * 2 * Math.PI;
      return [50 + 30 * Math.cos(turn), 50 + 22 * Math.sin(turn) ** 3];
    });
    const short = { closed: true, anchors: fine.map((at) => ({ at })) };
    assert.equal(roundCurves([short], 1).rounded, 2);
    // The ends go straight on into the arc: no corner is left.
    assert.equal(roundCurves(parts, 3).rounded, 0);
  });

  it("are those that point into the material or out of it, or those nearest points", () => {
    const parts = parsePath(square) as Draft[];
    assert.equal(roundCurves(parts, 2).rounded, 6);
    assert.equal(roundCurves(parts, 2, { side: "inner" }).rounded, 2);
    assert.equal(roundCurves(parts, 2, { side: "outer" }).rounded, 4);
    // The same whichever way round the hole goes.
    const turned = parsePath(
      "M0 0 L100 0 L100 100 L0 100 Z M20 50 C30 80 70 80 80 50 C70 20 30 20 20 50 Z",
    ) as Draft[];
    assert.equal(roundCurves(turned, 2, { side: "inner" }).rounded, 2);
    const near = roundCurves(parts, 2, {
      near: [
        [78, 52],
        [81, 50],
      ],
    });
    assert.equal(near.rounded, 1);
    assert.equal(roundCurves([], 2, { near: [[0, 0]] }).rounded, 0);
  });

  it("shrink the circle where the sides can't hold it, and leave the ends of an open line", () => {
    const small = roundCurves(parsePath(leaf) as Draft[], 40);
    assert.equal(small.rounded, 2);
    const open = parsePath(
      "M0 0 C10 0 20 5 30 20 C40 5 50 0 60 0 L90 0 L90 40",
    ) as Draft[];
    const made = roundCurves(open, 2);
    assert.equal(made.rounded, 2);
    const [part] = made.parts as [Draft];
    assert.equal(part.closed, false);
    assert.deepEqual(part.anchors[0]?.at, [0, 0]);
    assert.deepEqual(part.anchors.at(-1)?.at, [90, 40]);
  });

  it("are found where two points lie at one place, and where a curve has no handle", () => {
    const doubled = parsePath(
      "M20 50 L20 50 C20 50 70 20 80 50 L80 50 C70 80 30 80 20 50 Z",
    ) as Draft[];
    assert.equal(roundCurves(doubled, 3).rounded, 2);
    assert.equal(
      roundCurves(parsePath("M5 5 L5 5 Z") as Draft[], 3).rounded,
      0,
    );
  });

  it("are rounded from the chat, those of one side or nearest a point", () => {
    const tool = TOOLS.find((each) => each.name === "round_corners");
    const workspace = {
      history: new History(withPath(square)),
      changed: () => {},
    } as unknown as Workspace;
    assert.deepEqual(
      tool?.run(workspace, { ids: ["Sign"], radius: 2, side: "inner" }),
      { changed: ["sign"], rounded: 2 },
    );
    assert.deepEqual(
      tool?.run(workspace, { ids: ["Sign"], radius: 2, at: [{ x: 1, y: 1 }] }),
      { changed: ["sign"], rounded: 1 },
    );
  });

  it("have no way where a point has none", () => {
    assert.deepEqual(unit([0, 0]), [0, 0]);
    assert.deepEqual(unit([0, 5]), [0, 1]);
  });

  it("stay where no circle touches both sides", () => {
    // Two sides that run back along each other.
    const spike = parsePath("M0 0 L50 0 L0 0.0001 Z") as Draft[];
    assert.ok(roundCurves(spike, 5).rounded <= 3);
  });
});
