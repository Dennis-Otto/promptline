/**
 * The pictures of the chat that Codex, the API of OpenAI or that of Google makes: the request goes to
 * the picture model with the pictures it starts from as files, the new ones become
 * files of the chat, which the tools may place, and the chat shows them as a slideshow
 * to choose from. The drafts of a request are made side by side, a run of Codex or a
 * request to the API each, and each shows as soon as it is there, so that the
 * slideshow grows; a job that is cancelled ends its runs and its requests.
 */
import { copyFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Framed } from "../shared/document/clip.ts";
import { isWebp, pictureMm, pictureSize } from "../shared/document/image.ts";
import type { LetteringDraft } from "../shared/document/lettering.ts";
import type { Generated } from "../shared/document/model.ts";
import type { RegionEdit } from "../shared/drafts.ts";
import { PICTURE_CATALOG } from "../shared/picture-models.ts";
import type { PictureShape, PictureStyle } from "../shared/picture-styles.ts";
import { regionBox, regionWords } from "../shared/region-edit.ts";
import type { AgentProcess } from "./agents/claude.ts";
import { generatePictures, MAX_PICTURES } from "./agents/codex.ts";
import { googlePictures } from "./google-pictures.ts";
import {
  type Fetcher,
  OPENAI_MODEL,
  openaiPictures,
} from "./openai-pictures.ts";
import { OPENROUTER, openRouterPictures } from "./openrouter.ts";
import type { JobRun, Made } from "./picture-jobs.ts";
import type { ConvertWebp } from "./webp.ts";
import { inlineWork, type Work } from "./work/jobs.ts";

/**
 * A request for pictures: the words for the picture model, how many, the pictures to
 * start from as data URLs, and what the pictures must suit.
 */
export interface PictureRequest {
  readonly prompt: string;
  readonly count: number;
  readonly from: readonly string[];
  /** The frame over its part, where the first picture to start from is a picture of a part. */
  readonly framed?: Framed | undefined;
  /** The shape of the pictures, square, landscape or portrait. */
  readonly shape?: PictureShape | undefined;
  /** Whether the motif stands alone on a clear background. */
  readonly clear?: boolean | undefined;
  /** The style of the list whose words the prompt took, which the pictures keep. */
  readonly style?: PictureStyle | undefined;
  /** One region of the first picture to remake, the rest kept exactly. */
  readonly region?: RegionEdit | undefined;
  /**
   * Whether the picture is a step of a longer work, such as one that goes all the way
   * round a cup: it comes as the model made it, not laid into its region, and the chat
   * doesn't show it.
   */
  readonly step?: boolean | undefined;
  /**
   * Whether the pictures belong to a list that a sheet of its own shows, such as one of
   * names: they come finished and count in their job, and the chat shows none of them.
   */
  readonly quiet?: boolean | undefined;
  /** The object that the pictures draw with another name, which the chat puts into it. */
  readonly lettering?: LetteringDraft | undefined;
}

/**
 * What a request may ask besides its words, its count and its pictures: the shape, a
 * clear background, the style, a region to remake, and the job that it runs in.
 */
export interface PictureOptions {
  readonly shape?: PictureShape | undefined;
  readonly clear?: boolean | undefined;
  readonly style?: PictureStyle | undefined;
  readonly region?: RegionEdit | undefined;
  /** Whether it is a step of a longer work, which the chat doesn't show. */
  readonly step?: boolean | undefined;
  /** Whether a sheet of its own shows them, not the chat. */
  readonly quiet?: boolean | undefined;
  readonly lettering?: LetteringDraft | undefined;
  readonly run?: JobRun | undefined;
}

/** A request of its words, its count, its pictures, its frame and its options. */
export function pictureRequest(
  prompt: string,
  count: number,
  from: readonly string[],
  framed: Framed | undefined,
  options: PictureOptions,
): PictureRequest {
  const shape = framed?.shape ?? options.shape;
  return {
    prompt,
    count,
    from,
    ...(framed ? { framed } : {}),
    ...(shape ? { shape } : {}),
    ...(options.clear ? { clear: true } : {}),
    ...(options.style ? { style: options.style } : {}),
    ...(options.region ? { region: options.region } : {}),
    ...(options.step ? { step: true } : {}),
    ...(options.quiet ? { quiet: true } : {}),
    ...(options.lettering ? { lettering: options.lettering } : {}),
  };
}

