import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  Cutter,
  type CutterRecord,
  type UcpLink,
  xtoolHost,
} from "../src/main/c1/cutter.ts";
import { cutterHandlers } from "../src/main/c1/ipc.ts";
import {
  C1_CODE,
  findC1s,
  foundC1s,
  serviceTexts,
  UCP_SERVICE,
  ucpQuestion,
} from "../src/main/c1/mdns.ts";
import {
  CALIBRATION,
  LAST_SCAN,
  received,
  UCP_PATHS,
  type UcpAnswer,
  type UcpTransport,
} from "../src/main/c1/ucp.ts";
import { GROUPS, type Udp } from "../src/main/x1/discovery.ts";
import type { LaserIpc } from "../src/main/x1/ipc.ts";
import { LaserError } from "../src/main/x1/link.ts";
import type { Rgba } from "../src/shared/camera/lens.ts";
import { MAT_SCALE } from "../src/shared/camera/scan.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";

const encoder = new TextEncoder();

/** A name of DNS in its labels. */
const nameOf = (name: string): number[] => [
  ...name
    .split(".")
    .flatMap((label) => [label.length, ...encoder.encode(label)]),
  0,
];

/** A record of DNS: its name, type, the class of the internet, a time and its data. */
const recordOf = (name: number[], type: number, data: number[]): number[] => [
  ...name,
  type >> 8,
  type & 0xff,
  0x80,
  1,
  0,
  0,
  0,
  120,
  data.length >> 8,
  data.length & 0xff,
  ...data,
];

/** The data of a record of text. */
const textOf = (...entries: string[]): number[] =>
  entries.flatMap((entry) => {
    const bytes = encoder.encode(entry);
    return [bytes.length, ...bytes];
  });

/**
 * An answer of mDNS, its questions repeated, its records all answers, or as many as
 * `sections` says answers, of authorities and additional.
 */
function answerOf(
  questions: number[][],
  records: number[][],
  flags = 0x84,
  sections: readonly [number, number, number] = [records.length, 0, 0],
): Uint8Array {
  return new Uint8Array([
    0,
    0,
    flags,
    0,
    0,
    questions.length,
    ...sections.flatMap((count) => [0, count]),
    ...questions.flat(),
    ...records.flat(),
  ]);
}

const SERVICE = nameOf(`c1-wlan0.${UCP_SERVICE}`);
const C1_TEXTS = textOf(
  "deviceName=xTool C1",
  "deviceCode=DQ003",
  "deviceSN=SERIAL1",
  "ip=192.168.1.30",
  "port=23333",
  "nothing",
  "=empty",
);
/** The answer of a C1 as one sent it: a pointer to its service, then its text and address. */
const C1_ANSWER = answerOf(
  [],
  [
    recordOf(nameOf(UCP_SERVICE), 12, SERVICE),
    recordOf(SERVICE, 33, [0, 0, 0, 0, 0x5b, 0x25, ...nameOf("c1.local")]),
    // Its text under a pointer to the name of its service.
    recordOf([0xc0, 12 + nameOf(UCP_SERVICE).length + 10], 16, C1_TEXTS),
    recordOf(nameOf("c1.local"), 1, [192, 168, 1, 30]),
  ],
);

