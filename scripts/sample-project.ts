/**
 * Writes the sample project from its source in src/main/sample.ts, with English names as
 * dist/examples/Promptline.promptline and with German ones as Promptline.de.promptline
 * beside it, as the last step of npm run build: archives, which Git keeps out, so that
 * the app and its installers bring them built from what is reviewed. Their entries carry
 * the time of SOURCE_DATE_EPOCH, else of the commit, never of the build, so that building
 * the same commit again writes the same bytes.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { sampleProject } from "../src/main/sample.ts";

/** The time of the commit, in seconds, where Git and a commit are there. */
function commitTime(): string | undefined {
  try {
    return execFileSync("git", ["log", "-1", "--format=%ct"], {
      encoding: "utf8",
    }).trim();
  } catch {
    return undefined;
  }
}

mkdirSync("dist/examples", { recursive: true });
const epoch = process.env.SOURCE_DATE_EPOCH ?? commitTime();
for (const [language, file] of [
  ["en", "Promptline.promptline"],
  ["de", "Promptline.de.promptline"],
] as const) {
  writeFileSync(`dist/examples/${file}`, await sampleProject(language, epoch));
}
