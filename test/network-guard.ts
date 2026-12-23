// No run of the tests sends anything beyond this computer by itself: a search for the
// devices of xTool would list, and one step further ask, those of whoever runs it. The
// unit tests have this guard in the process of each test file (scripts/unit-tests.mjs),
// the end-to-end test in the main process of the app (guardApp of test/e2e-network.mjs).
import type dgram from "node:dgram";
import type net from "node:net";

/**
 * Has the sockets of Node send nothing beyond this computer: a packet of UDP is dropped,
 * a connection of TCP refused as where no network is, and `tell` hears where it was to
 * go. Written without anything of its module, as the end-to-end test sends it to the app
 * by its source.
 */
export function guardSockets(
  udp: Pick<typeof dgram, "Socket">,
  tcp: Pick<typeof net, "Socket">,
  tell: (where: string) => void,
): void {
  const here = (host: unknown) =>
    host === undefined ||
    host === null ||
    /^(localhost|127(\.\d{1,3}){3}|::1|::ffff:127(\.\d{1,3}){3}|0\.0\.0\.0|::|)$/i.test(
      String(host),
    );
  const packets = udp.Socket.prototype;
  const { send } = packets;
  packets.send = function (this: dgram.Socket, ...args: unknown[]) {
    // The address stands last, but for the callback, and after a port: a text alone is
    // what is sent.
    const given = args.filter((arg) => typeof arg !== "function");
    const last = given.at(-1);
    const host = given.length > 1 && typeof last === "string" ? last : null;
    if (here(host)) {
      return Reflect.apply(send, this, args);
    }
    tell(`udp ${host}`);
  } as typeof send;
  const connections = tcp.Socket.prototype;
  const { connect } = connections;
  connections.connect = function (this: net.Socket, ...args: unknown[]) {
    // Node gives its own calls as one list, others as an object, or a port and a host.
    const first = Array.isArray(args[0]) ? args[0][0] : args[0];
    const host =
      typeof first === "object" && first !== null
        ? "path" in first && first.path
          ? null
          : (first as { host?: unknown }).host
        : typeof args[1] === "string"
          ? args[1]
          : null;
    if (here(host)) {
      return Reflect.apply(connect, this, args);
    }
    tell(`tcp ${host}`);
    process.nextTick(() =>
      this.destroy(
        Object.assign(new Error(`connect ENETUNREACH ${host}`), {
          code: "ENETUNREACH",
        }),
      ),
    );
    return this;
  } as typeof connect;
}
