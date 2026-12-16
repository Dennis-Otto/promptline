// The laser as only Electron runs it: TLS to the X1, UDP to find it, pictures by
// nativeImage, the token encrypted by safeStorage and the calibration where xTool
// Studio keeps it. The unit tests cover the Laser with fakes of all of these.
import { randomUUID } from "node:crypto";
import { createSocket } from "node:dgram";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { connect } from "node:tls";
import { MessageChannelMain, nativeImage, safeStorage } from "electron";
import type { Rgba } from "../../shared/camera/lens.ts";
import type { Material } from "../../shared/document/materials.ts";
import type { Work } from "../work/jobs.ts";
import type { Udp } from "./discovery.ts";
import { Laser, type LaserRecord, workVision } from "./laser.ts";
import { type Clock, X1Link } from "./link.ts";
import { LiveVideo } from "./live.ts";
import { LiveAudience } from "./live-audience.ts";
import type { LiveHost } from "./live-ipc.ts";
import { liveLaserOf } from "./live-stand-in.ts";
import { webSocketOver } from "./websocket.ts";

/** The port of the X1's WebSockets. */
const PORT = 28_900;

/**
 * xTool's root of its lasers' certificates, valid until 2125. The X1 shows one for
 * xtooldevice.com that it signs through "xTool Trust Studio"; the chain is checked to
 * this root, not the name, as the laser has an address of the user's network.
 */
const XTOOL_ROOT = `-----BEGIN CERTIFICATE-----
MIIBvjCCAWWgAwIBAgIUAvweJJ+rCTwWS/SsWVD2ZEjOZGQwCgYIKoZIzj0EAwIw
OzEeMBwGA1UEChMVTWFrZWJsb2NrIEV1cm9wZSBCLlYuMRkwFwYDVQQDExB4VG9v
bCBUcnVzdCBSb290MCAXDTI1MDMyNjE0MjUwMFoYDzIxMjUwMzAyMTQyNTAwWjA7
MR4wHAYDVQQKExVNYWtlYmxvY2sgRXVyb3BlIEIuVi4xGTAXBgNVBAMTEHhUb29s
IFRydXN0IFJvb3QwWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAASgXeLqGu0eM16E
yt2h3dVIfK813U4o6NlmiJnFQdgFFW5OrSRAP448exVVTWuPOhIbXFD8yV/v8wiS
GVbB7Zbio0UwQzAOBgNVHQ8BAf8EBAMCAQYwEgYDVR0TAQH/BAgwBgEB/wIBAjAd
BgNVHQ4EFgQUWObQycbs7qrggguFdgg4tuXkSEswCgYIKoZIzj0EAwIDRwAwRAIg
TeVnowqlVShG0Y0ESX2niDB3y5SXfCMeJQbOZaXq/OkCIDo6BhaNbDhbtu2SWj8v
uSipDgcomMw4dbIrCKG+V7/i
-----END CERTIFICATE-----
`;

/** Whether a socket failed on the laser's certificate rather than on the way to it. */
const certificateFailed = (error: unknown) =>
  /CERT|SIGNATURE|ISSUER/.test(String((error as { code?: unknown }).code));

export const clock: Clock = {
  now: () => Date.now(),
  wait: (ms) =>
    new Promise((resolve) => {
      setTimeout(resolve, ms).unref();
    }),
  every: (run, ms) => {
    const timer = setInterval(run, ms);
    timer.unref();
    return () => clearInterval(timer);
  },
};

/** A link to the X1 at an address, whose sockets share the id of one client. */
export function link(ip: string, pinned: string | null) {
  const id = randomUUID();
  let seen: string | null = null;
  const open = (channel: string) =>
    new Promise<import("node:tls").TLSSocket>((resolve, reject) => {
      // The X1 shows a certificate of xTool's; its fingerprint is kept at the pairing
      // and must stay the same afterwards.
      const socket = connect({
        host: ip,
        port: PORT,
        ca: XTOOL_ROOT,
        checkServerIdentity: () => undefined,
        timeout: 8000,
      });
      socket.once("secureConnect", () => {
        socket.setTimeout(0);
        const fingerprint = socket.getPeerCertificate().fingerprint256 ?? null;
        if (pinned && fingerprint !== pinned) {
          socket.destroy();
          reject(
            new Error("The certificate of the laser changed: pair it again."),
          );
          return;
        }
        seen = fingerprint;
        resolve(socket);
      });
      socket.once("timeout", () => {
        socket.destroy();
        reject(new Error(`The laser at ${ip} doesn't answer.`));
      });
      socket.once("error", (error) =>
        reject(
          certificateFailed(error)
            ? new Error(`The laser at ${ip} shows no certificate of xTool's.`)
            : error,
        ),
      );
    }).then((socket) =>
      webSocketOver(
        socket,
        `${ip}:${PORT}`,
        `/websocket?id=${id}&function=${channel}`,
        "atomm://renderer",
      ),
    );
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return { link: new X1Link(open, clock, timezone), fingerprint: () => seen };
}

