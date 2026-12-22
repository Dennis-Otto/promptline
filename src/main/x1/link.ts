/**
 * The link to an xTool X1 as xTool Studio speaks to it (its WebSocket protocol V2):
 * requests in JSON frames on the socket of instructions, each answered by its number;
 * the parity that opens a session with the token that pairing gave, and pairing
 * itself, which waits for the button on the laser; a ping every three seconds; and
 * files, which the laser sends in windows on a second socket of the same client; and
 * the live video of a camera on a third. Jobs stay in xTool Studio: this link takes
 * photos, shows the cameras live and switches lights, no more.
 */
import { createHash } from "node:crypto";
import { FrameReader, frameOf, PAYLOAD } from "./frame.ts";
import type { WebSocketLink } from "./websocket.ts";

/** The sockets of one client: instructions, files, and the live video. */
export type Channel = "instruction" | "file_stream" | "media_stream";

/** Opens a socket of the client to the laser. */
export type OpenSocket = (channel: Channel) => Promise<WebSocketLink>;

/** Time, which the tests give as they like. */
export interface Clock {
  now(): number;
  /** Resolves after a time in ms. */
  wait(ms: number): Promise<void>;
  /** Runs every so many ms until the function returned stops it. */
  every(run: () => void, ms: number): () => void;
}

/** What went wrong with the laser, which the window says in the user's language. */
export type LaserProblem =
  | "unreachable"
  | "pairing"
  | "pairing-timeout"
  | "pairing-blocked"
  | "timeout"
  | "closed"
  | "refused"
  | "transfer"
  /** The C1 keeps no scan yet. */
  | "no-scan"
  /** The red dot of the X1 doesn't reach the point to measure. */
  | "out-of-reach"
  /** A measurement of the X1 broke off, and its bed may still stand raised. */
  | "bed-raised"
  /** The lid of the X1 or the O1 is open, so that it doesn't measure or scan. */
  | "lid-open"
  /** The device does something else, such as a job, and doesn't start a scan. */
  | "busy"
  /** No board lies in the O1 that it scans, such as the board for textiles. */
  | "wrong-board"
  /** No mat is loaded in the C1, so that it has nothing to scan. */
  | "no-material"
  /** The device started a scan that failed, such as where it found no board. */
  | "scan-failed"
  /** The O1 didn't go home, the first move of a scan, so that it scanned nothing. */
  | "home-failed"
  /** The artboard is the surface of a cup, under which no picture of the flat bed lies. */
  | "round-cup"
  /** Neither the X1 nor xTool Studio has a calibration of its camera that can be read. */
  | "calibration"
  /** The photo shows no cross of the test cross, or too few that agree, to align the camera by. */
  | "no-cross"
  /** Promptline itself failed, not the device: an error of its own. */
  | "failed";

export class LaserError extends Error {
  readonly problem: LaserProblem;
  readonly code: number | null;

  constructor(
    problem: LaserProblem,
    detail: string,
    code: number | null = null,
  ) {
    super(detail);
    this.name = "LaserError";
    this.problem = problem;
    this.code = code;
  }
}

/** What a client says it is in the parity: a guest of xTool's, as Studio is without an account. */
const USER = "mk-guest";
/** The guest's key, no secret: the name of the maker in base64, as Studio sends it. */
const USER_KEY = Buffer.from("makeblock-xtool").toString("base64");
/** The number of the ping, apart from those of the requests, which wrap below it. */
export const PING_ID = 65_510;
const WRAP = 65_500;
export const REQUEST_TIMEOUT = 10_000;
export const HEARTBEAT = 3000;
export const HEARTBEAT_TIMEOUT = 11_000;
/** How long pairing waits for the button, longer than the laser's own 15 s. */
export const PAIRING_TIME = 30_000;
/** The packets and the window of a download, as Studio asks for them. */
const PACKET = 1024 * 1024;
const WINDOW = 5 * 1024 * 1024;
/** The largest file downloaded. */
export const MAX_FILE = 48 * 1024 * 1024;
export const DOWNLOAD_TIMEOUT = 60_000;
/** The kinds of files the laser sends: its configuration, as the calibration of a camera, and photos. */
export const FILE_TYPE = { config: 3, photo: 5 } as const;
/** The request that starts and stops the live video of a camera. */
export const CAMERA_LIVE = "/v1/platform/camera/live";

