/**
 * The model that makes pictures sharp, on several tiles at once: ONNX Runtime runs on
 * one thread in a page without cross-origin isolation, so the worker of the pictures
 * starts a few workers of tiles, each with the model, and gives each tile to one that
 * is free. Each tile comes out as one worker alone makes it, so the picture is the same
 * as tile by tile. The tiles run on as many workers as the computer leaves cores for,
 * at most three, so that the window and the chat keep theirs.
 */
import type { RunTile } from "../shared/document/sharp-upscale.ts";

/** A message to a worker of tiles: the model to load, or a tile to make larger. */
export type TileMessage =
  | { readonly type: "model"; readonly bytes: Uint8Array }
  | {
      readonly type: "tile";
      readonly id: number;
      readonly tensor: Float32Array;
      readonly width: number;
      readonly height: number;
    };

/** The answer of a worker of tiles: the tile four times larger, or why it failed. */
export type TileReply =
  | { readonly id: number; readonly values: Float32Array }
  | { readonly id: number; readonly error: string };

/** The answer of a worker of tiles to a tile, with the model that it loaded. */
export async function answerTile(
  message: Extract<TileMessage, { type: "tile" }>,
  run: (
    tensor: Float32Array,
    width: number,
    height: number,
  ) => Promise<Float32Array>,
): Promise<TileReply> {
  try {
    return {
      id: message.id,
      values: await run(message.tensor, message.width, message.height),
    };
  } catch (error) {
    return {
      id: message.id,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/** What the pool needs of a worker of tiles. */
export interface TileWorker {
  postMessage(message: TileMessage, transfer?: Transferable[]): void;
  onmessage: ((event: { readonly data: TileReply }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  terminate(): void;
}

/** The most workers of tiles, each a core and the memory of the model. */
export const MOST_TILE_WORKERS = 3;

/**
 * How many workers of tiles a computer with `cores` logical cores runs: half of them
 * less one, which leaves the window, the chat and the system theirs; at least one and
 * at most MOST_TILE_WORKERS.
 */
export function tileLanes(cores: number): number {
  return Math.max(1, Math.min(MOST_TILE_WORKERS, Math.floor(cores / 2) - 1));
}

/** The workers of tiles, with the model given to each and the tiles given to them. */
export interface TilePool {
  /** The model, which each worker gets as it starts; without it every tile fails. */
  model(bytes: Uint8Array): void;
  /** A tile four times larger, by the first free worker; null without a model, or where it failed. */
  readonly run: RunTile;
  /** How many tiles run at once. */
  readonly lanes: number;
}

/** A worker of the pool, and the tile that it makes now. */
interface Slot {
  readonly worker: TileWorker;
  busy: boolean;
  id: number;
  done: (values: Float32Array | null) => void;
}

/**
 * The pool of at most `lanes` workers of tiles, each started at a tile that finds no
 * worker free. A tile that a worker fails makes the picture by Lanczos; a worker that
 * breaks fails its tile and goes, and the next tile starts another.
 */
export function tilePool(start: () => TileWorker, lanes: number): TilePool {
  let bytes: Uint8Array | null = null;
  let next = 1;
  const slots: Slot[] = [];
  // The tiles that wait for a worker to come free.
  const queued: (() => void)[] = [];
  const freed = (slot: Slot, values: Float32Array | null) => {
    const { done } = slot;
    slot.busy = false;
    done(values);
    queued.shift()?.();
  };
  const open = (): Slot | null => {
    let worker: TileWorker;
    try {
      worker = start();
    } catch {
      return null;
    }
    // Taken at once, by the tile that started it, which gives it its id and answer.
    const slot = { worker, busy: true, id: 0 } as Slot;
    // Each worker gets a copy of its own.
    worker.postMessage({ type: "model", bytes: (bytes as Uint8Array).slice() });
    worker.onmessage = ({ data }) => {
      if (slot.busy && data.id === slot.id) {
        freed(slot, "values" in data ? data.values : null);
      }
    };
    worker.onerror = () => {
      worker.terminate();
      slots.splice(slots.indexOf(slot), 1);
      freed(slot, null);
    };
    slots.push(slot);
    return slot;
  };
  /** A free worker, taken: one that waits, a new one where there is room, else the next to come free. */
  const take = async (): Promise<Slot | null> => {
    for (;;) {
      const idle = slots.find((slot) => !slot.busy);
      if (idle) {
        idle.busy = true;
        return idle;
      }
      if (slots.length < lanes) {
        const opened = open();
        // No worker, so none comes free after this tile: the next one that waits fails
        // as well, or tries again, rather than wait for ever.
        if (!opened) {
          queued.shift()?.();
        }
        return opened;
      }
      await new Promise<void>((resolve) => queued.push(resolve));
    }
  };
  return {
    lanes,
    model(given) {
      bytes = given;
    },
    run: async (tensor, width, height) => {
      if (!bytes) {
        return null;
      }
      const slot = await take();
      if (!slot) {
        return null;
      }
      const id = next;
      next += 1;
      return new Promise((resolve) => {
        slot.id = id;
        slot.done = resolve;
        slot.worker.postMessage({ type: "tile", id, tensor, width, height }, [
          tensor.buffer as ArrayBuffer,
        ]);
      });
    },
  };
}