describe("finding a C1 by mDNS", () => {
  it("asks for the services of Connect, the answer straight back", () => {
    const question = ucpQuestion();
    // One question, the name of the service, its pointer type, the internet with QU.
    // It holds no records.
    assert.deepEqual(
      [...question.subarray(0, 12)],
      [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0],
    );
    assert.deepEqual([...question.subarray(12, -4)], nameOf(UCP_SERVICE));
    assert.deepEqual([...question.subarray(-4)], [0, 12, 0x80, 1]);
  });

  it("reads the C1 from the text of its service", () => {
    assert.deepEqual(foundC1s(C1_ANSWER, "10.0.0.9"), [
      {
        ip: "192.168.1.30",
        name: "xTool C1",
        serial: "SERIAL1",
        firmware: "",
        code: C1_CODE,
      },
    ]);
    // Its text along with the answer, as the standard has it, or among the authorities.
    const pointer = recordOf(nameOf(UCP_SERVICE), 12, SERVICE);
    const text = recordOf(SERVICE, 16, C1_TEXTS);
    for (const sections of [
      [1, 0, 1],
      [1, 1, 0],
    ] as const) {
      assert.equal(
        foundC1s(answerOf([], [pointer, text], 0x84, sections), "10.0.0.9")[0]
          ?.serial,
        "SERIAL1",
      );
    }
    // Without its address, name or serial number: where it came from, a name, sn.
    const bare = answerOf(
      [nameOf(UCP_SERVICE).concat([0, 12, 0, 1])],
      [recordOf(SERVICE, 16, textOf("deviceCode=DQ003", "sn=S2"))],
    );
    assert.deepEqual(foundC1s(bare, "10.0.0.9"), [
      {
        ip: "10.0.0.9",
        name: "xTool C1",
        serial: "S2",
        firmware: "",
        code: C1_CODE,
      },
    ]);
    const nameless = answerOf(
      [],
      [recordOf(SERVICE, 16, textOf("deviceCode=DQ003"))],
    );
    assert.equal(foundC1s(nameless, "10.0.0.9")[0]?.serial, "");
    // Another device of Connect, a question, and what isn't one.
    assert.deepEqual(
      foundC1s(
        answerOf([], [recordOf(SERVICE, 16, textOf("deviceCode=MX001"))]),
        "10.0.0.9",
      ),
      [],
    );
    assert.deepEqual(serviceTexts(ucpQuestion()), []);
    assert.deepEqual(serviceTexts(new Uint8Array(5)), []);
  });

  it("stops where an answer runs out", () => {
    // A question whose name never ends.
    assert.deepEqual(serviceTexts(answerOf([[5, 97, 98]], [[]])), []);
    // A pointer cut in half, and a record cut short.
    assert.deepEqual(serviceTexts(answerOf([], [[0xc0]])), []);
    assert.deepEqual(serviceTexts(answerOf([], [[...SERVICE, 0, 16]])), []);
    // A text whose last entry runs past its end is read as far as it goes.
    assert.deepEqual(
      serviceTexts(answerOf([], [recordOf(SERVICE, 16, [9, 97, 61, 98])])),
      [{ a: "b" }],
    );
  });

  it("asks each group, and hears each C1 once", async () => {
    const sent: [number, string][] = [];
    let heard: ((bytes: Uint8Array, from: string) => void) | null = null;
    let closed = false;
    const udp: Udp = {
      send: (_bytes, port, address) => {
        sent.push([port, address]);
        heard?.(C1_ANSWER, address);
      },
      listen: (message) => {
        heard = message;
      },
      close: () => {
        closed = true;
      },
    };
    const found = await findC1s(udp, { wait: async () => {} }, 1);
    assert.equal(found.length, 1);
    assert.deepEqual(
      sent,
      GROUPS.map(([address, port]) => [port, address]),
    );
    assert.ok(closed);
    // Where a C1 names no serial number, its address tells it apart.
    const nameless = answerOf(
      [],
      [recordOf(SERVICE, 16, textOf("deviceCode=DQ003", "ip=10.0.0.4"))],
    );
    const once = await findC1s(
      {
        send: () => heard?.(nameless, "10.0.0.4"),
        listen: (message) => {
          heard = message;
        },
        close: () => {},
      },
      { wait: async () => {} },
    );
    assert.deepEqual(
      once.map(({ ip }) => ip),
      ["10.0.0.4"],
    );
  });
});

