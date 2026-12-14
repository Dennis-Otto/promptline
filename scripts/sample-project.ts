/**
 * Writes the sample project, dist/examples/Promptline.promptline, from its source in
 * src/main/sample.ts, as the last step of npm run build: an archive, which Git keeps
 * out, so that the app and its installers bring it built from what is reviewed. Its
 * entries carry the time of SOURCE_DATE_EPOCH, else of the commit, never of the build,
 * so that building the same commit again writes the same bytes.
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
writeFileSync(
  "dist/examples/Promptline.promptline",
  await sampleProject(process.env.SOURCE_DATE_EPOCH ?? commitTime()),
);
