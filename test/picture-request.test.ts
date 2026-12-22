import assert from "node:assert/strict";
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
