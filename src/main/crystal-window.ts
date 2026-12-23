/**
 * The crystal for the window and the tools: its points made in the thread of the long
 * work, from the pictures of the document as the decoder of the window reads them;
 * the view of the window gets a share of them that a graphics card draws at once, and
 * the export writes them, or a mesh of the bodies, where the user chooses.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { crystalSources } from "../shared/crystal/made.ts";
import { MODEL_FORMATS, type ModelFormat } from "../shared/crystal/mesh.ts";
import type { CrystalView } from "../shared/crystal/render.ts";
import { isCrystal } from "../shared/document/crystal.ts";
import type { Document } from "../shared/document/model.ts";
import type { ElectronApi } from "./app/host.ts";
import { type PictureDecoder, pictureDecoder } from "./print-passes.ts";
import { type CrystalMade, inlineWork, type Work } from "./work/jobs.ts";

/** The most points that the view of the window shows; of more, an even share. */
export const MOST_SHOWN = 2_000_000;

/** What a crystal is asked to make besides its points. */
export interface CrystalWanted {
  readonly views?: readonly {
    readonly view: CrystalView;
    readonly width: number;
    readonly height: number;
  }[];
  readonly ply?: "ascii" | "binary";
  readonly mesh?: ModelFormat;
  readonly cube?: number;
  readonly points?: boolean;
}

/** The crystal of a plate, made in the thread of the work with what is asked of it. */
export function crystalRun(
  document: Document,
  plate: number,
  work: Work | undefined,
  decode: PictureDecoder | undefined,
  wanted: CrystalWanted,
): Promise<CrystalMade> {
  const decoder = decode ?? pictureDecoder();
  const read = decoder.source ?? decoder;
  const sources = crystalSources(document, plate).map((src) => read(src));
  return (work ?? inlineWork).run("crystal", {
    document,
    plate,
    sources,
    ...wanted,
  });
}

/** The crystal as the view of the window shows it. */
export interface CrystalShown {
  readonly block: {
    readonly width: number;
    readonly height: number;
    readonly depth: number;
    readonly shape: "block" | "heart";
    readonly margin: number;
    readonly pitch: number;
    readonly layer: number;
  };
  readonly count: number;
  readonly shown: number;
  readonly points: Float32Array;
  readonly box: CrystalMade["box"];
  readonly outside: number;
  readonly full: boolean;
}

/** Every `step`th of `count` points, so that a view draws fewer evenly. */
export function thinned(
  points: Float32Array,
  count: number,
  step: number,
): Float32Array {
  const kept = new Float32Array(Math.ceil(count / step) * 3);
  for (let at = 0, to = 0; at < count; at += step, to += 3) {
    kept.set(points.subarray(at * 3, at * 3 + 3), to);
  }
  return kept;
}

/** The crystal of a plate for the view of the window; null where the artboard is no crystal. */
export async function crystalShown(
  document: Document,
  plate: number,
  work: Work | undefined,
  decode: PictureDecoder | undefined,
  most = MOST_SHOWN,
): Promise<CrystalShown | null> {
  if (!isCrystal(document.artboard)) {
    return null;
  }
  const made = await crystalRun(document, plate, work, decode, {
    points: true,
  });
  const all = made.points as Float32Array;
  const step = Math.ceil(made.count / most);
  const points = step > 1 ? thinned(all, made.count, step) : all;
  return {
    block: {
      width: made.block.width,
      height: made.block.height,
      depth: made.block.depth,
      shape: made.block.shape ?? "block",
      margin: made.block.margin,
      pitch: made.block.pitch,
      layer: made.block.layer,
    },
    count: made.count,
    shown: points.length / 3,
    points,
    box: made.box,
    outside: made.outside,
    full: made.full,
  };
}

/**
 * Saves the crystal of a plate where the user chooses, as the dialog of the system
 * asks: a cloud of points as a PLY, or a mesh of its bodies in another format of
 * models by the name of the file. The name of the file saved; null where the user
 * cancelled or the artboard is no crystal.
 */
export async function exportCrystal(
  electron: Pick<ElectronApi, "dialog">,
  document: Document,
  plate: number,
  work: Work | undefined,
  decode: PictureDecoder | undefined,
  name = "Crystal",
): Promise<string | null> {
  if (!isCrystal(document.artboard)) {
    return null;
  }
  const chosen = await electron.dialog.showSaveDialog({
    defaultPath: `${name}.ply`,
    filters: MODEL_FORMATS.map((format) => ({
      name: format.toUpperCase(),
      extensions: [format],
    })),
  });
  if (chosen.canceled || !chosen.filePath) {
    return null;
  }
  const extension = path.extname(chosen.filePath).slice(1).toLowerCase();
  const format = (MODEL_FORMATS as readonly string[]).includes(extension)
    ? (extension as ModelFormat)
    : "ply";
  const file =
    format === extension ? chosen.filePath : `${chosen.filePath}.${format}`;
  const made = await crystalRun(
    document,
    plate,
    work,
    decode,
    format === "ply" ? { ply: "ascii" } : { mesh: format },
  );
  const bytes = format === "ply" ? made.ply : made.mesh;
  if (!bytes || made.count === 0) {
    throw new Error("nothing in the crystal makes points yet");
  }
  writeFileSync(file, bytes);
  return path.basename(file);
}
