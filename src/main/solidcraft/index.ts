/**
 * The link to SolidCraft on this computer: its programs where its installer put them,
 * its window started by itself, and its MCP server through the MCP client of
 * Promptline, which reads its replies with their data and pictures.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import net from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import {
  Solidcraft,
  SolidcraftError,
  type SolidcraftReply,
  type SolidcraftSession,
  solidcraftPrograms,
} from "./link.ts";

/** How long one tool of SolidCraft may take, as a batch of a large part does, in ms. */
const TOOL_TIME = 10 * 60_000;

function listening(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host: "127.0.0.1", port });
    const done = (open: boolean) => {
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(1000, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });
}

async function open(
  cli: string,
  args: readonly string[],
): Promise<SolidcraftSession> {
  const client = new Client({ name: "promptline", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: cli,
      args: [...args],
      stderr: "ignore",
    }),
  );
  return {
    async call(tool, input): Promise<SolidcraftReply> {
      const reply = await client.callTool(
        { name: tool, arguments: { ...input } },
        undefined,
        { timeout: TOOL_TIME, resetTimeoutOnProgress: true },
      );
      const content = (reply.content ?? []) as {
        type: string;
        text?: string;
        data?: string;
      }[];
      const text = content
        .flatMap((each) =>
          each.type === "text" && each.text ? [each.text] : [],
        )
        .join("\n");
      if (reply.isError) {
        throw new SolidcraftError(
          "failed",
          text || `SolidCraft refused ${tool}.`,
        );
      }
      return {
        text,
        data:
          (reply.structuredContent as { result?: unknown } | undefined)
            ?.result ?? null,
        pictures: content.flatMap((each) =>
          each.type === "image" && each.data
            ? [new Uint8Array(Buffer.from(each.data, "base64"))]
            : [],
        ),
      };
    },
    close: () => client.close(),
  };
}

/**
 * A program that serves SolidCraft's tools over MCP in its place, as the end-to-end test
 * gives one; read at each call, so that the test can give it while the app runs. With
 * it, SolidCraft counts as installed and running, so that nothing starts and its port is
 * never asked.
 */
function standIn(): string | null {
  return process.env.PROMPTLINE_SOLIDCRAFT_STAND_IN || null;
}

/** The link to SolidCraft on this computer, by the port of its window, unless another is given. */
export function solidcraft(port?: number): Solidcraft {
  return new Solidcraft(
    {
      programs: () => {
        const program = standIn();
        return program
          ? { app: program, cli: program }
          : solidcraftPrograms(process.platform, process.env, existsSync);
      },
      listening: (at) => (standIn() ? Promise.resolve(true) : listening(at)),
      launch: (program, args) => {
        const app = spawn(program, [...args], {
          detached: true,
          stdio: "ignore",
        });
        // One that the system doesn't let start ends the wait for its window, not the app.
        app.on("error", () => undefined);
        app.unref();
      },
      open,
      wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    },
    port,
  );
}
