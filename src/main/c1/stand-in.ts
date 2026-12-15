/**
 * A stand-in for the user's C1, as the end-to-end test names it in
 * PROMPTLINE_C1_STAND_IN while the app runs, and as the tests take it: a link whose
 * Connect services answer as a C1 answered xTool Studio's in its logs: the pairing, the
 * device, its status, the last result of its scanner, a new scan that is there after a
 * few questions, a calibration of its own, made up, and the raw scan of a mat with its
 * grid and a card on it, drawn as the scanner would see them. The whole way of a scan
 * runs through it, and no device is ever reached.
 */
import type { Rgba } from "../../shared/camera/lens.ts";
import type { CutterRecord, UcpLink } from "./cutter.ts";
import {
  CALIBRATION,
  DEVICE_STATUS,
  LAST_SCAN,
  START_SCAN,
  UCP_PATHS,
  type UcpAnswer,
} from "./ucp.ts";

/** The paired C1 that the stand-in is, its token made up. */
export const STAND_IN_C1: CutterRecord = {
  ip: "192.0.2.30",
  name: "xTool C1",
  serial: "STAND-IN-C1",
  token: "stand-in",
  host: "stand-in-c1.xtooldevice.com",
};

/** How the stand-in behaves: whether a mat is loaded, its mode, and its scan. */
export interface C1StandInOptions {
  readonly loaded: boolean;
  readonly mode: string;
  /** How often Promptline asks before the new scan is there. */
  readonly polls: number;
  /** Whether the new scan fails. */
  readonly fails: boolean;
}

const DEFAULTS: C1StandInOptions = {
  loaded: true,
  mode: "idle",
  polls: 2,
  fails: false,
};

/**
 * The options of the words that the end-to-end test names, separated by commas:
 * unloaded for no mat, busy for a C1 that runs a job, failing for a scan that fails.
 */
export function c1StandInOptions(words: string): C1StandInOptions {
  const said = new Set(words.split(",").map((word) => word.trim()));
  return {
    ...DEFAULTS,
    loaded: !said.has("unloaded"),
    mode: said.has("busy") ? "running" : "idle",
    fails: said.has("failing"),
  };
}

/** The stand-in's calibration of its scanner, as a C1 keeps its alignment. */
export const STAND_IN_CALIBRATION = {
  "600": {
    // A little askew, as a real C1's: the lines of the grid run across the scanner's
    // columns, as on a real scan, rather than along them.
    affine_matrix: [
      [-23.6, -0.009, 8800],
      [0.009, 23.4, -1350],
      [0, 0, 1],
    ],
    top_right_square_print_coord: [64.6, 79.1],
  },
} as const;

/** The size of the stand-in's raw scan at 300 dpi, as a C1's of a mat of 12 inches. */
const RAW = { width: 3888, height: 4002 } as const;
/** The card on the mat, in mm from its corner. */
export const STAND_IN_MAT_CARD = {
  x: 30,
  y: 40,
  width: 90,
  height: 60,
} as const;
/** The colours of the bare mat, the lines of its grid, and the card on it. */
const COLOURS = {
  mat: [140, 140, 170],
  grid: [200, 200, 215],
  card: [220, 215, 195],
} as const;

/**
 * The raw scan of the stand-in at 300 dpi, mirrored as a C1's: each pixel the colour
 * of where the inverse of its calibration puts it on the mat.
 */
