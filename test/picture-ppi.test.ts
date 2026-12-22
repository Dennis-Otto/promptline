import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DepthModelError } from "../src/main/depth-model.ts";
import type { AskGeometry } from "../src/main/geometry.ts";
import { PPI_SETTLE, ppiKeeper } from "../src/main/picture-ppi.ts";
import { rasterEdit } from "../src/renderer/canvas/engrave.ts";
import type { DepthLook } from "../src/shared/depth-look.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type Picture,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { ppiEdit } from "../src/shared/document/ppi.ts";
import type { GeometryRequest } from "../src/shared/geometry-request.ts";
import { encodePng } from "../src/shared/png.ts";

/** A PNG of a size as a data URL. */
const pngUrl = (width: number, height: number, grey = 128) =>
  `data:image/png;base64,${Buffer.from(
    encodePng({
      width,
      height,
      rgba: new Uint8Array(width * height * 4).map((_, at) =>
        at % 4 === 3 ? 255 : grey,
      ),
    }),
  ).toString("base64")}`;

/** A generated picture as it came, 4 × 2 pixels, placed 25.4 mm wide: 500 × 250 at 500 per inch. */
const UNSCALED = pngUrl(4, 2);

const picture = (extra: Partial<Picture> = {}): Picture =>
  ({
    id: "fox",
    name: "Fox",
    kind: "image",
    transform: [1, 0, 0, 1, 10, 10],
    style: DEFAULT_STYLE,
    process: null,
    width: 25.4,
    height: 12.7,
    src: UNSCALED,
    unscaled: UNSCALED,
    generated: { prompt: "a fox", provider: "chatgpt" },
    ...extra,
  }) as Picture;

/** A picture that keeps no 500 pixels per inch, such as a photo. */
const photo = (extra: Partial<Picture> = {}): Picture => {
  const {
    unscaled: _unscaled,
    generated: _generated,
    ...rest
  } = picture(extra);
  return rest as Picture;
};

const empty = () => createDocument({ width: 300, height: 300 });

/** Timers that the test runs by hand. */
function timers() {
  const waiting = new Map<number, { run: () => void; ms: number }>();
  let next = 0;
  return {
    waiting,
    wait: (run: () => void, ms: number) => {
      next += 1;
      waiting.set(next, { run, ms });
      return next;
    },
    forget: (timer: unknown) => waiting.delete(timer as number),
    /** Runs the timers of `ms`, as they come. */
    fire(ms = PPI_SETTLE) {
      for (const [key, timer] of [...waiting]) {
        if (timer.ms === ms) {
          waiting.delete(key);
          timer.run();
        }
      }
    },
  };
}

/** Lets the promises that wait go on. */
const settle = async () => {
  for (let round = 0; round < 20; round += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
};

/** A window that makes each picture as asked, a shade lighter by the model, and what it was asked. */
function window(
  answer?: (
    request: Extract<GeometryRequest, { kind: "ppi" }>,
    document: Document,
  ) => Promise<unknown>,
) {
  const asked: Extract<GeometryRequest, { kind: "ppi" }>[] = [];
  const geometry = (async (request, document) => {
    const ppi = request as Extract<GeometryRequest, { kind: "ppi" }>;
    asked.push(ppi);
    if (answer) {
      return answer(ppi, document);
    }
    const id = ppi.ids[0] as string;
    return ppiEdit(
      document,
      id,
      pngUrl(ppi.width, ppi.height, ppi.method === "model" ? 200 : 128),
      null,
      ppi.method === "model",
    );
  }) as AskGeometry;
  return { asked, geometry };
}

/** A history with a keeper that hears its steps, and what the windows heard. */
function kept(
  options: {
    lines?: number;
    geometry?: AskGeometry;
    model?: boolean | (() => Promise<unknown>);
  } = {},
) {
  const history = new History(empty());
  const clock = timers();
  const looks: (DepthLook | null)[] = [];
  let told = 0;
  const keeper = ppiKeeper({
    history,
    geometry: options.geometry,
    upscaleModel:
      options.model === undefined || options.model === false
        ? undefined
        : {
            bytes: async (progress) => {
              progress(1, 2);
              return typeof options.model === "function"
                ? options.model()
                : new Uint8Array(1);
            },
          },
    lines: () => options.lines,
    showDepth: (look) => looks.push(look),
    changed: () => {
      told += 1;
    },
    wait: clock.wait,
    forget: clock.forget,
  });
  history.committed = (step) => keeper.committed(step);
  const place = (extra: Partial<Picture> = {}) =>
    history.commit({
      label: "Place Fox",
      author: { kind: "agent", client: "Codex" },
      operations: [
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: picture(extra),
        },
      ],
    });
  const fox = () => history.document.objects.fox as Picture;
  return { history, clock, looks, keeper, place, fox, told: () => told };
}

