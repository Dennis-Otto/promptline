import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { attachedFiles } from "../src/main/attached.ts";
import {
  GOOGLE_API,
  GOOGLE_LIMITS,
  googleCost,
  googlePictures,
} from "../src/main/google-pictures.ts";
import type { Fetcher } from "../src/main/openai-pictures.ts";
import { PictureJobs } from "../src/main/picture-jobs.ts";
import {
  googleKeyPictures,
  pictureRequest,
  type ShownPicture,
} from "../src/main/pictures.ts";
import { generatedProblem } from "../src/shared/document/model.ts";
import { PICTURE_CATALOG } from "../src/shared/picture-models.ts";
import { decodePng, encodePng, type Pixels } from "../src/shared/png.ts";
import { regionWords } from "../src/shared/region-edit.ts";
import { tempFolder } from "./temp.ts";

const NB3 = PICTURE_CATALOG["nano-banana-3"];
const PRO = PICTURE_CATALOG["nano-banana-pro"];

/** A PNG of one pixel, as the API sends it. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

function folder(): string {
  return tempFolder("promptline-google-");
}

/** A fetch that answers as the API does, and keeps what it was asked. */
function api(answer: () => Response | Promise<Response>) {
  const asked: { url: string; init: RequestInit }[] = [];
  const fetcher: Fetcher = async (url, init) => {
    asked.push({ url, init });
    return answer();
  };
  return { asked, fetcher };
}

/** The usage of a picture of 1K with a little thinking, as Google counts it. */
const USAGE = {
  promptTokenCount: 1000,
  candidatesTokenCount: 1130,
  thoughtsTokenCount: 200,
  candidatesTokensDetails: [
    { modality: "IMAGE", tokenCount: 1120 },
    { modality: "TEXT", tokenCount: 10 },
  ],
};

/** An answer of the API with a picture, a thought before it and a word after it. */
const picture = (data = PNG, mimeType = "image/png") =>
  Response.json({
    candidates: [
      {
        content: {
          parts: [
            { text: "Let me draw.", thought: true },
            {
              thought: true,
              inlineData: { mimeType, data: "AAAA" },
            },
            { inlineData: { mimeType, data: data.toString("base64") } },
            { text: "Here it is." },
          ],
        },
        finishReason: "STOP",
      },
    ],
    usageMetadata: USAGE,
  });

describe("what a request to the Gemini API cost", () => {
  it("prices the words, the thinking and the pictures each at its rate", () => {
    const cost = googleCost(NB3, USAGE, 1);
    assert.ok(
      Math.abs(cost - (1000 * 1.5 + 210 * 7.5 + 1120 * 30) / 1_000_000) < 1e-12,
    );
  });

  it("takes the answer for its pictures where the API doesn't tell them apart", () => {
    assert.ok(
      Math.abs(
        googleCost(PRO, { candidatesTokenCount: 1120 }, 1) -
          (1120 * 120) / 1_000_000,
      ) < 1e-12,
    );
    // Counts that aren't numbers count nothing.
    assert.equal(
      googleCost(
        PRO,
        {
          promptTokenCount: "many",
          candidatesTokensDetails: [{ modality: "IMAGE", tokenCount: -1 }],
        },
        1,
      ),
      0,
    );
  });

  it("is the price of a picture where the API sent no usage", () => {
    assert.equal(googleCost(PRO, undefined, 2), 0.268);
    assert.equal(googleCost({ provider: "google" }, USAGE, 2), 0);
  });
});

