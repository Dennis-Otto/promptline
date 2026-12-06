import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CLIENT,
  envelope,
  envelopes,
  LAST_SCAN,
  nested,
  UCP_PATHS,
  type UcpAnswer,
  UcpClient,
  type UcpTransport,
} from "../src/main/c1/ucp.ts";
import { lastO1Scan, O1_CODE, O1_SCAN } from "../src/main/x1/o1.ts";
import {
  type Affine,
  C1_MAT,
  c1Affine,
  inverted,
  scanTransform,
} from "../src/shared/camera/scan.ts";

type Answer = UcpAnswer | ((body: unknown) => UcpAnswer);

/** A fake C1, which answers each service as the test says and records the calls. */
function fakeC1(
  answers: Record<string, Answer>,
  stream: readonly Uint8Array[] = [],
  file: { status: number; bytes: Uint8Array } = {
    status: 200,
    bytes: new Uint8Array([0xff, 0xd8, 0xff]),
  },
) {
  const calls: [string, unknown, Readonly<Record<string, string>>][] = [];
  const transport: UcpTransport = {
    post: async (path, body, headers) => {
      calls.push([path, body, headers]);
      const given = answers[path];
      return typeof given === "function"
        ? given(body)
        : (given ?? { status: 404, body: { code: "not_found" } });
    },
    stream: async function* (path, body, headers) {
      calls.push([path, body, headers]);
      for (const chunk of stream) {
        yield chunk;
      }
    },
    get: async (path, headers) => {
      calls.push([path, null, headers]);
      return file;
    },
  };
  return { calls, client: new UcpClient(transport) };
}

const ok = (body: unknown): UcpAnswer => ({ status: 200, body });
const AUTHORIZED = {
  authState: "AUTH_STATE_TOKEN_AUTHORIZED",
  token: "pair-1",
  sessionToken: "session-1",
};
const SESSION = { token: "pair-1", sessionToken: "session-1" };
const DEVICES = ok({ devices: [{ id: "c1-device" }] });
const LAST = (result: unknown) =>
  ({
    [UCP_PATHS.devices]: DEVICES,
    [UCP_PATHS.invoke]: ok({ state: "done", result }),
  }) as Record<string, Answer>;

/** The chunks of a stream, its messages split across them. */
function chunked(...messages: Uint8Array[]): Uint8Array[] {
  const all = new Uint8Array(messages.reduce((sum, m) => sum + m.length, 0));
  let at = 0;
  for (const message of messages) {
    all.set(message, at);
    at += message.length;
  }
  return [all.subarray(0, 3), all.subarray(3, 9), all.subarray(9)];
}

async function* chunksOf(chunks: readonly Uint8Array[]) {
  for (const chunk of chunks) {
    yield chunk;
  }
}

describe("the messages of a stream of Connect", () => {
  it("frame JSON and read it back across chunks, with its end and what isn't JSON", async () => {
    const first = envelope({ authState: "WAIT" });
    assert.equal(first[0], 0);
    assert.equal(new DataView(first.buffer).getUint32(1), first.length - 5);
    const broken = new Uint8Array([0, 0, 0, 0, 2, 123, 120]);
    const read = [];
    for await (const message of envelopes(
      chunksOf(chunked(first, broken, envelope({ error: {} }, 2))),
    )) {
      read.push(message);
    }
    assert.deepEqual(read, [
      { end: false, json: { authState: "WAIT" } },
      { end: false, json: null },
      { end: true, json: { error: {} } },
    ]);
  });

  it("find what an answer nests, as deep as it goes, once each", () => {
    const answer: Record<string, unknown> = {
      value: "text",
      result: { payload: { ref: "artifact:1" } },
    };
    answer.data = answer;
    assert.equal(
      nested(answer, (json) =>
        typeof json.ref === "string" ? json.ref : undefined,
      ),
      "artifact:1",
    );
    assert.equal(
      nested(answer, () => undefined),
      undefined,
    );
  });
});