/** What a picture was asked for, with the frame over its part where it was drawn from one. */
function originOf(
  request: PictureRequest,
  provider: string,
  model?: string,
): Generated {
  return {
    prompt: request.prompt,
    provider,
    ...(model ? { model } : {}),
    ...(request.framed ? { frame: request.framed.frame } : {}),
    ...(request.style ? { style: request.style } : {}),
  };
}

/** The data URL of a PNG. */
function pngUrl(bytes: Uint8Array): string {
  return `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`;
}

/**
 * The pictures that new ones start from: those of the request, and for an edit of a
 * region, the picture itself and, where the model takes no mask, the picture with the
 * region marked; and the mask of the region for a model that takes one.
 */
async function sources(
  host: PictureHost,
  request: PictureRequest,
  marked: boolean,
): Promise<{ from: string[]; mask?: Uint8Array<ArrayBuffer> | undefined }> {
  if (!request.region) {
    return { from: [...request.from] };
  }
  const { files } = await (host.work ?? inlineWork).run("regionFiles", {
    edit: request.region,
    marked,
  });
  return {
    from: [files.original, ...(files.marked ? [files.marked] : [])].map(pngUrl),
    mask: files.mask,
  };
}

/**
 * The words of a request to the picture model: for an edit of a region, where it lies,
 * what changes there and that nothing else may, marked in colour where the model takes
 * no mask.
 */
export function promptOf(request: PictureRequest, marked: boolean): string {
  const region = request.region;
  const box = region && regionBox(region.region, region.original.width);
  return box ? regionWords(request.prompt, box, marked) : request.prompt;
}

/** The pictures that new ones start from, as files in a folder, each of its own kind. */
function referenceFiles(folder: string, from: readonly string[]): string[] {
  return from.map((url, at) => {
    const jpeg = url.startsWith("data:image/jpeg");
    const file = path.join(folder, `from-${at + 1}.${jpeg ? "jpg" : "png"}`);
    writeFileSync(
      file,
      Buffer.from(url.slice(url.indexOf(",") + 1), "base64"),
      {
        mode: 0o600,
      },
    );
    return file;
  });
}

/** A picture as the chat shows it: its file, and its data as a data URL. */
export interface ShownPicture {
  readonly path: string;
  readonly url: string;
  /** The object that it draws with another name, where it was made for one. */
  readonly lettering?: LetteringDraft;
}

/** What a request for pictures needs of the app. */
export interface PictureHost {
  /** The program of Codex; null where it isn't installed. */
  program(): Promise<string | null>;
  /** Starts a program with the arguments; undefined where the app starts none. */
  readonly spawn?:
    | ((args: readonly string[], program: string) => AgentProcess)
    | undefined;
  /** Where Codex keeps its data. */
  readonly home: string;
  /** The files of the chat, which the tools may read. */
  readonly attached: {
    add(file: string, origin?: Generated): void;
    read(file: string): Uint8Array;
  };
  /**
   * Shows new pictures in the chat: as a slideshow of their own, or added to the
   * slideshow of the job that they belong to, which grows as they come.
   */
  show(pictures: readonly ShownPicture[], job?: string): void;
  /**
   * A new folder for a request: the pictures that it starts from and the new ones, in
   * the app's data, as the user chooses of them and places them later, after a start
   * too; never in a temporary folder of the system.
   */
  folder(): string;
  /** Makes a new picture of WebP the PNG or the JPEG that the window makes of it. */
  readonly convert?: ConvertWebp | undefined;
  /** Who works on the pixels of the pictures, off the main process in the app. */
  readonly work?: Work | undefined;
}

/** Whether a picture is a GIF, by its first bytes, such as an animation of the 3D model. */
function isGif(bytes: Uint8Array): boolean {
  return Buffer.from(bytes.subarray(0, 3)).toString("latin1") === "GIF";
}

/** A picture as a data URL, of its own kind. */
export function pictureUrl(bytes: Uint8Array): string {
  const type = isGif(bytes)
    ? "gif"
    : isWebp(bytes)
      ? "webp"
      : (pictureSize(bytes)?.type ?? "png");
  return `data:image/${type};base64,${Buffer.from(bytes).toString("base64")}`;
}

