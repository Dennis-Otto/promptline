import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type * as Electron from "electron";
import {
  GEOMETRY_TIMEOUT,
  pageGeometry,
  pagePicture,
} from "../src/main/geometry.ts";
import { TOOLS, type Workspace } from "../src/main/mcp/tools.ts";
import { PAGE_TIMEOUT } from "../src/main/page.ts";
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

/** A fake window with its page, and the channel of IPC that the page answers on. */
function fakePage(state: { destroyed?: boolean; loading?: boolean } = {}) {
  type Listener = (...args: unknown[]) => void;
  const sent: unknown[][] = [];
  const answers = new Set<Listener>();
  const webContents = {
    isLoading: () => state.loading ?? false,
    send: (...args: unknown[]) => sent.push(args),
  };
  const page = {
    isDestroyed: () => state.destroyed ?? false,
    webContents,
  } as unknown as Electron.BrowserWindow;
  const ipc = {
    on: (_channel: string, listener: Listener) => answers.add(listener),
    removeListener: (_channel: string, listener: Listener) =>
      answers.delete(listener),
  } as unknown as Pick<Electron.IpcMain, "on" | "removeListener">;
  const answer = (sender: unknown, ...args: unknown[]) => {
    for (const listener of [...answers]) {
      listener({ sender }, ...args);
    }
  };
  return { page, webContents, ipc, sent, answer, answers };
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
    // An answer of another shape counts as nothing to change.
    const again = ask(request, document);
    fake.answer(fake.webContents, 2, { label: 3 });
    assert.equal(await again, null);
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

  it("gives the window a minute for geometry, as detailed shapes take CanvasKit some seconds", () => {
    assert.equal(GEOMETRY_TIMEOUT, 60_000);
    assert.ok(GEOMETRY_TIMEOUT > PAGE_TIMEOUT);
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
    await call("trace_picture", { id: "photo", threshold: 200 });
    assert.deepEqual(await call("trace_picture", { id: "photo", colors: 4 }), {
      id: "path-3",
      ids: ["path-3"],
    });
    assert.deepEqual(asked, [
      { kind: "trace", ids: ["photo"], threshold: 128 },
      { kind: "trace", ids: ["photo"], threshold: 200 },
      { kind: "trace", ids: ["photo"], threshold: 128, colors: 4 },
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
    const { space, call } = workspace(async (request) => {
      asked.push(request);
      return {
        label: "Engrave Photo (atkinson)",
        operations: [
          {
            type: "update-object",
            id: "photo",
            patch: { raster: { mode: "atkinson" }, original: PIXEL },
          },
        ],
      };
    }, withPicture);
    assert.deepEqual(
      await call("engrave_picture", { id: "Photo", mode: "atkinson" }),
      {
        id: "photo",
        mode: "atkinson",
      },
    );
    assert.deepEqual(
      space.history.document.objects.photo?.kind === "image" &&
        space.history.document.objects.photo.raster,
      { mode: "atkinson" },
    );
    await call("engrave_picture", {
      id: "photo",
      mode: "threshold",
      threshold: 100,
    });
    await call("engrave_picture", { id: "photo", mode: "none" });
    // Optimised for a laser at once, on a dark material, with a number changed; or
    // adjusted alone, both in the dots of Floyd and Steinberg; at lines of its own.
    assert.deepEqual(
      await call("engrave_picture", {
        id: "photo",
        optimize: "dark",
        sharpen: 2,
        linesPerMm: 20,
      }),
      { id: "photo", mode: "floyd-steinberg" },
    );
    assert.deepEqual(
      await call("engrave_picture", {
        id: "photo",
        optimize: "light",
        mode: "ordered",
      }),
      { id: "photo", mode: "ordered" },
    );
    assert.deepEqual(
      await call("engrave_picture", { id: "photo", contrast: 20 }),
      { id: "photo", mode: "floyd-steinberg" },
    );
    assert.deepEqual(asked.slice(-3), [
      {
        kind: "engrave",
        ids: ["photo"],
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
      {
        kind: "engrave",
        ids: ["photo"],
        raster: {
          mode: "ordered",
          levels: true,
          sharpen: 1,
          contrast: 15,
          gamma: 1.3,
        },
      },
      {
        kind: "engrave",
        ids: ["photo"],
        raster: { mode: "floyd-steinberg", contrast: 20 },
      },
    ]);
    asked.length = 3;
    assert.deepEqual(asked, [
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
});
