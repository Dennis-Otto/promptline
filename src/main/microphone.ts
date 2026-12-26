/**
 * What the page of the window may use of the computer beyond itself: full screen, for
 * the live picture of the sheet, and the microphone alone, for the dictation of the
 * chat, which it asks for as the user starts one. No camera, no screen, nothing for any
 * other page or for a frame within this one.
 */

/** What a page asks for, as Electron says it. */
export interface Asked {
  readonly requestingUrl?: string | undefined;
  readonly isMainFrame?: boolean | undefined;
  readonly mediaTypes?: readonly string[] | undefined;
}

/** Whether an address is that of the page of the window. */
const isPage = (url: string | undefined, page: string) =>
  url !== undefined && url.split(/[?#]/)[0] === page;

/** Whether the page asks for the microphone, and for nothing else beside it. */
function asksToHear(permission: string, asked: Asked, page: string): boolean {
  return (
    permission === "media" &&
    asked.isMainFrame === true &&
    isPage(asked.requestingUrl, page) &&
    asked.mediaTypes?.length === 1 &&
    asked.mediaTypes[0] === "audio"
  );
}

/**
 * Whether what a page asks for is granted: full screen, and the microphone to the page
 * of the window, where the system lets the app hear it, which macOS asks the user the
 * first time.
 */
export async function granted(
  permission: string,
  asked: Asked,
  page: string,
  system: () => Promise<boolean>,
): Promise<boolean> {
  return (
    permission === "fullscreen" ||
    (asksToHear(permission, asked, page) && (await system()))
  );
}

/**
 * Whether a page has what it checks for, before it asks: of what records, only the
 * microphone, and only the page of the window. What doesn't record stays as Electron has it.
 */
export function held(
  permission: string,
  checked: {
    readonly requestingUrl?: string | undefined;
    readonly isMainFrame?: boolean | undefined;
    readonly mediaType?: string | undefined;
  },
  page: string,
): boolean {
  return (
    permission !== "media" ||
    asksToHear(
      permission,
      { ...checked, mediaTypes: [checked.mediaType ?? ""] },
      page,
    )
  );
}
