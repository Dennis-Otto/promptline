/**
 * A fake X1 for the tests of the link and the laser: it answers the requests of the
 * protocol V2 as the laser does, pairs by a button that the test presses, keeps fill
 * lights, and sends files in windows on a socket of its own; and a clock whose short
 * waits pass at once and whose long ones wait for the test.
 */
import { createHash } from "node:crypto";
import { FrameReader, frameOf, PAYLOAD } from "../src/main/x1/frame.ts";
import type { Channel, Clock } from "../src/main/x1/link.ts";
import type { Listener, WebSocketLink } from "../src/main/x1/websocket.ts";

export type Json = Record<string, unknown>;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/**
 * A clock whose waits up to a second pass at once, and longer ones when the test fires
 * them, or at once too where the test says so. It keeps the length of every wait.
 */
export class FakeClock implements Clock {
  time = 1_000_000;
  long: { ms: number; resolve: () => void }[] = [];
  beats: (() => void)[] = [];
  stopped = 0;
  /** The long waits that pass at once all the same. */
  quick = new Set<number>();
  waits: number[] = [];

  now(): number {
    return this.time;
  }

  wait(ms: number): Promise<void> {
    this.waits.push(ms);
    if (ms <= 1000 || this.quick.has(ms)) {
      this.time += ms;
      return Promise.resolve();
    }
    return new Promise((resolve) => this.long.push({ ms, resolve }));
  }

  every(run: () => void): () => void {
    this.beats.push(run);
    return () => {
      this.stopped += 1;
      this.beats = this.beats.filter((beat) => beat !== run);
    };
  }

  /** Lets the long waits of a length pass. */
  fire(ms: number): void {
    for (const wait of this.long.filter((each) => each.ms === ms)) {
      wait.resolve();
    }
    this.long = this.long.filter((each) => each.ms !== ms);
  }
}

/** Lets the promises that wait on each other settle. */
export const settle = async (rounds = 20) => {
  for (let round = 0; round < rounds; round += 1) {
    await Promise.resolve();
  }
};

class FakeSocket implements WebSocketLink {
  closed = false;
  listener: Listener | null = null;
  readonly sent: Uint8Array[] = [];
  readonly #reader = new FrameReader();
  readonly #answer: (
    socket: FakeSocket,
    type: number,
    payload: Uint8Array,
  ) => void;

  constructor(
    answer: (socket: FakeSocket, type: number, payload: Uint8Array) => void,
  ) {
    this.#answer = answer;
  }

  listen(listener: Listener): void {
    this.listener = listener;
  }

  send(data: Uint8Array): void {
    this.sent.push(data);
    for (const { type, payload } of this.#reader.push(data)) {
      this.#answer(this, type, payload);
    }
  }

  /** A message from the laser. */
  receive(bytes: Uint8Array): void {
    queueMicrotask(() => this.listener?.message(bytes));
  }

  close(): void {
    if (!this.closed) {
      this.closed = true;
      this.listener?.close("closed");
    }
  }

  /** The laser drops the connection. */
  drop(why: string): void {
    this.closed = true;
    this.listener?.close(why);
  }
}

/** The X1, as far as Promptline speaks to it. */
export class FakeX1 {
  token = "token-1";
  /** Whether the laser waits for its button for a client without the token. */
  pairing = true;
  /** How often auth-status says to wait before the button counts as pressed. */
  waits = 1;
  /** What auth-status says once it no longer waits. */
  confirmed: Json = {
    code: 0,
    data: { token: "token-1", sessionToken: "session-1" },
  };
  files = new Map<string, Uint8Array>();
  lights = new Map<string, unknown>([
    ["left", 10],
    ["right", 20],
    ["near", 0],
  ]);
  puts: [string, unknown][] = [];
  coordinate: Json = { x: 100, y: 50 };
  /** Answers of URLs that replace the laser's own; null: no answer at all. */
  answers = new Map<string, Json | null | ((request: Json) => Json | null)>();
  requests: Json[] = [];
  opened: Channel[] = [];
  sockets: FakeSocket[] = [];
  /** The sockets of the live video, and what Promptline sent on them, such as its pings. */
  media: FakeSocket[] = [];
  mediaRequests: Json[] = [];
  /** The cameras whose live video runs, each of which takes no photo meanwhile. */
  live = new Set<string>();
  unreachable = false;
  /** How many bytes each packet of a file holds. */
  packet = 700;
  /** A digest that the laser gives instead of the file's. */
  digest: string | null = null;
  #channels = new Map<number, Uint8Array>();

