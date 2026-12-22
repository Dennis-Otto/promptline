/**
 * The Connect services of the C1, as xTool Studio calls them and as a C1 answered them:
 * calls in JSON over HTTPS on port 23333, paired once by the button of the C1, then
 * asked for its status, its last scan and the calibration of its scanner, which move
 * nothing. A new scan pulls the loaded mat through the C1: Promptline starts one only
 * where the user asked for it and agreed, as Studio's button of the scan does, and
 * waits until the C1 keeps a scan of another id. The transport, with the check of the
 * certificate, is in index.ts; the tests fake it.
 */
import { LaserError } from "../x1/link.ts";

/** The port of the Connect services of the C1. */
export const UCP_PORT = 23_333;
/** The name of the client that the C1 shows while it pairs. */
export const CLIENT = "Promptline";
/** The call of the scanner that gives its last scan without a new one, as xTool Studio names it. */
export const LAST_SCAN = {
  capability: "/dev/scanner/cis/slot_1@1",
  operation: "GetLastResult",
} as const;
/** The call that starts a new scan of the loaded mat, as xTool Studio's button of the scan sends it. */
export const START_SCAN = {
  capability: "/core/vision/cis_scan@1",
  operation: "Scan",
} as const;
/** The call of the C1's status: its mode, what it does in it, and whether a mat is loaded. */
export const DEVICE_STATUS = {
  capability: "/sys/device/status/main@1",
  operation: "Get",
} as const;
/** Where the C1 keeps the calibration of its scanner, as xTool Studio reads it. */
export const CALIBRATION = {
  capability: "/dev/storage/calibration/main@1",
  fallback: "/dev/storage/config/main@1",
  key: "alignment",
} as const;
/** The services of the C1 that Promptline calls. */
export const UCP_PATHS = {
  pair: "/ucp.v1.PairingService/Pair",
  watchPairing: "/ucp.v1.PairingService/WatchPairing",
  devices: "/ucp.v1.DeviceService/ListDevices",
  invoke: "/ucp.v1.OrchestratorService/InvokeSync",
  artifact: "/orch/v1/artifacts/",
} as const;

type Json = Record<string, unknown>;
const isJson = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** What the C1 answered: the status of HTTP and the JSON of its body, or null. */
export interface UcpAnswer {
  readonly status: number;
  readonly body: unknown;
}

/** How the client reaches the C1. */
export interface UcpTransport {
  /** A call: POST of JSON, with its answer. */
  post(
    path: string,
    body: Json,
    headers: Readonly<Record<string, string>>,
  ): Promise<UcpAnswer>;
  /** A stream of the server: POST of one message in its envelope, then the chunks that come. */
  stream(
    path: string,
    body: Uint8Array,
    headers: Readonly<Record<string, string>>,
  ): AsyncIterable<Uint8Array>;
  /** A file: GET, with its status and its bytes. */
  get(
    path: string,
    headers: Readonly<Record<string, string>>,
  ): Promise<{ readonly status: number; readonly bytes: Uint8Array }>;
}

/** The tokens of a pairing: the one that pairs again, and the one of the session. */
export interface UcpSession {
  readonly token: string;
  readonly sessionToken: string;
}

/** The device behind the services of a C1. */
export interface UcpDevice {
  readonly id: string;
  /** Its kind, DQ003 for the C1. */
  readonly code: string;
  readonly name: string;
  readonly serial: string;
}

/** The last scan of the C1: its JPEG, and its size and resolution where the C1 says them. */
export interface C1Scan {
  readonly bytes: Uint8Array;
  readonly width: number | null;
  readonly height: number | null;
  readonly dpi: number | null;
}

/** What the C1 says it does: its mode, what it does in it, and whether a mat is loaded. */
export interface C1Status {
  readonly mode: string;
  readonly subMode: string;
  /** Whether a mat is loaded; null where the C1 doesn't say. */
  readonly loaded: boolean | null;
}

/** The last result of the C1's scanner: the id of its scan, whether it failed, and all it said. */
export interface C1Result {
  readonly ref: string | null;
  readonly failed: boolean;
  readonly answer: Record<string, unknown>;
}

/** The state of a pairing that waits for the button of the C1. */
const WAITING = "AUTH_STATE_WAITING_BUTTON_CONFIRM";