/** The number of drafts of a request, from 1 to MAX_PICTURES. */
function draftCount(count: number): number {
  return Math.max(1, Math.min(MAX_PICTURES, Math.round(count)));
}

/**
 * A new picture of WebP as the PNG or the JPEG that the window makes of it, a new file
 * in the folder of the request, never in that of Codex; any other, and one that the
 * window can't read, as it came.
 */
async function readableDraft(
  file: string,
  host: PictureHost,
  folder: string,
  draft: number,
  origin: Generated,
): Promise<string> {
  const bytes = host.attached.read(file);
  const made = host.convert && isWebp(bytes) ? await host.convert(bytes) : null;
  if (!made || "unavailable" in made) {
    return file;
  }
  const out = path.join(
    folder,
    `${path.parse(file).name}-${draft}.${made.ending}`,
  );
  writeFileSync(out, made.bytes, { mode: 0o600 });
  host.attached.add(out, origin);
  return out;
}

/**
 * A new picture as the request wants it, as finishedDraft makes it (shared/drafts.ts).
 * Its file, which may be a new one in the folder of the request, never in that of
 * Codex, whose next run would take it for one of its own; null for an edit whose picture
 * can't be read.
 */
async function finished(
  file: string,
  request: PictureRequest,
  host: PictureHost,
  folder: string,
  draft: number,
): Promise<string | null> {
  if (request.step || (!request.clear && !request.region)) {
    return file;
  }
  const made = await (host.work ?? inlineWork).run("finishedDraft", {
    bytes: host.attached.read(file),
    clear: request.clear === true,
    edit: request.region,
  });
  if (made === "unreadable") {
    // A JPEG or a WebP can't be laid into a region; one with a background stays as it came.
    return request.region ? null : file;
  }
  if (made === "kept") {
    return file;
  }
  // Each draft's own, as the runs of Codex may name their pictures alike.
  const out = path.join(
    folder,
    `${path.parse(file).name}-${draft}${request.region ? "-region" : "-clear"}.png`,
  );
  writeFileSync(out, made, { mode: 0o600 });
  return out;
}

/** What the drafts cost together, where any of them cost the user's money. */
function costOf(made: readonly Made[]): { cost?: number } {
  const costs = made.flatMap((each) =>
    each.cost === undefined ? [] : [each.cost],
  );
  return costs.length === 0
    ? {}
    : { cost: costs.reduce((sum, each) => sum + each, 0) };
}

/**
 * Makes the drafts of a request side by side, each by `one`, and shows each as it
 * comes: in the slideshow of the job, which grows, or all together at the end where
 * no job runs. The files of all, how many didn't come and why, or why there are none,
 * with what they cost, which counts a draft that came after the job was cancelled too,
 * as its request was paid.
 */
async function drafts(
  host: PictureHost,
  request: PictureRequest,
  run: JobRun | undefined,
  origin: Generated,
  folder: string,
  one: (draft: number, of: number) => Promise<Made>,
): Promise<Made> {
  const count = draftCount(request.count);
  const all: string[] = [];
  const made = await Promise.all(
    Array.from({ length: count }, async (_, at): Promise<Made> => {
      let paid: { cost?: number } = {};
      try {
        const result = await one(at + 1, count);
        if (!("files" in result) || run?.signal.aborted) {
          return result;
        }
        paid = result.cost === undefined ? {} : { cost: result.cost };
        // Each picture keeps what its own request cost, which goes with it onto the artboard.
        const own = { ...origin, ...paid };
        // Registered first, so that each is a file of the chat that the tools may read.
        for (const file of result.files) {
          host.attached.add(file, own);
        }
        const readable = await Promise.all(
          result.files.map((file) =>
            readableDraft(file, host, folder, at + 1, own),
          ),
        );
        const files: string[] = [];
        for (const file of readable) {
          const done = await finished(file, request, host, folder, at + 1);
          if (done && done !== file) {
            host.attached.add(done, own);
          }
          files.push(...(done ? [done] : []));
        }
        if (files.length === 0) {
          return {
            why: "The new picture couldn't be laid into the region: it is no PNG.",
            ...paid,
          };
        }
        all.push(...files);
        if (run && !request.step) {
          if (!request.quiet) {
            shown(host, files, run.id, request.lettering);
          }
          run.landed(files);
        }
        return { files, ...paid };
      } catch (error) {
        // A draft that fails, such as on a full disk, fails alone: the others go on, and
        // what it cost counts.
        return { why: (error as Error).message, ...paid };
      }
    }),
  );
  const cost = costOf(made);
  const failed = made.flatMap((each) => ("why" in each ? [each.why] : []));
  const [why] = failed;
  if (all.length === 0) {
    return { why: why ?? "No picture came.", ...cost };
  }
  if (!run && !request.step) {
    shown(host, all, undefined, request.lettering);
  }
  // Drafts that a cancelled job ended are no news.
  const missing =
    why === undefined || run?.signal.aborted
      ? {}
      : { missing: { count: failed.length, why } };
  return { files: all, ...missing, ...cost };
}

