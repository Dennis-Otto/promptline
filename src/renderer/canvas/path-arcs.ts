/**
 * The curves of an arc of path data, as CanvasKit works them out (SkPathBuilder::arcTo),
 * in the same steps with the same floats: a part of a circle or an ellipse as conics of
 * at most a third of its round each. CanvasKit's own reader takes 40 µs for an outline
 * with rounded corners, whose numbers its WebAssembly reads slowly: 0.4 s for a drawing
 * of 10,000 parts, where this and the reader of path-commands.ts take 0.13.
 *
 * The steps of the arc are those of Skia (BSD-3-Clause, Copyright 2011 Google Inc.). The
 * sine, the cosine and the tangents, with their coefficients, are those of musl (MIT),
 * which has them from FreeBSD: Copyright (C) 1993 by Sun Microsystems, Inc. All rights
 * reserved. Developed at SunPro, a Sun Microsystems, Inc. business. Permission to use,
 * copy, modify, and distribute this software is freely granted, provided that this
 * notice is preserved.
 */

const fround = Math.fround;

/** The numbers of Skia as floats. */
const PI = fround(Math.PI);
const TURN = fround(2 * PI);
const QUARTER = fround(PI / 2);
const DEGREE = fround(PI / 180);
/** The most that one conic goes round. */
const THIRD = fround(TURN / 3);
/** The most that an arc may be turned, in degrees: the sine of more loses its last digits. */
const MOST_TURNED = 3600;
/** The angle below which an arc is a line. */
const TINY_ARC = fround(PI / 1_000_000);
/** Below these, a sine or a cosine counts as 0, and an angle as another. */
const NO_SINE = 1 / 65_536;
const NEAR = 1 / 4096;

/** What the sine and the cosine of musl multiply the powers of their argument by. */
const [S1, S2, S3, S4] = [
  -0.16666666641626524, 0.008333329385889463, -0.00019839334836096632,
  0.000002718311493989822,
] as const;
const [C0, C1, C2, C3] = [
  -0.499999997251031, 0.04166662332373906, -0.001388676377460993,
  0.00002439044879627741,
] as const;

/** The sine of an angle, a float, or of one a quarter of a round further, as sinf and cosf of musl. */
function waveOf(angle: number, further: 0 | 1): number {
  const quarters = Math.round(angle / (Math.PI / 2));
  const x = angle - quarters * (Math.PI / 2);
  const at = quarters + further;
  const z = x * x;
  const w = z * z;
  const value = fround(
    at % 2 === 0
      ? x + z * x * (S1 + z * S2) + z * x * w * (S3 + z * S4)
      : 1 + z * C0 + w * C1 + w * z * (C2 + z * C3),
  );
  return (at & 2) === 0 ? value : -value;
}

/** A sine or a cosine as Skia takes it: so near to 0, for 0. */
const snapped = (value: number) => (Math.abs(value) <= NO_SINE ? 0 : value);

/** From here on, musl takes a tangent for that of a quarter of a round. */
const STEEP = 2 ** 26;
/** What the arc tangent of musl adds for each stretch of its argument, high and low. */
const STRETCHES = [
  [4.6364760399e-1, 5.012158244e-9],
  [7.8539812565e-1, 3.7748947079e-8],
  [9.8279368877e-1, 3.447321717e-8],
  [1.5707962513, 7.5497894159e-8],
].map((pair) => pair.map(fround)) as [number, number][];
const [A0, A1, A2, A3, A4] = [
  3.3333328366e-1, -1.9999158382e-1, 1.4253635705e-1, -1.0648017377e-1,
  6.1687607318e-2,
].map(fround) as [number, number, number, number, number];
/** What pi as a float lacks of pi. */
const PI_REST = fround(-8.7422776573e-8);

/**
 * The arc tangent of a float of at least 0 as musl works it out, whose C library
 * CanvasKit has: in floats, which are a last digit off here and there. The engine's own
 * is off elsewhere, and a corner would lie a last digit beside the one that CanvasKit's
 * reader makes.
 */
