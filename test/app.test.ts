import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import type { AgentProcess } from "../src/main/agents/claude.ts";
import {
  type AgentHost,
  accentColor,
  type ElectronApi,
  MCP_PORT,
  mcpClients,
  startApp,
  TITLE_BAR,
  windowChrome,
} from "../src/main/app.ts";
import type { McpOptions } from "../src/main/mcp/server.ts";

type Listener = (...args: never[]) => unknown;

/** A fake of the parts of Electron that the app uses, which records what it gets. */
function fakeElectron(
  isPackaged: boolean,
  update: Promise<unknown> = Promise.resolve(null),
) {
  const appListeners = new Map<string, Listener>();
  const contentsListeners = new Map<string, Listener>();
  const handlers = new Map<string, Listener>();
  const fetched: string[] = [];
  const sent: unknown[][] = [];
  const windows: {
    options: unknown;
    url?: string;
    webContents: { send: (...args: unknown[]) => void };
  }[] = [];
  const calls: string[] = [];
  let ready: () => void = () => {};
  let permission: Listener | undefined;
  let openHandler: Listener | undefined;
  let protocolHandler: ((request: { url: string }) => unknown) | undefined;

  class BrowserWindow {
    static getAllWindows = () => windows;
    constructor(options: unknown) {
      windows.push({
        options,
        webContents: { send: (...args: unknown[]) => sent.push(args) },
      });
    }
    loadURL(url: string) {
      const last = windows.at(-1);
      if (last) last.url = url;
      return Promise.resolve();
    }
  }

  const electron = {
    app: {
      isPackaged,
      enableSandbox: () => calls.push("sandbox"),
      on: (event: string, listener: Listener) =>
        appListeners.set(event, listener),
      quit: () => calls.push("quit"),
      whenReady: () =>
        new Promise<void>((resolve) => {
          ready = resolve;
        }),
    },
    BrowserWindow,
    ipcMain: {
      handle: (channel: string, handler: Listener) =>
        handlers.set(channel, handler),
    },
    net: {
      fetch: (url: string) => {
        fetched.push(url);
        return Promise.resolve(new Response("file"));
      },
    },
    protocol: {
      registerSchemesAsPrivileged: (schemes: { scheme: string }[]) =>
        calls.push(`schemes:${schemes[0]?.scheme}`),
      handle: (_scheme: string, handler: typeof protocolHandler) => {
        protocolHandler = handler;
      },
    },
    session: {
      defaultSession: {
        setPermissionRequestHandler: (handler: Listener) => {
          permission = handler;
        },
      },
    },
    systemPreferences: { getAccentColor: () => "ff2d55ff" },
    autoUpdater: {
      checkForUpdatesAndNotify: () => {
        calls.push("update");
        return update;
      },
    },
  } as unknown as ElectronApi;

  const contents = {
    on: (event: string, listener: Listener) =>
      contentsListeners.set(event, listener),
    setWindowOpenHandler: (handler: Listener) => {
      openHandler = handler;
    },
  };

  const served: McpOptions[] = [];
  const mcp = async (options: McpOptions) => {
    served.push(options);
    return { url: "http://127.0.0.1:1/mcp", close: async () => {} };
  };
  return {
    mcp,
    served,
    sent,
    electron,
    calls,
    windows,
    fetched,
    handlers,
    appListeners,
    contentsListeners,
    contents,
    becomeReady: async () => {
      ready();
      await new Promise((resolve) => setImmediate(resolve));
    },
    permission: () => permission,
    openHandler: () => openHandler,
    protocolHandler: () => protocolHandler,
  };
}

const paths = {
  renderer: path.resolve("dist", "renderer"),
  preload: path.resolve("dist", "preload", "index.cjs"),
};

