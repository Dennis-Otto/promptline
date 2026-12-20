/**
 * The MCP server, which loads only as it starts: its tools with their schemas in zod
 * and the MCP SDK are most of the code of the main process, which the window would
 * wait for. esbuild puts them in chunks of their own (scripts/bundle.mjs).
 */
import type { McpOptions, RunningMcp } from "./server.ts";

/**
 * Starts the MCP server as startMcp does, once its module has loaded. The loading
 * begins after the turn of the caller, in which the app opens its window: Node reads,
 * compiles and links a module as import() is called, before the window could open.
 */
export function lateMcp(options: McpOptions): Promise<RunningMcp> {
  return new Promise((turned) => setImmediate(turned))
    .then(() => import("./server.ts"))
    .then(({ startMcp }) => startMcp(options));
}
