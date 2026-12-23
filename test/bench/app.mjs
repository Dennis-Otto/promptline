// The app as the benchmark and its guard start it: the build in dist/ in Electron, as
// the step App does, with its data, its temp files and its ports of its own, never
// those of the user's Promptline; and a client of its MCP server, as an agent has.
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { _electron as electron } from "playwright-core";

export const root = fileURLToPath(new URL("../..", import.meta.url));

/**
 * The app started from the build, with data and temp files in `folder` and the ports
 * given, in one size of the window on every machine, as the frames depend on it.
 */
export async function launchBenchApp({ mcpPort, phonePort }, folder) {
  const data = path.join(folder, "user-data");
  const temp = path.join(folder, "temp");
  const xtool = path.join(folder, "xtool-opened.txt");
  rmSync(data, { recursive: true, force: true });
  mkdirSync(data, { recursive: true });
  mkdirSync(temp, { recursive: true });
  const env = {
    ...process.env,
    PROMPTLINE_USER_DATA: data,
    PROMPTLINE_DISCARD_ON_CLOSE: "1",
    PROMPTLINE_MCP_PORT: String(mcpPort),
    PROMPTLINE_PHONE_PORT: String(phonePort),
    PROMPTLINE_PHONE_HOST: "127.0.0.1",
    // Never a search for the devices of whoever runs it.
    PROMPTLINE_NO_DEVICE_SEARCH: "1",
    // A file that gets the paths xTool Studio would open, which never starts.
    PROMPTLINE_XTOOL_STAND_IN: xtool,
    // Never the real model that makes pictures sharp, nor its download.
    PROMPTLINE_UPSCALE_MODEL_URL: "http://127.0.0.1:9/no-upscale-model.onnx",
    PROMPTLINE_UPSCALE_MODEL_SHA256: "0".repeat(64),
    TEMP: temp,
    TMP: temp,
    TMPDIR: temp,
  };
  const app = await electron.launch({ args: ["."], cwd: root, env });
  try {
    return { app, page: await readyPage(app), data, temp, xtool };
  } catch (error) {
    // An app whose page never shows would run on, on its ports, for the next start.
    await app.close();
    throw error;
  }
}

/** The page of the app once it draws, past the setup of the first start, in the size of the benchmark. */
async function readyPage(app) {
  const page = await app.firstWindow();
  page.setDefaultTimeout(120_000);
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.objects !== undefined,
    null,
    { timeout: 120_000 },
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  // A command that no system has keeps Claude Code out of the measures, as the field
  // of the chat starts it ahead once it has the focus; chat_stream gives a stand-in.
  await page.evaluate(() =>
    window.app.setSettings({
      language: "en",
      claudeCommand: "promptline-no-such-agent",
    }),
  );
  if (await page.evaluate(() => document.querySelector("#setup-sheet").open)) {
    await page.waitForSelector(
      '#setup-sheet[open] [data-agent="claude"]:not([data-state="checking"])',
      { timeout: 60_000 },
    );
    await page.selectOption('#setup-sheet select[name="startMachine"]', "x1");
    await page.click('#setup-sheet [data-setup="done"]');
    await page.waitForFunction(
      () => !document.querySelector("#setup-sheet").open,
    );
  }
  await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0];
    window.unmaximize();
    window.setBounds({ x: 40, y: 40, width: 1600, height: 1000 });
  });
  return page;
}

/** A client of the app's MCP server, as an agent connects; close() lets it go again. */
export async function benchMcpClient(page, name) {
  const allowed = await page.evaluate(
    (who) => window.app.allowMcpClient(who),
    name,
  );
  const { url } = await page.evaluate(() => window.app.mcpClients());
  const client = new Client({ name, version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers: { authorization: `Bearer ${allowed.token}` } },
    }),
  );
  return client;
}

/** Calls a tool of the MCP server, and fails with its words where it fails. */
export async function callBenchTool(client, name, input = {}) {
  const answer = await client.callTool({ name, arguments: input }, undefined, {
    timeout: 900_000,
  });
  const text = answer.content?.find((each) => each.type === "text")?.text ?? "";
  if (answer.isError) {
    throw new Error(`${name} failed: ${text.slice(0, 300)}`);
  }
  return { answer, text };
}
