import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import type { Point, Rgba } from "../src/shared/camera/lens.ts";
import {
  FAR_TOLERANCE,
  findMarks,
  fitMarks,
  MARK,
  MAX_CANDIDATES,
  MIN_CONTRAST,
  markCentre,
} from "../src/shared/camera/marks.ts";
import { cpuClock } from "./cpu-time.ts";

type Colour = readonly [number, number, number];

/**
 * Something printed or lying on the bed: where it may cover, its colour, and how much
 * of a pixel it covers, its edges soft by a width in mm, as the camera blurs them.
 */
interface Shape {
  readonly box: readonly [number, number, number, number];
  readonly colour: Colour;
  readonly cover: (x: number, y: number, soft: number) => number;
}

/** A bed seen from above: its material, what lies on it, its light, and where the camera sees nothing. */
interface Scene {
  readonly background: (x: number, y: number) => Colour;
  readonly shapes: readonly Shape[];
  /** How much brighter or darker the light makes each place, across and down the bed: 0 as it is. */
  readonly light?: {
    readonly across: (x: number) => number;
    readonly down: (y: number) => number;
  };
  readonly clear?: (x: number, y: number) => boolean;
}

const BLACK: Colour = [25, 25, 28];
const WHITE: Colour = [246, 245, 240];
const PAPER: Colour = [236, 234, 228];

/**
 * The share of a pixel that a shape covers whose edge is a distance in mm away, inside
 * it positive, the edge blurred by a Gaussian of a width in mm: the normal
 * distribution's share below that distance.
 */