/**
 * Why a live video ended without being stopped: "taken" where the laser closed its
 * socket of the video while the link stayed, as when another client took the video
 * over; "closed" where the whole link closed, as when the laser went off.
 */
export type LiveEnd = "taken" | "closed";

type Json = Record<string, unknown>;
const isJson = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** A request to the laser: its parameters in the URL and its data. */
export interface RequestOptions {
  readonly params?: Json;
  readonly data?: Json;
  readonly timeout?: number;
}

/**
 * The events in a message that the laser sends of itself, by their paths, as xTool
 * Studio reads them: a list of named events with their info, a report keyed by the
 * paths, or one event with its url.
 */
export function eventsOf(message: Json): { path: string; data: Json }[] {
  const { data } = message;
  if (Array.isArray(data)) {
    return data.filter(isJson).flatMap((event) => {
      const info = event.info ?? event.content;
      return typeof event.name === "string"
        ? [{ path: event.name, data: isJson(info) ? info : {} }]
        : [];
    });
  }
  const keyed = (report: Json) =>
    Object.entries(report).flatMap(([path, value]) =>
      path.startsWith("/") && isJson(value) ? [{ path, data: value }] : [],
    );
  return [
    ...keyed(message),
    ...(isJson(data) ? keyed(data) : []),
    ...(typeof message.url === "string"
      ? [{ path: message.url, data: isJson(data) ? data : {} }]
      : []),
  ];
}

