// The C1 as only the main process reaches it: HTTPS to its Connect services, whose
// certificate of Let's Encrypt is checked against the roots of the system and must
// name the C1 that was paired; UDP for mDNS to find it; and its record in a file, the
// token encrypted where the system can. The unit tests cover the Cutter with fakes.
import { createSocket } from "node:dgram";
import { Agent, request } from "node:https";
import path from "node:path";
import { checkServerIdentity, type PeerCertificate } from "node:tls";
import type { Rgba } from "../../shared/camera/lens.ts";
import { recordStore, type Sealing } from "../device-record.ts";
import type { Work } from "../work/jobs.ts";
import type { Udp } from "../x1/discovery.ts";
import { LaserError } from "../x1/link.ts";
import {
  Cutter,
  type CutterRecord,
  type UcpLink,
  xtoolHost,
} from "./cutter.ts";
import { c1StandInOptions, STAND_IN_C1, StandInC1 } from "./stand-in.ts";
import { received, UCP_PORT } from "./ucp.ts";

/** How long a call may take, and a stream such as the pairing, which waits for the button. */
const CALL_TIME = 15_000;
const STREAM_TIME = 180_000;

/** Why a connection failed, as the window says it. */
function failed(error: Error & { code?: string }, ip: string): LaserError {
  if (error instanceof LaserError) {
    return error;
  }
  if (/CERT|SIGNATURE|ISSUER|ALTNAME/.test(String(error.code))) {
    return new LaserError(
      "refused",
      `The C1 at ${ip} shows no valid certificate of an xTool device: ${error.message}`,
    );
  }
  return new LaserError(
    "unreachable",
    `The C1 at ${ip} doesn't answer: ${error.message}`,
  );
}

/**
 * The link to the C1 at an address. Its certificate must chain to a root that Node knows
 * and name the C1 itself, `<serial>.xtooldevice.com`: the name that was pinned at the
 * pairing, or, while pairing, any such name, which the link then keeps.
 */
export function ucpLink(ip: string, pinned: string | null): UcpLink {
  const agent = new Agent({ keepAlive: true, maxSockets: 2 });
  let seen: string | null = null;
  const check = (_host: string, cert: PeerCertificate): Error | undefined => {
    const name = pinned ?? xtoolHost(cert.subject?.CN);
    if (!name) {
      return new LaserError(
        "refused",
        `The device at ${ip} shows no certificate of an xTool device.`,
      );
    }
    const wrong = checkServerIdentity(name, cert);
    if (wrong) {
      return new LaserError(
        "pairing",
        "The certificate of the C1 names another device: pair it again.",
      );
    }
    seen = name;
    return undefined;
  };
  const call = (
    method: "GET" | "POST",
    where: string,
    headers: Readonly<Record<string, string>>,
    body: Uint8Array | null,
    time: number,
  ) =>
    new Promise<{
      readonly status: number;
      readonly body: AsyncIterable<Uint8Array>;
    }>((resolve, reject) => {
      let late: LaserError | null = null;
      const asked = request(
        {
          host: ip,
          port: UCP_PORT,
          method,
          path: where,
          agent,
          ...(pinned ? { servername: pinned } : {}),
          checkServerIdentity: check,
          headers: {
            ...headers,
            ...(body ? { "content-length": String(body.length) } : {}),
          },
        },
        (answer) =>
          resolve({
            status: answer.statusCode ?? 0,
            body: received(answer, () => late),
          }),
      );
      const timer = setTimeout(() => {
        late = new LaserError(
          "timeout",
          `The C1 didn't answer ${where} in time.`,
        );
        asked.destroy(late);
      }, time);
      timer.unref();
      asked.once("close", () => clearTimeout(timer));
      asked.once("error", (error) => reject(failed(error, ip)));
      asked.end(body ? Buffer.from(body) : undefined);
    });
  const bytesOf = async (body: AsyncIterable<Uint8Array>) => {
    const chunks: Uint8Array[] = [];
    for await (const chunk of body) {
      chunks.push(chunk);
    }
    return new Uint8Array(Buffer.concat(chunks));
  };
  return {
    transport: {
      async post(where, json, headers) {
        const answer = await call(
          "POST",
          where,
          { "content-type": "application/json", ...headers },
          new TextEncoder().encode(JSON.stringify(json)),
          CALL_TIME,
        );
        const text = new TextDecoder().decode(await bytesOf(answer.body));
        let body: unknown = null;
        try {
          body = JSON.parse(text);
        } catch {
          // An answer that isn't JSON says only its status.
        }
        return { status: answer.status, body };
      },
      async *stream(where, body, headers) {
        const answer = await call("POST", where, headers, body, STREAM_TIME);
        if (answer.status !== 200) {
          // What else it says is for nobody.
          void bytesOf(answer.body).catch(() => undefined);
          throw new LaserError(
            "pairing",
            `The C1 refused ${where}: HTTP ${answer.status}.`,
            answer.status,
          );
        }
        for await (const chunk of answer.body) {
          yield new Uint8Array(chunk);
        }
      },
      async get(where, headers) {
        const answer = await call("GET", where, headers, null, 60_000);
        return { status: answer.status, bytes: await bytesOf(answer.body) };
      },
    },
    host: () => seen,
    close: () => agent.destroy(),
  };
}

function udp(): Udp {
  const socket = createSocket({ type: "udp4", reuseAddr: true });
  socket.on("error", () => socket.close());
  socket.bind(0);
  return {
    send: (bytes, port, address) =>
      socket.send(bytes, port, address, () => undefined),
    listen: (message) =>
      socket.on("message", (bytes, from) => message(bytes, from.address)),
    close: () => socket.close(),
  };
}

/**
 * The C1 of the user, its record in the folder of the app's data; while the end-to-end
 * test names its words in PROMPTLINE_C1_STAND_IN, a stand-in that is paired already,
 * whose scans the C1 itself never makes (stand-in.ts).
 */
export function c1Cutter(
  userData: string,
  codec: {
    decode(bytes: Uint8Array): Rgba | null;
    jpeg(image: Rgba): Uint8Array;
  },
  sealing: Sealing,
  work?: Work,
): Cutter {
  const kept = recordStore<CutterRecord>(
    path.join(userData, "c1.json"),
    sealing,
  );
  const standIn = () => process.env.PROMPTLINE_C1_STAND_IN;
  let device: { words: string; c1: StandInC1 } | null = null;
  // One stand-in for its words, so that its scans stay from one link to the next.
  const standInC1 = (words: string) => {
    if (device?.words !== words) {
      device = {
        words,
        c1: new StandInC1(codec.jpeg, c1StandInOptions(words)),
      };
    }
    return device.c1;
  };
  return new Cutter({
    link: (ip, pinned) => {
      const words = standIn();
      return words ? standInC1(words).link() : ucpLink(ip, pinned);
    },
    udp,
    clock: {
      wait: (ms) =>
        new Promise((resolve) => {
          setTimeout(resolve, ms).unref();
        }),
    },
    store: {
      read: () => (standIn() ? STAND_IN_C1 : kept.read()),
      write: (record) => {
        if (!standIn()) {
          kept.write(record);
        }
      },
    },
    codec,
    now: () => new Date(),
    ...(work ? { work } : {}),
  });
}
