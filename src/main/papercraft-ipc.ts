/**
 * Papercraft for the window and the chat as the app wires it: what the app lends it
 * (SolidCraft's bodies, the drawing's 3D view, the pictures that only Electron reads),
 * the file of a model that the window's sheet chose, and the window's ask, checked, made
 * into the paper as one step of the user.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { MODEL_FORMATS } from "../shared/crystal/mesh.ts";
import type { Transaction } from "../shared/document/history.ts";
import type { Document } from "../shared/document/model.ts";
import type { Locale } from "../shared/i18n.ts";
import type { NestLook } from "../shared/nest-look.ts";
import type { Mesh } from "../shared/papercraft/mesh.ts";
import {
  MAX_FACES,
  MAX_SIZE,
  MIN_FACES,
  MIN_SIZE,
} from "../shared/papercraft/model.ts";
import {
  FOLD_LINES,
  PAPER_MACHINES,
  PAPER_NAME_KEYS,
  PAPER_SHEETS,
  PRINTS,
} from "../shared/papercraft/paper.ts";
import { SHAPE_KINDS, type Shape } from "../shared/papercraft/shapes.ts";
import type { Pixels } from "../shared/png.ts";
import { refusalWords } from "../shared/refusal.ts";
import { type SolidModel, solidModel } from "../shared/solid/model.ts";
import type { Nesting } from "./nesting.ts";
import { makePaper, type PaperAsk, type PaperHost } from "./papercraft.ts";
import type { Work } from "./work/jobs.ts";

/** What the app lends papercraft, beside the drawing. */
export interface PaperParts {
  readonly solidcraft?:
    | ((body: string | undefined) => Promise<Mesh>)
    | undefined;
  readonly model: () => SolidModel;
  readonly pixels: (bytes: Uint8Array) => Pixels | null;
}

/**
 * The pixels of a picture as Electron's codec reads it, such as a JPEG, in RGBA; null
 * where it reads none, and without the codec, as in the tests.
 */
export function picturePixels(
  codec: { createFromBuffer(buffer: Buffer): object } | undefined,
): (bytes: Uint8Array) => Pixels | null {
  return (bytes) => {
    const image = codec?.createFromBuffer(Buffer.from(bytes)) as
      | {
          isEmpty(): boolean;
          getSize(): { width: number; height: number };
          toBitmap?: () => Buffer;
        }
      | undefined;
    if (!image?.toBitmap || image.isEmpty()) {
      return null;
    }
    const { width, height } = image.getSize();
    // Electron gives BGRA: red and blue change places.
    const rgba = new Uint8Array(image.toBitmap());
    for (let at = 0; at < rgba.length; at += 4) {
      const blue = rgba[at] as number;
      rgba[at] = rgba[at + 2] as number;
      rgba[at + 2] = blue;
    }
    return { width, height, rgba };
  };
}

/** What the app lends papercraft: SolidCraft where the app has it, the 3D view of the drawing, and Electron's codec. */
export function paperParts(app: {
  readonly solid?:
    | { mesh?(body: string | undefined): Promise<Mesh> }
    | undefined;
  readonly codec?: { createFromBuffer(buffer: Buffer): object } | undefined;
  readonly history: { readonly document: Document };
  readonly materials: {
    list(): readonly { readonly id: string; readonly thickness: number }[];
  };
}): PaperParts {
  const mesh = app.solid?.mesh?.bind(app.solid);
  return {
    ...(mesh ? { solidcraft: mesh } : {}),
    model: () => solidModel(app.history.document, app.materials.list()),
    pixels: picturePixels(app.codec),
  };
}

/** A file beside another, by its name alone, so that an OBJ reads nothing outside its folder; null where it isn't there. */
export function besideFile(
  read: (file: string) => Uint8Array,
  file: string,
  name: string,
): Uint8Array | null {
  try {
    return read(path.join(path.dirname(file), path.basename(name)));
  } catch {
    return null;
  }
}

const isNumber = (value: unknown, low: number, high: number) =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= low &&
  value <= high;

/**
 * The ask of the window's sheet, checked, with the file that it chose; why it is no
 * ask otherwise.
 */
