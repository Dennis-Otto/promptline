/**
 * A scan of the O1's board, started by Promptline, as xTool Studio runs one: the O1
 * goes into its mode of measuring and home; its scanner measures how high the board
 * stands, at one place for the small board and two for the large one; then it rises
 * that high and runs along the board once for each strip, which Promptline fetches and
 * stitches by the calibration that the O1 keeps. The requests, their order, their
 * speeds and the events that answer them are those of xTool Studio's logs on an O1.
 * Nothing but the head and its scanner moves; nothing is printed.
 */
import type { O1Board } from "../../shared/camera/board.ts";
import type { StripGeometry } from "../../shared/camera/stitch.ts";
import type { ScanProgress, ScanStep } from "../../shared/device-scan.ts";
import { FILE_TYPE, LaserError, type X1Link } from "../x1/link.ts";

/** The requests and events of a scan, as xTool Studio sends and hears them. */
export const SCAN_PATHS = {
  measureStart: "/v1/project/measure/start",
  measureFinish: "/v1/project/measure/finish",
  home: "/v1/project/control/home",
  homed: "/v1/project/device/go-home/result",
  move: "/v1/project/control/absolute-move",
  moved: "/v1/project/device/move/result",
  start: "/v1/project/device/scan/start",
  result: "/v1/project/device/scan/result",
  config: "/v1/platform/device/config",
  state: "/v1/platform/device/state",
  sync: "/v1/platform/device/state/sync",
} as const;

/** The file of the scanner's calibration, and the strip of the last run, as files of the O1. */
export const CALIBRATION_FILE = "cisCalibData.json";
export const STRIP_FILE = "cis_photo_proc.jpeg";

/** How high the scanner may stand, in mm, as xTool Studio's limits of the O1's Z axis. */
export const Z_AXIS = {
  /** The highest it goes. */
  max: 219.8,
  /** Where the first measurement of the height starts. */
  lift: 216,
  /** How far above the board it scans where the O1 says no offset of its own. */
  offset: 6,
  /** Below this, the measurement found nothing. */
  min: 2,
} as const;

/** The speeds of the moves of a scan, in mm a minute, as xTool Studio's. */
const SPEED = { travel: 6000, approach: 2400, lift: 1200 } as const;
/** How long a move may take, in ms, which the O1 is told too. */
export const MOVE_TIME = 60_000;
/** How long the O1 may take to answer a move. */
const MOVE_ANSWER = 40_000;
/** How long going home may take, in ms. */
export const HOME_TIME = 180_000;
/** How long a run of the scanner may take, in ms. */
export const SCAN_TIME = 60_000;
/** How long the O1 has to say its mode, in ms; without an answer, it counts as free. */
export const STATE_TIME = 2000;

/** The modes in which the O1 does nothing else, as it names them. */
const FREE_MODES = new Set(["Idle", "Sleep"]);

/**
 * The codes of a measurement of the height that mean it failed, as xTool Studio names
 * them: the light's path dirty, its source missing or weak, data it can't read, the
 * axis out of its range, and the scanner not connected.
 */
const DETECT_FAILURES: Readonly<Record<number, string>> = {
  2: "the scanner's window is dirty",
  3: "the scanner's light is missing",
  4: "the measurement gave no data",
  7: "the board stands out of the scanner's reach",
  9: "the scanner's light is too weak",
  10: "the scanner isn't connected",
};

/** The modes of xTool Studio's calibration for each board. */
const MODES: Readonly<Record<O1Board, string>> = {
  o1: "largeBoard",
  "o1-small": "smallBoard",
};

type Json = Record<string, unknown>;
const isJson = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** What of the link to the O1 a scan uses. */
export type ScanLink = Pick<X1Link, "request" | "nextEvent" | "download">;

/** The scan of a board, as the O1's calibration plans it. */
export interface BoardPlan {
  /** Where the head stands across the board for each strip, in mm. */
  readonly positions: readonly number[];
  /** How far the scanner runs along the board, in mm. */
  readonly length: number;
  /** How fast it runs, in mm a minute. */
  readonly speed: number;
  /** The resolution that the O1 scans at, in dpi. */
  readonly dpi: number;
  /** How the strips lie on the board. */
  readonly geometry: StripGeometry;
}

/** The numbers of the O1's configuration that a scan takes. */
export interface ScanConfig {
  /** Where the head stands along the board while it measures the height, in mm. */
  readonly measureX: number;
  /** How far above the board it scans, in mm. */
  readonly offset: number;
}

/** A number of a JSON, where it is one. */
const numberOf = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

/** Where the head stands across the board, in mm, by a position of the calibration. */
const yOf = (position: unknown): number | null =>
  isJson(position) ? numberOf(position.y) : null;

