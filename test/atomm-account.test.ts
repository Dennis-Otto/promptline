import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type AccountElectron,
  ATOMM_PARTITION,
  atommAccount,
  TOKEN_COOKIE,
} from "../src/main/atomm-account.ts";

type Listener = (...args: never[]) => unknown;

/** A fake of what the sign-in takes of Electron, which records what it gets. */
function fakeElectron(load: () => Promise<void> = () => Promise.resolve()) {
  const partitions: string[] = [];
  const asked: unknown[] = [];
  const jar: { name: string; value: string }[] = [];
  const cookieListeners = new Set<Listener>();
  const sessionListeners = new Map<string, Listener>();
  const handlers: { request?: Listener; check?: Listener } = {};
  const fetched: unknown[][] = [];
  const session = {
    cookies: {
      get: async (filter: { url: string; name: string }) => {
        asked.push(filter);
        return jar.filter((cookie) => cookie.name === filter.name);
      },
      on: (_event: string, listener: Listener) => cookieListeners.add(listener),
      removeListener: (_event: string, listener: Listener) =>
        cookieListeners.delete(listener),
    },
    setPermissionRequestHandler: (handler: Listener) => {
      handlers.request = handler;
    },
    setPermissionCheckHandler: (handler: Listener) => {
      handlers.check = handler;
    },
    on: (event: string, listener: Listener) =>
      sessionListeners.set(event, listener),
  };
  let pages = 0;
  class Contents {
    readonly id = ++pages;
    readonly listeners = new Map<string, Listener>();
    open?: (details: { url: string }) => unknown;
    on(event: string, listener: Listener) {
      this.listeners.set(event, listener);
    }
    once(event: string, listener: Listener) {
      this.listeners.set(event, listener);
    }
    setWindowOpenHandler(handler: (details: { url: string }) => unknown) {
      this.open = handler;
    }
  }
  const windows: Window[] = [];
  class Window {
    readonly webContents = new Contents();
    readonly listeners = new Map<string, Listener>();
    url?: string;
    destroyed = false;
    readonly options: Record<string, unknown>;
    constructor(options: Record<string, unknown>) {
      this.options = options;
      windows.push(this);
    }
    loadURL(url: string) {
      this.url = url;
      return load();
    }
    on(event: string, listener: Listener) {
      this.listeners.set(event, listener);
    }
    once(event: string, listener: Listener) {
      this.listeners.set(event, listener);
    }
    isDestroyed() {
      return this.destroyed;
    }
    close() {
      this.destroyed = true;
      (this.listeners.get("closed") as () => void)();
    }
  }
  const electron = {
    session: {
      fromPartition: (name: string) => {
        partitions.push(name);
        return session;
      },
    },
    BrowserWindow: Window,
    net: {
      fetch: async (...args: unknown[]) => {
        fetched.push(args);
        return new Response("fine");
      },
    },
  } as unknown as AccountElectron;
  /** Atomm's page sets or removes a cookie. */
  const cookie = (
    fields: { name: string; value: string; domain?: string },
    removed = false,
  ) => {
    for (const listener of [...cookieListeners]) {
      (listener as (...args: unknown[]) => void)(
        {},
        fields,
        "explicit",
        removed,
      );
    }
  };
  return {
    electron,
    partitions,
    asked,
    jar,
    cookieListeners,
    sessionListeners,
    handlers,
    fetched,
    windows,
    cookie,
  };
}

const PAGE = "https://www.atomm.com/project/4321";

