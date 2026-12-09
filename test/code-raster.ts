/**
 * What a laser engraves of the path data of a code, for the tests: which modules it
 * fills by the rule of the nonzero winding, as the canvas, SVG and xTool fill a path,
 * and what a camera reads off a QR code painted from them. Only the outlines of
 * straight lines across and down count; the letters under a barcode are left out.
 */
import jsQRModule from "jsqr";

/** jsQR, which its types give as a module, though it loads as the function. */
const jsQR = jsQRModule as unknown as (
  data: Uint8ClampedArray,
  width: number,
  height: number,
) => { data: string } | null;

type Corner = readonly [number, number];

/** The closed outlines of path data drawn with M, H, V and Z alone, each as its corners. */
export function outlinesOf(d: string): Corner[][] {
  return d
    .split(/(?=M)/)
    .filter((part) => /^M[-\d.\sHVZ]+$/.test(part.trim()))
    .map((part) => {
      const corners: Corner[] = [];
      let [x, y] = [0, 0];
      for (const [, command, a, b] of part.matchAll(
        /([MHV])\s*(-?[\d.]+)(?:\s+(-?[\d.]+))?/g,
      )) {
        if (command === "M") {
          [x, y] = [Number(a), Number(b)];
        } else if (command === "H") {
          x = Number(a);
        } else {
          y = Number(a);
        }
        corners.push([x, y]);
      }
      return corners;
    });
}

/** How often the outlines wind round a point, counted along the edges down right of it. */
export function winding(outlines: readonly Corner[][], x: number, y: number) {
  let count = 0;
  for (const corners of outlines) {
    corners.forEach(([x0, y0], at) => {
      const [x1, y1] = corners[(at + 1) % corners.length] as Corner;
      if (
        x0 === x1 &&
        x0 > x &&
        Math.min(y0, y1) <= y &&
        y < Math.max(y0, y1)
      ) {
        count += y1 > y0 ? 1 : -1;
      }
    });
  }
  return count;
}

/**
 * Which modules the path fills, row by row, at the middle of each: so many across and
 * down of a size in mm, from the corner given, so many more round them where asked.
 */
export function filledModules(
  d: string,
  across: number,
  down: number,
  step: number,
  around = 0,
): boolean[][] {
  const outlines = outlinesOf(d);
  return Array.from({ length: down + 2 * around }, (_, row) =>
    Array.from(
      { length: across + 2 * around },
      (_, column) =>
        winding(
          outlines,
          (column - around + 0.5) * step,
          (row - around + 0.5) * step,
        ) !== 0,
    ),
  );
}

/**
 * What a camera reads off modules painted black on white, four pixels to a module,
 * with a quiet zone of four modules round them; null for nothing.
 */
export function readQr(
  modules: readonly (readonly boolean[])[],
): string | null {
  const scale = 4;
  const quiet = 4;
  const width = (modules.length + 2 * quiet) * scale;
  const rgba = new Uint8ClampedArray(width * width * 4).fill(255);
  modules.forEach((line, row) => {
    line.forEach((dark, column) => {
      if (!dark) {
        return;
      }
      for (let y = 0; y < scale; y += 1) {
        const start =
          ((row + quiet) * scale + y) * width + (column + quiet) * scale;
        for (let x = 0; x < scale; x += 1) {
          rgba.fill(0, (start + x) * 4, (start + x) * 4 + 3);
        }
      }
    });
  });
  return jsQR(rgba, width, width)?.data ?? null;
}

/** The widths of the runs of a row of modules, dark first. */
export function runsOf(row: readonly boolean[]): number[] {
  const runs: number[] = [];
  let at = 0;
  while (at < row.length) {
    let end = at;
    while (end < row.length && row[end] === row[at]) {
      end += 1;
    }
    runs.push(end - at);
    at = end;
  }
  return runs;
}
