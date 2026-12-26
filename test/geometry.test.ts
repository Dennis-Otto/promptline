import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type * as Electron from "electron";
import {
  GEOMETRY_LONGEST,
  GEOMETRY_TIMEOUT,
  PICTURE_TIMEOUT,
  pageCompare,
  pageGeometry,
  pagePicture,
  SHARPEN_TIMEOUT,
} from "../src/main/geometry.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { LATE, PAGE_TIMEOUT } from "../src/main/page.ts";
import {
  type CarriedDocument,
  MISSED_BASE,
} from "../src/shared/document/carried.ts";
import {
  COMPARE_MODES,
  type CompareAnswer,
  type CompareRequest,
} from "../src/shared/document/compare.ts";
import { History } from "../src/shared/document/history.ts";
import {
  type Bounds,
  boxOfIds,
  boxReport,
} from "../src/shared/document/measure.ts";
import {
  DocumentError,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { apply } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import type { GeometryRequest } from "../src/shared/geometry-request.ts";

/**
 * A fake window with its page, and the channels of IPC on which the page answers and
 * says that it is still at work.
 */
function fakePage(state: { destroyed?: boolean; loading?: boolean } = {}) {
  type Listener = (...args: unknown[]) => void;
  const sent: unknown[][] = [];
  const channels = new Map<string, Set<Listener>>();
  const on = (channel: string) => {
    const listeners = channels.get(channel) ?? new Set<Listener>();
    channels.set(channel, listeners);
    return listeners;
  };
  const webContents = {
    isLoading: () => state.loading ?? false,
    send: (...args: unknown[]) => sent.push(args),
  };
  const page = {
    isDestroyed: () => state.destroyed ?? false,
    webContents,
  } as unknown as Electron.BrowserWindow;
  const ipc = {
    on: (channel: string, listener: Listener) => on(channel).add(listener),
    removeListener: (channel: string, listener: Listener) =>
      on(channel).delete(listener),
  } as unknown as Pick<Electron.IpcMain, "on" | "removeListener">;
  /** Sends to the listeners of the channels that end so. */
  const to =
    (end: string) =>
    (sender: unknown, ...args: unknown[]) => {
      for (const [channel, listeners] of channels) {
        if (channel.endsWith(end)) {
          for (const listener of [...listeners]) {
            listener({ sender }, ...args);
          }
        }
      }
    };
  const count = (end: string) =>
    [...channels]
      .filter(([channel]) => channel.endsWith(end))
      .reduce((sum, [, listeners]) => sum + listeners.size, 0);
  // The listeners of the answers, and of all channels.
  const answers = {
    get size() {
      return count("-answer");
    },
  };
  const listening = () => count("");
  return {
    page,
    webContents,
    ipc,
    sent,
    answer: to("-answer"),
    progress: to("-progress"),
    answers,
    listening,
  };
}

const request: GeometryRequest = {
  kind: "combine",
  ids: ["star", "circle"],
  op: "union",
};
const document = welcomeDocument();

describe("the geometry of the window", () => {
  it("sends the request with the document, and takes the step of that page", async () => {
    const fake = fakePage();
    const ask = pageGeometry(fake.ipc, () => fake.page);
    const asked = ask(request, document);
    assert.deepEqual(fake.sent, [["geometry", { id: 1, request, document }]]);
    // Another page, or another request, changes nothing yet.
    fake.answer({}, 1, null);
    fake.answer(fake.webContents, 2, null);
    assert.equal(fake.answers.size, 1);
    const step = { label: "Unite 2 objects", operations: [] };
    fake.answer(fake.webContents, 1, step);
    assert.deepEqual(await asked, step);
    assert.equal(fake.answers.size, 0);
    // What was traced of a picture comes with the step.
    const traced = { ...step, traced: { what: "shape" } };
    const tracing = ask(request, document);
    fake.answer(fake.webContents, 2, traced);
    assert.deepEqual(await tracing, traced);
    // An answer of another shape counts as nothing to change; why not, in the page's words.
    const again = ask(request, document);
    fake.answer(fake.webContents, 3, { label: 3 });
    assert.equal(await again, null);
    const refused = ask(request, document);
    fake.answer(fake.webContents, 4, { unavailable: "ISNet didn't come" });
    assert.deepEqual(await refused, { unavailable: "ISNet didn't come" });
  });

  it("says why where there is no window, or it doesn't answer in time", async () => {
    for (const page of [
      () => null,
      () => fakePage({ destroyed: true }).page,
      () => fakePage({ loading: true }).page,
    ]) {
      assert.deepEqual(
        await pageGeometry(fakePage().ipc, page)(request, document),
        {
          unavailable: "the window of Promptline isn't open",
        },
      );
    }
    const silent = fakePage();
    assert.deepEqual(
      await pageGeometry(silent.ipc, () => silent.page, 5)(request, document),
      {
        unavailable:
          "the window didn't answer within 0.005 s, as the shapes are too detailed for one step: take fewer at once, or simpler ones",
      },
    );
    assert.equal(silent.answers.size, 0);
  });

  it("gives the window a quarter of an hour where the model makes a picture sharp, else the minute", async () => {
    assert.equal(SHARPEN_TIMEOUT, 15 * 60_000);
    const silent = fakePage();
    const ask = pageGeometry(silent.ipc, () => silent.page, 5, 1000, 6);
    for (const [asked, why] of [
      [
        { kind: "upscale", ids: ["a"], factor: 2, method: "model" },
        "the window didn't make the picture within 0.0001 minutes",
      ],
      [
        { kind: "ppi", ids: ["a"], width: 9, height: 9, method: "model" },
        "the window didn't make the picture within 0.0001 minutes",
      ],
      [
        { kind: "ppi", ids: ["a"], width: 9, height: 9, method: "local" },
        "the window didn't make the picture within 0.005 s",
      ],
      // ISNet downloads the first time it cuts a subject out.
      [
        {
          kind: "background",
          ids: ["a"],
          tolerance: 0.1,
          upscale: 1,
          method: "auto",
        },
        "the window didn't make the picture within 0.0001 minutes",
      ],
      [
        {
          kind: "background",
          ids: ["a"],
          tolerance: 0.1,
          upscale: 1,
          method: "plain",
        },
        "the window didn't make the picture within 0.005 s",
      ],
      // The model of line drawings downloads the first time, and draws on the processor.
      [
        { kind: "lines", ids: ["a"] },
        "the window didn't make the picture within 0.0001 minutes",
      ],
      // SAM downloads the first time, and sees the picture on the processor.
      [
        { kind: "object", ids: ["a"], point: [0.5, 0.5], part: "whole" },
        "the window didn't make the picture within 0.0001 minutes",
      ],
    ] as const) {
      assert.deepEqual(await ask(asked as GeometryRequest, document), {
        unavailable: why,
      });
    }
  });

  it("gives the window a minute for geometry, as detailed shapes take CanvasKit some seconds", () => {
    assert.equal(GEOMETRY_TIMEOUT, 60_000);
    assert.ok(GEOMETRY_TIMEOUT > PAGE_TIMEOUT);
    // Ten minutes at most while it says that it is still at work.
    assert.equal(GEOMETRY_LONGEST, 600_000);
  });

  it("waits on while the page says that it is still at work, up to the longest time", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const fake = fakePage();
    const ask = pageGeometry(fake.ipc, () => fake.page, 100, 1000);
    const asked = ask(request, document);
    for (let n = 0; n < 5; n += 1) {
      t.mock.timers.tick(80);
      fake.progress(fake.webContents, 1);
    }
    // Another page, or another request, says nothing of this one.
    t.mock.timers.tick(80);
    fake.progress({}, 1);
    fake.progress(fake.webContents, 2);
    t.mock.timers.tick(10);
    const step = { label: "Unite 2 objects", operations: [] };
    fake.answer(fake.webContents, 1, step);
    assert.deepEqual(await asked, step);
    assert.equal(fake.listening(), 0);
    // Said again and again, it gets no more than the longest time.
    const long = ask(request, document);
    for (let n = 0; n < 13; n += 1) {
      t.mock.timers.tick(80);
      fake.progress(fake.webContents, 2);
    }
    assert.deepEqual(await long, {
      unavailable:
        "the window was still at work after 1 s, as the shapes are too detailed for one step: take fewer at once, or simpler ones",
    });
    // A page that says nothing for longer than its time gets no more.
    const quiet = ask(request, document);
    t.mock.timers.tick(80);
    fake.progress(fake.webContents, 3);
    t.mock.timers.tick(100);
    assert.deepEqual(await quiet, {
      unavailable:
        "the window didn't answer within 0.1 s, as the shapes are too detailed for one step: take fewer at once, or simpler ones",
    });
    assert.equal(fake.listening(), 0);
  });

  it("gives the window half a minute for a picture, as pictures asked at once wait for each other", async () => {
    assert.equal(PICTURE_TIMEOUT, 30_000);
    assert.ok(PICTURE_TIMEOUT > PAGE_TIMEOUT);
    const silent = fakePage();
    assert.deepEqual(
      await pagePicture(silent.ipc, () => silent.page, 5)(document, 300),
      { unavailable: LATE },
    );
  });
});