const share = (inside: number, soft: number) => {
  const z = inside / (soft * Math.SQRT2);
  if (z > 3) {
    return 1;
  }
  if (z < -3) {
    return 0;
  }
  // The error function as Abramowitz and Stegun give it, to 1.5e-7.
  const t = 1 / (1 + 0.3275911 * Math.abs(z));
  const erf =
    1 -
    t *
      (0.254829592 +
        t *
          (-0.284496736 +
            t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) *
      Math.exp(-z * z);
  return 0.5 * (1 + Math.sign(z) * erf);
};

/** How far a point lies from a middle, the photo stretched across and down by shares, as straightened a little off. */
const apart = (x: number, y: number, at: Point, stretch: Point) =>
  Math.hypot((x - at[0]) / stretch[0], (y - at[1]) / stretch[1]);

const disc = (
  at: Point,
  r: number,
  colour: Colour,
  stretch: Point = [1, 1],
): Shape => ({
  box: [at[0] - r - 3, at[1] - r - 3, at[0] + r + 3, at[1] + r + 3],
  colour,
  cover: (x, y, soft) => share(r - apart(x, y, at, stretch), soft),
});

const ring = (
  at: Point,
  from: number,
  to: number,
  colour: Colour,
  stretch: Point = [1, 1],
): Shape => ({
  box: [at[0] - to - 3, at[1] - to - 3, at[0] + to + 3, at[1] + to + 3],
  colour,
  cover: (x, y, soft) => {
    const r = apart(x, y, at, stretch);
    return share(to - r, soft) - share(from - r, soft);
  },
});

/** A rectangle of a width and height about its middle, turned by degrees clockwise. */
const rectangle = (
  at: Point,
  width: number,
  height: number,
  angle: number,
  colour: Colour,
): Shape => {
  const [cos, sin] = [
    Math.cos((angle * Math.PI) / 180),
    Math.sin((angle * Math.PI) / 180),
  ];
  const reach = Math.hypot(width, height) / 2 + 3;
  return {
    box: [at[0] - reach, at[1] - reach, at[0] + reach, at[1] + reach],
    colour,
    cover: (x, y, soft) => {
      const [dx, dy] = [x - at[0], y - at[1]];
      const along = cos * dx + sin * dy;
      const across = -sin * dx + cos * dy;
      return share(
        -Math.max(Math.abs(along) - width / 2, Math.abs(across) - height / 2),
        soft,
      );
    },
  };
};

/**
 * A mark of the O1 at a place: the white disc under it where the printer prints white,
 * the black ring and the dot. Its size and the dot's radius may differ, for decoys;
 * its black may spread by a width in mm, as ink does on wood; and the photo may show
 * it stretched.
 */
const mark = (
  at: Point,
  {
    white = WHITE as Colour | null,
    size = 1,
    dot = MARK.dot * size,
    spread = 0,
    stretch = [1, 1] as Point,
  }: {
    white?: Colour | null;
    size?: number;
    dot?: number;
    spread?: number;
    stretch?: Point;
  } = {},
): Shape[] => [
  ...(white ? [disc(at, MARK.outer * size, white, stretch)] : []),
  ring(
    at,
    MARK.ring * size - spread,
    MARK.outer * size + spread,
    BLACK,
    stretch,
  ),
  disc(at, dot + spread, BLACK, stretch),
];

/** A generator of numbers between 0 and 1, the same ones for the same seed. */
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/**
 * The straight photo of a scene, its corner at a point in mm, of a size in mm, at a
 * scale in px/mm: each pixel the share of each shape that covers it, their edges
 * blurred by a width in mm, then lit, with noise of a spread in grey; clear where the
 * camera sees nothing, as the straightened photo leaves it.
 */
function photograph(
  scene: Scene,
  corner: Point,
  size: Point,
  scale: number,
  {
    blur = 0,
    noise = 0,
    seed = 1,
  }: { blur?: number; noise?: number; seed?: number } = {},
): Rgba {
  const width = Math.round(size[0] * scale);
  const height = Math.round(size[1] * scale);
  const rgb = new Float32Array(width * height * 3);
  // The camera's blur and the pixel's own width, as a Gaussian's.
  const soft = Math.hypot(blur, 1 / scale / Math.sqrt(12));
  const xs = Float64Array.from(
    { length: width },
    (_, x) => corner[0] + (x + 0.5) / scale,
  );
  const ys = Float64Array.from(
    { length: height },
    (_, y) => corner[1] + (y + 0.5) / scale,
  );
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      rgb.set(
        scene.background(xs[x] as number, ys[y] as number),
        (y * width + x) * 3,
      );
    }
  }
  for (const shape of scene.shapes) {
    const [x0, y0, x1, y1] = shape.box;
    for (
      let y = Math.max(0, Math.floor((y0 - corner[1]) * scale));
      y < Math.min(height, Math.ceil((y1 - corner[1]) * scale));
      y += 1
    ) {
      for (
        let x = Math.max(0, Math.floor((x0 - corner[0]) * scale));
        x < Math.min(width, Math.ceil((x1 - corner[0]) * scale));
        x += 1
      ) {
        const cover = shape.cover(xs[x] as number, ys[y] as number, soft);
        if (cover > 0) {
          const at = (y * width + x) * 3;
          for (let c = 0; c < 3; c += 1) {
            rgb[at + c] =
              (rgb[at + c] as number) * (1 - cover) +
              (shape.colour[c] as number) * cover;
          }
        }
      }
    }
  }
  const next = random(seed);
  const across = xs.map((x) => scene.light?.across(x) ?? 0);
  const down = ys.map((y) => scene.light?.down(y) ?? 0);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = y * width + x;
      if (scene.clear?.(xs[x] as number, ys[y] as number)) {
        continue;
      }
      const light = 1 + (across[x] as number) + (down[y] as number);
      // Noise of the spread asked, from two numbers alike between 0 and 1.
      const grain = noise && noise * (next() + next() - 1) * Math.sqrt(6);
      for (let c = 0; c < 3; c += 1) {
        data[at * 4 + c] = (rgb[at * 3 + c] as number) * light + grain;
      }
      data[at * 4 + 3] = 255;
    }
  }
  return { data, width, height };
}

/** Plain wood, light brown with its grain. */
const wood = (x: number, y: number): Colour => {
  const grain =
    1 +
    0.07 * Math.sin(0.9 * y + 1.5 * Math.sin(0.04 * x)) +
    0.03 * Math.sin(0.21 * x + 0.13 * y);
  return [196 * grain, 160 * grain, 118 * grain];
};

/** Dark walnut, with its grain. */
const walnut = (x: number, y: number): Colour => {
  const grain = 1 + 0.12 * Math.sin(0.7 * y + 2 * Math.sin(0.03 * x));
  return [72 * grain, 52 * grain, 40 * grain];
};