describe("startApp", () => {
  it("turns on the sandbox and registers its scheme before the app is ready", () => {
    const fake = fakeElectron(false);
    startApp(fake.electron, paths, "linux", undefined, fake.mcp);
    assert.deepEqual(fake.calls, ["sandbox", "schemes:app"]);
    assert.equal(fake.windows.length, 0);
  });

  it("opens one window with the secure defaults on the start page", async () => {
    const fake = fakeElectron(false);
    startApp(fake.electron, paths, "linux", undefined, fake.mcp);
    await fake.becomeReady();
    const [window, ...others] = fake.windows;
    assert.ok(window);
    assert.equal(others.length, 0);
    assert.equal(window.url, "app://bundle/index.html");
    assert.deepEqual(
      (window.options as { webPreferences: unknown }).webPreferences,
      {
        preload: paths.preload,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
      },
    );
    assert.equal(fake.calls.includes("update"), false);
  });

  it("denies every permission, every new window and every navigation away", async () => {
    const fake = fakeElectron(false);
    startApp(fake.electron, paths, "linux", undefined, fake.mcp);
    await fake.becomeReady();
    const answers: boolean[] = [];
    fake.permission()?.(
      ...([
        null,
        "camera",
        (allowed: boolean) => answers.push(allowed),
      ] as never[]),
    );
    assert.deepEqual(answers, [false]);

    fake.appListeners.get("web-contents-created")?.(
      ...([{}, fake.contents] as never[]),
    );
    assert.deepEqual(fake.openHandler()?.(), { action: "deny" });
    const navigate = fake.contentsListeners.get("will-navigate");
    let prevented = 0;
    const event = {
      preventDefault: () => {
        prevented += 1;
      },
    };
    navigate?.(...([event, "app://bundle/other.html"] as never[]));
    assert.equal(prevented, 0);
    navigate?.(...([event, "https://example.com/"] as never[]));
    assert.equal(prevented, 1);
  });

  it("serves the files of its folder and nothing else", async () => {
    const fake = fakeElectron(false);
    startApp(fake.electron, paths, "linux", undefined, fake.mcp);
    await fake.becomeReady();
    const handler = fake.protocolHandler();
    const found = (await handler?.({
      url: "app://bundle/index.html",
    })) as Response;
    assert.equal(await found.text(), "file");
    assert.match(fake.fetched[0] ?? "", /^file:\/\/.*index\.html$/);
    const missing = (await handler?.({
      url: "app://bundle/..%2F..%2Fsecret",
    })) as Response;
    assert.equal(missing.status, 404);
  });

  it("gives the page the document of its history", async () => {
    const fake = fakeElectron(false);
    startApp(fake.electron, paths, "linux", undefined, fake.mcp);
    await fake.becomeReady();
    const document = fake.handlers.get("document")?.() as {
      layers: unknown[];
    };
    assert.equal(document.layers.length, 2);
  });

  it("quits with its last window except on macOS, and reopens one there", async () => {
    const linux = fakeElectron(false);
    startApp(linux.electron, paths, "linux", undefined, linux.mcp);
    linux.appListeners.get("window-all-closed")?.();
    assert.equal(linux.calls.includes("quit"), true);

    const mac = fakeElectron(false);
    startApp(mac.electron, paths, "darwin", undefined, mac.mcp);
    await mac.becomeReady();
    mac.appListeners.get("window-all-closed")?.();
    assert.equal(mac.calls.includes("quit"), false);
    mac.appListeners.get("activate")?.();
    assert.equal(mac.windows.length, 1);
    mac.windows.length = 0;
    mac.appListeners.get("activate")?.();
    assert.equal(mac.windows.length, 1);
  });

  it("looks for an update only when it is installed", async () => {
    const fake = fakeElectron(true);
    startApp(fake.electron, paths, process.platform, undefined, fake.mcp);
    await fake.becomeReady();
    assert.equal(fake.calls.includes("update"), true);
  });

  it("only warns when it finds no update, as offline", async (t) => {
    const warned = t.mock.method(console, "warn", () => {});
    const fake = fakeElectron(true, Promise.reject(new Error("offline")));
    startApp(fake.electron, paths, process.platform, undefined, fake.mcp);
    await fake.becomeReady();
    assert.equal(warned.mock.callCount(), 1);
    assert.match(String(warned.mock.calls[0]?.arguments[1]), /offline/);
  });

  it("gives the page the accent colour of the system and its name", async () => {
    const fake = fakeElectron(false);
    startApp(fake.electron, paths, "win32", undefined, fake.mcp);
    await fake.becomeReady();
    assert.deepEqual(fake.handlers.get("appearance")?.(), {
      accent: "#ff2d55",
      platform: "win32",
    });
  });
});

