/**
 * The user's O1 Omni Printer: found in the network as the X1 is, paired by its button,
 * and read: which board lies in it, and the last scan of a board that xTool Studio
 * keeps, as the photo of the bed under the drawing with the material found on it. On
 * the user's click, or where the agent is asked to and the user agrees, Promptline
 * also scans the board itself, as Studio does (scan.ts): the only thing of the O1 that
 * it moves. It prints nothing; xTool Studio does that.
 */
import type { BlankStage, BlanksFound } from "../../shared/camera/blank.ts";
import {
  type BlankFacts,
  blanksOnBed,
  factsOf,
} from "../../shared/camera/blank-bed.ts";
import {
  BOARD_HEIGHTS,
  BOARD_WIDTH,
  boardColour,
  boardCrop,
  boardOf,
  boardScale,
  type O1Board,
} from "../../shared/camera/board.ts";
import type { Rgba } from "../../shared/camera/lens.ts";
import { BOARD_SCALE } from "../../shared/camera/stitch.ts";
import type { ScanProgress } from "../../shared/device-scan.ts";
import type { BedPhoto } from "../../shared/document/bed.ts";
import { type BlankSearch, inlineWork, type StripsAsk } from "../work/jobs.ts";
import {
  discover,
  type FoundLaser,
  newAddresses,
  type Udp,
} from "../x1/discovery.ts";
import type { Capture, Codec, LaserStatus } from "../x1/laser.ts";
import { type Clock, FILE_TYPE, LaserError, type X1Link } from "../x1/link.ts";
import {
  boardPlan,
  CALIBRATION_FILE,
  freeForScan,
  scanConfig,
  scanStrips,
} from "./scan.ts";

/** The kind that the O1 names itself by in the network. */
export const O1_CODE = "DT002";

/** Where the O1 says what lies in it: its doors, its lid and its board. */
export const PERIPHERALS = "/v1/project/device/peripheral-status";

/** The boards that the O1 says lie in it, by its number for each; 3 is the board for textiles. */
const PALLETS: Readonly<Record<number, O1Board>> = { 1: "o1", 2: "o1-small" };

/** What of the link to the O1 the printer uses, so that a stand-in can take its place. */
export type PrinterLink = Pick<
  X1Link,
  "connect" | "request" | "nextEvent" | "download" | "close"
>;

/** What the app keeps of the paired O1. */
export interface PrinterRecord {
  readonly ip: string;
  readonly name: string;
  readonly serial: string;
  /** The token of the pairing, which the O1 asks for again. */
  readonly token: string;
  /** The fingerprint of its certificate, which it keeps from then on. */
  readonly fingerprint: string | null;
}

/** Where the record lives, the token encrypted. */
export interface PrinterStore {
  read(): PrinterRecord | null;
  write(record: PrinterRecord | null): void;
}

/**
 * A scan of a board that xTool Studio keeps: when it was made, and what reads its bytes,
 * which only a scan not read before takes.
 */
export interface StudioScan {
  readonly read: () => Uint8Array;
  readonly taken: Date;
}

/** What the service takes from the system, so that the tests give fakes. */
export interface PrinterDeps {
  /** A link to the O1 at an address, which refuses a certificate other than one pinned. */
  link(
    ip: string,
    pinned: string | null,
  ): { link: PrinterLink; fingerprint(): string | null };
  udp(): Udp;
  readonly clock: Clock;
  readonly store: PrinterStore;
  readonly codec: Pick<Codec, "decode" | "jpeg">;
  /**
   * The newest scan of a board that xTool Studio keeps, of the O1 of a serial number
   * where Studio knows it, else of any O1; null for none.
   */
  studioScan(serial: string | null): StudioScan | null;
  /**
   * Finds the blanks on a scan exactly, each stage as it is done: in a thread of its
   * own in the app, here where none is given.
   */
  blanks?:
    | ((
        search: BlankSearch,
        progress?: (stage: BlankStage) => void,
      ) => Promise<BlanksFound>)
    | undefined;
  /**
   * Stitches the strips of a scan onto the board, made brighter as xTool Studio makes
   * them: in a thread of its own in the app, here where none is given.
   */
  stitch?: ((ask: StripsAsk) => Promise<Rgba | null>) | undefined;
}

