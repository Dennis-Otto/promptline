/**
 * The updates of an installed app: it looks for a newer release on GitHub by the
 * latest*.yml that each release attaches, at its start and every few hours, and says
 * so in the window; the user reads what changed, downloads it with a bar of progress,
 * and restarts into it, or it installs as the app quits. Nothing downloads unasked.
 * Where the system refuses to install it, such as a Mac without a signature of a
 * developer, the window offers the page of the release instead.
 */

/** Where the releases are, for an update that the app can't install itself. */
export const RELEASES =
  "https://github.com/Dennis-Otto/promptline/releases/latest";

/** How often an installed app looks again, in ms: every six hours. */
export const UPDATE_INTERVAL = 6 * 60 * 60 * 1000;

/** What the window knows of the updates. */
export type UpdateState =
  /** Not installed, such as in development, where nothing updates. */
  | { readonly state: "off" }
  | { readonly state: "idle" }
  | { readonly state: "checking" }
  /** Looked, and this is the newest. */
  | { readonly state: "current"; readonly version: string }
  | {
      readonly state: "available";
      readonly version: string;
      readonly notes: string;
    }
  | {
      readonly state: "downloading";
      readonly version: string;
      readonly notes: string;
      /** From 0 to 100, and the bytes so far and in all. */
      readonly percent: number;
      readonly transferred: number;
      readonly total: number;
    }
  | {
      readonly state: "ready";
      readonly version: string;
      readonly notes: string;
    }
  | {
      readonly state: "error";
      readonly message: string;
      readonly version?: string;
      readonly notes?: string;
    };

/** What the app needs of electron-updater's autoUpdater. */
export interface Updater {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  on(event: string, listener: (...args: never[]) => void): unknown;
  checkForUpdates(): Promise<unknown>;
  downloadUpdate(): Promise<unknown>;
  quitAndInstall(): void;
}

/** What a release says of itself, as electron-updater gives it. */
interface Release {
  readonly version?: unknown;
  readonly releaseNotes?: unknown;
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
  apos: "'",
  nbsp: " ",
};

/**
 * The notes of a release as Markdown, which the window shows as it shows the replies
 * of the chat, escaped: GitHub gives them as HTML, or a list of them by version.
 */
export function releaseNotes(notes: unknown): string {
  if (Array.isArray(notes)) {
    return notes
      .map((each: { version?: unknown; note?: unknown }) =>
        [
          typeof each?.version === "string" ? `**${each.version}**` : "",
          releaseNotes(each?.note),
        ]
          .filter(Boolean)
          .join("\n\n"),
      )
      .filter(Boolean)
      .join("\n\n");
  }
  if (typeof notes !== "string") {
    return "";
  }
  // The text between the tags, its entities read, and of each tag its Markdown or
  // nothing: read tag by tag, so that no part of a tag stays in the text.
  let said = "";
  let at = 0;
  while (at < notes.length) {
    const open = notes.indexOf("<", at);
    if (open === -1) {
      said += decoded(notes.slice(at));
      break;
    }
    said += decoded(notes.slice(at, open));
    const close = notes.indexOf(">", open);
    // A tag that never closes takes the rest with it.
    if (close === -1) {
      break;
    }
    said += markdownOf(notes.slice(open + 1, close));
    at = close + 1;
  }
  return said
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** A text of HTML with its entities read. */
function decoded(text: string): string {
  return text.replace(/&(#\d+|\w+);/g, (whole, name: string) =>
    name.startsWith("#") && name !== "#39"
      ? String.fromCodePoint(Number(name.slice(1)))
      : (ENTITIES[name] ?? whole),
  );
}

/** What a tag of HTML, without its brackets, is in Markdown; nothing for one it doesn't know. */
function markdownOf(tag: string): string {
  const closing = tag.startsWith("/");
  const name = (/^\/?\s*([a-z0-9]+)/i.exec(tag)?.[1] ?? "").toLowerCase();
  // A heading as a line of its own in bold, as the chat's Markdown has no headings.
  if (/^h[1-6]$/.test(name)) {
    return closing ? "**\n\n" : "\n\n**";
  }
  if (name === "li") {
    return closing ? "" : "\n- ";
  }
  if (name === "strong" || name === "b") {
    return "**";
  }
  if (name === "code") {
    return "`";
  }
  if (name === "br" || (closing && ["p", "ul", "ol"].includes(name))) {
    return "\n";
  }
  return "";
}

/**
 * The updates of the app: the state that the window shows, sent at each change, and
 * what it asks for. In development nothing is looked for.
 */
export function appUpdates(
  updater: Updater,
  installed: boolean,
  send: (state: UpdateState) => void,
) {
  let state: UpdateState = installed ? { state: "idle" } : { state: "off" };
  let release: { version: string; notes: string } | null = null;
  const show = (next: UpdateState) => {
    state = next;
    send(state);
  };
  if (installed) {
    // The user chooses when it downloads; one that is ready installs as the app quits.
    updater.autoDownload = false;
    updater.autoInstallOnAppQuit = true;
    updater.on("checking-for-update", () => show({ state: "checking" }));
    updater.on("update-available", (info: Release) => {
      release = {
        version: String(info?.version ?? ""),
        notes: releaseNotes(info?.releaseNotes),
      };
      show({ state: "available", ...release });
    });
    updater.on("update-not-available", (info: Release) =>
      show({ state: "current", version: String(info?.version ?? "") }),
    );
    updater.on(
      "download-progress",
      (progress: { percent?: number; transferred?: number; total?: number }) =>
        show({
          state: "downloading",
          version: release?.version ?? "",
          notes: release?.notes ?? "",
          percent: Math.max(0, Math.min(100, progress?.percent ?? 0)),
          transferred: progress?.transferred ?? 0,
          total: progress?.total ?? 0,
        }),
    );
    updater.on("update-downloaded", () =>
      show({
        state: "ready",
        version: release?.version ?? "",
        notes: release?.notes ?? "",
      }),
    );
    updater.on("error", (error: Error) =>
      show({
        state: "error",
        message: String(error?.message ?? error),
        ...(release ?? {}),
      }),
    );
  }
  const fail = (error: unknown) =>
    show({
      state: "error",
      message: error instanceof Error ? error.message : String(error),
      ...(release ?? {}),
    });
  return {
    state: () => state,
    /** Looks for a newer release, unless it is busy with one already. */
    check: async () => {
      if (
        state.state === "off" ||
        state.state === "checking" ||
        state.state === "downloading" ||
        state.state === "ready"
      ) {
        return state;
      }
      await updater.checkForUpdates().catch(fail);
      return state;
    },
    /** Downloads the release that was found; its progress goes to the window. */
    download: async () => {
      const found = release;
      if (!found || (state.state !== "available" && state.state !== "error")) {
        return state;
      }
      show({
        state: "downloading",
        version: found.version,
        notes: found.notes,
        percent: 0,
        transferred: 0,
        total: 0,
      });
      await updater.downloadUpdate().catch(fail);
      return state;
    },
    /** Quits and starts the new version, once it is downloaded. */
    install: () => {
      if (state.state === "ready") {
        updater.quitAndInstall();
      }
    },
  };
}
