/**
 * A stand-in for the user's O1, as the end-to-end test names it in
 * PROMPTLINE_O1_STAND_IN while the app runs, and as the tests take it: a link that
 * answers Promptline's requests as an O1 answered xTool Studio's in its logs, sends the
 * events that end each move and each run of its scanner a moment later, and keeps the
 * files of a scan: a calibration of its own, made up, and the strips of a board with a
 * white card on it, painted as its scanner would see them. The whole way of a scan runs
 * through it, and no device is ever reached.
 */
import type { O1Board } from "../../shared/camera/board.ts";
import type { Rgba } from "../../shared/camera/lens.ts";
import type { Codec } from "../x1/laser.ts";
import { type Clock, LaserError, type RequestOptions } from "../x1/link.ts";
import {
  PERIPHERALS,
  type PrinterLink,
  type PrinterRecord,
} from "./printer.ts";
import { CALIBRATION_FILE, SCAN_PATHS, STRIP_FILE } from "./scan.ts";

type Json = Record<string, unknown>;

/** The paired O1 that the stand-in is, its token made up. */
export const STAND_IN_RECORD: PrinterRecord = {
  ip: "192.0.2.20",
  name: "xTool O1",
  serial: "STAND-IN-O1",
  token: "stand-in",
  fingerprint: null,
};

/** How the stand-in behaves: the board in it, its lid, its mode, and how fast it is. */
export interface StandInOptions {
  /** The board that lies in it, by the O1's number: 1 large, 2 small, 3 for textiles. */
  readonly pallet: number;
  readonly lid: boolean;
  /** The mode that it says, such as Idle or WorkPlay while it prints. */
  readonly mode: string;
  /** The code of its measurement of the height, 0 where it measures. */
  readonly detect: number;
  /** How much of the O1's strips of 2592 × 5000 pixels its strips are. */
  readonly resolution: number;
  /** How long a move takes, in ms; going home and a run of the scanner take longer. */
  readonly delay: number;
}

const DEFAULTS: StandInOptions = {
  pallet: 2,
  lid: false,
  mode: "Idle",
  detect: 0,
  resolution: 1,
  delay: 0,
};

/**
 * The options of the words that the end-to-end test names, separated by commas: large,
 * small or textile for the board, lid-open, busy, dirty for a scanner that measures
 * nothing, and slow for moves that take a moment, so that the window shows each step.
 */
export function standInOptions(words: string): StandInOptions {
  const said = new Set(words.split(",").map((word) => word.trim()));
  return {
    ...DEFAULTS,
    pallet: said.has("large") ? 1 : said.has("textile") ? 3 : 2,
    lid: said.has("lid-open"),
    mode: said.has("busy") ? "WorkPlay" : "Idle",
    detect: said.has("dirty") ? 2 : 0,
    delay: said.has("slow") ? 150 : 0,
  };
}

/** The resolution of the stand-in's scanner along its way and across it, in dpi. */
const SCAN_DPI = 317.5;
const CIS_DPI = 300;
/** The size of a strip of the O1, in pixels. */
const STRIP = { width: 2592, height: 5000 } as const;
/** Where the stand-in's head stands for each strip of a board, in mm. */
const PLACES: Readonly<Record<O1Board, readonly number[]>> = {
  o1: [10, -200],
  "o1-small": [-100],
};
/** How far the second strip of the large board lies further down, in mm. */
const STEP = 210;
/** Where the stand-in's strips begin on each board, in pixels of the board. */
const ORIGINS: Readonly<Record<O1Board, readonly [number, number]>> = {
  o1: [-336, -155],
  "o1-small": [-324, -318],
};
/** The white card on the board, in mm from its corner. */
export const STAND_IN_CARD = { x: 120, y: 30, width: 60, height: 50 } as const;
/** The greys that the scanner sees of the board, the card and what lies beyond the board. */
const GREYS = { board: 30, card: 200, beyond: 8 } as const;

/** The size of each board in mm. */
const SIZES: Readonly<Record<O1Board, readonly [number, number]>> = {
  o1: [330, 420],
  "o1-small": [330, 122],
};