/**
 * The last scan of a board, under the drawing, with the board that it is of, how
 * exactly each blank was found, in the order of its pieces, and how long that took, in ms.
 */
export interface BoardScan extends Capture {
  readonly board: O1Board;
  readonly blanks?: readonly BlankFacts[] | undefined;
  readonly time?: number | undefined;
}

/** Shows the blanks of a scan as they are found: the scan, and what the stage found. */
export type BlankLook = (photo: BedPhoto, stage: BlankStage) => void;

/** The board that lies in the O1, where it scans it; a LaserError where it doesn't or the lid is open. */
async function scannedBoard(link: PrinterLink): Promise<O1Board> {
  const said = await link.request("GET", PERIPHERALS);
  if (said.lid === true) {
    throw new LaserError(
      "lid-open",
      "The lid of the O1 is open: close it first.",
    );
  }
  const board = PALLETS[Number(said.pallet)];
  if (!board) {
    throw new LaserError(
      "wrong-board",
      "No board lies in the O1 that it scans: put in its large or its small board.",
    );
  }
  return board;
}

/** Stitches the strips of a scan in the main process itself, as the tests do. */
export const stitchHere = (ask: StripsAsk): Promise<Rgba | null> =>
  inlineWork.run("stitchedBoard", ask);

/** Finds the blanks on a scan in the main process itself, as the tests do. */
export const blanksHere = (
  search: BlankSearch,
  progress?: (stage: BlankStage) => void,
): Promise<BlanksFound> => inlineWork.run("findBlanks", search, progress);

export class Printer {
  #busy = false;
  /** The last scan that Promptline itself made of the board, while the app runs. */
  #own: BoardScan | null = null;
  /** The last of xTool Studio's scans read, by when it was made, so that it is read once. */
  #studio: { readonly taken: number; readonly scan: BoardScan } | null = null;

  private readonly deps: PrinterDeps;
  readonly #newAddress: ReturnType<typeof newAddresses>;

  constructor(deps: PrinterDeps) {
    this.deps = deps;
    this.#newAddress = newAddresses(deps.udp, deps.clock);
  }

  status(): LaserStatus {
    const record = this.deps.store.read();
    return {
      paired: record !== null,
      ip: record?.ip ?? null,
      name: record?.name ?? null,
      serial: record?.serial ?? null,
      busy: this.#busy,
    };
  }

  /** The O1s in the network, and at the addresses named. */
  async discover(addresses: readonly string[] = []): Promise<FoundLaser[]> {
    const found = await discover(this.deps.udp(), this.deps.clock, addresses);
    return found.filter((each) => each.code === O1_CODE);
  }

