import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  WEB_PARTITION,
  type WebElectron,
  webBrowser,
} from "../src/main/web/browser.ts";

type Handler = (...args: never[]) => unknown;

/** A fake of what the pages take of Electron: names lead where `hosts` says, and a window loads by `load`. */
function fakeElectron(
  hosts: Record<string, readonly string[]>,
  load: () => Promise<void> = async () => {},
) {
  const handlers = new Map<string, Handler>();
  const partitions: string[] = [];
  const fetched: unknown[][] = [];
  const windows: { options: Record<string, unknown>; destroyed: boolean }[] =
    [];
  const session = {
    setPermissionRequestHandler: (handler: Handler) =>
      handlers.set("request", handler),
    setPermissionCheckHandler: (handler: Handler) =>
      handlers.set("check", handler),
    on: (event: string, handler: Handler) => handlers.set(event, handler),
    webRequest: {
      onBeforeRequest: (handler: Handler) => handlers.set("before", handler),
    },
    resolveHost: async (host: string) => {
      const addresses = hosts[host];
      if (!addresses) {
        throw new Error("net::ERR_NAME_NOT_RESOLVED");
      }
      return { endpoints: addresses.map((address) => ({ address })) };
    },
    fetch: async (...args: unknown[]) => {
      fetched.push(args);
      return new Response("Hello");
    },
  };
  const electron = {
    session: {
      fromPartition: (name: string) => {
        partitions.push(name);
        return session;
      },
    },
    BrowserWindow: class {
      readonly seen: { options: Record<string, unknown>; destroyed: boolean };
      readonly webContents = {
        setAudioMuted: () => {},
        executeJavaScript: async () => "<html><p>Written</p></html>",
        capturePage: async () => ({ toJPEG: () => new Uint8Array([1, 2]) }),
        getURL: () => "https://page.test/after",
      };
      constructor(options: Record<string, unknown>) {
        this.seen = { options, destroyed: false };
        windows.push(this.seen);
      }
      loadURL() {
        return load();
      }
      destroy() {
        this.seen.destroyed = true;
      }
    },
  } as unknown as WebElectron;
  /** What the session does with a request of a page. */
  const asked = (url: string) =>
    new Promise<unknown>((resolve) => {
      (handlers.get("before") as (...args: unknown[]) => void)(
        { url },
        resolve,
      );
    });
  return { electron, handlers, partitions, fetched, windows, asked };
}

const HOSTS = {
  "page.test": ["93.184.216.34"],
  // A name of the web that leads into the home network, to the X1.
  "trick.test": ["93.184.216.34", "192.168.1.50"],
};

describe("the browser of the web", () => {
  it("goes by where a name leads, and says why an address stays closed", async () => {
    const { electron } = fakeElectron(HOSTS);
    const browser = webBrowser(electron);
    assert.equal(await browser.problem("https://page.test/a"), null);
    assert.match(
      (await browser.problem("https://trick.test/")) ?? "",
      /home network/,
    );
    assert.match(
      (await browser.problem("http://192.168.1.50/")) ?? "",
      /home network/,
    );
    assert.match((await browser.problem("nonsense")) ?? "", /no address/);
    assert.match(
      (await browser.problem("https://gone.test/")) ?? "",
      /isn't found/,
    );
  });

  it("holds each request of a page to that, a redirect too, in a session of its own", async () => {
    const { electron, handlers, partitions, fetched, asked } =
      fakeElectron(HOSTS);
    const browser = webBrowser(electron, () => "http://127.0.0.1:4711");
    const answer = await browser.fetch("https://page.test/", {});
    assert.equal(await answer.text(), "Hello");
    assert.deepEqual(fetched, [["https://page.test/", {}]]);
    await browser.fetch("https://page.test/b", {});
    assert.deepEqual(partitions, [WEB_PARTITION]);
    assert.deepEqual(await asked("https://page.test/a.png"), { cancel: false });
    assert.deepEqual(await asked("wss://page.test/live"), { cancel: false });
    assert.deepEqual(await asked("ws://192.168.1.50:8080/"), { cancel: true });
    assert.deepEqual(await asked("https://trick.test/"), { cancel: true });
    assert.deepEqual(await asked("data:image/png;base64,AA"), {});
    // The pages of a test, and nothing else on this computer.
    assert.deepEqual(await asked("http://127.0.0.1:4711/a"), { cancel: false });
    assert.deepEqual(await asked("http://127.0.0.1:4712/a"), { cancel: true });
    // No permission, no download.
    let granted: unknown = null;
    (handlers.get("request") as (...args: unknown[]) => void)(
      null,
      "geolocation",
      (given: boolean) => {
        granted = given;
      },
    );
    assert.equal(granted, false);
    assert.equal((handlers.get("check") as () => unknown)(), false);
    let prevented = false;
    (handlers.get("will-download") as (event: unknown) => void)({
      preventDefault: () => {
        prevented = true;
      },
    });
    assert.ok(prevented);
  });

  it("reads a page as its scripts wrote it, in a window that never shows and goes", async () => {
    const { electron, windows } = fakeElectron(HOSTS);
    const page = await webBrowser(electron, undefined, 1).render(
      "https://page.test/",
    );
    assert.deepEqual(page, {
      html: "<html><p>Written</p></html>",
      url: "https://page.test/after",
      picture: new Uint8Array([1, 2]),
    });
    const [window] = windows;
    assert.ok(window?.destroyed);
    assert.equal(window?.options.show, false);
    const kept = window?.options.webPreferences as Record<string, unknown>;
    assert.equal(kept.partition, WEB_PARTITION);
    assert.equal(kept.sandbox, true);
    assert.equal(kept.nodeIntegration, false);
    const failing = fakeElectron(HOSTS, async () => {
      throw new Error("ERR_FAILED");
    });
    await assert.rejects(
      webBrowser(failing.electron, undefined, 1).render("https://page.test/"),
      /ERR_FAILED/,
    );
    assert.ok(failing.windows[0]?.destroyed);
  });

  it("reads a page that never finishes as far as it came", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { electron } = fakeElectron(HOSTS, () => new Promise(() => {}));
    const reading = webBrowser(electron, undefined, 1).render(
      "https://page.test/",
    );
    t.mock.timers.tick(20_000);
    await new Promise((resolve) => setImmediate(resolve));
    t.mock.timers.tick(1);
    assert.equal((await reading).url, "https://page.test/after");
  });
});