export function udp(): Udp {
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

/** Pixels of Electron's bitmaps, blue first, swapped to red first and back. */
function swapped(bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(bytes.length);
  for (let at = 0; at < bytes.length; at += 4) {
    out[at] = bytes[at + 2] as number;
    out[at + 1] = bytes[at + 1] as number;
    out[at + 2] = bytes[at] as number;
    out[at + 3] = bytes[at + 3] as number;
  }
  return out;
}

/** Pictures in and out by Electron's nativeImage, which the C1 takes too. */
export const codec = {
  decode(bytes: Uint8Array): Rgba | null {
    const image = nativeImage.createFromBuffer(Buffer.from(bytes));
    if (image.isEmpty()) {
      return null;
    }
    const { width, height } = image.getSize();
    return { data: swapped(image.toBitmap()), width, height };
  },
  jpeg(image: Rgba): Uint8Array {
    return nativeImage
      .createFromBitmap(Buffer.from(swapped(image.data as Uint8Array)), {
        width: image.width,
        height: image.height,
      })
      .toJPEG(82);
  },
  png(image: Rgba): Uint8Array {
    return nativeImage
      .createFromBitmap(Buffer.from(swapped(image.data as Uint8Array)), {
        width: image.width,
        height: image.height,
      })
      .toPNG();
  },
};

/**
 * The record in a file, its token encrypted where the system can, otherwise not kept.
 * It is read once until it is written again: the status of the laser asks for it each
 * time a phone looks, many times a second while the agent writes.
 */
export function store<Kept extends { readonly token: string }>(
  file: string,
): { read(): Kept | null; write(record: Kept | null): void } {
  let kept: { readonly record: Kept | null } | null = null;
  const read = (): Kept | null => {
    try {
      const raw = JSON.parse(readFileSync(file, "utf8")) as Kept & {
        secret?: string;
      };
      const token =
        raw.secret && safeStorage.isEncryptionAvailable()
          ? safeStorage.decryptString(Buffer.from(raw.secret, "base64"))
          : "";
      const { secret: _secret, ...record } = raw;
      return { ...record, token } as unknown as Kept;
    } catch {
      return null;
    }
  };
  return {
    read() {
      kept ??= { record: read() };
      return kept.record;
    },
    write(record) {
      kept = null;
      if (!record) {
        writeFileSync(file, "null\n", { mode: 0o600 });
        return;
      }
      const { token, ...rest } = record;
      const secret =
        token && safeStorage.isEncryptionAvailable()
          ? safeStorage.encryptString(token).toString("base64")
          : undefined;
      writeFileSync(file, `${JSON.stringify({ ...rest, secret }, null, 2)}\n`, {
        mode: 0o600,
      });
    },
  };
}

/** Where xTool Studio keeps the cameras' calibration of its X1s, by serial number. */
function studioFolder(): string {
  return process.platform === "darwin"
    ? path.join(
        homedir(),
        "Library",
        "Application Support",
        "xTool Studio",
        "atomm",
        "X1",
      )
    : path.join(
        process.env.APPDATA ?? path.join(homedir(), "AppData", "Roaming"),
        "xTool Studio",
        "atomm",
        "X1",
      );
}

/** A file of the camera that xTool Studio keeps: of the serial number, or of its only X1. */
function studioFile(serial: string, name: string): string | null {
  try {
    const folder = studioFolder();
    const serials = serial ? [serial] : readdirSync(folder);
    if (serials.length !== 1) {
      return null;
    }
    const file = path.join(folder, serials[0] as string, "camera", name);
    return existsSync(file) ? readFileSync(file, "utf8") : null;
  } catch {
    return null;
  }
}

/** The X1 of the user, its record in the folder of the app's data. */
export function x1Laser(
  userData: string,
  materials?: () => readonly Material[],
  work?: Work,
): Laser {
  return new Laser({
    link,
    udp,
    clock,
    store: store<LaserRecord>(path.join(userData, "x1.json")),
    codec,
    studioFile,
    now: () => new Date(),
    ...(materials ? { materials } : {}),
    // The photos made straight and their material found in the thread of the work.
    ...(work ? { vision: workVision(work) } : {}),
  });
}

/**
 * The live video of the X1's cameras, which pauses while the laser takes a photo or
 * measures, its units going to the window on ports of Electron's own and to the phones;
 * the window and the phones watch it together. Where the end-to-end test names a
 * recorded video in PROMPTLINE_LIVE_STAND_IN, that stands in for the X1's.
 */
export function x1Live(laser: Laser): LiveHost {
  const named = () => process.env.PROMPTLINE_LIVE_STAND_IN || undefined;
  const video = new LiveVideo(
    liveLaserOf(laser, named, (file) => readFileSync(file, "utf8"), clock),
    clock,
  );
  laser.setLive(video);
  return {
    live: new LiveAudience(video),
    channel: () => new MessageChannelMain(),
    clock,
    available: () => laser.status().paired || named() !== undefined,
  };
}