/** The flag of the envelope that ends a stream of Connect. */
const END = 2;

/** A message of a stream of Connect: one byte of flags, four of its length, then its JSON. */
export function envelope(json: Json, flags = 0): Uint8Array {
  const body = new TextEncoder().encode(JSON.stringify(json));
  const framed = new Uint8Array(5 + body.length);
  framed[0] = flags;
  new DataView(framed.buffer).setUint32(1, body.length);
  framed.set(body, 5);
  return framed;
}

/** The messages of a stream of Connect as its chunks come, each with whether it ends the stream. */
export async function* envelopes(
  chunks: AsyncIterable<Uint8Array>,
): AsyncGenerator<{ readonly end: boolean; readonly json: unknown }> {
  let buffered = new Uint8Array();
  for await (const chunk of chunks) {
    const joined = new Uint8Array(buffered.length + chunk.length);
    joined.set(buffered);
    joined.set(chunk, buffered.length);
    buffered = joined;
    while (buffered.length >= 5) {
      const length = new DataView(
        buffered.buffer,
        buffered.byteOffset,
      ).getUint32(1);
      if (buffered.length < 5 + length) {
        break;
      }
      const text = new TextDecoder().decode(buffered.subarray(5, 5 + length));
      const end = ((buffered[0] as number) & END) !== 0;
      buffered = buffered.slice(5 + length);
      let json: unknown = null;
      try {
        json = JSON.parse(text);
      } catch {
        // A message that isn't JSON says nothing that the pairing reads.
      }
      yield { end, json };
    }
  }
}

/**
 * The chunks of an answer of the C1 as they come. Where the connection breaks before
 * the last of them, Node says only "aborted": the error then says that it closed, or
 * that the time was over where `late` tells so.
 */
export async function* received(
  chunks: AsyncIterable<Uint8Array>,
  late: () => LaserError | null,
): AsyncGenerator<Uint8Array> {
  try {
    yield* chunks;
  } catch (error) {
    throw (
      late() ??
      new LaserError(
        "closed",
        `The connection to the C1 closed before its answer was whole: ${(error as Error).message}.`,
      )
    );
  }
}

/** The first value that `pick` finds in the answer or in what it nests, as xTool Studio looks. */
export function nested<T>(
  root: unknown,
  pick: (json: Json) => T | undefined,
): T | undefined {
  const queue: unknown[] = [root];
  const seen = new Set<unknown>();
  while (queue.length > 0) {
    const json = queue.shift();
    if (!isJson(json) || seen.has(json)) {
      continue;
    }
    seen.add(json);
    const found = pick(json);
    if (found !== undefined) {
      return found;
    }
    for (const key of ["result", "value", "payload", "data", "content"]) {
      queue.push(json[key]);
    }
  }
  return undefined;
}

/** The first of the keys whose value is a text that isn't empty. */
const textOf =
  (keys: readonly string[]) =>
  (json: Json): string | undefined => {
    for (const key of keys) {
      const value = json[key];
      if (typeof value === "string" && value.trim() !== "") {
        return value;
      }
    }
    return undefined;
  };

/** The first of the keys whose value is a positive number. */
const numberOf =
  (keys: readonly string[]) =>
  (json: Json): number | undefined => {
    for (const key of keys) {
      const value = Number(json[key]);
      if (json[key] !== undefined && Number.isFinite(value) && value > 0) {
        return value;
      }
    }
    return undefined;
  };

const ARTIFACT = textOf([
  "artifact_uri",
  "artifactUri",
  "ref",
  "artifact_ref",
  "artifactRef",
  "result_ref",
  "resultRef",
]);
const WIDTH = numberOf(["width", "image_width", "imageWidth"]);
const HEIGHT = numberOf(["height", "image_height", "imageHeight"]);
const DPI = numberOf(["dpi", "scan_dpi", "scanDpi"]);

/** Why the C1 refused, as its error of Connect says. */
function why(body: unknown): string | null {
  const error = isJson(body) && isJson(body.error) ? body.error : body;
  if (!isJson(error)) {
    return null;
  }
  const said = error.message ?? error.code;
  return typeof said === "string" && said !== "" ? said : null;
}

/** A client of the Connect services of one C1. */
export class UcpClient {
  readonly #transport: UcpTransport;

