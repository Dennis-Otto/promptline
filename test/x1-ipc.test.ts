import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FoundLaser } from "../src/main/x1/discovery.ts";
import {
  addressesOf,
  answered,
  areaIn,
  cameraIn,
  chosenOf,
  type LaserIpc,
  laserHandlers,
  MAX_ADDRESSES,
  thicknessIn,
} from "../src/main/x1/ipc.ts";
import type { Laser, LaserStatus } from "../src/main/x1/laser.ts";
import { LaserError } from "../src/main/x1/link.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";

const STATUS: LaserStatus = {
  paired: true,
  ip: "192.168.1.20",
  name: "X1",
  serial: "SERIAL",
  busy: false,
};

/** ipcMain as a map of its handlers, each called with an event whose sender records. */
function fakeIpc() {
  const handlers = new Map<
    string,
    (event: unknown, ...args: unknown[]) => unknown
  >();
  const sent: unknown[] = [];
  const ipc: LaserIpc = {
    handle: (channel, run) => {
      handlers.set(channel, run as never);
    },
  };
  const invoke = (channel: string, ...args: unknown[]) => {
    const run = handlers.get(channel);
    assert.ok(run, channel);
    return Promise.resolve(
      run(
        {
          sender: {
            send: (name: string, ...values: unknown[]) =>
              sent.push(values.length > 0 ? [name, ...values] : name),
          },
        },
        ...args,
      ),
    );
  };
  return { ipc, invoke, sent, handlers };
}

function fakeLaser() {
  const calls: unknown[][] = [];
  const laser: Pick<
    Laser,
    | "status"
    | "discover"
    | "pair"
    | "forget"
    | "capture"
    | "captureMeasured"
    | "captureMosaic"
    | "cancelMosaic"
    | "alignCamera"
    | "measureThickness"
  > = {
    status: () => STATUS,
    discover: async (addresses = []) => {
      calls.push(["discover", addresses]);
      return [
        {
          ip: "192.168.1.20",
          name: "X1",
          serial: "SERIAL",
          firmware: "40",
          code: "JS001",
        },
      ];
    },
    pair: async (laser, button) => {
      calls.push(["pair", laser]);
      button();
      return STATUS;
    },
    forget: () => {
      calls.push(["forget"]);
    },
    capture: async (camera, thickness) => {
      calls.push(["capture", camera, thickness]);
      if (thickness === 9) {
        throw new LaserError("transfer", "short");
      }
      return {
        photo: {
          src: "data:image/jpeg;base64,AAAA",
          x: 0,
          y: 0,
          width: 615,
          height: 320,
          taken: "2026-12-05T10:00:00.000Z",
          camera,
          thickness,
        },
        zone: [
          [
            [0, 0],
            [10, 0],
            [10, 10],
            [0, 10],
          ],
        ],
        pieces: [
          {
            box: { x: 0, y: 0, width: 10, height: 10 },
            area: 100,
            grey: 200,
            holes: 0,
          },
        ],
      };
    },
    alignCamera: async (thickness) => {
      calls.push(["align", thickness]);
      return { found: 3, of: 5, alignment: [67, 33], bedZ: -11 };
    },
    measureThickness: async (point) => {
      calls.push(["measure", point]);
      return 3.2;
    },
    // Two photos where the user lets the head move, the second cancelled for 5 mm.
    captureMosaic: async (area, thickness, ask, progress = () => {}) => {
      calls.push(["captureMosaic", area, thickness]);
      const allowed = await ask({
        area: area ?? { x: 0, y: 0, width: 615, height: 320 },
        stops: [
          [100, 100],
          [230, 100],
        ],
        scale: 8,
        seconds: 15,
      });
      if (!allowed) {
        return { result: "declined" };
      }
      progress(1, 2);
      if (thickness === 5) {
        return { result: "cancelled", done: 1, of: 2 };
      }
      progress(2, 2);
      return {
        result: "taken",
        capture: await laser.capture("near", thickness),
        stops: 2,
      };
    },
    cancelMosaic: () => {
      calls.push(["cancelMosaic"]);
    },
    // Straight for 3.2 mm where the user lets the head measure, else as given.
    captureMeasured: async (thickness, ask) => {
      calls.push(["captureMeasured", thickness]);
      const allowed = await ask();
      const capture = await laser.capture("far", allowed ? 3.2 : thickness);
      return {
        ...capture,
        measured: allowed
          ? { result: "measured", at: [5, 5], thickness: 3.2 }
          : { result: "declined", at: [5, 5] },
      };
    },
  };
  return { laser, calls };
}

