/**
 * Base64 into bytes, fast: a picture of a few megabytes as a data URL took the window
 * most of a second as `Uint8Array.from(atob(…), (c) => c.charCodeAt(0))`, which calls a
 * function for every character; Chromium and Node from 25 decode it natively, and where
 * they can't, as Node 24, a plain loop over the characters is still ten times faster.
 */

/** How the engine decodes base64 itself, where it can. */
type FromBase64 = (text: string) => Uint8Array;

/** The decoding of base64 that a kind of array has itself, as Uint8Array in Chromium; null for none. */
export function nativeFromBase64(kind: object = Uint8Array): FromBase64 | null {
  const from = (kind as { fromBase64?: FromBase64 }).fromBase64;
  return from ? from.bind(kind) : null;
}

/** The engine's own decoding of base64, where it has one. */
export const NATIVE_BASE64 = nativeFromBase64();

/**
 * The bytes of text in base64, padded or not; throws on a character that base64 has
 * not, as atob does.
 */
export function base64Bytes(
  text: string,
  native: FromBase64 | null = NATIVE_BASE64,
): Uint8Array {
  if (native) {
    return native(text);
  }
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let at = 0; at < binary.length; at += 1) {
    bytes[at] = binary.charCodeAt(at);
  }
  return bytes;
}

/** The bytes of a data URL in base64, what follows its comma. */
export function dataUrlBytes(url: string): Uint8Array {
  return base64Bytes(url.slice(url.indexOf(",") + 1));
}

/** How the engine encodes bytes as base64 itself, where it can. */
type ToBase64 = (bytes: Uint8Array) => string;

/** The encoding as base64 that the bytes of a kind of array have themselves; null for none. */
export function nativeToBase64(
  prototype: object = Uint8Array.prototype,
): ToBase64 | null {
  const to = (prototype as { toBase64?: (this: Uint8Array) => string })
    .toBase64;
  return to ? (bytes) => to.call(bytes) : null;
}

/** The engine's own encoding as base64, where it has one. */
export const NATIVE_TO_BASE64 = nativeToBase64();

/**
 * Bytes as base64: by the engine, else in pieces, so that a large picture doesn't
 * overflow the arguments of a call.
 */
export function bytesBase64(
  bytes: Uint8Array,
  native: ToBase64 | null = NATIVE_TO_BASE64,
): string {
  if (native) {
    return native(bytes);
  }
  let binary = "";
  for (let at = 0; at < bytes.length; at += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  }
  return btoa(binary);
}
