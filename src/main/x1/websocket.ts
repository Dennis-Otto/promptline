/**
 * A WebSocket client as small as the laser needs (RFC 6455), over a socket that the
 * caller opens, so that the tests give it a pair of streams instead: the handshake of
 * HTTP, then frames, masked from the client, whose messages may come in parts; it
 * answers a ping and a close, and refuses a message larger than it reads.
 */
import { createHash, randomBytes } from "node:crypto";
import type { Duplex } from "node:stream";

/** The largest message read, larger than a photo of the laser's cameras. */
export const MAX_MESSAGE = 64 * 1024 * 1024;
const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
/** The longest answer to the handshake. */
const MAX_HEAD = 16 * 1024;
/** How long the laser has to end its side of a connection that Promptline closed, in ms. */
export const CLOSE_TIME = 2000;
/** How long the answer to the handshake may take, in ms, as long as the connection itself. */
export const HANDSHAKE_TIME = 8000;

/** What a connection hands on: each message, and why it closed. */
export interface Listener {
  message(data: Uint8Array): void;
  close(why: string): void;
}

/** A WebSocket open to the laser. */
export interface WebSocketLink {
  readonly closed: boolean;
  /** Hands each message on, those that came before too, and why it closes. */
  listen(listener: Listener): void;
  /** Sends a binary message. */
  send(data: Uint8Array): void;
  /** Closes the connection as the protocol does. */
  close(): void;
}

class Link implements WebSocketLink {
  closed = false;
  /** The bytes of the frame that isn't whole yet, as they came, and how many they are. */
  #chunks: Buffer[] = [];
  #held = 0;
  /** How many bytes that frame takes at least, so that its chunks are joined once, not with each. */
  #needed = 2;
  #parts: Buffer[] = [];
  #size = 0;
  #listener: Listener | null = null;
  #waiting: Uint8Array[] = [];
  #why: string | null = null;

  private readonly socket: Duplex;
  private readonly mask: () => Uint8Array;

  constructor(socket: Duplex, mask: () => Uint8Array) {
    this.socket = socket;
    this.mask = mask;
  }

  listen(listener: Listener): void {
    this.#listener = listener;
    for (const message of this.#waiting.splice(0)) {
      listener.message(message);
    }
    if (this.#why !== null) {
      listener.close(this.#why);
    }
  }

  #write(opcode: number, payload: Uint8Array): void {
    const mask = this.mask();
    const length = payload.length;
    const head = length < 126 ? 2 : length < 65_536 ? 4 : 10;
    const frame = Buffer.alloc(head + 4 + length);
    frame[0] = 0x80 | opcode;
    if (head === 2) {
      frame[1] = 0x80 | length;
    } else if (head === 4) {
      frame[1] = 0x80 | 126;
      frame.writeUInt16BE(length, 2);
    } else {
      frame[1] = 0x80 | 127;
      frame.writeBigUInt64BE(BigInt(length), 2);
    }
    frame.set(mask.subarray(0, 4), head);
    for (let at = 0; at < length; at += 1) {
      frame[head + 4 + at] = (payload[at] as number) ^ (mask[at & 3] as number);
    }
    this.socket.write(frame);
  }

  send(data: Uint8Array): void {
    if (this.closed) {
      throw new Error("The connection to the laser is closed.");
    }
    this.#write(2, data);
  }

  close(): void {
    if (!this.closed) {
      this.#write(8, new Uint8Array([0x03, 0xe8]));
      this.socket.end();
      this.end("closed", false);
      // A laser that goes on sending, as a video, or never ends its side, is cut off.
      const timer = setTimeout(() => this.socket.destroy(), CLOSE_TIME);
      timer.unref();
      this.socket.once("close", () => clearTimeout(timer));
    }
  }

  /** Ends the connection once, and says why; the socket at once, unless it ends of itself. */
  end(why: string, destroy = true): void {
    if (this.closed) {
      return;
    }
    this.closed = true;
    this.#chunks = [];
    if (destroy) {
      this.socket.destroy();
    }
    this.#why = why;
    this.#listener?.close(why);
  }