describe("the sign-in at Atomm", () => {
  it("keeps it in a session of its own, made once, which grants and downloads nothing", async () => {
    const fake = fakeElectron();
    const account = atommAccount(fake.electron, () => "Sign in");
    assert.deepEqual(fake.partitions, []);
    assert.equal(await account.host.token(), null);
    fake.jar.push({ name: TOKEN_COOKIE, value: "" });
    assert.equal(await account.host.token(), null);
    fake.jar.splice(0, 1, { name: TOKEN_COOKIE, value: "token-of-a-test" });
    assert.equal(await account.host.token(), "token-of-a-test");
    assert.deepEqual(fake.partitions, [ATOMM_PARTITION]);
    assert.deepEqual(fake.asked[0], {
      url: "https://www.atomm.com",
      name: TOKEN_COOKIE,
    });
    const granted: boolean[] = [];
    fake.handlers.request?.(
      ...([
        {},
        "notifications",
        (yes: boolean) => granted.push(yes),
      ] as never[]),
    );
    assert.deepEqual(granted, [false]);
    assert.equal(fake.handlers.check?.(), false);
    let stopped = 0;
    fake.sessionListeners.get("will-download")?.(
      ...([{ preventDefault: () => (stopped += 1) }] as never[]),
    );
    assert.equal(stopped, 1);
    // Every other request goes as the tools ask it, through Electron's net.
    const init = { credentials: "omit" };
    await account.host.fetch("https://xcs-api.xtool.com/x", init as never);
    assert.deepEqual(fake.fetched, [["https://xcs-api.xtool.com/x", init]]);
  });

  it("opens Atomm in a window of its own, which closes once Atomm keeps the token", async () => {
    const fake = fakeElectron();
    const account = atommAccount(fake.electron, () => "Sign in at Atomm");
    const signing = account.host.signIn(PAGE);
    // A second ask waits for the same window.
    assert.equal(account.host.signIn(PAGE), signing);
    assert.equal(fake.windows.length, 1);
    const [window] = fake.windows;
    assert.ok(window);
    assert.equal(window.url, PAGE);
    assert.deepEqual(window.options, {
      width: 1100,
      height: 800,
      title: "Sign in at Atomm",
      autoHideMenuBar: true,
      webPreferences: {
        partition: ATOMM_PARTITION,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
      },
    });
    let kept = 0;
    window.listeners.get("page-title-updated")?.(
      ...([{ preventDefault: () => (kept += 1) }] as never[]),
    );
    assert.equal(kept, 1);
    // Only Atomm's own cookie of the token, once it is set, ends the sign-in.
    fake.cookie({ name: "cid", value: "1", domain: ".atomm.com" });
    fake.cookie({
      name: TOKEN_COOKIE,
      value: "x",
      domain: "passport.xtool.com",
    });
    fake.cookie({ name: TOKEN_COOKIE, value: "x" });
    fake.cookie({ name: TOKEN_COOKIE, value: "", domain: ".atomm.com" });
    fake.cookie({ name: TOKEN_COOKIE, value: "x", domain: ".atomm.com" }, true);
    assert.equal(window.destroyed, false);
    fake.cookie({
      name: TOKEN_COOKIE,
      value: "token-of-a-test",
      domain: "www.atomm.com",
    });
    assert.equal(await signing, "token-of-a-test");
    assert.equal(window.destroyed, true);
    assert.equal(fake.cookieListeners.size, 0);
    // The next ask opens a window anew.
    const again = account.host.signIn(PAGE);
    assert.equal(fake.windows.length, 2);
    fake.windows[1]?.close();
    assert.equal(await again, null);
  });

  it("ends without a token where the user closes the window or doesn't sign in in time", async () => {
    const fake = fakeElectron(() => Promise.reject(new Error("offline")));
    const account = atommAccount(fake.electron, () => "Sign in", 5);
    const closed = account.host.signIn(PAGE);
    fake.windows[0]?.close();
    assert.equal(await closed, null);
    const late = account.host.signIn(PAGE);
    assert.equal(await late, null);
    assert.equal(fake.windows[1]?.destroyed, true);
    assert.equal(fake.cookieListeners.size, 0);
  });

  it("lets its pages show Atomm, xTool and the accounts alone, and opens windows only for those", async () => {
    const fake = fakeElectron();
    const account = atommAccount(fake.electron, () => "Sign in");
    const signing = account.host.signIn(PAGE);
    const contents = fake.windows[0]?.webContents;
    assert.ok(contents);
    assert.equal(
      account.navigates(contents, "https://passport.xtool.com/"),
      true,
    );
    assert.equal(account.navigates(contents, "https://example.test/"), false);
    assert.equal(
      account.navigates({ id: 999 }, "https://www.atomm.com/"),
      false,
    );
    assert.deepEqual(
      contents.open?.({ url: "https://accounts.google.com/o" }),
      {
        action: "allow",
        overrideBrowserWindowOptions: {
          autoHideMenuBar: true,
          webPreferences: {
            partition: ATOMM_PARTITION,
            sandbox: true,
            contextIsolation: true,
            nodeIntegration: false,
            webSecurity: true,
          },
        },
      },
    );
    assert.deepEqual(contents.open?.({ url: "https://example.test/" }), {
      action: "deny",
    });
    // A window of an account is a page of the sign-in too, until it goes.
    const child = {
      id: 500,
      listeners: new Map<string, Listener>(),
      on(event: string, listener: Listener) {
        this.listeners.set(event, listener);
      },
      once(event: string, listener: Listener) {
        this.listeners.set(event, listener);
      },
      setWindowOpenHandler() {},
    };
    contents.listeners.get("did-create-window")?.(
      ...([{ webContents: child }] as never[]),
    );
    assert.equal(
      account.navigates(child, "https://appleid.apple.com/auth"),
      true,
    );
    (child.listeners.get("destroyed") as () => void)();
    assert.equal(
      account.navigates(child, "https://appleid.apple.com/auth"),
      false,
    );
    fake.windows[0]?.close();
    assert.equal(await signing, null);
  });
});
