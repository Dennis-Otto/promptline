/**
 * A picture that goes all the way round a cup, whose ends join so that nobody sees where
 * it begins: the picture model makes a stretch of a panorama for the way round and the
 * height of the cup, or the user gives a picture; its ends are joined here on the
 * computer where that is good enough, else the picture model paints a bridge between
 * them; the join is measured against the rest of the picture, and what comes out says
 * honestly whether somebody still sees it. The tool of the agent and the sheet of the
 * window make it alike. Plain functions, so that the tests run them without Electron.
 */
import { cupProblem, isRotary, type Rotary } from "../shared/document/cup.ts";
import type {
  Artboard,
  Cup,
  Document,
  Generated,
  Id,
} from "../shared/document/model.ts";
import { paidModel } from "../shared/picture-models.ts";
import { type PictureStyle, SHAPE_PIXELS } from "../shared/picture-styles.ts";
import type { PictureModel } from "../shared/settings.ts";
import type { Wrapped } from "../shared/wrap/finish.ts";
import {
  bridgePlan,
  bridges,
  bridgeWords,
  WRAP_EDGES,
  WRAP_JOINS,
  type WrapEdge,
  type WrapJoin,
  type WrapReport,
  type WrapStage,
  wrapRatio,
  wrapShape,
  wrapWords,
} from "../shared/wrap/plan.ts";
import { type PictureDefaults, pictureAsk } from "./picture-ask.ts";
import { CANCELLED, type JobRun, type Made } from "./picture-jobs.ts";
import { type PictureOptions, pictureUrl } from "./pictures.ts";
import type { PassSource, Work } from "./work/jobs.ts";
import { wrapArtboard } from "./wrap-place.ts";

/** A picture round a cup as the user or the agent asks for it. */
export interface WrapAsk {
  /** What it shows; for a picture that the user has, what the part between its ends shows, or nothing. */
  readonly prompt: string;
  readonly cup: Cup;
  /** How high the print is along the cup, in mm. */
  readonly length: number;
  /** The rotary attachment that holds the cup; that of the device of the artboard unless given. */
  readonly machine?: Rotary | undefined;
  readonly edge: WrapEdge;
  readonly join: WrapJoin;
  /** The picture that the user has, as a data URL of PNG or JPEG, whose ends are joined. */
  readonly picture?: string | undefined;
  /** Where that picture lies in the drawing: the new one takes its place. */
  readonly instead?: Id | undefined;
  /** Pictures that the new one starts from, as data URLs. */
  readonly from?: readonly string[] | undefined;
  /** A style of the list, or none to leave the user's out. */
  readonly style?: PictureStyle | "none" | undefined;
}

/** The longest wish, in characters, which the picture keeps as its request. */
export const MAX_WISH = 3000;

/** The ways round that a picture is made for, as many times the height of the print: a pen, and a low bowl. */
export const WRAP_RATIOS = [0.15, 12] as const;

/** The longest data URL of the user's own picture that the window sends. */
export const MAX_OWN_PICTURE = 60_000_000;

/** Why no picture can be made for a cup, or null where one can. */
export function wrapProblem(
  { prompt, cup, length, machine, picture }: WrapAsk,
  { off, artboard }: { readonly off: boolean; readonly artboard: Artboard },
): string | null {
  const problem = cupProblem(wrapArtboard(artboard, cup, length, machine).cup);
  if (problem) {
    return `The cup is wrong: ${problem}.`;
  }
  const [least, most] = WRAP_RATIOS;
  const ratio = wrapRatio(cup, length);
  if (!(ratio >= least && ratio <= most)) {
    return `The print is ${ratio < least ? "too long" : "too short"} for how round the cup is: the way round is ${least} to ${most} times as long as the print is high.`;
  }
  if (picture === undefined && prompt.length === 0) {
    return "Say what the picture shows, or give a picture whose ends are joined.";
  }
  if (picture === undefined && off) {
    return "No picture model is chosen under the chat, so no new picture is made: only the ends of a picture that the user has are joined.";
  }
  return null;
}

