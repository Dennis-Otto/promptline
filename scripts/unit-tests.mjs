// Runs the unit tests, Node with the arguments given, as `npm test` does, in a temp
// folder of their own: TEMP, TMP and TMPDIR name it for each process of the tests. It
// fails where they leave anything in it, and names what they left, so that a test that
// leaves its files behind never fills the temp folder of the system, as tens of
// thousands of folders of the runs of before did. The folder goes after the run, all
// the same. A test takes its temp folders from tempFolder() of test/temp.ts, which
// removes each once the process of its test file ends.
//
// The test files run on every core of the machine, unless the arguments say how many
// at once: Node runs one fewer by itself, for the process of the runner, which mostly
// waits for them; on the four cores of the CI's runner that leaves a quarter of it idle.
//
// No run waits forever: a test fails after ten minutes, unless the arguments give a
// timeout of their own, and test/file-ends.ts, imported into every test file, ends the
// process of a file that something still holds open a minute after its last test, such
// as the server of a test that failed before it closed it, and names what holds it.
//
// No test sends anything beyond this computer: test/no-network.ts, imported beside it,
// drops it and fails the file, naming where it was to go.
//
//   node scripts/unit-tests.mjs --test "test/**/*.test.ts"
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const given = process.argv.slice(2);
const concurrency = given.some((arg) => arg.startsWith("--test-concurrency"))
  ? []
  : [`--test-concurrency=${availableParallelism()}`];
const timeout = given.some((arg) => arg.startsWith("--test-timeout"))
  ? []
  : ["--test-timeout=600000"];
const imported = ["file-ends.ts", "no-network.ts"].flatMap((name) => [
  "--import",
  pathToFileURL(path.join(import.meta.dirname, "..", "test", name)).href,
]);
const folder = mkdtempSync(path.join(tmpdir(), "promptline-unit-tests-"));
const run = spawnSync(
  process.execPath,
  [...imported, ...concurrency, ...timeout, ...given],
  {
    stdio: "inherit",
    env: { ...process.env, TEMP: folder, TMP: folder, TMPDIR: folder },
  },
);
if (run.error) {
  console.error(`The tests didn't start: ${run.error.message}`);
}
const left = readdirSync(folder).sort();
try {
  rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
} catch (error) {
  console.warn(`The temp folder of the tests stays: ${error.message}`);
}
if (left.length > 0) {
  console.error(
    `The tests left in the temp folder what they must remove (${left.length}): ${left.join(", ")}. A test takes its temp folders from tempFolder() of test/temp.ts, which removes them; a file or folder that the code of the app makes there goes once the test is done with it.`,
  );
}
// Set, not process.exit(), so that what was said above reaches a pipe in full.
process.exitCode = left.length > 0 || run.status === null ? 1 : run.status;
