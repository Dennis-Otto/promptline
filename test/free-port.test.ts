import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createServer, type Server } from "node:net";
import { describe, it } from "node:test";
import { listenAt } from "../src/main/free-port.ts";
import { REFUSED_PORTS } from "../src/shared/ports.ts";

/** A server whose system gives these ports one after the other, and what it was asked. */
function given(ports: number[]) {
  const asked: number[] = [];
  let closes = 0;
  const server = Object.assign(new EventEmitter(), {
    listen: (port: number) => {
      asked.push(port);
      setImmediate(() => server.emit("listening"));
    },
    address: () => ({ port: ports[asked.length - 1] }),
    close: (closed: () => void) => {
      closes += 1;
      closed();
    },
  });
  return { server: server as unknown as Server, asked, closes: () => closes };
}

describe("listening on this computer", () => {
  it("takes no free port that a browser refuses, and asks for another", async () => {
    const { server, asked, closes } = given([6000, 10080, 51_234, 51_235]);
    assert.equal(await listenAt(server, "127.0.0.1", 0), 51_234);
    assert.deepEqual(asked, [0, 0, 0]);
    // Each that it doesn't take is let go, and nothing listens for it any more.
    assert.equal(closes(), 2);
    assert.equal(server.listenerCount("error"), 0);
    assert.equal(server.listenerCount("listening"), 0);
  });

  it("takes the port asked for as it is", async () => {
    const { server, asked, closes } = given([6000]);
    assert.equal(await listenAt(server, "127.0.0.1", 6000), 6000);
    assert.deepEqual([asked, closes()], [[6000], 0]);
  });

  it("knows the ports that fetch refuses before it asks anyone", async () => {
    for (const port of REFUSED_PORTS) {
      await assert.rejects(fetch(`http://127.0.0.1:${port}/`), (error) => {
        assert.match(String((error as Error).cause), /bad port/, `${port}`);
        return true;
      });
    }
  });

  it("says why where another program has the port, and can listen again", async () => {
    const [first, second] = [createServer(), createServer()];
    try {
      const port = await listenAt(first, "127.0.0.1", 0);
      await assert.rejects(listenAt(second, "127.0.0.1", port), {
        code: "EADDRINUSE",
      });
      assert.notEqual(await listenAt(second, "127.0.0.1", 0), port);
    } finally {
      first.close();
      second.close();
    }
  });
});
