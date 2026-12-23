import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { connect } from "node:net";
import { describe, it } from "node:test";
import {
  CALLBACK_PATH,
  CLOSE_LIMIT,
  challengeOf,
  type SignIn,
  type SignInFailure,
  signInOpenRouter,
} from "../src/main/openrouter-sign-in.ts";

/** Random bytes that a test knows: the verifier of 32 bytes of 1, the state of 16 of 2. */
const random = (size: number) => Buffer.alloc(size, size === 32 ? 1 : 2);
const VERIFIER = Buffer.alloc(32, 1).toString("base64url");
const STATE = Buffer.alloc(16, 2).toString("base64url");

/** The words of the page at the end, as the app gives them, with what markup reads. */
const page = (failure: SignInFailure | null) => ({
  lang: "en",
  title: "Promptline & <OpenRouter>",
  body: failure ? `Not signed in: "${failure}"` : "Signed in.",
});

/**
 * A sign-in whose browser is the test: `browse` gets the page of authorization that
 * Promptline opened, and goes on as the user and OpenRouter would. Its result comes
 * once the browser is done as well.
 */
function signIn(
  browse: (authorize: URL) => Promise<void> | void,
  more: Partial<SignIn> = {},
) {
  const traded: [string, string][] = [];
  const browsed = Promise.withResolvers<void>();
  let opened = false;
  const signed = signInOpenRouter({
    auth: "https://openrouter.test/auth",
    open: (url) => {
      opened = true;
      // The browser goes on after the page opened, as the system's does.
      setImmediate(() =>
        Promise.resolve(browse(new URL(url))).then(browsed.resolve),
      );
    },
    trade: async (code, verifier) => {
      traded.push([code, verifier]);
      return code === "good" ? { key: "sk-or-v1-made" } : { why: "Bad code" };
    },
    page,
    random,
    ...more,
  });
  // Where no browser opened, as where the browser is the test's own, none is waited for.
  const result = signed.then(async (made) => {
    if (opened && !more.open) {
      await browsed.promise;
    }
    return made;
  });
  return { result, traded };
}

/** The callback that OpenRouter sends the browser to, with its parameters. */
async function back(authorize: URL, query: Record<string, string>, path = "") {
  const callback = new URL(
    path || (authorize.searchParams.get("callback_url") as string),
  );
  if (path) {
    callback.port = new URL(
      authorize.searchParams.get("callback_url") as string,
    ).port;
  }
  for (const [name, value] of Object.entries(query)) {
    callback.searchParams.set(name, value);
  }
  // The browser asks 127.0.0.1, where localhost is that for it.
  callback.hostname = "127.0.0.1";
  const answer = await fetch(callback);
  return { status: answer.status, text: await answer.text(), answer };
}

