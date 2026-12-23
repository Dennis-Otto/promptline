// What the end-to-end test keeps from the network: test/e2e.mjs guards the app with it
// before its first step and asks at its end that nothing was to go out.
import { guardSockets } from "./network-guard.ts";

/** No search for the devices of xTool, whose sheet searches as it opens. */
export const NO_DEVICE_SEARCH = { PROMPTLINE_NO_DEVICE_SEARCH: "1" };

/**
 * The one address of the web that the walk takes something from: the letters and words
 * that Tesseract reads by, two files pinned by their checksums, which no stand-in can
 * give. PROMPTLINE_TEXT_MODEL_URL names a copy on this computer.
 */
const TAKEN = ["https://cdn.jsdelivr.net"];

/**
 * Has the app send nothing beyond this computer but to TAKEN: neither by the sockets of
 * Node nor by the requests of Electron, those of its pages of the web among them. Each
 * is refused as without a network, and `askedNetwork` tells it.
 */
export function guardApp(app) {
  return app.evaluate(
    async ({ net, session }, { guard, taken }) => {
      if (globalThis.askedNetwork) {
        return;
      }
      const asked = [];
      globalThis.askedNetwork = asked;
      const { getBuiltinModule } = process;
      // biome-ignore lint/security/noGlobalEval: the guard of the unit tests, by its source, as the main process imports nothing of the tests.
      const guardSockets = globalThis.eval(`(${guard})`);
      guardSockets(
        getBuiltinModule("node:dgram"),
        getBuiltinModule("node:net"),
        (where) => asked.push(where),
      );
      const free = (address) => {
        if (!URL.canParse(address)) {
          return true;
        }
        const { protocol, hostname, origin } = new URL(address);
        return (
          !/^(https?|wss?):$/.test(protocol) ||
          /^(localhost|127\.[\d.]+|\[::1\])$/.test(hostname) ||
          taken.includes(origin)
        );
      };
      const guarded = (fetcher) =>
        function (input, init) {
          const address = typeof input === "string" ? input : input.url;
          if (free(address)) {
            return Reflect.apply(fetcher, this, [input, init]);
          }
          asked.push(`fetch ${new URL(address).origin}`);
          return Promise.reject(new Error("net::ERR_INTERNET_DISCONNECTED"));
        };
      const { fetch } = net;
      net.fetch = guarded(fetch);
      const sessions = Object.getPrototypeOf(session.defaultSession);
      const { fetch: ofSession, resolveHost } = sessions;
      sessions.fetch = guarded(ofSession);
      // To ask where a name leads goes to a server of the network as well.
      sessions.resolveHost = function (host, options) {
        if (
          free(`https://${host}`) ||
          getBuiltinModule("node:net").isIP(host)
        ) {
          return Reflect.apply(resolveHost, this, [host, options]);
        }
        asked.push(`dns ${host}`);
        return Promise.reject(new Error("net::ERR_NAME_NOT_RESOLVED"));
      };
      // It holds: neither a packet nor a request to an address of no network gets out.
      const socket = getBuiltinModule("node:dgram").createSocket("udp4");
      socket.send("", 9, "192.0.2.1");
      socket.close();
      await net.fetch("http://192.0.2.1").catch(() => {});
      await session.defaultSession.fetch("http://192.0.2.1").catch(() => {});
      if (asked.length !== 3) {
        throw new Error(`The guard of the network heard only ${asked}.`);
      }
      asked.length = 0;
    },
    { guard: guardSockets.toString(), taken: TAKEN },
  );
}

/** Where the app was to send something since the guard came. */
export const askedNetwork = (app) =>
  app.evaluate(() => [...new Set(globalThis.askedNetwork)]);
