/**
 * CanvasKit made anew where its WebAssembly broke, such as when its memory of at most
 * 2 GB ran out and it trapped with "memory access out of bounds": the canvas stayed
 * dead for the rest of the session, and every picture and step of the chat failed. The
 * page holds CanvasKit through a stand-in, which goes on to the new one, so that what
 * took CanvasKit at the start, such as the surfaces and the geometry, takes the new one
 * without being made again; what kept objects of the old one forgets them.
 */

/** Whether an error is a trap of WebAssembly or an abort of CanvasKit, after which it is broken. */
export function isKitTrap(reason: unknown): boolean {
  if (reason instanceof WebAssembly.RuntimeError) {
    return true;
  }
  const message = reason instanceof Error ? reason.message : String(reason);
  return /^(RuntimeError: )?(memory access out of bounds|unreachable|Aborted\()/.test(
    message,
  );
}

/** The bytes of the memory of CanvasKit's WebAssembly, which grows up to 2 GB; 0 for a kit without. */
export function heapBytes(kit: object): number {
  return (kit as { HEAPU8?: Uint8Array }).HEAPU8?.buffer.byteLength ?? 0;
}

/** How often CanvasKit is made anew at most, after which the window says that it failed. */
export const MOST_RENEWALS = 5;

/** CanvasKit as the page holds it, which may be made anew. */
export interface KitLife<K extends object> {
  /** The stand-in that the page draws with: always the CanvasKit that lives now. */
  readonly kit: K;
  /** How many times CanvasKit was made anew. */
  readonly renewals: number;
  /** Puts a new CanvasKit in place of the one that broke. */
  renew(fresh: K): void;
}

/** CanvasKit held through a stand-in, which goes on to the one that `renew` gives. */
export function kitLife<K extends object>(first: K): KitLife<K> {
  let current = first;
  let renewals = 0;
  const kit = new Proxy({} as K, {
    get: (_stand, name) => Reflect.get(current, name),
    set: (_stand, name, value) => Reflect.set(current, name, value),
    has: (_stand, name) => Reflect.has(current, name),
  });
  return {
    kit,
    get renewals() {
      return renewals;
    },
    renew(fresh) {
      current = fresh;
      renewals += 1;
    },
  };
}

/** How long CanvasKit may take to start again, in milliseconds, before the window says that the canvas failed. */
export const RENEW_WAIT = 20_000;

/** How long the note that the canvas started again shows, in milliseconds. */
export const RENEWED_SHOWN = 12_000;

/**
 * Tells once, in a note that goes by itself, that the canvas started again after
 * CanvasKit broke, and marks the body with how often it did, which the end-to-end
 * test reads; the note shows the first time only.
 */
export function showRenewed(
  root: Pick<globalThis.Document, "body" | "createElement">,
  message: string,
  renewals: number,
  later: (go: () => void, ms: number) => unknown = setTimeout,
): void {
  const first = root.body.dataset.canvasRenewed === undefined;
  root.body.dataset.canvasRenewed = String(renewals);
  if (!first) {
    return;
  }
  const note = root.createElement("p");
  note.className = "canvas-renewed";
  note.setAttribute("role", "status");
  note.textContent = message;
  root.body.append(note);
  later(() => note.remove(), RENEWED_SHOWN);
}