/** The pixels of a data URL. */
const sizeOf = (src: string) => {
  const bytes = Buffer.from(src.slice(src.indexOf(",") + 1), "base64");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
};

describe("pictures kept at 500 pixels per inch of their size", () => {
  it("brings a placed picture to 500 per inch by Lanczos a moment after the step, as part of it", async () => {
    const { asked, geometry } = window();
    const { history, clock, looks, keeper, place, fox, told } = kept({
      geometry,
    });
    place();
    assert.equal(keeper.state("fox"), "making");
    assert.equal(clock.waiting.size, 1);
    clock.fire();
    await settle();
    assert.deepEqual(asked, [
      { kind: "ppi", ids: ["fox"], width: 500, height: 250, method: "local" },
    ]);
    assert.deepEqual(sizeOf(fox().src), { width: 500, height: 250 });
    assert.equal(fox().unscaled, UNSCALED);
    // One step still, which undo takes back whole.
    assert.deepEqual(
      history.steps.map((step) => step.label),
      ["Place Fox"],
    );
    assert.equal(told(), 1);
    assert.deepEqual(looks, [
      { kind: "ppi", name: "Fox", done: 0, total: 0 },
      { kind: "ppi-done", name: "Fox", method: "local" },
    ]);
    assert.equal(keeper.state("fox"), null);
    history.undo();
    assert.equal(history.document.objects.fox, undefined);
    history.redo();
    assert.deepEqual(sizeOf(fox().src), { width: 500, height: 250 });
  });

  it("has the model make it sharp after, where it grew, also as part of the step", async () => {
    const { asked, geometry } = window();
    const { history, clock, looks, keeper, place, fox } = kept({
      geometry,
      model: true,
    });
    place();
    clock.fire();
    await settle();
    assert.deepEqual(
      asked.map((each) => each.method),
      ["local", "model"],
    );
    assert.equal(keeper.state("fox"), null);
    // The lighter grey of the model.
    assert.equal(fox().src, pngUrl(500, 250, 200));
    assert.equal(history.steps.length, 1);
    assert.ok(
      looks.some((look) => look?.kind === "upscale-download"),
      "the download shows",
    );
    assert.deepEqual(looks.at(-1), {
      kind: "ppi-done",
      name: "Fox",
      method: "model",
    });
  });

  it("sends the window the picture alone, and has no model make sharp a picture that prints no colour", async () => {
    // A picture that keeps its own pixels, not 500 PPI.
    const placedAlone = () => {
      const { unscaled: _unscaled, ...own } = picture();
      return own;
    };
    const documents: Document[] = [];
    const { asked, geometry } = window(async (request, document) => {
      documents.push(document);
      return ppiEdit(
        document,
        "fox",
        pngUrl(request.width, request.height),
        null,
        false,
      );
    });
    const { history, clock, place } = kept({ geometry, model: true });
    // Another picture in the document, whose megabytes the window doesn't need.
    history.commit({
      label: "Place another",
      author: { kind: "user" },
      operations: [
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: { ...placedAlone(), id: "other" },
        },
      ],
    });
    // Varnish alone, as a mask: Lanczos makes it, the model not.
    place({
      passes: {
        passes: [
          { ink: "varnish", mask: { start: "all" } },
          { ink: "color", mask: { start: "all" }, hidden: true },
        ],
      },
    });
    clock.fire();
    await settle();
    assert.deepEqual(
      asked.map((each) => each.method),
      ["local"],
    );
    assert.deepEqual(Object.keys(documents[0]?.objects ?? {}), ["fox"]);
  });

  it("lets an export go on once the picture has its 500 per inch, before the model", async () => {
    let release: (value: unknown) => void = () => {};
    const { geometry } = window(async (request, document) => {
      if (request.method === "model") {
        await new Promise((resolve) => {
          release = resolve;
        });
      }
      return ppiEdit(
        document,
        "fox",
        pngUrl(request.width, request.height),
        null,
        false,
      );
    });
    const { clock, keeper, place } = kept({ geometry, model: true });
    assert.equal(await keeper.settled(), true);
    place();
    let settled = false;
    void keeper.settled().then(() => {
      settled = true;
    });
    await settle();
    assert.equal(settled, false);
    clock.fire();
    await settle();
    assert.equal(settled, true);
    assert.equal(keeper.state("fox"), "sharpening");
    release(null);
    await settle();
    assert.equal(keeper.state("fox"), null);
  });

  it("gives up waiting after the time given", async () => {
    const { geometry } = window();
    const { clock, keeper, place } = kept({ geometry });
    place();
    const waited = keeper.settled(5_000);
    clock.fire(5_000);
    assert.equal(await waited, false);
    // A wait that ends in time forgets its own timer.
    const again = keeper.settled(5_000);
    clock.fire();
    assert.equal(await again, true);
    assert.equal(clock.waiting.size, 0);
  });

  it("makes a step of its own where another step came between", async () => {
    let go: (value: unknown) => void = () => {};
    const { geometry } = window(async (request, document) => {
      await new Promise((resolve) => {
        go = resolve;
      });
      return ppiEdit(
        document,
        "fox",
        pngUrl(request.width, request.height),
        null,
        false,
      );
    });
    const { history, clock, place, fox } = kept({ geometry });
    place();
    clock.fire();
    await settle();
    history.commit({
      label: "Add a frame",
      author: { kind: "user" },
      operations: [
        {
          type: "add-object",
          layer: "layer-1",
          index: 1,
          object: photo({ id: "frame", name: "Frame" }),
        },
      ],
    });
    // A round that comes while one runs leaves it to that one.
    clock.fire();
    go(null);
    await settle();
    assert.deepEqual(
      history.steps.map((step) => step.label),
      ["Place Fox", "Add a frame", "Bring Fox to 500 PPI"],
    );
    assert.deepEqual(sizeOf(fox().src), { width: 500, height: 250 });
  });

  it("makes nothing while the user undoes, and leaves the redo", async () => {
    let go: (value: unknown) => void = () => {};
    const { asked, geometry } = window(async (request, document) => {
      await new Promise((resolve) => {
        go = resolve;
      });
      return ppiEdit(
        document,
        "fox",
        pngUrl(request.width, request.height),
        null,
        false,
      );
    });
    const { history, clock, place, keeper } = kept({ geometry });
    place();
    history.commit({
      label: "Move Fox",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "fox",
          patch: { transform: [1, 0, 0, 1, 20, 20] },
        },
      ],
    });
    clock.fire();
    await settle();
    history.undo();
    go(null);
    await settle();
    assert.equal(asked.length, 1);
    assert.equal(history.canRedo, true);
    assert.equal(
      sizeOf((history.document.objects.fox as Picture).src).width,
      4,
    );
    // Waiting for it doesn't hang while the user undoes.
    assert.equal(await keeper.settled(), true);
  });

  it("makes a picture again where it changed while the window made it", async () => {
    let go: (value: unknown) => void = () => {};
    let first = true;
    const { asked, geometry } = window(async (request, document) => {
      if (first) {
        first = false;
        await new Promise((resolve) => {
          go = resolve;
        });
      }
      return ppiEdit(
        document,
        "fox",
        pngUrl(request.width, request.height),
        null,
        false,
      );
    });
    const { history, clock, place, fox } = kept({ geometry });
    place();
    clock.fire();
    await settle();
    // Twice as wide meanwhile.
    history.commit({
      label: "Scale Fox",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "fox",
          patch: { transform: [2, 0, 0, 1, 10, 10] },
        },
      ],
    });
    go(null);
    await settle();
    clock.fire();
    await settle();
    assert.deepEqual(
      asked.map((each) => [each.width, each.height]),
      [
        [500, 250],
        [1000, 250],
      ],
    );
    assert.deepEqual(sizeOf(fox().src), { width: 1000, height: 250 });
    assert.deepEqual(
      history.steps.map((step) => step.label),
      ["Place Fox", "Scale Fox"],
    );
  });

  it("remakes a resized picture from what it came as, never from a resample", async () => {
    const { asked, geometry } = window();
    const { history, clock, place, fox } = kept({ geometry });
    place();
    clock.fire();
    await settle();
    history.commit({
      label: "Scale Fox",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "fox",
          patch: { transform: [0.5, 0, 0, 0.5, 10, 10] },
        },
      ],
    });
    clock.fire();
    await settle();
    assert.deepEqual(sizeOf(fox().src), { width: 250, height: 125 });
    assert.equal(fox().unscaled, UNSCALED);
    assert.equal(asked.length, 2);
    // Undone, the picture is the size before, with its pixels then.
    history.undo();
    assert.deepEqual(sizeOf(fox().src), { width: 500, height: 250 });
  });

  it("forgets the model's work on a picture that another size made old", async () => {
    let go: (value: unknown) => void = () => {};
    const { asked, geometry } = window(async (request, document) => {
      if (request.method === "model" && request.width === 500) {
        await new Promise((resolve) => {
          go = resolve;
        });
      }
      return ppiEdit(
        document,
        "fox",
        pngUrl(request.width, request.height),
        null,
        request.method === "model",
      );
    });
    const { history, clock, place, fox } = kept({ geometry, model: true });
    place();
    clock.fire();
    await settle();
    history.commit({
      label: "Scale Fox",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "fox",
          patch: { transform: [2, 0, 0, 2, 10, 10] },
        },
      ],
    });
    go(null);
    await settle();
    clock.fire();
    await settle();
    assert.deepEqual(
      asked.map((each) => `${each.method} ${each.width}`),
      ["local 500", "model 500", "local 1000", "model 1000"],
    );
    assert.deepEqual(sizeOf(fox().src), { width: 1000, height: 500 });
  });

  it("tries the model again at once where only the place of the picture changed", async () => {
    let go: (value: unknown) => void = () => {};
    let held = true;
    const { asked, geometry } = window(async (request, document) => {
      if (request.method === "model" && held) {
        held = false;
        await new Promise((resolve) => {
          go = resolve;
        });
      }
      return ppiEdit(
        document,
        "fox",
        pngUrl(request.width, request.height, 200),
        null,
        request.method === "model",
      );
    });
    const { history, clock, place, fox } = kept({ geometry, model: true });
    place();
    clock.fire();
    await settle();
    history.commit({
      label: "Move Fox",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "fox",
          patch: { transform: [1, 0, 0, 1, 40, 40] },
        },
      ],
    });
    go(null);
    await settle();
    assert.deepEqual(
      asked.map((each) => each.method),
      ["local", "model", "model"],
    );
    assert.equal(fox().src, pngUrl(500, 250, 200));
    assert.deepEqual(
      history.steps.map((step) => step.label),
      ["Place Fox", "Move Fox", "Make Fox sharp at 500 PPI"],
    );
  });

  it("forgets a picture that went away while the model made it sharp", async () => {
    let go: (value: unknown) => void = () => {};
    const { asked, geometry } = window(async (request, document) => {
      if (request.method === "model") {
        await new Promise((resolve) => {
          go = resolve;
        });
      }
      return ppiEdit(
        document,
        "fox",
        pngUrl(request.width, request.height),
        null,
        false,
      );
    });
    const { history, clock, place, keeper } = kept({ geometry, model: true });
    place();
    clock.fire();
    await settle();
    history.commit({
      label: "Delete Fox",
      author: { kind: "user" },
      operations: [{ type: "remove-object", id: "fox" }],
    });
    go(null);
    await settle();
    assert.equal(asked.length, 2);
    assert.equal(keeper.state("fox"), null);
    assert.equal(keeper.busy(), true);
    clock.fire();
    await settle();
    assert.equal(keeper.busy(), false);
  });

  it("goes on with the others where a picture is deleted while the model downloads, or the window fails for it", async () => {
    const unhandled: unknown[] = [];
    const heard = (reason: unknown) => unhandled.push(reason);
    process.on("unhandledRejection", heard);
    const { asked, geometry } = window();
    let downloaded: () => void = () => {};
    const coming = new Promise<void>((resolve) => {
      downloaded = resolve;
    });
    const { history, clock, looks, keeper, place } = kept({
      geometry,
      model: () => coming,
    });
    const remove = (id: string) =>
      history.commit({
        label: "Delete",
        author: { kind: "user" },
        operations: [{ type: "remove-object", id }],
      });
    place();
    place({ id: "owl", name: "Owl" });
    clock.fire();
    await settle();
    assert.equal(keeper.state("fox"), "sharpening");
    remove("fox");
    assert.deepEqual(looks.at(-1), {
      kind: "upscale-download",
      received: 1,
      total: 2,
    });
    downloaded();
    await settle();
    // The owl is made sharp, and the bar says so last.
    assert.deepEqual(
      asked.filter((each) => each.method === "model").map((each) => each.ids),
      [["owl"]],
    );
    assert.equal(keeper.state("owl"), null);
    assert.deepEqual(looks.at(-1), {
      kind: "ppi-done",
      name: "Owl",
      method: "model",
    });
    // A window that fails for a picture that is gone by then failed nothing.
    const failing = kept({
      geometry: (async () => {
        failing.history.commit({
          label: "Delete",
          author: { kind: "user" },
          operations: [{ type: "remove-object", id: "fox" }],
        });
        return { unavailable: "closed" };
      }) as unknown as AskGeometry,
    });
    failing.place();
    failing.clock.fire();
    await settle();
    assert.equal(failing.looks.at(-1), null);
    assert.equal(failing.keeper.busy(), false);
    process.off("unhandledRejection", heard);
    assert.deepEqual(unhandled, []);
  });

  it("waits by the clock of the app where it is given none", async () => {
    const { geometry } = window();
    const history = new History(empty());
    const keeper = ppiKeeper({ history, geometry, changed: () => {} });
    history.committed = (step) => keeper.committed(step);
    history.commit({
      label: "Place Fox",
      author: { kind: "user" },
      operations: [
        { type: "add-object", layer: "layer-1", index: 0, object: picture() },
      ],
    });
    // A second step a moment later puts the round off.
    history.commit({
      label: "Move Fox",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "fox",
          patch: { transform: [1, 0, 0, 1, 20, 20] },
        },
      ],
    });
    assert.equal(await keeper.settled(10_000), true);
    assert.deepEqual(sizeOf((history.document.objects.fox as Picture).src), {
      width: 500,
      height: 250,
    });
  });

  it("asks the model no more where the window had what it made of the picture before", async () => {
    const { asked, geometry } = window(async (request, document) =>
      ppiEdit(
        document,
        "fox",
        pngUrl(request.width, request.height),
        null,
        true,
      ),
    );
    const { clock, looks, place, keeper } = kept({ geometry, model: true });
    place();
    clock.fire();
    await settle();
    assert.deepEqual(
      asked.map((each) => each.method),
      ["local"],
    );
    assert.equal(keeper.state("fox"), null);
    assert.deepEqual(looks.at(-1), {
      kind: "ppi-done",
      name: "Fox",
      method: "model",
    });
  });

  it("keeps what Lanczos made where the model can't download", async () => {
    const { asked, geometry } = window();
    const { clock, place, keeper } = kept({
      geometry,
      model: async () => {
        throw new DepthModelError("offline", "no network");
      },
    });
    place();
    clock.fire();
    await settle();
    assert.deepEqual(
      asked.map((each) => each.method),
      ["local"],
    );
    assert.equal(keeper.state("fox"), null);
  });

  it("says that it failed, and doesn't try the same again", async () => {
    const { asked, geometry } = window(async () => ({
      unavailable: "the window isn't open",
    }));
    const { history, clock, looks, keeper, place } = kept({ geometry });
    place();
    clock.fire();
    await settle();
    assert.deepEqual(looks.at(-1), { kind: "failed", reason: "window" });
    assert.equal(keeper.state("fox"), null);
    assert.equal(await keeper.settled(), true);
    history.commit({
      label: "Move Fox",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "fox",
          patch: { transform: [1, 0, 0, 1, 30, 30] },
        },
      ],
    });
    assert.equal(clock.waiting.size, 0);
    assert.equal(asked.length, 1);
  });

  it("says that the model failed, and keeps what Lanczos made", async () => {
    const { asked, geometry } = window(async (request, document) =>
      request.method === "model"
        ? null
        : ppiEdit(
            document,
            "fox",
            pngUrl(request.width, request.height),
            null,
            false,
          ),
    );
    const broken = kept({
      geometry,
      model: async () => {
        throw new Error("disk full");
      },
    });
    broken.place();
    broken.clock.fire();
    await settle();
    assert.deepEqual(broken.looks.at(-1), { kind: "failed", reason: "window" });
    assert.equal(broken.keeper.state("fox"), null);
    const failing = kept({ geometry, model: true });
    failing.place();
    failing.clock.fire();
    await settle();
    assert.deepEqual(
      asked.map((each) => each.method),
      ["local", "local", "model"],
    );
    assert.equal(failing.keeper.state("fox"), null);
    assert.equal(sizeOf(failing.fox().src).width, 500);
  });

  it("makes nothing without a window, and doesn't hold an export", async () => {
    const { clock, keeper, place } = kept();
    place();
    clock.fire();
    await settle();
    assert.equal(keeper.state("fox"), "making");
    assert.equal(await keeper.settled(), true);
  });

  it("starts on a picture that waits when an export asks, as in a project just opened", async () => {
    const { asked, geometry } = window();
    const history = new History(
      applyAll(empty(), [
        { type: "add-object", layer: "layer-1", index: 0, object: picture() },
      ]).document,
    );
    const clock = timers();
    const keeper = ppiKeeper({
      history,
      geometry,
      changed: () => {},
      wait: clock.wait,
      forget: clock.forget,
    });
    history.committed = (step) => keeper.committed(step);
    assert.equal(await keeper.settled(), true);
    assert.deepEqual(
      asked.map((each) => each.width),
      [500],
    );
    assert.equal(history.steps.at(-1)?.label, "Bring Fox to 500 PPI");
  });

  it("makes each picture of a drag once, after its last step", async () => {
    const { asked, geometry } = window();
    const { history, clock, place } = kept({ geometry });
    place();
    for (const x of [1.2, 1.4, 1.6]) {
      history.commit({
        label: "Scale Fox",
        author: { kind: "user" },
        joins: "drag",
        operations: [
          {
            type: "update-object",
            id: "fox",
            patch: { transform: [x, 0, 0, x, 10, 10] },
          },
        ],
      });
    }
    assert.equal(clock.waiting.size, 1);
    clock.fire();
    await settle();
    assert.deepEqual(
      asked.map((each) => each.width),
      [800],
    );
    assert.deepEqual(
      history.steps.map((step) => step.label),
      ["Place Fox", "Scale Fox"],
    );
  });

  it("hears steps that leave no picture waiting without a round", () => {
    const { geometry } = window();
    const { history, clock } = kept({ geometry });
    history.commit({
      label: "Add a frame",
      author: { kind: "user" },
      operations: [
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: photo({ id: "frame", name: "Frame" }),
        },
      ],
    });
    assert.equal(clock.waiting.size, 0);
  });
});