describe("windowChrome", () => {
  it("puts the traffic lights of macOS into the title bar, and the buttons elsewhere over its end", () => {
    assert.deepEqual(windowChrome("darwin"), {
      titleBarStyle: "hidden",
      trafficLightPosition: { x: 18, y: 18 },
    });
    assert.deepEqual(windowChrome("linux").titleBarOverlay, {
      color: "#00000000",
      symbolColor: "#808080",
      height: TITLE_BAR,
    });
  });
});

describe("accentColor", () => {
  it("reads #rrggbb from the RRGGBBAA of Electron, and none where it fails", () => {
    assert.equal(accentColor({ getAccentColor: () => "0A84FFFF" }), "#0a84ff");
    assert.equal(accentColor({ getAccentColor: () => "" }), null);
    assert.equal(
      accentColor({
        getAccentColor: () => {
          throw new Error("not on Linux");
        },
      }),
      null,
    );
  });
});

describe("the MCP server of the app", () => {
  it("starts with the history, on its port, and makes each window draw a step of an agent", async () => {
    const fake = fakeElectron(false);
    startApp(fake.electron, paths, "linux", undefined, fake.mcp, {});
    await fake.becomeReady();
    const [options] = fake.served;
    assert.ok(options);
    assert.equal(options.port, MCP_PORT);
    // Only the token of the chat, which no other client knows.
    assert.deepEqual([...options.clients.values()], ["Claude Code"]);
    options.changed(options.history.document);
    assert.deepEqual(fake.sent, [
      ["document-changed", options.history.document],
    ]);
  });

  it("takes another port and the token of a developer from the environment", async () => {
    const fake = fakeElectron(false);
    // A token of 16 characters, made here so that no scan of secrets takes it for one.
    const token = "x".repeat(16);
    startApp(fake.electron, paths, "linux", undefined, fake.mcp, {
      PROMPTLINE_MCP_PORT: "5000",
      PROMPTLINE_MCP_TOKEN: token,
    });
    await fake.becomeReady();
    assert.equal(fake.served[0]?.port, 5000);
    assert.equal(fake.served[0]?.clients.get(token), "Development client");
    assert.equal(mcpClients({ PROMPTLINE_MCP_TOKEN: "short" }).size, 0);
  });
});

