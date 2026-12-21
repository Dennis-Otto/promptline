/**
 * Ends the process of a test file once its tests are done, also where a test failed
 * before it closed what it opened, such as the server of the phone of an app: a while
 * after its last test, a process that something still holds open fails and names what
 * holds it, instead of keeping `npm test` waiting forever, as a run of 2026-12-20 did
 * for six hours. A test closes what it opens all the same, so that a file that passes
 * never waits here. `scripts/unit-tests.mjs` imports it into the process of every test
 * file; the runner itself, which only waits for them, takes no part.
 */
import { after } from "node:test";

/** How long a test file may still run after its last test, in ms; less for a test of it. */
const GRACE = Number(process.env.PROMPTLINE_TEST_GRACE_MS) || 60_000;

if (process.env.NODE_TEST_CONTEXT) {
  after(() => {
    // Unref'd, so that it never holds the process itself: it fires only where
    // something else does.
    setTimeout(() => {
      const held = process.getActiveResourcesInfo().join(", ");
      console.error(
        `The test file still runs ${GRACE / 1000} s after its last test, held open by ${held}. A test closes what it opens, such as a server or an app that it started, also where it fails, as an afterEach does.`,
      );
      process.exit(1);
    }, GRACE).unref();
  });
}
