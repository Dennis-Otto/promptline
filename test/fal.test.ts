import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FAL_EVERY,
  FAL_LONGEST,
  FAL_LOST,
  FAL_MODEL,
  FAL_QUEUE,
  FalError,
  type FalHost,
  type FalResponse,
  falModel,
  falQueue,
} from "../src/main/fal.ts";

const GLB = Uint8Array.from([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0]);
const REQUESTS = `${FAL_QUEUE}/fal-ai/trellis/requests/r1`;

/** An answer of JSON or of bytes, of a status. */
function answer(status: number, body: unknown): FalResponse {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => {
      if (body instanceof Uint8Array || body === undefined) {
        throw new SyntaxError("no JSON");
      }
      return body;
    },
    arrayBuffer: async () =>
      (body instanceof Uint8Array ? body : new Uint8Array(0))
        .buffer as ArrayBuffer,
  };
}

/** A fal.ai that answers each address as `routes` says, and keeps what was asked. */
function fakeFal(
  routes: Record<string, FalResponse[] | (() => FalResponse)>,
  asked: { url: string; method: string; key?: string; body?: string }[] = [],
  clock = { now: 0 },
): FalHost {
  return {
    fetch: async (url, init) => {
      asked.push({
        url,
        method: init?.method ?? "GET",
        ...(init?.headers?.Authorization
          ? { key: init.headers.Authorization }
          : {}),
        ...(init?.body ? { body: init.body } : {}),
      });
      const route = routes[url];
      if (!route) {
        throw new Error(`nothing at ${url}`);
      }
      return typeof route === "function"
        ? route()
        : (route.shift() as FalResponse);
    },
    wait: async (ms) => {
      clock.now += ms;
    },
    now: () => clock.now,
  };
}

const SUBMITTED = answer(200, {
  request_id: "r1",
  status_url: `${REQUESTS}/status`,
  response_url: REQUESTS,
  cancel_url: `${REQUESTS}/cancel`,
});

