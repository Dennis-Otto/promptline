/**
 * The user's own sign-in at Atomm, which the download of a project's file takes, as
 * Atomm's pages take it: a window of Promptline shows Atomm in a session of its own,
 * where the user signs in themselves, as in a browser. Promptline never sees, asks for
 * or keeps a password; it reads only the token that Atomm keeps in a cookie of that
 * session once the user signed in, and sends it to Atomm's API alone. The window runs
 * no script of Promptline, in a sandbox, shows only the pages of Atomm and xTool and of
 * the accounts that xTool's sign-in offers, opens other windows only for those, grants
 * no permission and downloads nothing. Every other request of Promptline to Atomm goes
 * without the cookies of any session.
 */
import type * as Electron from "electron";
import { signInAddress } from "./atomm.ts";
import type { AtommHost } from "./atomm-project.ts";

/** The session of the window of Atomm, which keeps the user's sign-in there across starts. */
export const ATOMM_PARTITION = "persist:atomm";

/** The cookie in which Atomm keeps the token of a sign-in, and the page that it belongs to. */
export const TOKEN_COOKIE = "utoken";
const TOKEN_PAGE = "https://www.atomm.com";

/** How long the window waits for the user to sign in before it closes, in ms. */
export const SIGN_IN_WAIT = 10 * 60 * 1000;

/** What the sign-in takes of Electron. */
export interface AccountElectron {
  readonly session: Pick<typeof Electron.session, "fromPartition">;
  readonly BrowserWindow: new (
    options: Electron.BrowserWindowConstructorOptions,
  ) => Electron.BrowserWindow;
  readonly net: Pick<Electron.Net, "fetch">;
}

/** The secure settings of each window of the sign-in: Atomm's session, a sandbox, no script of the app's own. */
const PAGE: Electron.WebPreferences = {
  partition: ATOMM_PARTITION,
  sandbox: true,
  contextIsolation: true,
  nodeIntegration: false,
  webSecurity: true,
};

/** Atomm for the tools, and whether a page of the sign-in may go to an address. */
export interface AtommAccount {
  readonly host: Omit<AtommHost, "keepFile">;
  /** Whether the page is one of the windows of the sign-in and may show the address. */
  navigates(contents: { readonly id: number }, address: string): boolean;
}

/**
 * The user's sign-in at Atomm, its session made the first time that it is asked: the
 * title of its window by `title`, which waits `wait` ms at most for the user.
 */
export function atommAccount(
  electron: AccountElectron,
  title: () => string,
  wait: number = SIGN_IN_WAIT,
): AtommAccount {
  let made: Electron.Session | null = null;
  // The pages of the windows of the sign-in, by their ids.
  const pages = new Set<number>();
  const session = (): Electron.Session => {
    if (!made) {
      made = electron.session.fromPartition(ATOMM_PARTITION);
      made.setPermissionRequestHandler((_contents, _permission, callback) =>
        callback(false),
      );
      made.setPermissionCheckHandler(() => false);
      made.on("will-download", (event) => event.preventDefault());
    }
    return made;
  };
  /** A page of the sign-in: its windows of the accounts open with the same settings, and are pages of it too. */
  const watch = (contents: Electron.WebContents) => {
    const { id } = contents;
    pages.add(id);
    contents.once("destroyed", () => pages.delete(id));
    contents.setWindowOpenHandler(({ url }) =>
      signInAddress(url)
        ? {
            action: "allow",
            overrideBrowserWindowOptions: {
              autoHideMenuBar: true,
              webPreferences: PAGE,
            },
          }
        : { action: "deny" },
    );
    contents.on("did-create-window", (child) => watch(child.webContents));
  };
  const token = async (): Promise<string | null> => {
    const [cookie] = await session().cookies.get({
      url: TOKEN_PAGE,
      name: TOKEN_COOKIE,
    });
    return cookie?.value || null;
  };
  // The sign-in that runs, which a second ask waits for rather than opening another window.
  let running: Promise<string | null> | null = null;
  const signIn = (page: string): Promise<string | null> => {
    running ??= new Promise<string | null>((resolve) => {
      const cookies = session().cookies;
      const window = new electron.BrowserWindow({
        width: 1100,
        height: 800,
        title: title(),
        autoHideMenuBar: true,
        webPreferences: PAGE,
      });
      watch(window.webContents);
      // The title says that it is Promptline's window of Atomm, whatever the page calls itself.
      window.on("page-title-updated", (event) => event.preventDefault());
      let finished = false;
      const done = (value: string | null) => {
        if (finished) {
          return;
        }
        finished = true;
        cookies.removeListener("changed", changed);
        clearTimeout(timer);
        running = null;
        resolve(value);
        if (!window.isDestroyed()) {
          window.close();
        }
      };
      // Atomm's own cookie of the token, as Atomm's page sets it once the user signed in.
      const changed = (
        _event: Electron.Event,
        cookie: Electron.Cookie,
        _cause: string,
        removed: boolean,
      ) => {
        if (
          !removed &&
          cookie.name === TOKEN_COOKIE &&
          cookie.value &&
          /(^|\.)atomm\.com$/.test(cookie.domain ?? "")
        ) {
          done(cookie.value);
        }
      };
      cookies.on("changed", changed);
      window.once("closed", () => done(null));
      const timer = setTimeout(() => done(null), wait);
      // A page that doesn't load stays for the user to see why, and to close.
      window.loadURL(page).catch(() => {});
    });
    return running;
  };
  return {
    host: {
      fetch: (url, init) => electron.net.fetch(url, init),
      token,
      signIn,
    },
    navigates: (contents, address) =>
      pages.has(contents.id) && signInAddress(address),
  };
}