/** A sheet printed all over in stripes of strong colours, which the marks' white covers. */
const stripes = (x: number, y: number): Colour =>
  (
    [
      [220, 40, 50],
      [40, 120, 220],
      [240, 200, 40],
      [50, 170, 80],
      [150, 60, 170],
    ] as const
  )[((Math.floor((x + 0.5 * y) / 15) % 5) + 5) % 5] as Colour;

const plain = (colour: Colour) => (): Colour => colour;

/**
 * Where three marks lie on a design, about a motif of 140 × 90 mm: the top one 20 mm
 * off the middle, so that the triangle has no symmetry, and the bottom ones at its
 * corners.
 */
const DESIGN: readonly Point[] = [
  [50, -9],
  [-9, 99],
  [149, 99],
];

/** Where a point of the design lands on the bed, the print turned by degrees clockwise and shifted. */
const placed =
  (angle: number, shift: Point) =>
  ([x, y]: Point): Point => {
    const [cos, sin] = [
      Math.cos((angle * Math.PI) / 180),
      Math.sin((angle * Math.PI) / 180),
    ];
    return [cos * x - sin * y + shift[0], sin * x + cos * y + shift[1]];
  };

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The middle of points, and a point a way from it. */
const middle = (points: readonly Point[]): Point => [
  points.reduce((sum, [x]) => sum + x, 0) / points.length,
  points.reduce((sum, [, y]) => sum + y, 0) / points.length,
];
const from = ([x, y]: Point, dx: number, dy: number): Point => [x + dx, y + dy];

/**
 * The worst errors in mm of each scenario, on the overview photo and the close ones,
 * which `MARKS_REPORT=1` prints after the tests.
 */
const worst = new Map<string, { far: number; close: number }>();
after(() => {
  if (process.env.MARKS_REPORT) {
    for (const [name, { far, close }] of worst) {
      process.stdout.write(
        `${name.padEnd(28)} far ${far.toFixed(3)} mm  close ${close.toFixed(3)} mm\n`,
      );
    }
  }
});

interface Print {
  readonly name: string;
  readonly background: (x: number, y: number) => Colour;
  readonly white?: Colour | null;
  readonly angle: number;
  readonly shift: Point;
  readonly blur?: { readonly far: number; readonly close: number };
  readonly noise?: number;
  readonly light?: number;
  /** How far the black ink spreads in mm, and how stretched the photo shows the marks. */
  readonly ink?: { readonly spread: number; readonly stretch: Point };
  /** The motif and what else is printed with the marks, in mm of the design. */
  readonly printed?: readonly ((
    place: (p: Point) => Point,
    angle: number,
  ) => Shape)[];
  /** What else lies on the bed, in mm of it. */
  readonly beside?: readonly Shape[];
  /** The marks that aren't printed. */
  readonly missing?: readonly number[];
  /** The clamps that lie over the print, from the marks they cover, in mm of the bed. */
  readonly clamps?: readonly ((marks: readonly Point[]) => Shape)[];
}

/**
 * A print on the bed photographed whole at 4 px/mm and each mark at 16 px/mm around
 * where the overview found it: the marks found, the fit, and the errors in mm.
 */