export function paperAskOf(
  raw: unknown,
  file: string | null,
): PaperAsk | string {
  const ask = (raw ?? {}) as Record<string, unknown>;
  const source = (ask.source ?? {}) as Record<string, unknown>;
  const optional = (value: unknown, check: (value: unknown) => boolean) =>
    value === undefined || check(value);
  const among =
    (list: readonly string[]) =>
    (value: unknown): boolean =>
      typeof value === "string" && list.includes(value);
  const text = (value: unknown) =>
    typeof value === "string" && value.trim().length > 0 && value.length <= 200;
  let kind: PaperAsk["source"];
  if (source.kind === "shape") {
    const shape = (source.shape ?? {}) as Record<string, unknown>;
    if (
      !among(SHAPE_KINDS)(shape.kind) ||
      Object.entries(shape).some(
        ([key, value]) => key !== "kind" && !isNumber(value, 0, 100_000),
      )
    ) {
      return "That is no shape.";
    }
    kind = { kind: "shape", shape: shape as unknown as Shape };
  } else if (source.kind === "file") {
    if (file === null) {
      return "Choose a file of STL or OBJ first.";
    }
    kind = { kind: "file", file };
  } else if (source.kind === "solidcraft" && optional(source.body, text)) {
    kind = { kind: "solidcraft", body: source.body as string | undefined };
  } else if (source.kind === "design" && optional(source.part, text)) {
    kind = { kind: "design", part: source.part as string | undefined };
  } else {
    return "That is no model to unfold.";
  }
  const checks: [string, (value: unknown) => boolean][] = [
    ["machine", among(PAPER_MACHINES)],
    ["sheet", among(PAPER_SHEETS)],
    ["folds", among(FOLD_LINES)],
    ["print", among(PRINTS)],
    [
      "color",
      (value) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value),
    ],
    ["tabs", (value) => typeof value === "boolean"],
    ["numbers", (value) => typeof value === "boolean"],
    ["fit", (value) => typeof value === "boolean"],
    ["size", (value) => isNumber(value, MIN_SIZE, MAX_SIZE)],
    [
      "faces",
      (value) =>
        isNumber(value, MIN_FACES, MAX_FACES) && Number.isInteger(value),
    ],
    ["name", text],
    [
      "names",
      (value) =>
        typeof value === "object" &&
        value !== null &&
        PAPER_NAME_KEYS.every((key) =>
          text((value as Record<string, unknown>)[key]),
        ),
    ],
  ];
  const wrong = checks.find(([key, check]) => !optional(ask[key], check));
  if (wrong) {
    return `The ${wrong[0]} is wrong.`;
  }
  return {
    ...(Object.fromEntries(
      checks.flatMap(([key]) =>
        ask[key] === undefined ? [] : [[key, ask[key]]],
      ),
    ) as Omit<PaperAsk, "source">),
    source: kind,
  };
}

/** What the window's papercraft takes from the app. */
export interface PaperIpc {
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
  readonly parts: PaperParts;
  /** The language of the window, in which it reads why no paper came; English unless given. */
  readonly locale?: (() => Locale) | undefined;
  /** The bytes of a file; those on the disk unless given. */
  readonly read?: ((file: string) => Uint8Array) | undefined;
  /** How long each piece shows alone. */
  readonly pause?: number | undefined;
}

/**
 * The window's papercraft: "papercraft-file" asks for a file of STL or OBJ and keeps
 * it, which only then the sheet may unfold; "papercraft" makes the paper of the sheet's
 * ask as one step of the user, and gives what it made, null where the drawing changed
 * meanwhile, or why it made none.
 */
export function paperIpc(deps: PaperIpc): void {
  const read =
    deps.read ?? ((file: string) => new Uint8Array(readFileSync(file)));
  let chosen: string | null = null;
  deps.ipcMain.handle("papercraft-file", async (event) => {
    const window = deps.BrowserWindow.fromWebContents(event.sender as never);
    const options = {
      properties: ["openFile"],
      filters: [
        {
          name: "STL, OBJ, PLY, 3MF, AMF, GLB",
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
  deps.ipcMain.handle("papercraft", async (_event, raw) => {
    const ask = paperAskOf(raw, chosen);
    if (typeof ask === "string") {
      return { refused: ask };
    }
    const host: PaperHost = {
      history: deps.history,
      commit: (label, operations) =>
        deps.changed(
          deps.history.commit({ label, author: { kind: "user" }, operations }),
        ),
      file: {
        read,
        beside: (file, name) => besideFile(read, file, name),
      },
      solidcraft: deps.parts.solidcraft,
      model: deps.parts.model,
      pixels: deps.parts.pixels,
      work: deps.work,
      nesting: deps.nesting,
      show: deps.show,
      window: true,
      pause: deps.pause,
    };
    try {
      const made = await makePaper(host, ask);
      return made ? { made } : null;
    } catch (error) {
      return { refused: refusalWords(error, deps.locale?.() ?? "en") };
    }
  });
}