describe("the picture of the window", () => {
  it("sends the document with the density, and takes the PNG or why not", async () => {
    const fake = fakePage();
    const ask = pagePicture(fake.ipc, () => fake.page);
    const asked = ask(document, 300);
    assert.deepEqual(fake.sent, [
      ["picture", { id: 1, document, dpi: 300, look: false }],
    ]);
    const png = new Uint8Array([137, 80]);
    fake.answer(fake.webContents, 1, png);
    assert.equal(await asked, png);
    const refused = ask(document, 300);
    fake.answer(fake.webContents, 2, "too large");
    assert.deepEqual(await refused, { unavailable: "too large" });
    const odd = ask(document, 300);
    fake.answer(fake.webContents, 3, { bytes: [] });
    assert.deepEqual(await odd, { unavailable: "the window drew no picture" });
    // As it looks made in its material, for the phone.
    const look = ask(document, 100, true);
    assert.deepEqual(fake.sent.at(-1), [
      "picture",
      { id: 4, document, dpi: 100, look: true },
    ]);
    fake.answer(fake.webContents, 4, png);
    assert.equal(await look, png);
    // A region of it alone, as outlines, for the agent to look closely.
    const view = {
      region: { x: 10, y: 20, width: 30, height: 30 },
      outline: true,
    };
    const close = ask(document, 600, false, view);
    assert.deepEqual(fake.sent.at(-1), [
      "picture",
      { id: 5, document, dpi: 600, look: false, view },
    ]);
    fake.answer(fake.webContents, 5, png);
    assert.equal(await close, png);
    assert.equal(fake.answers.size, 0);
  });
});

