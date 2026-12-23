import assert from "node:assert/strict";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { Duplex } from "node:stream";
import { describe, it } from "node:test";
import {
  discover,
  findRequest,
  foundOf,
  GROUPS,
  PORTS,
  type Udp,
} from "../src/main/x1/discovery.ts";
import {
  crc16,
  FrameReader,
  frameOf,
  HEADER,
  PAYLOAD,
} from "../src/main/x1/frame.ts";
import {
  DOWNLOAD_TIMEOUT,
  eventsOf,
  FILE_TYPE,
  HEARTBEAT_TIMEOUT,
  LaserError,
  MAX_FILE,
  PING_ID,
  REQUEST_TIMEOUT,
  X1Link,
} from "../src/main/x1/link.ts";
import {
  CLOSE_TIME,
  HANDSHAKE_TIME,
  MAX_MESSAGE,
  webSocketOver,
} from "../src/main/x1/websocket.ts";
import { FakeClock, FakeX1, type Json, settle } from "./x1-fakes.ts";

describe("the frames of the X1", () => {
  it("sums as CRC-16/ARC does", () => {
    assert.equal(crc16(new TextEncoder().encode("123456789")), 0xbb3d);
    assert.equal(crc16(new Uint8Array(0)), 0);
  });

  it("wraps payloads and reads them back, however the bytes arrive", () => {
    const one = frameOf(new TextEncoder().encode('{"a":1}'), PAYLOAD.json);
    const two = frameOf(new Uint8Array([1, 2, 3]), PAYLOAD.file, false);
    assert.equal(one.length, HEADER + 7);
    assert.equal(two[5], 0x80 | PAYLOAD.file);
    assert.deepEqual([two[6], two[7]], [0, 0]);
    const reader = new FrameReader();
    // Noise before a frame, a frame in two parts, one whose sums are wrong, and one more.
    const broken = Uint8Array.from(one);
    broken[HEADER] = 0x7b + 1;
    const badHead = Uint8Array.from(two);
    badHead[9] = (badHead[9] as number) ^ 0xff;
    const all = new Uint8Array([
      0x00,
      0xba,
      ...one,
      ...broken,
      ...badHead,
      ...two,
    ]);
    const first = reader.push(all.subarray(0, 12));
    assert.deepEqual(first, []);
    const rest = reader.push(all.subarray(12));
    assert.deepEqual(
      rest.map(({ type, payload }) => [type, [...payload]]),
      [
        [PAYLOAD.json, [...new TextEncoder().encode('{"a":1}')]],
        [PAYLOAD.file, [1, 2, 3]],
      ],
    );
  });

  it("don't wait for the length that a broken header says, which would hold back all after it", () => {
    const whole = frameOf(new Uint8Array([1, 2, 3]), PAYLOAD.file, false);
    // Its length says 16 MB, which never come; its check sum says that it is wrong.
    const broken = Uint8Array.from(whole);
    broken.set([0xff, 0xff, 0xff], 2);
    const read = new FrameReader().push(new Uint8Array([...broken, ...whole]));
    assert.deepEqual(
      read.map(({ payload }) => [...payload]),
      [[1, 2, 3]],
    );
  });
});

/** A socket whose other end the test plays, as the laser's server. */
function pair() {
  const written: Buffer[] = [];
  const socket = new Duplex({
    read() {},
    write(chunk: Buffer, _encoding, done) {
      written.push(chunk);
      done();
    },
  });
  return { socket, written };
}

const accept = (key: string) =>
  createHash("sha1")
    .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
    .digest("base64");

/** A frame of the server: unmasked, or masked where asked. */
function serverFrame(
  opcode: number,
  payload: Uint8Array,
  fin = true,
  mask?: number[],
): Buffer {
  const length = payload.length;
  const head = length < 126 ? 2 : length < 65_536 ? 4 : 10;
  const frame = Buffer.alloc(head + (mask ? 4 : 0) + length);
  frame[0] = (fin ? 0x80 : 0) | opcode;
  if (head === 2) {
    frame[1] = length;
  } else if (head === 4) {
    frame[1] = 126;
    frame.writeUInt16BE(length, 2);
  } else {
    frame[1] = 127;
    frame.writeBigUInt64BE(BigInt(length), 2);
  }
  if (mask) {
    frame[1] = (frame[1] as number) | 0x80;
    frame.set(mask, head);
  }
  payload.forEach((byte, at) => {
    frame[head + (mask ? 4 : 0) + at] = mask
      ? byte ^ (mask[at & 3] as number)
      : byte;
  });
  return frame;
}