describe("an answer of the C1 as it comes", () => {
  /** Two chunks, then the connection breaks, as Node says it, unless it is whole. */
  async function* chunks(breaks: boolean) {
    yield Uint8Array.of(1, 2);
    yield Uint8Array.of(3);
    if (breaks) {
      throw new Error("aborted");
    }
  }
  /** What came before the end, and the error that ended it. */
  const read = async (breaks: boolean, late: () => LaserError | null) => {
    const bytes: number[] = [];
    try {
      for await (const chunk of received(chunks(breaks), late)) {
        bytes.push(...chunk);
      }
      return { bytes, error: null };
    } catch (error) {
      return { bytes, error: error as LaserError };
    }
  };

  it("says that the connection closed, or that the time was over, not only that it broke", async () => {
    assert.deepEqual(await read(false, () => null), {
      bytes: [1, 2, 3],
      error: null,
    });
    const closed = await read(true, () => null);
    assert.deepEqual(closed.bytes, [1, 2, 3]);
    assert.equal(closed.error?.problem, "closed");
    assert.match(
      closed.error?.message ?? "",
      /closed before its answer was whole: aborted\.$/,
    );
    const late = new LaserError("timeout", "The C1 didn't answer in time.");
    assert.equal((await read(true, () => late)).error, late);
  });
});

describe("the name of an xTool device in its certificate", () => {
  it("is a single name under xtooldevice.com, in small letters", () => {
    assert.equal(xtoolHost("ABC123.xtooldevice.com"), "abc123.xtooldevice.com");
    assert.equal(
      xtoolHost(["abc.xtooldevice.com", "x"]),
      "abc.xtooldevice.com",
    );
    for (const odd of [
      "a.b.xtooldevice.com",
      "abc.xtooldevice.com.evil.org",
      "xtooldevice.com",
      "abc.example.com",
      5,
      undefined,
    ]) {
      assert.equal(xtoolHost(odd), null, String(odd));
    }
  });
});

const ok = (body: unknown): UcpAnswer => ({ status: 200, body });
const HOST = "serial1.xtooldevice.com";
const AUTHORIZED = {
  authState: "AUTH_STATE_TOKEN_AUTHORIZED",
  token: "token-1",
  sessionToken: "session-1",
};
const DEVICE = ok({
  devices: [
    {
      id: "device-1",
      capability: {
        device: { deviceCode: "DQ003", deviceName: "xTool C1", sn: "SERIAL1" },
      },
    },
  ],
});
const CALIBRATED = {
  "600": {
    affine_matrix: [
      [-23.576, -0.0087, 8801.43],
      [0.009, 23.381, -1351.33],
      [0, 0, 1],
    ],
    top_right_square_print_coord: [64.57, 79.08],
  },
};

/** A fake C1 behind the links that the Cutter opens, which records them. */
function fakeC1(
  answers: Record<string, (body: Record<string, unknown>) => UcpAnswer>,
  host: string | null = HOST,
) {
  const links: { ip: string; pinned: string | null; closed: boolean }[] = [];
  const link = (ip: string, pinned: string | null): UcpLink => {
    const opened = { ip, pinned, closed: false };
    links.push(opened);
    const transport: UcpTransport = {
      post: async (path, body) => {
        const answer = answers[path];
        return answer
          ? answer(body)
          : { status: 404, body: { code: "not_found" } };
      },
      // The C1 waits for its button, then allows the pairing.
      stream: async function* () {
        const message = encoder.encode(JSON.stringify(AUTHORIZED));
        const framed = new Uint8Array(5 + message.length);
        new DataView(framed.buffer).setUint32(1, message.length);
        framed.set(message, 5);
        yield framed;
      },
      get: async () => ({ status: 200, bytes: new Uint8Array([0xff, 0xd8]) }),
    };
    return {
      transport,
      host: () => host,
      close: () => {
        opened.closed = true;
      },
    };
  };
  return { link, links };
}

/** A store in memory. */
function memoryStore(record: CutterRecord | null = null) {
  const store = {
    record,
    read: () => store.record,
    write: (next: CutterRecord | null) => {
      store.record = next;
    },
  };
  return store;
}