  readonly open = async (channel: Channel): Promise<WebSocketLink> => {
    this.opened.push(channel);
    if (this.unreachable) {
      throw new Error("No route to the laser.");
    }
    const socket = new FakeSocket((self, type, payload) =>
      channel === "instruction"
        ? this.#instruction(self, type, payload)
        : channel === "file_stream"
          ? this.#stream(self, type, payload)
          : this.mediaRequests.push(JSON.parse(decoder.decode(payload))),
    );
    this.sockets.push(socket);
    if (channel === "media_stream") {
      this.media.push(socket);
    }
    return socket;
  };

  /**
   * Sends an access unit of H.264 on the last socket of the live video, behind the byte
   * of its stream, as the X1 does: 0 for the overview camera, 1 for the close one.
   */
  video(unit: Uint8Array, stream = 0): void {
    const payload = new Uint8Array(unit.length + 1);
    payload[0] = stream;
    payload.set(unit, 1);
    this.media.at(-1)?.receive(frameOf(payload, PAYLOAD.media, false));
  }

  /** The X1 closes the last socket of the live video, as when another client takes it over. */
  dropVideo(): void {
    this.media.at(-1)?.drop("taken over");
  }

  /** Sends an event of the laser itself on its last link of instructions. */
  push(event: unknown): void {
    const socket = this.sockets[this.opened.lastIndexOf("instruction")];
    socket?.receive(
      frameOf(encoder.encode(JSON.stringify(event)), PAYLOAD.json),
    );
  }

