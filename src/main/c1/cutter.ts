/**
 * The user's C1, as Promptline uses it: found in the network by mDNS or at its address,
 * paired once by its button, then asked for its last scan, which comes back made
 * straight onto the mat in mm by the calibration that the C1 keeps. A new scan pulls
 * the loaded mat through the C1: Promptline starts one on the user's click, or where
 * the agent is asked to and the user agrees, else the user scans at the C1 or in xTool
 * Studio. The material on the scan is found as on a photo of the X1, once the bare mat
 * is left out by its colour beside its grid. Its certificate is of Let's Encrypt for the
 * name of the C1 itself, which the pairing pins, so that a C1 that the router gave
 * another address is found there again without its button. The token of the pairing is
 * kept sealed where the store keeps it. Jobs stay in xTool Studio.
 */
import type { Rgba } from "../../shared/camera/lens.ts";
import {
  C1_MAT,
  CALIBRATED_DPI,
  c1Affine,
  matLength,
  matOrigin,
} from "../../shared/camera/scan.ts";
import type { ScanProgress } from "../../shared/device-scan.ts";
import { inlineWork, type Work } from "../work/jobs.ts";
import type { FoundLaser, Udp } from "../x1/discovery.ts";
import type { Capture, LaserStatus } from "../x1/laser.ts";
import { type Clock, LaserError } from "../x1/link.ts";
import { C1_CODE, findC1s } from "./mdns.ts";
import {
  type C1Result,
  type C1Scan,
  UcpClient,
  type UcpSession,
  type UcpTransport,
} from "./ucp.ts";

/** The domain under which xTool names each of its devices in its certificate. */
export const XTOOL_DOMAIN = "xtooldevice.com";

/** The name of an xTool device in its certificate, `<serial>.xtooldevice.com`, or null. */
export function xtoolHost(name: unknown): string | null {
  const first = Array.isArray(name) ? name[0] : name;
  return typeof first === "string" &&
    /^[a-z0-9-]{1,63}\.xtooldevice\.com$/i.test(first)
    ? first.toLowerCase()
    : null;
}

/** The name of the C1 of a serial number in its certificate. */
const hostOf = (serial: string) => `${serial.toLowerCase()}.${XTOOL_DOMAIN}`;

/** The link to a C1: its calls, the name its certificate showed, and its end. */
export interface UcpLink {
  readonly transport: UcpTransport;
  /** The name of the C1 in its certificate, once a call has checked it. */
  host(): string | null;
  close(): void;
}

/** What the app keeps of the paired C1. */
export interface CutterRecord {
  readonly ip: string;
  readonly name: string;
  readonly serial: string;
  /** The token of the pairing, which the C1 takes again. */
  readonly token: string;
  /** The name of the C1 in its certificate, which it must show from then on. */
  readonly host: string;
}

/** Where the record lives, the token sealed. */
export interface CutterStore {
  read(): CutterRecord | null;
  write(record: CutterRecord | null): void;
}

/** What the service takes from the system, so that the tests give fakes. */
export interface CutterDeps {
  /** A link to the C1 at an address, whose certificate must name the host pinned. */
  link(ip: string, pinned: string | null): UcpLink;
  udp(): Udp;
  readonly clock: Pick<Clock, "wait">;
  readonly store: CutterStore;
  readonly codec: {
    decode(bytes: Uint8Array): Rgba | null;
    jpeg(image: Rgba): Uint8Array;
  };
  now(): Date;
  /** The thread of the work, which makes a scan straight and finds what lies on it; here without it. */
  readonly work?: Work;
}

/** The last scan of the C1 on the mat, with the material found on it and its zone. */
export type MatScan = Capture;

/** How often Promptline asks whether the C1's new scan is there, in ms. */
export const SCAN_POLL = 1500;
/** How long a new scan may take, in ms, before Promptline gives up waiting for it. */
export const SCAN_LIMIT = 180_000;
/**
 * The modes, and what the C1 does in them, in which it does something else and starts
 * no scan, as xTool Studio's button of the scan holds back for them.
 */
const BUSY_MODES = new Set(["running", "busy", "initializing"]);
const BUSY_SUB_MODES = new Set([
  "scanning",
  "processing",
  "calibrating",
  "feeding",
  "homing",
  "retracting",
  "recovering",
]);
/** What a question about a running scan fails by where only its answer went missing. */
const LOST: ReadonlySet<unknown> = new Set([
  "unreachable",
  "timeout",
  "closed",
]);
/** A mode as xTool Studio compares them: small letters, and _ for -. */
const modeOf = (mode: string) => mode.toLowerCase().replace(/-/g, "_");

export class Cutter {
  #busy = false;

  private readonly deps: CutterDeps;

  constructor(deps: CutterDeps) {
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

  /** One thing at a time. */
  async #alone<T>(work: () => Promise<T>): Promise<T> {
    if (this.#busy) {
      throw new LaserError(
        "refused",
        "The C1 is still busy with the last request.",
      );
    }
    this.#busy = true;
    try {
      return await work();
    } finally {
      this.#busy = false;
    }
  }