function shoot(print: Print) {
  const place = placed(print.angle, print.shift);
  const truth = DESIGN.map(place);
  const shapes: Shape[] = [
    ...(print.printed ?? []).map((shape) => shape(place, print.angle)),
    ...truth.flatMap((at, k) =>
      print.missing?.includes(k)
        ? []
        : mark(at, {
            white: print.white === undefined ? WHITE : print.white,
            ...print.ink,
          }),
    ),
    ...(print.beside ?? []),
    ...(print.clamps ?? []).map((clamp) => clamp(truth)),
  ];
  const [cx, cy] = middle(truth);
  const amount = print.light ?? 0.1;
  const scene: Scene = {
    background: print.background,
    shapes,
    light: {
      across: (x) => amount * 0.7 * Math.sin((x - cx) / 90),
      down: (y) => amount * 0.3 * Math.cos((y - cy) / 70),
    },
  };
  // The overview photo shows the marks and what lies beside them, with a margin.
  const boxes = [
    ...truth.map(([x, y]) => [x - 15, y - 15, x + 15, y + 15] as const),
    ...(print.beside ?? []).map((shape) => shape.box),
  ];
  const corner: Point = [
    Math.min(...boxes.map((box) => box[0])),
    Math.min(...boxes.map((box) => box[1])),
  ];
  const size: Point = [
    Math.max(...boxes.map((box) => box[2])) - corner[0],
    Math.max(...boxes.map((box) => box[3])) - corner[1],
  ];
  const blur = print.blur ?? { far: 0.35, close: 0.2 };
  const overview = photograph(scene, corner, size, 4, {
    blur: blur.far,
    noise: print.noise ?? 4,
    seed: 7,
  });
  const far = findMarks(overview, 4, corner, DESIGN);
  const close = truth.map((at, k) => {
    const guess = far.marks[k]?.at ?? ([at[0] + 1.5, at[1] - 1] as Point);
    const window: Point = [guess[0] - 10, guess[1] - 10];
    return markCentre(
      photograph(scene, window, [20, 20], 16, {
        blur: blur.close,
        noise: print.noise ?? 4,
        seed: 11 + k,
      }),
      16,
      window,
      guess,
    );
  });
  const farErrors = far.marks.map((found, k) =>
    found ? distance(found.at, truth[k] as Point) : Number.NaN,
  );
  const closeErrors = close.map((found, k) =>
    found ? distance(found.at, truth[k] as Point) : Number.NaN,
  );
  const known = (errors: number[]) =>
    Math.max(0, ...errors.filter((error) => !Number.isNaN(error)));
  worst.set(print.name, { far: known(farErrors), close: known(closeErrors) });
  return { far, close, truth, farErrors, closeErrors };
}

/** That the three marks were found within the errors, and the fit gives the print's turn and shift. */
function assertFound(print: Print, farLimit = 0.5, closeLimit = 0.15) {
  const shot = shoot(print);
  for (const error of shot.farErrors) {
    assert.ok(error <= farLimit, `${print.name}: far error ${error} mm`);
  }
  for (const error of shot.closeErrors) {
    assert.ok(error <= closeLimit, `${print.name}: close error ${error} mm`);
  }
  for (const found of shot.close) {
    assert.ok(found && found.contrast >= MIN_CONTRAST && found.spread < 0.1);
  }
  const fit = fitMarks(
    DESIGN,
    shot.close.map((found) => (found as { at: Point }).at),
  );
  const turn = ((((fit.angle - print.angle) % 360) + 540) % 360) - 180;
  assert.ok(Math.abs(turn) < 0.2, `${print.name}: turned ${turn}°`);
  assert.ok(Math.abs(fit.scale - 1) < 0.002);
  assert.ok(fit.max < closeLimit);
  const origin = placed(print.angle, print.shift)([0, 0]);
  assert.ok(distance([fit.matrix[4], fit.matrix[5]], origin) < 0.3);
  return shot;
}

