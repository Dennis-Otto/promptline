/**
 * Where a file of an order lies, so that the user's other computer finds it as well: its
 * path here, and its path from the folder of the shared library, which lies in the same
 * tree of a service such as Nextcloud on each of them, under another drive or name of the
 * user.
 */
import nodePath from "node:path";
import type { FilePlace } from "../../shared/orders/book.ts";

/** The functions of paths of a system. */
const pathsOf = (platform: NodeJS.Platform) =>
  platform === "win32" ? nodePath.win32 : nodePath.posix;

/** The place of a file, with its path from the shared folder where there is one on the same drive. */
export function placeOf(
  file: string,
  folder: string | null,
  platform: NodeJS.Platform,
): FilePlace {
  const path = pathsOf(platform);
  const shared = folder ? path.relative(folder, file) : "";
  return {
    here: file,
    ...(shared && !path.isAbsolute(shared)
      ? { shared: shared.split(path.sep).join("/") }
      : {}),
  };
}

/**
 * The paths that a place may have on this computer: that in the shared folder first, which
 * is the same file on each computer, then the one noted, where another file may lie here.
 */
export function candidates(
  place: FilePlace,
  folder: string | null,
  platform: NodeJS.Platform,
): string[] {
  const path = pathsOf(platform);
  // A path of another system, as of a Mac on Windows, is none here.
  const here = path.isAbsolute(place.here) ? [path.normalize(place.here)] : [];
  const shared =
    folder && place.shared
      ? [path.resolve(folder, ...place.shared.split("/"))]
      : [];
  return [...new Set([...shared, ...here])];
}

/** Whether a place is that of a file, which Windows and macOS find in any case. */
export function isPlaceOf(
  place: FilePlace,
  file: string,
  folder: string | null,
  platform: NodeJS.Platform,
): boolean {
  const path = pathsOf(platform);
  const key = (each: string) =>
    platform === "linux"
      ? path.normalize(each)
      : path.normalize(each).toLowerCase();
  return candidates(place, folder, platform).some(
    (each) => key(each) === key(file),
  );
}