describe("the pairing of a C1", () => {
  it("pairs again by the token of an earlier pairing, without its button", async () => {
    const { calls, client } = fakeC1({ [UCP_PATHS.pair]: ok(AUTHORIZED) });
    let pressed = 0;
    assert.deepEqual(
      await client.pair("pair-0", () => {
        pressed += 1;
      }),
      SESSION,
    );
    assert.equal(pressed, 0);
    assert.deepEqual(calls[0], [
      UCP_PATHS.pair,
      { token: "pair-0", client_info: CLIENT },
      {},
    ]);
    // Where the C1 sends no new token, the old one stays.
    const kept = fakeC1({
      [UCP_PATHS.pair]: ok({ ...AUTHORIZED, token: undefined }),
    });
    assert.deepEqual(await kept.client.pair("pair-0", () => {}), {
      token: "pair-0",
      sessionToken: "session-1",
    });
    assert.deepEqual(await kept.client.pair(null, () => {}), {
      token: "",
      sessionToken: "session-1",
    });
    assert.deepEqual(kept.calls[1]?.[1], { client_info: CLIENT });
  });

  it("asks for the button, then waits for it on the stream of the pairing", async () => {
    const { calls, client } = fakeC1(
      {
        [UCP_PATHS.pair]: ok({
          authState: "AUTH_STATE_WAITING_BUTTON_CONFIRM",
        }),
      },
      chunked(
        envelope({ note: "waiting" }),
        new Uint8Array([0, 0, 0, 0, 1, 33]),
        envelope(AUTHORIZED),
      ),
    );
    let pressed = 0;
    assert.deepEqual(
      await client.pair(null, () => {
        pressed += 1;
      }),
      SESSION,
    );
    assert.equal(pressed, 1);
    assert.equal(calls[1]?.[0], UCP_PATHS.watchPairing);
    assert.deepEqual(calls[1]?.[1], envelope({}));
    assert.deepEqual(calls[1]?.[2], {
      "content-type": "application/connect+json",
      "connect-protocol-version": "1",
      "x-pair-client": CLIENT,
    });
  });

  it("says why the C1 didn't pair", async () => {
    const waiting = {
      [UCP_PATHS.pair]: ok({ authState: "AUTH_STATE_WAITING_BUTTON_CONFIRM" }),
    };
    const pairing = (
      answers: Record<string, Answer>,
      stream: Uint8Array[] = [],
    ) => fakeC1(answers, stream).client.pair(null, () => {});
    await assert.rejects(
      pairing(waiting, [envelope({ authState: "AUTH_STATE_TIMEOUT" })]),
      { problem: "pairing-timeout" },
    );
    await assert.rejects(
      pairing({ [UCP_PATHS.pair]: ok({ authState: "AUTH_STATE_DENIED" }) }),
      { problem: "pairing-blocked" },
    );
    await assert.rejects(
      pairing({ [UCP_PATHS.pair]: ok({ authState: "AUTH_STATE_ODD" }) }),
      /answered the pairing with AUTH_STATE_ODD/,
    );
    await assert.rejects(
      pairing({ [UCP_PATHS.pair]: ok(null) }),
      /answered the pairing with undefined/,
    );
    await assert.rejects(
      pairing({
        [UCP_PATHS.pair]: ok({ ...AUTHORIZED, sessionToken: "" }),
      }),
      /paired without a session/,
    );
    await assert.rejects(
      pairing({ [UCP_PATHS.pair]: ok({ ...AUTHORIZED, sessionToken: 5 }) }),
      /paired without a session/,
    );
    await assert.rejects(
      pairing({
        [UCP_PATHS.pair]: {
          status: 500,
          body: { code: "internal", message: "busy" },
        },
      }),
      {
        problem: "pairing",
        code: 500,
        message: "The C1 refused to pair: busy.",
      },
    );
    await assert.rejects(
      pairing({ [UCP_PATHS.pair]: { status: 503, body: null } }),
      /refused to pair: HTTP 503/,
    );
    await assert.rejects(
      pairing(waiting, [
        envelope({ error: { code: "unavailable", message: "lid open" } }, 2),
      ]),
      /ended the pairing: lid open/,
    );
    await assert.rejects(
      pairing(waiting, [envelope({}, 2)]),
      /ended the pairing without an answer/,
    );
    await assert.rejects(
      pairing(waiting),
      /ended the pairing without an answer/,
    );
  });
});