/** Asks Codex for pictures for the chat, a run for each draft, side by side; their files, or why there are none. */
export async function chatPictures(
  host: PictureHost,
  request: PictureRequest,
  run?: JobRun,
): Promise<Made> {
  const program = await host.program();
  if (!program || !host.spawn) {
    return {
      why: "Codex isn't installed here: the app of Codex from OpenAI, signed in with ChatGPT, makes the pictures.",
    };
  }
  const spawn = host.spawn;
  const folder = host.folder();
  // The pictures that the new ones start from, as files that Codex is given; for an
  // edit of a region, the picture and the picture with the region marked, as image_gen
  // takes no mask.
  const references = referenceFiles(
    folder,
    (await sources(host, request, true)).from,
  );
  return drafts(
    host,
    request,
    run,
    originOf(request, "chatgpt"),
    folder,
    (number, of) =>
      generatePictures(
        (args) => spawn(args, program),
        {
          prompt: promptOf(request, true),
          count: 1,
          references,
          shape: request.shape,
          clear: request.clear,
          draft: { number, of },
        },
        folder,
        host.home,
        undefined,
        run?.signal,
      ),
  );
}

/**
 * Asks the API of OpenAI for pictures for the chat, with the user's key, a request
 * for each draft, side by side; their files, or why there are none.
 */
export async function keyPictures(
  host: PictureHost,
  key: string | null,
  fetcher: Fetcher,
  request: PictureRequest,
  run?: JobRun,
): Promise<Made> {
  if (!key) {
    return {
      why: "No key of the OpenAI API is saved: the user adds one in the settings, under Pictures.",
    };
  }
  const folder = host.folder();
  // An edit of a region goes with its mask, which the API takes with its alpha.
  const { from, mask } = await sources(host, request, false);
  const shape = request.shape;
  return drafts(
    host,
    request,
    run,
    originOf(request, "openai", OPENAI_MODEL),
    folder,
    (number) =>
      openaiPictures(
        fetcher,
        key,
        {
          prompt: promptOf(request, false),
          count: 1,
          from,
          ...(shape ? { shape } : {}),
          ...(request.clear ? { clear: true } : {}),
          ...(mask ? { mask } : {}),
        },
        folder,
        run?.signal,
        `picture-${number}`,
      ),
  );
}

/**
 * Asks the API of Google for pictures for the chat, with the user's key, by one of the
 * models that Google calls Nano Banana, a request for each draft, side by side; their
 * files and what they cost, or why there are none.
 */
export async function googleKeyPictures(
  host: PictureHost,
  key: string | null,
  fetcher: Fetcher,
  model: "nano-banana-3" | "nano-banana-pro",
  request: PictureRequest,
  run?: JobRun,
): Promise<Made> {
  if (!key) {
    return {
      why: "No key of the Gemini API of Google is saved: the user adds one in the settings, under Pictures.",
    };
  }
  const info = PICTURE_CATALOG[model];
  const folder = host.folder();
  // An edit of a region goes as the picture and the picture with the region marked, as
  // the API takes no mask.
  const { from } = await sources(host, request, true);
  const prompt = promptOf(request, true);
  return drafts(
    host,
    request,
    run,
    originOf(request, "google", info.model),
    folder,
    (number) =>
      googlePictures(
        fetcher,
        key,
        info,
        { prompt, from, shape: request.shape, clear: request.clear },
        folder,
        run?.signal,
        `picture-${number}`,
      ),
  );
}

