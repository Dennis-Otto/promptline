// The worker that nests off the main process (src/main/nesting.ts): it takes one
// request, tells a way that it tries every PROGRESS_EVERY ms, and gives its result. A
// series of names tells its copies as they are made, then the ways of their nesting.
// scripts/bundle.mjs bundles it into dist/main/nest-worker.cjs, a script of its own.
import { parentPort } from "node:worker_threads";
import {
  driveNest,
  nestJob,
  runFill,
  throttled,
} from "../../shared/document/nest-job.ts";
import {
  personalJob,
  personalTeller,
} from "../../shared/document/personal-job.ts";
import {
  failure,
  type NestJob,
  type NestMessage,
  parsedFont,
} from "../nesting.ts";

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
        : "personal" in request
          ? driveNest(
              personalJob(request, parsedFont),
              personalTeller({
                copies: (copies) => send({ type: "copies", copies }),
                nest: (progress) => send({ type: "progress", progress }),
              }),
              0,
            )
          : driveNest(nestJob(request), (progress) =>
              send({ type: "progress", progress }),
            );
    send({ type: "done", result });
  } catch (error) {
    send(failure(error));
  }
});