/** The scan of a board as the O1's calibration plans it; a LaserError where it plans none. */
export function boardPlan(calibration: unknown, board: O1Board): BoardPlan {
  const mode = MODES[board];
  const root = isJson(calibration) ? calibration : {};
  const list = Array.isArray(root.getImgList) ? root.getImgList : [];
  const rois = Array.isArray(root.roi) ? root.roi : [];
  const entry = list.find(
    (each) =>
      isJson(each) && isJson(each.scanPara) && each.scanPara.mode === mode,
  ) as Json | undefined;
  const roi = rois.find((each) => isJson(each) && each.mode === mode) as
    | Json
    | undefined;
  const para = (entry?.scanPara ?? {}) as Json;
  const moves = isJson(entry?.movePos) ? entry.movePos : {};
  const positions = (
    board === "o1"
      ? [moves.firstScanPosition, moves.secondScanPosition]
      : [moves.scanPosition]
  ).map(yOf);
  const matrix = roi?.perspectiveMatrix;
  const dpi = numberOf(root.cisDpi) ?? 300;
  const scanDpi = numberOf(para.dpi);
  const length = numberOf(para.length);
  if (
    !(
      roi &&
      scanDpi &&
      length &&
      positions.every((each) => each !== null) &&
      Array.isArray(matrix) &&
      matrix.length === 9 &&
      matrix.every((each) => numberOf(each) !== null)
    )
  ) {
    throw new LaserError(
      "transfer",
      "The O1 keeps no calibration of its scanner for this board: calibrate it in xTool Studio first.",
    );
  }
  return {
    positions: positions as number[],
    length,
    speed: numberOf(para.speed) ?? 3600,
    dpi,
    geometry: {
      perspective: matrix as number[],
      stretch: scanDpi / dpi,
      step:
        (numberOf(roi.stitchStepOffset) ?? 0) +
        (numberOf(roi.stitchOffsetCompMm) ?? 0),
    },
  };
}

/** The numbers of the O1's configuration that a scan takes, as xTool Studio reads them. */
export async function scanConfig(link: ScanLink): Promise<ScanConfig> {
  const config = await link
    .request("GET", SCAN_PATHS.config, {
      data: { kv: "measureXPos.scanHeightOffset.zValueOffset" },
    })
    .catch(() => ({}) as Json);
  return {
    measureX: numberOf(config.measureXPos) ?? 0,
    offset:
      numberOf(config.scanHeightOffset) ??
      numberOf(config.zValueOffset) ??
      Z_AXIS.offset,
  };
}

/**
 * Refuses a scan while the O1 does something else, as far as it says its mode within
 * a moment of being asked; one that doesn't say is asked to start all the same.
 */
export async function freeForScan(link: ScanLink): Promise<void> {
  const said = link.nextEvent(SCAN_PATHS.state, STATE_TIME);
  said.catch(() => {});
  await link.request("POST", SCAN_PATHS.sync, { data: {} }).catch(() => ({}));
  const mode = await said.then(
    (state) => (typeof state.mode === "string" ? state.mode : null),
    () => null,
  );
  if (mode !== null && !FREE_MODES.has(mode)) {
    throw new LaserError("busy", `The O1 is busy: it is in its mode ${mode}.`);
  }
}

/** What the O1 said, with the code that it answered, for an error. */
type Refusal = (code: number, said: string) => LaserError;

/** A request that the O1 didn't finish, by its path. */
const refusedAt =
  (url: string): Refusal =>
  (code, said) =>
    new LaserError(
      "refused",
      `The O1 couldn't finish ${url}: ${code} ${said}`.trim(),
      code,
    );

/**
 * The O1 not going home, the first move of a scan, in words for the agent and the user:
 * what it answered, that nothing was scanned, what to check before starting the scan
 * once more, and how to take a scan of xTool Studio instead.
 */
const homeRefused: Refusal = (code, said) =>
  new LaserError(
    "home-failed",
    `The O1 couldn't go home, the first move of its scan: it answered ${`${code} ${said}`.trim()}. Nothing was scanned. Ask the user to check that its lid and doors are closed, that the board lies flat in its place, that nothing is in the way of its head and that the O1 shows no error, then start the scan once more. Or the user scans the board in xTool Studio, and fetch_o1_scan without start, or Fetch last scan in the window, takes that scan.`,
    code,
  );

/** Sends a request and waits for the event that answers it, which must say no error. */
async function answered(
  link: ScanLink,
  url: string,
  event: string,
  time: number,
  options: { readonly data?: Json; readonly params?: Json },
  refused: Refusal = refusedAt(url),
): Promise<Json> {
  const result = link.nextEvent(event, time);
  // Where the request fails first, its error counts, and the wait's goes quiet.
  result.catch(() => {});
  await link.request("POST", url, { ...options, timeout: MOVE_ANSWER });
  const info = await result;
  const code = Number(info.code ?? 0);
  if (code !== 0) {
    throw refused(code, String(info.msg ?? info.message ?? ""));
  }
  return info;
}

/** Moves one axis of the head to a place, in mm, as fast as given, and waits until it arrived. */
async function move(
  link: ScanLink,
  axis: "x" | "y" | "z",
  to: number,
  speed: number,
): Promise<void> {
  await answered(link, SCAN_PATHS.move, SCAN_PATHS.moved, MOVE_TIME, {
    data: {
      coor: { [axis]: Math.round(to * 100) / 100, waitTime: MOVE_TIME },
      speed,
    },
  });
}

