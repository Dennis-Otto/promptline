import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { googlePictures } from "../src/main/google-pictures.ts";
import { openaiPictures } from "../src/main/openai-pictures.ts";
import { openRouterPictures } from "../src/main/openrouter.ts";
import {
  answerOf,
  PICTURE_LIMIT,
  pictureSignal,
} from "../src/main/picture-request.ts";
import { PICTURE_CATALOG } from "../src/shared/picture-models.ts";
import { tempFolder } from "./temp.ts";

/** An answer whose connection breaks after its first bytes. */
const broken = () =>
  new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"data": ['));
        controller.error(new Error("The connection was reset."));
      },
    }),
  );

describe("a request for a picture", () => {
  it("ends with its job or after its time, which is long enough for any picture", (t) => {
    const time = new AbortController();
    const timeout = t.mock.method(AbortSignal, "timeout", () => time.signal);
    const job = new AbortController();
    const signal = pictureSignal(job.signal);
    const alone = pictureSignal();
    assert.deepEqual(
      timeout.mock.calls.map((call) => call.arguments),
      [[PICTURE_LIMIT], [PICTURE_LIMIT]],
    );
    assert.ok(PICTURE_LIMIT >= 5 * 60_000);
    assert.equal(signal.aborted, false);
    job.abort();
    assert.equal(signal.aborted, true);
    assert.equal(alone.aborted, false);
    time.abort();
    assert.equal(alone.aborted, true);
  });

  it("gives its answer as JSON, null for anything else, and why where it broke off", async () => {
    assert.deepEqual(await answerOf(Response.json({ data: [] })), {
      body: { data: [] },
    });
    assert.deepEqual(await answerOf(new Response("<html>")), { body: null });
    assert.deepEqual(await answerOf(broken()), {
      broken: "The connection was reset.",
    });
  });

  it("tells what a picture cost that came and couldn't be saved, as on a full disk", async () => {
    // A folder that isn't there takes no file.
    const folder = path.join(tempFolder("promptline-request-"), "gone");
    const asked = { prompt: "a fox", from: [] };
    const why = /^The picture came, but couldn't be saved: ENOENT/;
    const costs = [
      await openaiPictures(
        async () =>
          Response.json({
            data: [{ b64_json: "AAAA" }],
            usage: { output_tokens: 1000 },
          }),
        "k",
        { ...asked, count: 1 },
        folder,
      ),
      await googlePictures(
        async () =>
          Response.json({
            candidates: [
              { content: { parts: [{ inlineData: { data: "AAAA" } }] } },
            ],
          }),
        "k",
        PICTURE_CATALOG["nano-banana-3"],
        asked,
        folder,
      ),
      await openRouterPictures(
        async () =>
          Response.json({
            data: [{ b64_json: "AAAA" }],
            usage: { cost: 0.05 },
          }),
        "k",
        PICTURE_CATALOG["openrouter-gpt-image"],
        asked,
        folder,
      ),
    ].map((made) => {
      assert.match("why" in made ? made.why : "", why);
      return made.cost;
    });
    assert.deepEqual(costs, [0.03, 0.0336, 0.05]);
  });

  it("says of each API that the answer broke off, not that it sent no picture", async () => {
    const folder = tempFolder("promptline-request-");
    const asked = { prompt: "a fox", from: [] };
    const fetcher = async () => broken();
    const why = "broke off: The connection was reset.";
    assert.deepEqual(
      await openaiPictures(fetcher, "k", { ...asked, count: 1 }, folder),
      { why: `The answer of the OpenAI API ${why}` },
    );
    assert.deepEqual(
      await googlePictures(
        fetcher,
        "k",
        PICTURE_CATALOG["nano-banana-3"],
        asked,
        folder,
      ),
      { why: `The answer of the Gemini API ${why}` },
    );
    assert.deepEqual(
      await openRouterPictures(
        fetcher,
        "k",
        PICTURE_CATALOG["openrouter-gpt-image"],
        asked,
        folder,
      ),
      { why: `The answer of OpenRouter ${why}` },
    );
  });
});