  /** One thing at a time: the O1 answers one request before the next. */
  async #alone<T>(work: () => Promise<T>): Promise<T> {
    if (this.#busy) {
      throw new LaserError(
        "refused",
        "The O1 is still busy with the last request.",
      );
    }
    this.#busy = true;
    try {
      return await work();
    } finally {
      this.#busy = false;
    }
  }

  /**
   * Pairs with the O1 at an address, which asks for its button: `button` says so to the
   * user, then the pairing waits for the press; the record is kept.
   */
  async pair(
    printer: Pick<FoundLaser, "ip" | "name" | "serial">,
    button: () => void,
  ): Promise<LaserStatus> {
    await this.#alone(async () => {
      const { link, fingerprint } = this.deps.link(printer.ip, null);
      const token = await link.connect("", button);
      link.close();
      this.deps.store.write({
        ip: printer.ip,
        name: printer.name,
        serial: printer.serial,
        token,
        fingerprint: fingerprint(),
      });
    });
    return this.status();
  }

  /** Forgets the paired O1. */
  forget(): void {
    this.deps.store.write(null);
  }

  /** The paired O1's record; a LaserError where none is paired. */
  #record(): PrinterRecord {
    const record = this.deps.store.read();
    if (!record) {
      throw new LaserError("pairing", "No O1 is paired with Promptline yet.");
    }
    return record;
  }

  /**
   * A link to the paired O1 for some work, by the token of its pairing, closed afterwards.
   * Where the O1 itself doesn't answer at its address, it is looked for in the network,
   * as the router may have given it another, which is kept once the O1 answered there.
   */
  #linked<T>(work: (link: PrinterLink) => Promise<T>): Promise<T> {
    const record = this.#record();
    return this.#alone(async () => {
      const known = this.deps.link(record.ip, record.fingerprint);
      let { link } = known;
      let { ip } = record;
      try {
        const token = await link.connect(record.token).catch(async (error) => {
          const moved =
            known.fingerprint() === null
              ? await this.#newAddress(record)
              : null;
          if (!moved) {
            throw error;
          }
          ip = moved;
          link = this.deps.link(ip, record.fingerprint).link;
          return link.connect(record.token);
        });
        // Kept, unless the user forgot the O1 meanwhile.
        if (
          (token !== record.token || ip !== record.ip) &&
          this.deps.store.read()
        ) {
          this.deps.store.write({ ...record, ip, token });
        }
        return await work(link);
      } finally {
        link.close();
      }
    });
  }

  /**
   * The board that lies in the paired O1, as it says it, or null where it says none
   * that Promptline knows, such as the board for textiles. Only read: nothing moves.
   */
  async board(): Promise<O1Board | null> {
    return this.#linked(async (link) => {
      const { pallet } = await link.request("GET", PERIPHERALS);
      return PALLETS[Number(pallet)] ?? null;
    });
  }

  /**
   * Scans the board that lies in the paired O1, as xTool Studio does, and gives it as
   * the last scan does: cut to the board, laid on it in mm from its corner, with the
   * material found on it. First the O1 is asked, which moves nothing: whether its lid
   * is closed, which board lies in it, whether it does something else, and how its
   * scanner is calibrated; then `confirm` asks the user with the board, and only on a
   * yes does the head move. As the answer may take minutes, the lid and the board are
   * looked at once more after it, and another board is another question. Null where the
   * user said no. Each step of the scan says itself to `progress`. The scan is kept as
   * the last one, newer than Studio's.
   */
  async scanBoard(
    confirm: (board: O1Board) => Promise<boolean>,
    progress: (progress: ScanProgress) => void = () => {},
    look?: BlankLook,
  ): Promise<BoardScan | null> {
    return this.#linked(async (link) => {
      progress({ step: "check", done: 0, of: 1 });
      let board = await scannedBoard(link);
      await freeForScan(link);
      const file = await link.download(FILE_TYPE.config, CALIBRATION_FILE);
      let calibration: unknown = null;
      try {
        calibration = JSON.parse(new TextDecoder().decode(file));
      } catch {
        // A calibration that isn't JSON plans no scan, as below.
      }
      let plan = boardPlan(calibration, board);
      const config = await scanConfig(link);
      let agreed: O1Board | null = null;
      while (agreed !== board) {
        if (!(await confirm(board))) {
          return null;
        }
        agreed = board;
        board = await scannedBoard(link);
        plan = boardPlan(calibration, board);
      }
      const strips = (await scanStrips(link, plan, config, progress)).map(
        (bytes) => this.deps.codec.decode(bytes),
      );
      const size = { width: BOARD_WIDTH, height: BOARD_HEIGHTS[board] };
      // Stitched and made brighter in the thread of the work: seconds for a large board.
      const image = strips.every((strip) => strip !== null)
        ? await (this.deps.stitch ?? stitchHere)({
            strips: strips as Rgba[],
            geometry: plan.geometry,
            size,
          })
        : null;
      if (!image) {
        throw new LaserError(
          "transfer",
          "The strips of the O1's scan are no pictures that Promptline stitches.",
        );
      }
      const scan = await this.#onBoard(
        image,
        BOARD_SCALE,
        board,
        new Date(this.deps.clock.now()),
        look,
      );
      this.#own = scan;
      return scan;
    });
  }

  /**
   * A scan cut to a board, as the photo of the bed, with the blanks found on it exactly,
   * each stage shown by `look` as it is done.
   */
  async #onBoard(
    image: Rgba,
    scale: number,
    board: O1Board,
    taken: Date,
    look?: BlankLook,
  ): Promise<BoardScan> {
    const jpeg = this.deps.codec.jpeg(image);
    const photo: BedPhoto = {
      src: `data:image/jpeg;base64,${Buffer.from(jpeg).toString("base64")}`,
      x: 0,
      y: 0,
      width: BOARD_WIDTH,
      height: BOARD_HEIGHTS[board],
      taken: taken.toISOString(),
      camera: "board",
      thickness: 0,
    };
    const found = await this.blanks(
      { photo: image, scale, board: boardColour(image, scale) },
      look && ((stage) => look(photo, stage)),
    );
    const { zone, pieces, outlines, blanks } = blanksOnBed(
      found,
      { width: photo.width, height: photo.height },
      [0, 0],
    );
    return {
      photo,
      zone,
      pieces,
      outlines,
      board,
      blanks: blanks.map(factsOf),
      time: Math.round(found.times.total),
    };
  }

  /**
   * The last scan of the board: Promptline's own where it is newer than the last that
   * xTool Studio keeps, else Studio's, cut to the board and laid on it in mm from its
   * corner, with the material found on it: no new scan, and nothing moves. For
   * Studio's, the O1 itself has no part in it, so that it needn't be paired.
   */
  async lastScan(look?: BlankLook): Promise<BoardScan> {
    const scan = this.deps.studioScan(this.deps.store.read()?.serial ?? null);
    const own = this.#own;
    if (own && !(scan && scan.taken.getTime() > Date.parse(own.photo.taken))) {
      return own;
    }
    if (!scan) {
      throw new LaserError(
        "no-scan",
        "xTool Studio keeps no scan of the O1's board yet.",
      );
    }
    const read = this.#studio;
    if (read && read.taken === scan.taken.getTime()) {
      return read.scan;
    }
    let bytes: Uint8Array;
    try {
      bytes = scan.read();
    } catch {
      // Studio took the file away or still writes it.
      throw new LaserError(
        "transfer",
        "xTool Studio's scan of the O1's board can't be read just now.",
      );
    }
    const raw = this.deps.codec.decode(bytes);
    const image = raw ? boardCrop(raw) : null;
    if (!(raw && image)) {
      throw new LaserError(
        "transfer",
        "The scan of the O1's board is no picture that Promptline reads.",
      );
    }
    // The large board's scan is more than three times as long as the small one's.
    const found = await this.#onBoard(
      image,
      boardScale(raw),
      boardOf(raw),
      scan.taken,
      look,
    );
    this.#studio = { taken: scan.taken.getTime(), scan: found };
    return found;
  }

  /**
   * The blanks on a scan found exactly, each stage as it is done: in the thread of the
   * work in the app, here where none was given.
   */
  blanks(
    search: BlankSearch,
    progress?: (stage: BlankStage) => void,
  ): Promise<BlanksFound> {
    return (this.deps.blanks ?? blanksHere)(search, progress);
  }

  /** The pixels of a picture that a data URL of base64 holds, such as the scan under the drawing. */
  picture(src: string): Rgba | null {
    const comma = src.indexOf(",");
    return comma < 0
      ? null
      : this.deps.codec.decode(Buffer.from(src.slice(comma + 1), "base64"));
  }
}
