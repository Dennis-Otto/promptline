// A stand-in for Codex in the end-to-end test, which makes pictures as `codex exec`
// does for Promptline: it reads the prompt on stdin to its end, says that its thread
// started, and ends. Promptline runs one for each draft, side by side; each takes the
// thread of its draft, e2e-pictures-1, e2e-pictures-2 and so on, whose folder in
// generated_images of CODEX_HOME the test fills beforehand, where Promptline takes the
// pictures from. What it was asked lies in asked/ of CODEX_HOME, one file a run, and
// fake-codex.json there may hold a delay in ms for each draft, so that the drafts
// come one by one.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const home = process.env.CODEX_HOME ?? ".";
let prompt = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  prompt += chunk;
});
process.stdin.on("end", () => {
  const draft = Number(/This is draft (\d+) of/.exec(prompt)?.[1] ?? 1);
  let delays = [];
  try {
    delays = JSON.parse(
      readFileSync(path.join(home, "fake-codex.json"), "utf8"),
    ).delays;
  } catch {
    // No delays: each draft at once.
  }
  const asked = path.join(home, "asked");
  mkdirSync(asked, { recursive: true });
  writeFileSync(
    path.join(asked, `${Date.now()}-${process.pid}.json`),
    JSON.stringify({ draft, prompt, args: process.argv.slice(2) }),
  );
  setTimeout(
    () => {
      process.stdout.write(
        `${JSON.stringify({ type: "thread.started", thread_id: `e2e-pictures-${draft}` })}\n`,
      );
    },
    delays?.[draft - 1] ?? 0,
  );
});
