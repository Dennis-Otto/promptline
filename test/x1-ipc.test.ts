import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FoundLaser } from "../src/main/x1/discovery.ts";
import {
  addressesOf,
  aimIn,
  answered,
  areaIn,
  cameraIn,
  chosenOf,
  type LaserIpc,
  laserHandlers,
  MAX_ADDRESSES,
  pointsIn,
  thicknessIn,
} from "../src/main/x1/ipc.ts";
import type { Capture, Laser, LaserStatus } from "../src/main/x1/laser.ts";
import { LaserError } from "../src/main/x1/link.ts";
import {
  type BedCamera,
  type BedHeight,
  MAX_HEIGHTS,
} from "../src/shared/document/bed.ts";
import { History } from "../src/shared/document/history.ts";
import { MATERIALS } from "../src/shared/document/materials.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import type { NestLook } from "../src/shared/nest-look.ts";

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

/** A height, in the calls of the fake laser, only where one is given. */
const given = (height: number | undefined) =>
  height === undefined ? [] : [height];

/** The overview camera's photo that the fake laser took, as the window's document keeps it. */
const TAKEN = "2026-12-05T10:00:00.000Z";

function fakeLaser() {
  const calls: unknown[][] = [];
  /** Whether the X1 still has the overview camera's last photo to make straight again. */
  const last = { kept: true };
  /** The photo that the fake X1 takes, made straight for a thickness. */
  const photoOf = (camera: BedCamera, thickness: number): Capture => ({
    photo: {
      src: "data:image/jpeg;base64,AAAA",
      x: 0,
      y: 0,
      width: 615,
      height: 320,
      taken: TAKEN,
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
  });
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
    | "measureHeights"
    | "straightAgain"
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
    capture: async (camera, thickness, height) => {
      calls.push(["capture", camera, thickness, ...given(height)]);
      if (thickness === 9) {
        throw new LaserError("transfer", "short");
      }
      return photoOf(camera, thickness);
    },
    alignCamera: async (thickness) => {
      calls.push(["align", thickness]);
      return { found: 3, of: 5, off: 0.2, alignment: [67, 33], bedZ: -11 };
    },
    // 3 mm plywood on the honeycomb, 2 mm higher right of 200 mm; nothing the dot
    // reaches beyond 500 mm.
    measureHeights: async (points) => {
      calls.push(["measureHeights", points]);
      if (points.some(([x]) => x > 500)) {
        throw new LaserError(
          "out-of-reach",
          "The red dot doesn't reach that point.",
        );
      }
      return points.map(([x]) => (x > 200 ? 51.31 : 49.31));
    },
    straightAgain: async (taken, height) => {
      calls.push(["straightAgain", taken, height]);
      return last.kept
        ? {
            photo: {
              src: "data:image/jpeg;base64,BBBB",
              x: 0,
              y: 0,
              width: 615,
              height: 320,
              taken,
              camera: "far",
              thickness: 3,
            },
            zone: [
              [
                [0, 0],
                [20, 0],
                [20, 20],
              ],
            ],
            pieces: [],
          }
        : null;
    },
    // Two photos where the user lets the head move, the second cancelled for 5 mm.
    captureMosaic: async (
      area,
      thickness,
      ask,
      progress = () => {},
      height,
    ) => {
      calls.push(
        height === undefined
          ? ["captureMosaic", area, thickness]
          : ["captureMosaic", area, thickness, height],
      );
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
      // The detail photo so far, small, after each photo.
      const so = (done: number) => ({
        src: `data:image/png;base64,${"A".repeat(done * 4)}`,
        x: 10,
        y: 20,
        width: 100,
        height: 50,
        taken: "2026-12-14T10:00:00.000Z",
        camera: "near" as const,
        thickness,
      });
      progress(0, 2);
      progress(1, 2, so(1));
      if (thickness === 5) {
        return { result: "cancelled", done: 1, of: 2 };
      }
      progress(2, 2, so(2));
      return {
        result: "taken",
        capture: await laser.capture("near", thickness),
        stops: 2,
      };
    },
    cancelMosaic: () => {
      calls.push(["cancelMosaic"]);
    },
    // Straight at 49.31 mm where the user lets the head measure, else as given.
    captureMeasured: async (thickness, ask, height, aim) => {
      calls.push([
        "captureMeasured",
        thickness,
        ...given(height),
        ...(aim ? [aim] : []),
      ]);
      const allowed = await ask(photoOf("far", thickness));
      const capture = await laser.capture(
        "far",
        thickness,
        allowed ? 49.31 : height,
      );
      return {
        ...capture,
        measured: allowed
          ? { result: "measured", at: [5, 5], height: 49.31 }
          : { result: "declined", at: [5, 5] },
      };
    },
  };
  return { laser, calls, last };
}

