import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { attachedFiles } from "../src/main/attached.ts";
import type { Fetcher } from "../src/main/openai-pictures.ts";
import {
  OPENROUTER,
  openRouterCost,
  openRouterCredit,
  openRouterKey,
  openRouterPictures,
} from "../src/main/openrouter.ts";
import { type JobRun, PictureJobs } from "../src/main/picture-jobs.ts";
import {
  openRouterKeyPictures,
  pictureRequest,
  type ShownPicture,
} from "../src/main/pictures.ts";
import { generatedProblem } from "../src/shared/document/model.ts";
import { OPENROUTER_CREDITS } from "../src/shared/keys.ts";
import { PICTURE_CATALOG } from "../src/shared/picture-models.ts";
import { decodePng, encodePng, type Pixels } from "../src/shared/png.ts";
import { regionWords } from "../src/shared/region-edit.ts";
import { tempFolder } from "./temp.ts";

const NB3 = PICTURE_CATALOG["openrouter-nano-banana-3"];
const PRO = PICTURE_CATALOG["openrouter-nano-banana-pro"];
const GPT = PICTURE_CATALOG["openrouter-gpt-image"];

/** A PNG of one pixel, as OpenRouter sends it. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

function folder(): string {
  return tempFolder("promptline-openrouter-");
}

/** A fetch that answers as OpenRouter does, and keeps what it was asked. */
function api(answer: (url: string) => Response | Promise<Response>) {
  const asked: { url: string; init: RequestInit }[] = [];
  const fetcher: Fetcher = async (url, init) => {
    asked.push({ url, init });
    return answer(url);
  };
  return { asked, fetcher };
}

/** An answer of the API of images with a picture and what it cost. */
const picture = (data = PNG, type = "image/png", cost: unknown = 0.0336) =>
  Response.json({
    created: 1,
    data: [{ b64_json: data.toString("base64"), media_type: type }],
    usage: { prompt_tokens: 12, completion_tokens: 1120, cost },
  });

/** The body that a request sent, as JSON. */
function bodyOf(asked: { init: RequestInit }[], at = 0) {
  return JSON.parse(String(asked[at]?.init.body));
}

describe("what a request to OpenRouter cost", () => {
  it("is what OpenRouter tells, else by the tokens at the rates, else the price of a picture", () => {
    assert.equal(openRouterCost(NB3, { cost: 0.04 }, 1), 0.04);
    assert.equal(openRouterCost(GPT, { cost: 0 }, 1), 0);
    assert.ok(
      Math.abs(
        openRouterCost(
          GPT,
          { prompt_tokens: 100, completion_tokens: 4000, cost: "?" },
          1,
        ) -
          (100 * 5 + 4000 * 30) / 1_000_000,
      ) < 1e-12,
    );
    assert.equal(openRouterCost(PRO, undefined, 2), 0.268);
    assert.equal(openRouterCost(PRO, { prompt_tokens: 100 }, 1), 0.134);
    // A model without a price of a picture costs what its tokens say, or nothing known.
    assert.equal(openRouterCost(GPT, undefined, 1), 0);
    assert.equal(
      openRouterCost({ provider: "openrouter" }, { prompt_tokens: 1 }, 1),
      0,
    );
  });
});

