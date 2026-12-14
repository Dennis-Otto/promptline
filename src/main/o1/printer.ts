/**
 * The user's O1 Omni Printer: found in the network as the X1 is, paired by its button,
 * and only read, never moved: which board lies in it, and the last scan of a board that
 * xTool Studio keeps, as the photo of the bed under the drawing with the material found
 * on it. Promptline starts no scan and prints nothing; xTool Studio does both.
 */
import {
  BOARD_HEIGHTS,
  BOARD_WIDTH,
  boardCrop,
  boardOf,
  boardScale,
  type O1Board,
} from "../../shared/camera/board.ts";
import { onBoard } from "../../shared/camera/found.ts";
import type { Rgba } from "../../shared/camera/lens.ts";
import { discover, type FoundLaser, type Udp } from "../x1/discovery.ts";
import type { Capture, Codec, LaserStatus } from "../x1/laser.ts";
import { type Clock, LaserError, type X1Link } from "../x1/link.ts";

/** The kind that the O1 names itself by in the network. */
export const O1_CODE = "DT002";

/** Where the O1 says what lies in it: its doors, its lid and its board. */
export const PERIPHERALS = "/v1/project/device/peripheral-status";

/** The boards that the O1 says lie in it, by its number for each; 3 is the board for textiles. */
const PALLETS: Readonly<Record<number, O1Board>> = { 1: "o1", 2: "o1-small" };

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

/** A scan of a board that xTool Studio keeps: its bytes, and when it was made. */
export interface StudioScan {
  readonly bytes: Uint8Array;
  readonly taken: Date;
}

/** What the service takes from the system, so that the tests give fakes. */
export interface PrinterDeps {
  /** A link to the O1 at an address, which refuses a certificate other than one pinned. */
  link(
    ip: string,
    pinned: string | null,
  ): { link: X1Link; fingerprint(): string | null };
  udp(): Udp;
  readonly clock: Clock;
  readonly store: PrinterStore;
  readonly codec: Pick<Codec, "decode" | "jpeg">;
  /**
   * The newest scan of a board that xTool Studio keeps, of the O1 of a serial number
   * where Studio knows it, else of any O1; null for none.
   */
  studioScan(serial: string | null): StudioScan | null;
}

/** The last scan of a board, under the drawing, with the board that it is of. */
export interface BoardScan extends Capture {
  readonly board: O1Board;
}

export class Printer {
  #busy = false;

  private readonly deps: PrinterDeps;

  constructor(deps: PrinterDeps) {
    this.deps = deps;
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

  /**
   * The board that lies in the paired O1, as it says it, or null where it says none
   * that Promptline knows, such as the board for textiles. Only read: nothing moves.
   */
  board(): Promise<O1Board | null> {
    const record = this.deps.store.read();
    if (!record) {
      return Promise.reject(
        new LaserError("pairing", "No O1 is paired with Promptline yet."),
      );
    }
    return this.#alone(async () => {
      const { link } = this.deps.link(record.ip, record.fingerprint);
      try {
        const token = await link.connect(record.token);
        if (token !== record.token) {
          this.deps.store.write({ ...record, token });
        }
        const { pallet } = await link.request("GET", PERIPHERALS);
        return PALLETS[Number(pallet)] ?? null;
      } finally {
        link.close();
      }
    });
  }

  /**
   * The last scan of a board that xTool Studio keeps, cut to the board and laid on it
   * in mm from its corner, with the material found on it: no new scan, and nothing
   * moves. The O1 itself has no part in it, so that it needn't be paired.
   */
  lastScan(): BoardScan {
    const scan = this.deps.studioScan(this.deps.store.read()?.serial ?? null);
    if (!scan) {
      throw new LaserError(
        "no-scan",
        "xTool Studio keeps no scan of the O1's board yet.",
      );
    }
    const raw = this.deps.codec.decode(scan.bytes);
    const image = raw ? boardCrop(raw) : null;
    if (!(raw && image)) {
      throw new LaserError(
        "transfer",
        "The scan of the O1's board is no picture that Promptline reads.",
      );
    }
    // The large board's scan is more than three times as long as the small one's.
    const board = boardOf(raw);
    const { zone, pieces, outlines } = onBoard(image, boardScale(raw));
    const jpeg = this.deps.codec.jpeg(image);
    return {
      photo: {
        src: `data:image/jpeg;base64,${Buffer.from(jpeg).toString("base64")}`,
        x: 0,
        y: 0,
        width: BOARD_WIDTH,
        height: BOARD_HEIGHTS[board],
        taken: scan.taken.toISOString(),
        camera: "board",
        thickness: 0,
      },
      zone,
      pieces,
      outlines,
      board,
    };
  }

  /** The pixels of a picture that a data URL of base64 holds, such as the scan under the drawing. */
  picture(src: string): Rgba | null {
    const comma = src.indexOf(",");
    return comma < 0
      ? null
      : this.deps.codec.decode(Buffer.from(src.slice(comma + 1), "base64"));
  }
}