  /** A link to the C1 at an address for some work, closed afterwards. */
  async #linked<T>(
    ip: string,
    pinned: string | null,
    work: (client: UcpClient, link: UcpLink) => Promise<T>,
  ): Promise<T> {
    const link = this.deps.link(ip, pinned);
    try {
      return await work(new UcpClient(link.transport), link);
    } finally {
      link.close();
    }
  }

  /** The C1s in the network, and at the addresses named, which the C1 there confirms. */
  async discover(addresses: readonly string[] = []): Promise<FoundLaser[]> {
    const found = await findC1s(this.deps.udp(), this.deps.clock);
    const known = new Set(found.map(({ ip }) => ip));
    for (const ip of addresses) {
      if (known.has(ip)) {
        continue;
      }
      const device = await this.#linked(ip, null, (client) =>
        client.device(null),
      ).catch(() => null);
      if (device?.code === C1_CODE) {
        found.push({
          ip,
          name: device.name || "xTool C1",
          serial: device.serial,
          firmware: "",
          code: C1_CODE,
        });
      }
    }
    return found;
  }

  /**
   * Pairs with the C1 at an address, which asks for its button: `button` says so to the
   * user, then the pairing waits for the press. Its certificate must name the C1 by the
   * serial number that it gives; that name is pinned with the record.
   */
  async pair(
    c1: Pick<FoundLaser, "ip" | "name" | "serial">,
    button: () => void,
  ): Promise<LaserStatus> {
    await this.#alone(() =>
      this.#linked(c1.ip, null, async (client, link) => {
        const session = await client.pair(null, button);
        const device = await client.device(session);
        const host = link.host() as string;
        if (device.serial && host !== hostOf(device.serial)) {
          throw new LaserError(
            "refused",
            "The certificate of the C1 names another device.",
          );
        }
        this.deps.store.write({
          ip: c1.ip,
          name: device.name || c1.name || "xTool C1",
          serial: device.serial || c1.serial,
          token: session.token,
          host,
        });
      }),
    );
    return this.status();
  }

  /** Forgets the paired C1. */
  forget(): void {
    this.deps.store.write(null);
  }

  /** The paired C1's record, or a LaserError that asks to pair. */
  #record(): CutterRecord {
    const record = this.deps.store.read();
    if (!record) {
      throw new LaserError("pairing", "No C1 is paired with Promptline yet.");
    }
    return record;
  }

  /**
   * A session with the paired C1, by the token of its pairing; its button isn't asked
   * again. Where the C1 itself doesn't answer at its address, it is looked for in the
   * network, as the router may have given it another.
   */
  async #session<T>(
    work: (client: UcpClient, session: UcpSession) => Promise<T>,
  ): Promise<T> {
    const record = this.#record();
    let reached = false;
    try {
      return await this.#sessionAt(record, work, (link) => {
        reached = link.host() !== null;
      });
    } catch (error) {
      const moved = reached ? null : await this.#moved(record);
      if (!moved) {
        throw error;
      }
      return this.#sessionAt(moved, work, () => {});
    }
  }

  /**
   * The paired C1 at the address where it answers now, kept with its record; null where
   * it answers at no other. Whatever answers there still has to show the certificate of
   * the C1 before it gets the token.
   */
  async #moved(record: CutterRecord): Promise<CutterRecord | null> {
    const found = await findC1s(this.deps.udp(), this.deps.clock);
    const there = found.find(
      ({ serial, ip }) => hostOf(serial) === record.host && ip !== record.ip,
    );
    if (!there || !this.deps.store.read()) {
      return null;
    }
    const moved = { ...record, ip: there.ip };
    this.deps.store.write(moved);
    return moved;
  }

  /**
   * A session with the C1 at the address of a record; `asked` gets the link once it was
   * asked for the session, which knows then whether the C1 itself answered.
   */
  async #sessionAt<T>(
    record: CutterRecord,
    work: (client: UcpClient, session: UcpSession) => Promise<T>,
    asked: (link: UcpLink) => void,
  ): Promise<T> {
    return this.#linked(record.ip, record.host, async (client, link) => {
      const session = await client
        .pair(record.token, () => {
          throw new LaserError(
            "pairing",
            "The C1 no longer knows Promptline: pair it again.",
          );
        })
        .finally(() => asked(link));
      // Kept, unless the user forgot the C1 meanwhile.
      if (session.token !== record.token && this.deps.store.read()) {
        this.deps.store.write({ ...record, token: session.token });
      }
      return work(client, session);
    });
  }

  /**
   * The pixels of a picture that a data URL of base64 holds, such as the scan under
   * the drawing, which the C1 has no part in; null where the codec reads none.
   */
  picture(src: string): Rgba | null {
    const comma = src.indexOf(",");
    return comma < 0
      ? null
      : this.deps.codec.decode(Buffer.from(src.slice(comma + 1), "base64"));
  }

  /**
   * The last scan of the C1, as it keeps it, made straight onto the mat in mm by its
   * calibration: no new scan, and nothing moves.
   */
  lastScan(): Promise<MatScan> {
    return this.#alone(() =>
      this.#session(async (client, session) => {
        const device = await client.device(session);
        const scan = await client.lastScan(session, device.id);
        return this.#onMat(client, session, device.id, scan);
      }),
    );
  }

  /**
   * A new scan of the mat loaded in the C1, as xTool Studio's button of the scan starts
   * one, made straight onto the mat as the last scan is. First the C1 is asked, which
   * moves nothing: whether a mat is loaded and whether it does something else; then
   * `confirm` asks the user, and only on a yes, and once the C1 says the same again, as
   * the answer may take minutes, does the C1 pull the mat through. It
   * runs the scan by itself; Promptline asks until it keeps a scan of another id, for
   * three minutes at most, also where an answer goes missing meanwhile. Null where the
   * user said no. Each step says itself to `progress`.
   */
  scan(
    confirm: () => Promise<boolean>,
    progress: (progress: ScanProgress) => void = () => {},
  ): Promise<MatScan | null> {
    return this.#alone(() =>
      this.#session(async (client, session) => {
        progress({ step: "check", done: 0, of: 3 });
        const device = await client.device(session);
        await this.#ready(client, session, device.id);
        if (!(await confirm())) {
          return null;
        }
        const before = await this.#ready(client, session, device.id);
        progress({ step: "scan", done: 1, of: 3 });
        await client.startScan(session, device.id);
        const started = this.deps.now().getTime();
        // Why the last question went without an answer; null where it got one.
        let lost: LaserError | null = null;
        for (
          let waited = 0;
          waited < SCAN_LIMIT &&
          this.deps.now().getTime() - started < SCAN_LIMIT;
          waited += SCAN_POLL
        ) {
          await this.deps.clock.wait(SCAN_POLL);
          const result: C1Result | null = await client
            .result(session, device.id)
            .catch((error) => {
              if (error instanceof LaserError && LOST.has(error.problem)) {
                lost = error;
                return null;
              }
              throw error;
            });
          if (!result) {
            continue;
          }
          lost = null;
          if (result.ref && result.ref !== before) {
            if (result.failed) {
              throw new LaserError(
                "scan-failed",
                "The C1's scan failed or was cancelled.",
              );
            }
            progress({ step: "fetch", done: 2, of: 3 });
            const scan = await client.scan(session, result.ref, result.answer);
            return this.#onMat(client, session, device.id, scan);
          }
        }
        throw (
          lost ??
          new LaserError(
            "timeout",
            "The C1 finished no scan within three minutes.",
          )
        );
      }),
    );
  }

  /**
   * The id of the scan that the C1 keeps while it is ready for another; a LaserError
   * where no mat is loaded or it does something else.
   */
  async #ready(
    client: UcpClient,
    session: UcpSession,
    device: string,
  ): Promise<string | null> {
    const status = await client.status(session, device);
    if (status.loaded === false || status.subMode === "unloaded") {
      throw new LaserError(
        "no-material",
        "No mat is loaded in the C1: load the mat with the material first.",
      );
    }
    if (
      BUSY_MODES.has(modeOf(status.mode)) ||
      BUSY_SUB_MODES.has(modeOf(status.subMode))
    ) {
      throw new LaserError(
        "busy",
        `The C1 is busy: ${[status.mode, status.subMode].filter(Boolean).join(", ")}.`,
      );
    }
    return (await client.result(session, device)).ref;
  }

  /** A scan of the C1 made straight onto the mat by its calibration, with the material found on it. */
  async #onMat(
    client: UcpClient,
    session: UcpSession,
    device: string,
    scan: C1Scan,
  ): Promise<MatScan> {
    const calibration = await client.calibration(session, device);
    const affine = c1Affine(calibration);
    if (!affine) {
      throw new LaserError(
        "transfer",
        "The C1 keeps no calibration of its scanner: calibrate it in xTool Studio first.",
      );
    }
    const raw = this.deps.codec.decode(scan.bytes);
    if (!raw) {
      throw new LaserError(
        "transfer",
        "The scan of the C1 is no picture that Promptline reads.",
      );
    }
    // The calibration maps mm to the pixels of a scan at 600 dpi; the C1 keeps its
    // last scan at 300 dpi, 3888 pixels across, unless it says otherwise.
    const dpi = scan.dpi ?? (raw.width > 6000 ? 600 : 300);
    const size = { width: C1_MAT.width, height: matLength(raw, dpi) };
    // Made straight, and the material found on it without the bare mat, in the thread
    // of the work: seconds for a scan of a whole mat.
    const { image, zone, pieces, outlines } = await (
      this.deps.work ?? inlineWork
    ).run("matScanned", {
      raw,
      affine,
      ratio: dpi / CALIBRATED_DPI,
      origin: matOrigin(calibration),
      size,
    });
    const jpeg = this.deps.codec.jpeg(image);
    return {
      photo: {
        src: `data:image/jpeg;base64,${Buffer.from(jpeg).toString("base64")}`,
        x: 0,
        y: 0,
        width: size.width,
        height: size.height,
        taken: this.deps.now().toISOString(),
        camera: "scan",
        thickness: 0,
      },
      zone,
      pieces,
      outlines,
    };
  }
}