/** The perspective matrix of a board's strips at a resolution: a scale and a shift. */
function matrixOf(board: O1Board, resolution: number): number[] {
  const scale = (10 * 25.4) / CIS_DPI / resolution;
  const [x, y] = ORIGINS[board];
  return [scale, 0, x, 0, scale, y, 0, 0, 1];
}

/** The stand-in's calibration of its scanner, as the O1 keeps its cisCalibData.json. */
export function standInCalibration(resolution = 1): Json {
  return {
    version: 1,
    cisDpi: CIS_DPI,
    getImgList: [
      {
        scanPara: {
          mode: "largeBoard",
          dpi: SCAN_DPI,
          axis: "x",
          length: 400,
          speed: 3600,
        },
        movePos: {
          firstScanPosition: { x: 0, y: PLACES.o1[0] },
          secondScanPosition: { x: 0, y: PLACES.o1[1] },
        },
      },
      {
        scanPara: {
          mode: "smallBoard",
          dpi: SCAN_DPI,
          axis: "x",
          length: 400,
          speed: 3600,
        },
        movePos: { scanPosition: { x: 0, y: PLACES["o1-small"][0] } },
      },
    ],
    roi: [
      {
        mode: "largeBoard",
        width: 330,
        height: 420,
        stitchStepOffset: STEP,
        perspectiveMatrix: matrixOf("o1", resolution),
      },
      {
        mode: "smallBoard",
        width: 330,
        height: 122,
        perspectiveMatrix: matrixOf("o1-small", resolution),
      },
    ],
  };
}

/**
 * A strip of a board as the stand-in's scanner sees it, the strip of an index: each
 * pixel the grey of where the calibration puts it on the board.
 */
export function standInStrip(
  board: O1Board,
  index: number,
  resolution = 1,
): Rgba {
  const width = Math.round(STRIP.width * resolution);
  const height = Math.round(STRIP.height * resolution);
  const [a, , c, , e, f] = matrixOf(board, resolution) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const stretch = SCAN_DPI / CIS_DPI;
  const [long, tall] = SIZES[board];
  const card = STAND_IN_CARD;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let row = 0; row < height; row += 1) {
    const x = height / stretch - 1 - row / stretch;
    const u = (a * x + c) / 10;
    for (let column = 0; column < width; column += 1) {
      const v = (e * column + f) / 10 + index * STEP;
      const grey =
        u < 0 || v < 0 || u >= long || v >= tall
          ? GREYS.beyond
          : u >= card.x &&
              v >= card.y &&
              u < card.x + card.width &&
              v < card.y + card.height
            ? GREYS.card
            : GREYS.board;
      const at = (row * width + column) * 4;
      data[at] = grey;
      data[at + 1] = grey;
      data[at + 2] = grey;
      data[at + 3] = 255;
    }
  }
  return { data, width, height };
}

/** The boards of the O1 by its number. */
const BOARDS: Readonly<Record<number, O1Board>> = { 1: "o1", 2: "o1-small" };

/** A waiter for an event of the stand-in, as X1Link keeps them. */
interface Waiting {
  readonly path: string;
  readonly matches: (data: Json) => boolean;
  resolve(data: Json): void;
}

/** The O1 as a link that answers in the process itself. */
export class StandInO1 implements PrinterLink {
  /** Each request that came, in its order. */
  readonly requests: {
    readonly method: string;
    readonly url: string;
    readonly data: Json;
    readonly params: Json;
  }[] = [];
  /** Where the head stands, in mm. */
  readonly head = { x: 0, y: 0, z: 0 };
  #mode: string;
  #strip = -1;
  #waiting = new Set<Waiting>();

  readonly options: StandInOptions;
  private readonly clock: Clock;
  private readonly codec: Pick<Codec, "jpeg">;

  constructor(
    clock: Clock,
    codec: Pick<Codec, "jpeg">,
    options: Partial<StandInOptions> = {},
  ) {
    this.clock = clock;
    this.codec = codec;
    this.options = { ...DEFAULTS, ...options };
    this.#mode = this.options.mode;
  }