describe("a step that leads to more", () => {
  const move = (x: number, joins?: string) => ({
    label: `Move to ${x}`,
    author: { kind: "user" } as const,
    ...(joins ? { joins } : {}),
    operations: [
      {
        type: "update-object" as const,
        id: "fox",
        patch: { transform: [1, 0, 0, 1, x, 0] as const },
      },
    ],
  });
  const at = (history: History) =>
    (history.document.objects.fox as Picture).transform[4];
  const placed = () => {
    const history = new History(empty());
    history.commit({
      label: "Place Fox",
      author: { kind: "user" },
      operations: [
        { type: "add-object", layer: "layer-1", index: 0, object: picture() },
      ],
    });
    return history;
  };

  it("takes more only on the newest step, while nothing is undone", () => {
    const history = placed();
    const first = history.commit(move(1)) && history.steps.at(-1);
    history.commit(move(2));
    assert.equal(history.extend(first as never, move(3).operations), false);
    const newest = history.steps.at(-1) as never;
    assert.equal(history.extend(newest, []), false);
    history.undo();
    assert.equal(history.extend(first as never, move(3).operations), false);
    assert.equal(at(history), 1);
  });

  it("undoes and redoes the more with its step, which stays the same step", () => {
    const history = placed();
    history.commit(move(1));
    const step = history.steps.at(-1) as never;
    const revision = history.revision;
    assert.equal(history.extend(step, move(5).operations), true);
    assert.equal(history.revision, revision + 1);
    assert.equal(history.steps.at(-1), step);
    assert.equal(at(history), 5);
    assert.equal(history.extend(step, move(6).operations), true);
    history.undo();
    assert.equal(at(history), 10);
    history.redo();
    assert.equal(at(history), 6);
  });

  it("keeps the more of a step that another joins, of steps merged and of an answer taken back", () => {
    const history = placed();
    history.commit(move(1, "nudge"));
    history.extend(history.steps.at(-1) as never, move(7).operations);
    history.commit(move(2, "nudge"));
    assert.equal(at(history), 2);
    history.undo();
    assert.equal(at(history), 10);
    history.redo();
    const one = history.steps.at(-1) as never;
    history.commit(move(3));
    const two = history.steps.at(-1) as never;
    history.extend(two, move(8).operations);
    history.merge([one, two], "Both");
    assert.equal(at(history), 8);
    history.undo();
    assert.equal(at(history), 10);
    history.redo();
    history.commit(move(4));
    const turn = history.steps.at(-1) as never;
    history.extend(turn, move(9).operations);
    history.markTurn("t", [turn]);
    assert.equal(history.undoTurn("t"), 1);
    assert.equal(at(history), 8);
    assert.equal(history.redoTurn("t"), true);
    assert.equal(at(history), 9);
  });

  it("tells of a step that it keeps, and not of one that undid itself", () => {
    const history = placed();
    const heard: string[] = [];
    history.committed = (step) => heard.push(step.label);
    history.commit(move(1, "typing"));
    history.commit({
      label: "Write",
      author: { kind: "user" },
      joins: "typing",
      operations: [
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: photo({ id: "note" }),
        },
      ],
    });
    history.commit({
      label: "Write",
      author: { kind: "user" },
      joins: "typing",
      operations: [{ type: "remove-object", id: "note" }],
    });
    assert.deepEqual(heard, ["Move to 1", "Move to 1", "Move to 1"]);
    // A step that adds a text and takes it away again is no step.
    history.commit({
      label: "Write",
      author: { kind: "user" },
      joins: "text",
      operations: [
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: photo({ id: "note" }),
        },
      ],
    });
    history.commit({
      label: "Write",
      author: { kind: "user" },
      joins: "text",
      operations: [{ type: "remove-object", id: "note" }],
    });
    assert.deepEqual(heard, ["Move to 1", "Move to 1", "Move to 1", "Write"]);
  });
});