describe("pictures from the Gemini API of Google", () => {
  it("asks for a new one from a prompt, with the key, and saves it as a file", async () => {
    const where = folder();
    const { asked, fetcher } = api(() => picture());
    const made = await googlePictures(
      fetcher,
      "AIza-1",
      NB3,
      { prompt: "a fox", from: [] },
      where,
    );
    assert.ok("files" in made);
    assert.deepEqual(made.files, [path.join(where, "picture-1.png")]);
    assert.deepEqual(readFileSync(path.join(where, "picture-1.png")), PNG);
    assert.equal(made.cost, googleCost(NB3, USAGE, 1));
    assert.equal(
      asked[0]?.url,
      `${GOOGLE_API}/gemini-nano-banana-3:generateContent`,
    );
    assert.equal(asked[0]?.init.method, "POST");
    assert.deepEqual(asked[0]?.init.headers, {
      "x-goog-api-key": "AIza-1",
      "content-type": "application/json",
    });
    // Without a job that stops it, it ends after its time alone.
    assert.equal(asked[0]?.init.signal?.aborted, false);
    assert.deepEqual(JSON.parse(String(asked[0]?.init.body)), {
      contents: [{ role: "user", parts: [{ text: "a fox" }] }],
      generationConfig: {
        responseModalities: ["TEXT", "IMAGE"],
        imageConfig: { aspectRatio: "1:1", imageSize: "1K" },
      },
    });
  });

  it("starts from pictures of the chat, in the shape asked, on a clear background where the model makes one", async () => {
    const stop = new AbortController();
    const clear = api(() => picture());
    await googlePictures(
      clear.fetcher,
      "AIza-1",
      NB3,
      {
        prompt: "in blue",
        from: ["data:image/png;base64,AAAA", "data:image/jpeg;base64,BBBB"],
        shape: "landscape",
        clear: true,
      },
      folder(),
      stop.signal,
      "draft",
    );
    assert.equal(clear.asked[0]?.init.signal?.aborted, false);
    stop.abort();
    assert.equal(clear.asked[0]?.init.signal?.aborted, true);
    assert.deepEqual(JSON.parse(String(clear.asked[0]?.init.body)), {
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType: "image/png", data: "AAAA" } },
            { inlineData: { mimeType: "image/jpeg", data: "BBBB" } },
            { text: "in blue" },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ["TEXT", "IMAGE"],
        imageConfig: {
          aspectRatio: "3:2",
          imageSize: "1K",
          background: "TRANSPARENT",
        },
      },
    });
    // Nano Banana Pro makes no clear background itself: Promptline clears it after.
    const pro = api(() => picture());
    await googlePictures(
      pro.fetcher,
      "AIza-1",
      PRO,
      { prompt: "x", from: [], shape: "portrait", clear: true },
      folder(),
    );
    const body = JSON.parse(String(pro.asked[0]?.init.body));
    assert.equal(
      pro.asked[0]?.url,
      `${GOOGLE_API}/gemini-3-pro-image:generateContent`,
    );
    assert.deepEqual(body.generationConfig.imageConfig, {
      aspectRatio: "2:3",
      imageSize: "1K",
    });
  });

  it("saves a JPEG and a WebP by their kind", async () => {
    const where = folder();
    const jpeg = await googlePictures(
      api(() => picture(PNG, "image/jpeg")).fetcher,
      "k",
      NB3,
      { prompt: "x", from: [] },
      where,
      undefined,
      "a",
    );
    const webp = await googlePictures(
      api(() => picture(PNG, "image/webp")).fetcher,
      "k",
      NB3,
      { prompt: "x", from: [] },
      where,
      undefined,
      "b",
    );
    assert.deepEqual(
      [jpeg, webp].map((each) => ("files" in each ? each.files : each.why)),
      [[path.join(where, "a-1.jpg")], [path.join(where, "b-1.webp")]],
    );
  });

  it("says why it made none: unreachable, a limit, no credit, a key it doesn't take, or anything else", async () => {
    const ask = (answer: () => Response | Promise<Response>) =>
      googlePictures(
        api(answer).fetcher,
        "k",
        NB3,
        { prompt: "x", from: [] },
        folder(),
      );
    assert.deepEqual(
      await ask(() => {
        throw new Error("offline");
      }),
      { why: "The Gemini API couldn't be reached: offline" },
    );
    const failing = (status: number, error?: object) => () =>
      Response.json(error ? { error } : {}, { status });
    const limit = await ask(
      failing(429, { message: "Quota exceeded", status: "RESOURCE_EXHAUSTED" }),
    );
    assert.ok("why" in limit);
    assert.match(limit.why, /limit of the key's project at Google is reached/);
    assert.match(limit.why, /\(Quota exceeded\)/);
    assert.ok(limit.why.includes(GOOGLE_LIMITS));
    const credit = await ask(failing(402));
    assert.ok("why" in credit);
    assert.match(
      credit.why,
      /credit of the key's project at Google is used up \(status 402\)/,
    );
    for (const refused of [
      failing(400, {
        message: "API key not valid. Please pass a valid API key.",
        status: "INVALID_ARGUMENT",
      }),
      failing(403, { message: "", status: "PERMISSION_DENIED" }),
      failing(401),
    ]) {
      const made = await ask(refused);
      assert.ok("why" in made);
      assert.match(
        made.why,
        /doesn't take the key, or its project has no billing/,
      );
    }
    assert.deepEqual(await ask(() => new Response("broken", { status: 500 })), {
      why: "The Gemini API made no picture: status 500",
    });
    // An argument that isn't the key, such as a picture that the model can't read.
    assert.deepEqual(
      await ask(
        failing(400, {
          message: "Unable to process input image.",
          status: "INVALID_ARGUMENT",
        }),
      ),
      {
        why: "The Gemini API made no picture: Unable to process input image.",
      },
    );
    assert.deepEqual(
      await ask(failing(503, { message: "The model is overloaded." })),
      { why: "The Gemini API made no picture: The model is overloaded." },
    );
  });

  it("says that it sent no picture, by its rules or with its words, and what the request cost", async () => {
    const ask = (body: object) =>
      googlePictures(
        api(() => Response.json(body)).fetcher,
        "k",
        PRO,
        { prompt: "x", from: [] },
        folder(),
      );
    assert.deepEqual(
      await ask({
        promptFeedback: { blockReason: "PROHIBITED_CONTENT" },
        usageMetadata: { promptTokenCount: 500 },
      }),
      {
        why: "The Gemini API refused the picture by its rules (PROHIBITED_CONTENT).",
        cost: 0.001,
      },
    );
    assert.deepEqual(
      await ask({
        candidates: [
          {
            content: { parts: [{ text: "I can't draw that person." }] },
            finishReason: "IMAGE_SAFETY",
          },
        ],
      }),
      {
        why: "The Gemini API refused the picture by its rules (IMAGE_SAFETY): I can't draw that person.",
      },
    );
    assert.deepEqual(
      await ask({
        candidates: [
          {
            content: { parts: [{ text: "What size?" }] },
            finishReason: "STOP",
          },
        ],
      }),
      { why: "The Gemini API sent no picture: What size?" },
    );
    assert.deepEqual(await ask({}), {
      why: "The Gemini API sent no picture.",
    });
    // A part without words or a picture, as a picture without its data, says nothing.
    assert.deepEqual(
      await ask({
        candidates: [
          { content: { parts: [{ inlineData: { mimeType: "image/png" } }] } },
        ],
      }),
      { why: "The Gemini API sent no picture." },
    );
  });
});