describe("pictures from OpenRouter", () => {
  it("asks for a new one from a prompt, with the key, at the smallest size, and saves it", async () => {
    const where = folder();
    const { asked, fetcher } = api(() => picture());
    const made = await openRouterPictures(
      fetcher,
      "sk-or-1",
      NB3,
      { prompt: "a fox", from: [] },
      where,
    );
    assert.deepEqual(made, {
      files: [path.join(where, "picture-1.png")],
      cost: 0.0336,
    });
    assert.deepEqual(readFileSync(path.join(where, "picture-1.png")), PNG);
    assert.equal(asked[0]?.url, `${OPENROUTER}/api/v1/images`);
    assert.equal(asked[0]?.init.method, "POST");
    assert.deepEqual(asked[0]?.init.headers, {
      authorization: "Bearer sk-or-1",
      "content-type": "application/json",
      "x-title": "Promptline",
    });
    assert.deepEqual(bodyOf(asked), {
      model: "google/gemini-nano-banana-3",
      prompt: "a fox",
      n: 1,
      aspect_ratio: "1:1",
      resolution: "1K",
      response_format: "b64_json",
    });
    assert.ok(asked[0]?.init.signal instanceof AbortSignal);
  });

  it("starts from pictures of the chat, in the shape asked, clear where the model makes it so", async () => {
    const where = folder();
    const clear = api(() => picture());
    await openRouterPictures(
      clear.fetcher,
      "sk-or-1",
      NB3,
      {
        prompt: "a sticker",
        from: ["data:image/png;base64,AAAA", "data:image/jpeg;base64,BBBB"],
        shape: "portrait",
        clear: true,
      },
      where,
      "http://127.0.0.1:9",
      new AbortController().signal,
    );
    assert.equal(clear.asked[0]?.url, "http://127.0.0.1:9/api/v1/images");
    assert.deepEqual(bodyOf(clear.asked).input_references, [
      { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } },
      { type: "image_url", image_url: { url: "data:image/jpeg;base64,BBBB" } },
    ]);
    assert.equal(bodyOf(clear.asked).aspect_ratio, "2:3");
    assert.equal(bodyOf(clear.asked).background, "transparent");
    // Nano Banana Pro makes no clear background itself; GPT Image takes no size.
    const pro = api(() => picture());
    await openRouterPictures(
      pro.fetcher,
      "sk-or-1",
      PRO,
      { prompt: "x", from: [], shape: "landscape", clear: true },
      where,
    );
    assert.equal(bodyOf(pro.asked).aspect_ratio, "3:2");
    assert.equal("background" in bodyOf(pro.asked), false);
    const gpt = api(() => picture());
    await openRouterPictures(
      gpt.fetcher,
      "sk-or-1",
      GPT,
      { prompt: "x", from: [], clear: true },
      where,
    );
    assert.equal(bodyOf(gpt.asked).model, "openai/gpt-image-2.6-sunburst");
    assert.equal("resolution" in bodyOf(gpt.asked), false);
    assert.equal(bodyOf(gpt.asked).background, "transparent");
  });

  it("saves a JPEG and a WebP by their kind", async () => {
    const where = folder();
    const jpeg = await openRouterPictures(
      api(() => picture(PNG, "image/jpeg")).fetcher,
      "sk-or-1",
      NB3,
      { prompt: "x", from: [] },
      where,
      OPENROUTER,
      undefined,
      "one",
    );
    assert.deepEqual(jpeg, {
      files: [path.join(where, "one-1.jpg")],
      cost: 0.0336,
    });
    const webp = await openRouterPictures(
      api(() => picture(PNG, "image/webp")).fetcher,
      "sk-or-1",
      NB3,
      { prompt: "x", from: [] },
      where,
      OPENROUTER,
      undefined,
      "two",
    );
    assert.ok("files" in webp && webp.files[0]?.endsWith("two-1.webp"));
  });

  it("says why it made none: unreachable, the key, the credit, the limit of the key, its rules, its limit of requests, the model, or anything else", async () => {
    const where = folder();
    const ask = (answer: () => Response) =>
      openRouterPictures(
        api(answer).fetcher,
        "sk-or-1",
        NB3,
        { prompt: "x", from: [] },
        where,
      );
    const error = (status: number, error: object) =>
      new Response(JSON.stringify({ error }), { status });
    const unreachable = await openRouterPictures(
      async () => {
        throw new Error("offline");
      },
      "sk-or-1",
      NB3,
      { prompt: "x", from: [] },
      where,
    );
    assert.deepEqual(unreachable, {
      why: "OpenRouter couldn't be reached: offline",
    });
    assert.deepEqual(
      await ask(() => error(401, { code: 401, message: "No auth" })),
      {
        why: "OpenRouter made no picture: it doesn't take the key (No auth). The user signs in again in the settings, under Pictures.",
      },
    );
    assert.deepEqual(
      await ask(() =>
        error(402, {
          message: "Insufficient credits",
          metadata: { limit_source: "openrouter_credits" },
        }),
      ),
      {
        why: `OpenRouter made no picture: the credit is used up (Insufficient credits). The user adds credit at ${OPENROUTER_CREDITS}, which the settings open under Pictures.`,
      },
    );
    assert.deepEqual(
      await ask(() =>
        error(402, {
          message: "Key limit",
          metadata: { limit_source: "openrouter_key_limit" },
        }),
      ),
      {
        why: "OpenRouter made no picture: the key has spent what its limit allows (Key limit). The user raises the limit of the key at OpenRouter, or signs in again.",
      },
    );
    assert.deepEqual(await ask(() => error(403, { message: "Flagged" })), {
      why: "OpenRouter refused the picture by its rules (Flagged).",
    });
    assert.deepEqual(await ask(() => error(429, { message: "Slow down" })), {
      why: "OpenRouter made no picture: its limit of requests is reached for now (Slow down). Wait a little and try again.",
    });
    for (const status of [502, 503]) {
      assert.deepEqual(await ask(() => error(status, { message: "Down" })), {
        why: "The model at OpenRouter made no picture (Down); OpenRouter charges nothing for it. Try again, or choose another picture model.",
      });
    }
    // Without its words, or without JSON, the status says it.
    assert.deepEqual(await ask(() => error(500, { message: "" })), {
      why: "OpenRouter made no picture: status 500",
    });
    assert.deepEqual(await ask(() => new Response("<html>", { status: 418 })), {
      why: "OpenRouter made no picture: status 418",
    });
  });

  it("says that it sent no picture, with what the request cost where OpenRouter tells it", async () => {
    const where = folder();
    const ask = (body: unknown) =>
      openRouterPictures(
        api(() => Response.json(body)).fetcher,
        "sk-or-1",
        GPT,
        { prompt: "x", from: [] },
        where,
      );
    assert.deepEqual(
      await ask({
        data: [{ b64_json: "" }, { url: "x" }],
        usage: { cost: 0.01 },
      }),
      { why: "OpenRouter sent no picture.", cost: 0.01 },
    );
    assert.deepEqual(await ask({ data: "none" }), {
      why: "OpenRouter sent no picture.",
    });
    assert.deepEqual(await ask(null), { why: "OpenRouter sent no picture." });
    // It had begun its answer with success when the model refused or failed.
    assert.deepEqual(
      await ask({
        error: { code: 403, message: "Flagged" },
        usage: { cost: 0 },
      }),
      {
        why: "OpenRouter refused the picture by its rules (Flagged).",
        cost: 0,
      },
    );
    assert.deepEqual(
      await ask({ error: { code: "server_error", message: "Overloaded" } }),
      { why: "OpenRouter made no picture: Overloaded" },
    );
    // One that it refuses at once may be charged too, where it says so.
    assert.deepEqual(
      await openRouterPictures(
        api(() =>
          Response.json(
            { error: { message: "Down" }, usage: { cost: 0.01 } },
            { status: 500 },
          ),
        ).fetcher,
        "sk-or-1",
        GPT,
        { prompt: "x", from: [] },
        where,
      ),
      { why: "OpenRouter made no picture: Down", cost: 0.01 },
    );
  });
});

