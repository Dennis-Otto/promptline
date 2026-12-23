/**
 * The dark modules of a code as few closed outlines: the edge of each area of dark
 * modules that touch side by side, traced once around, with the light areas inside it
 * as holes, so that a laser engraves each area in one piece and leaves no seam where
 * two modules meet. The outlines run clockwise on the screen and their holes the other
 * way round, so that the canvas, the SVG and xTool Studio, which fill by the winding,
 * leave the holes open. Modules that touch only at a corner stay apart, so that no
 * outline crosses itself. Plain functions, for the window and the chat alike.
 */

/** The directions of the edges: east, south, west and north, each a right turn from the one before. */
const STEPS: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

/**
 * The outlines of the dark modules of a grid, row by row, as path data in mm: each
 * module a square of `step` mm, the top left corner of the grid at `origin`. Empty
 * where no module is dark.
 */
export function gridOutline(
  modules: readonly (readonly boolean[])[],
  step: number,
  origin: readonly [number, number] = [0, 0],
): string {
  const rows = modules.length;
  const columns = modules[0]?.length ?? 0;
  const dark = (x: number, y: number) => modules[y]?.[x] === true;
  // The edges between a dark and a light module, the dark one on their right, by the
  // corner that they leave: at most two leave a corner, where two dark modules touch
  // only there.
  const width = columns + 1;
  const leaving = new Int8Array(width * (rows + 1) * 2).fill(-1);
  const add = (x: number, y: number, direction: number) => {
    const at = (y * width + x) * 2;
    leaving[leaving[at] === -1 ? at : at + 1] = direction;
  };
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      if (!dark(x, y)) {
        continue;
      }
      if (!dark(x, y - 1)) {
        add(x, y, 0);
      }
      if (!dark(x + 1, y)) {
        add(x + 1, y, 1);
      }
      if (!dark(x, y + 1)) {
        add(x + 1, y + 1, 2);
      }
      if (!dark(x - 1, y)) {
        add(x, y + 1, 3);
      }
    }
  }
  const point = (x: number, y: number) =>
    [tidy(origin[0] + x * step), tidy(origin[1] + y * step)] as const;
  const loops: string[] = [];
  // The first edge not yet taken, in the order of the corners row by row, leaves the
  // top left corner of its outline; the outline ends where it comes back to it.
  for (let first = 0; first < leaving.length; first += 1) {
    const start = leaving[first] as number;
    if (start === -1) {
      continue;
    }
    leaving[first] = -1;
    const open = (slot: number) =>
      slot === first ? start : (leaving[slot] as number);
    let [x, y] = [
      Math.floor(first / 2) % width,
      Math.floor(Math.floor(first / 2) / width),
    ];
    const corners: (readonly [number, number])[] = [point(x, y)];
    let heading = start;
    let slot = first;
    do {
      const [dx, dy] = STEPS[heading] as readonly [number, number];
      [x, y] = [x + dx, y + dy];
      // Of the edges that leave the corner, the one that turns farthest to the right, so
      // that the way stays on its own module where another touches it there.
      const at = (y * width + x) * 2;
      const turn = [1, 0, 3].find(
        (each) =>
          open(at) === (heading + each) % 4 ||
          open(at + 1) === (heading + each) % 4,
      ) as number;
      const next = (heading + turn) % 4;
      slot = open(at) === next ? at : at + 1;
      leaving[slot] = -1;
      if (next !== heading && slot !== first) {
        corners.push(point(x, y));
      }
      heading = next;
    } while (slot !== first);
    let [, before] = corners[0] as readonly [number, number];
    const sides = corners.slice(1).map(([cx, cy]) => {
      const side = cy === before ? `H${cx}` : `V${cy}`;
      before = cy;
      return side;
    });
    const [x0, y0] = corners[0] as readonly [number, number];
    loops.push(`M${x0} ${y0} ${sides.join(" ")} Z`);
  }
  return loops.join(" ");
}
