import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  MAX_PROBLEMS,
  Problems,
  problemOf,
  problemReport,
  scrubbed,
} from "../src/main/problems.ts";
import { problemSheetHtml } from "../src/renderer/problem-sheet.ts";

describe("the sheet that reports a problem", () => {
  it("shows the report to read before it is copied, and waits while it is read", () => {
    const reading = problemSheetHtml(null, "de");
    assert.match(
      reading,
      /readonly[^>]*>Die Fehler werden gelesen …<\/textarea>/,
    );
    assert.match(reading, /data-problem="copy" disabled>Kopieren</);
    assert.match(
      reading,
      /type="submit" class="default" data-problem="issue" disabled>Kopieren und GitHub öffnen</,
    );
    const shown = problemSheetHtml("**Promptline** <b>x</b>");
    assert.match(
      shown,
      />\*\*Promptline\*\* &lt;b&gt;x&lt;\/b&gt;<\/textarea>/,
    );
    assert.match(shown, /data-problem="copy">Copy</);
    assert.match(shown, /data-problem="issue">Copy and Open GitHub</);
    assert.match(shown, /class="hint problem-copied" role="status" hidden>/);
    assert.match(shown, /keeps its last errors on this computer only/);
  });
});

describe("an error, before it goes into a report", () => {
  it("keeps the files of the code that a stack names, and nothing of the user", () => {
    assert.equal(
      scrubbed(
        "    at foo (file:///C:/Users/anna/AppData/Local/Programs/Promptline/resources/app.asar/dist/renderer/index.js:123:45)",
      ),
      "    at foo (…/index.js:123:45)",
    );
    assert.equal(
      scrubbed("at main (/home/anna/promptline/dist/main/app.js:10:2)"),
      "at main (…/app.js:10:2)",
    );
    // The paths of Windows, with backslashes, keep only the name of the file too.
    assert.equal(
      scrubbed(
        String.raw`at main (C:\Users\anna\AppData\Local\Programs\Promptline\resources\app.asar\dist\main\app.js:10:2)`,
      ),
      "at main (…/app.js:10:2)",
    );
    assert.equal(
      scrubbed("at node:internal/fs/utils:351:5"),
      "at node:internal/fs/utils:351:5",
    );
    // A file of the user, in quotes with spaces or without, says only that it was one.
    assert.equal(
      scrubbed(
        String.raw`ENOENT: no such file or directory, open 'C:\Users\anna\Documents\Kunde Müller\logo.svg'`,
      ),
      "ENOENT: no such file or directory, open '<path>'",
    );
    assert.equal(
      scrubbed(String.raw`\\server\share\Angebot.pdf is missing`),
      "<path> is missing",
    );
    assert.equal(
      scrubbed("see ~/Library/Logs/x.log and https://example.com/a?key=b"),
      "see <path> and <path>",
    );
    // Addresses, serial numbers and keys go; numbers of the drawing and versions stay.
    assert.equal(
      scrubbed(
        "connect ECONNREFUSED 192.168.178.20:28900 to MXP1234567890AB, by anna.b@example.org",
      ),
      "connect ECONNREFUSED <ip>:28900 to <id>, by <email>",
    );
    assert.equal(
      scrubbed(
        "3/4 of 0.75 mm, version 0.21.0, run 1b4e28ba-2fa1-11d2-883f-0016d3cca427",
      ),
      "3/4 of 0.75 mm, version 0.21.0, run <id>",
    );
    // A folder of a user named with two words keeps nothing of the name, in a frame
    // of a stack or outside one.
    assert.equal(
      scrubbed(
        String.raw`    at main (C:\Users\Anna Schmidt\AppData\Local\Programs\Promptline\resources\app.asar\dist\main\app.js:10:2)`,
      ),
      "    at main (…/app.js:10:2)",
    );
    assert.equal(
      scrubbed(String.raw`    at C:\Users\Anna Schmidt\app.js:1:2`),
      "    at …/app.js:1:2",
    );
    assert.equal(
      scrubbed("    at async /Users/Anna Schmidt/p/main.js:3:4"),
      "    at async …/main.js:3:4",
    );
    assert.equal(scrubbed("(/Users/Anna Schmidt/Kunde.svg)"), "(<path>)");
    assert.equal(
      scrubbed(
        String.raw`C:\Users\Anna Schmidt\Desktop\Bestellung Müller.csv was not read`,
      ),
      "<path> was not read",
    );
    assert.equal(
      scrubbed("failed /Users/Anna Schmidt/Documents/Kunde.svg here"),
      "failed <path> here",
    );
    assert.equal(
      scrubbed("at f (<anonymous>) and at Promise.all (index 0)"),
      "at f (<anonymous>) and at Promise.all (index 0)",
    );
    // IPv6 and MAC addresses and the names of computers at home go; times stay.
    assert.equal(
      scrubbed(
        "to fe80::1ff:fe23:4567:890a, 2001:0db8:85a3:0000:0000:8a2e:0370:7334 or ::1 at 12:30:45",
      ),
      "to <ip>, <ip> or <ip> at 12:30:45",
    );
    assert.equal(
      scrubbed("host10.0.0.1 of a4:5e:60:c2:11:9b, annas-macbook.local"),
      "host<ip> of <id>, <host>",
    );
  });

  it("is a message and a stack of any kind, cut to their length", () => {
    const at = new Date("2026-12-07T10:20:30.000Z");
    const error = new TypeError("x is undefined");
    error.stack =
      "TypeError: x is undefined\n    at f (/opt/p/dist/main/app.js:1:2)";
    assert.deepEqual(problemOf("app", error, at), {
      at: "2026-12-07T10:20:30.000Z",
      where: "app",
      message: "x is undefined",
      stack: "TypeError: x is undefined\n    at f (…/app.js:1:2)",
    });
    assert.deepEqual(problemOf("page", "plain", at), {
      at: "2026-12-07T10:20:30.000Z",
      where: "page",
      message: "plain",
    });
    assert.deepEqual(
      problemOf("page", { message: "from the page", stack: 3 }, at),
      {
        at: "2026-12-07T10:20:30.000Z",
        where: "page",
        message: "from the page",
      },
    );
    assert.equal(
      problemOf("window", { reason: "crashed" }, at).message,
      "[object Object]",
    );
    assert.equal(problemOf("app", "x".repeat(900), at).message.length, 500);
    assert.equal(
      problemOf("app", { message: "m", stack: "s".repeat(3000) }, at).stack
        ?.length,
      2000,
    );
    assert.equal(problemOf("app", null, at).message, "null");
  });
});

