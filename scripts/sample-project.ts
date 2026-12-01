/**
 * Writes the sample project, dist/examples/Promptline.promptline, from its source in
 * src/main/sample.ts, as the last step of npm run build: an archive, which Git keeps
 * out, so that the app and its installers bring it built from what is reviewed.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { sampleDocument } from "../src/main/sample.ts";
import { packProject } from "../src/shared/document/file.ts";

mkdirSync("dist/examples", { recursive: true });
writeFileSync(
  "dist/examples/Promptline.promptline",
  packProject(await sampleDocument(), "sample"),
);
