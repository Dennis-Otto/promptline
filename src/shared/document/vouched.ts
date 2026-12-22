/**
 * The data URLs of PNG and JPEG that a project file vouches for while it is read: the
 * reader wrote their base64 itself from the bytes of an entry, so the check of the
 * document and that of the chat needn't read them again, which took more than a second
 * to open 63 MB of pictures.
 */
let vouched: ReadonlySet<string> = new Set();

/** Runs a reading whose data URLs of pictures in the set need no check. */
export function withVouched<T>(urls: ReadonlySet<string>, run: () => T): T {
  const before = vouched;
  vouched = urls;
  try {
    return run();
  } finally {
    vouched = before;
  }
}

/** Whether the reading that runs now vouches for a data URL. */
export function isVouched(url: string): boolean {
  return vouched.has(url);
}