describe("a measurement by the red dot of the X1", () => {
  it("runs only after the user confirms it, which no answer skips", async () => {
    const { ipc, invoke } = fakeIpc();
    const { laser, calls } = fakeLaser();
    laserHandlers(ipc, laser, new History(createDocument()), () => {});
    // Without an alert to ask, it never measures.
    assert.deepEqual(await invoke("laser-measure", 150, 100), {
      ok: true,
      value: null,
    });
    const asked = fakeIpc();
    let answer = false;
    laserHandlers(
      asked.ipc,
      laser,
      new History(createDocument()),
      () => {},
      async () => answer,
    );
    assert.deepEqual(await asked.invoke("laser-measure", 150, 100), {
      ok: true,
      value: null,
    });
    answer = true;
    assert.deepEqual(await asked.invoke("laser-measure", 150.5, 99), {
      ok: true,
      value: 3.2,
    });
    // A point that isn't one is refused before anyone is asked.
    for (const [x, y] of [
      ["150", 100],
      [150, Number.NaN],
      [undefined, undefined],
    ]) {
      assert.deepEqual(await asked.invoke("laser-measure", x, y), {
        ok: false,
        problem: "input",
        message: "The point is two numbers in mm.",
      });
    }
    assert.deepEqual(calls, [["measure", [150.5, 99]]]);
  });
});