describe("the credit of a key of OpenRouter", () => {
  /** A fetch that answers each address of OpenRouter as given, 404 elsewhere. */
  const answering = (answers: Record<string, () => Response>) =>
    api((url) => {
      const path = new URL(url).pathname;
      return answers[path]?.() ?? new Response("", { status: 404 });
    });

  it("is what is left of the account, where OpenRouter tells the key", async () => {
    const { asked, fetcher } = answering({
      "/api/v1/credits": () =>
        Response.json({ data: { total_credits: 10, total_usage: 3.75 } }),
    });
    assert.deepEqual(await openRouterCredit(fetcher, "sk-or-1"), {
      left: 6.25,
    });
    assert.equal(asked[0]?.url, `${OPENROUTER}/api/v1/credits`);
    assert.deepEqual(asked[0]?.init.headers, {
      authorization: "Bearer sk-or-1",
    });
    // Never less than nothing.
    assert.deepEqual(
      await openRouterCredit(
        answering({
          "/api/v1/credits": () =>
            Response.json({ data: { total_credits: 1, total_usage: 2 } }),
        }).fetcher,
        "sk-or-1",
      ),
      { left: 0 },
    );
  });

  it("is what is left of the limit of the key, else what it spent, else not known", async () => {
    const refused = () => new Response("{}", { status: 403 });
    assert.deepEqual(
      await openRouterCredit(
        answering({
          "/api/v1/credits": refused,
          "/api/v1/key": () =>
            Response.json({ data: { limit_remaining: 4.5, usage: 0.5 } }),
        }).fetcher,
        "sk-or-1",
        "http://127.0.0.1:9",
      ),
      { left: 4.5 },
    );
    assert.deepEqual(
      await openRouterCredit(
        answering({
          "/api/v1/credits": refused,
          "/api/v1/key": () =>
            Response.json({ data: { limit_remaining: null, usage: 1.2 } }),
        }).fetcher,
        "sk-or-1",
      ),
      { spent: 1.2 },
    );
    assert.equal(
      await openRouterCredit(
        answering({ "/api/v1/key": () => Response.json({ data: {} }) }).fetcher,
        "sk-or-1",
      ),
      null,
    );
    assert.equal(
      await openRouterCredit(async () => {
        throw new Error("offline");
      }, "sk-or-1"),
      null,
    );
  });
});

