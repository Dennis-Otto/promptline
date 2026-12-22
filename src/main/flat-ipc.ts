/**
 * Models of 3D into flat parts for the window: the file that its sheet chose or that was
 * dropped onto it, and the sheet's ask, checked, made into parts on the plates as one step
 * of the user.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { MODEL_FORMATS, modelFormatOf } from "../shared/crystal/mesh.ts";
import type { Transaction } from "../shared/document/history.ts";
import type { Document } from "../shared/document/model.ts";
import { KIT_NAME_KEYS } from "../shared/flat/edit.ts";
import { KIT_WAYS, UPS } from "../shared/flat/kit.ts";
import type { NestLook } from "../shared/nest-look.ts";
import type { Mesh } from "../shared/papercraft/mesh.ts";
import { materialThickness } from "../shared/solid/parts.ts";
import { FLAT_LIMITS, type FlatAsk, FlatRefused, makeFlat } from "./flat.ts";
import type { Nesting } from "./nesting.ts";
import type { Work } from "./work/jobs.ts";

/** The ask of the window's sheet, checked, with the file that it chose; why it is no ask otherwise. */
export function flatAskOf(raw: unknown, file: string | null): FlatAsk | string {
  const ask = (raw ?? {}) as Record<string, unknown>;
  const source = (ask.source ?? {}) as Record<string, unknown>;
  const text = (value: unknown) =>
    typeof value === "string" && value.trim().length > 0 && value.length <= 200;
  const among = (list: readonly string[]) => (value: unknown) =>
    typeof value === "string" && list.includes(value);
  const yes = (value: unknown) => typeof value === "boolean";
  const within =
    ([least, most]: readonly [number, number]) =>
    (value: unknown) =>
      typeof value === "number" && value >= least && value <= most;
  let from: FlatAsk["source"];
  if (source.kind === "file") {
    if (file === null) {
      return "Choose a file of a model first.";
    }
    from = { kind: "file", file };
  } else if (
    source.kind === "solidcraft" &&
    (source.body === undefined || text(source.body))
  ) {
    from = { kind: "solidcraft", body: source.body as string | undefined };
  } else {
    return "That is no model to take apart.";
  }
  const checks: readonly [string, (value: unknown) => boolean][] = [
    ["up", among(UPS)],
    ["across", among(UPS)],
    ["way", among(KIT_WAYS)],
    ["size", within(FLAT_LIMITS.size)],
    ["sheet", within(FLAT_LIMITS.sheet)],
    ["pins", within(FLAT_LIMITS.pins)],
    ["scale", yes],
    ["keep", yes],
    ["fingers", yes],
    ["letters", yes],
    [
      "names",
      (value) =>
        typeof value === "object" &&
        value !== null &&
        KIT_NAME_KEYS.every((key) =>
          text((value as Record<string, unknown>)[key]),
        ),
    ],
  ];
  const wrong = checks.find(
    ([key, check]) => ask[key] !== undefined && !check(ask[key]),
  );
  if (wrong) {
    return `The ${wrong[0]} is wrong.`;
  }
  return {
    ...(Object.fromEntries(
      checks.flatMap(([key]) =>
        ask[key] === undefined ? [] : [[key, ask[key]]],
      ),
    ) as Omit<FlatAsk, "source">),
    source: from,
  };
}

/** What the window's sheet takes from the app. */
export interface FlatIpc {
  readonly ipcMain: {
    handle(
      channel: string,
      listener: (event: { sender: unknown }, ...args: unknown[]) => unknown,
    ): void;
  };
  readonly dialog: {
    showOpenDialog(
      ...args: unknown[]
    ): Promise<{ canceled: boolean; filePaths: string[] }>;
  };
  readonly BrowserWindow: { fromWebContents(sender: never): unknown };
  readonly history: {
    readonly document: Document;
    commit(transaction: Transaction): Document;
  };
  changed(document: Document): void;
  readonly work: Work;
  readonly nesting: Nesting;
  readonly show: (look: NestLook | null) => void;
  readonly solidcraft?:
    | ((body: string | undefined) => Promise<Mesh>)
    | undefined;
  readonly materials: {
    list(): readonly { readonly id: string; readonly thickness: number }[];
  };
  /** The bytes of a file; those on the disk unless given. */
  readonly read?: ((file: string) => Uint8Array) | undefined;
}

/**
 * The window's sheet: "flat-file" asks for a file of a model and keeps it, which only then
 * the sheet may take apart; "flat-parts" makes the parts of the sheet's ask as one step of
 * the user, and gives what it made, null where the drawing changed meanwhile, or why it
 * made none. Gives what takes a file dropped onto the window: its name for the sheet, null
 * for a file of another kind.
 */
export function flatIpc(
  deps: FlatIpc,
): (file: string) => { readonly model: string } | null {
  const read =
    deps.read ?? ((file: string) => new Uint8Array(readFileSync(file)));
  let chosen: string | null = null;
  const thickness = () =>
    materialThickness(deps.history.document, deps.materials.list());
  deps.ipcMain.handle("flat-file", async (event) => {
    const window = deps.BrowserWindow.fromWebContents(event.sender as never);
    const options = {
      properties: ["openFile"],
      filters: [
        {
          name: "STL, 3MF, OBJ, AMF, PLY, GLB",
          extensions: [...MODEL_FORMATS],
        },
      ],
    };
    const result = await (window
      ? deps.dialog.showOpenDialog(window, options)
      : deps.dialog.showOpenDialog(options));
    const file = result.canceled ? undefined : result.filePaths[0];
    if (!file) {
      return null;
    }
    chosen = file;
    return { name: path.basename(file) };
  });
  // How thick the material of the drawing is, which the sheet starts with.
  deps.ipcMain.handle("flat-thickness", () => thickness());
  deps.ipcMain.handle("flat-parts", async (_event, raw) => {
    const ask = flatAskOf(raw, chosen);
    if (typeof ask === "string") {
      return { refused: ask };
    }
    try {
      const made = await makeFlat(
        {
          history: deps.history,
          commit: (label, operations) =>
            deps.changed(
              deps.history.commit({
                label,
                author: { kind: "user" },
                operations,
              }),
            ),
          read,
          solidcraft: deps.solidcraft,
          thickness,
          work: deps.work,
          nesting: deps.nesting,
          show: deps.show,
          window: true,
        },
        ask,
      );
      return made ? { made } : null;
    } catch (error) {
      return error instanceof FlatRefused
        ? { refused: error.message, why: error.why }
        : { refused: (error as Error).message };
    }
  });
  return (file) => {
    if (modelFormatOf(file) === null) {
      return null;
    }
    chosen = file;
    return { model: path.basename(file) };
  };
}