describe("the calls of the window to the X1", () => {
  it("answer a value, or the problem that stopped the call", async () => {
    assert.deepEqual(await answered(() => 4), { ok: true, value: 4 });
    assert.deepEqual(
      await answered(async () => {
        throw new LaserError("timeout", "late");
      }),
      { ok: false, problem: "timeout", message: "late" },
    );
    assert.deepEqual(
      await answered(() => {
        throw new Error("odd");
      }),
      { ok: false, problem: "refused", message: "odd" },
    );
    assert.deepEqual(await answered(() => thicknessIn(-1)), {
      ok: false,
      problem: "input",
      message: "The thickness is from 0 to 60 mm.",
    });
  });

  it("take only what the window may give", () => {
    assert.deepEqual(addressesOf(undefined), []);
    assert.deepEqual(addressesOf(["192.168.1.20"]), ["192.168.1.20"]);
    for (const wrong of [
      "192.168.1.20",
      ["example.com"],
      ["::1"],
      [4],
      Array.from({ length: MAX_ADDRESSES + 1 }, () => "10.0.0.1"),
    ]) {
      assert.throws(() => addressesOf(wrong), /IPv4 address/);
    }
    assert.deepEqual(chosenOf({ ip: "10.0.0.2", name: "Shop", serial: "S" }), {
      ip: "10.0.0.2",
      name: "Shop",
      serial: "S",
    });
    assert.deepEqual(chosenOf({ ip: "10.0.0.2", name: "x".repeat(200) }), {
      ip: "10.0.0.2",
      name: "x".repeat(120),
      serial: "",
    });
    assert.deepEqual(chosenOf({ ip: "10.0.0.2", name: "" }).name, "xTool X1");
    assert.throws(() => chosenOf(null), /IPv4 address/);
    assert.throws(() => chosenOf({ ip: "laser.local" }), /IPv4 address/);
    assert.equal(thicknessIn(3), 3);
    for (const wrong of ["3", Number.NaN, 61, -0.1]) {
      assert.throws(() => thicknessIn(wrong), /from 0 to 60/);
    }
    assert.equal(cameraIn("near"), "near");
    assert.throws(() => cameraIn("side"), /far or near/);
  });

  it("find, pair and forget the X1", async () => {
    const { ipc, invoke, sent } = fakeIpc();
    const { laser, calls } = fakeLaser();
    laserHandlers(ipc, laser, new History(createDocument()), () => {});
    assert.deepEqual(await invoke("laser-status"), STATUS);
    const found = (await invoke("laser-discover", ["10.0.0.9"])) as {
      ok: true;
      value: FoundLaser[];
    };
    assert.equal(found.value[0]?.code, "JS001");
    assert.deepEqual(await invoke("laser-discover", "10.0.0.9"), {
      ok: false,
      problem: "input",
      message: "Name the laser by its IPv4 address, such as 192.168.1.20.",
    });
    assert.deepEqual(await invoke("laser-pair", { ip: "10.0.0.9" }), {
      ok: true,
      value: STATUS,
    });
    // The window hears that the X1 waits for its button.
    assert.deepEqual(sent, ["laser-button"]);
    assert.deepEqual(await invoke("laser-forget"), STATUS);
    assert.deepEqual(calls, [
      ["discover", ["10.0.0.9"]],
      ["pair", { ip: "10.0.0.9", name: "xTool X1", serial: "" }],
      ["forget"],
    ]);
  });

  it("take a photo as one step of the user, and align the camera", async () => {
    const { ipc, invoke } = fakeIpc();
    const { laser, calls } = fakeLaser();
    const history = new History(createDocument());
    const changes: Document[] = [];
    laserHandlers(ipc, laser, history, (document) => changes.push(document));
    assert.deepEqual(await invoke("laser-capture", "near", 3), {
      ok: true,
      value: {
        pieces: [
          {
            box: { x: 0, y: 0, width: 10, height: 10 },
            area: 100,
            grey: 200,
            holes: 0,
          },
        ],
        loops: 1,
        area: 100,
        material: null,
      },
    });
    assert.equal(changes.length, 1);
    assert.equal(history.steps.at(-1)?.label, "Photograph the bed");
    assert.deepEqual(history.steps.at(-1)?.author, { kind: "user" });
    assert.equal(history.document.bed?.photo?.camera, "near");
    assert.equal(history.document.bed?.shown, true);
    assert.deepEqual(await invoke("laser-capture", "far", 9), {
      ok: false,
      problem: "transfer",
      message: "short",
    });
    assert.equal(
      ((await invoke("laser-capture", "top", 3)) as { ok: boolean }).ok,
      false,
    );
    assert.equal(changes.length, 1);
    assert.deepEqual(await invoke("laser-align", 1.5), {
      ok: true,
      value: { found: 3, of: 5, alignment: [67, 33], bedZ: -11 },
    });
    assert.deepEqual(calls, [
      ["capture", "near", 3],
      ["capture", "far", 9],
      ["align", 1.5],
    ]);
  });

  it("take a photo with its thickness, measured once the user lets the head move", async () => {
    const { ipc, invoke } = fakeIpc();
    const { laser, calls } = fakeLaser();
    const history = new History(createDocument());
    const changes: Document[] = [];
    let answer = false;
    laserHandlers(
      ipc,
      laser,
      history,
      (document) => changes.push(document),
      async () => answer,
    );
    const shot = {
      pieces: [
        {
          box: { x: 0, y: 0, width: 10, height: 10 },
          area: 100,
          grey: 200,
          holes: 0,
        },
      ],
      loops: 1,
      area: 100,
      material: null,
    };
    // Declined, the photo stays, straight for the thickness of the field.
    assert.deepEqual(await invoke("laser-capture-measured", 4), {
      ok: true,
      value: {
        ...shot,
        measured: { result: "declined", at: [5, 5] },
        thickness: 4,
      },
    });
    answer = true;
    assert.deepEqual(await invoke("laser-capture-measured", 4), {
      ok: true,
      value: {
        ...shot,
        measured: { result: "measured", at: [5, 5], thickness: 3.2 },
        thickness: 3.2,
      },
    });
    assert.equal(history.document.bed?.photo?.thickness, 3.2);
    assert.equal(history.document.bed?.photo?.camera, "far");
    assert.equal(changes.length, 2);
    assert.equal(history.steps.at(-1)?.label, "Photograph the bed");
    // A thickness that isn't one is refused before anyone is asked.
    assert.equal(
      ((await invoke("laser-capture-measured", "4")) as { ok: boolean }).ok,
      false,
    );
    assert.deepEqual(calls, [
      ["captureMeasured", 4],
      ["capture", "far", 4],
      ["captureMeasured", 4],
      ["capture", "far", 3.2],
    ]);
    // Without a box to ask in, the head never moves.
    const bare = fakeIpc();
    laserHandlers(bare.ipc, laser, new History(createDocument()), () => {});
    assert.equal(
      (
        (await bare.invoke("laser-capture-measured", 3)) as {
          value: { measured: { result: string } };
        }
      ).value.measured.result,
      "declined",
    );
  });
});

