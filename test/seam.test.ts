import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type Point, parsePath } from "../src/shared/document/path-data.ts";
import { toSegment } from "../src/shared/document/region.ts";
import {
  halfOf,
  overSeam,
  SEAM_JOINTS,
  type Seam,
  type SeamJoint,
  seamLine,
  seamPoint,
  sizeOfNeck,
  tabOutline,
} from "../src/shared/document/seam.ts";
import { areaOf, cutAlong, pointsOf } from "../src/shared/document/seam-cut.ts";
import { circle } from "./split-shapes.ts";

const parts = (d: string) => parsePath(d) ?? [];
const tab = (at: number, size = 14) => ({ at, size, half: size / 2 });
const seam = (more: Partial<Seam> = {}): Seam => ({
  axis: "x",
  at: 100,
  joint: "puzzle",
  tabs: [tab(30), tab(70)],
  ...more,
});
const sum = (drafts: Parameters<typeof areaOf>[0][] | undefined) =>
  (drafts ?? []).reduce((all, each) => all + areaOf(each), 0);

/** How far the points of a line lie from another, the least and the most. */
function between(one: readonly Point[], other: readonly Point[]) {
  const far = one.map((point) =>
    other
      .slice(1)
      .reduce(
        (least, to, at) =>
          Math.min(least, toSegment(point, other[at] as Point, to)),
        Number.POSITIVE_INFINITY,
      ),
  );
  return [Math.min(...far), Math.max(...far)] as const;
}

/** A seam as short lines. */
const lined = (joint: SeamJoint, grown: number) =>
  pointsOf({
    closed: false,
    anchors: seamLine(
      seam({ joint, ...(joint === "straight" ? { tabs: [] } : {}) }),
      [0, 100],
      grown,
    ),
  });

describe("the line of a seam", () => {
  it("lies as far from the seam all along as it is grown, on straight lines and round the knobs", () => {
    for (const joint of ["puzzle", "straight"] as const) {
      for (const grown of [0.1, -0.1]) {
        const [least, most] = between(lined(joint, grown), lined(joint, 0));
        assert.ok(
          Math.abs(least - 0.1) < 0.002 && Math.abs(most - 0.1) < 0.002,
          `${joint} ${grown}: ${least} to ${most}`,
        );
      }
    }
    // The sharp corners of the others lie further, as each line moves by itself.
    for (const joint of ["dovetail", "fingers"] as const) {
      const [least, most] = between(lined(joint, 0.1), lined(joint, 0));
      assert.ok(
        Math.abs(least - 0.1) < 1e-9 && most < 0.17,
        `${joint} ${most}`,
      );
    }
  });

  it("has tabs that hold: the neck narrower than the head, both as their size says", () => {
    for (const joint of ["puzzle", "dovetail"] as const) {
      const points = pointsOf({
        closed: true,
        anchors: tabOutline(joint, tab(0, 20)),
      });
      const wide = (low: number, high: number) => {
        const own = points.filter(([, over]) => over >= low && over <= high);
        return 2 * Math.min(...own.map(([at]) => Math.abs(at)));
      };
      const neck = joint === "puzzle" ? wide(0, 8) : wide(0, 0);
      const head =
        2 * Math.max(...points.filter(([, y]) => y > 5).map(([at]) => at));
      assert.ok(
        Math.abs(sizeOfNeck(joint, neck) - 20) < 0.1,
        `${joint} ${neck}`,
      );
      assert.ok(head > neck * 1.3, `${joint}: ${neck} and ${head}`);
      assert.ok(head / 2 <= halfOf(joint, 20) + 1e-9);
      assert.ok(
        Math.abs(Math.max(...points.map(([, over]) => over)) - 20) < 1e-3,
      );
    }
  });

  it("runs up and down or across", () => {
    assert.deepEqual(seamPoint(seam(), [3, 5]), [105, 3]);
    assert.deepEqual(seamPoint(seam({ axis: "y" }), [3, 5]), [3, 105]);
    assert.deepEqual(overSeam(seam(), [105, 3]), [3, 5]);
    assert.deepEqual(overSeam(seam({ axis: "y" }), [3, 105]), [3, 5]);
  });
});

