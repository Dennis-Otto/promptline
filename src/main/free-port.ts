/**
 * How the servers of Promptline on this computer listen, those of the agents, of the
 * phone and of the way back from a sign-in: at the port asked for, or at a free one.
 */
import type { AddressInfo, Server } from "node:net";

/**
 * The ports from 1024 on that a browser and fetch open no page at, as another service
 * has them (the bad ports of the Fetch standard). A system gives one of them as a free
 * port all the same where its free ports begin that low, as on some computers with
 * Windows, where `netsh int ipv4 show dynamicport tcp` says so.
 */
export const REFUSED_PORTS: ReadonlySet<number> = new Set([
  1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666,
  6667, 6668, 6669, 6679, 6697, 10080,
]);

/** Listens at a port of a host, 0 for one that the system gives: the port, or why not. */
function listening(
  server: Server,
  host: string,
  port: number,
): Promise<number> {
  return new Promise((resolve, reject) => {
    const failed = (error: Error) => {
      server.off("listening", ready);
      reject(error);
    };
    const ready = () => {
      server.off("error", failed);
      resolve((server.address() as AddressInfo).port);
    };
    server.once("error", failed);
    server.once("listening", ready);
    server.listen(port, host);
  });
}

/**
 * Listens at a port of a host: the port. For 0, it is a free one that a browser and
 * fetch open, so that no page and no agent is turned away from it before it asks.
 */
export async function listenAt(
  server: Server,
  host: string,
  port: number,
): Promise<number> {
  for (;;) {
    const given = await listening(server, host, port);
    if (port !== 0 || !REFUSED_PORTS.has(given)) {
      return given;
    }
    await new Promise((closed) => server.close(closed));
  }
}