describe("the detail photo of the X1", () => {
  it("asks how long the head moves, says how far it is, and puts the photo under the drawing", async () => {
    const { ipc, invoke, sent } = fakeIpc();
    const { laser, calls } = fakeLaser();
    const history = new History(createDocument());
    const asked: unknown[] = [];
    let answer = false;
    laserHandlers(
      ipc,
      laser,
      history,
      () => {},
      async (move) => {
        asked.push(move);
        return answer;
      },
    );
    assert.deepEqual(await invoke("laser-capture-mosaic", 3, null), {
      ok: true,
      value: { result: "declined" },
    });
    assert.deepEqual(asked, [{ kind: "mosaic", stops: 2, seconds: 15 }]);
    answer = true;
    const area = { x: 10, y: 20, width: 100, height: 50 };
    assert.deepEqual(await invoke("laser-capture-mosaic", 3, area), {
      ok: true,
      value: {
        result: "taken",
        stops: 2,
        pieces: [
          {
            box: { x: 0, y: 0, width: 10, height: 10 },
            area: 100,
            grey: 200,
            holes: 0,
          },
        ],
        loops: 1,
        area: 100,
        material: null,
      },
    });
    assert.equal(history.document.bed?.photo?.camera, "near");
    assert.equal(history.steps.at(-1)?.label, "Photograph the bed");
    assert.deepEqual(sent, [
      ["laser-mosaic-progress", 1, 2],
      ["laser-mosaic-progress", 2, 2],
    ]);
    // Cancelled, the bed photo stays.
    const steps = history.steps.length;
    assert.deepEqual(await invoke("laser-capture-mosaic", 5, undefined), {
      ok: true,
      value: { result: "cancelled", done: 1, of: 2 },
    });
    assert.equal(history.steps.length, steps);
    await invoke("laser-cancel-mosaic");
    // An area that isn't one is refused before anyone is asked.
    assert.deepEqual(
      await invoke("laser-capture-mosaic", 3, {
        x: 1,
        y: 2,
        width: 0,
        height: 4,
      }),
      {
        ok: false,
        problem: "input",
        message: "The area is x, y, a width and a height in mm.",
      },
    );
    assert.deepEqual(calls, [
      ["captureMosaic", null, 3],
      ["captureMosaic", area, 3],
      ["capture", "near", 3],
      ["captureMosaic", null, 5],
      ["cancelMosaic"],
    ]);
    assert.equal(asked.length, 3);
  });

  it("takes an area of four numbers in mm, or none for the whole bed", () => {
    assert.equal(areaIn(null), null);
    assert.equal(areaIn(undefined), null);
    assert.deepEqual(areaIn({ x: -5, y: 0, width: 10, height: 2.5 }), {
      x: -5,
      y: 0,
      width: 10,
      height: 2.5,
    });
    for (const odd of [
      {},
      { x: "1", y: 0, width: 10, height: 10 },
      { x: 0, y: 0, width: Number.NaN, height: 10 },
      { x: 0, y: 0, width: 10, height: -1 },
      { x: 0, y: 0, width: 0, height: 10 },
    ]) {
      assert.throws(() => areaIn(odd), /The area is x, y/);
    }
  });
});