const RECORD: CutterRecord = {
  ip: "192.168.1.30",
  name: "xTool C1",
  serial: "SERIAL1",
  token: "token-0",
  host: HOST,
};

/** A raw scan of 3888 × 3993 grey pixels, as the C1 keeps its last scan at 300 dpi. */
const RAW: Rgba = {
  data: new Uint8ClampedArray(3888 * 3993 * 4).fill(128),
  width: 3888,
  height: 3993,
};

/** The colours of the bare mat, the lines of its grid, and a card on it. */
const MAT = [140, 140, 170];
const GRID = [200, 200, 215];
const CARD = [220, 215, 195];

/**
 * A raw scan at 300 dpi of the mat with its grid, as the calibration above sees it,
 * and a card on it from 20 to 120 mm: each raw pixel takes the colour of where the
 * inverse of the matrix puts it on the mat.
 */
function matRaw(): Rgba {
  const [[a, b, c], [d, e, f]] = CALIBRATED["600"]
    .affine_matrix as number[][] as [
    [number, number, number],
    [number, number, number],
  ];
  const det = a * e - b * d;
  const [x0, y0] = [64.57 + 1.03, 79.08 + 2.52];
  const line = (t: number) =>
    t > 1 && Math.abs(t - Math.round(t / 25.4) * 25.4) < 0.3;
  const { width, height } = RAW;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let v = 0; v < height; v += 1) {
    for (let u = 0; u < width; u += 1) {
      const [p, q] = [(u + 0.5) * 2 - c, (v + 0.5) * 2 - f];
      const x = (e * p - b * q) / det - x0;
      const y = (a * q - d * p) / det - y0;
      const colour =
        x >= 20 && x <= 120 && y >= 20 && y <= 120
          ? CARD
          : line(x) || line(y)
            ? GRID
            : MAT;
      data.set([...colour, 255], (v * width + u) * 4);
    }
  }
  return { data, width, height };
}

function cutterWith(
  answers: Record<string, (body: Record<string, unknown>) => UcpAnswer>,
  record: CutterRecord | null = RECORD,
  options: { host?: string | null; raw?: Rgba | null; udp?: Udp } = {},
) {
  const c1 = fakeC1(answers, options.host === undefined ? HOST : options.host);
  const store = memoryStore(record);
  const encoded: Rgba[] = [];
  const cutter = new Cutter({
    link: c1.link,
    udp: () =>
      options.udp ?? {
        send: () => {},
        listen: () => {},
        close: () => {},
      },
    clock: { wait: async () => {} },
    store,
    codec: {
      decode: () => (options.raw === undefined ? RAW : options.raw),
      jpeg: (image) => {
        encoded.push(image);
        return new Uint8Array([1, 2, 3]);
      },
    },
    now: () => new Date("2026-12-06T08:00:00Z"),
  });
  return { cutter, store, links: c1.links, encoded };
}

/** The answers of a C1 that knows Promptline: the pairing, its device, its scan and calibration. */
const PAIRED = {
  [UCP_PATHS.pair]: () => ok(AUTHORIZED),
  [UCP_PATHS.devices]: () => DEVICE,
  [UCP_PATHS.invoke]: (body: Record<string, unknown>) =>
    body.capabilityId === LAST_SCAN.capability
      ? ok({ result: { artifact_uri: "artifact:1", width: 3888 } })
      : body.capabilityId === CALIBRATION.capability
        ? { status: 400, body: { message: "no plan registered" } }
        : ok({ result: { value: CALIBRATED } }),
};

