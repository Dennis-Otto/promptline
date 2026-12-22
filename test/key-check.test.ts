import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkKey } from "../src/main/key-check.ts";
import type { Fetcher } from "../src/main/openai-pictures.ts";

/** A fetch that answers with the status, and keeps what it was asked. */
function answering(status: number | Error, body = "{}") {
  const asked: { url: string; init: RequestInit }[] = [];
  const fetcher: Fetcher = async (url, init) => {
    asked.push({ url, init });
    if (status instanceof Error) {
      throw status;
    }
    return new Response(body, { status });
  };
  return { asked, fetcher };
}

describe("the check of a key as the settings save it", () => {
  it("asks OpenAI for its models with the key", async () => {
    const api = answering(200);
    assert.equal(await checkKey(api.fetcher, "openai", " sk-1 "), "valid");
    assert.equal(api.asked[0]?.url, "https://api.openai.com/v1/models");
    assert.equal(api.asked[0]?.init.method, "GET");
    assert.deepEqual(api.asked[0]?.init.headers, {
      authorization: "Bearer sk-1",
    });
    assert.ok(api.asked[0]?.init.signal instanceof AbortSignal);
  });

  it("asks Google for the model of Nano Banana 3 with the key", async () => {
    const api = answering(200);
    assert.equal(await checkKey(api.fetcher, "google", "AIza-1"), "valid");
    assert.equal(
      api.asked[0]?.url,
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-3",
    );
    assert.deepEqual(api.asked[0]?.init.headers, {
      "x-goog-api-key": "AIza-1",
    });
  });

  it("asks OpenRouter for the key itself", async () => {
    const api = answering(200);
    assert.equal(await checkKey(api.fetcher, "openrouter", "sk-or-1"), "valid");
    assert.equal(api.asked[0]?.url, "https://openrouter.ai/api/v1/key");
    assert.deepEqual(api.asked[0]?.init.headers, {
      authorization: "Bearer sk-or-1",
    });
  });

  it("refuses a key that the provider says isn't valid", async () => {
    for (const status of [400, 401, 403]) {
      assert.equal(
        await checkKey(answering(status).fetcher, "google", "bad"),
        "invalid",
      );
    }
  });

  it("keeps a key that the provider refuses for another reason than the key", async () => {
    // A key of OpenAI for pictures alone may not list the models.
    for (const [provider, status, message] of [
      [
        "openai",
        403,
        "You have insufficient permissions for this operation. Missing scopes: api.model.read.",
      ],
      ["openai", 401, "Missing scopes: model.request"],
    ] as const) {
      assert.equal(
        await checkKey(
          answering(status, JSON.stringify({ error: { message } })).fetcher,
          provider,
          "sk-1",
        ),
        "unknown",
      );
    }
    assert.equal(
      await checkKey(
        answering(
          400,
          JSON.stringify({
            error: {
              status: "FAILED_PRECONDITION",
              message: "User location is not supported for the API use.",
            },
          }),
        ).fetcher,
        "google",
        "AIza-1",
      ),
      "unknown",
    );
  });

  it("leaves it to the provider where it can't tell", async () => {
    assert.equal(
      await checkKey(answering(500).fetcher, "openai", "sk-1"),
      "unknown",
    );
    assert.equal(
      await checkKey(answering(new Error("offline")).fetcher, "openai", "sk-1"),
      "unknown",
    );
    // fal.ai has no request that checks a key for nothing.
    const fal = answering(200);
    assert.equal(await checkKey(fal.fetcher, "fal", "key"), "unknown");
    assert.equal(fal.asked.length, 0);
  });

  it("asks the server of the environment in place of the provider, as the end-to-end test does", async () => {
    const api = answering(200);
    assert.equal(
      await checkKey(api.fetcher, "google", "AIza-1", "http://127.0.0.1:9/"),
      "valid",
    );
    assert.equal(api.asked[0]?.url, "http://127.0.0.1:9/google");
    assert.deepEqual(api.asked[0]?.init.headers, {
      "x-goog-api-key": "AIza-1",
    });
    assert.equal(
      await checkKey(api.fetcher, "fal", "key", "http://127.0.0.1:9"),
      "unknown",
    );
    assert.equal(api.asked.length, 1);
  });
});