describe("the document of a request to the window", () => {
  /** A patch that the fake page takes as on a document that it has, or not. */
  const patch: CarriedDocument = {
    tab: 1,
    base: 7,
    patch: { keys: [], fields: {}, objects: [], removed: [] },
  };
  const settled = () => new Promise((resolve) => setImmediate(resolve));

  it("goes as the carry makes it, and whole again where the page hadn't the one patched", async () => {
    const fake = fakePage();
    const carried: unknown[] = [];
    const ask = pagePicture(
      fake.ipc,
      () => fake.page,
      1000,
      (asked) => {
        carried.push(asked);
        return patch;
      },
    );
    const png = new Uint8Array([137, 80]);
    const first = ask(document, 300);
    assert.deepEqual(carried, [document]);
    assert.deepEqual(fake.sent, [
      ["picture", { id: 1, ...patch, dpi: 300, look: false }],
    ]);
    fake.answer(fake.webContents, 1, png);
    assert.equal(await first, png);
    // The page hadn't it: whole, once.
    const second = ask(document, 300);
    fake.answer(fake.webContents, 2, MISSED_BASE);
    await settled();
    assert.deepEqual(fake.sent.at(-1), [
      "picture",
      { id: 3, document, dpi: 300, look: false },
    ]);
    fake.answer(fake.webContents, 3, png);
    assert.equal(await second, png);
    // Why else it drew none comes back as it is.
    const third = ask(document, 300);
    fake.answer(fake.webContents, 4, "too large");
    assert.deepEqual(await third, { unavailable: "too large" });
    assert.equal(fake.sent.length, 4);
    // A carry that gives the document whole sends it so, once.
    const whole = pagePicture(
      fake.ipc,
      () => fake.page,
      1000,
      (asked) => ({
        document: asked,
      }),
    );
    const fourth = whole(document, 300);
    fake.answer(fake.webContents, 1, MISSED_BASE);
    assert.deepEqual(await fourth, { unavailable: MISSED_BASE });
  });

  it("carries the document of a comparison the same way", async () => {
    const fake = fakePage();
    const ask = pageCompare(
      fake.ipc,
      () => fake.page,
      GEOMETRY_TIMEOUT,
      () => patch,
    );
    const compared: CompareRequest = {
      id: "photo",
      modes: ["grey"],
      view: "whole",
      size: 256,
    };
    const asked = ask(compared, document);
    assert.deepEqual(fake.sent, [
      ["compare", { id: 1, request: compared, ...patch }],
    ]);
    fake.answer(fake.webContents, 1, MISSED_BASE);
    await settled();
    assert.deepEqual(fake.sent.at(-1), [
      "compare",
      { id: 2, request: compared, document },
    ]);
    fake.answer(fake.webContents, 2, "no picture");
    assert.deepEqual(await asked, { unavailable: "no picture" });
  });

  it("carries the document of the geometry the same way", async () => {
    const fake = fakePage();
    const ask = pageGeometry(
      fake.ipc,
      () => fake.page,
      GEOMETRY_TIMEOUT,
      GEOMETRY_LONGEST,
      SHARPEN_TIMEOUT,
      () => patch,
    );
    const asked = ask(request, document);
    assert.deepEqual(fake.sent, [["geometry", { id: 1, request, ...patch }]]);
    fake.answer(fake.webContents, 1, MISSED_BASE);
    await settled();
    assert.deepEqual(fake.sent.at(-1), [
      "geometry",
      { id: 2, request, document },
    ]);
    fake.answer(fake.webContents, 2, null);
    assert.equal(await asked, null);
  });
});

