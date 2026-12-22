/**
 * The sign-in at OpenRouter with a click, by OAuth with PKCE as OpenRouter describes
 * it: Promptline opens the page of authorization in the browser of the system with the
 * challenge of a verifier that only it knows, OpenRouter sends the browser back to a
 * server of Promptline on this computer with a code, and Promptline trades the code and
 * the verifier for a key of its own. The server listens on 127.0.0.1 and ::1 at a free
 * port only while the sign-in waits, takes only its callback, refuses one with another
 * state than the one it sent, and ends with the first that it takes, or after ten
 * minutes. A code that another page sends without the state fails at OpenRouter, as
 * its challenge isn't the one of the verifier.
 */
import { createHash, randomBytes } from "node:crypto";
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";

/** How long the sign-in waits for the browser, as long as OpenRouter keeps a code. */
export const SIGN_IN_LIMIT = 10 * 60_000;

/** The path of the callback on the server of the sign-in. */
export const CALLBACK_PATH = "/callback";
/** How long the end waits for a connection that never ends its request, in ms. */
export const CLOSE_LIMIT = 2_000;

/** Why the sign-in gave no key. */
export type SignInFailure = "cancelled" | "timeout" | "failed";

/** What the sign-in takes. */
export interface SignIn {
  /** The page of authorization of OpenRouter. */
  readonly auth: string;
  /** Opens a page in the browser of the system. */
  readonly open: (url: string) => unknown;
  /** Trades the code for a key, with the verifier of its challenge. */
  readonly trade: (
    code: string,
    verifier: string,
  ) => Promise<{ key: string } | { why: string }>;
  /** What the browser shows once the sign-in is done, in the user's language. */
  readonly page: (failure: SignInFailure | null) => {
    readonly lang: string;
    readonly title: string;
    readonly body: string;
  };
  /** How long it waits for the browser; ten minutes unless a test gives less. */
  readonly limit?: number;
  /** Ends the sign-in, as a new one does, and the app as it quits. */
  readonly signal?: AbortSignal;
  /** Random bytes, those of the system unless a test gives its own. */
  readonly random?: (size: number) => Buffer;
  /** Where the server listens: 127.0.0.1, then ::1 at the same port, unless a test gives others. */
  readonly hosts?: readonly [string, string];
}

/** What the sign-in came to: the key that OpenRouter gave, or why there is none. */
export type SignInResult =
  | { readonly key: string }
  | { readonly failure: SignInFailure; readonly why?: string };

/** The challenge of a verifier, as S256 makes it: its SHA-256 in base64url. */
export function challengeOf(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

/** Text as HTML shows it, the five characters that markup reads escaped. */
function escapeHtml(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (character) => `&#${character.charCodeAt(0)};`,
  );
}

/** The page that the browser shows at the end. */
function pageHtml(words: ReturnType<SignIn["page"]>): string {
  return (
    `<!DOCTYPE html><html lang="${escapeHtml(words.lang)}"><head><meta charset="utf-8">` +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    `<title>${escapeHtml(words.title)}</title>` +
    "<style>body{font:16px/1.5 system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1rem;color:#1f2328;background:#fff}@media (prefers-color-scheme:dark){body{color:#e6edf3;background:#0d1117}}</style>" +
    `</head><body><h1>${escapeHtml(words.title)}</h1><p>${escapeHtml(words.body)}</p></body></html>`
  );
}

/** Listens on a host at a port, 0 for a free one: the port, or why not. */
function listen(server: Server, host: string, port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      server.off("error", reject);
      resolve((server.address() as AddressInfo).port);
    });
  });
}

/** Ends a server and the connections that it still holds. */
function closed(server: Server): Promise<void> {
  return new Promise((resolve) => {
    // The connection that answers ends once its page is sent, as its answer says; one
    // that a browser holds without a request goes at once, and one that never ends
    // its request after a moment.
    const rest = setTimeout(() => server.closeAllConnections(), CLOSE_LIMIT);
    server.close(() => {
      clearTimeout(rest);
      resolve();
    });
    server.closeIdleConnections();
  });
}

/**
 * Signs in at OpenRouter in the browser of the system: the key that it gave, or why
 * there is none.
 */
export async function signInOpenRouter(sign: SignIn): Promise<SignInResult> {
  if (sign.signal?.aborted) {
    return { failure: "cancelled" };
  }
  const random = sign.random ?? randomBytes;
  const verifier = random(32).toString("base64url");
  const state = random(16).toString("base64url");
  const { promise: done, resolve: settle } =
    Promise.withResolvers<SignInResult>();
  // The callback that the browser brings, once: the key that its code gives, with a
  // page that says so, or why there is none.
  let taken = false;
  const handle = async (request: IncomingMessage, response: ServerResponse) => {
    // An address that is none, such as "//[", which any program here may ask for.
    const url = URL.parse(request.url as string, "http://localhost");
    if (request.method !== "GET" || url?.pathname !== CALLBACK_PATH) {
      response.writeHead(404, { connection: "close" }).end();
      return;
    }
    const said = url.searchParams.get("state");
    if (taken || (said !== null && said !== state)) {
      response.writeHead(400, { connection: "close" }).end();
      return;
    }
    taken = true;
    // Without a code, the user didn't allow it at OpenRouter.
    const code = url.searchParams.get("code");
    const traded = code ? await sign.trade(code, verifier) : null;
    const result: SignInResult =
      traded && "key" in traded
        ? traded
        : traded
          ? { failure: "failed", why: traded.why }
          : { failure: "cancelled" };
    response
      .writeHead(200, {
        connection: "close",
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "content-security-policy":
          "default-src 'none'; style-src 'unsafe-inline'",
      })
      .end(pageHtml(sign.page("key" in result ? null : result.failure)));
    settle(result);
  };
  const [first, second] = sign.hosts ?? ["127.0.0.1", "::1"];
  const servers = [createServer(handle), createServer(handle)] as const;
  let port: number;
  try {
    port = await listen(servers[0], first, 0);
  } catch (error) {
    return { failure: "failed", why: (error as Error).message };
  }
  // Where the browser takes localhost for ::1, it finds the same port there; a system
  // without IPv6, or a port that another program has there, leaves it to 127.0.0.1.
  await listen(servers[1], second, port).catch(() => {});
  const callback = `http://localhost:${port}${CALLBACK_PATH}`;
  const authorize = new URL(sign.auth);
  authorize.searchParams.set("callback_url", callback);
  authorize.searchParams.set("code_challenge", challengeOf(verifier));
  authorize.searchParams.set("code_challenge_method", "S256");
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("key_label", "Promptline");
  const timer = setTimeout(
    () => settle({ failure: "timeout" }),
    sign.limit ?? SIGN_IN_LIMIT,
  );
  const abort = () => settle({ failure: "cancelled" });
  sign.signal?.addEventListener("abort", abort, { once: true });
  try {
    await sign.open(authorize.href);
  } catch (error) {
    settle({ failure: "failed", why: (error as Error).message });
  }
  const result = await done;
  clearTimeout(timer);
  sign.signal?.removeEventListener("abort", abort);
  await Promise.all(servers.map(closed));
  return result;
}