describe("the user's C1", () => {
  it("pairs by its button and pins the name in its certificate", async () => {
    const { cutter, store, links } = cutterWith(
      {
        [UCP_PATHS.pair]: () =>
          ok({ authState: "AUTH_STATE_WAITING_BUTTON_CONFIRM" }),
        [UCP_PATHS.devices]: () => DEVICE,
      },
      null,
    );
    assert.equal(cutter.status().paired, false);
    let pressed = 0;
    const status = await cutter.pair(
      { ip: "192.168.1.30", name: "", serial: "" },
      () => {
        pressed += 1;
      },
    );
    assert.equal(pressed, 1);
    assert.deepEqual(status, {
      paired: true,
      ip: "192.168.1.30",
      name: "xTool C1",
      serial: "SERIAL1",
      busy: false,
    });
    assert.deepEqual(store.record, { ...RECORD, token: "token-1" });
    // While pairing, any name of an xTool device; it is closed afterwards.
    assert.deepEqual(links, [
      { ip: "192.168.1.30", pinned: null, closed: true },
    ]);
    cutter.forget();
    assert.equal(cutter.status().paired, false);
  });

  it("takes the name and serial number chosen where the C1 names none", async () => {
    const { cutter, store } = cutterWith(
      {
        [UCP_PATHS.pair]: () => ok(AUTHORIZED),
        [UCP_PATHS.devices]: () => ok({ devices: [{ id: "d" }] }),
      },
      null,
      { host: "other.xtooldevice.com" },
    );
    await cutter.pair({ ip: "10.0.0.4", name: "", serial: "S9" }, () => {});
    assert.deepEqual(store.record, {
      ip: "10.0.0.4",
      name: "xTool C1",
      serial: "S9",
      token: "token-1",
      host: "other.xtooldevice.com",
    });
    await cutter.pair({ ip: "10.0.0.4", name: "Shop", serial: "" }, () => {});
    assert.equal(store.record?.name, "Shop");
  });

  it("refuses a C1 whose certificate names another serial number", async () => {
    const { cutter, store } = cutterWith(
      {
        [UCP_PATHS.pair]: () => ok(AUTHORIZED),
        [UCP_PATHS.devices]: () => DEVICE,
      },
      null,
      { host: "someone-else.xtooldevice.com" },
    );
    await assert.rejects(
      cutter.pair({ ip: "10.0.0.4", name: "", serial: "" }, () => {}),
      { problem: "refused", message: /names another device/ },
    );
    assert.equal(store.record, null);
    assert.equal(cutter.status().busy, false);
  });

  it("finds C1s by mDNS, and at an address that the C1 there confirms", async () => {
    let heard: ((bytes: Uint8Array, from: string) => void) | null = null;
    const udp: Udp = {
      send: () => heard?.(C1_ANSWER, "192.168.1.30"),
      listen: (message) => {
        heard = message;
      },
      close: () => {},
    };
    const { cutter, links } = cutterWith(
      {
        [UCP_PATHS.devices]: () => DEVICE,
      },
      null,
      { udp },
    );
    const found = await cutter.discover(["192.168.1.30", "192.168.1.31"]);
    assert.deepEqual(
      found.map(({ ip, name, serial, code }) => [ip, name, serial, code]),
      [
        ["192.168.1.30", "xTool C1", "SERIAL1", C1_CODE],
        ["192.168.1.31", "xTool C1", "SERIAL1", C1_CODE],
      ],
    );
    // The one that mDNS found isn't asked again.
    assert.deepEqual(
      links.map(({ ip }) => ip),
      ["192.168.1.31"],
    );
    // Another device at an address, one without a name, and one that doesn't answer.
    const other = cutterWith(
      {
        [UCP_PATHS.devices]: () =>
          ok({
            devices: [
              { id: "d", capability: { device: { deviceCode: "MX001" } } },
            ],
          }),
      },
      null,
    );
    assert.deepEqual(await other.cutter.discover(["10.0.0.5"]), []);
    const nameless = cutterWith(
      {
        [UCP_PATHS.devices]: () =>
          ok({
            devices: [
              { id: "d", capability: { device: { deviceCode: "DQ003" } } },
            ],
          }),
      },
      null,
    );
    assert.equal(
      (await nameless.cutter.discover(["10.0.0.6"]))[0]?.name,
      "xTool C1",
    );
    const silent = cutterWith({}, null);
    assert.deepEqual(await silent.cutter.discover(["10.0.0.7"]), []);
    assert.deepEqual(await silent.cutter.discover(), []);
  });

  it("fetches its last scan straight onto the mat, by the token and the pinned name", async () => {
    const { cutter, store, links, encoded } = cutterWith({
      ...PAIRED,
      [UCP_PATHS.pair]: (body) => {
        assert.equal(body.token, "token-0");
        return ok(AUTHORIZED);
      },
    });
    const { photo, zone, pieces } = await cutter.lastScan();
    // An even scan without the grid of the mat: a sheet covers all of it.
    assert.equal(pieces.length, 1);
    assert.deepEqual(pieces[0]?.box, {
      x: 0,
      y: 0,
      width: 304.5,
      height: 304.5,
    });
    assert.equal(zone.length, 1);
    assert.deepEqual(photo, {
      src: "data:image/jpeg;base64,AQID",
      x: 0,
      y: 0,
      width: 304.8,
      height: 304.8,
      taken: "2026-12-06T08:00:00.000Z",
      camera: "scan",
      thickness: 0,
    });
    // The mat at its pixels per mm, from the grey of the scan.
    assert.equal(encoded[0]?.width, Math.round(304.8 * MAT_SCALE));
    assert.equal(encoded[0]?.data[0], 128);
    // The C1 gave a new token, which is kept; the link was pinned to its name.
    assert.equal(store.record?.token, "token-1");
    assert.deepEqual(links, [
      { ip: "192.168.1.30", pinned: HOST, closed: true },
    ]);
  });

  it("reads a finer scan at its resolution, and keeps a token that didn't change", async () => {
    const fine: Rgba = {
      data: new Uint8ClampedArray(7000 * 10 * 4).fill(60),
      width: 7000,
      height: 10,
    };
    // The first answer names its resolution; the second doesn't, which a scan so wide
    // has only at 600 dpi.
    const dpis = [600, undefined];
    const { cutter, store } = cutterWith(
      {
        ...PAIRED,
        [UCP_PATHS.pair]: () => ok({ ...AUTHORIZED, token: "token-0" }),
        [UCP_PATHS.invoke]: (body) =>
          body.capabilityId === LAST_SCAN.capability
            ? ok({ result: { artifact_uri: "artifact:1", dpi: dpis.shift() } })
            : ok({ result: { value: CALIBRATED } }),
      },
      RECORD,
      { raw: fine },
    );
    const { photo } = await cutter.lastScan();
    assert.equal(photo.height, 304.8);
    assert.equal(store.record?.token, "token-0");
    assert.equal((await cutter.lastScan()).photo.height, 304.8);
    assert.deepEqual(dpis, []);
  });

  it("stays forgotten where the user forgets it while it answers with a new token", async () => {
    const forgetting = cutterWith({
      ...PAIRED,
      [UCP_PATHS.pair]: () => {
        forgetting.cutter.forget();
        return ok(AUTHORIZED);
      },
    });
    await forgetting.cutter.lastScan();
    assert.equal(forgetting.store.record, null);
  });

  describe("that the router gave another address", () => {
    /** A cutter whose C1 answers at one address alone, where the certificate names it. */
    const movedTo = (
      ip: string,
      options: { heard?: Uint8Array; forget?: boolean } = {},
    ) => {
      const c1 = fakeC1({
        ...PAIRED,
        [UCP_PATHS.pair]: () => ok({ ...AUTHORIZED, token: "token-0" }),
      });
      const store = memoryStore(RECORD);
      const asked: string[] = [];
      let searches = 0;
      const cutter = new Cutter({
        link: (at, pinned) => {
          asked.push(at);
          const link = c1.link(at, pinned);
          return at === ip
            ? link
            : {
                ...link,
                host: () => null,
                transport: {
                  ...link.transport,
                  post: async () => {
                    throw new LaserError(
                      "unreachable",
                      `The C1 at ${at} doesn't answer.`,
                    );
                  },
                },
              };
        },
        udp: () => {
          searches += 1;
          let hear: Parameters<Udp["listen"]>[0] = () => {};
          return {
            send: () => {
              if (options.forget) {
                store.record = null;
              }
              hear(options.heard ?? C1_ANSWER, ip);
            },
            listen: (message) => {
              hear = message;
            },
            close: () => {},
          };
        },
        clock: { wait: async () => {} },
        store,
        codec: { decode: () => RAW, jpeg: () => new Uint8Array([1]) },
        now: () => new Date(0),
      });
      return { cutter, store, asked, searches: () => searches };
    };
    /** The answer of the C1 to the search, which names no address of its own. */
    const nameless = (serial: string) =>
      answerOf(
        [],
        [
          recordOf(
            SERVICE,
            16,
            textOf("deviceCode=DQ003", `deviceSN=${serial}`, "ip=c1.local"),
          ),
        ],
      );

    it("is found there by its serial number, and kept so without its button", async () => {
      const { cutter, store, asked, searches } = movedTo("192.168.1.77", {
        heard: nameless("SERIAL1"),
      });
      assert.equal((await cutter.lastScan()).photo.camera, "scan");
      assert.deepEqual(store.record, { ...RECORD, ip: "192.168.1.77" });
      assert.deepEqual(asked, ["192.168.1.30", "192.168.1.77"]);
      // From then on at once.
      await cutter.lastScan();
      assert.equal(asked.length, 3);
      assert.equal(searches(), 1);
    });

    it("stays as it was where no C1 answers, another one does, or it is at its address after all", async () => {
      for (const heard of [
        new Uint8Array(),
        nameless("SERIAL2"),
        nameless(""),
        // The very C1, at the address where it just didn't answer.
        C1_ANSWER,
      ]) {
        const { cutter, store, asked } = movedTo("192.168.1.77", { heard });
        await assert.rejects(cutter.lastScan(), {
          problem: "unreachable",
          message: "The C1 at 192.168.1.30 doesn't answer.",
        });
        assert.equal(store.record, RECORD);
        assert.deepEqual(asked, ["192.168.1.30"]);
      }
    });

    it("stays forgotten where the user forgets it while it is looked for", async () => {
      const { cutter, store } = movedTo("192.168.1.77", {
        heard: nameless("SERIAL1"),
        forget: true,
      });
      await assert.rejects(cutter.lastScan(), { problem: "unreachable" });
      assert.equal(store.record, null);
    });

    it("isn't looked for where it answered itself", async () => {
      const { cutter, links } = cutterWith({
        ...PAIRED,
        [UCP_PATHS.pair]: () => ({ status: 500, body: {} }),
      });
      await assert.rejects(cutter.lastScan(), /refused to pair: HTTP 500/);
      assert.equal(links.length, 1);
    });
  });

  it("finds the material on the mat, the bare mat left out by its colour", async () => {
    const { cutter } = cutterWith(PAIRED, RECORD, { raw: matRaw() });
    const { zone, pieces } = await cutter.lastScan();
    assert.equal(pieces.length, 1);
    const box = pieces[0]?.box as Record<string, number>;
    for (const [key, value] of Object.entries({
      x: 20,
      y: 20,
      width: 100,
      height: 100,
    })) {
      assert.ok(
        Math.abs((box[key] as number) - value) < 1,
        `${key} ${box[key]}`,
      );
    }
    assert.equal(zone.length, 1);
  });

  it("says why there is no scan to fetch", async () => {
    await assert.rejects(cutterWith(PAIRED, null).cutter.lastScan(), {
      problem: "pairing",
      message: /No C1 is paired/,
    });
    // A C1 that forgot Promptline asks for its button: pair it again.
    await assert.rejects(
      cutterWith({
        ...PAIRED,
        [UCP_PATHS.pair]: () =>
          ok({ authState: "AUTH_STATE_WAITING_BUTTON_CONFIRM" }),
      }).cutter.lastScan(),
      { problem: "pairing", message: /no longer knows Promptline/ },
    );
    await assert.rejects(
      cutterWith({
        ...PAIRED,
        [UCP_PATHS.invoke]: (body) =>
          body.capabilityId === LAST_SCAN.capability
            ? ok({ result: { artifact_uri: "artifact:1" } })
            : ok({ result: { value: { "600": {} } } }),
      }).cutter.lastScan(),
      { problem: "transfer", message: /no calibration/ },
    );
    await assert.rejects(
      cutterWith(PAIRED, RECORD, { raw: null }).cutter.lastScan(),
      { problem: "transfer", message: /no picture/ },
    );
    // One thing at a time.
    const { cutter } = cutterWith(PAIRED);
    const first = cutter.lastScan();
    assert.equal(cutter.status().busy, true);
    await assert.rejects(cutter.lastScan(), /still busy/);
    await first;
    assert.equal(cutter.status().busy, false);
  });
});