/** The client's frames, unmasked: opcode and payload. */
function clientFrames(bytes: Buffer): [number, number[]][] {
  const frames: [number, number[]][] = [];
  let at = 0;
  while (at < bytes.length) {
    let length = (bytes[at + 1] as number) & 0x7f;
    let head = 2;
    if (length === 126) {
      length = bytes.readUInt16BE(at + 2);
      head = 4;
    } else if (length === 127) {
      length = Number(bytes.readBigUInt64BE(at + 2));
      head = 10;
    }
    const mask = bytes.subarray(at + head, at + head + 4);
    const payload = [
      ...bytes.subarray(at + head + 4, at + head + 4 + length),
    ].map((byte, index) => byte ^ (mask[index & 3] as number));
    frames.push([(bytes[at] as number) & 0x0f, payload]);
    at += head + 4 + length;
  }
  return frames;
}

describe("the WebSocket to the X1", () => {
  it("shakes hands, sends masked frames, reads messages in parts, and answers a ping", async () => {
    const { socket, written } = pair();
    const opening = webSocketOver(
      socket,
      "10.0.0.2:28900",
      "/websocket?id=a&function=instruction",
      "atomm://renderer",
      "a2V5",
    );
    const request = written[0]?.toString("latin1") as string;
    assert.match(
      request,
      /^GET \/websocket\?id=a&function=instruction HTTP\/1\.1\r\n/,
    );
    assert.match(request, /Origin: atomm:\/\/renderer\r\n/);
    // The answer in two parts, with a message right behind it.
    socket.push(
      Buffer.from("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n"),
    );
    socket.push(
      Buffer.concat([
        Buffer.from(`Sec-WebSocket-Accept: ${accept("a2V5")}\r\n\r\n`),
        serverFrame(2, new Uint8Array([1, 2])),
      ]),
    );
    const link = await opening;
    const messages: number[][] = [];
    const closes: string[] = [];
    link.listen({
      message: (data) => messages.push([...data]),
      close: (why) => closes.push(why),
    });
    assert.deepEqual(messages, [[1, 2]]);
    written.length = 0;
    link.send(new Uint8Array(200));
    link.send(new Uint8Array(70_000));
    link.send(new Uint8Array([5]));
    const sent = clientFrames(Buffer.concat(written));
    assert.deepEqual(
      sent.map(([opcode, payload]) => [opcode, payload.length]),
      [
        [2, 200],
        [2, 70_000],
        [2, 1],
      ],
    );
    assert.deepEqual(sent[2]?.[1], [5]);
    // A message in two parts, a ping in between, a pong, and a masked frame.
    written.length = 0;
    const large = new Uint8Array(300).fill(7);
    const parts = Buffer.concat([
      serverFrame(2, large.subarray(0, 100), false),
      serverFrame(9, new Uint8Array([9, 9])),
      serverFrame(0, large.subarray(100)),
      serverFrame(10, new Uint8Array(0)),
      serverFrame(2, new Uint8Array([3, 4]), true, [1, 2, 3, 4]),
    ]);
    socket.push(parts.subarray(0, 1));
    socket.push(parts.subarray(1, 3));
    socket.push(parts.subarray(3));
    await settle();
    assert.equal(messages.length, 3);
    assert.equal(messages[1]?.length, 300);
    assert.deepEqual(messages[2], [3, 4]);
    assert.deepEqual(clientFrames(Buffer.concat(written)), [[10, [9, 9]]]);
    // Messages whose lengths take two and eight bytes, cut inside their lengths.
    const middle = serverFrame(2, new Uint8Array(200));
    socket.push(middle.subarray(0, 3));
    socket.push(middle.subarray(3));
    const huge = serverFrame(2, new Uint8Array(70_000));
    socket.push(huge.subarray(0, 5));
    socket.push(huge.subarray(5));
    await settle();
    assert.equal(messages[3]?.length, 200);
    assert.equal(messages[4]?.length, 70_000);
    // The laser closes: the client answers and says why.
    written.length = 0;
    socket.push(serverFrame(8, new Uint8Array([0x03, 0xe8, 0x41])));
    await settle();
    assert.deepEqual(clientFrames(Buffer.concat(written)), [[8, [0x03, 0xe8]]]);
    assert.deepEqual(closes, ["The laser closed the connection."]);
    assert.equal(link.closed, true);
    assert.throws(() => link.send(new Uint8Array(1)), /closed/);
    // Closed once: what follows changes nothing.
    link.close();
    socket.destroy();
    await settle();
    assert.equal(closes.length, 1);
  });

  it("closes as the protocol does, and tells a late listener why", async () => {
    const { socket, written } = pair();
    const opening = webSocketOver(
      socket,
      "h",
      "/",
      "o",
      "a2V5",
      () => new Uint8Array([0, 0, 0, 0]),
    );
    socket.push(
      Buffer.from(
        `HTTP/1.1 101 OK\r\nsec-websocket-accept: ${accept("a2V5")}\r\n\r\n`,
      ),
    );
    const link = await opening;
    written.length = 0;
    link.close();
    assert.deepEqual(clientFrames(Buffer.concat(written)), [[8, [0x03, 0xe8]]]);
    const closes: string[] = [];
    link.listen({ message: () => undefined, close: (why) => closes.push(why) });
    assert.deepEqual(closes, ["closed"]);
  });

  /** A connection that stands, over a socket whose other end the test plays. */
  async function opened() {
    const { socket, written } = pair();
    const opening = webSocketOver(socket, "h", "/", "o", "a2V5");
    socket.push(
      Buffer.from(
        `HTTP/1.1 101 OK\r\nSec-WebSocket-Accept: ${accept("a2V5")}\r\n\r\n`,
      ),
    );
    return { socket, written, link: await opening };
  }

  it("joins the parts of a large message once, however small they come", async (test) => {
    const { socket, link } = await opened();
    const messages: Uint8Array[] = [];
    link.listen({
      message: (data) => messages.push(data),
      close: () => undefined,
    });
    const photo = Uint8Array.from({ length: 200_000 }, (_, at) => at % 251);
    const frame = Buffer.concat([
      serverFrame(2, photo),
      serverFrame(2, new Uint8Array([1])),
    ]);
    const joined = test.mock.method(Buffer, "concat");
    for (let at = 0; at < frame.length; at += 1000) {
      socket.emit("data", frame.subarray(at, at + 1000));
    }
    // Not with each of the two hundred parts.
    assert.equal(joined.mock.callCount(), 1);
    assert.deepEqual(
      messages.map((data) => new Uint8Array(data)),
      [photo, new Uint8Array([1])],
    );
  });

  it("passes over what still comes once it is closed, and cuts off a laser that doesn't end its side", async (test) => {
    test.mock.timers.enable({ apis: ["setTimeout"] });
    const { socket, link } = await opened();
    const messages: number[][] = [];
    const closes: string[] = [];
    link.listen({
      message: (data) => {
        messages.push([...data]);
        link.close();
      },
      close: (why) => closes.push(why),
    });
    // Closed by who hears the first message: the second, whole or not, is for nobody.
    const more = serverFrame(2, new Uint8Array([2]));
    socket.emit(
      "data",
      Buffer.concat([serverFrame(2, new Uint8Array([1])), more]),
    );
    socket.emit("data", more);
    assert.deepEqual(messages, [[1]]);
    assert.deepEqual(closes, ["closed"]);
    assert.equal(socket.destroyed, false);
    test.mock.timers.tick(CLOSE_TIME);
    assert.equal(socket.destroyed, true);
    // One that ends its side at once needs no cut.
    const other = await opened();
    other.link.close();
    other.socket.emit("close");
    test.mock.timers.tick(CLOSE_TIME);
    assert.equal(other.socket.destroyed, false);
  });

  it("ends where the socket fails or closes, or a message is too large", async () => {
    for (const end of ["error", "close", "large", "large-parts"] as const) {
      const { socket } = pair();
      const opening = webSocketOver(socket, "h", "/", "o", "a2V5");
      socket.push(
        Buffer.from(
          `HTTP/1.1 101 OK\r\nSec-WebSocket-Accept: ${accept("a2V5")}\r\n\r\n`,
        ),
      );
      const link = await opening;
      const closes: string[] = [];
      link.listen({
        message: () => undefined,
        close: (why) => closes.push(why),
      });
      if (end === "error") {
        socket.emit("error", new Error("reset"));
      } else if (end === "close") {
        socket.emit("close");
      } else if (end === "large") {
        const head = Buffer.alloc(10);
        head[0] = 0x82;
        head[1] = 127;
        head.writeBigUInt64BE(BigInt(MAX_MESSAGE + 1), 2);
        socket.push(head);
      } else {
        socket.push(serverFrame(2, new Uint8Array(100), false));
        await settle();
        assert.deepEqual(closes, []);
        // A second part within the limit by itself, but past it together with the first.
        const head = Buffer.alloc(10);
        head[0] = 0x80;
        head[1] = 127;
        head.writeBigUInt64BE(BigInt(MAX_MESSAGE - 50), 2);
        socket.push(head);
      }
      await settle();
      assert.equal(link.closed, true, end);
      assert.equal(closes.length, 1, end);
      assert.match(
        closes[0] as string,
        end === "error" ? /reset/ : end === "close" ? /closed/ : /larger/,
      );
    }
  });

  it("refuses a wrong answer, a long one, and a socket that fails first", async () => {
    const answers = [
      "HTTP/1.1 200 OK\r\n\r\n",
      `HTTP/1.1 101 OK\r\nSec-WebSocket-Accept: wrong\r\n\r\n`,
      `${"x".repeat(17 * 1024)}`,
    ];
    for (const answer of answers) {
      const { socket } = pair();
      const opening = webSocketOver(socket, "h", "/", "o", "a2V5");
      socket.push(Buffer.from(answer));
      await assert.rejects(opening, /refused the WebSocket|too long/);
    }
    const failing = pair();
    const failed = webSocketOver(failing.socket, "h", "/", "o");
    failing.socket.emit("error", new Error("refused"));
    await assert.rejects(failed, /refused/);
    const closing = pair();
    const closed = webSocketOver(closing.socket, "h", "/", "o");
    closing.socket.emit("close");
    await assert.rejects(closed, /closed the connection/);
  });

  it("gives up on a laser that takes the connection but never answers the handshake", async (test) => {
    test.mock.timers.enable({ apis: ["setTimeout"] });
    const { socket } = pair();
    const opening = webSocketOver(socket, "h", "/", "o", "a2V5");
    // A part of an answer is none.
    socket.push(Buffer.from("HTTP/1.1 101 OK\r\n"));
    test.mock.timers.tick(HANDSHAKE_TIME);
    await assert.rejects(opening, /didn't answer in time/);
    assert.equal(socket.destroyed, true);
    // The link says that the laser is out of reach, so that whoever asked goes on.
    const link = new X1Link(
      () => webSocketOver(pair().socket, "h", "/", "o"),
      new FakeClock(),
      "UTC",
    );
    const connecting = assert.rejects(
      link.connect("token-1"),
      (error: unknown) => (error as LaserError).problem === "unreachable",
    );
    test.mock.timers.tick(HANDSHAKE_TIME);
    await connecting;
    assert.equal(link.connected, false);
  });
});

/** A link to a fake X1, and its clock. */
function linked(x1 = new FakeX1()) {
  const clock = new FakeClock();
  return {
    x1,
    clock,
    link: new X1Link((channel) => x1.open(channel), clock, "Europe/Berlin"),
  };
}

describe("the link to the X1", () => {
  it("opens a session with the token, pings, and closes", async () => {
    const { x1, clock, link } = linked();
    assert.equal(link.connected, false);
    assert.equal(await link.connect("token-1"), "token-1");
    assert.equal(link.connected, true);
    const parity = x1.requests[0] as Json;
    assert.equal(parity.url, "/v1/user/parity");
    assert.equal((parity.data as Json).timezone, "Europe/Berlin");
    assert.equal("sessionToken" in parity, false);
    // Later requests carry the session; the answer's number may be nested.
    x1.answers.set("/v1/project/device/coordinate", {
      code: 0,
      data: { x: 1 },
      nested: true,
    });
    assert.deepEqual(
      await link.request("GET", "/v1/project/device/coordinate"),
      { x: 1, transactionId: 2 },
    );
    assert.equal(x1.requests[1]?.sessionToken, "session-1");
    // A ping, answered.
    clock.beats[0]?.();
    await settle();
    assert.equal(x1.requests[2]?.url, "/v1/user/ping");
    assert.equal(x1.requests[2]?.transactionId, PING_ID);
    // Without an answer for too long, the link ends.
    clock.time += HEARTBEAT_TIMEOUT + 1;
    clock.beats[0]?.();
    assert.equal(link.connected, false);
    assert.equal(clock.stopped, 1);
    await assert.rejects(
      link.request("GET", "/x"),
      (error: unknown) => (error as LaserError).problem === "closed",
    );
  });

  it("says what the laser refuses, and passes over what isn't an answer", async () => {
    const { x1, clock, link } = linked();
    await link.connect("token-1");
    const socket = x1.sockets[0];
    // Noise: another type, no JSON, no answer, an answer to nothing asked.
    socket?.receive(frameOf(new Uint8Array([1]), PAYLOAD.media));
    socket?.receive(frameOf(new TextEncoder().encode("{"), PAYLOAD.json));
    socket?.receive(
      frameOf(new TextEncoder().encode('{"type":"push"}'), PAYLOAD.json),
    );
    socket?.receive(frameOf(new TextEncoder().encode("[1]"), PAYLOAD.json));
    socket?.receive(
      frameOf(
        new TextEncoder().encode('{"type":"response","transactionId":999}'),
        PAYLOAD.json,
      ),
    );
    socket?.receive(
      frameOf(new TextEncoder().encode('{"type":"response"}'), PAYLOAD.json),
    );
    await settle();
    await assert.rejects(link.request("GET", "/nothing"), (error: unknown) => {
      const laser = error as LaserError;
      return (
        laser.problem === "refused" &&
        laser.code === 404 &&
        /404 unknown/.test(laser.message)
      );
    });
    x1.answers.set("/auth", { code: 401 });
    await assert.rejects(
      link.request("GET", "/auth"),
      (error: unknown) => (error as LaserError).problem === "pairing",
    );
    x1.answers.set("/auth", { code: -2, msg: "Need user auth" });
    await assert.rejects(
      link.request("GET", "/auth"),
      (error: unknown) => (error as LaserError).problem === "pairing",
    );
    x1.answers.set("/plain", { code: 0, data: [1, 2] });
    assert.deepEqual(await link.request("GET", "/plain"), {});
    x1.answers.set("/bare", { data: { a: 1 } });
    assert.deepEqual(await link.request("GET", "/bare"), { a: 1 });
    // No answer within the time.
    x1.answers.set("/silent", null);
    const silent = link.request("GET", "/silent");
    await settle();
    clock.fire(REQUEST_TIMEOUT);
    await assert.rejects(
      silent,
      (error: unknown) => (error as LaserError).problem === "timeout",
    );
    // The laser drops the link: what waits hears why.
    const waiting = link.request("GET", "/silent", { timeout: 5000 });
    x1.sockets[0]?.drop("reset by the laser");
    await assert.rejects(waiting, /reset by the laser/);
  });

  it("reads the events that the laser sends of itself, in each of their shapes", async () => {
    // A list of named events, with their info or their content.
    assert.deepEqual(
      eventsOf({
        data: [
          { name: "/a", level: 1, info: { x: 1 } },
          { name: "/b", content: { y: 2 } },
          { name: "/c", info: "text" },
          { level: 1 },
          3,
        ],
      }),
      [
        { path: "/a", data: { x: 1 } },
        { path: "/b", data: { y: 2 } },
        { path: "/c", data: {} },
      ],
    );
    // A report keyed by the paths, at the top or in its data.
    assert.deepEqual(
      eventsOf({
        "/a": { x: 1 },
        "/odd": 2,
        type: "push",
        data: { "/b": { y: 2 }, other: {} },
      }),
      [
        { path: "/a", data: { x: 1 } },
        { path: "/b", data: { y: 2 } },
      ],
    );
    // One event by its url.
    assert.deepEqual(eventsOf({ url: "/c", data: { z: 3 } }), [
      { path: "/c", data: { z: 3 } },
    ]);
    assert.deepEqual(eventsOf({ url: "/c", data: "text" }), [
      { path: "/c", data: {} },
    ]);
    assert.deepEqual(eventsOf({ data: null }), []);
    // Who waits for an event hears only of its own path, and only what it waits for.
    const { x1, clock, link } = linked();
    await link.connect("token-1");
    const idle = link.nextEvent("/state", 5000, (data) => data.mode === "Idle");
    const any = link.nextEvent("/state", 5000);
    x1.push({ data: [{ name: "/state/more", info: { mode: "Idle" } }] });
    x1.push({ "/state": { mode: "Measure" } });
    assert.deepEqual(await any, { mode: "Measure" });
    x1.push({ data: { "/state": { mode: "Idle" } } });
    assert.deepEqual(await idle, { mode: "Idle" });
    const never = link.nextEvent("/state", 5000);
    await settle();
    clock.fire(5000);
    await assert.rejects(never, /no result in time/);
  });

  it("wraps the numbers of its requests below the ping's", async () => {
    const { x1, link } = linked();
    await link.connect("token-1");
    for (let count = 0; count < 65_500; count += 1) {
      (
        link as unknown as {
          request: (method: string, url: string) => Promise<Json>;
        }
      )
        .request("GET", "/v1/user/ping")
        .catch(() => undefined);
    }
    await settle(5);
    assert.equal(x1.requests.at(-1)?.transactionId, 1);
    link.close();
  });

  it("pairs by the button, and refuses where it may not", async () => {
    const { x1, link } = linked();
    let pressed = 0;
    assert.equal(await link.connect("", () => (pressed += 1)), "token-1");
    assert.equal(pressed, 1);
    assert.deepEqual(
      x1.requests.map((request) => request.url),
      ["/v1/user/parity", "/v1/user/auth-status", "/v1/user/auth-status"],
    );
    link.close();
    // Without the button: pairing asked for.
    const plain = linked();
    await assert.rejects(
      plain.link.connect(""),
      (error: unknown) => (error as LaserError).problem === "pairing",
    );
    assert.equal(plain.x1.sockets[0]?.closed, true);
    // Asked to wait at once, then denied.
    const denied = linked();
    denied.x1.answers.set("/v1/user/parity", {
      code: 0,
      data: { authState: "WAITING_BUTTON_CONFIRM" },
    });
    denied.x1.confirmed = { code: 0, data: { authState: "DENIED" } };
    await assert.rejects(
      denied.link.connect("", () => undefined),
      /denied/,
    );
    // The laser gives up, or pairs no one now.
    for (const [code, problem] of [
      [410, "pairing-timeout"],
      [409, "pairing-blocked"],
      [503, "pairing-blocked"],
    ] as const) {
      const ended = linked();
      ended.x1.confirmed = { code };
      await assert.rejects(
        ended.link.connect("", () => undefined),
        (error: unknown) =>
          (error as LaserError).problem === problem &&
          (problem === "pairing-timeout" ||
            (error as LaserError).code === code),
      );
    }
    // The laser pairs no one for a moment, as the button is pressed: the parity
    // asked again grants it; a parity that fails then is asked again later.
    const late = linked();
    late.x1.answers.set("/v1/user/auth-status", { code: 409 });
    let parities = 0;
    late.x1.answers.set("/v1/user/parity", () => {
      parities += 1;
      return [
        { code: 406 },
        { code: 500 },
        { code: 406 },
        { code: 0, data: { token: "token-9", sessionToken: "session-9" } },
      ][Math.min(parities - 1, 3)] as Json;
    });
    assert.equal(await late.link.connect("", () => undefined), "token-9");
    assert.equal(parities, 4);
    late.link.close();
    // Nobody presses the button: auth-status says to wait until the time is up.
    const waiting = linked();
    waiting.x1.waits = Number.POSITIVE_INFINITY;
    await assert.rejects(
      waiting.link.connect("", () => undefined),
      (error: unknown) => (error as LaserError).problem === "pairing-timeout",
    );
    // auth-status doesn't answer.
    const silent = linked();
    silent.x1.answers.set("/v1/user/auth-status", null);
    const pairing = silent.link.connect("", () => undefined);
    await settle();
    for (const { resolve } of silent.clock.long) {
      resolve();
    }
    await assert.rejects(
      pairing,
      (error: unknown) => (error as LaserError).problem === "pairing-timeout",
    );
    // The link drops while waiting.
    const dropped = linked();
    dropped.x1.answers.set("/v1/user/auth-status", (request) => {
      queueMicrotask(() => dropped.x1.sockets[0]?.drop("gone"));
      return request.url ? null : null;
    });
    await assert.rejects(
      dropped.link.connect("", () => undefined),
      /gone/,
    );
    // A parity that fails otherwise, and a laser out of reach.
    const refused = linked();
    refused.x1.answers.set("/v1/user/parity", { code: 500 });
    await assert.rejects(
      refused.link.connect("t"),
      (error: unknown) => (error as LaserError).code === 500,
    );
    const away = linked();
    away.x1.unreachable = true;
    await assert.rejects(
      away.link.connect("t"),
      (error: unknown) => (error as LaserError).problem === "unreachable",
    );
    // One with another certificate than at its pairing is there, and says what it takes.
    const other = linked();
    (other.x1 as { open: unknown }).open = async () => {
      throw new LaserError("pairing", "The certificate of the laser changed.");
    };
    await assert.rejects(
      other.link.connect("t"),
      (error: unknown) => (error as LaserError).problem === "pairing",
    );
    // A new token replaces the old one; a session without its own token keeps none.
    const renewed = linked();
    renewed.x1.answers.set("/v1/user/parity", {
      code: 0,
      data: { token: "token-2" },
    });
    assert.equal(await renewed.link.connect("token-1"), "token-2");
    await renewed.link.request("GET", "/v1/user/ping");
    assert.equal("sessionToken" in (renewed.x1.requests[1] as Json), false);
    const kept = linked();
    kept.x1.answers.set("/v1/user/parity", { code: 0 });
    assert.equal(await kept.link.connect("token-1"), "token-1");
  });

  it("downloads a file in windows, as its digest proves", async () => {
    const { x1, clock, link } = linked();
    await link.connect("token-1");
    const file = Uint8Array.from({ length: 5000 }, (_, at) => at % 251);
    x1.files.set("photo.jpg", file);
    const bytes = await link.download(FILE_TYPE.photo, "photo.jpg");
    assert.deepEqual(bytes, file);
    const handshake = x1.requests.find(
      (request) => request.url === "/v1/filetransfer/download",
    ) as Json;
    assert.deepEqual(handshake.data, {
      filetype: 5,
      filename: "photo.jpg",
      digesttype: 1,
      channel: 1,
      packetsize: 1_048_576,
    });
    assert.ok(
      x1.requests.some((request) => request.url === "/v1/filetransfer/finish"),
    );
    assert.deepEqual(x1.opened, ["instruction", "file_stream"]);
    assert.equal(x1.sockets[1]?.closed, true);
    // Windows of the file's packet size: 5000 bytes in three.
    const asked = (x1.sockets[1]?.sent ?? []).length;
    assert.equal(asked, 3);
    // No such file; a size that it doesn't read; damaged bytes; a stream out of reach.
    await assert.rejects(
      link.download(FILE_TYPE.config, "none.json"),
      /no such file/,
    );
    x1.answers.set("/v1/filetransfer/download", {
      code: 0,
      data: { filesize: MAX_FILE + 1 },
    });
    await assert.rejects(
      link.download(FILE_TYPE.config, "big"),
      (error: unknown) => (error as LaserError).problem === "transfer",
    );
    x1.answers.delete("/v1/filetransfer/download");
    x1.files.set("four", new Uint8Array([1, 2, 3, 4]));
    x1.digest = "00";
    await assert.rejects(link.download(FILE_TYPE.config, "four"), /damaged/);
    x1.digest = null;
    // A finish that the laser refuses changes nothing.
    x1.answers.set("/v1/filetransfer/finish", { code: 1 });
    assert.deepEqual(
      await link.download(FILE_TYPE.config, "four"),
      new Uint8Array([1, 2, 3, 4]),
    );
    x1.answers.delete("/v1/filetransfer/finish");
    x1.answers.delete("/v1/filetransfer/download");
    x1.unreachable = true;
    await assert.rejects(
      link.download(FILE_TYPE.config, "four"),
      (error: unknown) => (error as LaserError).problem === "unreachable",
    );
    x1.unreachable = false;
    // The stream ends or stays silent.
    x1.answers.set("/v1/filetransfer/download", {
      code: 0,
      data: { filesize: 4, packetsize: 0 },
    });
    const silentOpen = x1.open;
    (x1 as { open: unknown }).open = async (
      channel: "instruction" | "file_stream",
    ) => {
      const socket = await silentOpen(channel);
      socket.send = () => undefined;
      return socket;
    };
    const silent = link.download(FILE_TYPE.config, "four");
    await settle();
    clock.fire(DOWNLOAD_TIMEOUT);
    await assert.rejects(
      silent,
      (error: unknown) => (error as LaserError).problem === "timeout",
    );
    const ending = link.download(FILE_TYPE.config, "four");
    await settle();
    x1.sockets.at(-1)?.drop("stream gone");
    await assert.rejects(ending, /stream gone/);
    (x1 as { open: unknown }).open = silentOpen;
    // Channels wrap after 255.
    const channelled = link as unknown as {
      download: (type: number, name: string) => Promise<Uint8Array>;
    };
    for (let count = 0; count < 260; count += 1) {
      await channelled.download(3, "none").catch(() => undefined);
    }
    const last = x1.requests
      .filter((request) => request.url === "/v1/filetransfer/download")
      .at(-1) as Json;
    assert.ok(((last.data as Json).channel as number) <= 255);
    link.close();
    await assert.rejects(
      link.download(3, "x"),
      (error: unknown) => (error as LaserError).problem === "closed",
    );
  });
});

/** A fake socket of UDP, and a laser that answers each request as the X1 does. */
function network(answer?: (request: Uint8Array) => Uint8Array[]) {
  const sent: [number, string][] = [];
  let listener: ((bytes: Uint8Array, from: string) => void) | null = null;
  let closed = false;
  const udp: Udp = {
    send: (bytes, port, address) => {
      sent.push([port, address]);
      for (const reply of answer?.(bytes) ?? []) {
        listener?.(reply, "192.0.2.7");
      }
    },
    listen: (message) => {
      listener = message;
    },
    close: () => {
      closed = true;
    },
  };
  return { udp, sent, closed: () => closed };
}

const encrypted = (
  value: unknown,
  key = "makeblocsdbfjssjkkejqbcsdjfbqlla",
) => {
  const iv = randomBytes(16);
  const cipher = createCipheriv("aes-256-cbc", Buffer.from(key), iv);
  return Buffer.concat([
    iv,
    cipher.update(JSON.stringify(value)),
    cipher.final(),
  ]);
};

describe("finding the X1", () => {
  it("asks the groups and the addresses named, and reads the answers", async () => {
    const { udp, sent, closed } = network((request) => {
      const decipher = (key: string) => {
        const d = createDecipheriv(
          "aes-256-cbc",
          Buffer.from(key),
          request.subarray(0, 16),
        );
        return JSON.parse(
          Buffer.concat([d.update(request.subarray(16)), d.final()]).toString(),
        );
      };
      const asked = decipher("makeblockmakeblockmakeblock-2025");
      const id = asked.data.requestId;
      return [
        encrypted({
          type: "deviceFind",
          method: "response",
          data: {
            requestId: id,
            deviceIp: "192.0.2.10",
            deviceName: "X1",
            deviceSn: "SN1",
            firmwareVersion: "1",
            deviceCode: "JS001",
          },
        }),
        encrypted({
          type: "deviceFind",
          method: "response",
          data: { requestId: id },
        }),
      ];
    });
    const clock = new FakeClock();
    const finding = discover(udp, clock, ["192.0.2.10"], 2500);
    clock.fire(2500);
    const found = await finding;
    assert.deepEqual(found, [
      {
        ip: "192.0.2.10",
        name: "X1",
        serial: "SN1",
        firmware: "1",
        code: "JS001",
      },
      { ip: "192.0.2.7", name: "xTool", serial: "", firmware: "", code: "" },
    ]);
    assert.deepEqual(sent, [
      ...GROUPS.map(([address, port]) => [port, address]),
      ...PORTS.map((port) => [port, "192.0.2.10"]),
    ]);
    assert.equal(closed(), true);
  });

  it("passes over answers it can't read", () => {
    const request = findRequest(7, new Uint8Array(16));
    assert.equal(request.length % 16, 0);
    assert.equal(foundOf(new Uint8Array(10), 7, "a"), null);
    assert.equal(foundOf(randomBytes(48), 7, "a"), null);
    assert.equal(foundOf(encrypted({ type: "other" }), 7, "a"), null);
    assert.equal(
      foundOf(
        encrypted({ type: "deviceFind", method: "response", data: null }),
        7,
        "a",
      ),
      null,
    );
    assert.equal(
      foundOf(
        encrypted({
          type: "deviceFind",
          method: "response",
          data: { requestId: 8 },
        }),
        7,
        "a",
      ),
      null,
    );
    assert.equal(foundOf(encrypted(null), 7, "a"), null);
  });
});