describe("the key that the sign-in at OpenRouter gives", () => {
  it("comes for the code and its verifier", async () => {
    const { asked, fetcher } = api(() =>
      Response.json({ key: "sk-or-v1-new", user_id: "u" }),
    );
    assert.deepEqual(await openRouterKey(fetcher, "c-1", "v-1"), {
      key: "sk-or-v1-new",
    });
    assert.equal(asked[0]?.url, `${OPENROUTER}/api/v1/auth/keys`);
    assert.equal(asked[0]?.init.method, "POST");
    assert.deepEqual(bodyOf(asked), {
      code: "c-1",
      code_verifier: "v-1",
      code_challenge_method: "S256",
    });
  });

  it("says why there is none", async () => {
    assert.deepEqual(
      await openRouterKey(
        api(
          () =>
            new Response(
              JSON.stringify({ error: { message: "Invalid code" } }),
              { status: 403 },
            ),
        ).fetcher,
        "c-1",
        "v-1",
        "http://127.0.0.1:9",
      ),
      { why: "OpenRouter gave no key for the code: Invalid code" },
    );
    assert.deepEqual(
      await openRouterKey(api(() => Response.json({})).fetcher, "c", "v"),
      { why: "OpenRouter gave no key for the code: status 200" },
    );
    assert.deepEqual(
      await openRouterKey(
        api(() => new Response("<html>", { status: 405 })).fetcher,
        "c",
        "v",
      ),
      { why: "OpenRouter gave no key for the code: status 405" },
    );
    assert.deepEqual(
      await openRouterKey(
        async () => {
          throw new Error("offline");
        },
        "c",
        "v",
      ),
      { why: "OpenRouter couldn't be reached: offline" },
    );
  });
});