  constructor(transport: UcpTransport) {
    this.#transport = transport;
  }

  /**
   * Pairs with the C1, with the token of an earlier pairing where there is one; where
   * the C1 asks for its button, `button` says so to the user, and the stream of the
   * pairing waits for the press.
   */
  async pair(token: string | null, button: () => void): Promise<UcpSession> {
    const answer = await this.#transport.post(
      UCP_PATHS.pair,
      { ...(token ? { token } : {}), client_info: CLIENT },
      {},
    );
    if (answer.status !== 200) {
      throw new LaserError(
        "pairing",
        `The C1 refused to pair: ${why(answer.body) ?? `HTTP ${answer.status}`}.`,
        answer.status,
      );
    }
    const said = isJson(answer.body) ? answer.body : {};
    if (said.authState !== WAITING) {
      return this.#paired(said, token);
    }
    button();
    const chunks = this.#transport.stream(
      UCP_PATHS.watchPairing,
      envelope({}),
      {
        "content-type": "application/connect+json",
        "connect-protocol-version": "1",
        "x-pair-client": CLIENT,
      },
    );
    let error: string | null = null;
    for await (const { end, json } of envelopes(chunks)) {
      if (end) {
        error = why(json);
        break;
      }
      // The stream says first that it waits for the button, then how the pairing ended.
      if (
        isJson(json) &&
        typeof json.authState === "string" &&
        json.authState !== WAITING
      ) {
        return this.#paired(json, token);
      }
    }
    throw new LaserError(
      "pairing",
      error
        ? `The C1 ended the pairing: ${error}.`
        : "The C1 ended the pairing without an answer.",
    );
  }

  /** The tokens of a pairing that the C1 allowed, or why it didn't. */
  #paired(said: Json, token: string | null): UcpSession {
    switch (said.authState) {
      case "AUTH_STATE_TOKEN_AUTHORIZED": {
        const sessionToken = said.sessionToken;
        if (typeof sessionToken !== "string" || sessionToken === "") {
          throw new LaserError("pairing", "The C1 paired without a session.");
        }
        return {
          token: typeof said.token === "string" ? said.token : (token ?? ""),
          sessionToken,
        };
      }
      case "AUTH_STATE_DENIED":
        throw new LaserError("pairing-blocked", "The C1 denied the pairing.");
      case "AUTH_STATE_TIMEOUT":
        throw new LaserError(
          "pairing-timeout",
          "Nobody pressed the button of the C1 in time.",
        );
      default:
        throw new LaserError(
          "pairing",
          `The C1 answered the pairing with ${String(said.authState)}.`,
        );
    }
  }

  /** A call with the session, or without one where the C1 allows it; its end asks to pair again. */
  async #call(
    session: UcpSession | null,
    path: string,
    body: Json,
  ): Promise<Json> {
    const answer = await this.#transport.post(path, body, {
      ...(session ? { authorization: `Bearer ${session.sessionToken}` } : {}),
      "connect-protocol-version": "1",
    });
    if (answer.status === 401 || answer.status === 403) {
      throw new LaserError(
        "pairing",
        "The session of the C1 ended: pair it again.",
        answer.status,
      );
    }
    if (answer.status !== 200) {
      throw new LaserError(
        "refused",
        `The C1 refused ${path}: ${why(answer.body) ?? `HTTP ${answer.status}`}.`,
        answer.status,
      );
    }
    return isJson(answer.body) ? answer.body : {};
  }

  /**
   * The device behind the services, the C1 itself: its id, kind, name and serial
   * number. The C1 names it without a session too, as it does to be found.
   */
  async device(session: UcpSession | null): Promise<UcpDevice> {
    const body = await this.#call(session, UCP_PATHS.devices, {
      limit: 10,
      offset: 0,
    });
    const devices = Array.isArray(body.devices) ? body.devices : [];
    for (const device of devices) {
      if (isJson(device) && typeof device.id === "string" && device.id) {
        const said = nested(device, (json) =>
          isJson(json.capability) && isJson(json.capability.device)
            ? json.capability.device
            : undefined,
        );
        const text = (value: unknown) =>
          typeof value === "string" ? value : "";
        return {
          id: device.id,
          code: text(said?.deviceCode),
          name: text(said?.deviceName) || text(device.name),
          serial: text(said?.sn),
        };
      }
    }
    throw new LaserError("transfer", "The C1 named no device.");
  }

  /** Calls an operation of a capability of the C1 and waits for its result. */
  async invoke(
    session: UcpSession,
    device: string,
    capability: string,
    operation: string,
    params: Json = {},
  ): Promise<Json> {
    const body = await this.#call(session, UCP_PATHS.invoke, {
      deviceId: device,
      capabilityId: capability,
      operation,
      params,
      sync: true,
      timeout: "10s",
    });
    const error = why(body.error);
    if (error) {
      throw new LaserError(
        "refused",
        `The C1 couldn't ${operation}: ${error}.`,
      );
    }
    return body;
  }

  /** What the C1 of an id does now, as its status says. */
  async status(session: UcpSession, device: string): Promise<C1Status> {
    const answer = await this.invoke(
      session,
      device,
      DEVICE_STATUS.capability,
      DEVICE_STATUS.operation,
    );
    // The status nests its fields, as { result: { mode, sub_mode, material_loaded } }.
    const said = nested(answer, (json) =>
      typeof json.mode === "string" ? json : undefined,
    );
    return {
      mode: String(said?.mode ?? ""),
      subMode: typeof said?.sub_mode === "string" ? said.sub_mode : "",
      loaded:
        typeof said?.material_loaded === "boolean"
          ? said.material_loaded
          : null,
    };
  }

  /** The last result of the scanner of the C1 of an id, which moves nothing. */
  async result(session: UcpSession, device: string): Promise<C1Result> {
    const answer = await this.invoke(
      session,
      device,
      LAST_SCAN.capability,
      LAST_SCAN.operation,
    );
    return {
      ref: nested(answer, ARTIFACT) ?? null,
      failed:
        nested(answer, (json) =>
          json.ok === false || json.cancelled === true ? true : undefined,
        ) ?? false,
      answer,
    };
  }

  /** Starts a new scan of the loaded mat of the C1 of an id, which the C1 then runs by itself. */
  async startScan(session: UcpSession, device: string): Promise<void> {
    await this.invoke(
      session,
      device,
      START_SCAN.capability,
      START_SCAN.operation,
    );
  }

  /** The last scan of the C1 of an id, as it keeps it: no new scan, and nothing moves. */
  async lastScan(session: UcpSession, device: string): Promise<C1Scan> {
    const { ref, answer } = await this.result(session, device);
    if (!ref) {
      throw new LaserError("no-scan", "The C1 has no scan yet.");
    }
    return this.scan(session, ref, answer);
  }

  /** The scan of an id, with the size and resolution that the result of the scanner says. */
  async scan(
    session: UcpSession,
    ref: string,
    answer: Record<string, unknown>,
  ): Promise<C1Scan> {
    const file = await this.#transport.get(
      `${UCP_PATHS.artifact}${encodeURIComponent(ref)}`,
      { authorization: `Bearer ${session.sessionToken}` },
    );
    if (file.status !== 200 || file.bytes.length === 0) {
      throw new LaserError(
        "transfer",
        `The C1 sent no scan: HTTP ${file.status}.`,
        file.status,
      );
    }
    return {
      bytes: file.bytes,
      width: nested(answer, WIDTH) ?? null,
      height: nested(answer, HEIGHT) ?? null,
      dpi: nested(answer, DPI) ?? null,
    };
  }

  /**
   * The calibration of the scanner that the C1 keeps, by resolution, or null where it
   * keeps none: in the storage of calibrations, or in that of its configuration, where
   * a C1 has no plan for the first, as xTool Studio asks them.
   */
  async calibration(session: UcpSession, device: string): Promise<unknown> {
    let answer: Json;
    try {
      answer = await this.invoke(
        session,
        device,
        CALIBRATION.capability,
        "Get",
        { key: CALIBRATION.key },
      );
    } catch (error) {
      if (!/no plan registered|capability not found/.test(String(error))) {
        throw error;
      }
      answer = await this.invoke(session, device, CALIBRATION.fallback, "Get", {
        key: CALIBRATION.key,
      });
    }
    return (
      nested(answer, (json) => (isJson(json.value) ? json.value : undefined)) ??
      null
    );
  }
}
