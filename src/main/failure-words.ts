/**
 * Why a file couldn't be read or written, as the user reads it: what the window says of
 * an error of Promptline, and in place of the words of the system for the errors that
 * people meet, such as "ENOSPC: no space left on device, write", what is wrong and what
 * helps, in the language of the window.
 */
import type { MessageKey, Text } from "../shared/i18n.ts";
import { type Refusal, refusalIn } from "../shared/refusal.ts";

/** What each error of the system comes down to. */
const SYSTEM: Readonly<Record<string, MessageKey>> = {
  ENOSPC: "disk.full",
  EDQUOT: "disk.full",
  EACCES: "disk.refused",
  EBUSY: "disk.refused",
  EPERM: "disk.refused",
  EROFS: "disk.readOnly",
  ENOENT: "disk.gone",
  ENOTDIR: "disk.gone",
  ENAMETOOLONG: "disk.longName",
};

/** Why something failed, as the user reads it; the words of the error where none are known for it. */
export function failureWords(error: unknown, text: Text): string {
  const { refusal, code, message } = error as Error & {
    readonly refusal?: Refusal | undefined;
    readonly code?: string | undefined;
  };
  if (refusal) {
    return refusalIn(refusal, text);
  }
  const known =
    code !== undefined && Object.hasOwn(SYSTEM, code)
      ? SYSTEM[code]
      : undefined;
  return known ? text(known) : message;
}
