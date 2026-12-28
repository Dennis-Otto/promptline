/**
 * The product pictures and animations of render_product, drawn in the page with
 * three.js as the pictures of a guide are (model3d/index.ts), but as a maker
 * photographs what they sell: what the design is made into, plates put together
 * (plates/), a mug or a glass (vessel/), a crystal (crystal/), a canvas or a panel
 * (panel/) or an acrylic that glows (night-light/), in the light of a studio (studio/),
 * on white, on light grey with a soft gradient, on a wall, in the dark, or clear. No
 * edges drawn, no arrows, no colour of new parts. Each frame is drawn one after another:
 * a picture becomes a JPEG or a PNG, each frame of a GIF goes to the main process as its
 * pixels, and each frame of a video goes to the encoder of the page with its time
 * (video/). What it computes comes from src/shared/solid/product.ts and
 * src/shared/product/, which the tests take; this file and those beside it only tie it
 * to the page, as the e2e test covers them.
 */
import {
  NeutralToneMapping,
  PCFShadowMap,
  Vector3,
  WebGLRenderer,
} from "three";
import type { Text } from "../../shared/i18n.ts";
import { formatKind, type ProductRequest } from "../../shared/solid/product.ts";
import { canvasFile } from "../canvas-file/index.ts";
import { crystalSubject } from "./crystal/index.ts";
import type { PictureSource } from "./faces/index.ts";
import { nightLightSubject } from "./night-light/index.ts";
import { panelSubject } from "./panel/index.ts";
import { platesSubject } from "./plates/index.ts";
import {
  fitted,
  paintBackground,
  type Shot,
  type Subject,
  studioFor,
  type Tools,
} from "./studio/index.ts";
import { vesselSubject } from "./vessel/index.ts";
import { type VideoMaker, videoMaker } from "./video/index.ts";

/** What the product pictures need of the page. */
export interface ProductOptions {
  readonly text: Text;
  /** The longest side of the picture of a face, in pixels. */
  readonly most: number;
  /** Where the data of a picture on a face loads from; null for one that is gone. */
  readonly pictureSource: PictureSource;
  /** Takes the pixels of a frame of a GIF as RGBA, as it is drawn. */
  readonly frame: (at: number, pixels: Uint8Array) => void;
  /** Says how many frames are drawn of how many, so that the main process waits on and the chat shows it. */
  readonly progress: (done: number, of: number) => void;
}

/** The file of a picture or a video, null for a GIF whose frames went one by one, and a JPEG of it to look at. */
export interface ProductDrawn {
  readonly bytes: Uint8Array | null;
  readonly preview: Uint8Array;
}

/** The longer side of the preview for the agent, in pixels. */
const PREVIEW_PIXELS = 768;

/** A canvas as the bytes of a JPEG or a PNG. */
async function encoded(
  canvas: HTMLCanvasElement,
  type: "image/jpeg" | "image/png",
): Promise<Uint8Array> {
  // In a worker: on the page, it would wait until the page rests.
  const bytes = await canvasFile(canvas, type, 0.93);
  if (!bytes) {
    throw new Error("The page made no file of the picture.");
  }
  return bytes;
}

/** A canvas made smaller, its longer side at most so many pixels, on white. */
function smaller(canvas: HTMLCanvasElement, most: number): HTMLCanvasElement {
  const scale = Math.min(1, most / Math.max(canvas.width, canvas.height));
  const small = document.createElement("canvas");
  small.width = Math.max(1, Math.round(canvas.width * scale));
  small.height = Math.max(1, Math.round(canvas.height * scale));
  const context = small.getContext("2d") as CanvasRenderingContext2D;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, small.width, small.height);
  context.imageSmoothingQuality = "high";
  context.drawImage(canvas, 0, 0, small.width, small.height);
  return small;
}

/**
 * A product picture or an animation of what the design is made into, as its plan says: a
 * JPEG or a PNG of a picture, the frames of a GIF one by one through `frame`, or a WebM
 * or an MP4 of a video; with a JPEG of its first frame, of an assembly its last, to look
 * at. What it took of the graphics card and the encoder goes with it, also where it
 * fails half way.
 */
export async function renderProduct(
  request: ProductRequest,
  options: ProductOptions,
): Promise<ProductDrawn> {
  const { format, width, height } = request;
  const video =
    format === "webm" || format === "mp4"
      ? await videoMaker(format, width, height)
      : null;
  if ((format === "webm" || format === "mp4") && !video) {
    throw new Error(
      `this window records no ${format.toUpperCase()}: take ${format === "mp4" ? "webm" : "mp4"} or gif`,
    );
  }
  const taken: (() => void)[] = [];
  try {
    return await productDrawn(request, options, video, taken);
  } finally {
    video?.close();
    // The last first: the drawing context after all that lies in it.
    for (const free of taken.reverse()) {
      free();
    }
  }
}

/** What stands in the studio for a request. */
function subjectOf(request: ProductRequest, tools: Tools): Promise<Subject> {
  const { scene, plan, background } = request;
  switch (scene.kind) {
    case "vessel":
      return vesselSubject(scene, background, plan.frames[0]?.yaw ?? 0, tools);
    case "crystal":
      return crystalSubject(scene, tools);
    case "panel":
      return panelSubject(scene, background, tools);
    case "night-light":
      return nightLightSubject(scene, tools);
    default:
      return platesSubject(
        scene,
        {
          pose: plan.pose,
          shown: new Set(plan.frames.flatMap((frame) => frame.shown)),
          alone: scene.alone,
          background,
        },
        tools,
      );
  }
}