describe("pictures of Nano Banana in the chat", () => {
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
      await googleKeyPictures(
        host,
        null,
        api(() => picture()).fetcher,
        "nano-banana-3",
        pictureRequest("a fox", 1, [], undefined, {}),
      ),
      {
        why: "No key of the Gemini API of Google is saved: the user adds one in the settings, under Pictures.",
      },
    );
    const two = api(() => picture());
    const made = await googleKeyPictures(
      host,
      "AIza-1",
      two.fetcher,
      "nano-banana-pro",
      pictureRequest("a fox", 2, [], undefined, { shape: "landscape" }),
    );
    assert.ok("files" in made);
    // A request for each draft, side by side, and what both cost together.
    assert.equal(two.asked.length, 2);
    assert.equal(made.files.length, 2);
    assert.ok(
      Math.abs((made.cost ?? 0) - 2 * googleCost(PRO, USAGE, 1)) < 1e-12,
    );
    const origin = attached.origin(made.files[0] as string);
    assert.deepEqual(origin, {
      prompt: "a fox",
      provider: "google",
      model: "gemini-3-pro-image",
      cost: googleCost(PRO, USAGE, 1),
    });
    assert.equal(generatedProblem(origin), null);
    assert.equal(shown[0]?.length, 2);
    assert.equal(
      JSON.parse(String(two.asked[0]?.init.body)).generationConfig.imageConfig
        .aspectRatio,
      "3:2",
    );
  });

  it("change one region with the region marked, as the API takes no mask, and count a cancelled draft's cost", async () => {
    const attached = attachedFiles();
    const where = folder();
    const host = {
      program: async () => null,
      home: "",
      attached,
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
    const made = await googleKeyPictures(
      host,
      "AIza-1",
      edit.fetcher,
      "nano-banana-3",
      pictureRequest("a hat", 1, ["data:image/png;base64,AAAA"], undefined, {
        region: { original, region },
      }),
    );
    assert.ok("files" in made);
    assert.deepEqual(made.files, [
      path.join(where, "picture-1-1-1-region.png"),
    ]);
    const laid = decodePng(
      new Uint8Array(readFileSync(made.files[0] as string)),
    );
    assert.deepEqual(
      [...(laid?.rgba.subarray(0, 4) ?? [])],
      [100, 100, 100, 255],
    );
    // The picture, and the picture with its region marked, and the words that say so.
    const parts = JSON.parse(String(edit.asked[0]?.init.body)).contents[0]
      .parts;
    assert.equal(parts.length, 3);
    assert.equal(
      parts[2].text,
      regionWords("a hat", { x: 0.5, y: 0, width: 0.5, height: 1 }, true),
    );
    // A job cancelled while its draft was asked for keeps no picture, but owes for it.
    let release: () => void = () => {};
    const slow = api(
      () =>
        new Promise<Response>((resolve) => {
          release = () => resolve(picture());
        }),
    );
    const jobs = new PictureJobs(() => {});
    const id = jobs.start(1, (run) =>
      googleKeyPictures(
        host,
        "AIza-1",
        slow.fetcher,
        "nano-banana-3",
        pictureRequest("x", 1, [], undefined, {}),
        run,
      ),
    );
    await new Promise((resolve) => setImmediate(resolve));
    jobs.cancel(id);
    release();
    assert.deepEqual(await jobs.wait(id), {
      why: "The job was cancelled before a picture came.",
      cancelled: true,
      cost: googleCost(NB3, USAGE, 1),
    });
  });

  it("show a failure of every draft with what the drafts cost", async () => {
    const host = {
      program: async () => null,
      home: "",
      attached: attachedFiles(),
      show: () => {},
      folder,
    };
    const made = await googleKeyPictures(
      host,
      "AIza-1",
      api(() =>
        Response.json({
          promptFeedback: { blockReason: "SAFETY" },
          usageMetadata: { promptTokenCount: 1000 },
        }),
      ).fetcher,
      "nano-banana-3",
      pictureRequest("x", 2, [], undefined, {}),
    );
    assert.deepEqual(made, {
      why: "The Gemini API refused the picture by its rules (SAFETY).",
      cost: 2 * 0.0015,
    });
  });
});