  #reply(socket: FakeSocket, id: unknown, answer: Json): void {
    const nested = answer.nested === true;
    const { nested: _nested, ...rest } = answer;
    const event = nested
      ? {
          type: "response",
          ...rest,
          data: { ...((rest.data as Json) ?? {}), transactionId: id },
        }
      : { type: "response", transactionId: id, ...rest };
    socket.receive(
      frameOf(encoder.encode(JSON.stringify(event)), PAYLOAD.json),
    );
  }

  #instruction(socket: FakeSocket, type: number, payload: Uint8Array): void {
    if (type !== PAYLOAD.json) {
      return;
    }
    const request = JSON.parse(decoder.decode(payload)) as Json;
    this.requests.push(request);
    const url = request.url as string;
    const given = this.answers.get(url);
    const answer =
      given === undefined
        ? this.#answer(request)
        : typeof given === "function"
          ? given(request)
          : given;
    if (answer) {
      this.#reply(socket, request.transactionId, answer);
    }
  }

  #answer(request: Json): Json {
    const data = (request.data ?? {}) as Json;
    const params = (request.params ?? {}) as Json;
    const ok = (body: Json = {}) => ({ code: 0, data: body });
    switch (request.url) {
      case "/v1/user/ping":
        return ok();
      case "/v1/user/parity":
        if (data.token && data.token === this.token) {
          return ok({ token: this.token, sessionToken: "session-1" });
        }
        return this.pairing
          ? { code: 406, msg: "need button" }
          : ok({ authState: "DENIED" });
      case "/v1/user/auth-status":
        if (this.waits > 0) {
          this.waits -= 1;
          return this.waits % 2 === 0
            ? { code: 406 }
            : ok({ authState: "WAITING_BUTTON_CONFIRM" });
        }
        return this.confirmed;
      case "/v1/project/peripheral/fill-light":
        if (request.method === "PUT") {
          this.puts.push([params.name as string, data.brightness]);
          this.lights.set(params.name as string, data.brightness);
          return ok();
        }
        return ok({ brightness: this.lights.get(params.name as string) });
      case "/v1/platform/camera/live":
        if (params.action === "start") {
          this.live.add(params.name as string);
        } else {
          this.live.delete(params.name as string);
        }
        return ok();
      case "/v1/platform/camera/snap":
        return this.live.has(params.name as string)
          ? { code: -1, msg: "snap failed" }
          : ok({ filename: `${params.name as string}.jpg` });
      case "/v1/filetransfer/download": {
        const file = this.files.get(data.filename as string);
        if (!file) {
          return { code: 1, msg: "no such file" };
        }
        this.#channels.set(data.channel as number, file);
        return ok({
          filesize: file.length,
          digestdata:
            this.digest ??
            createHash("md5").update(file).digest("hex").toUpperCase(),
          packetsize: 2000,
        });
      }
      case "/v1/filetransfer/finish":
        return ok();
      case "/v1/project/device/coordinate":
        return ok(this.coordinate);
      case "/v1/project/control/request-measure":
        return ok();
      default:
        return { code: 404, message: "unknown" };
    }
  }

  #stream(socket: FakeSocket, type: number, payload: Uint8Array): void {
    if (type !== PAYLOAD.file || payload[0] !== 1) {
      return;
    }
    const channel = payload[1] as number;
    const offset = Number(
      payload.subarray(2, 7).reduce((sum, byte) => sum * 256 + byte, 0),
    );
    const size =
      ((payload[7] as number) << 16) |
      ((payload[8] as number) << 8) |
      (payload[9] as number);
    const file = this.#channels.get(channel) as Uint8Array;
    // A pong, a packet of another channel, one of another kind and one past the end,
    // which the client passes over.
    socket.receive(frameOf(new Uint8Array([0x82]), PAYLOAD.file, false));
    socket.receive(
      frameOf(
        new Uint8Array([129, channel + 1, 0, 0, 0, 0, 0, 9]),
        PAYLOAD.file,
        false,
      ),
    );
    socket.receive(
      frameOf(
        new Uint8Array([7, channel, 0, 0, 0, 0, 0, 9]),
        PAYLOAD.file,
        false,
      ),
    );
    socket.receive(
      frameOf(new Uint8Array([129, channel, 0, 0, 0, 0, 0]), PAYLOAD.json),
    );
    const end = file.length;
    socket.receive(
      frameOf(
        new Uint8Array([
          129,
          channel,
          0,
          0,
          0,
          (end >>> 8) & 0xff,
          end & 0xff,
          1,
        ]),
        PAYLOAD.file,
        false,
      ),
    );
    for (let at = offset; at < offset + size; at += this.packet) {
      const content = file.subarray(
        at,
        Math.min(offset + size, at + this.packet),
      );
      const packet = new Uint8Array(7 + content.length);
      packet[0] = 129;
      packet[1] = channel;
      for (let byte = 0; byte < 5; byte += 1) {
        packet[2 + byte] = Math.floor(at / 2 ** (8 * (4 - byte))) & 0xff;
      }
      packet.set(content, 7);
      socket.receive(frameOf(packet, PAYLOAD.file, false));
    }
  }
}

/** A NAL unit of H.264 of a type behind a start code of four bytes, with a little made-up data. */
export const nal = (type: number, ...data: number[]) => [
  0,
  0,
  0,
  1,
  type,
  ...data,
];
/** The parameter sets of the Baseline profile at level 3.1, as an encoder writes them. */
export const SPS = nal(0x67, 0x42, 0x00, 0x1f, 0xe9, 0x02);
export const PPS = nal(0x68, 0xce, 0x3c, 0x80);
export const IDR = nal(0x65, 0x88, 0x84, 0x00, 0x00, 0x03, 0x00);
export const SLICE = nal(0x41, 0x9a, 0x02);
/** An access unit of NAL units, in Annex B. */
export const unitOf = (...parts: number[][]) => new Uint8Array(parts.flat());
