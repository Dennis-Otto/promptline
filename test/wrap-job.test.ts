import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NO_PICTURE_DEFAULTS } from "../src/main/picture-ask.ts";
import { CANCELLED, type JobRun, type Made } from "../src/main/picture-jobs.ts";
import type { PictureOptions } from "../src/main/pictures.ts";
import { pictureDecoder } from "../src/main/print-passes.ts";
import { inlineWork, type PassSource } from "../src/main/work/jobs.ts";
import {
  MAX_WISH,
  makeWrap,
  UNREAD,
  type WrapAsk,
  type WrapHost,
  wrapAskOf,
  wrapPictures,
  wrapProblem,
} from "../src/main/wrap-job.ts";
import { wrapArtboard, wrapStep } from "../src/main/wrap-place.ts";
import { cupArtboard } from "../src/shared/document/cup.ts";
import { DEFAULT_MODULES } from "../src/shared/document/materials.ts";
import {
  createDocument,
  type Document,
  type Generated,
  type Picture,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { newPass } from "../src/shared/document/print-passes.ts";
import { decodePng, encodePng, type Pixels } from "../src/shared/png.ts";
import type { WrapStage } from "../src/shared/wrap/plan.ts";
import { drawn, hills } from "./wrap-pixels.ts";

const urlOf = (pixels: Pixels) =>
  `data:image/png;base64,${Buffer.from(encodePng(pixels)).toString("base64")}`;

/** A mug whose way round is 2.6 times the height of its print. */
const MUG: WrapAsk = {
  prompt: "Hügel im Nebel",
  cup: { top: 80, bottom: 80, handle: 0 },
  length: (Math.PI * 80) / 2.6,
  edge: "full",
  join: "auto",
};

/** Hills whose horizon jumps where the ends meet. */
const JUMPS = hills(240, 160, { slope: 0.05, light: 40, waves: 1.3 });
/** What no bridge should look like. */
const RED = drawn(96, 64, (x, y) => [(x * 97 + y * 31) % 255, 0, 0]);

/** What the picture model gives for one ask: pixels, why none came, or both ends with a gap filled as it should. */
type Answer = Pixels | "bridge" | "unreadable" | "broken" | { why: string };

/** A host whose picture model answers one ask after the other, and what it was asked. */
function hostOf(
  answers: readonly Answer[],
  {
    cost,
    model = "chatgpt",
    ...own
  }: { cost?: number } & Partial<WrapHost> = {},
) {
  const files = new Map<string, Uint8Array>();
  const origins = new Map<string, Generated>();
  const asked: { prompt: string; from: number; options: PictureOptions }[] = [];
  const stages: WrapStage[] = [];
  const { source } = pictureDecoder();
  const host: WrapHost = {
    document: createDocument(),
    defaults: NO_PICTURE_DEFAULTS,
    model,
    generate: async (prompt, _count, from, _framed, options) => {
      const answer = answers[asked.length];
      asked.push({ prompt, from: from.length, options });
      const charged = cost === undefined ? {} : { cost };
      if (!answer || (typeof answer === "object" && "why" in answer)) {
        return { why: answer?.why ?? "Nobody answers.", ...charged };
      }
      const file = `/chat/${asked.length}.png`;
      files.set(
        file,
        typeof answer === "object"
          ? encodePng(answer)
          : answer === "bridge"
            ? encodePng(options.region?.original as Pixels)
            : answer === "broken"
              ? new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
              : new Uint8Array([1, 2, 3]),
      );
      origins.set(file, {
        prompt,
        provider: model,
        model: "stand-in",
      });
      return { files: [file], ...charged };
    },
    attached: {
      read: (file) => files.get(file) as Uint8Array,
      origin: (file) => origins.get(file),
    },
    read: (src) => (source?.(src) ?? null) as PassSource | null,
    work: inlineWork,
    keep: (png, origin, job) => {
      const file = `/chat/${job}.png`;
      files.set(file, png);
      origins.set(file, origin);
      return file;
    },
    stage: (stage) => stages.push(stage),
    ...own,
  };
  const landed: string[] = [];
  const stop = new AbortController();
  const run: JobRun = {
    id: "round",
    signal: stop.signal,
    landed: (made) => landed.push(...made),
  };
  return {
    host,
    run,
    stop,
    stages,
    asked,
    landed,
    kept: () => ({
      pixels: decodePng(files.get("/chat/round.png") as Uint8Array) as Pixels,
      origin: origins.get("/chat/round.png"),
    }),
  };
}

/** How a picture that was made joins. */
const joinOf = (made: Made) => ("join" in made ? made.join : undefined);

describe("a picture round a cup, made", () => {
  it("joins the ends of the user's own picture here, without the picture model", async () => {
    const chat = hostOf([]);
    const made = await makeWrap(
      chat.host,
      { ...MUG, prompt: "", picture: urlOf(JUMPS), join: "here" },
      chat.run,
    );
    assert.deepEqual((made as { files: string[] }).files, ["/chat/round.png"]);
    assert.equal(joinOf(made)?.by, "here");
    assert.deepEqual(chat.stages, ["join", "finish"]);
    assert.deepEqual(chat.asked, []);
    assert.deepEqual(chat.landed, ["/chat/round.png"]);
    const { pixels, origin } = chat.kept();
    assert.deepEqual(origin, {
      provider: "promptline",
      prompt: "",
      wraps: true,
    });
    assert.ok(Math.abs(pixels.width / pixels.height - 2.6) < 0.03);
  });

  it("has the picture model paint the picture and what lies between its ends, and counts what both cost", async () => {
    const chat = hostOf([JUMPS, "bridge"], {
      cost: 0.04,
      model: "nano-banana-3",
      defaults: { ...NO_PICTURE_DEFAULTS, style: "woodcut" },
    });
    const made = await makeWrap(
      chat.host,
      { ...MUG, from: ["data:image/png;base64,AAAA"] },
      chat.run,
    );
    assert.equal(joinOf(made)?.by, "model");
    assert.equal(joinOf(made)?.visible, false);
    assert.equal((made as { cost: number }).cost, 0.08);
    assert.deepEqual(chat.stages, ["draw", "join", "bridge", "finish"]);
    const [first, second] = chat.asked;
    assert.match(first?.prompt ?? "", /Hügel im Nebel[\s\S]*endless panorama/);
    assert.equal(first?.from, 1);
    assert.equal(first?.options.shape, "landscape");
    assert.equal(first?.options.style, "woodcut");
    assert.equal(first?.options.step, true);
    assert.match(second?.prompt ?? "", /The scene: Hügel im Nebel$/);
    assert.ok(second?.options.region);
    assert.deepEqual(chat.kept().origin, {
      prompt: "Hügel im Nebel",
      provider: "nano-banana-3",
      model: "stand-in",
      wraps: true,
      cost: 0.08,
    });
  });

  it("takes the picture that the user has as the style of the project", async () => {
    const chat = hostOf([JUMPS], {
      document: {
        ...createDocument(),
        styleReference: { src: "data:image/png;base64,AAAA" },
      },
    });
    await makeWrap(chat.host, { ...MUG, join: "here" }, chat.run);
    assert.equal(chat.asked[0]?.from, 1);
  });

  it("asks for another bridge where the plan pays and the first shows, and keeps the best", async () => {
    const picture = urlOf(JUMPS);
    const ask = { ...MUG, prompt: "", picture };
    const twice = hostOf([RED, RED]);
    const made = await makeWrap(twice.host, ask, twice.run);
    assert.deepEqual(twice.stages, ["join", "bridge", "again", "finish"]);
    assert.equal(twice.asked.length, 2);
    assert.match(twice.asked[0]?.prompt ?? "", /what the picture itself shows/);
    // The join made here hides better than either of them.
    assert.equal(joinOf(made)?.by, "here");
    // Its picture came from the user, its bridge from the model.
    assert.equal(twice.kept().origin?.provider, "chatgpt");
    // One that costs money is painted once, and what the user asks for is what comes.
    const once = hostOf([RED], { model: "nano-banana-3" });
    const only = await makeWrap(once.host, { ...ask, join: "model" }, once.run);
    assert.equal(once.asked.length, 1);
    assert.equal(joinOf(only)?.by, "model");
    assert.equal(joinOf(only)?.visible, true);
    // A bridge that can't be read is none.
    const broken = hostOf(["broken", "bridge"]);
    const mended = await makeWrap(broken.host, ask, broken.run);
    assert.equal(joinOf(mended)?.by, "model");
    assert.equal(broken.asked.length, 2);
  });

  it("keeps the join made here where no bridge comes, unless the user asked for the model alone", async () => {
    const picture = urlOf(JUMPS);
    const refused = { why: "The plan is used up." };
    const auto = hostOf([refused], { cost: 0.01 });
    const made = await makeWrap(auto.host, { ...MUG, picture }, auto.run);
    assert.equal(joinOf(made)?.by, "here");
    assert.equal((made as { cost: number }).cost, 0.01);
    const model = hostOf([refused], { cost: 0.01 });
    assert.deepEqual(
      await makeWrap(model.host, { ...MUG, picture, join: "model" }, model.run),
      { ...refused, cost: 0.01 },
    );
    // Without a picture model, and round a pen, no bridge is asked for.
    const off = hostOf([], { model: "off" });
    await makeWrap(off.host, { ...MUG, picture, join: "model" }, off.run);
    assert.deepEqual(off.stages, ["join", "finish"]);
    const pen = hostOf([]);
    await makeWrap(
      pen.host,
      {
        ...MUG,
        picture,
        cup: { top: 10, bottom: 10, handle: 0 },
        length: 100,
      },
      pen.run,
    );
    assert.deepEqual(pen.stages, ["join", "finish"]);
  });

  it("says why nothing came", async () => {
    const failed = hostOf([{ why: "Refused by its rules." }], { cost: 0.02 });
    assert.deepEqual(await makeWrap(failed.host, MUG, failed.run), {
      why: "Refused by its rules.",
      cost: 0.02,
    });
    const unread = hostOf(["unreadable"]);
    assert.deepEqual(
      await makeWrap({ ...unread.host, read: () => null }, MUG, unread.run),
      { why: "The new picture can't be read." },
    );
    for (const own of [
      "data:image/jpeg;base64,AAAA",
      "data:image/png;base64,AAAA",
    ]) {
      const chat = hostOf([]);
      assert.deepEqual(
        await makeWrap(chat.host, { ...MUG, picture: own }, chat.run),
        { why: UNREAD },
      );
    }
  });

  it("ends where the user cancels it, while a picture is made or once it is", async () => {
    const early = hostOf([JUMPS]);
    early.stop.abort();
    assert.deepEqual(await makeWrap(early.host, MUG, early.run), {
      why: CANCELLED,
    });
    const late = hostOf([]);
    const made = await makeWrap(
      {
        ...late.host,
        stage: (stage) => stage === "finish" && late.stop.abort(),
      },
      { ...MUG, picture: urlOf(JUMPS), join: "here" },
      late.run,
    );
    assert.deepEqual(made, { why: CANCELLED });
    assert.deepEqual(late.landed, []);
  });

  it("leaves a handle free, and ends in the shapes of the picture where asked", async () => {
    // Hills on a white ground, as a flowing edge comes.
    const flowing = drawn(240, 120, (x, y) => {
      const wave = 20 + 6 * Math.sin((2 * Math.PI * x) / 120);
      return y < wave || y > 120 - wave ? [255, 255, 255] : [60, 110, 70];
    });
    const chat = hostOf([]);
    await makeWrap(
      chat.host,
      {
        ...MUG,
        cup: { ...MUG.cup, handle: 36 },
        picture: urlOf(flowing),
        edge: "flowing",
        join: "here",
      },
      chat.run,
    );
    const { pixels, origin } = chat.kept();
    assert.equal(origin?.wraps, undefined);
    assert.ok(Math.abs(pixels.width / pixels.height - 2.6 * 0.9) < 0.03);
    assert.equal(pixels.rgba[3], 0);
    const middle = (pixels.height >> 1) * pixels.width * 4 + 3;
    assert.equal(pixels.rgba[middle], 255);
  });
});

describe("the ask for a picture round a cup", () => {
  const { artboard } = createDocument();
  const why = (ask: Partial<WrapAsk>, off = false) =>
    wrapProblem({ ...MUG, ...ask }, { off, artboard });

  it("is refused where no such cup is, or no picture could come", () => {
    assert.equal(why({}), null);
    assert.match(
      why({ cup: { top: 0, bottom: 80, handle: 0 } }) ?? "",
      /^The cup is wrong: /,
    );
    assert.match(why({ length: 5 }) ?? "", /too short for how round/);
    assert.match(
      why({ cup: { top: 10, bottom: 10, handle: 0 }, length: 300 }) ?? "",
      /too long for how round/,
    );
    assert.match(why({ prompt: "" }) ?? "", /Say what the picture shows/);
    assert.match(why({}, true) ?? "", /No picture model is chosen/);
    assert.equal(why({ prompt: "", picture: "data:" }, true), null);
  });

  it("counts the pictures that it takes at most", () => {
    assert.equal(wrapPictures(MUG), 2);
    assert.equal(wrapPictures({ ...MUG, join: "here" }), 1);
    assert.equal(wrapPictures({ ...MUG, picture: "data:" }), 1);
    assert.equal(wrapPictures({ ...MUG, length: 600 }), 1);
  });

  it("is checked as the window sends it", () => {
    const { picture: _none, ...sent } = { ...MUG, picture: undefined };
    assert.deepEqual(wrapAskOf({ ...sent, prompt: "  Wald  " }), {
      ...MUG,
      prompt: "Wald",
    });
    const own = {
      ...MUG,
      machine: "o1-rotary",
      picture: "data:image/jpeg;base64,AAAA",
      instead: "image-1",
    };
    assert.deepEqual(wrapAskOf(own), own);
    for (const wrong of [
      null,
      { ...MUG, cup: undefined },
      { ...MUG, prompt: 3 },
      { ...MUG, prompt: "x".repeat(MAX_WISH + 1) },
      { ...MUG, length: "90" },
      { ...MUG, length: 0 },
      { ...MUG, machine: "x1" },
      { ...MUG, edge: "round" },
      { ...MUG, join: "nobody" },
      { ...own, instead: 3 },
      { ...own, picture: 3 },
      { ...own, picture: "data:image/svg+xml;base64,AAAA" },
    ]) {
      assert.equal(wrapAskOf(wrong), "That is no picture round a cup.");
    }
  });
});

describe("a picture laid round its cup", () => {
  const cup = { top: 80, bottom: 80, handle: 0 };
  const picture = {
    name: "Rundum",
    src: urlOf(hills(40, 16)),
    generated: { prompt: "Hügel", provider: "chatgpt", wraps: true } as const,
    cup,
    length: 90,
  };
  const place = {
    plate: 0,
    modules: DEFAULT_MODULES,
    library: [],
  } as const;
  const laid = (document: Document, extra: object = {}) => {
    const made = wrapStep(document, picture, { ...place, ...extra });
    return {
      ...made,
      document: applyAll(document, made.operations as Operation[]).document,
    };
  };

  it("lies exactly as wide as the cup is round, below everything else", () => {
    const start = createDocument();
    const { document, id, layer, artboard, label, replaced } = laid(start);
    const object = document.objects[id] as Picture;
    assert.equal(label, "Lay Rundum round the cup");
    assert.equal(replaced, undefined);
    assert.equal(object.width, document.artboard.width);
    assert.equal(object.width, artboard.width);
    assert.equal(object.height, 90);
    assert.equal(object.wraps, true);
    assert.equal(object.unscaled, object.src);
    assert.equal(document.layers[0]?.id, layer);
    // Another takes its place, on its layer and with its passes, as well as its name.
    const again = laid(document, { plate: 3 });
    assert.equal(again.replaced, "Rundum");
    assert.equal(again.document.objects[id], undefined);
    assert.equal(again.document.layers.length, document.layers.length);
    assert.equal(again.layer, layer);
    // Not that of a layer that is locked.
    const locked = applyAll(document, [
      { type: "update-layer", id: layer, patch: { locked: true } },
    ]).document;
    assert.equal(laid(locked).replaced, undefined);
  });

  it("takes the place of the picture whose ends were joined, with its passes", () => {
    const start = createDocument();
    const layer = start.layers[0]?.id as string;
    const own: Picture = {
      id: "own",
      kind: "image",
      name: "Muster",
      transform: [1, 0, 0, 1, 5, 5],
      style: { fill: null, stroke: null, strokeWidth: 0 },
      process: null,
      width: 40,
      height: 16,
      src: picture.src,
      passes: { passes: [newPass("color")] },
    };
    const document = applyAll(start, [
      { type: "add-object", layer, index: 0, object: own },
    ]).document;
    const { document: made, id, replaced } = laid(document, { instead: "own" });
    assert.equal(replaced, "Muster");
    assert.equal(made.objects.own, undefined);
    const object = made.objects[id] as Picture;
    assert.equal(object.name, "Muster");
    assert.deepEqual(object.passes, own.passes);
    // With a handle, its ends never meet, and nothing says that they do.
    const { document: ended, id: last } = (() => {
      const step = wrapStep(
        document,
        {
          ...picture,
          generated: { prompt: "Hügel", provider: "chatgpt" },
          cup: { ...cup, handle: 40 },
        },
        place,
      );
      return {
        id: step.id,
        document: applyAll(document, step.operations).document,
      };
    })();
    assert.equal((ended.objects[last] as Picture).wraps, undefined);
  });

  it("stands on the attachment of the device that the artboard has, held as the cup was", () => {
    const x1 = { width: 600, height: 300, machine: "x1" };
    assert.equal(wrapArtboard(x1, cup, 90).machine, "x1-rotary");
    const o1 = { width: 330, height: 420, machine: "o1" };
    assert.equal(wrapArtboard(o1, cup, 90).machine, "o1-rotary");
    const held = cupArtboard(
      { ...cup, grip: "inside", motorEnd: "bottom" },
      90,
      "x1-rotary",
    );
    const kept = wrapArtboard(held, { ...cup, top: 85, bottom: 85 }, 100);
    assert.equal(kept.cup?.grip, "inside");
    assert.equal(kept.cup?.motorEnd, "bottom");
    assert.equal(wrapArtboard(held, cup, 90, "o1-rotary").machine, "o1-rotary");
  });
});