describe("the comparison of the window", () => {
  it("sends the request with the document, and takes the previews or why not", async () => {
    const fake = fakePage();
    const ask = pageCompare(fake.ipc, () => fake.page);
    const asked: CompareRequest = {
      id: "photo",
      modes: ["grey"],
      view: "whole",
      size: 256,
    };
    const compared = ask(asked, document);
    assert.deepEqual(fake.sent, [
      ["compare", { id: 1, request: asked, document }],
    ]);
    const answer: CompareAnswer = {
      lines: 10,
      raster: { mode: "grey" },
      area: { x: 0, y: 0, width: 10, height: 10 },
      whole: true,
      previews: [{ mode: "grey", png: new Uint8Array([137, 80]) }],
    };
    fake.answer(fake.webContents, 1, answer);
    assert.equal(await compared, answer);
    const refused = ask(asked, document);
    fake.answer(fake.webContents, 2, "Promptline can't read this picture.");
    assert.deepEqual(await refused, {
      unavailable: "Promptline can't read this picture.",
    });
    const odd = ask(asked, document);
    fake.answer(fake.webContents, 3, { previews: [] });
    assert.deepEqual(await odd, { unavailable: "the window compared nothing" });
    assert.equal(fake.answers.size, 0);
  });
});

describe("the tools of geometry", () => {
  function workspace(
    geometry?: Workspace["geometry"],
    document = welcomeDocument(),
  ) {
    const space: Workspace = {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
      ...(geometry ? { geometry } : {}),
    };
    const call = (name: string, args: Record<string, unknown>) => {
      const tool = TOOLS.find((each) => each.name === name);
      assert.ok(tool, name);
      return tool.run(space, args as never) as Promise<unknown>;
    };
    return { space, call };
  }

  it("ask the window to outline the strokes of shapes", async () => {
    const asked: GeometryRequest[] = [];
    const { call } = workspace(async (request) => {
      asked.push(request);
      return { label: "Outline the stroke of 1 object(s)", operations: [] };
    });
    assert.deepEqual(await call("outline_stroke", { ids: ["Frame"] }), {
      added: [],
    });
    assert.deepEqual(asked, [{ kind: "stroke", ids: ["frame"] }]);
  });

  it("commit the step of the window as one of the agent, the shapes named by names", async () => {
    const asked: GeometryRequest[] = [];
    const { space, call } = workspace(async (request) => {
      asked.push(request);
      if (request.kind === "contour") {
        return { label: "Offset 1 object(s) by -2 mm", operations: [] };
      }
      return {
        label: "Unite 2 objects",
        operations: [
          { type: "remove-object", id: "star" },
          {
            type: "add-object",
            layer: "engrave",
            index: 0,
            object: {
              ...(welcomeDocument().objects.star as DrawObject),
              id: "path-1",
            },
          },
        ],
      };
    });
    assert.deepEqual(
      await call("combine_shapes", { ids: ["Star", "circle"], op: "union" }),
      {
        added: ["path-1"],
        box: boxReport(boxOfIds(space.history.document, ["path-1"]) as Bounds),
      },
    );
    assert.deepEqual(asked, [
      { kind: "combine", ids: ["star", "circle"], op: "union" },
    ]);
    assert.equal(space.history.steps.at(-1)?.label, "Unite 2 objects");
    assert.deepEqual(space.history.steps.at(-1)?.author, {
      kind: "agent",
      client: "Test agent",
    });
    await call("add_contour", { ids: ["frame"], distance: -2 });
    assert.deepEqual(asked.at(-1), {
      kind: "contour",
      ids: ["frame"],
      distance: -2,
    });
  });

  it("cut the holes of a contour where asked, and say how many the contours keep", async () => {
    const asked: GeometryRequest[] = [];
    // The window's contour of a ring: an outline with a hole, as a picture's with holes is.
    const { call } = workspace(async (request) => {
      asked.push(request);
      return {
        label: "Offset 1 object(s) by 2 mm",
        operations: [
          {
            type: "add-object",
            layer: "engrave",
            index: 1,
            object: {
              id: `ring-${asked.length}`,
              kind: "path",
              name: "Star contour",
              transform: [1, 0, 0, 1, 0, 0],
              style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
              process: null,
              d: "M0 0 L30 0 L30 30 L0 30 Z M10 10 L10 20 L20 20 L20 10 Z",
            },
          },
        ],
      };
    });
    const made = (await call("add_contour", {
      ids: ["star"],
      distance: 2,
      holes: true,
    })) as { added: string[]; holes: number };
    assert.deepEqual(made.added, ["ring-1"]);
    assert.equal(made.holes, 1);
    assert.deepEqual(asked.at(-1), {
      kind: "contour",
      ids: ["star"],
      distance: 2,
      holes: true,
    });
    // Without holes: the outer outline alone, and no count.
    const outer = (await call("add_contour", {
      ids: ["star"],
      distance: 2,
      holes: false,
    })) as Record<string, unknown>;
    assert.equal("holes" in outer, false);
    assert.deepEqual(asked.at(-1), {
      kind: "contour",
      ids: ["star"],
      distance: 2,
      holes: false,
    });
  });

  it("say why where the window can't, nothing changes, or there is no window", async () => {
    const nothing = workspace(async () => null);
    await assert.rejects(
      nothing.call("combine_shapes", {
        ids: ["star", "circle"],
        op: "intersect",
      }),
      /Nothing would change/,
    );
    const closed = workspace(async () => ({
      unavailable: "the window is gone",
    }));
    await assert.rejects(
      closed.call("add_contour", { ids: ["star"], distance: 2 }),
      /can't be computed: the window is gone/,
    );
    const alone = workspace();
    await assert.rejects(
      alone.call("add_contour", { ids: ["star"], distance: 2 }),
      DocumentError,
    );
  });

  it("trace a picture into a drawing through the window", async () => {
    const PIXEL =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAAAJRU5ErkJggg==";
    const withPicture = apply(welcomeDocument(), {
      type: "add-object",
      layer: "engrave",
      index: 0,
      object: {
        id: "photo",
        kind: "image",
        name: "Photo",
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: 10,
        height: 10,
        src: PIXEL,
      } as never,
    }).document;
    const asked: GeometryRequest[] = [];
    const { space, call } = workspace(async (request) => {
      asked.push(request);
      return {
        label: "Trace Photo",
        operations: [
          {
            type: "add-object",
            layer: "engrave",
            index: 1,
            object: {
              id: `path-${asked.length}`,
              kind: "path",
              name: "Photo traced",
              transform: [1, 0, 0, 1, 0, 0],
              style: { fill: "#000000", stroke: null, strokeWidth: 0 },
              process: null,
              d: "M0 0 L1 0 L1 1 Z",
            },
          },
        ],
      };
    }, withPicture);
    assert.deepEqual(await call("trace_picture", { id: "Photo" }), {
      id: "path-1",
    });
    await call("trace_picture", { id: "photo", threshold: 200, specks: 0.5 });
    assert.deepEqual(await call("trace_picture", { id: "photo", colors: 4 }), {
      id: "path-3",
      ids: ["path-3"],
    });
    assert.deepEqual(asked, [
      { kind: "trace", ids: ["photo"], threshold: null },
      { kind: "trace", ids: ["photo"], threshold: 200, speck: 0.5 },
      { kind: "trace", ids: ["photo"], threshold: null, colors: 4 },
    ]);
    assert.ok(space.history.document.objects["path-1"]);
    await assert.rejects(
      call("trace_picture", { id: "star" }),
      /only a picture is traced/,
    );
    const nothing = workspace(async () => null, withPicture);
    await assert.rejects(
      nothing.call("trace_picture", { id: "photo" }),
      /Nothing in Photo is dark enough/,
    );
    await assert.rejects(
      nothing.call("trace_picture", { id: "photo", colors: 3 }),
      /shows but white paper/,
    );
  });

  it("engrave a picture in raster through the window, or put it back", async () => {
    const PIXEL =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    const withPicture = apply(welcomeDocument(), {
      type: "add-object",
      layer: "engrave",
      index: 0,
      object: {
        id: "photo",
        kind: "image",
        name: "Photo",
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: 10,
        height: 10,
        src: PIXEL,
      } as never,
    }).document;
    const asked: GeometryRequest[] = [];
    // The window engraves as asked, or brings the picture back as it came.
    const { space, call } = workspace(async (request) => {
      asked.push(request);
      const raster = request.kind === "engrave" ? request.raster : null;
      return {
        label: "Engrave Photo",
        operations: [
          {
            type: "update-object",
            id: "photo",
            patch: raster
              ? { raster, original: PIXEL }
              : { raster: undefined, original: undefined },
          },
        ],
      };
    }, withPicture);
    const raster = () =>
      space.history.document.objects.photo?.kind === "image" &&
      space.history.document.objects.photo.raster;
    assert.deepEqual(
      await call("engrave_picture", { id: "Photo", mode: "atkinson" }),
      { id: "photo", mode: "atkinson", raster: { mode: "atkinson" } },
    );
    assert.deepEqual(raster(), { mode: "atkinson" });
    await call("engrave_picture", {
      id: "photo",
      mode: "threshold",
      threshold: 100,
    });
    assert.deepEqual(
      await call("engrave_picture", { id: "photo", mode: "none" }),
      {
        id: "photo",
        mode: "none",
      },
    );
    assert.equal(raster(), undefined);
    // Optimised for a laser at once, on a dark material, with a number changed, at
    // lines of its own; optimised anew, it keeps those lines.
    assert.deepEqual(
      await call("engrave_picture", {
        id: "photo",
        optimize: "dark",
        sharpen: 2,
        linesPerMm: 20,
      }),
      {
        id: "photo",
        mode: "floyd-steinberg",
        raster: {
          mode: "floyd-steinberg",
          levels: true,
          sharpen: 2,
          contrast: 15,
          gamma: 1.3,
          invert: true,
          linesPerMm: 20,
        },
      },
    );
    await call("engrave_picture", {
      id: "photo",
      optimize: "light",
      mode: "ordered",
    });
    assert.deepEqual(raster(), {
      mode: "ordered",
      levels: true,
      sharpen: 1,
      contrast: 15,
      gamma: 1.3,
      linesPerMm: 20,
    });
    // A number alone changes that number and keeps the rest; reset takes the
    // adjustments back first; another mode keeps them.
    await call("engrave_picture", { id: "photo", contrast: 20 });
    assert.deepEqual(raster(), {
      mode: "ordered",
      levels: true,
      sharpen: 1,
      contrast: 20,
      gamma: 1.3,
      linesPerMm: 20,
    });
    await call("engrave_picture", { id: "photo", reset: true, brightness: 5 });
    assert.deepEqual(raster(), {
      mode: "ordered",
      levels: true,
      linesPerMm: 20,
      brightness: 5,
    });
    await call("engrave_picture", { id: "photo", mode: "halftone", cell: 1.5 });
    assert.deepEqual(raster(), {
      mode: "halftone",
      levels: true,
      linesPerMm: 20,
      brightness: 5,
      cell: 1.5,
    });
    // As it came, a number alone engraves it in the dots of Floyd and Steinberg.
    await call("engrave_picture", { id: "photo", mode: "none" });
    await call("engrave_picture", { id: "photo", reset: true, contrast: 20 });
    assert.deepEqual(raster(), { mode: "floyd-steinberg", contrast: 20 });
    assert.deepEqual(asked.slice(0, 3), [
      { kind: "engrave", ids: ["photo"], raster: { mode: "atkinson" } },
      {
        kind: "engrave",
        ids: ["photo"],
        raster: { mode: "threshold", threshold: 100 },
      },
      { kind: "engrave", ids: ["photo"], raster: null },
    ]);
    // Only a picture; and a picture that is as it came says so.
    await assert.rejects(
      call("engrave_picture", { id: "star", mode: "grey" }),
      /no picture/,
    );
    const nothing = workspace(async () => null, withPicture);
    await assert.rejects(
      nothing.call("engrave_picture", { id: "photo", mode: "none" }),
      /Photo shows its picture as it came already/,
    );
  });

  it("compare the raster methods of a picture in the window, which shows them for the user to pick", async () => {
    const PIXEL =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    const withPicture = apply(welcomeDocument(), {
      type: "add-object",
      layer: "engrave",
      index: 0,
      object: {
        id: "photo",
        kind: "image",
        name: "Photo",
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: 400,
        height: 300,
        src: PIXEL,
      } as never,
    }).document;
    const asked: CompareRequest[] = [];
    let answer: Awaited<ReturnType<NonNullable<Workspace["compare"]>>> = {
      unavailable: "the window can't read the picture",
    };
    const space: Workspace = {
      history: new History(withPicture),
      client: "Test agent",
      changed: () => {},
      compare: async (request, shown) => {
        assert.equal(shown, space.history.document);
        asked.push(request);
        return answer;
      },
    };
    const call = (args: Record<string, unknown>, at: Workspace = space) =>
      (TOOLS.find((each) => each.name === "compare_engraving")?.run(
        at,
        args as never,
      ) ?? Promise.reject(new Error("no tool"))) as Promise<unknown>;
    await assert.rejects(call({ id: "star" }), /no picture/);
    await assert.rejects(
      call({ id: "Photo" }, { ...space, compare: undefined }),
      /takes the window of Promptline/,
    );
    await assert.rejects(
      call({ id: "Photo" }),
      /can't be compared: the window can't read the picture\.$/,
    );
    assert.deepEqual(asked, [
      { id: "photo", modes: COMPARE_MODES, view: "whole", size: 256 },
    ]);
    answer = {
      lines: 10,
      raster: { mode: "grey" },
      area: { x: 0, y: 0, width: 400, height: 300 },
      whole: true,
      previews: [],
    };
    await assert.rejects(call({ id: "photo" }), /stopped before the first/);
    // Whole, as it came: each preview an image, in their order.
    const png = (byte: number) => new Uint8Array([137, byte]);
    answer = {
      ...answer,
      previews: [
        { mode: "grey", png: png(1) },
        { mode: "halftone", png: png(2) },
      ],
    };
    assert.deepEqual(
      await call({ id: "photo", modes: ["grey", "grey", "halftone"] }),
      {
        image: png(1),
        more: [{ image: png(2) }],
        text: "Photo engraved at 10 lines per mm, whole, in this order: 1 grey, 2 halftone; as it came. The window shows them in its sheet Compare, where the user picks one; engrave_picture with that mode applies it.",
      },
    );
    assert.deepEqual(asked.at(-1)?.modes, ["grey", "halftone"]);
    // The middle of a large picture at its real dots, with its adjustments.
    answer = {
      ...answer,
      raster: { mode: "stucki", brightness: 20, linesPerMm: 10 },
      area: { x: 118.35, y: 88.76, width: 163.3, height: 122.47 },
      whole: false,
      previews: [{ mode: "stucki", png: png(3) }],
    };
    const detail = (await call({
      id: "photo",
      modes: ["stucki"],
      view: "detail",
      size: 128,
    })) as { text: string; more: unknown[] };
    assert.deepEqual(asked.at(-1), {
      id: "photo",
      modes: ["stucki"],
      view: "detail",
      size: 128,
    });
    assert.deepEqual(detail.more, []);
    assert.match(
      detail.text,
      /its middle at the real dots, in this order: 1 stucki; with \{"brightness":20,"linesPerMm":10\}, of its middle 163\.3 × 122\.5 mm, as it is large\./,
    );
  });
});
