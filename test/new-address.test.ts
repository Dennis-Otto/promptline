import assert from "node:assert/strict";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { Socket } from "node:dgram";
import { EventEmitter } from "node:events";
import { describe, it } from "node:test";
import { Printer, type PrinterRecord } from "../src/main/o1/printer.ts";
import {
  DISCOVERY_TIME,
  searchSockets,
  type Udp,
} from "../src/main/x1/discovery.ts";
import { Laser, type LaserRecord } from "../src/main/x1/laser.ts";
import { type LaserError, X1Link } from "../src/main/x1/link.ts";
import { CALIBRATION, LENS } from "./x1-bench.ts";
import { FakeClock, FakeX1 } from "./x1-fakes.ts";

/** Where the O1 says which board lies in it. */
const PERIPHERALS = "/v1/project/device/peripheral-status";

const PAIRED = {
  ip: "192.0.2.10",
  name: "xTool X1",
  serial: "SERIAL1",
  token: "token-1",
  fingerprint: "AA:BB",
};

/** A search whose answer is a device of a serial number at an address; `before` runs as it asks. */
function answering(
  serial: string,
  ip: string,
  code: string,
  before: () => void = () => {},
): Udp {
  let hear: Parameters<Udp["listen"]>[0] = () => {};
  return {
    send: (bytes) => {
      before();
      const asked = createDecipheriv(
        "aes-256-cbc",
        Buffer.from("makeblockmakeblockmakeblock-2025"),
        bytes.subarray(0, 16),
      );
      const { requestId } = JSON.parse(
        Buffer.concat([
          asked.update(bytes.subarray(16)),
          asked.final(),
        ]).toString(),
      ).data;
      const iv = randomBytes(16);
      const cipher = createCipheriv(
        "aes-256-cbc",
        Buffer.from("makeblocsdbfjssjkkejqbcsdjfbqlla"),
        iv,
      );
      const answer = {
        type: "deviceFind",
        method: "response",
        data: { requestId, deviceSn: serial, deviceCode: code },
      };
      hear(
        Buffer.concat([
          iv,
          cipher.update(JSON.stringify(answer)),
          cipher.final(),
        ]),
        ip,
      );
    },
    listen: (message) => {
      hear = message;
    },
    close: () => {},
  };
}

/** What the X1 and the O1 share: a device that answers at one address alone, and a record. */
function deviceAt<Kept extends LaserRecord | PrinterRecord>(
  ip: string,
  record: Kept,
  found: (forget: () => void) => Udp,
) {
  const device = new FakeX1();
  device.files.set("global_cam.json", new TextEncoder().encode(LENS));
  device.files.set("global_calib.json", new TextEncoder().encode(CALIBRATION));
  const clock = new FakeClock();
  clock.quick.add(DISCOVERY_TIME);
  const asked: [string, string | null][] = [];
  let kept: Kept | null = record;
  let searches = 0;
  return {
    device,
    clock,
    asked,
    kept: () => kept,
    searches: () => searches,
    deps: {
      link: (at: string, pinned: string | null) => {
        asked.push([at, pinned]);
        const link = new X1Link(
          async (channel) => {
            if (at !== ip) {
              throw new Error(`The laser at ${at} doesn't answer.`);
            }
            return device.open(channel);
          },
          clock,
          "UTC",
        );
        return { link, fingerprint: () => (at === ip ? "AA:BB" : null) };
      },
      udp: () => {
        searches += 1;
        return found(() => {
          kept = null;
        });
      },
      clock,
      store: {
        read: () => kept,
        write: (next: Kept | null) => {
          kept = next;
        },
      },
      codec: {
        decode: () => null,
        jpeg: () => new Uint8Array(),
        png: () => new Uint8Array(),
      },
      studioFile: () => null,
      studioScan: () => null,
      now: () => new Date(0),
    },
  };
}

const X1_PAIRED: LaserRecord = {
  ...PAIRED,
  alignment: [0, 0],
  bedZ: 100,
  near: [0, 0],
};