/** A document whose bed keeps heights that the red dot measured, and nothing else. */
const measuredDocument = (heights: readonly BedHeight[]) =>
  applyAll(createDocument(), [
    { type: "set-bed", bed: { shown: true, kept: true, heights } },
  ]).document;

describe("a measurement by the red dot of the X1", () => {
  it("runs only after the user confirms it, which no answer skips", async () => {
    const { ipc, invoke } = fakeIpc();
    const { laser, calls } = fakeLaser();
    const history = new History(createDocument());
    const changes: Document[] = [];
    laserHandlers(ipc, laser, history, (document) => changes.push(document));
    // Without an alert to ask, it never measures.
    assert.deepEqual(await invoke("laser-measure", [[150, 100]]), {
      ok: true,
      value: null,
    });
    const asked = fakeIpc();
    const questions: unknown[] = [];
    laserHandlers(
      asked.ipc,
      laser,
      history,
      (document) => changes.push(document),
      async (move) => {
        questions.push(move);
        return false;
      },
    );
    assert.deepEqual(await asked.invoke("laser-measure", [[150, 100]]), {
      ok: true,
      value: null,
    });
    assert.deepEqual(questions, [{ kind: "measure" }]);
    // Points that aren't ones are refused before anyone is asked.
    for (const raw of [
      undefined,
      "150,100",
      [],
      Array.from({ length: MAX_HEIGHTS + 1 }, () => [150, 100]),
    ]) {
      assert.deepEqual(await asked.invoke("laser-measure", raw), {
        ok: false,
        problem: "input",
        message: "The red dot measures at 1 to 9 points at a time.",
      });
    }
    for (const raw of [
      [150, 100],
      [["150", 100]],
      [[150, Number.NaN]],
      [[150, 100], [300]],
    ]) {
      assert.deepEqual(await asked.invoke("laser-measure", raw), {
        ok: false,
        problem: "input",
        message: "The point is two numbers in mm.",
      });
    }
    assert.equal(questions.length, 1);
    assert.deepEqual(calls, []);
    assert.deepEqual([changes, history.steps.length], [[], 0]);
  });

  it("measures the heights at the points as one step of the user, and lays the overview camera's photo at their mean", async () => {
    const { ipc, invoke } = fakeIpc();
    const { laser, calls, last } = fakeLaser();
    const history = new History(createDocument());
    const changes: Document[] = [];
    laserHandlers(
      ipc,
      laser,
      history,
      (document) => changes.push(document),
      async () => true,
    );
    // No bed yet: the heights alone make one, shown.
    const first = [{ x: 150, y: 100, height: 49.31 }];
    assert.deepEqual(await invoke("laser-measure", [[150, 100]]), {
      ok: true,
      value: { heights: first, height: 49.31, straightened: false },
    });
    assert.deepEqual(history.document.bed, {
      shown: true,
      kept: false,
      heights: first,
    });
    assert.equal(history.steps.at(-1)?.label, "Measure the height");
    assert.deepEqual(history.steps.at(-1)?.author, { kind: "user" });
    assert.equal(changes.length, 1);
    // A photo of the overview camera lies at the heights measured before, which stay.
    await invoke("laser-capture", "far", 3);
    assert.deepEqual(history.document.bed?.heights, first);
    assert.equal(history.steps.at(-1)?.label, "Photograph the bed");
    // Two points: the X1 makes its last photo straight again at their mean.
    const two = [
      { x: 150, y: 100, height: 49.31 },
      { x: 300, y: 120, height: 51.31 },
    ];
    assert.deepEqual(
      await invoke("laser-measure", [
        [150, 100],
        [300, 120],
      ]),
      { ok: true, value: { heights: two, height: 50.31, straightened: true } },
    );
    assert.deepEqual(history.document.bed, {
      shown: true,
      kept: false,
      photo: {
        src: "data:image/jpeg;base64,BBBB",
        x: 0,
        y: 0,
        width: 615,
        height: 320,
        taken: TAKEN,
        camera: "far",
        thickness: 3,
      },
      zone: [
        [
          [0, 0],
          [20, 0],
          [20, 20],
        ],
      ],
      heights: two,
    });
    assert.equal(history.steps.at(-1)?.label, "Measure the height");
    // The X1 no longer has that photo: it stays as it lies, the heights new.
    last.kept = false;
    const before = history.document.bed;
    const right = [{ x: 300, y: 120, height: 51.31 }];
    assert.deepEqual(await invoke("laser-measure", [[300, 120]]), {
      ok: true,
      value: { heights: right, height: 51.31, straightened: false },
    });
    assert.deepEqual(history.document.bed, { ...before, heights: right });
    // A photo of the close camera, which the heights stay with, isn't made straight again.
    last.kept = true;
    await invoke("laser-capture", "near", 3);
    assert.deepEqual(history.document.bed?.heights, right);
    assert.deepEqual(await invoke("laser-measure", [[150, 100]]), {
      ok: true,
      value: { heights: first, height: 49.31, straightened: false },
    });
    assert.equal(history.document.bed?.photo?.camera, "near");
    // The dot fails: no step.
    const steps = history.steps.length;
    assert.deepEqual(await invoke("laser-measure", [[600, 100]]), {
      ok: false,
      problem: "out-of-reach",
      message: "The red dot doesn't reach that point.",
    });
    assert.equal(history.steps.length, steps);
    assert.deepEqual(calls, [
      ["measureHeights", [[150, 100]]],
      ["capture", "far", 3, 49.31],
      [
        "measureHeights",
        [
          [150, 100],
          [300, 120],
        ],
      ],
      ["straightAgain", TAKEN, 50.31],
      ["measureHeights", [[300, 120]]],
      ["straightAgain", TAKEN, 51.31],
      ["capture", "near", 3, 51.31],
      ["measureHeights", [[150, 100]]],
      ["measureHeights", [[600, 100]]],
    ]);
  });

  it("keeps the bed hidden and kept where the user hid and kept it", async () => {
    const { ipc, invoke } = fakeIpc();
    const { laser } = fakeLaser();
    const history = new History(
      applyAll(createDocument(), [
        { type: "set-bed", bed: { shown: false, kept: true } },
      ]).document,
    );
    laserHandlers(
      ipc,
      laser,
      history,
      () => {},
      async () => true,
    );
    await invoke("laser-measure", [[150, 100]]);
    assert.deepEqual(history.document.bed, {
      shown: false,
      kept: true,
      heights: [{ x: 150, y: 100, height: 49.31 }],
    });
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
      { ok: false, problem: "failed", message: "odd" },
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
    // The points where the red dot measures: 1 to 9 of them, each two numbers in mm.
    assert.deepEqual(
      pointsIn([
        [150, 100],
        [-5, 0.5],
      ]),
      [
        [150, 100],
        [-5, 0.5],
      ],
    );
    assert.equal(
      pointsIn(Array.from({ length: MAX_HEIGHTS }, () => [1, 2])).length,
      MAX_HEIGHTS,
    );
    for (const wrong of [
      undefined,
      "150,100",
      { 0: [1, 2], length: 1 },
      [],
      Array.from({ length: MAX_HEIGHTS + 1 }, () => [1, 2]),
    ]) {
      assert.throws(() => pointsIn(wrong), /at 1 to 9 points at a time/);
    }
    for (const wrong of [
      [[1]],
      [[1, 2, 3]],
      [["1", 2]],
      [[1, Number.POSITIVE_INFINITY]],
      [{ x: 1, y: 2 }],
      [null],
    ]) {
      assert.throws(() => pointsIn(wrong), /two numbers in mm/);
    }
    // Where the window aims the red dot: a point, else none.
    assert.deepEqual(aimIn([12.5, 40]), [12.5, 40]);
    assert.equal(aimIn(null), null);
    assert.equal(aimIn(undefined), null);
    for (const wrong of [[1], "1,2", [1, "2"]]) {
      assert.throws(() => aimIn(wrong), /two numbers in mm/);
    }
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
      value: { found: 3, of: 5, off: 0.2, alignment: [67, 33], bedZ: -11 },
    });
    assert.deepEqual(calls, [
      ["capture", "near", 3],
      ["capture", "far", 9],
      ["align", 1.5],
    ]);
  });

  it("take the photo that the phone asks for by the far camera, as thick as the material, else the last", async () => {
    const { ipc, invoke } = fakeIpc();
    const { laser, calls } = fakeLaser();
    const history = new History(createDocument());
    const phone = laserHandlers(ipc, laser, history, () => {});
    // Nothing says a thickness yet: 3 mm.
    assert.equal((await phone.photograph()).ok, true);
    assert.equal(history.document.bed?.photo?.camera, "far");
    // The window took its last photo at 4 mm.
    await invoke("laser-capture", "near", 4);
    await phone.photograph();
    // The layer of the document cuts with the values of birch plywood of 6 mm.
    const plywood = MATERIALS.find(({ id }) => id === "plywood-6");
    history.commit({
      label: "Plywood",
      author: { kind: "user" },
      operations: [
        {
          type: "update-layer",
          id: "layer-1",
          patch: { process: "cut", laser: plywood?.laser.cut },
        },
      ],
    });
    await phone.photograph();
    // The material wins over the last photo of the window.
    await invoke("laser-capture", "near", 9);
    assert.equal((await phone.photograph()).ok, true);
    assert.deepEqual(
      calls.filter(([name]) => name === "capture"),
      [
        ["capture", "far", 3],
        ["capture", "near", 4],
        ["capture", "far", 4],
        ["capture", "far", 6],
        ["capture", "near", 9],
        ["capture", "far", 6],
      ],
    );
  });

  it("take a photo with its height, measured once the user lets the head move", async () => {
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
    // Declined, with no height measured before: straight for the thickness of the field.
    assert.deepEqual(await invoke("laser-capture-measured", 4), {
      ok: true,
      value: {
        ...shot,
        measured: { result: "declined", at: [5, 5] },
        height: null,
      },
    });
    assert.equal(history.steps.at(-1)?.label, "Photograph the bed");
    assert.equal("heights" in (history.document.bed ?? {}), false);
    // Measured: the photo lies at the height of its point, which the bed keeps; the
    // red dot aims at the middle of the design that the window names.
    answer = true;
    const measured = [{ x: 5, y: 5, height: 49.31 }];
    assert.deepEqual(await invoke("laser-capture-measured", 4, [120, 80]), {
      ok: true,
      value: {
        ...shot,
        measured: { result: "measured", at: [5, 5], height: 49.31 },
        height: 49.31,
      },
    });
    assert.equal(history.document.bed?.photo?.thickness, 4);
    assert.equal(history.document.bed?.photo?.camera, "far");
    assert.deepEqual(history.document.bed?.heights, measured);
    // What it was measured on, as capture_bed keeps it, so that the tool lies a later
    // photo of the same material on the same bed at it without measuring again.
    assert.deepEqual(history.document.bed?.measuredOn, {
      height: 49.31,
      material: null,
      thickness: 4,
      pieces: [{ x: 0, y: 0, width: 10, height: 10 }],
    });
    assert.equal(changes.length, 2);
    assert.equal(
      history.steps.at(-1)?.label,
      "Photograph the bed and measure its height",
    );
    // Declined, the photo lies at the height measured before, which stays.
    answer = false;
    assert.deepEqual(
      ((await invoke("laser-capture-measured", 4)) as { value: unknown }).value,
      {
        ...shot,
        measured: { result: "declined", at: [5, 5] },
        height: 49.31,
      },
    );
    assert.deepEqual(history.document.bed?.heights, measured);
    assert.equal(history.document.bed?.measuredOn?.height, 49.31);
    assert.equal(history.steps.at(-1)?.label, "Photograph the bed");
    // A thickness that isn't one is refused before anyone is asked.
    assert.equal(
      ((await invoke("laser-capture-measured", "4")) as { ok: boolean }).ok,
      false,
    );
    // An aim that isn't a point is refused too.
    assert.equal(
      ((await invoke("laser-capture-measured", 4, [1])) as { ok: boolean }).ok,
      false,
    );
    assert.deepEqual(calls, [
      ["captureMeasured", 4],
      ["capture", "far", 4],
      ["captureMeasured", 4, [120, 80]],
      ["capture", "far", 4, 49.31],
      ["captureMeasured", 4, 49.31],
      ["capture", "far", 4, 49.31],
    ]);
    // Several heights measured before: the photo starts at their mean, and the one
    // that it measures takes their place.
    const several = fakeIpc();
    const severalLaser = fakeLaser();
    const measuredBefore = new History({
      ...measuredDocument([
        { x: 150, y: 100, height: 49.31 },
        { x: 300, y: 120, height: 51.31 },
      ]),
      material: { id: "poplar-3", name: "Poplar plywood 3 mm" },
    });
    laserHandlers(
      several.ipc,
      severalLaser.laser,
      measuredBefore,
      () => {},
      async () => true,
    );
    assert.equal(
      (
        (await several.invoke("laser-capture-measured", 3)) as {
          value: { height: number };
        }
      ).value.height,
      49.31,
    );
    assert.deepEqual(measuredBefore.document.bed?.heights, measured);
    assert.equal(measuredBefore.document.bed?.measuredOn?.material, "poplar-3");
    assert.equal(measuredBefore.document.bed?.kept, true);
    assert.deepEqual(severalLaser.calls[0], ["captureMeasured", 3, 50.31]);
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
    // The heights measured before stay with the detail photo, which lies at them.
    const heights = [{ x: 150, y: 100, height: 49.31 }];
    const history = new History(measuredDocument(heights));
    const asked: unknown[] = [];
    let answer = false;
    const looks: (NestLook | null)[] = [];
    laserHandlers(
      ipc,
      laser,
      history,
      () => {},
      async (move) => {
        asked.push(move);
        return answer;
      },
      () => MATERIALS,
      () => 0,
      (look) => looks.push(look),
    );
    assert.deepEqual(await invoke("laser-capture-mosaic", 3, null), {
      ok: true,
      value: { result: "declined" },
    });
    // Declined, the canvas shows nothing.
    assert.equal(looks.length, 0);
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
    assert.equal(history.steps.at(-1)?.label, "Take a detail photo");
    assert.deepEqual(history.steps.at(-1)?.author, { kind: "user" });
    assert.deepEqual(history.document.bed?.heights, heights);
    assert.equal(history.document.bed?.kept, true);
    assert.deepEqual(sent, [
      ["laser-mosaic-progress", 0, 2],
      ["laser-mosaic-progress", 1, 2],
      ["laser-mosaic-progress", 2, 2],
    ]);
    // The canvas showed the detail photo as it grew, as the bed's photo under the
    // drawing, and then the drawing again, with the detail photo under it.
    assert.deepEqual(
      looks.map((look) =>
        look?.kind === "mosaic"
          ? [
              look.done,
              look.of,
              look.window,
              look.document.bed?.photo?.src.length,
              look.document.bed?.heights,
            ]
          : look,
      ),
      [[1, 2, true, 26, heights], [2, 2, true, 30, heights], null],
    );
    // Cancelled, the bed photo stays.
    const steps = history.steps.length;
    looks.length = 0;
    assert.deepEqual(await invoke("laser-capture-mosaic", 5, undefined), {
      ok: true,
      value: { result: "cancelled", done: 1, of: 2 },
    });
    assert.equal(history.steps.length, steps);
    assert.deepEqual(
      looks.map((look) => look?.kind ?? null),
      ["mosaic", null],
    );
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
      ["captureMosaic", null, 3, 49.31],
      ["captureMosaic", area, 3, 49.31],
      ["capture", "near", 3],
      ["captureMosaic", null, 5, 49.31],
      ["cancelMosaic"],
    ]);
    assert.equal(asked.length, 3);
    // Without a canvas to show it, the photos are taken all the same.
    const bare = fakeIpc();
    laserHandlers(
      bare.ipc,
      fakeLaser().laser,
      new History(createDocument()),
      () => {},
      async () => true,
    );
    assert.equal(
      (
        (await bare.invoke("laser-capture-mosaic", 3, null)) as {
          value: { result: string };
        }
      ).value.result,
      "taken",
    );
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

  it("lays a photo and a measurement under the plate that the window shows", async () => {
    const { ipc, invoke } = fakeIpc();
    const { laser } = fakeLaser();
    const history = new History(
      applyAll(createDocument({ width: 100, height: 100 }), [
        { type: "set-plates", plates: 3 },
      ]).document,
    );
    let shown = 2;
    laserHandlers(
      ipc,
      laser,
      history,
      () => {},
      async () => true,
      () => MATERIALS,
      () => shown,
    );
    // Heights alone, without a photo, lie under the plate shown.
    await invoke("laser-measure", [[50, 50]]);
    assert.equal(history.document.bed?.plate, 2);
    await invoke("laser-capture", "far", 3);
    assert.equal(history.document.bed?.plate, 2);
    // Measured on another plate, the photo made straight again goes there with them.
    shown = 0;
    await invoke("laser-measure", [[50, 50]]);
    assert.equal(history.document.bed?.photo?.camera, "far");
    assert.equal(history.document.bed?.plate, undefined);
  });
});