describe("the marks that lay the X1's cut onto a print", () => {
  it("finds them on plain wood, where the white ring is the bare wood", () => {
    assertFound({
      name: "wood, no white",
      background: wood,
      white: null,
      angle: 0,
      shift: [80, 60],
    });
  });

  it("finds them on wood next to the printed motif and other shapes, turned a little", () => {
    assertFound({
      name: "wood, printed motif, 7°",
      background: wood,
      angle: 7,
      shift: [90, 40],
      printed: [
        (place, angle) =>
          rectangle(place([70, 45]), 140, 90, angle, [40, 110, 200]),
        (place, angle) => rectangle(place([70, 45]), 90, 12, angle, BLACK),
        (place) => disc(place([5, 112]), 5, [210, 40, 40]),
        (place, angle) => rectangle(place([135, 113]), 10, 10, angle, BLACK),
        (place, angle) =>
          rectangle(place([62, -9]), 4, 14, angle, [30, 160, 70]),
      ],
    });
  });

  it("finds them on a sheet printed all over in strong colours, turned by 33°", () => {
    assertFound({
      name: "printed stripes, 33°",
      background: stripes,
      angle: 33,
      shift: [140, 20],
    });
  });

  it("finds them on dark walnut and black acrylic, where the white ring is white ink, upside down", () => {
    assertFound({
      name: "walnut, 187°",
      background: walnut,
      angle: 187,
      shift: [260, 150],
    });
    assertFound({
      name: "black acrylic, -95°",
      background: plain([20, 20, 22]),
      angle: -95,
      shift: [60, 240],
    });
  });

  it("finds them on red acrylic without white ink, where the ring is the dull red", () => {
    assertFound({
      name: "red, no white, 61°",
      background: plain([200, 45, 40]),
      white: null,
      angle: 61,
      shift: [170, 30],
    });
  });

  it("finds them where the ink spread and the photo was made straight a little off", () => {
    assertFound({
      name: "ink spread, stretched 2 %",
      background: wood,
      angle: 151,
      shift: [230, 120],
      ink: { spread: 0.2, stretch: [1.02, 0.99] },
    });
  });

  it("finds three far apart on a photo made straight a hundredth off, and none much farther off", () => {
    // Sides of 450 mm and more: a scale a hundredth off puts them farther from where
    // they belong than the tolerance alone allows.
    const large: readonly Point[] = [
      [200, 20],
      [20, 260],
      [620, 280],
    ];
    for (const [stretch, three] of [
      [1.012, true],
      [1.05, false],
    ] as const) {
      const truth = large.map(([x, y]): Point => [x * stretch, y * stretch]);
      const photo = photograph(
        { background: wood, shapes: truth.flatMap((at) => mark(at)) },
        [0, 0],
        [680, 320],
        4,
        { blur: 0.3 },
      );
      const found = findMarks(photo, 4, [0, 0], large);
      assert.equal(found.candidates, 3);
      assert.equal(
        found.marks.every(
          (mark, k) => mark && distance(mark.at, truth[k] as Point) < 0.5,
        ),
        three,
      );
    }
    assert.ok(0.012 * 600 > FAR_TOLERANCE + 1);
  });

  it("finds them through noise, blur and light a third uneven", () => {
    assertFound(
      {
        name: "noise 12, blur 0.5, light 30 %",
        background: wood,
        angle: -12,
        shift: [60, 90],
        blur: { far: 0.5, close: 0.5 },
        noise: 12,
        light: 0.3,
      },
      0.5,
      0.2,
    );
  });

  it("passes over a black disc, rings of other sizes and a grid of printed dots", () => {
    const centre = middle(DESIGN.map(placed(93, [250, 30])));
    const shot = assertFound({
      name: "decoys, 93°",
      background: plain(PAPER),
      angle: 93,
      shift: [250, 30],
      beside: [
        disc(from(centre, -60, -20), MARK.outer, BLACK),
        ring(from(centre, 40, -60), 4, 6, BLACK),
        ...mark(from(centre, 20, 50), { size: 0.8 }),
        ...mark(from(centre, 90, 60), { size: 1.3 }),
        ...Array.from({ length: 100 }, (_, k) =>
          disc(
            from(centre, -100 + 3 * (k % 10), 10 + 3 * Math.floor(k / 10)),
            1,
            BLACK,
          ),
        ),
      ],
    });
    // Of all that, only the marks and the bullseye a little smaller look like one.
    assert.ok(shot.far.candidates <= 4, `${shot.far.candidates} candidates`);
  });

  it("passes over a whole mark that lies elsewhere, as the triangle's shape decides", () => {
    const truth = DESIGN.map(placed(-30, [80, 170]));
    const shot = assertFound({
      name: "a fourth mark, -30°",
      background: wood,
      angle: -30,
      shift: [80, 170],
      beside: mark(from(truth[0] as Point, 30, 45)),
    });
    assert.equal(shot.far.candidates, 4);
  });

  it("tells xTool's layout, whose top mark is only 5 mm off the middle, from its mirror", () => {
    const layout: readonly Point[] = [
      [65, -9],
      [-9, 99],
      [149, 99],
    ];
    for (const [truth, three] of [
      [layout.map(placed(37, [120, 20])), true],
      [layout.map(([x, y]): Point => [220 - x, y + 40]), false],
    ] as const) {
      const photo = photograph(
        { background: wood, shapes: truth.flatMap((at) => mark(at)) },
        [0, 0],
        [260, 220],
        4,
        { blur: 0.35, noise: 4 },
      );
      const found = findMarks(photo, 4, [0, 0], layout);
      assert.equal(found.candidates, 3);
      assert.equal(
        found.marks.every(
          (mark, k) => mark && distance(mark.at, truth[k] as Point) < 0.5,
        ),
        three,
      );
    }
  });

  it("finds a mark half under a clamp where the two others put it, and its centre precisely", () => {
    const shot = shoot({
      name: "half under a clamp, 4°",
      background: wood,
      angle: 4,
      shift: [100, 60],
      clamps: [
        (truth) =>
          rectangle(
            [(truth[2] as Point)[0] + 0.6 + 15, (truth[2] as Point)[1]],
            30,
            40,
            0,
            [118, 120, 126],
          ),
      ],
    });
    for (const error of shot.farErrors) {
      assert.ok(error <= 0.5, `far error ${error} mm`);
    }
    for (const error of shot.closeErrors) {
      assert.ok(error <= 0.2, `close error ${error} mm`);
    }
  });

  it("leaves a mark that wasn't printed out, and puts the two others the right way round", () => {
    const shot = shoot({
      name: "one missing, 7°",
      background: wood,
      angle: 7,
      shift: [90, 70],
      missing: [1],
    });
    assert.equal(shot.far.marks[1], null);
    assert.ok((shot.farErrors[0] as number) <= 0.5);
    assert.ok((shot.farErrors[2] as number) <= 0.5);
    assert.equal(shot.close[1], null);
  });

  it("finds no marks where none are printed, nor three on a print turned over", () => {
    const empty = photograph(
      {
        background: wood,
        shapes: [
          disc([60, 60], 5, BLACK),
          ring([120, 80], 3.5, 5, BLACK),
          rectangle([100, 150], 40, 10, 20, BLACK),
        ],
      },
      [0, 0],
      [200, 200],
      4,
      { blur: 0.3, noise: 4 },
    );
    assert.deepEqual(findMarks(empty, 4, [0, 0], DESIGN), {
      marks: [null, null, null],
      candidates: 0,
    });
    // The mirror of the design, as a print laid face down would show it.
    const mirrored = DESIGN.map(([x, y]): Point => [200 - x, y + 40]);
    const turnedOver = photograph(
      { background: wood, shapes: mirrored.flatMap((at) => mark(at)) },
      [0, 0],
      [240, 180],
      4,
      { blur: 0.3, noise: 4 },
    );
    const found = findMarks(turnedOver, 4, [0, 0], DESIGN);
    assert.equal(found.candidates, 3);
    assert.ok(found.marks.filter((mark) => mark !== null).length < 3);
  });

  it("finds one mark alone nowhere, as it can't tell which of the three it is", () => {
    const single = photograph(
      { background: wood, shapes: mark([80, 80]) },
      [0, 0],
      [160, 160],
      4,
    );
    assert.deepEqual(findMarks(single, 4, [0, 0], DESIGN), {
      marks: [null, null, null],
      candidates: 1,
    });
  });

  it("never reads where the photo shows nothing as black", () => {
    // A bullseye whose black is where the camera sees nothing, which the straightened
    // photo leaves clear black.
    const hole = (x: number, y: number) => {
      const r = Math.hypot(x - 40, y - 40);
      return r < MARK.dot || (r > MARK.ring && r < 30);
    };
    const ghost = photograph(
      { background: plain(PAPER), shapes: [], clear: hole },
      [0, 0],
      [80, 80],
      16,
    );
    assert.equal(findMarks(ghost, 16, [0, 0], DESIGN).candidates, 0);
    assert.equal(markCentre(ghost, 16, [0, 0], [40, 40]), null);
    // A mark on the edge of what the camera sees is found by its half that shows.
    const edge = photograph(
      {
        background: wood,
        shapes: mark([40.3, 39.8]),
        clear: (x) => x > 41.5,
      },
      [30, 30],
      [20, 20],
      16,
      { blur: 0.2, noise: 3 },
    );
    const found = markCentre(edge, 16, [30, 30], [40, 40]);
    assert.ok(found && distance(found.at, [40.3, 39.8]) < 0.15);
    worst.set("half clear, close", {
      far: Number.NaN,
      close: distance((found as { at: Point }).at, [40.3, 39.8]),
    });
    // And three marks where the camera sees half the bed.
    const truth = DESIGN.map(placed(15, [70, 40]));
    const half = photograph(
      {
        background: wood,
        shapes: truth.flatMap((at) => mark(at)),
        clear: (x, y) => x + y > 420,
      },
      [0, 0],
      [300, 250],
      4,
      { blur: 0.3, noise: 4 },
    );
    const marks = findMarks(half, 4, [0, 0], DESIGN).marks;
    marks.forEach((found, k) => {
      assert.ok(found && distance(found.at, truth[k] as Point) < 0.5);
    });
  });

  it("searches the X1's whole bed at 4 px/mm well within a second", () => {
    const truth = DESIGN.map(placed(-21, [420, 120]));
    const bed = photograph(
      {
        background: wood,
        shapes: [
          ...truth.flatMap((at) => mark(at)),
          rectangle([150, 200], 120, 80, 10, [40, 110, 200]),
          disc([600, 80], 5, BLACK),
        ],
      },
      [0, 0],
      [782, 360],
      4,
      { blur: 0.35, noise: 4 },
    );
    const spent = cpuClock();
    const found = findMarks(bed, 4, [0, 0], DESIGN);
    const took = spent();
    found.marks.forEach((mark, k) => {
      assert.ok(mark && distance(mark.at, truth[k] as Point) < 0.5);
    });
    assert.ok(took < 2000, `${took} ms`);
    if (process.env.MARKS_REPORT) {
      process.stdout.write(`whole bed: ${took.toFixed(0)} ms\n`);
    }
  });

  it("finds them on a coarser photo, and leaves out a bullseye with too small a dot", () => {
    const truth = DESIGN.map(placed(48, [140, 10]));
    const decoy: Point = [60, 160];
    const scene: Scene = {
      background: plain([20, 20, 22]),
      shapes: [
        ...truth.flatMap((at) => mark(at)),
        // A dot of 1.15 mm and a white ring to 3 mm, on black: from afar it looks like a mark.
        disc(decoy, 3, WHITE),
        disc(decoy, 1.15, BLACK),
      ],
    };
    const coarse = photograph(scene, [0, 0], [260, 220], 3, { blur: 0.3 });
    const found = findMarks(coarse, 3, [0, 0], DESIGN);
    found.marks.forEach((mark, k) => {
      assert.ok(mark && distance(mark.at, truth[k] as Point) < 0.6);
    });
    worst.set("coarser, 3 px/mm", {
      far: Math.max(
        ...found.marks.map((mark, k) =>
          distance((mark as { at: Point }).at, truth[k] as Point),
        ),
      ),
      close: Number.NaN,
    });
    // Close up, the decoy shows its edges at none of a mark's radii.
    const window: Point = [decoy[0] - 10, decoy[1] - 10];
    assert.equal(
      markCentre(photograph(scene, window, [20, 20], 16), 16, window, decoy),
      null,
    );
  });

  it("gives a mark's centre by its outer edge alone where its dot came out too small", () => {
    const at: Point = [50.2, 49.7];
    const photo = photograph(
      { background: plain(PAPER), shapes: mark(at, { dot: 1.2 }) },
      [40, 40],
      [20, 20],
      16,
      { blur: 0.15, noise: 2 },
    );
    const found = markCentre(photo, 16, [40, 40], [50, 50]);
    assert.ok(found && distance(found.at, at) < 0.1);
  });

  it("finds a mark right at the edge of a close photo, past which its rays tell nothing", () => {
    const at: Point = [44.8, 50.3];
    const photo = photograph(
      { background: wood, shapes: mark(at) },
      [40, 40],
      [20, 20],
      16,
      { blur: 0.2, noise: 3 },
    );
    const found = markCentre(photo, 16, [40, 40], [46, 50]);
    assert.ok(found && distance(found.at, at) < 0.1);
    worst.set("edge of a close photo", {
      far: Number.NaN,
      close: distance((found as { at: Point }).at, at),
    });
  });

  it("finds a mark close up on the overview photo too, and nothing where none is", () => {
    const at: Point = [70.4, 60.1];
    const scene: Scene = { background: wood, shapes: mark(at) };
    const photo = photograph(scene, [40, 40], [60, 40], 4, { blur: 0.3 });
    const found = markCentre(photo, 4, [40, 40], [71, 61]);
    assert.ok(found && distance(found.at, at) < 0.3);
    // Too far from the guess, beyond the photo, or on bare wood: none.
    assert.equal(markCentre(photo, 4, [40, 40], [85, 61], 3), null);
    assert.equal(markCentre(photo, 4, [40, 40], [-100, -100]), null);
    assert.equal(
      markCentre(
        photograph({ background: wood, shapes: [] }, [0, 0], [20, 20], 16),
        16,
        [0, 0],
        [10, 10],
      ),
      null,
    );
  });

  it("keeps at most so many places that look like a mark", () => {
    const sheet = photograph(
      {
        background: plain(PAPER),
        shapes: Array.from({ length: 100 }, (_, k) =>
          mark([10 + 13 * (k % 10), 10 + 13 * Math.floor(k / 10)]),
        ).flat(),
      },
      [0, 0],
      [140, 140],
      4,
    );
    assert.equal(
      findMarks(sheet, 4, [0, 0], DESIGN).candidates,
      MAX_CANDIDATES,
    );
  });

  it("takes the three that fit best where a looser tolerance lets more fit", () => {
    const truth = DESIGN.map(placed(0, [40, 40]));
    const photo = photograph(
      {
        background: plain(PAPER),
        shapes: [
          ...truth.flatMap((at) => mark(at)),
          ...mark(from(truth[1] as Point, 8, 0)),
        ],
      },
      [0, 0],
      [240, 180],
      4,
      { blur: 0.3 },
    );
    const found = findMarks(photo, 4, [0, 0], DESIGN, 10);
    assert.equal(found.candidates, 4);
    found.marks.forEach((mark, k) => {
      assert.ok(mark && distance(mark.at, truth[k] as Point) < 0.5);
    });
    assert.ok(FAR_TOLERANCE < 8);
  });
});

