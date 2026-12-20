/**
 * The 3D model as the window's 3D view follows it by IPC: the whole model the first
 * time, after that only the parts that changed since the model that the window holds,
 * each other part by its place in that model. The model of a design of ten thousand
 * parts took the IPC 15 MB and the page a quarter of a second to take in after each
 * edit, of which one part had changed.
 *
 * The main process keeps the last model that it sent each window, by its number, and
 * sends the parts that changed only when the window says that it holds that one. The
 * window applies them to the model that it holds, or asks for the whole model again.
 */
import type { PackedModel, PackedPart } from "./packed.ts";

/** A run of parts of the model that the window holds, by the place of the first and how many. */
export type HeldRun = readonly [from: number, count: number];

/** The model, whole or as the parts that changed since one that the window holds. */
export type ModelUpdate =
  | {
      readonly kind: "whole";
      /** The number of this model, which the window says when it asks again. */
      readonly number: number;
      readonly model: PackedModel;
    }
  | {
      readonly kind: "changed";
      readonly number: number;
      /** The number of the model that the window holds, which this one changes. */
      readonly base: number;
      /** The model but its parts. */
      readonly model: Omit<PackedModel, "parts">;
      /** Its parts in order: each new or changed one, or a run of those that the window holds. */
      readonly parts: readonly (PackedPart | HeldRun)[];
    };

/**
 * The parts of a model as the parts that changed since an earlier one: each that the
 * earlier model has, the same object, as a run of their places in it, so that the IPC
 * copies only the others. The model packs each part once, so that a part that didn't
 * change is the same object.
 */
export function changedParts(
  earlier: readonly PackedPart[],
  parts: readonly PackedPart[],
): (PackedPart | HeldRun)[] {
  const places = new Map<PackedPart, number>();
  earlier.forEach((part, at) => {
    places.set(part, at);
  });
  const changed: (PackedPart | HeldRun)[] = [];
  let run: [number, number] | null = null;
  for (const part of parts) {
    const at = places.get(part);
    if (at === undefined) {
      run = null;
      changed.push(part);
    } else if (run && run[0] + run[1] === at) {
      run[1] += 1;
    } else {
      run = [at, 1];
      changed.push(run);
    }
  }
  return changed;
}

/** The parts of a model from the parts that changed and those of the model that the window holds. */
export function appliedParts(
  held: readonly PackedPart[],
  changed: readonly (PackedPart | HeldRun)[],
): PackedPart[] {
  const parts: PackedPart[] = [];
  for (const each of changed) {
    if (Array.isArray(each)) {
      const [from, count] = each as HeldRun;
      for (let at = from; at < from + count; at += 1) {
        parts.push(held[at] as PackedPart);
      }
    } else {
      parts.push(each as PackedPart);
    }
  }
  return parts;
}

/**
 * What the main process sends a window of the model: the whole model, or the parts that
 * changed when the window holds the last one that it sent it. It keeps that one for each
 * window while the window is open; its parts are mostly those that the model keeps.
 */
export function modelSender(): (
  window: object,
  model: PackedModel,
  held: unknown,
) => ModelUpdate {
  let numbered = 0;
  const sent = new WeakMap<
    object,
    { readonly number: number; readonly model: PackedModel }
  >();
  return (window, model, held) => {
    numbered += 1;
    const earlier = sent.get(window);
    sent.set(window, { number: numbered, model });
    if (earlier === undefined || earlier.number !== held) {
      return { kind: "whole", number: numbered, model };
    }
    const { parts, ...rest } = model;
    return {
      kind: "changed",
      number: numbered,
      base: held,
      model: rest,
      parts: changedParts(earlier.model.parts, parts),
    };
  };
}

/** How the window reads the model: whole the first time, then as the parts that changed. */
export interface ModelReader {
  /** The model as it is now. */
  read(): Promise<PackedModel>;
  /** Lets go of the model held, as the 3D view closes: the next read asks for the whole. */
  forget(): void;
}

/**
 * The window's reader of the model, which asks the main process for it, saying the
 * number of the model that it holds. A reply that changes another model than the one
 * held, as when another reply came between, makes it ask for the whole model.
 */
export function modelReader(
  ask: (held: number | null) => Promise<ModelUpdate>,
): ModelReader {
  let held: { readonly number: number; readonly model: PackedModel } | null =
    null;
  return {
    async read() {
      let update = await ask(held?.number ?? null);
      if (update.kind === "changed" && update.base !== held?.number) {
        held = null;
        update = await ask(null);
      }
      if (update.kind === "changed" && update.base !== held?.number) {
        throw new Error("The 3D model came as changes of a model not held.");
      }
      const model =
        update.kind === "whole"
          ? update.model
          : {
              ...update.model,
              parts: appliedParts(
                (held as { readonly model: PackedModel }).model.parts,
                update.parts,
              ),
            };
      held = { number: update.number, model };
      return model;
    },
    forget() {
      held = null;
    },
  };
}
