// A folder of the end-to-end test that the app, or a command that it started, may hold
// a moment longer: Windows removes no folder that a process still holds. rmSync() takes
// `maxRetries` as well but, on Windows with Node 24, gives up without waiting, so that
// a stand-in of the agent that was just stopped failed the walk after it had passed.
import { rm } from "node:fs/promises";

/** Removes a folder with all that it holds, and tries again for some five seconds. */
export function removeFolder(folder) {
  return rm(folder, { recursive: true, force: true, maxRetries: 10 });
}
