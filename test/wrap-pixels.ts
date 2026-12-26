/** Pictures drawn by a function, for the tests of those that go all the way round a cup. */
import type { Pixels } from "../src/shared/png.ts";

/** A picture whose pixels a function of their place gives, as [r, g, b] or [r, g, b, a]. */
export function drawn(
  width: number,
  height: number,
  paint: (x: number, y: number) => readonly number[],
): Pixels {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a = 255] = paint(x, y) as [
        number,
        number,
        number,
        number?,
      ];
      rgba.set([r, g, b, a].map(Math.round), (y * width + x) * 4);
    }
  }
  return { width, height, rgba };
}

/** A value from 0 to 1 that looks like chance and is the same each time. */
export function grain(x: number, y: number): number {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

/**
 * Hills before a sky, with a grain as a brush leaves it: the way that the tops of the
 * hills and the light of the sky take over the width is given, so that a picture runs on
 * at its ends or breaks there.
 */
export function hills(
  width: number,
  height: number,
  { waves = 2, slope = 0, light = 0 } = {},
): Pixels {
  return drawn(width, height, (x, y) => {
    const along = x / width;
    const top =
      height *
      (0.5 + 0.08 * Math.sin(2 * Math.PI * waves * along) + slope * along);
    const by = 10 * (grain(x, y) - 0.5);
    return y < top
      ? [
          150 + light * along + by,
          180 + (light * along) / 2 + by,
          220 - light * along + by,
        ]
      : [70 + by, 110 + by, 80 + by];
  });
}