describe("the errors kept", () => {
  it("are the newest, in a file of the user's data, read again at the next start", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "promptline-problems-"));
    const file = path.join(folder, "problems.json");
    let tick = 0;
    const now = () => new Date(Date.UTC(2026, 11, 7, 10, 0, tick++));
    const problems = new Problems(file, now);
    assert.deepEqual(problems.list(), []);
    for (let index = 0; index < MAX_PROBLEMS + 5; index += 1) {
      problems.record("app", new Error(`error ${index}`));
    }
    assert.equal(problems.list().length, MAX_PROBLEMS);
    assert.equal(problems.list()[0]?.message, "error 5");
    // An error again as the newest, as one thrown on each frame, is kept once.
    const thrown = new Error("on each frame");
    const first = problems.record("page", thrown);
    assert.equal(problems.record("page", thrown), first);
    assert.equal(problems.list().at(-2)?.message, "error 24");
    problems.record("app", thrown);
    assert.equal(problems.list().at(-1)?.where, "app");
    const again = new Problems(file);
    assert.deepEqual(again.list(), problems.list());
    // A file that isn't JSON, or holds strange entries, keeps what fits.
    writeFileSync(file, "{");
    assert.deepEqual(new Problems(file).list(), []);
    writeFileSync(file, '{"not":"a list"}');
    assert.deepEqual(new Problems(file).list(), []);
    writeFileSync(
      file,
      JSON.stringify([
        { at: "a", where: "page", message: "kept" },
        { at: "b", where: "page", message: "with a stack", stack: "s" },
        { at: "c", where: "elsewhere", message: "no" },
        { at: "d", where: "app", message: "no", stack: 1 },
        null,
      ]),
    );
    assert.deepEqual(
      new Problems(file).list().map((problem) => problem.message),
      ["kept", "with a stack"],
    );
    // Where the file can't be written, the errors stay in memory.
    const unwritable = new Problems(path.join(folder, "missing", "p.json"));
    unwritable.record("page", "kept in memory");
    assert.equal(unwritable.list().length, 1);
    const memory = new Problems(null);
    memory.record("window", "gone");
    assert.equal(memory.list()[0]?.where, "window");
    assert.ok(readFileSync(file, "utf8").length > 0);
  });

  it("make a report with the version, the system, and each error with its stack", () => {
    const about = {
      version: "0.21.0",
      platform: "win32",
      arch: "x64",
      electron: "39.0.0",
      locale: "de",
    };
    assert.equal(
      problemReport(about, []),
      "**Promptline 0.21.0** · win32 x64 · Electron 39.0.0 · de\n\nNo errors were recorded.",
    );
    const report = problemReport(about, [
      { at: "2026-12-07T10:00:00.000Z", where: "app", message: "first" },
      {
        at: "2026-12-07T10:05:00.000Z",
        where: "page",
        message: "second",
        stack: "Error: second\n    at f (…/index.js:1:2)",
      },
    ]);
    assert.match(report, /^\*\*Promptline 0\.21\.0\*\*/);
    assert.match(report, /2 recent errors, the newest first:/);
    assert.ok(
      report.indexOf("· second") < report.indexOf("· first"),
      "the newest first",
    );
    assert.match(
      report,
      /- 2026-12-07 10:05:00 · page · second\n {2}<details><summary>Stack<\/summary>\n\n {2}```\n {2}Error: second\n {6}at f \(…\/index\.js:1:2\)\n {2}```\n {2}<\/details>/,
    );
    assert.match(report, /- 2026-12-07 10:00:00 · app · first$/);
    assert.match(
      problemReport(about, [
        { at: "2026-12-07T10:00:00.000Z", where: "app", message: "one" },
      ]),
      /1 recent error, the newest first/,
    );
  });
});