/** How wide the light of what glows spreads, as shares of the height of the picture, and how bright. */
const SPREADS: readonly (readonly [reach: number, light: number])[] = [
  [0.004, 0.55],
  [0.014, 0.4],
  [0.045, 0.38],
];

/** The product as renderProduct draws it, which gives back what it says in `taken`. */
async function productDrawn(
  request: ProductRequest,
  options: ProductOptions,
  video: VideoMaker | null,
  taken: (() => void)[],
): Promise<ProductDrawn> {
  const { plan, background, format, width, height } = request;
  const kind = formatKind(format);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const attributes: WebGLContextAttributes = {
    antialias: true,
    alpha: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
  };
  const context = canvas.getContext("webgl2", attributes);
  if (!context) {
    throw new Error(options.text("model3d.noWebgl"));
  }
  const renderer = new WebGLRenderer({ canvas, context, ...attributes });
  taken.push(() => {
    renderer.dispose();
    renderer.forceContextLoss();
  });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  const kept = <T extends { dispose(): void }>(made: T): T => {
    taken.push(() => made.dispose());
    return made;
  };
  const subject = await subjectOf(request, {
    kept,
    anisotropy: Math.min(16, renderer.capabilities.getMaxAnisotropy()),
    most: Math.min(options.most, renderer.capabilities.maxTextureSize),
    pixels: Math.min(width, height),
    pictureSource: options.pictureSource,
  });
  const aspect = width / height;
  const boxOf = (corners: readonly Vector3[]) => {
    const low = new Vector3(Infinity, Infinity, Infinity);
    const high = new Vector3(-Infinity, -Infinity, -Infinity);
    for (const corner of corners) {
      low.min(corner);
      high.max(corner);
    }
    return {
      middle: low.clone().add(high).multiplyScalar(0.5),
      radius: Math.max(1, low.distanceTo(high) / 2),
    };
  };
  // The camera of each frame: a turn keeps one distance round the middle of the
  // piece, an assembly frames the piece whole, as it stands at its end.
  const of = plan.frames.length;
  const last = subject.lay(plan.frames[of - 1] as (typeof plan.frames)[number]);
  const whole = boxOf(last);
  let shots: Shot[];
  if (plan.turning) {
    const each = plan.frames.map((camera) =>
      fitted(
        last,
        camera.yaw,
        camera.pitch,
        aspect,
        whole.middle,
        whole.radius,
        false,
        subject.upright ?? false,
      ),
    );
    const distance = Math.max(...each.map((shot) => shot.distance));
    shots = each.map(() => ({ target: whole.middle.clone(), distance }));
  } else {
    const first = plan.frames[0] as (typeof plan.frames)[number];
    const shot = fitted(
      last,
      first.yaw,
      first.pitch,
      aspect,
      whole.middle,
      whole.radius,
      true,
      subject.upright ?? false,
    );
    shots = plan.frames.map(() => shot);
  }
  const studio = studioFor(renderer, subject, kept, {
    aspect,
    fine: of === 1,
    ground: plan.floor,
    middle: whole.middle,
    radius: whole.radius,
  });

  // The picture as the file has it, on its background.
  const out = document.createElement("canvas");
  out.width = width;
  out.height = height;
  const outContext = out.getContext("2d", {
    alpha: background === "transparent",
    willReadFrequently: format === "gif",
  }) as CanvasRenderingContext2D;
  const compose = (what: "mirror" | "picture" | "glow") => {
    if (what === "mirror") {
      // Faint and out of focus, as a dark table mirrors.
      outContext.save();
      outContext.globalAlpha = subject.mirrored as number;
      outContext.filter = `blur(${height * 0.004}px)`;
      outContext.drawImage(canvas, 0, 0);
      outContext.restore();
    } else if (what === "picture") {
      outContext.drawImage(canvas, 0, 0);
    } else {
      outContext.save();
      outContext.globalCompositeOperation = "screen";
      for (const [reach, light] of SPREADS) {
        outContext.globalAlpha = light * (subject.glows as number);
        outContext.filter = `blur(${height * reach}px)`;
        outContext.drawImage(canvas, 0, 0);
      }
      outContext.restore();
    }
  };

  let bytes: Uint8Array | null = null;
  let preview: Uint8Array | null = null;
  // The preview of an assembly is the piece whole, at its end; of the others the first frame.
  const previewAt = plan.turning || of === 1 ? 0 : of - 1;
  let touched = "";
  for (let at = 0; at < of; at += 1) {
    const frame = plan.frames[at] as (typeof plan.frames)[number];
    subject.lay(frame);
    // Anew only where the parts moved since the last frame.
    const key = JSON.stringify([frame.shown, frame.moves]);
    if (key !== touched) {
      studio.touch();
      touched = key;
    }
    outContext.clearRect(0, 0, width, height);
    paintBackground(outContext, background, width, height);
    studio.shoot(frame, shots[at] as Shot, compose);
    if (at === previewAt) {
      preview = await encoded(smaller(out, PREVIEW_PIXELS), "image/jpeg");
    }
    if (kind === "picture") {
      bytes = await encoded(out, format === "png" ? "image/png" : "image/jpeg");
    } else if (kind === "gif") {
      const pixels = outContext.getImageData(0, 0, width, height).data;
      options.frame(at, new Uint8Array(pixels.buffer));
    } else {
      await (video as VideoMaker).add(out, at);
    }
    options.progress(at + 1, of);
  }
  if (video) {
    bytes = await video.done(of);
  }
  return { bytes, preview: preview as Uint8Array };
}