/**
 * Asks OpenRouter for pictures for the chat, with the user's key of OpenRouter, by one
 * of its models of Google or OpenAI, a request for each draft, side by side; their
 * files and what they cost, or why there are none.
 */
export async function openRouterKeyPictures(
  host: PictureHost,
  key: string | null,
  fetcher: Fetcher,
  model:
    | "openrouter-nano-banana-3"
    | "openrouter-nano-banana-pro"
    | "openrouter-gpt-image",
  request: PictureRequest,
  run?: JobRun,
  server = OPENROUTER,
): Promise<Made> {
  if (!key) {
    return {
      why: "No key of OpenRouter is saved: the user signs in to OpenRouter in the settings, under Pictures.",
    };
  }
  const info = PICTURE_CATALOG[model];
  const folder = host.folder();
  // An edit of a region goes as the picture and the picture with the region marked, as
  // the API of images takes no mask.
  const { from } = await sources(host, request, true);
  const prompt = promptOf(request, true);
  return drafts(
    host,
    request,
    run,
    originOf(request, "openrouter", info.model),
    folder,
    (number) =>
      openRouterPictures(
        fetcher,
        key,
        info,
        { prompt, from, shape: request.shape, clear: request.clear },
        folder,
        server,
        run?.signal,
        `picture-${number}`,
      ),
  );
}

/**
 * A picture file that stands in for the picture model, as the end-to-end test names
 * one in PROMPTLINE_PICTURE_STAND_IN, so that no test asks a real one, whose pictures
 * cost the user: a copy of it for each draft, shown as the chat shows new ones. The
 * pictures that it was to start from lie beside it as the model would get them, and
 * what was asked in request.json, so that a test sees them.
 */
export async function standInPictures(
  host: PictureHost,
  file: string,
  request: PictureRequest,
  run?: JobRun,
): Promise<Made> {
  const folder = host.folder();
  referenceFiles(folder, (await sources(host, request, true)).from);
  writeFileSync(
    path.join(folder, "request.json"),
    JSON.stringify({
      prompt: promptOf(request, true),
      count: request.count,
      shape: request.shape ?? null,
      clear: request.clear ?? false,
      style: request.style ?? null,
      from: request.from.length,
      region: Boolean(request.region),
    }),
    { mode: 0o600 },
  );
  const { name, ext } = path.parse(file);
  return drafts(
    host,
    request,
    run,
    originOf(request, "stand-in"),
    folder,
    async (number) => {
      const copy = path.join(
        folder,
        number === 1 ? `${name}${ext}` : `${name}-${number}${ext}`,
      );
      try {
        copyFileSync(file, copy);
      } catch {
        return {
          why: `The picture ${file} that stands in for the picture model isn't there.`,
        };
      }
      return { files: [copy] };
    },
  );
}

/**
 * Shows new pictures of the chat, which are its files already, each with what it was
 * asked for, which goes with it onto the artboard: in the slideshow of their job,
 * where they belong to one.
 */
function shown(
  host: PictureHost,
  files: readonly string[],
  job?: string,
  lettering?: LetteringDraft,
): void {
  host.show(
    files.map((file) => ({
      path: file,
      url: pictureUrl(host.attached.read(file)),
      ...(lettering ? { lettering } : {}),
    })),
    job,
  );
}

/**
 * Where a picture chosen in the chat goes on the artboard: in its middle, as large as
 * its density makes it but no more than six tenths of the artboard either way.
 */
export function pickedPlace(
  bytes: Uint8Array,
  artboard: { readonly width: number; readonly height: number },
): { x: number; y: number; width: number; height: number } | null {
  const size = pictureSize(bytes);
  if (!size) {
    return null;
  }
  const natural = pictureMm(size);
  const scale = Math.min(
    1,
    (artboard.width * 0.6) / natural.width,
    (artboard.height * 0.6) / natural.height,
  );
  const [width, height] = [natural.width * scale, natural.height * scale];
  return {
    x: (artboard.width - width) / 2,
    y: (artboard.height - height) / 2,
    width,
    height,
  };
}
