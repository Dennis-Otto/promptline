/**
 * How the main process reaches pages of the web for the agent: in a session of its own
 * that nothing outlasts, without the cookies, the sign-ins or the files of any other, and
 * for a page that its scripts write, in a window that never shows. Each request of that
 * session, a redirect and a picture of a page included, goes to the public web alone
 * (guard.ts); it grants no permission, opens no window and downloads nothing by itself.
 */
import type * as Electron from "electron";
import { addressProblem, publicAddress } from "./guard.ts";

/** The session of the pages, kept in memory only. */
export const WEB_PARTITION = "promptline-web";

/** How long a page may take in its window until it is there, in ms, and how long its scripts write on after that. */
export const RENDER_TIMEOUT = 20_000;
export const RENDER_SETTLE = 1500;

/** The size of the window that a page is laid out in, in pixels. */
const WINDOW = { width: 1280, height: 1600 } as const;

/** What the pages take of Electron. */
export interface WebElectron {
  readonly session: Pick<typeof Electron.session, "fromPartition">;
  readonly BrowserWindow: new (
    options: Electron.BrowserWindowConstructorOptions,
  ) => Electron.BrowserWindow;
}

/** A page as its window laid it out. */
export interface RenderedPage {
  readonly html: string;
  /** Where the page is, after its redirects. */
  readonly url: string;
  /** What it looks like, as a JPEG. */
  readonly picture: Uint8Array;
}

/** What reads an address of the web. */
export interface WebBrowser {
  /** Why an address can't be read, by its words and by where its name leads; null where it can. */
  problem(address: string): Promise<string | null>;
  fetch(address: string, init: RequestInit): Promise<Response>;
  render(address: string): Promise<RenderedPage>;
}

/**
 * The pages of the web, their session made as the first is asked for. `standIn` gives the
 * one address that a test serves its pages at on this computer, such as
 * http://127.0.0.1:1234; undefined for none.
 */
export function webBrowser(
  electron: WebElectron,
  standIn: () => string | undefined = () => undefined,
  settle = RENDER_SETTLE,
): WebBrowser {
  let made: Electron.Session | null = null;
  const problem = async (address: string): Promise<string | null> => {
    if (URL.canParse(address) && new URL(address).origin === standIn()) {
      return null;
    }
    const wrong = addressProblem(address);
    if (wrong !== null) {
      return wrong;
    }
    const host = new URL(address).hostname.replace(/^\[|\]$/g, "");
    try {
      const { endpoints } = await session().resolveHost(host);
      return endpoints.every((each) => publicAddress(each.address))
        ? null
        : "it lies on this computer or in the home network";
    } catch {
      return "its site isn't found, or this computer is offline";
    }
  };
  const session = (): Electron.Session => {
    if (!made) {
      made = electron.session.fromPartition(WEB_PARTITION);
      made.setPermissionRequestHandler((_contents, _permission, callback) =>
        callback(false),
      );
      made.setPermissionCheckHandler(() => false);
      made.on("will-download", (event) => event.preventDefault());
      made.webRequest.onBeforeRequest((details, callback) => {
        // What a page holds itself, such as a small picture, asks for nothing.
        if (/^(data|blob):/.test(details.url)) {
          callback({});
          return;
        }
        // A connection that stays open goes where its page of the web could.
        const address = details.url.replace(/^ws(s?):/, "http$1:");
        void problem(address).then((wrong) =>
          callback({ cancel: wrong !== null }),
        );
      });
    }
    return made;
  };
  return {
    problem,
    fetch: (address, init) => session().fetch(address, init),
    render: async (address) => {
      session();
      const window = new electron.BrowserWindow({
        ...WINDOW,
        show: false,
        webPreferences: {
          partition: WEB_PARTITION,
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
          webSecurity: true,
          disableDialogs: true,
          backgroundThrottling: false,
        },
      });
      const { webContents } = window;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        webContents.setAudioMuted(true);
        // A page that never finishes, as one with a video, is read as far as it came.
        await Promise.race([
          window.loadURL(address),
          new Promise((resolve) => {
            timer = setTimeout(resolve, RENDER_TIMEOUT);
          }),
        ]);
        await new Promise((resolve) => setTimeout(resolve, settle));
        const html: unknown = await webContents.executeJavaScript(
          "document.documentElement.outerHTML",
        );
        const picture = await webContents.capturePage();
        return {
          html: String(html),
          url: webContents.getURL(),
          picture: picture.toJPEG(80),
        };
      } finally {
        clearTimeout(timer);
        window.destroy();
      }
    },
  };
}
