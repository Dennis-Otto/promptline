/**
 * Synthetic pictures for the tests of the print passes of the O1: a night sky over the
 * sea with a star, and a picture with shapes of its own on a scan of the board where its
 * print lies a little off. No photo of anyone's: each pixel is made here.
 */
import type { Picture } from "../src/shared/document/model.ts";
import { pictureShare } from "../src/shared/document/pass-look.ts";
import { turnedAbout } from "../src/shared/document/pass-register.ts";
import { encodePng, type Pixels } from "../src/shared/png.ts";

/** A PNG as a data URL. */
export function pngData(pixels: Pixels): string {
  return `data:image/png;base64,${Buffer.from(encodePng(pixels)).toString("base64")}`;
}

/**
 * A night sky over the sea, 40 × 20 pixels: a star in the sky, yellow with a middle of
 * paper white, an orange boat on the sea, and a clear corner at the left of the sea.
 */
export function nightPixels(): Pixels {
  const width = 40;
  const height = 20;
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const star = Math.abs(x - 10) + Math.abs(y - 5);
      const boat = x >= 22 && x <= 32 && y >= 11 && y <= 14;
      rgba.set(
        star <= 1
          ? [250, 250, 235, 255]
          : star <= 3
            ? [240, 210, 90, 255]
            : boat
              ? [230, 120, 30, 255]
              : y < 10
                ? [15, 20, 70, 255]
                : x < 2
                  ? [0, 0, 0, 0]
                  : [10, 60, 120, 255],
        (y * width + x) * 4,
      );
    }
  }
  return { width, height, rgba };
}

/** A picture of 40 × 20 mm at 50, 60 mm. */
export function nightPicture(more: Partial<Picture> = {}): Picture {
  return {
    id: "night",
    kind: "image",
    name: "Night",
    transform: [1, 0, 0, 1, 50, 60],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
    width: 40,
    height: 20,
    src: pngData(nightPixels()),
    ...more,
  };
}

/**
 * A picture of 60 × 40 mm at 4 px/mm with a bar, a disc and a beam, clear between them,
 * at 50, 60 mm; and a scan of 200 × 200 mm at 2 px/mm on which its print lies 2 mm to
 * the right and 1 mm up, mirrored where the print is.
 */
export function printOnScan(mirror = false): {
  readonly src: string;
  readonly width: number;
  readonly height: number;
  readonly scan: string;
} {
  const width = 240;
  const height = 160;
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [mx, my] = [x / 4, y / 4];
      const dark =
        (mx > 5 && mx < 20 && my > 5 && my < 35) ||
        Math.hypot(mx - 42, my - 15) < 9 ||
        (mx > 30 && mx < 55 && my > 28 && my < 33);
      rgba.set(dark ? [30, 30, 30, 255] : [0, 0, 0, 0], (y * width + x) * 4);
    }
  }
  const placed = nightPicture({ width: 60, height: 40 });
  const truth = {
    ...placed,
    transform: turnedAbout(placed.transform, [80, 80], 0, 2, -1),
  };
  const side = 400;
  const scan = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      const share = pictureShare(truth, mirror, [(x + 0.5) / 2, (y + 0.5) / 2]);
      const at = share
        ? (Math.min(height - 1, Math.floor(share[1] * height)) * width +
            Math.min(width - 1, Math.floor(share[0] * width))) *
          4
        : -1;
      scan.set(
        at >= 0 && rgba[at + 3] ? [30, 30, 30, 255] : [220, 210, 200, 255],
        (y * side + x) * 4,
      );
    }
  }
  return {
    src: pngData({ width, height, rgba }),
    width: 60,
    height: 40,
    scan: pngData({ width: side, height: side, rgba: scan }),
  };
}

/** A scan of the O1's board under the drawing, 200 × 200 mm, as the bed holds it. */
export function boardScan(src: string, camera = "board") {
  return {
    photo: {
      src,
      x: 0,
      y: 0,
      width: 200,
      height: 200,
      taken: "2026-12-15T10:00:00.000Z",
      camera,
      thickness: 0,
    },
    shown: true,
    kept: true,
  } as const;
}
