// The temp folders of the tests: each made in the temp folder of the system, as
// mkdtempSync makes one, and removed with all that it holds once the process of its
// test file ends, so that a run of the tests leaves nothing there. A test that makes
// a temp folder of its own takes it from here, never from mkdtempSync and tmpdir();
// `npm test` fails where a test leaves anything in the temp folder all the same.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** The folders made in this process, which go once it ends. */
const made: string[] = [];

/**
 * A new folder in the temp folder of the system whose name begins with `prefix`, such
 * as `promptline-fonts-`, which goes with all that it holds once the process ends:
 * after the last test of its file, when nothing of the test holds a file of it.
 */
export function tempFolder(prefix: string): string {
  const folder = mkdtempSync(path.join(tmpdir(), prefix));
  if (made.push(folder) === 1) {
    process.once("exit", removeMade);
  }
  return folder;
}

/** Removes the folders made in this process; one that stays is said, not thrown. */
function removeMade(): void {
  for (const folder of made.splice(0)) {
    try {
      rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
    } catch (error) {
      console.warn(
        `The temp folder ${folder} stays: ${(error as Error).message}`,
      );
    }
  }
}