  /** Reads the frames that the bytes complete. */
  feed(bytes: Buffer): void {
    // What still comes after the end is for nobody.
    if (this.closed || bytes.length === 0) {
      return;
    }
    this.#chunks.push(bytes);
    this.#held += bytes.length;
    if (this.#held < this.#needed) {
      return;
    }
    let buffer =
      this.#chunks.length > 1 ? Buffer.concat(this.#chunks, this.#held) : bytes;
    this.#needed = 2;
    while (buffer.length >= 2) {
      const first = buffer[0] as number;
      const second = buffer[1] as number;
      let length = second & 0x7f;
      let at = 2;
      if (length === 126) {
        if (buffer.length < 4) {
          this.#needed = 4;
          break;
        }
        length = buffer.readUInt16BE(2);
        at = 4;
      } else if (length === 127) {
        if (buffer.length < 10) {
          this.#needed = 10;
          break;
        }
        length = Number(buffer.readBigUInt64BE(2));
        at = 10;
      }
      if (length > MAX_MESSAGE || this.#size + length > MAX_MESSAGE) {
        this.end("The laser sent a message larger than Promptline reads.");
        return;
      }
      const masked = (second & 0x80) !== 0;
      const mask = at;
      at += masked ? 4 : 0;
      if (buffer.length < at + length) {
        this.#needed = at + length;
        break;
      }
      const payload = Buffer.from(buffer.subarray(at, at + length));
      if (masked) {
        for (let index = 0; index < length; index += 1) {
          payload[index] =
            (payload[index] as number) ^ (buffer[mask + (index & 3)] as number);
        }
      }
      buffer = buffer.subarray(at + length);
      const opcode = first & 0x0f;
      if (opcode === 8) {
        this.#write(8, payload.subarray(0, 2));
        this.end("The laser closed the connection.");
        return;
      }
      if (opcode === 9) {
        this.#write(10, payload);
        continue;
      }
      if (opcode === 10) {
        continue;
      }
      this.#parts.push(payload);
      this.#size += length;
      if (first & 0x80) {
        const message =
          this.#parts.length > 1 ? Buffer.concat(this.#parts) : payload;
        this.#parts = [];
        this.#size = 0;
        if (this.#listener) {
          this.#listener.message(message);
        } else {
          this.#waiting.push(message);
        }
        // Who hears the message may close the connection.
        if (this.closed) {
          return;
        }
      }
    }
    // The rest alone is kept, not the bytes of the frames before it.
    this.#chunks = buffer.length > 0 ? [Buffer.from(buffer)] : [];
    this.#held = buffer.length;
  }
}

/**
 * A WebSocket over a socket open to a host, at a path, from an origin: the handshake,
 * which the answer's key proves, then the connection; why not, as an Error. A laser
 * that takes the connection but never answers fails too, once the time is over:
 * otherwise whoever waits for the socket would keep the laser busy for good.
 */
export function webSocketOver(
  socket: Duplex,
  host: string,
  path: string,
  origin: string,
  key: string = randomBytes(16).toString("base64"),
  mask: () => Uint8Array = () => randomBytes(4),
  time: number = HANDSHAKE_TIME,
): Promise<WebSocketLink> {
  return new Promise((resolve, reject) => {
    let head: Buffer = Buffer.alloc(0);
    const timer = setTimeout(
      () => fail("The laser took the connection, but didn't answer in time."),
      time,
    );
    timer.unref();
    const stop = () => {
      clearTimeout(timer);
      socket.off("data", onData);
      socket.off("error", onError);
      socket.off("close", onClose);
    };
    const fail = (why: string) => {
      stop();
      socket.destroy();
      reject(new Error(why));
    };
    const onError = (error: Error) => fail(error.message);
    const onClose = () => fail("The laser closed the connection.");
    const onData = (chunk: Buffer) => {
      head = Buffer.concat([head, chunk]);
      const end = head.indexOf("\r\n\r\n");
      if (end < 0) {
        if (head.length > MAX_HEAD) {
          fail("The laser's answer to the WebSocket is too long.");
        }
        return;
      }
      const [status = "", ...lines] = head
        .subarray(0, end)
        .toString("latin1")
        .split("\r\n");
      const accept = lines
        .find((line) => /^sec-websocket-accept:/i.test(line))
        ?.replace(/^[^:]*:\s*/, "");
      if (
        !/^HTTP\/1\.1 101\b/.test(status) ||
        accept !==
          createHash("sha1")
            .update(key + GUID)
            .digest("base64")
      ) {
        fail(`The laser refused the WebSocket: ${status}`);
        return;
      }
      stop();
      const link = new Link(socket, mask);
      socket.on("data", (bytes: Buffer) => link.feed(bytes));
      socket.on("error", (error: Error) => link.end(error.message));
      socket.on("close", () => link.end("The connection to the laser closed."));
      link.feed(head.subarray(end + 4));
      resolve(link);
    };
    socket.on("data", onData);
    socket.on("error", onError);
    socket.on("close", onClose);
    socket.write(
      `GET ${path} HTTP/1.1\r\nHost: ${host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\nOrigin: ${origin}\r\n\r\n`,
    );
  });
}