describe("a paired device that the router gave another address", () => {
  it("is found there by its serial number, and kept so with its certificate", async () => {
    const x1 = deviceAt("192.0.2.77", X1_PAIRED, () =>
      answering("SERIAL1", "192.0.2.77", "JS001"),
    );
    const laser = new Laser(x1.deps);
    (await laser.openLive("far", 3)).link.close();
    assert.deepEqual(x1.kept(), { ...X1_PAIRED, ip: "192.0.2.77" });
    assert.deepEqual(x1.asked, [
      ["192.0.2.10", "AA:BB"],
      ["192.0.2.77", "AA:BB"],
    ]);
    // From then on at once.
    (await laser.openLive("far", 3)).link.close();
    assert.equal(x1.asked.length, 3);
    assert.equal(x1.searches(), 1);

    const o1 = deviceAt("192.0.2.77", PAIRED, () =>
      answering("SERIAL1", "192.0.2.77", "DT002"),
    );
    o1.device.answers.set("/v1/user/parity", {
      code: 0,
      data: { token: "token-2", sessionToken: "s" },
    });
    o1.device.answers.set(PERIPHERALS, { code: 0, data: { pallet: 1 } });
    await new Printer(o1.deps).board();
    assert.deepEqual(o1.kept(), {
      ...PAIRED,
      ip: "192.0.2.77",
      token: "token-2",
    });
  });

  it("keeps its address where another device answers, it is at its address after all, or the user forgets it", async () => {
    for (const found of [
      () => answering("SERIAL2", "192.0.2.77", "JS001"),
      () => answering("SERIAL1", "192.0.2.10", "JS001"),
    ]) {
      const x1 = deviceAt("192.0.2.77", X1_PAIRED, found);
      const laser = new Laser(x1.deps);
      const unreachable = {
        problem: "unreachable",
        message: "The laser at 192.0.2.10 doesn't answer.",
      };
      await assert.rejects(laser.openLive("far", 3), unreachable);
      assert.equal(x1.kept(), X1_PAIRED);
      // A laser that is off isn't searched for at each try, only again after a while.
      await assert.rejects(laser.openLive("far", 3), unreachable);
      assert.equal(x1.searches(), 1);
      x1.clock.time += 60_000;
      await assert.rejects(laser.openLive("far", 3), unreachable);
      assert.equal(x1.searches(), 2);
      const o1 = deviceAt("192.0.2.77", PAIRED, found);
      await assert.rejects(new Printer(o1.deps).board(), unreachable);
      assert.equal(o1.kept(), PAIRED);
    }
    const x1 = deviceAt("192.0.2.77", X1_PAIRED, (forget) =>
      answering("SERIAL1", "192.0.2.77", "JS001", forget),
    );
    await assert.rejects(new Laser(x1.deps).openLive("far", 3), {
      problem: "unreachable",
    });
    assert.equal(x1.kept(), null);
  });

  it("isn't searched for without a serial number, or where it answered itself", async () => {
    const nameless = deviceAt("192.0.2.77", { ...X1_PAIRED, serial: "" }, () =>
      answering("", "192.0.2.77", "JS001"),
    );
    await assert.rejects(new Laser(nameless.deps).openLive("far", 3), {
      problem: "unreachable",
    });
    assert.equal(nameless.searches(), 0);
    const denying = deviceAt("192.0.2.10", PAIRED, () =>
      answering("SERIAL1", "192.0.2.77", "DT002"),
    );
    denying.device.answers.set("/v1/user/parity", {
      code: 0,
      data: { authState: "DENIED" },
    });
    await assert.rejects(
      new Printer(denying.deps).board(),
      (error) => (error as LaserError).problem === "pairing",
    );
    assert.equal(denying.searches(), 0);
    const x1 = deviceAt("192.0.2.10", X1_PAIRED, () =>
      answering("SERIAL1", "192.0.2.77", "JS001"),
    );
    x1.device.answers.set("/v1/user/parity", {
      code: 0,
      data: { authState: "DENIED" },
    });
    await assert.rejects(new Laser(x1.deps).openLive("far", 3), {
      problem: "pairing",
    });
    assert.equal(x1.searches(), 0);
  });
});

describe("the sockets of a search", () => {
  it("send out of each adapter of this computer, and hear the answers to any", () => {
    const made: {
      bound: unknown[];
      out: string[];
      sent: string[];
      socket: Socket;
    }[] = [];
    const udp = searchSockets(() => {
      const events = new EventEmitter();
      const one = {
        bound: [] as unknown[],
        out: [] as string[],
        sent: [] as string[],
        socket: Object.assign(events, {
          bind: (...where: unknown[]) => {
            one.bound = where;
          },
          setMulticastInterface: (address: string) => {
            if (address === "10.8.0.2") {
              throw new Error("addMembership ENODEV");
            }
            one.out.push(address);
          },
          send: (
            _bytes: Uint8Array,
            port: number,
            address: string,
            done: () => void,
          ) => {
            one.sent.push(`${address}:${port}`);
            done();
          },
          close: () => {
            one.sent.push("closed");
          },
        }) as unknown as Socket,
      };
      made.push(one);
      return one.socket;
    }, ["192.168.1.5", "10.8.0.2"]);
    const heard: string[] = [];
    udp.listen((_bytes, from) => heard.push(from));
    for (const { socket } of made) {
      socket.emit("listening");
      // An adapter that goes away in the middle of it ends nothing.
      socket.emit("error", new Error("send ENETUNREACH"));
    }
    udp.send(new Uint8Array(), 5353, "224.0.0.251");
    made[2]?.socket.emit("message", Buffer.alloc(0), { address: "10.8.0.9" });
    made[1]?.socket.emit("message", Buffer.alloc(0), {
      address: "192.168.1.9",
    });
    udp.close();
    assert.deepEqual(
      made.map(({ bound, out }) => [bound, out]),
      [
        [[0], []],
        [[0, "192.168.1.5"], ["192.168.1.5"]],
        [[0, "10.8.0.2"], []],
      ],
    );
    for (const { sent } of made) {
      assert.deepEqual(sent, ["224.0.0.251:5353", "closed"]);
    }
    assert.deepEqual(heard, ["10.8.0.9", "192.168.1.9"]);
  });
});
