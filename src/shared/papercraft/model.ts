/**
 * A model made ready to unfold and unfolded: its points that lie on each other made
 * one, a detailed model simplified to the faces asked, its triangles turned outward,
 * scaled to the size asked or as large as a sheet takes it in as few pieces, and its
 * net with tabs and numbers. What the work thread of the app runs, so that a large
 * file keeps the window free.
 */
import {
  boundsOf,
  cleanMesh,
  facesOf,
  type Mesh,
  orientMesh,
  PaperError,
  type Solid,
  scaled,
} from "./mesh.ts";
import { NET_DEFAULTS, type Net, netOf } from "./net.ts";
import { fitScale } from "./plane.ts";
import { simplifyMesh } from "./simplify.ts";
import { type Unfolded, unfold } from "./unfold.ts";

/** The fewest and the most faces that a model is simplified to. */
export const MIN_FACES = 4;
export const MAX_FACES = 3000;

/** The triangles that a model is simplified to unless asked, where it has more than MOST_UNASKED. */
export const DEFAULT_FACES = 300;
export const MOST_UNASKED = 1000;

/** The smallest and the largest size of a model, its longest side in mm. */
export const MIN_SIZE = 5;
export const MAX_SIZE = 3000;

/** How many ways the unfolding tries, of which it keeps the best. */
export const TRIES = 12;

/** What a model is unfolded with. */
export interface UnfoldModel {
  readonly mesh: Mesh;
  /** The most triangles it keeps; a model with more is simplified to them. */
  readonly faces?: number | undefined;
  /** Its longest side in mm; as the model is unless given. */
  readonly size?: number | undefined;
  /** Whether it is made as large as the sheet takes it without more pieces. */
  readonly fit?: boolean | undefined;
  /** The room of a sheet for the paper, in mm. */
  readonly room: { readonly width: number; readonly height: number };
  readonly tabs: boolean;
  readonly numbers: boolean;
}

/** What unfolding a model gives: the model as unfolded, its net, and what to tell of it. */
export interface Unfolding {
  readonly solid: Solid;
  readonly net: Net;
  readonly report: {
    /** The triangles of the model, and those it was simplified to, where it was. */
    readonly triangles: number;
    readonly simplified: number | null;
    readonly faces: number;
    readonly pieces: number;
    readonly seams: number;
    /** Edges where the model is open, which are cut and glued to nothing. */
    readonly open: number;
    /** Tabs that found no room, made small, which touch another part. */
    readonly crowded: number;
    /** The model's width, depth and height in mm, as made. */
    readonly size: readonly [number, number, number];
  };
}

/** A solid scaled about the origin. */
export function scaledSolid(solid: Solid, factor: number): Solid {
  return {
    ...solid,
    positions: solid.positions.map(
      ([x, y, z]) => [x * factor, y * factor, z * factor] as const,
    ),
    faces: solid.faces.map((face) => ({
      ...face,
      area: face.area * factor * factor,
    })),
  };
}

/** The longest side of a model's box. */
function longest(positions: Mesh["positions"]): number {
  const { min, max } = boundsOf(positions);
  return Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
}

/**
 * A model unfolded into its net: simplified, scaled and laid out as asked. A RangeError
 * for a model without faces, and where a face alone doesn't fit onto the sheet.
 */
export function unfoldModel(request: UnfoldModel): Unfolding {
  const size = longest(request.mesh.positions);
  const tolerance = Math.max(1e-12, size * 1e-7);
  let mesh = cleanMesh(request.mesh, tolerance);
  if (mesh.triangles.length < MIN_FACES) {
    throw new PaperError(
      "The model has too few faces to make a body of paper.",
      { key: "papercraft.why.few" },
    );
  }
  const triangles = mesh.triangles.length;
  const target =
    request.faces ?? (triangles > MOST_UNASKED ? DEFAULT_FACES : triangles);
  const simplified = triangles > target;
  if (simplified) {
    mesh = cleanMesh(simplifyMesh(mesh, target), tolerance);
  }
  mesh = orientMesh(mesh);
  if (request.size !== undefined) {
    // By the points that the model keeps: a file may hold some that no face has, and a
    // simpler model is a little smaller than the detailed one.
    mesh = scaled(mesh, request.size / longest(mesh.positions));
  }
  let solid = facesOf(mesh, longest(mesh.positions) * 1e-6);
  const allowance = request.tabs ? NET_DEFAULTS.tabHeight : 0;
  const room = {
    width: request.room.width - 2 * allowance,
    height: request.room.height - 2 * allowance,
  };
  if (request.fit) {
    // As large as the pieces that it unfolds into at any size fit the room: of as few
    // pieces, those that fit the room best.
    const factorOf = (made: Unfolded) =>
      Math.min(
        ...made.pieces.map(
          (piece) =>
            fitScale(
              piece.faces.flatMap((face) => face.points),
              room.width,
              room.height,
            ).scale,
        ),
      );
    const free = unfold(solid, {
      tries: TRIES,
      worse: (made) => -Math.round(factorOf(made) * 1e6),
    });
    const factor = factorOf(free);
    solid = scaledSolid(solid, factor * 0.995);
  }
  const options = {
    ...NET_DEFAULTS,
    tabs: request.tabs,
    numbers: request.numbers,
  };
  // The net of each way tried, as the best of them needs no laying out again.
  const nets = new WeakMap<Unfolded, Net>();
  const netFor = (made: Unfolded): Net => {
    let net = nets.get(made);
    if (!net) {
      net = netOf(solid, made, options);
      nets.set(made, net);
    }
    return net;
  };
  const unfolded = unfold(solid, {
    room,
    tries: TRIES,
    worse: (made) => netFor(made).crowded,
  });
  const net = netFor(unfolded);
  const { min, max } = boundsOf(solid.positions);
  const mm = (value: number) => Math.round(value * 10) / 10;
  return {
    solid,
    net,
    report: {
      triangles,
      simplified: simplified ? mesh.triangles.length : null,
      faces: solid.faces.length,
      pieces: net.pieces.length,
      seams: net.seams,
      open: unfolded.open.length,
      crowded: net.crowded,
      size: [mm(max[0] - min[0]), mm(max[1] - min[1]), mm(max[2] - min[2])],
    },
  };
}