function arcTangent(value: number): number {
  // So small an angle is its own tangent.
  if (value < 1 / 4096) {
    return value;
  }
  const steepest = STRETCHES[3] as [number, number];
  if (value >= STEEP) {
    return steepest[0];
  }
  let x = value;
  let stretch = -1;
  if (x >= 2.4375) {
    stretch = 3;
    x = fround(-1 / x);
  } else if (x >= 1.1875) {
    stretch = 2;
    x = fround(fround(x - 1.5) / fround(1 + fround(1.5 * x)));
  } else if (x >= 0.6875) {
    stretch = 1;
    x = fround(fround(x - 1) / fround(x + 1));
  } else if (x >= 0.4375) {
    stretch = 0;
    x = fround(fround(fround(2 * x) - 1) / fround(2 + x));
  }
  const z = fround(x * x);
  const w = fround(z * z);
  const odd = fround(z * fround(A0 + fround(w * fround(A2 + fround(w * A4)))));
  const even = fround(w * fround(A1 + fround(w * A3)));
  const bent = fround(x * fround(odd + even));
  if (stretch < 0) {
    return fround(x - bent);
  }
  const [high, low] = STRETCHES[stretch] as [number, number];
  return fround(high - fround(fround(bent - low) - x));
}

/** What the tangent of musl multiplies the powers of its argument by. */
const [T0, T1, T2, T3, T4, T5] = [
  0.3333313950307914, 0.13339200271297674, 0.05338123784456704,
  0.024528318116654728, 0.002974357433599673, 0.009465647849436732,
] as const;

/** The tangent of an angle within a third of a round, a float, as tanf of musl works it out. */
function tangentOf(angle: number): number {
  const steep = Math.abs(angle) > QUARTER / 2;
  const x = steep ? angle - Math.sign(angle) * (Math.PI / 2) : angle;
  const z = x * x;
  const w = z * z;
  const s = z * x;
  const tangent =
    x + s * (T0 + z * T1) + s * w * (T2 + z * T3 + w * (T4 + z * T5));
  return fround(steep ? -1 / tangent : tangent);
}

/** The angle of a point round the origin, as atan2f of musl. */
function angleOf(y: number, x: number): number {
  if (y === 0) {
    return x < 0 ? PI : 0;
  }
  let angle: number;
  if (Math.abs(y) > Math.abs(x) * STEEP) {
    // Straight up or down, as good as.
    angle = QUARTER;
  } else {
    angle = arcTangent(Math.abs(fround(y / x)));
    if (x < 0) {
      angle = fround(PI - fround(angle - PI_REST));
    }
  }
  return y < 0 ? -angle : angle;
}

/** A matrix of floats that turns and scales: x to sx·x + kx·y, y to ky·x + sy·y. */
interface Turn {
  readonly sx: number;
  readonly kx: number;
  readonly ky: number;
  readonly sy: number;
}

/** A coordinate moved by a row of such a matrix, each step a float as Skia rounds it; the 0 that it moves by makes -0 a 0. */
const mapped = (own: number, scale: number, other: number, skew: number) =>
  fround(fround(own * scale) + (fround(other * skew) + 0));

/** The angles of an arc round its middle, and its middle, on the circle of radius 1. */
interface Round {
  readonly middleX: number;
  readonly middleY: number;
  readonly from: number;
  readonly round: number;
}

/** Where an arc between two points of the circle of radius 1 lies on it. */
function roundOf(
  [x0, y0, x1, y1]: readonly [number, number, number, number],
  large: boolean,
  clockwise: boolean,
): Round {
  let deltaX = fround(x1 - x0);
  let deltaY = fround(y1 - y0);
  const apart = fround(fround(deltaX * deltaX) + fround(deltaY * deltaY));
  const squared = Math.max(fround(fround(1 / apart) - 0.25), 0);
  const factor =
    clockwise === large
      ? -fround(Math.sqrt(squared))
      : fround(Math.sqrt(squared));
  deltaX = fround(deltaX * factor);
  deltaY = fround(deltaY * factor);
  const middleX = fround(fround(fround(x0 + x1) * 0.5) - deltaY);
  const middleY = fround(fround(fround(y0 + y1) * 0.5) + deltaX);
  const angle = (x: number, y: number) =>
    angleOf(fround(y - middleY), fround(x - middleX));
  const from = angle(x0, y0);
  let round = fround(angle(x1, y1) - from);
  if (round < 0 && clockwise) {
    round = fround(round + TURN);
  } else if (round > 0 && !clockwise) {
    round = fround(round - TURN);
  }
  return { middleX, middleY, from, round };
}

/**
 * What an arc draws: a line to its end, or conics, each its handle, its end and its
 * weight; one of the weight 1 is a quadratic curve.
 */