describe("pictures of OpenRouter in the chat", () => {
  it("need a key, and come into the chat with their prompt, their model and what they cost", async () => {
    const attached = attachedFiles();
    const shown: ShownPicture[][] = [];
    const host = {
      program: async () => null,
      home: "",
      attached,
      show: (pictures: readonly ShownPicture[]) => shown.push([...pictures]),
      folder,
    };
    assert.deepEqual(
      await openRouterKeyPictures(
        host,
        null,
        api(() => picture()).fetcher,
        "openrouter-nano-banana-3",
        pictureRequest("a fox", 1, [], undefined, {}),
      ),
      {
        why: "No key of OpenRouter is saved: the user signs in to OpenRouter in the settings, under Pictures.",
      },
    );
    const two = api(() => picture(PNG, "image/png", 0.05));
    const made = await openRouterKeyPictures(
      host,
      "sk-or-1",
      two.fetcher,
      "openrouter-gpt-image",
      pictureRequest("a fox", 2, [], undefined, { shape: "landscape" }),
      undefined,
      "http://127.0.0.1:9",
    );
    assert.ok("files" in made);
    // A request for each draft, side by side, and what both cost together.
    assert.equal(two.asked.length, 2);
    assert.equal(two.asked[0]?.url, "http://127.0.0.1:9/api/v1/images");
    assert.equal(made.files.length, 2);
    assert.ok(Math.abs((made.cost ?? 0) - 0.1) < 1e-12);
    const origin = attached.origin(made.files[0] as string);
    assert.deepEqual(origin, {
      prompt: "a fox",
      provider: "openrouter",
      model: "openai/gpt-image-2.6-sunburst",
      cost: 0.05,
    });
    assert.equal(generatedProblem(origin), null);
    assert.equal(shown[0]?.length, 2);
  });

  it("say how many of the drafts didn't come and why, but not of a job that was cancelled", async () => {
    const host = {
      program: async () => null,
      home: "",
      attached: attachedFiles(),
      show: () => {},
      folder,
    };
    // Of three drafts, the first comes, and the model refuses the others.
    const ask = (run?: JobRun) => {
      let asked = 0;
      return openRouterKeyPictures(
        host,
        "sk-or-1",
        async () => {
          asked += 1;
          return asked === 1
            ? picture()
            : new Response(JSON.stringify({ error: { message: "Flagged" } }), {
                status: 403,
              });
        },
        "openrouter-nano-banana-3",
        pictureRequest("a fox", 3, [], undefined, {}),
        run,
      );
    };
    const made = await ask();
    assert.ok("files" in made);
    assert.equal(made.files.length, 1);
    assert.deepEqual(made.missing, {
      count: 2,
      why: "OpenRouter refused the picture by its rules (Flagged).",
    });
    const stop = new AbortController();
    const cancelled = await ask({
      id: "pictures-1",
      signal: stop.signal,
      landed: () => stop.abort(),
    });
    assert.ok("files" in cancelled);
    assert.equal(cancelled.files.length, 1);
    assert.equal("missing" in cancelled, false);
  });

  it("count what a draft cost that a cancelled job asked for, and end its request", async () => {
    const host = {
      program: async () => null,
      home: "",
      attached: attachedFiles(),
      show: () => {},
      folder,
    };
    let release: () => void = () => {};
    let signal: AbortSignal | null | undefined;
    const slow = api(
      () =>
        new Promise<Response>((resolve) => {
          release = () => resolve(picture(PNG, "image/png", 0.04));
        }),
    );
    const jobs = new PictureJobs(() => {});
    const id = jobs.start(1, (run) =>
      openRouterKeyPictures(
        host,
        "sk-or-1",
        async (url, init) => {
          signal = init.signal;
          return slow.fetcher(url, init);
        },
        "openrouter-nano-banana-pro",
        pictureRequest("x", 1, [], undefined, {}),
        run,
      ),
    );
    await new Promise((resolve) => setImmediate(resolve));
    jobs.cancel(id);
    assert.equal(signal?.aborted, true);
    release();
    assert.deepEqual(await jobs.wait(id), {
      why: "The job was cancelled before a picture came.",
      cancelled: true,
      cost: 0.04,
    });
  });

  it("change one region with the region marked, as the API takes no mask", async () => {
    const where = folder();
    const host = {
      program: async () => null,
      home: "",
      attached: attachedFiles(),
      show: () => {},
      folder: () => where,
    };
    const grey = (width: number, height: number, value: number): Pixels => ({
      width,
      height,
      rgba: new Uint8Array(width * height * 4).map((_, at) =>
        at % 4 === 3 ? 255 : value,
      ),
    });
    const original = grey(4, 2, 100);
    const region = new Float32Array([0, 0, 1, 1, 0, 0, 1, 1]);
    const edit = api(() => picture(Buffer.from(encodePng(grey(4, 2, 200)))));
    const made = await openRouterKeyPictures(
      host,
      "sk-or-1",
      edit.fetcher,
      "openrouter-nano-banana-pro",
      pictureRequest("a hat", 1, ["data:image/png;base64,AAAA"], undefined, {
        region: { original, region },
      }),
    );
    assert.ok("files" in made);
    const laid = decodePng(
      new Uint8Array(readFileSync(made.files[0] as string)),
    );
    assert.deepEqual(
      [...(laid?.rgba.subarray(0, 4) ?? [])],
      [100, 100, 100, 255],
    );
    // The picture, and the picture with its region marked, and the words that say so.
    const body = bodyOf(edit.asked);
    assert.equal(body.input_references.length, 2);
    assert.equal(
      body.prompt,
      regionWords("a hat", { x: 0.5, y: 0, width: 0.5, height: 1 }, true),
    );
  });
});