describe("the last scan of a C1", () => {
  it("reads the scan that the C1 keeps, with its size, and starts no new one", async () => {
    const answer: Record<string, unknown> = {
      value: {
        artifactUri: "artifact:scan 1",
        width: "wide",
        image_width: "3600",
        image_height: 3600,
        dpi: 0,
        scan_dpi: 300,
      },
    };
    const { calls, client } = fakeC1(LAST(answer));
    assert.deepEqual(await client.lastScan(SESSION), {
      bytes: new Uint8Array([0xff, 0xd8, 0xff]),
      width: 3600,
      height: 3600,
      dpi: 300,
    });
    const bearer = {
      authorization: "Bearer session-1",
      "connect-protocol-version": "1",
    };
    assert.deepEqual(calls[0], [
      UCP_PATHS.devices,
      { limit: 10, offset: 0 },
      bearer,
    ]);
    assert.deepEqual(calls[1], [
      UCP_PATHS.invoke,
      {
        deviceId: "c1-device",
        capabilityId: LAST_SCAN.capability,
        operation: LAST_SCAN.operation,
        params: {},
        sync: true,
        timeout: "10s",
      },
      bearer,
    ]);
    assert.deepEqual(calls[2], [
      "/orch/v1/artifacts/artifact%3Ascan%201",
      null,
      { authorization: "Bearer session-1" },
    ]);
    assert.equal(calls.length, 3);
    // Without a size, the scan has none.
    const bare = fakeC1(LAST({ ref: "  ", artifact_ref: "fs://a.jpg" }));
    assert.deepEqual(await bare.client.lastScan(SESSION), {
      bytes: new Uint8Array([0xff, 0xd8, 0xff]),
      width: null,
      height: null,
      dpi: null,
    });
  });

  it("calls a capability with its parameters, and says where it fails", async () => {
    const { calls, client } = fakeC1({
      [UCP_PATHS.invoke]: ok({ result: { closed: true } }),
    });
    assert.deepEqual(
      await client.invoke(SESSION, "d", "/dev/sensor/lid/main@1", "GetState", {
        at: 1,
      }),
      { result: { closed: true } },
    );
    const sent = calls[0]?.[1] as { params: unknown } | undefined;
    assert.deepEqual(sent?.params, { at: 1 });
    await assert.rejects(
      fakeC1({
        [UCP_PATHS.invoke]: ok({ error: { code: "failed_precondition" } }),
      }).client.invoke(SESSION, "d", "c", "Scan"),
      {
        problem: "refused",
        message: "The C1 couldn't Scan: failed_precondition.",
      },
    );
    // An error without words is no error.
    assert.deepEqual(
      await fakeC1({
        [UCP_PATHS.invoke]: ok({ error: { code: 3, message: "" } }),
      }).client.invoke(SESSION, "d", "c", "Get"),
      { error: { code: 3, message: "" } },
    );
    assert.deepEqual(
      await fakeC1({
        [UCP_PATHS.invoke]: ok({ error: { code: 7 } }),
      }).client.invoke(SESSION, "d", "c", "Get"),
      { error: { code: 7 } },
    );
  });

  it("says why there is no scan", async () => {
    const scan = (
      answers: Record<string, Answer>,
      file?: { status: number; bytes: Uint8Array },
    ) => fakeC1(answers, [], file).client.lastScan(SESSION);
    await assert.rejects(scan(LAST({ value: "none" })), /has no scan yet/);
    await assert.rejects(
      scan(LAST({ ref: "a" }), { status: 404, bytes: new Uint8Array() }),
      {
        problem: "transfer",
        code: 404,
        message: "The C1 sent no scan: HTTP 404.",
      },
    );
    await assert.rejects(
      scan(LAST({ ref: "a" }), { status: 200, bytes: new Uint8Array() }),
      /sent no scan: HTTP 200/,
    );
    await assert.rejects(
      scan({ [UCP_PATHS.devices]: ok({ devices: "c1" }) }),
      /named no device/,
    );
    await assert.rejects(
      scan({
        [UCP_PATHS.devices]: ok({
          devices: [null, { id: 5 }, { id: "" }],
        }),
      }),
      /named no device/,
    );
    await assert.rejects(
      scan({ [UCP_PATHS.devices]: ok("text") }),
      /named no device/,
    );
    await assert.rejects(
      scan({ [UCP_PATHS.devices]: { status: 403, body: null } }),
      {
        problem: "pairing",
        code: 403,
        message: "The session of the C1 ended: pair it again.",
      },
    );
    await assert.rejects(
      scan({ [UCP_PATHS.devices]: { status: 401, body: null } }),
      /session of the C1 ended/,
    );
    await assert.rejects(
      scan({
        [UCP_PATHS.devices]: { status: 500, body: { code: "internal" } },
      }),
      {
        problem: "refused",
        code: 500,
        message: `The C1 refused ${UCP_PATHS.devices}: internal.`,
      },
    );
    await assert.rejects(
      scan({}),
      /refused \/ucp\.v1\.DeviceService\/ListDevices: not_found/,
    );
    await assert.rejects(
      scan({ [UCP_PATHS.devices]: { status: 502, body: null } }),
      /: HTTP 502\./,
    );
  });
});