describe("an engraving whose picture changes its size", () => {
  const RASTER = { mode: "atkinson", brightness: 20 } as const;
  /** A window that engraves a picture at its size, at so many lines per mm. */
  function engraver(lines = 10, fails = () => false) {
    const asked: Extract<GeometryRequest, { kind: "engrave" }>[] = [];
    const geometry = (async (request, document) => {
      const engrave = request as Extract<GeometryRequest, { kind: "engrave" }>;
      asked.push(engrave);
      if (fails()) {
        return null;
      }
      const id = engrave.ids[0] as string;
      const { width, height } = document.objects[id] as Picture;
      return rasterEdit(
        document,
        id,
        engrave.raster,
        pngUrl(Math.round(width * lines), Math.round(height * lines), 99),
      );
    }) as AskGeometry;
    return { asked, geometry };
  }
  /** A picture of 20 × 10 mm engraved at 10 lines per mm, as it came with 40 × 20 pixels. */
  const ENGRAVED: Partial<Picture> = {
    width: 20,
    height: 10,
    src: pngUrl(200, 100),
    original: pngUrl(40, 20),
    raster: RASTER,
  };
  const engrave = (history: History, extra: Partial<Picture> = {}) =>
    history.commit({
      label: "Place Fox",
      author: { kind: "user" },
      operations: [
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: photo({ ...ENGRAVED, ...extra }),
        },
      ],
    });
  const resized = (
    history: History,
    patch: Record<string, unknown>,
    label = "Resize Fox",
  ) =>
    history.commit({
      label,
      author: { kind: "user" },
      operations: [{ type: "update-object", id: "fox", patch }],
    });

  it("is engraved again the same way at its new size, as part of the step, which undo takes back", async () => {
    const { asked, geometry } = engraver();
    const { history, clock, keeper, fox, looks } = kept({
      geometry,
      lines: 10,
    });
    engrave(history);
    clock.fire();
    await settle();
    // Its dots lie as they should.
    assert.deepEqual(asked, []);
    resized(history, { width: 40, height: 20 });
    // An export waits for it.
    assert.equal(keeper.busy(), true);
    const ready = keeper.settled();
    clock.fire();
    assert.equal(await ready, true);
    assert.deepEqual(asked, [
      { kind: "engrave", ids: ["fox"], raster: RASTER },
    ]);
    assert.deepEqual(sizeOf(fox().src), { width: 400, height: 200 });
    assert.equal(fox().original, ENGRAVED.original);
    assert.deepEqual(fox().raster, RASTER);
    assert.deepEqual(
      history.steps.map(({ label }) => label),
      ["Place Fox", "Resize Fox"],
    );
    history.undo();
    assert.deepEqual(sizeOf(fox().src), { width: 200, height: 100 });
    assert.equal(fox().width, 20);
    // It takes a moment, which no bar tells of.
    assert.deepEqual(looks, []);
  });

  it("goes by the lines that it names, and by a move not at all", async () => {
    const { asked, geometry } = engraver(20);
    const { history, clock, fox } = kept({ geometry, lines: 10 });
    const raster = { ...RASTER, linesPerMm: 20 };
    engrave(history, { src: pngUrl(400, 200), raster });
    resized(history, { transform: [1, 0, 0, 1, 50, 50] }, "Move Fox");
    clock.fire();
    await settle();
    assert.deepEqual(asked, []);
    resized(history, { width: 10, height: 5 });
    clock.fire();
    await settle();
    assert.equal(asked.length, 1);
    assert.deepEqual(sizeOf(fox().src), { width: 200, height: 100 });
  });

  it("keeps the engraving that it has where the window makes none or one of other dots, and doesn't ask again", async () => {
    for (const window of [engraver(10, () => true), engraver(3)]) {
      const { history, clock, keeper, fox } = kept({
        geometry: window.geometry,
        lines: 10,
      });
      engrave(history);
      resized(history, { width: 40, height: 20 });
      clock.fire();
      await settle();
      assert.equal(window.asked.length, 1);
      assert.equal(keeper.busy(), false);
      resized(history, { transform: [1, 0, 0, 1, 5, 5] }, "Move Fox");
      clock.fire();
      await settle();
      assert.equal(window.asked.length, 1);
      // Another size is asked for again.
      resized(history, { width: 60, height: 30 });
      clock.fire();
      await settle();
      assert.equal(window.asked.length, 2);
      assert.equal(fox().width, 60);
    }
  });

  it("engraves the size that the picture has now where it changed while the window engraved it", async () => {
    let change = () => {};
    const window = engraver();
    const { history, clock, fox } = kept({
      geometry: (async (request, document) => {
        const answer = await window.geometry(request, document);
        change();
        return answer;
      }) as AskGeometry,
      lines: 10,
    });
    engrave(history);
    resized(history, { width: 40, height: 20 });
    change = () => {
      change = () => {};
      resized(history, { width: 80, height: 40 });
    };
    clock.fire();
    await settle();
    clock.fire();
    await settle();
    assert.equal(window.asked.length, 2);
    assert.deepEqual(sizeOf(fox().src), { width: 800, height: 400 });
  });
});