/** ipcMain as a map of its handlers, each called with an event whose sender records. */
function fakeIpc() {
  const handlers = new Map<
    string,
    (event: unknown, ...args: unknown[]) => unknown
  >();
  const sent: string[] = [];
  const ipc: LaserIpc = {
    handle: (channel, run) => {
      handlers.set(channel, run as never);
    },
  };
  const invoke = (channel: string, ...args: unknown[]) => {
    const run = handlers.get(channel) as (
      event: unknown,
      ...args: unknown[]
    ) => unknown;
    return Promise.resolve(
      run({ sender: { send: (name: string) => sent.push(name) } }, ...args),
    );
  };
  return { ipc, invoke, sent };
}

describe("the calls of the window to the C1", () => {
  it("find, pair, forget and fetch the scan as one step", async () => {
    const { ipc, invoke, sent } = fakeIpc();
    const { cutter, store } = cutterWith(
      {
        ...PAIRED,
        [UCP_PATHS.pair]: () =>
          store.record
            ? ok(AUTHORIZED)
            : ok({ authState: "AUTH_STATE_WAITING_BUTTON_CONFIRM" }),
      },
      null,
    );
    const history = new History(createDocument());
    const changes: Document[] = [];
    cutterHandlers(ipc, cutter, history, (document) => changes.push(document));
    assert.equal(
      ((await invoke("cutter-status")) as { paired: boolean }).paired,
      false,
    );
    assert.deepEqual(await invoke("cutter-discover", []), {
      ok: true,
      value: [],
    });
    assert.deepEqual(await invoke("cutter-discover", ["nowhere"]), {
      ok: false,
      problem: "input",
      message: "Name the laser by its IPv4 address, such as 192.168.1.20.",
    });
    const paired = (await invoke("cutter-pair", {
      ip: "192.168.1.30",
    })) as { ok: boolean };
    assert.equal(paired.ok, true);
    assert.deepEqual(sent, ["cutter-button"]);
    const scanned = await invoke("cutter-scan");
    assert.deepEqual(scanned, {
      ok: true,
      value: {
        width: 304.8,
        height: 304.8,
        taken: "2026-12-06T08:00:00.000Z",
        pieces: [
          {
            box: { x: 0, y: 0, width: 304.5, height: 304.5 },
            area: 92720,
            grey: 128,
            holes: 0,
          },
        ],
        loops: 1,
        area: 92720,
      },
    });
    assert.equal(history.document.bed?.zone?.length, 1);
    assert.equal(changes.length, 1);
    assert.equal(history.document.bed?.photo?.camera, "scan");
    assert.equal(history.steps.at(-1)?.label, "Fetch the scan of the C1");
    assert.equal(
      ((await invoke("cutter-forget")) as { paired: boolean }).paired,
      false,
    );
    assert.deepEqual(await invoke("cutter-scan"), {
      ok: false,
      problem: "pairing",
      message: "No C1 is paired with Promptline yet.",
    });
  });
});