describe("a model of fal.ai", () => {
  it("is queued with the key, asked after until done, and fetched without the key", async () => {
    const asked: {
      url: string;
      method: string;
      key?: string;
      body?: string;
    }[] = [];
    const glb = await falModel(
      fakeFal(
        {
          [`${FAL_QUEUE}/${FAL_MODEL}`]: [SUBMITTED],
          [`${REQUESTS}/status`]: [
            answer(200, { status: "IN_QUEUE", queue_position: 2 }),
            answer(200, { status: "IN_PROGRESS" }),
            answer(200, { status: "COMPLETED" }),
          ],
          [REQUESTS]: [
            answer(200, {
              model_mesh: { url: "https://v3b.fal.media/files/b/x/model.glb" },
            }),
          ],
          "https://v3b.fal.media/files/b/x/model.glb": [answer(200, GLB)],
        },
        asked,
      ),
      "secret",
      "data:image/png;base64,AA",
    );
    assert.deepEqual(glb, GLB);
    assert.deepEqual(asked[0], {
      url: `${FAL_QUEUE}/${FAL_MODEL}`,
      method: "POST",
      key: "Key secret",
      body: JSON.stringify({ image_url: "data:image/png;base64,AA" }),
    });
    assert.equal(
      asked.filter((each) => each.url.endsWith("/status")).length,
      3,
    );
    assert.deepEqual(asked.at(-1), {
      url: "https://v3b.fal.media/files/b/x/model.glb",
      method: "GET",
    });
    assert.ok(asked.slice(0, -1).every((each) => each.key === "Key secret"));
  });

  it("says why fal.ai refused it", async () => {
    const refused = async (status: number, body?: unknown) => {
      try {
        await falModel(
          fakeFal({ [`${FAL_QUEUE}/${FAL_MODEL}`]: [answer(status, body)] }),
          "secret",
          "data:,",
        );
      } catch (error) {
        assert.ok(error instanceof FalError);
        return (error as Error).message;
      }
      return assert.fail("no refusal");
    };
    assert.match(
      await refused(401, { detail: "Unauthorized" }),
      /didn't take the key/,
    );
    assert.match(await refused(403), /didn't take the key/);
    assert.match(await refused(402), /asks for credit/);
    assert.equal(
      await refused(422, {
        detail: [{ msg: "image too large" }, { msg: 3 }, {}],
      }),
      "fal.ai answered HTTP 422: image too large.",
    );
    assert.equal(
      await refused(504, {
        detail: "request timeout",
        error_type: "request_timeout",
      }),
      "fal.ai answered HTTP 504: request timeout.",
    );
    assert.equal(await refused(500), "fal.ai answered HTTP 500.");
    assert.equal(
      await refused(500, { detail: { what: 1 } }),
      "fal.ai answered HTTP 500.",
    );
  });

  it("follows no address outside fal.ai, and sends the key to no other host", async () => {
    const asked: { url: string; method: string; key?: string }[] = [];
    await assert.rejects(
      falModel(
        fakeFal(
          {
            [`${FAL_QUEUE}/${FAL_MODEL}`]: [
              answer(200, {
                status_url: "https://evil.example/status",
                response_url: REQUESTS,
              }),
            ],
          },
          asked,
        ),
        "secret",
        "data:,",
      ),
      /outside its queue/,
    );
    assert.equal(asked.length, 1);
    for (const response_url of [
      3,
      "not an address",
      "http://queue.fal.run/x",
    ]) {
      await assert.rejects(
        falModel(
          fakeFal({
            [`${FAL_QUEUE}/${FAL_MODEL}`]: [
              answer(200, { status_url: `${REQUESTS}/status`, response_url }),
            ],
          }),
          "secret",
          "data:,",
        ),
        /outside its queue/,
      );
    }
    for (const url of [
      "https://evil.example/model.glb",
      "http://v3.fal.media/model.glb",
      undefined,
    ]) {
      await assert.rejects(
        falModel(
          fakeFal({
            [`${FAL_QUEUE}/${FAL_MODEL}`]: [SUBMITTED],
            [`${REQUESTS}/status`]: [answer(200, { status: "COMPLETED" })],
            [REQUESTS]: [answer(200, { model_mesh: { url } })],
          }),
          "secret",
          "data:,",
        ),
        /outside its store/,
      );
    }
    // fal.media itself is fal.ai's store too.
    const glb = await falModel(
      fakeFal({
        [`${FAL_QUEUE}/${FAL_MODEL}`]: [SUBMITTED],
        [`${REQUESTS}/status`]: [answer(200, { status: "COMPLETED" })],
        [REQUESTS]: [
          answer(200, { model_mesh: { url: "https://fal.media/files/m.glb" } }),
        ],
        "https://fal.media/files/m.glb": [answer(200, GLB)],
      }),
      "secret",
      "data:,",
    );
    assert.deepEqual(glb, GLB);
  });

  it("says when fal.ai failed the model, or answered the state or the result with an error", async () => {
    await assert.rejects(
      falModel(
        fakeFal({
          [`${FAL_QUEUE}/${FAL_MODEL}`]: [SUBMITTED],
          [`${REQUESTS}/status`]: [
            answer(200, { status: "COMPLETED", error: "out of memory" }),
          ],
        }),
        "secret",
        "data:,",
      ),
      /fal\.ai made no model: out of memory\./,
    );
    await assert.rejects(
      falModel(
        fakeFal({
          [`${FAL_QUEUE}/${FAL_MODEL}`]: [SUBMITTED],
          [`${REQUESTS}/status`]: [answer(500, undefined)],
        }),
        "secret",
        "data:,",
      ),
      /HTTP 500/,
    );
    await assert.rejects(
      falModel(
        fakeFal({
          [`${FAL_QUEUE}/${FAL_MODEL}`]: [SUBMITTED],
          [`${REQUESTS}/status`]: [
            answer(200, { status: "COMPLETED", error: "" }),
          ],
          [REQUESTS]: [answer(404, { detail: "gone" })],
        }),
        "secret",
        "data:,",
      ),
      /HTTP 404: gone/,
    );
  });

  it("keeps a model that it queued through a moment without a connection, as the user pays for it", async () => {
    /** Answers in turn, one of which is a connection that breaks. */
    const inTurn = (...answers: (FalResponse | Error)[]) => {
      return () => {
        const next = answers.shift();
        if (next instanceof Error || !next) {
          throw next ?? new Error("asked once more");
        }
        return next;
      };
    };
    const lost = () => new Error("net::ERR_NETWORK_CHANGED");
    const cut: FalResponse = {
      ...answer(200, GLB),
      arrayBuffer: async () => {
        throw lost();
      },
    };
    const clock = { now: 0 };
    const asked: { url: string; method: string }[] = [];
    const glb = await falModel(
      fakeFal(
        {
          [`${FAL_QUEUE}/${FAL_MODEL}`]: [SUBMITTED],
          [`${REQUESTS}/status`]: inTurn(
            answer(200, { status: "IN_QUEUE" }),
            lost(),
            answer(503, { detail: "no healthy upstream" }),
            // The page of a hotel's network, which is no JSON.
            answer(200, undefined),
            answer(200, { status: "COMPLETED" }),
          ),
          [REQUESTS]: inTurn(
            lost(),
            answer(200, { model_mesh: { url: "https://v3.fal.media/m.glb" } }),
          ),
          "https://v3.fal.media/m.glb": inTurn(
            lost(),
            answer(502, undefined),
            cut,
            answer(200, GLB),
          ),
        },
        asked,
        clock,
      ),
      "secret",
      "data:,",
    );
    assert.deepEqual(glb, GLB);
    // One model, queued and paid once.
    assert.equal(asked.filter((each) => each.method === "POST").length, 1);
    assert.equal(clock.now, 8 * FAL_EVERY);
    // A connection that stays away ends it after a minute, saying why.
    clock.now = 0;
    await assert.rejects(
      falModel(
        fakeFal(
          {
            [`${FAL_QUEUE}/${FAL_MODEL}`]: [SUBMITTED],
            [`${REQUESTS}/status`]: () => {
              throw lost();
            },
          },
          [],
          clock,
        ),
        "secret",
        "data:,",
      ),
      (error: unknown) =>
        error instanceof FalError &&
        /couldn't be reached \(net::ERR_NETWORK_CHANGED\)/.test(error.message),
    );
    assert.equal(clock.now, FAL_LOST);
    // Before it is queued, nothing is paid yet, and the user hears of it at once.
    clock.now = 0;
    await assert.rejects(
      falModel(
        fakeFal(
          { [`${FAL_QUEUE}/${FAL_MODEL}`]: [answer(503, undefined)] },
          [],
          clock,
        ),
        "secret",
        "data:,",
      ),
      /HTTP 503/,
    );
    assert.equal(clock.now, 0);
  });

  it("cancels a model that takes too long", async () => {
    const asked: { url: string; method: string }[] = [];
    const clock = { now: 0 };
    await assert.rejects(
      falModel(
        fakeFal(
          {
            [`${FAL_QUEUE}/${FAL_MODEL}`]: [SUBMITTED],
            [`${REQUESTS}/status`]: () => answer(200, { status: "IN_QUEUE" }),
            [`${REQUESTS}/cancel`]: [
              answer(202, { status: "CANCELLATION_REQUESTED" }),
            ],
          },
          asked,
          clock,
        ),
        "secret",
        "data:,",
      ),
      /within 10 minutes; it was cancelled/,
    );
    assert.equal(clock.now, FAL_LONGEST);
    assert.equal(
      asked.filter((each) => each.url.endsWith("/status")).length,
      FAL_LONGEST / FAL_EVERY + 1,
    );
    assert.deepEqual(asked.at(-1), {
      url: `${REQUESTS}/cancel`,
      method: "PUT",
      key: "Key secret",
    });
    // Without an address to cancel, or where cancelling fails, it says so all the same.
    for (const cancel_url of [undefined, `${REQUESTS}/cancel`]) {
      await assert.rejects(
        falModel(
          fakeFal(
            {
              [`${FAL_QUEUE}/${FAL_MODEL}`]: [
                answer(200, {
                  status_url: `${REQUESTS}/status`,
                  response_url: REQUESTS,
                  cancel_url,
                }),
              ],
              [`${REQUESTS}/status`]: () =>
                answer(200, { status: "IN_PROGRESS" }),
            },
            [],
            { now: 0 },
          ),
          "secret",
          "data:,",
        ),
        /it was cancelled/,
      );
    }
  });

  it("says when fal.ai can't be reached, or its model doesn't download or is none", async () => {
    await assert.rejects(
      falModel(fakeFal({}), "secret", "data:,"),
      /fal\.ai couldn't be reached \(nothing at/,
    );
    const done = (file: Record<string, FalResponse[]>) =>
      fakeFal({
        [`${FAL_QUEUE}/${FAL_MODEL}`]: [SUBMITTED],
        [`${REQUESTS}/status`]: [answer(200, { status: "COMPLETED" })],
        [REQUESTS]: [
          answer(200, { model_mesh: { url: "https://v3.fal.media/m.glb" } }),
        ],
        ...file,
      });
    await assert.rejects(
      falModel(done({}), "secret", "data:,"),
      /didn't download \(nothing at/,
    );
    await assert.rejects(
      falModel(
        done({ "https://v3.fal.media/m.glb": [answer(403, undefined)] }),
        "secret",
        "data:,",
      ),
      /didn't download \(HTTP 403\)/,
    );
    const huge = new Uint8Array(100 * 1024 * 1024 + 1);
    huge.set(GLB);
    for (const bytes of [Uint8Array.of(1, 2, 3), new Uint8Array(20), huge]) {
      await assert.rejects(
        falModel(
          done({ "https://v3.fal.media/m.glb": [answer(200, bytes)] }),
          "secret",
          "data:,",
        ),
        /no GLB/,
      );
    }
  });

  it("goes to the queue of a test where the environment names one, which serves the files too", async () => {
    assert.equal(falQueue({}), FAL_QUEUE);
    assert.equal(
      falQueue({ PROMPTLINE_FAL_URL: "http://127.0.0.1:9/" }),
      "http://127.0.0.1:9",
    );
    const queue = "http://127.0.0.1:9";
    const host = fakeFal({
      [`${queue}/${FAL_MODEL}`]: [
        answer(200, { status_url: `${queue}/s`, response_url: `${queue}/r` }),
      ],
      [`${queue}/s`]: [answer(200, { status: "COMPLETED" })],
      [`${queue}/r`]: [answer(200, { model_mesh: { url: `${queue}/m.glb` } })],
      [`${queue}/m.glb`]: [answer(200, GLB)],
    });
    assert.deepEqual(
      await falModel({ ...host, queue }, "secret", "data:,"),
      GLB,
    );
  });
});