export interface ArcCurves {
  line(x: number, y: number): void;
  quad(handleX: number, handleY: number, x: number, y: number): void;
  conic(
    handleX: number,
    handleY: number,
    x: number,
    y: number,
    weight: number,
  ): void;
}

/**
 * Tells the curves of an arc from a point to another, of the radii and the turn in
 * degrees given, the large or the small way round, clockwise as SVG has it or not;
 * false where its numbers go beyond the floats or it turns round and round, whose arc
 * CanvasKit alone can tell.
 */
export function arcTo(
  [x0, y0]: readonly [number, number],
  [radiusX, radiusY]: readonly [number, number],
  degrees: number,
  large: boolean,
  clockwise: boolean,
  [x1, y1]: readonly [number, number],
  out: ArcCurves,
): boolean {
  if (radiusX === 0 || radiusY === 0 || (x0 === x1 && y0 === y1)) {
    out.line(x1, y1);
    return true;
  }
  if (Math.abs(degrees) > MOST_TURNED) {
    return false;
  }
  let rx = Math.abs(radiusX);
  let ry = Math.abs(radiusY);
  const angle = fround(degrees * DEGREE);
  const sin = snapped(waveOf(angle, 0));
  const cos = snapped(waveOf(angle, 1));
  // Radii too small to reach from one point to the other grow until they do.
  const halfX = fround(fround(x0 - x1) * 0.5);
  const halfY = fround(fround(y0 - y1) * 0.5);
  const alongX = mapped(halfX, cos, halfY, sin);
  const alongY = mapped(halfY, cos, halfX, -sin);
  const reach = fround(
    fround(fround(alongX * alongX) / fround(rx * rx)) +
      fround(fround(alongY * alongY) / fround(ry * ry)),
  );
  if (reach > 1) {
    const larger = fround(Math.sqrt(reach));
    rx = fround(rx * larger);
    ry = fround(ry * larger);
  }
  const [perX, perY] = [fround(1 / rx), fround(1 / ry)];
  const toUnit: Turn = {
    sx: fround(perX * cos),
    kx: fround(perX * sin),
    ky: fround(perY * -sin),
    sy: fround(perY * cos),
  };
  const { middleX, middleY, from, round } = roundOf(
    [
      mapped(x0, toUnit.sx, y0, toUnit.kx),
      mapped(y0, toUnit.sy, x0, toUnit.ky),
      mapped(x1, toUnit.sx, y1, toUnit.kx),
      mapped(y1, toUnit.sy, x1, toUnit.ky),
    ],
    large,
    clockwise,
  );
  if (Number.isNaN(round)) {
    return false;
  }
  if (Math.abs(round) < TINY_ARC) {
    out.line(x1, y1);
    return true;
  }
  const back: Turn = {
    sx: fround(cos * rx),
    kx: fround(-sin * ry),
    ky: fround(sin * rx),
    sy: fround(cos * ry),
  };
  const conics = Math.ceil(Math.abs(fround(round / THIRD)));
  const width = fround(round / conics);
  const tangent = tangentOf(fround(0.5 * width));
  const weight = fround(
    Math.sqrt(fround(0.5 + fround(waveOf(width, 1) * 0.5))),
  );
  // A quarter of a circle of whole numbers ends on whole numbers.
  const whole =
    Math.abs(fround(QUARTER - Math.abs(width))) <= NEAR &&
    [rx, ry, x1, y1].every(Number.isInteger);
  const rounded = (value: number) => (whole ? Math.floor(value + 0.5) : value);
  let start = from;
  for (let at = 1; at <= conics; at += 1) {
    const end = fround(start + width);
    const endSin = snapped(waveOf(end, 0));
    const endCos = snapped(waveOf(end, 1));
    const unitX = fround(endCos + middleX);
    const unitY = fround(endSin + middleY);
    const handleX = fround(unitX + fround(tangent * endSin));
    const handleY = fround(unitY + fround(-tangent * endCos));
    const last = at === conics;
    const curve = [
      rounded(mapped(handleX, back.sx, handleY, back.kx)),
      rounded(mapped(handleY, back.sy, handleX, back.ky)),
      last ? x1 : rounded(mapped(unitX, back.sx, unitY, back.kx)),
      last ? y1 : rounded(mapped(unitY, back.sy, unitX, back.ky)),
    ] as const;
    if (!curve.every(Number.isFinite)) {
      return false;
    }
    if (weight === 1) {
      out.quad(...curve);
    } else {
      out.conic(...curve, weight);
    }
    start = end;
  }
  return true;
}