/** The ask of the window's sheet, checked; why it is none otherwise. */
export function wrapAskOf(raw: unknown): WrapAsk | string {
  const ask = (raw ?? {}) as Record<string, unknown>;
  const cup = (ask.cup ?? {}) as Record<string, unknown>;
  const { prompt, length, machine, edge, join, picture, instead } = ask;
  if (
    cupProblem(cup) !== null ||
    typeof prompt !== "string" ||
    prompt.trim().length > MAX_WISH ||
    typeof length !== "number" ||
    !(length > 0) ||
    !(machine === undefined || isRotary(machine as string)) ||
    !WRAP_EDGES.includes(edge as WrapEdge) ||
    !WRAP_JOINS.includes(join as WrapJoin) ||
    !(instead === undefined || typeof instead === "string") ||
    !(
      picture === undefined ||
      (typeof picture === "string" &&
        picture.length <= MAX_OWN_PICTURE &&
        /^data:image\/(png|jpeg);base64,/.test(picture))
    )
  ) {
    return "That is no picture round a cup.";
  }
  return {
    prompt: prompt.trim(),
    cup: {
      top: cup.top as number,
      bottom: cup.bottom as number,
      handle: cup.handle as number,
    },
    length,
    edge: edge as WrapEdge,
    join: join as WrapJoin,
    ...(machine === undefined ? {} : { machine: machine as Rotary }),
    ...(picture === undefined ? {} : { picture, instead }),
  };
}

/** What a picture round a cup needs of the app. */
export interface WrapHost {
  readonly document: Document;
  readonly defaults: PictureDefaults;
  /** The picture model that the user chose; off where none makes pictures. */
  readonly model: PictureModel;
  generate(
    prompt: string,
    count: number,
    from: readonly string[],
    framed: undefined,
    options: PictureOptions,
  ): Promise<Made>;
  /** The files of the chat. */
  readonly attached: {
    read(file: string): Uint8Array;
    origin(file: string): Generated | undefined;
  };
  /** The pixels of a picture by its data URL, or the bytes of a PNG; null where it can't be read. */
  read(src: string): PassSource | null;
  readonly work: Work;
  /** Keeps the picture as a file of the chat, and shows it there: its path. */
  keep(png: Uint8Array, origin: Generated, job: string): string;
  /** Hears what is being done. */
  readonly stage: (stage: WrapStage) => void;
}

/** The least share of the height of a picture that has to show for a join made here: under it, the bridge of the picture model makes the picture wider instead. */
export const ENOUGH = 0.72;

/** How many bridges are painted at most where the join of the first still shows and the user's plan pays; a picture that costs money is made again only where the user asks. */
const BRIDGES = 2;

/** What the bridge shows where nobody said what the picture of the user does. */
const OWN_SCENE = "what the picture itself shows on both sides of the region.";

/** Why a picture that the user has can't be joined. */
export const UNREAD =
  "The picture can't be read: only a PNG or a JPEG can go round a cup.";

/** How many pictures an ask takes of the picture model at most, for what it will cost: the picture, and a bridge between its ends. */
export function wrapPictures(
  ask: Pick<WrapAsk, "picture" | "join" | "cup" | "length">,
): number {
  return (
    (ask.picture === undefined ? 1 : 0) +
    (ask.join !== "here" && bridges(wrapRatio(ask.cup, ask.length)) ? 1 : 0)
  );
}

/** How well a picture came out, the least the best: a join that nobody sees first, then as much of the picture as can be. */
function rankOf({ ring: { seam }, shown }: Wrapped): number {
  return seam.visible ? 10 * Math.max(seam.tone, seam.line) : 1 - shown;
}

/** How a picture joins, for whoever asked. */
function reportOf({ ring: { seam, by }, shown }: Wrapped): WrapReport {
  return { ...seam, by, shown: Math.round(shown * 100) / 100 };
}

/** A picture of the picture model as it came, and what it was asked for; or why there is none. */
type Asked =
  | { readonly why: string }
  | { readonly pixels: PassSource; readonly origin: Generated | undefined };

/**
 * Makes a picture that goes round a cup: its file in the chat and how its ends join, or
 * why there is none, with what the picture model charged for all that it made.
 */