export function standInMat(): Rgba {
  const [[a, b, c], [d, e, f]] = STAND_IN_CALIBRATION["600"].affine_matrix;
  const det = a * e - b * d;
  const [sx, sy] = STAND_IN_CALIBRATION["600"].top_right_square_print_coord;
  const [x0, y0] = [sx + 1.03, sy + 2.52];
  const card = STAND_IN_MAT_CARD;
  const [right, bottom] = [card.x + card.width, card.y + card.height];
  // The colours by kind: the mat, a line of its grid, the card.
  const colours = Uint8Array.of(
    ...COLOURS.mat,
    ...COLOURS.grid,
    ...COLOURS.card,
  );
  const { width, height } = RAW;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let v = 0, at = 0; v < height; v += 1) {
    const q = (v + 0.5) * 2 - f;
    for (let u = 0; u < width; u += 1, at += 4) {
      const p = (u + 0.5) * 2 - c;
      const x = (e * p - b * q) / det - x0;
      const y = (a * q - d * p) / det - y0;
      // On the card, within its edges, else on a line of the grid or not: each 1 or 0.
      const onCard =
        Number(Math.min(x - card.x, y - card.y) >= 0) *
        Number(Math.max(x - right, y - bottom) <= 0);
      const lineX =
        Number(x > 1) *
        Number(Math.abs(x - Math.round(x / 25.4) * 25.4) < 0.15);
      const lineY =
        Number(y > 1) *
        Number(Math.abs(y - Math.round(y / 25.4) * 25.4) < 0.15);
      const from = (onCard * 2 + (1 - onCard) * Math.max(lineX, lineY)) * 3;
      data[at] = colours[from] as number;
      data[at + 1] = colours[from + 1] as number;
      data[at + 2] = colours[from + 2] as number;
      data[at + 3] = 255;
    }
  }
  return { data, width, height };
}

/** The C1 as links that answer in the process itself, which share its scans. */
export class StandInC1 {
  /** Each call that came, by its path and, for an operation, its capability and name. */
  readonly calls: string[] = [];
  /** The number of the last scan, whose id the scanner's last result names. */
  #scans = 1;
  /** How many more questions until a scan that runs is there; none runs below zero. */
  #left = -1;

  readonly options: C1StandInOptions;
  private readonly jpeg: (image: Rgba) => Uint8Array;

  constructor(
    jpeg: (image: Rgba) => Uint8Array,
    options: Partial<C1StandInOptions> = {},
  ) {
    this.jpeg = jpeg;
    this.options = { ...DEFAULTS, ...options };
  }

  /** A link to the stand-in, as the cutter opens one to a C1. */
  link(): UcpLink {
    return {
      transport: {
        post: async (path, body) => this.#post(path, body),
        stream: async function* () {},
        get: async (path) => {
          this.calls.push(path);
          return { status: 200, bytes: this.jpeg(standInMat()) };
        },
      },
      host: () => STAND_IN_C1.host,
      close: () => {},
    };
  }

  #post(path: string, body: Record<string, unknown>): UcpAnswer {
    const ok = (said: unknown): UcpAnswer => ({ status: 200, body: said });
    if (path !== UCP_PATHS.invoke) {
      this.calls.push(path);
      return path === UCP_PATHS.pair
        ? ok({
            authState: "AUTH_STATE_TOKEN_AUTHORIZED",
            token: STAND_IN_C1.token,
            sessionToken: "stand-in-session",
          })
        : ok({
            devices: [
              {
                id: "stand-in-c1",
                capability: {
                  device: {
                    deviceCode: "DQ003",
                    deviceName: STAND_IN_C1.name,
                    sn: STAND_IN_C1.serial,
                  },
                },
              },
            ],
          });
    }
    const call = `${String(body.capabilityId)} ${String(body.operation)}`;
    this.calls.push(call);
    switch (call) {
      case `${DEVICE_STATUS.capability} ${DEVICE_STATUS.operation}`:
        return ok({
          result: {
            mode: this.options.mode,
            sub_mode: this.options.loaded ? "loaded" : "unloaded",
            material_loaded: this.options.loaded,
            progress: 1,
          },
        });
      case `${START_SCAN.capability} ${START_SCAN.operation}`:
        this.#left = this.options.polls;
        return ok({ result: {} });
      case `${LAST_SCAN.capability} ${LAST_SCAN.operation}`:
        if (this.#left === 0) {
          this.#scans += 1;
        }
        this.#left -= 1;
        return ok({
          result: {
            artifact_uri: `artifact:stand-in-${this.#scans}`,
            ok: !(this.options.fails && this.#scans > 1),
            cancelled: false,
            width: RAW.width,
            height: RAW.height,
            dpi: 300,
            pixel_format: "jpeg",
          },
        });
      case `${CALIBRATION.capability} Get`:
        return ok({ result: { value: STAND_IN_CALIBRATION } });
      default:
        return { status: 400, body: { message: "no plan registered" } };
    }
  }
}
