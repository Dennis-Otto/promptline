/**
 * Finding the lasers of xTool in the network as xTool Studio does for its newer ones:
 * a `deviceFind` request in JSON, encrypted with AES-256-CBC behind a random IV, to
 * four multicast groups, or to two ports of an address that the user names; each
 * laser answers with its address, name, serial number and kind, encrypted with the
 * key that the request gave it. The X1 is of the kind JS001.
 */
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomInt,
} from "node:crypto";
import type { Clock } from "./link.ts";

/** The kind of the X1, as its answer names it. */
export const X1_CODE = "JS001";

/** Where the request goes: the multicast groups, and the ports of a named address. */
export const GROUPS: readonly (readonly [string, number])[] = [
  ["224.0.0.251", 5353],
  ["224.0.0.252", 5354],
  ["239.0.1.251", 25353],
  ["239.0.1.252", 25354],
];
export const PORTS: readonly number[] = [25353, 25454];
/** How long the answers are waited for. */
export const DISCOVERY_TIME = 2500;

const SEND_KEY = Buffer.from("makeblockmakeblockmakeblock-2025");
const ANSWER_KEY = "makeblocsdbfjssjkkejqbcsdjfbqlla";

/** A laser that answered. */
export interface FoundLaser {
  readonly ip: string;
  readonly name: string;
  readonly serial: string;
  readonly firmware: string;
  /** Its kind, JS001 for the X1. */
  readonly code: string;
}

/** A socket of UDP, which the tests give as a fake. */
export interface Udp {
  send(bytes: Uint8Array, port: number, address: string): void;
  listen(message: (bytes: Uint8Array, from: string) => void): void;
  close(): void;
}

/** The request, encrypted behind its IV. */
export function findRequest(
  id: number,
  iv: Uint8Array = randomBytes(16),
): Uint8Array {
  const json = JSON.stringify({
    type: "deviceFind",
    method: "request",
    data: {
      version: "1.0",
      clientType: "atomnClient",
      requestId: id,
      key: ANSWER_KEY,
    },
  });
  const cipher = createCipheriv("aes-256-cbc", SEND_KEY, iv);
  return Buffer.concat([iv, cipher.update(json, "utf8"), cipher.final()]);
}

/** The laser that an answer to the request of a number names, or null for anything else. */
export function foundOf(
  bytes: Uint8Array,
  id: number,
  from: string,
): FoundLaser | null {
  if (bytes.length < 32) {
    return null;
  }
  let answer: unknown;
  try {
    const decipher = createDecipheriv(
      "aes-256-cbc",
      Buffer.from(ANSWER_KEY),
      bytes.subarray(0, 16),
    );
    answer = JSON.parse(
      Buffer.concat([
        decipher.update(bytes.subarray(16)),
        decipher.final(),
      ]).toString("utf8"),
    );
  } catch {
    return null;
  }
  const { type, method, data } = (answer ?? {}) as Record<string, unknown>;
  if (
    type !== "deviceFind" ||
    method !== "response" ||
    typeof data !== "object" ||
    data === null
  ) {
    return null;
  }
  const said = data as Record<string, unknown>;
  if (said.requestId !== id) {
    return null;
  }
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  return {
    ip: text(said.deviceIp) || from,
    name: text(said.deviceName) || "xTool",
    serial: text(said.deviceSn),
    firmware: text(said.firmwareVersion),
    code: text(said.deviceCode),
  };
}

/**
 * The lasers that answer within the time: those in the groups, and the one at each
 * address named, which the multicast may not reach; each once.
 */
export async function discover(
  udp: Udp,
  clock: Pick<Clock, "wait">,
  addresses: readonly string[] = [],
  ms: number = DISCOVERY_TIME,
): Promise<FoundLaser[]> {
  const id = randomInt(1, 0x7fffffff);
  const found = new Map<string, FoundLaser>();
  udp.listen((bytes, from) => {
    const laser = foundOf(bytes, id, from);
    if (laser) {
      found.set(laser.serial || laser.ip, laser);
    }
  });
  const request = findRequest(id);
  for (const [address, port] of GROUPS) {
    udp.send(request, port, address);
  }
  for (const address of addresses) {
    for (const port of PORTS) {
      udp.send(request, port, address);
    }
  }
  await clock.wait(ms);
  udp.close();
  return [...found.values()];
}
