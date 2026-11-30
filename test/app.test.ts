import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import {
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
    assert.equal(options.clients.size, 0);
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
    assert.deepEqual(
      [...(fake.served[0]?.clients ?? [])],
      [[token, "Development client"]],
    );
    assert.equal(mcpClients({ PROMPTLINE_MCP_TOKEN: "short" }).size, 0);
  });
});