describe("the last scan of an O1", () => {
  it("is the file that the O1 keeps, which moves nothing", async () => {
    const asked: [number, string][] = [];
    const bytes = new Uint8Array([1, 2]);
    assert.equal(
      await lastO1Scan({
        download: async (type, name) => {
          asked.push([type, name]);
          return bytes;
        },
      }),
      bytes,
    );
    assert.deepEqual(asked, [[3, O1_SCAN]]);
    assert.equal(O1_CODE, "DT002");
  });
});

describe("a scan of the C1 on the mat", () => {
  // About 600 dpi, the X axis mirrored, as the calibration of a C1 looks.
  const AFFINE: Affine = [
    [-23.6, 0.01, 7200],
    [0.01, 23.4, -1350],
  ];
  const apply = (m: Affine, [x, y]: [number, number]) => [
    m[0][0] * x + m[0][1] * y + m[0][2],
    m[1][0] * x + m[1][1] * y + m[1][2],
  ];

  it("inverts the matrix of the calibration, and draws the raw scan on the mat", () => {
    const back = inverted(AFFINE);
    assert.ok(back);
    const [x, y] = apply(back, apply(AFFINE, [100, 200]) as [number, number]);
    assert.ok(Math.abs((x as number) - 100) < 1e-9);
    assert.ok(Math.abs((y as number) - 200) < 1e-9);
    const svg = scanTransform(AFFINE);
    assert.ok(svg);
    const [a, b, c, d, e, f] = svg;
    // matrix(a b c d e f) takes a pixel of the scan to its place in mm.
    const pixel = apply(AFFINE, [C1_MAT.width, C1_MAT.height]) as [
      number,
      number,
    ];
    assert.ok(Math.abs(a * pixel[0] + c * pixel[1] + e - 304.8) < 1e-9);
    assert.ok(Math.abs(b * pixel[0] + d * pixel[1] + f - 304.8) < 1e-9);
    const flat: Affine = [
      [1, 2, 0],
      [2, 4, 0],
    ];
    assert.equal(inverted(flat), null);
    assert.equal(scanTransform(flat), null);
    assert.equal(
      inverted([
        [Number.NaN, 0, 0],
        [0, 1, 0],
      ]),
      null,
    );
  });

  it("reads the matrix from the calibration that the C1 keeps, or none", () => {
    const calibration = {
      "600": { affine_matrix: [...AFFINE, [0, 0, 1]], dpi: 600 },
    };
    assert.deepEqual(c1Affine(calibration), AFFINE);
    assert.equal(c1Affine(calibration, "300"), null);
    for (const odd of [
      null,
      "text",
      { "600": null },
      { "600": { affine_matrix: [[1, 0, 0]] } },
      { "600": { affine_matrix: "rows" } },
      { "600": { affine_matrix: ["row", [0, 1, 0]] } },
      {
        "600": {
          affine_matrix: [
            [1, 0],
            [0, 1, 0],
          ],
        },
      },
      {
        "600": {
          affine_matrix: [
            [1, 0, 0],
            [0, "1", 0],
          ],
        },
      },
    ]) {
      assert.equal(c1Affine(odd), null);
    }
  });
});