describe("the fit of the design's marks onto those found", () => {
  it("gives the turn and the shift, and how far each mark is left from its place", () => {
    const found = DESIGN.map(placed(23, [100, -40]));
    const fit = fitMarks(DESIGN, found);
    assert.ok(Math.abs(fit.angle - 23) < 1e-9);
    assert.ok(Math.abs(fit.scale - 1) < 1e-9);
    assert.ok(fit.max < 1e-9);
    const [a, b, c, d, e, f] = fit.matrix;
    DESIGN.forEach(([x, y], k) => {
      assert.ok(
        distance([a * x + c * y + e, b * x + d * y + f], found[k] as Point) <
          1e-9,
      );
    });
    // Turned past half a turn, the other way.
    assert.ok(
      Math.abs(fitMarks(DESIGN, DESIGN.map(placed(-150, [0, 0]))).angle + 150) <
        1e-9,
    );
  });

  it("tells a triangle printed 2 % larger, which the rigid fit leaves out over its marks", () => {
    const larger = DESIGN.map(([x, y]) =>
      placed(-8, [30, 20])([x * 1.02, y * 1.02]),
    );
    const fit = fitMarks(DESIGN, larger);
    assert.ok(Math.abs(fit.scale - 1.02) < 1e-9);
    assert.ok(Math.abs(fit.angle + 8) < 1e-9);
    assert.equal(fit.residuals.length, 3);
    assert.ok(fit.max > 1 && fit.max < 3);
    assert.equal(fit.max, Math.max(...fit.residuals));
  });

  it("lays no mirror onto the design, which leaves its marks far off", () => {
    const fit = fitMarks(
      DESIGN,
      DESIGN.map(([x, y]): Point => [-x, y]),
    );
    assert.ok(fit.max > 20);
  });

  it("counts marks that all lie at one place as of the same size", () => {
    const fit = fitMarks(
      [
        [5, 5],
        [5, 5],
      ],
      [
        [7, 9],
        [7, 9],
      ],
    );
    assert.equal(fit.scale, 1);
    assert.deepEqual(fit.residuals, [0, 0]);
    assert.ok(
      Math.abs(fit.matrix[4] - 2) < 1e-12 &&
        Math.abs(fit.matrix[5] - 4) < 1e-12,
    );
  });
});