describe("the sign-in at OpenRouter", () => {
  it("opens the page of authorization with the challenge, and trades the code of the callback for a key", async () => {
    let shown: Awaited<ReturnType<typeof back>> | undefined;
    let asked: URL | undefined;
    const { result, traded } = signIn(async (authorize) => {
      asked = authorize;
      shown = await back(authorize, { code: "good", state: STATE });
    });
    assert.deepEqual(await result, { key: "sk-or-v1-made" });
    assert.equal(
      `${asked?.origin}${asked?.pathname}`,
      "https://openrouter.test/auth",
    );
    const callback = new URL(asked?.searchParams.get("callback_url") as string);
    assert.equal(callback.hostname, "localhost");
    assert.equal(callback.pathname, CALLBACK_PATH);
    assert.ok(Number(callback.port) > 0);
    assert.equal(
      asked?.searchParams.get("code_challenge"),
      createHash("sha256").update(VERIFIER).digest("base64url"),
    );
    assert.equal(
      asked?.searchParams.get("code_challenge"),
      challengeOf(VERIFIER),
    );
    assert.equal(asked?.searchParams.get("code_challenge_method"), "S256");
    assert.equal(asked?.searchParams.get("state"), STATE);
    assert.equal(asked?.searchParams.get("key_label"), "Promptline");
    assert.deepEqual(traded, [["good", VERIFIER]]);
    // The browser shows that it is done, in the user's words, with what markup reads escaped.
    assert.equal(shown?.status, 200);
    assert.equal(
      shown?.answer.headers.get("content-type"),
      "text/html; charset=utf-8",
    );
    assert.equal(shown?.answer.headers.get("cache-control"), "no-store");
    assert.match(
      shown?.answer.headers.get("content-security-policy") ?? "",
      /default-src 'none'/,
    );
    assert.match(
      shown?.text ?? "",
      /<html lang="en">[\s\S]*<title>Promptline &#38; &#60;OpenRouter&#62;<\/title>[\s\S]*<p>Signed in\.<\/p>/,
    );
    // Once done, nothing listens any more.
    await assert.rejects(
      fetch(callback.href.replace("localhost", "127.0.0.1")),
    );
  });

  it("takes only its callback, with its own state or none, and only once", async () => {
    const answers: number[] = [];
    const traded: string[] = [];
    const { result } = signIn(
      async (authorize) => {
        answers.push((await back(authorize, {}, "http://x/elsewhere")).status);
        answers.push(
          (await back(authorize, { code: "good", state: "another" })).status,
        );
        const port = new URL(
          authorize.searchParams.get("callback_url") as string,
        ).port;
        answers.push(
          (
            await fetch(`http://127.0.0.1:${port}${CALLBACK_PATH}`, {
              method: "POST",
            })
          ).status,
        );
        // A code without the state is taken: PKCE alone keeps a code of another out.
        const [first, second] = await Promise.all([
          back(authorize, { code: "good" }),
          new Promise<Awaited<ReturnType<typeof back>>>((resolve) =>
            setTimeout(() => resolve(back(authorize, { code: "good" })), 5),
          ),
        ]);
        answers.push(first.status, second.status);
      },
      {
        // A trade that takes a moment, so that the second callback comes during it.
        trade: async (code) => {
          traded.push(code);
          await new Promise((resolve) => setTimeout(resolve, 100));
          return { key: "sk-or-v1-made" };
        },
      },
    );
    assert.deepEqual(await result, { key: "sk-or-v1-made" });
    assert.deepEqual(answers, [404, 400, 404, 200, 400]);
    assert.deepEqual(traded, ["good"]);
  });

  it("says that the user cancelled it, or that OpenRouter gave no key, in the browser too", async () => {
    let cancelled = "";
    const denied = signIn(async (authorize) => {
      cancelled = (await back(authorize, { state: STATE })).text;
    });
    assert.deepEqual(await denied.result, { failure: "cancelled" });
    assert.deepEqual(denied.traded, []);
    assert.match(cancelled, /<p>Not signed in: &#34;cancelled&#34;<\/p>/);
    let failed = "";
    const bad = signIn(async (authorize) => {
      failed = (await back(authorize, { code: "bad", state: STATE })).text;
    });
    assert.deepEqual(await bad.result, { failure: "failed", why: "Bad code" });
    assert.match(failed, /Not signed in: &#34;failed&#34;/);
  });

  it("answers an address that is none, and goes on waiting for its callback", async () => {
    let answered = "";
    const { result } = signIn(async (authorize) => {
      const port = Number(
        new URL(authorize.searchParams.get("callback_url") as string).port,
      );
      const other = connect(port, "127.0.0.1");
      other.setEncoding("utf8");
      other.on("data", (text: string) => {
        answered += text;
      });
      other.write("GET //[ HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n");
      await new Promise((resolve) => other.once("close", resolve));
      await back(authorize, { code: "good", state: STATE });
    });
    assert.deepEqual(await result, { key: "sk-or-v1-made" });
    assert.match(answered, /^HTTP\/1\.1 404 /);
  });

  it("ends after its time, as a new sign-in or the app's end asks, or where the browser doesn't open", async () => {
    assert.deepEqual(await signIn(() => {}, { limit: 20 }).result, {
      failure: "timeout",
    });
    // A connection that never ends its request holds the end only for a moment.
    // Ended by its signal once the server holds the connection, not after a time that a
    // busy computer takes to connect.
    const holding = new AbortController();
    let held: ReturnType<typeof connect> | undefined;
    let started = Number.POSITIVE_INFINITY;
    assert.deepEqual(
      await signIn(
        async (authorize) => {
          const port = Number(
            new URL(authorize.searchParams.get("callback_url") as string).port,
          );
          const open = connect(port, "127.0.0.1");
          held = open;
          await new Promise((sent) =>
            open.write("GET /callback HTTP/1.1\r\nHost: 127.0.0.1\r\n", sent),
          );
          // The server read that before it answers one that comes after it.
          const other = await fetch(`http://127.0.0.1:${port}/other`);
          assert.equal(other.status, 404);
          started = performance.now();
          holding.abort();
        },
        { signal: holding.signal },
      ).result,
      { failure: "cancelled" },
    );
    // A timer may ring a moment early by another clock.
    assert.ok(performance.now() - started >= CLOSE_LIMIT - 20);
    await new Promise((resolve) => held?.once("close", resolve));
    const ending = new AbortController();
    const ended = signIn(() => ending.abort(), {
      signal: ending.signal,
    }).result;
    assert.deepEqual(await ended, { failure: "cancelled" });
    assert.deepEqual(
      await signIn(() => {}, { signal: AbortSignal.abort() }).result,
      { failure: "cancelled" },
    );
    assert.deepEqual(
      await signIn(() => {}, {
        open: () => Promise.reject(new Error("no browser")),
      }).result,
      { failure: "failed", why: "no browser" },
    );
  });

  it("listens on 127.0.0.1 alone where ::1 can't be had, and fails where neither can", async () => {
    const alone = signIn(
      async (authorize) => {
        await back(authorize, { code: "good", state: STATE });
      },
      { hosts: ["127.0.0.1", "256.1.1.1"] },
    );
    assert.deepEqual(await alone.result, { key: "sk-or-v1-made" });
    const none = await signIn(() => {}, { hosts: ["256.1.1.1", "::1"] }).result;
    assert.equal("failure" in none && none.failure, "failed");
    assert.ok("why" in none && typeof none.why === "string");
  });

  it("makes its verifier and its state of random bytes of the system, unless given", async () => {
    let state = "";
    const own = await signInOpenRouter({
      auth: "https://openrouter.test/auth",
      open: (url) =>
        setImmediate(() => {
          const authorize = new URL(url);
          state = authorize.searchParams.get("state") as string;
          void back(authorize, { code: "good", state });
        }),
      trade: async () => ({ key: "k" }),
      page,
    });
    assert.deepEqual(own, { key: "k" });
    assert.notEqual(state, STATE);
    assert.equal(state.length, 22);
  });
});
