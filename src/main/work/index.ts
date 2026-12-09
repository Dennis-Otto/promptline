// The thread of the work of the main process, which thread.ts starts: it answers each
// job that the main process posts, one after the other, with the bytes it made moved
// rather than copied.
import { parentPort } from "node:worker_threads";
import { answer, transferOf, type WorkRequest } from "./thread.ts";

parentPort?.on("message", (request: WorkRequest) => {
  const reply = answer(request);
  parentPort?.postMessage(reply, transferOf(reply));
});
