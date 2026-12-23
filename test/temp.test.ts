import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { tempFolder } from "./temp.ts";

/** The helper of the temp folders of the tests, as a test file imports it. */
const HELPER = pathToFileURL(path.resolve("test", "temp.ts")).href;

/**
 * Runs Node with the arguments in a process of its own, outside the test runner that
 * runs this file and without its coverage, which the process would report as its own,
 * for two minutes at most, so that a run that hangs fails here instead.
 */
function node(args: readonly string[], more: Record<string, string> = {}) {
  const {
    NODE_TEST_CONTEXT: _context,
    NODE_V8_COVERAGE: _coverage,
    ...env
  } = process.env;
  return spawnSync(process.execPath, [...args], {
    encoding: "utf8",
    env: { ...env, ...more },
    timeout: 120_000,
  });
}

describe("the temp folders of the tests", () => {
  it("go with all that they hold once the process of their test ends", () => {
    const run = node([
      "--input-type=module",
      "--eval",
      `import { writeFileSync } from "node:fs";
import path from "node:path";
import { tempFolder } from ${JSON.stringify(HELPER)};
const folder = tempFolder("promptline-gone-");
writeFileSync(path.join(folder, "file.txt"), "kept until the end");
console.log(folder);`,
    ]);
    assert.equal(run.status, 0, run.stderr);
    const made = run.stdout.trim();
    assert.match(path.basename(made), /^promptline-gone-/);
    assert.equal(existsSync(made), false);
  });

  it("are all that the tests leave, as npm test fails and names what one left", () => {
    const tests = tempFolder("promptline-guard-");
    const clean = path.join(tests, "clean.test.mjs");
    writeFileSync(
      clean,
      `import { writeFileSync } from "node:fs";
import path from "node:path";
import { it } from "node:test";
import { tempFolder } from ${JSON.stringify(HELPER)};
it("writes into a temp folder of its own", () => {
  writeFileSync(path.join(tempFolder("promptline-clean-"), "file.txt"), "x");
});`,
    );
    const leaking = path.join(tests, "leaking.test.mjs");
    writeFileSync(
      leaking,
      `import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { it } from "node:test";
it("leaves its folder behind", () => {
  mkdtempSync(path.join(tmpdir(), "promptline-leak-"));
});`,
    );
    const guard = path.resolve("scripts", "unit-tests.mjs");
    const passed = node([guard, "--test", clean]);
    assert.equal(passed.status, 0, passed.stderr);
    const failed = node([guard, "--test", clean, leaking]);
    assert.equal(failed.status, 1);
    assert.match(
      failed.stderr,
      /The tests left in the temp folder what they must remove \(1\): promptline-leak-\w{6}\. A test takes its temp folders from tempFolder\(\) of test\/temp\.ts/,
    );
  });
});

describe("a test file that npm test runs", () => {
  it("ends where something holds it open after its last test, and names what holds it", () => {
    const tests = tempFolder("promptline-ends-");
    const open = path.join(tests, "open.test.mjs");
    writeFileSync(
      open,
      `import { createServer } from "node:http";
import { it } from "node:test";
it("leaves a server open, as a test that fails before it closes it", async () => {
  console.log(process.execArgv.join(" "));
  await new Promise((done) => createServer().listen(0, "127.0.0.1", done));
});`,
    );
    const guard = path.resolve("scripts", "unit-tests.mjs");
    const run = node([guard, "--test", open], {
      PROMPTLINE_TEST_GRACE_MS: "500",
    });
    assert.equal(run.status, 1, run.stdout);
    // After its own half a second, not after the minute of npm test.
    assert.match(
      run.stdout,
      /The test file still runs 0\.5 s after its last test, held open by [^.]*TCPServerWrap[^.]*\. A test closes what it opens/,
    );
    // Each test file has the guard, and a test that never ends fails after ten minutes.
    assert.match(run.stdout, /--import \S*file-ends\.ts/);
    assert.match(run.stdout, /--import \S*no-network\.ts/);
    assert.match(run.stdout, /--test-timeout=600000/);
  });
});
