/**
 * Finding the C1 in the network as xTool Studio does: a question of mDNS for the
 * service `_ucp._tcp.local` to the groups that xTool's devices listen on, asking for
 * the answer straight back; each device of Connect answers with the address, name,
 * serial number and kind of device in the text of its service. The C1 is of the kind
 * DQ003.
 */
import { isIP } from "node:net";
import {
  DISCOVERY_TIME,
  type FoundLaser,
  GROUPS,
  type Udp,
} from "../x1/discovery.ts";
import type { Clock } from "../x1/link.ts";

/** The kind of the C1, as its service names it. */
export const C1_CODE = "DQ003";
/** The service of Connect that xTool's newer devices offer. */
export const UCP_SERVICE = "_ucp._tcp.local";

/** The types of records that the answers hold: a pointer to the service, and its text. */
const PTR = 12;
const TXT = 16;
/** The class of the internet, with the bit that asks for the answer to come straight back. */
const QU_IN = 0x8001;

/** The question of mDNS for the services of Connect. */
export function ucpQuestion(): Uint8Array {
  const labels = UCP_SERVICE.split(".").flatMap((label) => [
    label.length,
    ...new TextEncoder().encode(label),
  ]);
  return new Uint8Array([
    // No id, a query, one question.
    0,
    0,
    0,
    0,
    0,
    1,
    0,
    0,
    0,
    0,
    0,
    0,
    ...labels,
    0,
    0,
    PTR,
    QU_IN >> 8,
    QU_IN & 0xff,
  ]);
}

/** Where a name ends in a message, its pointers followed no further; null where it runs out. */
function skipName(bytes: Uint8Array, at: number): number | null {
  let cursor = at;
  while (cursor < bytes.length) {
    const length = bytes[cursor] as number;
    if (length === 0) {
      return cursor + 1;
    }
    if ((length & 0xc0) === 0xc0) {
      return cursor + 2 <= bytes.length ? cursor + 2 : null;
    }
    cursor += 1 + length;
  }
  return null;
}

/** The texts of a record of text, each `key=value`, as an object. */
function textsOf(data: Uint8Array): Record<string, string> {
  const texts: Record<string, string> = {};
  let at = 0;
  while (at < data.length) {
    const length = data[at] as number;
    const entry = new TextDecoder().decode(
      data.subarray(at + 1, at + 1 + length),
    );
    const split = entry.indexOf("=");
    if (split > 0) {
      texts[entry.slice(0, split)] = entry.slice(split + 1);
    }
    at += 1 + length;
  }
  return texts;
}

/** The texts of each service in an answer of mDNS; none for a question or what isn't one. */
export function serviceTexts(bytes: Uint8Array): Record<string, string>[] {
  if (bytes.length < 12 || ((bytes[2] as number) & 0x80) === 0) {
    return [];
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const questions = view.getUint16(4);
  const records = view.getUint16(6) + view.getUint16(8) + view.getUint16(10);
  let at: number | null = 12;
  for (let index = 0; index < questions && at !== null; index += 1) {
    at = skipName(bytes, at);
    at = at === null ? null : at + 4;
  }
  const services: Record<string, string>[] = [];
  for (let index = 0; index < records && at !== null; index += 1) {
    at = skipName(bytes, at);
    if (at === null || at + 10 > bytes.length) {
      break;
    }
    const type = view.getUint16(at);
    const length = view.getUint16(at + 8);
    const data = bytes.subarray(at + 10, at + 10 + length);
    if (type === TXT) {
      services.push(textsOf(data));
    }
    at += 10 + length;
  }
  return services;
}

/** The C1s that an answer names, at the address in their text, where it is one, or that it came from. */
export function foundC1s(bytes: Uint8Array, from: string): FoundLaser[] {
  return serviceTexts(bytes)
    .filter((texts) => texts.deviceCode === C1_CODE)
    .map((texts) => ({
      ip: isIP(texts.ip ?? "") === 4 ? (texts.ip as string) : from,
      name: texts.deviceName || "xTool C1",
      serial: texts.deviceSN || texts.sn || "",
      firmware: "",
      code: C1_CODE,
    }));
}

/** The C1s that answer within the time, each once. */
export async function findC1s(
  udp: Udp,
  clock: Pick<Clock, "wait">,
  ms: number = DISCOVERY_TIME,
): Promise<FoundLaser[]> {
  const found = new Map<string, FoundLaser>();
  udp.listen((bytes, from) => {
    for (const c1 of foundC1s(bytes, from)) {
      found.set(c1.serial || c1.ip, c1);
    }
  });
  const question = ucpQuestion();
  for (const [address, port] of GROUPS) {
    udp.send(question, port, address);
  }
  await clock.wait(ms);
  udp.close();
  return [...found.values()];
}