export class X1Link {
  #socket: WebSocketLink | null = null;
  #reader = new FrameReader();
  #pending = new Map<number, (response: Json) => void>();
  #fail = new Map<number, (error: LaserError) => void>();
  /** Who waits for an event of the laser, such as the result of a measurement. */
  #waiting = new Set<{
    path: string;
    matches(data: Json): boolean;
    resolve(data: Json): void;
    reject(error: LaserError): void;
  }>();
  #counter = 0;
  #channel = 0;
  #session = "";
  #pong = 0;
  #stop: (() => void) | null = null;
  /** What ends the live video that runs, as the link closes. */
  #video: ((why: LiveEnd) => void) | null = null;

  private readonly open: OpenSocket;
  private readonly clock: Clock;
  private readonly timezone: string;

  constructor(open: OpenSocket, clock: Clock, timezone: string) {
    this.open = open;
    this.clock = clock;
    this.timezone = timezone;
  }

  get connected(): boolean {
    return this.#socket !== null;
  }

  /**
   * A socket of the client, open: a LaserError of who opens it stays what it is, as of
   * another certificate, which only a new pairing takes; any other error says that the
   * laser can't be reached.
   */
  async #opened(channel: Channel): Promise<WebSocketLink> {
    try {
      return await this.open(channel);
    } catch (error) {
      throw error instanceof LaserError
        ? error
        : new LaserError("unreachable", (error as Error).message);
    }
  }

  /**
   * Opens a session with the token of an earlier pairing; with `button`, pairs where
   * the laser asks for its button, calls `button` then and waits for the press. The
   * token that the laser issued, which the next session gives again.
   */
  async connect(token: string, button?: () => void): Promise<string> {
    const socket = await this.#opened("instruction");
    this.#socket = socket;
    this.#reader = new FrameReader();
    socket.listen({
      message: (bytes) => this.#receive(bytes),
      close: (why) => this.#closed(why),
    });
    try {
      let result = await this.#parity(token);
      if (result.authState === "WAITING_BUTTON_CONFIRM") {
        if (!button) {
          throw new LaserError("pairing", "The laser asks to be paired.");
        }
        button();
        result = await this.#confirmed();
      }
      if (result.authState === "DENIED") {
        throw new LaserError("pairing", "The laser denied the pairing.");
      }
      this.#session =
        typeof result.sessionToken === "string" ? result.sessionToken : "";
      this.#pong = this.clock.now();
      this.#stop = this.clock.every(() => this.#beat(), HEARTBEAT);
      return typeof result.token === "string" && result.token
        ? result.token
        : token;
    } catch (error) {
      this.close();
      throw error;
    }
  }

  /** The parity of a token, or that the laser waits for its button. */
  async #parity(token: string): Promise<Json> {
    try {
      return await this.request("GET", "/v1/user/parity", {
        data: {
          userID: USER,
          userKey: USER_KEY,
          timezone: this.timezone,
          token,
        },
      });
    } catch (error) {
      if (!(error instanceof LaserError && error.code === 406)) {
        throw error;
      }
      return { authState: "WAITING_BUTTON_CONFIRM" };
    }
  }

  /**
   * Asks whether the button was pressed, once a second, until the laser says. Where the
   * laser answers that it pairs no client now, 409 or 503, as it did on an X1 when the
   * press came between two questions, it asks for the parity again, which the press
   * grants; that answer's code says why, when the time is up.
   */
  async #confirmed(): Promise<Json> {
    const until = this.clock.now() + PAIRING_TIME;
    let blocked: number | null = null;
    while (this.clock.now() < until) {
      await this.clock.wait(1000);
      try {
        const result = await this.request("GET", "/v1/user/auth-status", {
          timeout: PAIRING_TIME,
        });
        if (result.authState !== "WAITING_BUTTON_CONFIRM") {
          return result;
        }
      } catch (error) {
        const code = (error as LaserError).code;
        if (code === 410 || (error as LaserError).problem === "timeout") {
          throw new LaserError(
            "pairing-timeout",
            "Nobody pressed the button of the laser in time.",
          );
        }
        if (code === 409 || code === 503) {
          blocked = code;
          const again = await this.#parity("").catch(() => null);
          if (again && again.authState !== "WAITING_BUTTON_CONFIRM") {
            return again;
          }
          continue;
        }
        if (code === null) {
          throw error;
        }
      }
    }
    throw blocked === null
      ? new LaserError(
          "pairing-timeout",
          "Nobody pressed the button of the laser in time.",
        )
      : new LaserError(
          "pairing-blocked",
          `The laser pairs no client now (${blocked}).`,
          blocked,
        );
  }

  /** The message of a request, with its number and the session. */
  #message(
    method: string,
    url: string,
    id: number,
    options: RequestOptions,
  ): Uint8Array {
    const message = {
      type: "request",
      method,
      url,
      params: options.params ?? {},
      data: options.data ?? {},
      timestamp: this.clock.now(),
      transactionId: id,
      ...(this.#session ? { sessionToken: this.#session } : {}),
    };
    return frameOf(encoder.encode(JSON.stringify(message)), PAYLOAD.json);
  }

  /**
   * The data of the next event of a path that the laser sends of itself, where it
   * matches; a LaserError after the time.
   */
  nextEvent(
    path: string,
    timeout: number,
    matches: (data: Json) => boolean = () => true,
  ): Promise<Json> {
    return new Promise((resolve, reject) => {
      const waiting = { path, matches, resolve, reject };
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

  /** Sends a request and gives the data of its answer; a LaserError where the laser refuses. */
  async request(
    method: string,
    url: string,
    options: RequestOptions = {},
  ): Promise<Json> {
    const socket = this.#socket;
    if (!socket) {
      throw new LaserError("closed", "The link to the laser is closed.");
    }
    this.#counter = this.#counter >= WRAP ? 1 : this.#counter + 1;
    const id = this.#counter;
    const response = await new Promise<Json>((resolve, reject) => {
      this.#pending.set(id, resolve);
      this.#fail.set(id, reject);
      void this.clock.wait(options.timeout ?? REQUEST_TIMEOUT).then(() => {
        if (this.#pending.delete(id)) {
          this.#fail.delete(id);
          reject(
            new LaserError(
              "timeout",
              `The laser didn't answer ${method} ${url}.`,
            ),
          );
        }
      });
      socket.send(this.#message(method, url, id, options));
    });
    const code = Number(response.code ?? 0);
    if (code !== 0) {
      const said = String(response.msg ?? response.message ?? "");
      const why = `The laser refused ${method} ${url}: ${code} ${said}`.trim();
      throw new LaserError(
        code === 401 ||
          code === 403 ||
          (code === -2 && /need user auth/i.test(said))
          ? "pairing"
          : "refused",
        why,
        code,
      );
    }
    return isJson(response.data) ? response.data : {};
  }

  #receive(bytes: Uint8Array): void {
    for (const frame of this.#reader.push(bytes)) {
      if (frame.type !== PAYLOAD.json) {
        continue;
      }
      let event: unknown;
      try {
        event = JSON.parse(decoder.decode(frame.payload));
      } catch {
        continue;
      }
      if (!isJson(event)) {
        continue;
      }
      if (event.type !== "response") {
        // The events that the laser sends of itself, for those who wait for them.
        for (const { path, data } of eventsOf(event)) {
          for (const waiting of this.#waiting) {
            if (waiting.path === path && waiting.matches(data)) {
              this.#waiting.delete(waiting);
              waiting.resolve(data);
            }
          }
        }
        continue;
      }
      const id = Number(
        event.transactionId ??
          (isJson(event.data) ? event.data.transactionId : undefined),
      );
      if (id === PING_ID) {
        this.#pong = this.clock.now();
        continue;
      }
      const resolve = this.#pending.get(id);
      if (resolve) {
        this.#pending.delete(id);
        this.#fail.delete(id);
        resolve(event);
      }
    }
  }

  /** A ping, unless the laser hasn't answered for too long, which ends the link. */
  #beat(): void {
    if (this.clock.now() - this.#pong > HEARTBEAT_TIMEOUT) {
      this.close("The laser stopped answering.");
      return;
    }
    this.#socket?.send(this.#message("GET", "/v1/user/ping", PING_ID, {}));
  }

  #closed(why: string): void {
    this.#stop?.();
    this.#stop = null;
    this.#socket = null;
    this.#session = "";
    this.#video?.("closed");
    for (const [id, reject] of this.#fail) {
      this.#pending.delete(id);
      reject(new LaserError("closed", why));
    }
    this.#fail.clear();
    for (const waiting of this.#waiting) {
      waiting.reject(new LaserError("closed", why));
    }
    this.#waiting.clear();
  }

  /** Closes the link, and says why to what still waits for an answer. */
  close(why = "The link to the laser was closed."): void {
    const socket = this.#socket;
    this.#closed(why);
    socket?.close();
  }

  /**
   * The live video of a camera, as xTool Studio's live monitor gets it and ha-xtool's
   * live_video reads it (thecodingdad/ha-xtool): the socket of the video of this
   * client opened first, then the camera started; each access unit of H.264 handed on
   * as it comes, without the byte of its stream in front. The heartbeat goes on that
   * socket too, as Studio sends it on all of its sockets: the X1 closes a socket of the
   * video that sends nothing about a minute after it opened (ha-xtool #96). Once it
   * runs, `ended` hears once why it ended where Promptline didn't stop it. Gives what
   * stops it: the camera stopped, then its socket closed.
   */
  async live(
    camera: string,
    unit: (bytes: Uint8Array) => void,
    ended: (why: LiveEnd) => void,
  ): Promise<() => Promise<void>> {
    if (!this.#socket) {
      throw new LaserError("closed", "The link to the laser is closed.");
    }
    const media = await this.#opened("media_stream");
    const ping = () => {
      if (!media.closed) {
        media.send(this.#message("GET", "/v1/user/ping", PING_ID, {}));
      }
    };
    const beat = this.clock.every(ping, HEARTBEAT);
    let started = false;
    let over = false;
    const finish = (why: LiveEnd | null) => {
      if (over) {
        return;
      }
      over = true;
      beat();
      if (this.#video === end) {
        this.#video = null;
      }
      if (why && started) {
        ended(why);
      }
    };
    const end = (why: LiveEnd) => {
      finish(why);
      media.close();
    };
    this.#video = end;
    const reader = new FrameReader();
    media.listen({
      message: (bytes) => {
        for (const { type, payload } of reader.push(bytes)) {
          if (!over && type === PAYLOAD.media && payload.length > 1) {
            unit(payload.subarray(1));
          }
        }
      },
      close: () => finish("taken"),
    });
    const ask = (action: "start" | "stop") =>
      this.request("POST", CAMERA_LIVE, { params: { name: camera, action } });
    try {
      await ask("start");
      if (over) {
        throw new LaserError("closed", "The laser closed the live video.");
      }
    } catch (error) {
      finish(null);
      media.close();
      throw error;
    }
    started = true;
    return async () => {
      if (over) {
        return;
      }
      finish(null);
      await ask("stop").catch(() => undefined);
      media.close();
    };
  }

  /** A file of the laser, of a type, by its name, as its digest proves. */
  async download(type: number, name: string): Promise<Uint8Array> {
    this.#channel = (this.#channel % 255) + 1;
    const channel = this.#channel;
    const handshake = await this.request("PUT", "/v1/filetransfer/download", {
      data: {
        filetype: type,
        filename: name,
        digesttype: 1,
        channel,
        packetsize: PACKET,
      },
    });
    const size = Number(handshake.filesize);
    if (!(Number.isInteger(size) && size > 0 && size <= MAX_FILE)) {
      throw new LaserError(
        "transfer",
        `The laser sends no file ${name} that Promptline reads.`,
      );
    }
    const packets = Number(handshake.packetsize);
    const window = Math.min(WINDOW, packets > 0 ? packets : WINDOW);
    const stream = await this.#opened("file_stream");
    const bytes = new Uint8Array(size);
    try {
      await new Promise<void>((resolve, reject) => {
        const reader = new FrameReader();
        let received = 0;
        let inWindow = 0;
        let asked = 0;
        const ask = () => {
          asked = Math.min(window, size - received);
          inWindow = 0;
          const packet = new Uint8Array(10);
          packet[0] = 1;
          packet[1] = channel;
          for (let byte = 0; byte < 5; byte += 1) {
            packet[2 + byte] =
              Math.floor(received / 2 ** (8 * (4 - byte))) & 0xff;
          }
          packet.set(
            [(asked >>> 16) & 0xff, (asked >>> 8) & 0xff, asked & 0xff],
            7,
          );
          stream.send(frameOf(packet, PAYLOAD.file, false));
        };
        void this.clock
          .wait(DOWNLOAD_TIMEOUT)
          .then(() =>
            reject(
              new LaserError(
                "timeout",
                `The laser didn't send ${name} in time.`,
              ),
            ),
          );
        stream.listen({
          message: (chunk) => {
            for (const { type: kind, payload } of reader.push(chunk)) {
              const offset =
                payload.length >= 7
                  ? Number(
                      payload
                        .subarray(2, 7)
                        .reduce((sum, byte) => sum * 256 + byte, 0),
                    )
                  : 0;
              if (
                kind !== PAYLOAD.file ||
                payload.length < 7 ||
                payload[0] !== 129 ||
                payload[1] !== channel ||
                offset >= size
              ) {
                continue;
              }
              const content = payload.subarray(7, 7 + size - offset);
              bytes.set(content, offset);
              received += content.length;
              inWindow += content.length;
            }
            if (received >= size) {
              resolve();
            } else if (inWindow >= asked) {
              ask();
            }
          },
          close: (why) => reject(new LaserError("closed", why)),
        });
        ask();
      });
    } finally {
      stream.close();
    }
    const digest =
      typeof handshake.digestdata === "string"
        ? handshake.digestdata.toLowerCase()
        : "";
    if (digest && createHash("md5").update(bytes).digest("hex") !== digest) {
      throw new LaserError("transfer", `The file ${name} arrived damaged.`);
    }
    await this.request("PUT", "/v1/filetransfer/finish", {
      data: { code: 0, message: "file transfer finish", channel },
    }).catch(() => undefined);
    return bytes;
  }
}