  /** The board that lies in it, where it is one that it scans. */
  get #board(): O1Board | undefined {
    return BOARDS[this.options.pallet];
  }

  async connect(token: string): Promise<string> {
    return token || STAND_IN_RECORD.token;
  }

  close(): void {
    this.#waiting.clear();
  }

  nextEvent(
    path: string,
    timeout: number,
    matches: (data: Json) => boolean = () => true,
  ): Promise<Json> {
    return new Promise((resolve, reject) => {
      const waiting = { path, matches, resolve };
      this.#waiting.add(waiting);
      void this.clock.wait(timeout).then(() => {
        if (this.#waiting.delete(waiting)) {
          reject(
            new LaserError("timeout", "The laser sent no result in time."),
          );
        }
      });
    });
  }

  /** Sends an event after it took its time, to those who wait for it. */
  #later(ms: number, path: string, data: Json): void {
    void this.clock.wait(ms).then(() => {
      for (const waiting of this.#waiting) {
        if (waiting.path === path && waiting.matches(data)) {
          this.#waiting.delete(waiting);
          waiting.resolve(data);
        }
      }
    });
  }

  async request(
    method: string,
    url: string,
    options: RequestOptions = {},
  ): Promise<Json> {
    const data = options.data ?? {};
    const params = options.params ?? {};
    this.requests.push({ method, url, data, params });
    const { delay } = this.options;
    switch (url) {
      case PERIPHERALS:
        return {
          doors: [
            { status: true, type: 1 },
            { status: true, type: 2 },
          ],
          filter: { status: true },
          lid: this.options.lid,
          pallet: this.options.pallet,
        };
      case SCAN_PATHS.config:
        return { measureXPos: 4.2, scanHeightOffset: 12, zValueOffset: 11 };
      case SCAN_PATHS.sync:
        this.#later(delay, SCAN_PATHS.state, { mode: this.#mode });
        return {};
      case SCAN_PATHS.measureStart:
        if (this.#mode !== "Idle") {
          throw new LaserError(
            "refused",
            `The laser refused POST ${url}: 2 device busy`,
            2,
          );
        }
        this.#mode = "Measure";
        return {};
      case SCAN_PATHS.measureFinish:
        this.#mode = "Idle";
        return {};
      case SCAN_PATHS.home:
        Object.assign(this.head, { x: 0, y: 0, z: 0 });
        this.#later(delay * 4, SCAN_PATHS.homed, { code: 0 });
        return {};
      case SCAN_PATHS.move:
        Object.assign(this.head, (data.coor ?? {}) as Json);
        this.#later(delay, SCAN_PATHS.moved, { code: 0 });
        return {};
      case SCAN_PATHS.start:
        this.#later(delay * 3, SCAN_PATHS.result, this.#scanned(data));
        return {};
      default:
        throw new LaserError(
          "refused",
          `The laser refused ${method} ${url}: 404 unknown`,
          404,
        );
    }
  }

  /** What a run of the scanner says, as the O1's did in Studio's logs. */
  #scanned(data: Json): Json {
    const common = { dpi: CIS_DPI, quality: 100, trigger_source: 90 };
    if (data.mode === "z-measure") {
      return {
        ...common,
        sta: 0,
        detect_code: this.options.detect,
        is_detect: true,
        mode: 6,
        z: data.z,
        z_coord: 200.6 + (this.head.y < -150 ? 0.4 : 0),
      };
    }
    const board = this.#board as O1Board;
    this.#strip = PLACES[board].indexOf(this.head.y);
    return {
      ...common,
      sta: 0,
      width: Math.round(STRIP.width * this.options.resolution),
      height: Math.round(STRIP.height * this.options.resolution),
      mode: 2,
    };
  }

  async download(_type: number, name: string): Promise<Uint8Array> {
    if (name === CALIBRATION_FILE) {
      return new TextEncoder().encode(
        JSON.stringify(standInCalibration(this.options.resolution)),
      );
    }
    if (name === STRIP_FILE && this.#strip >= 0) {
      return this.codec.jpeg(
        standInStrip(
          this.#board as O1Board,
          this.#strip,
          this.options.resolution,
        ),
      );
    }
    throw new LaserError("refused", `The laser has no file ${name}.`);
  }
}