describe("a shape cut along a seam", () => {
  it("gives two sides that are the shape again, with every joint, either way", () => {
    const shapes = {
      sheet: "M0 0 H200 V100 H0 Z",
      holed: `M0 0 H200 V100 H0 Z ${circle(100, 50, 10)} ${circle(30, 30, 8)}`,
      ring: `${circle(100, 50, 100)} ${circle(100, 50, 60)}`,
    };
    for (const [name, d] of Object.entries(shapes)) {
      for (const joint of SEAM_JOINTS) {
        for (const axis of ["x", "y"] as const) {
          const own = parts(d);
          const at = axis === "x" ? 100 : 50;
          const middle = name === "ring" ? (axis === "x" ? -30 : 20) : 30;
          const made = cutAlong(
            own,
            seam({ joint, axis, at, tabs: [tab(middle, 10)] }),
            "outline",
          );
          const [outline, ...holes] = own.map(areaOf) as [number, ...number[]];
          const whole = holes.reduce((all, hole) => all - hole, outline);
          // The hole on the left alone stays the very part that it was.
          const kept = [...(made?.before ?? []), ...(made?.after ?? [])].filter(
            (each) => own.includes(each),
          );
          const both =
            sum([...(made?.before ?? [])]) + sum([...(made?.after ?? [])]);
          const loose = kept.reduce((all, each) => all + 2 * areaOf(each), 0);
          assert.ok(
            Math.abs(both - loose - whole) < 1e-3,
            `${name} ${joint} ${axis}: ${both - loose} of ${whole}`,
          );
        }
      }
    }
  });

  it("leaves half a kerf more on each side, all along the seam", () => {
    const own = parts("M0 0 H200 V100 H0 Z");
    const whole = areaOf(own[0] as (typeof own)[number]);
    const grown = seam({ joint: "straight", tabs: [] });
    const before = cutAlong(own, grown, "outline", 0.1)?.before;
    const after = cutAlong(own, grown, "outline", -0.1)?.after;
    // 0.2 mm in all, along 100 mm.
    assert.ok(
      Math.abs(
        sum([...(before ?? [])]) + sum([...(after ?? [])]) - whole - 20,
      ) < 1e-6,
    );
  });

  it("cuts through corners and along edges, which lie on neither side for sure", () => {
    // A corner on the seam, an edge along it, and the middle of a knob on a line across.
    for (const d of [
      "M0 50 L100 0 L200 50 L100 100 Z",
      "M0 0 H100 V20 H200 V80 H100 V100 H0 Z",
      "M0 30 H200 V70 H0 Z",
    ]) {
      const own = parts(d);
      const made = cutAlong(own, seam(), "outline");
      const both =
        sum([...(made?.before ?? [])]) + sum([...(made?.after ?? [])]);
      const whole = areaOf(own[0] as (typeof own)[number]);
      assert.ok(Math.abs(both - whole) < 0.05, `${d}: ${both} of ${whole}`);
    }
  });

  it("gives up where a line runs back and forth on the seam wherever it moves", () => {
    // A corner on each of the places that the seam is tried at.
    const steps = [0, 3e-5, -4e-5, 7e-5, -9e-5, 1.3e-4, -1.7e-4, 2.3e-4];
    const teeth = steps
      .map((step, at) => `L ${100 + step} ${10 + at * 10} L 50 ${15 + at * 10}`)
      .join(" ");
    assert.equal(
      cutAlong(
        parts(`M 0 0 L 50 5 ${teeth} L 0 100 Z`),
        seam({ tabs: [], joint: "straight" }),
        "outline",
      ),
      null,
    );
  });

  it("ends lines at the seam, and keeps those that don't reach it as they are", () => {
    const own = parts(
      "M0 10 H200 M0 20 L50 25 M150 5 V60 M20 0 H180 V100 H20 Z M60 60",
    );
    const made = cutAlong(own, seam({ tabs: [], joint: "straight" }), "lines");
    const ends = (drafts: readonly (typeof own)[number][] | undefined) =>
      (drafts ?? []).map(({ anchors, closed }) => [
        closed,
        anchors.length,
        anchors[0]?.at,
        anchors.at(-1)?.at,
      ]);
    assert.deepEqual(ends(made?.before), [
      [false, 2, [0, 20], [50, 25]],
      [false, 1, [60, 60], [60, 60]],
      [false, 2, [0, 10], [100, 10]],
      // Of a closed line what is left of the seam, round through its corners.
      [false, 4, [100, 100], [100, 0]],
    ]);
    assert.deepEqual(ends(made?.after), [
      [false, 2, [150, 5], [150, 60]],
      [false, 2, [100, 10], [200, 10]],
      [false, 4, [100, 0], [100, 100]],
    ]);
  });

  it("takes a curve with one handle, a line that ends where it began, and a dot", () => {
    const own = [
      {
        closed: true,
        anchors: [
          { at: [0, 0] as const, out: [100, -40] as const },
          { at: [200, 0] as const },
          { at: [200, 100] as const },
          { at: [0, 100] as const, in: [100, 140] as const },
          { at: [0, 0] as const },
        ],
      },
    ];
    const made = cutAlong(own, seam(), "outline");
    const both = sum([...(made?.before ?? [])]) + sum([...(made?.after ?? [])]);
    assert.ok(Math.abs(both - areaOf(own[0] as never)) < 1e-3);
    assert.deepEqual(pointsOf({ closed: false, anchors: [{ at: [3, 4] }] }), [
      [3, 4],
    ]);
  });

  it("keeps a curve a curve", () => {
    const made = cutAlong(
      parts("M0 50 C50 0 150 100 200 50"),
      seam({ tabs: [], joint: "straight" }),
      "lines",
    );
    const [half] = made?.before ?? [];
    assert.deepEqual(half?.anchors.at(-1)?.at, [100, 50]);
    assert.deepEqual(half?.anchors[0]?.out, [25, 25]);
    assert.equal(half?.anchors.length, 2);
  });

  it("fills as the shape did, where its parts lie on each other too", () => {
    // Two squares drawn the same way round, which the winding fills as one.
    const twice = parts("M50 0 H150 V60 H50 Z M60 40 H140 V100 H60 Z");
    const made = cutAlong(twice, seam({ tabs: [], joint: "straight" }), "fill");
    assert.deepEqual(
      [made?.before, made?.after].map((side) =>
        (side ?? []).map((each) => Math.round(areaOf(each))),
      ),
      [
        [3000, 2400],
        [3000, 2400],
      ],
    );
    // A ring keeps its hole: the outline and the hole turn against each other.
    const ring = parts("M50 0 H150 V100 H50 Z M80 30 V70 H120 V30 Z");
    const cut = cutAlong(ring, seam({ tabs: [], joint: "straight" }), "fill");
    assert.deepEqual((cut?.before ?? []).map(areaOf), [50 * 100 - 20 * 40]);
    // An open line that is filled is filled as if it closed.
    const open = cutAlong(
      parts("M50 0 H150 V100 H50"),
      seam({ tabs: [], joint: "straight" }),
      "fill",
    );
    assert.deepEqual((open?.after ?? []).map(areaOf), [5000]);
  });
});