/** Runs the scanner as a request asks, and gives its result. */
async function run(link: ScanLink, data: Json): Promise<Json> {
  const result = link.nextEvent(SCAN_PATHS.result, SCAN_TIME);
  result.catch(() => {});
  await link.request("POST", SCAN_PATHS.start, { data, timeout: MOVE_ANSWER });
  return result;
}

/**
 * Measures how high the board stands under the head at a place across the board, as
 * xTool Studio does: the head at its place for measuring, the scanner lowered to zero,
 * then measuring up from `from`; the height in mm where the scanner found the board.
 * Where `limit` is given, a measurement that reached it counts as that height, as for
 * the second place on the large board.
 */
export async function measureHeight(
  link: ScanLink,
  y: number,
  config: ScanConfig,
  dpi: number,
  from: number = Z_AXIS.lift,
  limit = false,
): Promise<number> {
  await move(link, "x", 0, SPEED.travel);
  await move(link, "y", y, SPEED.travel);
  await move(link, "x", config.measureX, SPEED.approach);
  await move(link, "z", 0, SPEED.lift);
  const info = await run(link, {
    dpi,
    is_high_detect: true,
    mode: "z-measure",
    speed: SPEED.lift,
    z: from,
  });
  const detect = DETECT_FAILURES[Number(info.detect_code ?? 0)];
  if (detect) {
    throw new LaserError(
      "scan-failed",
      `The O1 couldn't measure the board's height: ${detect} (${String(info.detect_code)}).`,
    );
  }
  let z = Number(info.z_coord);
  const status = Number(info.sta ?? 0);
  if (limit && status !== 0 && z >= from - 2) {
    // The scanner reached the top of its way: the board is no higher there.
  } else if (status !== 0) {
    throw new LaserError(
      "scan-failed",
      `The O1 couldn't measure the board's height: ${status} at ${z.toFixed(2)} mm. Take away what stands out of the board.`,
    );
  } else if (info.is_detect === false) {
    if (!limit) {
      throw new LaserError(
        "scan-failed",
        "The O1 found no board under its scanner.",
      );
    }
    z = from;
  }
  if (!(Number.isFinite(z) && z >= Z_AXIS.min)) {
    throw new LaserError(
      "scan-failed",
      "The O1 found no board under its scanner.",
    );
  }
  return z;
}

/**
 * Scans the board of a plan, as xTool Studio does, and gives the strips as the O1
 * sends them: its mode of measuring, home, then on the large board the height at each
 * place first, the lowest counting, and on the small one at its place before its
 * strip; each strip from that height. Its mode of measuring ends, however the scan
 * ends. Each step says itself to `progress` before it runs.
 */
export async function scanStrips(
  link: ScanLink,
  plan: BoardPlan,
  config: ScanConfig,
  progress: (progress: ScanProgress) => void,
): Promise<Uint8Array[]> {
  const { positions } = plan;
  const of = 1 + positions.length + 2 * positions.length + 1;
  let done = 0;
  const say = (step: ScanStep) => {
    progress({ step, done, of });
    done += 1;
  };
  await link.request("POST", SCAN_PATHS.measureStart).catch((error) => {
    throw new LaserError(
      "busy",
      `The O1 can't scan now: ${(error as Error).message}`,
    );
  });
  try {
    say("home");
    await answered(
      link,
      SCAN_PATHS.home,
      SCAN_PATHS.homed,
      HOME_TIME,
      { params: { axis: "ALL" } },
      homeRefused,
    );
    // Several places: each measured first, the scanner raised between them, and the
    // height where the board stands highest counts, as Studio takes it.
    const several = positions.length > 1;
    let lift = 0;
    if (several) {
      say("measure");
      lift = await measureHeight(
        link,
        positions[0] as number,
        config,
        plan.dpi,
      );
      for (const y of positions.slice(1)) {
        say("measure");
        await move(link, "z", 0, SPEED.lift);
        const next = await measureHeight(
          link,
          y,
          config,
          plan.dpi,
          Math.min(lift + 5, Z_AXIS.max),
          true,
        );
        lift = Math.min(lift, next);
      }
    }
    const strips: Uint8Array[] = [];
    for (const y of positions) {
      if (several) {
        await move(link, "x", 0, SPEED.travel);
        await move(link, "y", y, SPEED.travel);
      } else {
        say("measure");
        lift = await measureHeight(link, y, config, plan.dpi);
      }
      say("scan");
      await move(
        link,
        "z",
        Math.min(lift + config.offset, Z_AXIS.max),
        SPEED.lift,
      );
      await move(link, "x", 0, SPEED.approach);
      const info = await run(link, {
        dpi: plan.dpi,
        mode: "x-imaging",
        speed: plan.speed,
        x: plan.length,
      });
      if (Number(info.sta ?? 0) !== 0) {
        throw new LaserError(
          "scan-failed",
          `The O1's scanner stopped: ${String(info.sta)}.`,
        );
      }
      say("fetch");
      strips.push(await link.download(FILE_TYPE.config, STRIP_FILE));
    }
    say("stitch");
    return strips;
  } finally {
    await link.request("POST", SCAN_PATHS.measureFinish).catch(() => undefined);
  }
}
