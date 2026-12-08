// The worker that nests off the main process (src/main/nesting.ts): it takes one
// request, tells a way that it tries every PROGRESS_EVERY ms, and gives its result.
// scripts/bundle.mjs bundles it into dist/main/nest-worker.cjs, a script of its own.
import { parentPort } from "node:worker_threads";
import {
  driveNest,
  nestJob,
  runFill,
  throttled,
} from "../../shared/document/nest-job.ts";
import { failure, type NestJob, type NestMessage } from "../nesting.ts";

const port = parentPort;
port?.once("message", async (request: NestJob) => {
  const send = (message: NestMessage) => port.postMessage(message);
  try {
    const result =
      "fill" in request
        ? await runFill(
            request,
            throttled((look) => send({ type: "look", look })),
          )
        : driveNest(nestJob(request), (progress) =>
            send({ type: "progress", progress }),
          );
    send({ type: "done", result });
  } catch (error) {
    send(failure(error));
  }
});
