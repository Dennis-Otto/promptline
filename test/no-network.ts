/**
 * Fails a test file that would send something beyond this computer, such as a search for
 * the devices of xTool in the home network, and names where to: the test gives what it
 * tests a stand-in instead. `scripts/unit-tests.mjs` imports it into the process of
 * every test file.
 */
import dgram from "node:dgram";
import net from "node:net";
import { guardSockets } from "./network-guard.ts";

if (process.env.NODE_TEST_CONTEXT) {
  const asked = new Set<string>();
  guardSockets(dgram, net, (where) => asked.add(where));
  process.on("exit", () => {
    if (asked.size > 0) {
      console.error(
        `The test file would send beyond this computer: ${[...asked].join(", ")}. A test gives a stand-in for what lies there.`,
      );
      process.exitCode = 1;
    }
  });
}