describe("the chat of the app", () => {
  const recording = readFileSync(
    "test/fixtures/claude-add-ellipse.jsonl",
    "utf8",
  );

  async function* chunks(text: string) {
    yield text;
  }

  function host(output: string) {
    const runs: { args: readonly string[]; prompt: string }[] = [];
    const configs: string[] = [];
    const agents: AgentHost = {
      configFile: (content) => {
        configs.push(content);
        return "mcp.json";
      },
      spawn: (args) => {
        const run = { args, prompt: "" };
        runs.push(run);
        return {
          stdin: { end: (text: string) => (run.prompt = text) },
          stdout: chunks(output),
          stderr: chunks(""),
          on: (event: string, listener: (code: number) => void) => {
            if (event === "close") setImmediate(() => listener(0));
          },
        } as unknown as AgentProcess;
      },
    };
    return { agents, runs, configs };
  }

  it("runs Claude Code with a token of its own, shows each event, and goes on with its session", async () => {
    const fake = fakeElectron(false);
    const { agents, runs, configs } = host(recording);
    startApp(fake.electron, paths, "linux", undefined, fake.mcp, {}, agents);
    await fake.becomeReady();
    const chat = fake.handlers.get("chat");
    const sent: unknown[][] = [];
    const event = { sender: { send: (...args: unknown[]) => sent.push(args) } };
    await chat?.(...([event, "Draw a red circle"] as never[]));
    const [token, name] = [...(fake.served[0]?.clients ?? [])][0] ?? [];
    assert.equal(name, "Claude Code");
    assert.deepEqual(
      JSON.parse(configs[0] ?? "").mcpServers.promptline.headers,
      { Authorization: `Bearer ${token}` },
    );
    assert.equal(runs[0]?.prompt, "Draw a red circle");
    assert.ok(!runs[0]?.args.includes("--resume"));
    assert.deepEqual(sent.at(-1), [
      "chat-event",
      { type: "done", ok: true, text: "done" },
    ]);
    await chat?.(...([event, "And a blue one"] as never[]));
    assert.deepEqual(runs[1]?.args.slice(-2), ["--resume", "session-1"]);
  });

  it("ignores an empty message, and a chat without agents", async () => {
    const fake = fakeElectron(false);
    const { agents, runs } = host(recording);
    startApp(fake.electron, paths, "linux", undefined, fake.mcp, {}, agents);
    await fake.becomeReady();
    await fake.handlers.get("chat")?.(...([{}, "   "] as never[]));
    await fake.handlers.get("chat")?.(...([{}, 42] as never[]));
    assert.equal(runs.length, 0);
    const bare = fakeElectron(false);
    startApp(bare.electron, paths, "linux", undefined, bare.mcp, {});
    await bare.becomeReady();
    assert.equal(
      await bare.handlers.get("chat")?.(...([{}, "Hi"] as never[])),
      undefined,
    );
  });
});

describe("the steps by hand", () => {
  const rect = {
    id: "rect-9",
    name: "rect-9",
    kind: "rect",
    transform: [1, 0, 0, 1, 10, 10],
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
    width: 20,
    height: 10,
    cornerRadius: 0,
  };

  it("commits a step of the user, which undo and redo take like any other, and each window draws it", async () => {
    const fake = fakeElectron(false);
    startApp(fake.electron, paths, "linux", undefined, fake.mcp, {});
    await fake.becomeReady();
    const history = fake.served[0]?.history;
    assert.ok(history);
    const call = (channel: string, ...args: unknown[]) =>
      fake.handlers.get(channel)?.(...([{}, ...args] as never[]));
    const layer = history.document.layers.at(-1)?.id;
    assert.equal(
      call("edit", {
        label: "Draw a rectangle",
        operations: [{ type: "add-object", object: rect, layer, index: 0 }],
      }),
      null,
    );
    assert.deepEqual(history.steps.at(-1)?.author, { kind: "user" });
    assert.ok(history.document.objects["rect-9"]);
    assert.equal(fake.sent.length, 1);
    assert.equal(call("undo"), "Draw a rectangle");
    assert.equal(history.document.objects["rect-9"], undefined);
    assert.equal(call("redo"), "Draw a rectangle");
    assert.ok(history.document.objects["rect-9"]);
    assert.equal(call("redo"), null);
    assert.equal(fake.sent.length, 3);
  });

  it("says why it refuses a step, and changes nothing", async () => {
    const fake = fakeElectron(false);
    startApp(fake.electron, paths, "linux", undefined, fake.mcp, {});
    await fake.becomeReady();
    const edit = fake.handlers.get("edit");
    const call = (request: unknown) => edit?.(...([{}, request] as never[]));
    assert.match(String(call(undefined)), /needs a label/);
    assert.match(
      String(call({ label: "x", operations: "no" })),
      /needs a label/,
    );
    assert.match(
      String(
        call({
          label: "x",
          operations: [{ type: "remove-object", id: "missing" }],
        }),
      ),
      /missing/,
    );
    assert.equal(typeof call({ label: "x", operations: [null] }), "string");
    assert.equal(fake.served[0]?.history.steps.length, 0);
    assert.equal(fake.sent.length, 0);
  });
});
