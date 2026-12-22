import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  hullOf,
  leastBox,
  type Point,
  type TurnedBox,
} from "../src/shared/document/region.ts";

/** The rectangle of the least area round points, each side of their hull held against every point of it. */
function slowBox(points: readonly Point[]): TurnedBox {
  const hull = hullOf(points);
  let best: TurnedBox | null = null;
  let least = Number.POSITIVE_INFINITY;
  hull.forEach((a, at) => {
    const b = hull[(at + 1) % hull.length] as Point;
    let angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    angle -= (Math.PI / 2) * Math.round(angle / (Math.PI / 2));
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const along = hull.map(([x, y]) => x * cos + y * sin);
    const across = hull.map(([x, y]) => -x * sin + y * cos);
    const [u0, u1] = [Math.min(...along), Math.max(...along)];
    const [v0, v1] = [Math.min(...across), Math.max(...across)];
    const area = (u1 - u0) * (v1 - v0);
    if (area < least - 1e-9) {
      least = area;
      const [u, v] = [(u0 + u1) / 2, (v0 + v1) / 2];
      best = {
        centre: [u * cos - v * sin, u * sin + v * cos],
        width: u1 - u0,
        height: v1 - v0,
        angle: (angle * 180) / Math.PI,
      };
    }
  });
  return best as unknown as TurnedBox;
}

/** Numbers from 0 to 1, the same each time. */
function numbers(): () => number {
  let state = 11;
  return () => {
    state = (state * 16_807) % 2_147_483_647;
    return state / 2_147_483_647;
  };
}

/** Points on an ellipse, turned by an angle. */
const ellipse = (count: number, wide: number, high: number, turn: number) =>
  Array.from({ length: count }, (_, at): Point => {
    const angle = (at / count) * 2 * Math.PI;
    const [x, y] = [wide * Math.cos(angle), high * Math.sin(angle)];
    return [
      x * Math.cos(turn) - y * Math.sin(turn),
      x * Math.sin(turn) + y * Math.cos(turn),
    ];
  });

describe("the rectangle of the least area round points", () => {
  it("is the one that every point of the hull held against every side gives", () => {
    const random = numbers();
    for (let run = 0; run < 200; run += 1) {
      const points = Array.from(
        { length: 3 + Math.floor(random() * 60) },
        (): Point => [random() * 100, random() * 40],
      );
      assert.deepEqual(leastBox(points), slowBox(points));
      // Corners and sides that tie: a grid of points, a regular polygon and a rectangle.
      const grid = points.map(
        ([x, y]): Point => [Math.round(x / 12), Math.round(y / 12)],
      );
      if (hullOf(grid).length > 2) {
        assert.deepEqual(leastBox(grid), slowBox(grid));
      }
      const regular = ellipse(3 + (run % 9), 20, 20, random() * 3);
      assert.deepEqual(leastBox(regular), slowBox(regular));
      const flat = ellipse(4, 30, 10 + random() * 20, random() * 3);
      assert.deepEqual(leastBox(flat), slowBox(flat));
    }
    const round = ellipse(1257, 50, 40, 0.3);
    assert.deepEqual(leastBox(round), slowBox(round));
  });

  it("lies upright round points on one line, which have no side to turn by", () => {
    assert.deepEqual(
      leastBox([
        [0, 0],
        [10, 10],
        [20, 20],
      ]),
      { centre: [10, 10], width: 20, height: 20, angle: 0 },
    );
  });
});
