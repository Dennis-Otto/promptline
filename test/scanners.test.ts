import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CALIBRATION,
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
  C1_LONG_MAT,
  C1_MAT,
  c1Affine,
  columnGains,
  MAT_CORNER,
  MAT_FROM_SQUARE,
  MAT_GRID,
  matColour,
  matLength,
  matOrigin,
  matScan,
  withoutMat,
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
        // The stream says first that it waits, as a C1 does.
        envelope({ authState: "AUTH_STATE_WAITING_BUTTON_CONFIRM" }),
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
    assert.deepEqual(await client.lastScan(SESSION, "c1-device"), {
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
    assert.deepEqual(calls[1], [
      "/orch/v1/artifacts/artifact%3Ascan%201",
      null,
      { authorization: "Bearer session-1" },
    ]);
    assert.equal(calls.length, 2);
    // Without a size, the scan has none.
    const bare = fakeC1(LAST({ ref: "  ", artifact_ref: "fs://a.jpg" }));
    assert.deepEqual(await bare.client.lastScan(SESSION, "c1-device"), {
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
    ) => fakeC1(answers, [], file).client.lastScan(SESSION, "c1-device");
    await assert.rejects(scan(LAST({ value: "none" })), {
      problem: "no-scan",
      message: "The C1 has no scan yet.",
    });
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
  });

  it("names the device behind its services, with a session or without", async () => {
    const named = fakeC1({
      [UCP_PATHS.devices]: ok({
        devices: [
          {
            id: "d1",
            name: "Shop C1",
            capability: {
              device: { deviceCode: "DQ003", deviceName: "xTool C1", sn: "S1" },
            },
          },
        ],
      }),
    });
    assert.deepEqual(await named.client.device(null), {
      id: "d1",
      code: "DQ003",
      name: "xTool C1",
      serial: "S1",
    });
    // Without a session, it asks without the bearer, as the C1 allows.
    assert.deepEqual(named.calls[0]?.[2], { "connect-protocol-version": "1" });
    const bare = fakeC1({
      [UCP_PATHS.devices]: ok({ devices: [{ id: "d2", name: "C1" }] }),
    });
    assert.deepEqual(await bare.client.device(SESSION), {
      id: "d2",
      code: "",
      name: "C1",
      serial: "",
    });
    assert.deepEqual(
      await fakeC1({ [UCP_PATHS.devices]: DEVICES }).client.device(SESSION),
      { id: "c1-device", code: "", name: "", serial: "" },
    );
    const scan = (answers: Record<string, Answer>) =>
      fakeC1(answers).client.device(SESSION);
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

describe("the calibration of a C1", () => {
  const VALUE = {
    "600": {
      affine_matrix: [
        [1, 0, 0],
        [0, 1, 0],
      ],
    },
  };

  it("is read from the storage of calibrations, or of the configuration where that has no plan", async () => {
    const stored = fakeC1({
      [UCP_PATHS.invoke]: ok({ result: { updated_at: 1, value: VALUE } }),
    });
    assert.deepEqual(await stored.client.calibration(SESSION, "d"), VALUE);
    assert.deepEqual(stored.calls[0]?.[1], {
      deviceId: "d",
      capabilityId: CALIBRATION.capability,
      operation: "Get",
      params: { key: "alignment" },
      sync: true,
      timeout: "10s",
    });
    // A C1 that keeps it in its configuration, as the one tested did.
    const asked: string[] = [];
    const fallback = fakeC1({
      [UCP_PATHS.invoke]: (body) => {
        const capability = (body as { capabilityId: string }).capabilityId;
        asked.push(capability);
        return capability === CALIBRATION.capability
          ? {
              status: 400,
              body: {
                code: "invalid_argument",
                message: "no plan registered for operation",
              },
            }
          : ok({ result: { value: VALUE } });
      },
    });
    assert.deepEqual(await fallback.client.calibration(SESSION, "d"), VALUE);
    assert.deepEqual(asked, [CALIBRATION.capability, CALIBRATION.fallback]);
    // None kept.
    assert.equal(
      await fakeC1({
        [UCP_PATHS.invoke]: ok({ result: { value: null } }),
      }).client.calibration(SESSION, "d"),
      null,
    );
    // Another refusal is said as it is.
    await assert.rejects(
      fakeC1({
        [UCP_PATHS.invoke]: { status: 500, body: { message: "busy" } },
      }).client.calibration(SESSION, "d"),
      /refused \/ucp\.v1\.OrchestratorService\/InvokeSync: busy/,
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
  // The calibration of a C1 as it keeps it: 600 dpi, its X mirrored.
  const AFFINE: Affine = [
    [-23.576, -0.0087, 8801.43],
    [0.009, 23.381, -1351.33],
  ];
  const CALIBRATION_600 = {
    "600": {
      affine_matrix: [...AFFINE, [0, 0, 1]],
      dpi: 600,
      top_right_square_print_coord: [64.57, 79.08],
    },
  };

  /** A raw scan of a size, each pixel as `paint` gives it. */
  function rawScan(
    width: number,
    height: number,
    paint: (x: number, y: number) => [number, number, number],
  ) {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const [r, g, b] = paint(x, y);
        data.set([r, g, b, 255], (y * width + x) * 4);
      }
    }
    return { data, width, height };
  }

  it("reads the matrix from the calibration that the C1 keeps, or none", () => {
    assert.deepEqual(c1Affine(CALIBRATION_600), AFFINE);
    assert.equal(c1Affine(CALIBRATION_600, "300"), null);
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

  it("finds the mat's corner beside the square of the calibration, and its length", () => {
    const [x, y] = matOrigin(CALIBRATION_600);
    assert.ok(Math.abs(x - (64.57 + MAT_FROM_SQUARE[0])) < 1e-9);
    assert.ok(Math.abs(y - (79.08 + MAT_FROM_SQUARE[1])) < 1e-9);
    assert.deepEqual(matOrigin({ "600": { affine_matrix: [] } }), MAT_CORNER);
    assert.deepEqual(matOrigin(null), MAT_CORNER);
    // 3993 pixels at 300 dpi are a mat of 12 inches; twice as many, one of 24.
    assert.equal(matLength({ height: 3993 }, 300), C1_MAT.height);
    assert.equal(matLength({ height: 7600 }, 300), C1_LONG_MAT);
  });

  it("evens out the stripes of the sensor's columns, but not the lines of the mat", () => {
    // Every third column sees a tenth darker; one column is a bright line.
    const raw = rawScan(30, 6, (x) => {
      const grey = x === 15 ? 250 : x % 3 === 0 ? 135 : 150;
      return [grey, grey, grey];
    });
    const gains = columnGains(raw);
    assert.ok(Math.abs((gains[3] as number) * 135 - 145) < 3);
    assert.ok(Math.abs((gains[4] as number) * 150 - 145) < 3);
    // The line is no stripe: it stays as it is.
    assert.equal(gains[15], 1);
  });

  it("tells the bare mat by its colour beside its grid, and leaves it out", () => {
    // A mat of 100 × 60 mm at 2 pixels per mm: lavender with a white line each inch,
    // and a card over its left 40 mm, which hides the lines there.
    const scale = 2;
    const line = (t: number) =>
      t > 1 && Math.abs(t - Math.round(t / MAT_GRID) * MAT_GRID) < 0.3;
    const mat = rawScan(200, 120, (x, y) => {
      const [mx, my] = [(x + 0.5) / scale, (y + 0.5) / scale];
      return mx < 40
        ? [220, 215, 195]
        : line(mx) || line(my)
          ? [200, 200, 215]
          : [140, 140, 170];
    });
    const colour = matColour(mat, scale);
    assert.deepEqual(colour, [140, 140, 170]);
    const bare = withoutMat(mat, colour as [number, number, number]);
    const alpha = (x: number, y: number) => bare.data[(y * 200 + x) * 4 + 3];
    assert.equal(alpha(150, 10), 0);
    assert.equal(alpha(20, 10), 255);
    // The lines of the grid aren't the mat, but too thin to be material.
    assert.equal(alpha(101, 10), 255);
    assert.equal(mat.data[(10 * 200 + 150) * 4 + 3], 255);
    // A sheet over all of the mat hides its grid: no colour of the mat.
    assert.equal(
      matColour(
        rawScan(200, 120, () => [220, 215, 195]),
        scale,
      ),
      null,
    );
    // Lines at the far edges have no mat beyond them to tell it by.
    const edge = rawScan(52, 52, (x, y) =>
      x === 51 || y === 51 ? [200, 200, 215] : [140, 140, 170],
    );
    assert.equal(matColour(edge, scale), null);
  });

  it("draws the raw scan straight onto the mat in mm, mirrored back, clear beyond it", () => {
    // A raw scan at 300 dpi whose left half is dark: mirrored, that is the mat's right.
    const raw = rawScan(3888, 3993, (x) =>
      x < 1944 ? [20, 20, 20] : [200, 200, 200],
    );
    const image = matScan(
      raw,
      AFFINE,
      0.5,
      matOrigin(CALIBRATION_600),
      C1_MAT,
      1,
      new Float32Array(raw.width).fill(1),
    );
    assert.deepEqual([image.width, image.height], [305, 305]);
    const at = (x: number, y: number) => image.data[(y * image.width + x) * 4];
    assert.equal(at(10, 150), 200);
    assert.equal(at(290, 150), 20);
    // A corner beyond the raw scan stays clear, as no photo shows it.
    const off = matScan(
      raw,
      AFFINE,
      0.5,
      [-500, -500],
      { width: 2, height: 2 },
      1,
    );
    assert.deepEqual([...off.data.slice(0, 4)], [0, 0, 0, 0]);
    assert.equal(image.data[3], 255);
    // A raw scan of one pixel is that pixel, at its last row and column.
    const tiny = rawScan(1, 1, () => [90, 90, 90]);
    const edge = matScan(
      tiny,
      [
        [1, 0, 0],
        [0, 1, 0],
      ],
      1,
      [0.45, 0.45],
      { width: 0.1, height: 0.1 },
      10,
    );
    assert.equal(edge.data[0], 90);
  });
});
