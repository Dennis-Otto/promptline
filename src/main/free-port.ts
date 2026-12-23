/**
 * How the servers of Promptline on this computer listen, those of the agents, of the
 * phone and of the way back from a sign-in: at the port asked for, or at a free one.
 */
import type { AddressInfo, Server } from "node:net";
import { REFUSED_PORTS } from "../shared/ports.ts";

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