export async function makeWrap(
  host: WrapHost,
  ask: WrapAsk,
  run: JobRun,
): Promise<Made> {
  const ratio = wrapRatio(ask.cup, ask.length);
  let paid: { cost?: number } = {};
  const asked = async (
    prompt: string,
    from: readonly string[],
    options: PictureOptions,
  ): Promise<Asked> => {
    const made = await host.generate(prompt, 1, from, undefined, {
      ...options,
      step: true,
      run,
    });
    if (made.cost !== undefined) {
      paid = { cost: (paid.cost ?? 0) + made.cost };
    }
    if (run.signal.aborted) {
      return { why: CANCELLED };
    }
    if ("why" in made) {
      return made;
    }
    const file = made.files[0] as string;
    const pixels = host.read(pictureUrl(host.attached.read(file)));
    return pixels
      ? { pixels, origin: host.attached.origin(file) }
      : { why: "The new picture can't be read." };
  };
  let origin: Generated | undefined;
  let pixels: PassSource | null;
  if (ask.picture === undefined) {
    host.stage("draw");
    const shape = wrapShape(ratio);
    const { width, height } = SHAPE_PIXELS[shape];
    const { kept, bridge } = bridgePlan(width, height, ratio);
    const words = pictureAsk(
      host.document,
      {
        prompt: `${ask.prompt}\n\n${wrapWords(Math.min(1, (kept + bridge) / ratio / height), ask.edge)}`,
        format: shape,
        transparent: false,
        style: ask.style,
      },
      host.defaults,
    );
    const first = await asked(
      words.prompt,
      [...(ask.from ?? []), ...(words.reference ? [words.reference] : [])],
      { shape, ...(words.style ? { style: words.style } : {}) },
    );
    if ("why" in first) {
      return { why: first.why, ...paid };
    }
    ({ pixels, origin } = first);
  } else {
    pixels = host.read(ask.picture);
  }
  host.stage("join");
  const here = pixels && (await host.work.run("wrapHere", { pixels, ratio }));
  if (!pixels || !here) {
    return { why: UNREAD, ...paid };
  }
  let best: Wrapped = here;
  const good = !here.ring.seam.visible && here.shown >= ENOUGH;
  if (
    host.model !== "off" &&
    bridges(ratio) &&
    (ask.join === "model" || (ask.join === "auto" && !good))
  ) {
    host.stage("bridge");
    const bridge = await host.work.run("wrapBridge", { pixels, ratio });
    const most = paidModel(host.model) ? 1 : BRIDGES;
    for (let turn = 1; turn <= most; turn += 1) {
      const made = await asked(bridgeWords(ask.prompt || OWN_SCENE), [], {
        shape: bridge.shape,
        region: bridge.edit,
      });
      if ("why" in made) {
        // What the user asked for alone is no picture without it; else the join made here stays.
        if (ask.join === "model") {
          return { why: made.why, ...paid };
        }
        break;
      }
      origin ??= made.origin;
      const laid = await host.work.run("wrapBridged", {
        pixels,
        made: made.pixels,
        ratio,
      });
      const chosen = ask.join === "model" && best === here;
      if (laid && (chosen || rankOf(laid) < rankOf(best))) {
        best = laid;
      }
      if (laid && !laid.ring.seam.visible) {
        break;
      }
      if (turn < most) {
        host.stage("again");
      }
    }
  }
  host.stage("finish");
  const png = await host.work.run("wrapFinished", {
    ring: best.ring,
    ratio,
    handle: ask.cup.handle,
    clear: ask.edge === "flowing" || here.clear,
  });
  if (run.signal.aborted) {
    return { why: CANCELLED, ...paid };
  }
  const file = host.keep(
    png,
    {
      ...(origin ?? { provider: "promptline" }),
      prompt: ask.prompt,
      // With a handle, its ends lie on both sides of it and never meet.
      ...(ask.cup.handle === 0 ? { wraps: true } : {}),
      ...paid,
    },
    run.id,
  );
  run.landed([file]);
  return { files: [file], join: reportOf(best), ...paid };
}
