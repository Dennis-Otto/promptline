/**
 * What the window works out for the main process: geometry, pictures of the drawing, and
 * pictures in 3D.
 */

import { MISSED_BASE } from "../../../shared/document/carried.ts";
import {
  depthEdit,
  depthRasterOf,
  remadeDepthEdit,
} from "../../../shared/document/depth.ts";
import { MAX_RASTER_PIXELS } from "../../../shared/document/dither.ts";
import { iconEdit } from "../../../shared/document/icons.ts";
import { upscaleEdit } from "../../../shared/document/image.ts";
import type { LayeredOptions } from "../../../shared/document/layered.ts";
import type { Document, Picture } from "../../../shared/document/model.ts";
import { modelWorth, ppiEdit } from "../../../shared/document/ppi.ts";
import type { StampNames } from "../../../shared/document/stamp.ts";
import { tracedEdit } from "../../../shared/document/trace.ts";
import { colorTracedEdit } from "../../../shared/document/trace-colors.ts";
import {
  type VectorWork,
  vectorizedEdit,
} from "../../../shared/document/vectorize.ts";
import type { GeometryRequest } from "../../../shared/geometry-request.ts";
import { answered } from "../../answered.ts";
import {
  DRAW_TRACE_PER_MM,
  rasterEdit,
  type VectorizeOptions,
} from "../../canvas/engrave.ts";
import { failureMessage } from "../../failure.ts";
import { locale, text } from "../../language.ts";
import { LargerPictures } from "../../larger-kept.ts";
import { WINDOW_PIXELS } from "../../model3d/controls.ts";
import type { PictureJob } from "../../picture-work.ts";
import { offsetEdit, strokeEdit } from "../../tools/boolean.ts";
import { lettersAnswer } from "../../tools/letters.ts";
import type { Edit } from "../../tools/shapes.ts";
import { webpAs } from "../../webp.ts";
import { estimateDepth, showDepthLook } from "../depth/index.ts";
import { documents } from "../documents/index.ts";
import { messages } from "../elements/index.ts";
import {
  exportPicture,
  keepProblem,
  pictureJobs,
  picturePage,
  renewKit,
  sharpening,
} from "../kit/index.ts";
import {
  inlayEdit,
  inlayNamesOf,
  kerfEdit,
  layeredEdit,
  sheetsLoaded,
  stampEdit,
} from "../later/index.ts";
import { productStatus, productWaiting } from "../model-sheets/index.ts";
import {
  combineShown,
  contoursOf,
  geometry,
  iconGeometry,
  machineLines,
  outlinesFor,
  tracingOf,
} from "../paths/index.ts";
import {
  backgroundStep,
  bleedStep,
  clipStep,
  cropStep,
  linesStep,
  objectStep,
} from "../picture-steps/index.ts";
import { productProgress } from "../product/index.ts";
import { current, modulesHere, setUpscaledLocally } from "../state/index.ts";

/** The work that traces the dark shapes of a picture as they are, for a drawing above it. */
export function traceJob(
  picture: Picture,
  threshold: number | null,
  speck?: number,
): Extract<PictureJob, { kind: "vectorize" }> {
  return {
    kind: "vectorize",
    picture,
    // What is dark of it, right where it is: a drawing above the picture.
    options: {
      mode: "outline",
      what: "dark",
      threshold,
      smoothness: "fine",
      speck,
    },
  };
}

/**
 * The step that makes a picture into a drawing for the laser, on a layer that lasers
 * it as it is, named in the language of the window, traced off the page; null where
 * nothing is dark.
 */
export async function vectorizeStep(
  asked: Document,
  id: string,
  options: VectorizeOptions & {
    readonly keepPicture: boolean;
    readonly work?: VectorWork | undefined;
  },
) {
  const picture = asked.objects[id];
  const made =
    picture?.kind === "image"
      ? await pictureJobs({
          kind: "vectorize",
          picture,
          options: {
            mode: options.mode,
            what: options.what,
            threshold: options.threshold,
            smoothness: options.smoothness,
            exact: options.exact,
            speck: options.speck,
          },
        })
      : null;
  const edit =
    made?.d && picture
      ? vectorizedEdit(asked, id, made.d, {
          mode: options.mode,
          work: options.work,
          keepPicture: options.keepPicture,
          name: text("vectorize.of", { name: picture.name }),
          layerName: text(
            options.mode !== "outline"
              ? "vectorize.layerScore"
              : options.work === "cut"
                ? "vectorize.layerCut"
                : "vectorize.layerEngrave",
          ),
        })
      : null;
  return made && edit
    ? { ...edit, traced: { what: made.what, exact: made.exact } }
    : null;
}

/**
 * The step that makes a picture into sheets of plywood to stack, side by side below
 * it, named in the language of the window, traced off the page; null where the
 * picture has one tone only.
 */
export async function layeredStep(
  asked: Document,
  id: string,
  options: LayeredOptions,
) {
  const picture = asked.objects[id];
  const outlines =
    picture?.kind === "image"
      ? await pictureJobs({
          kind: "layers",
          picture,
          options: {
            count: options.count,
            mode: options.mode,
            frame: options.frame,
          },
          perMm: DRAW_TRACE_PER_MM,
        })
      : null;
  return outlines
    ? layeredEdit(asked, id, outlines, options.frame, {
        sheet: (number) => text("layered.sheet", { number }),
        cut: text("process.cut"),
        engrave: text("process.engrave-vector"),
      })
    : null;
}

/**
 * Why the page couldn't do what the main process asked, for its answer: the failure goes
 * into the report of problems, and a trap of CanvasKit starts the canvas again.
 */
export function failedHere(why: unknown, what: string): string {
  keepProblem(why);
  renewKit?.(why);
  return `the window couldn't ${what}: ${failureMessage(why)}`;
}

/**
 * The step of a depth map that the main process asked for: the depth map of the
 * picture, by the model in the worker or from the map that the picture model drew,
 * above it, or in the place of the depth map that it makes again; null where none came.
 */
async function depthStep(
  asked: Document,
  request: Extract<GeometryRequest, { kind: "depth" }>,
): Promise<Edit | null> {
  const from = request.ids[0] as string;
  const picture = asked.objects[from];
  if (picture?.kind !== "image") {
    return null;
  }
  // Read and drawn off the page, estimated by the worker of depth maps between.
  const ask = {
    method: request.method,
    invert: request.invert,
    drawn: request.drawn,
  };
  const input = await pictureJobs({ kind: "depth-input", picture, ask });
  const map =
    input &&
    ("map" in input
      ? input.map
      : await estimateDepth(
          input.pixels.rgba,
          input.pixels.width,
          input.pixels.height,
          ask.invert,
        ));
  const made = map
    ? await pictureJobs({
        kind: "depth",
        picture,
        map,
        ask,
        raster: depthRasterOf(asked, request.replace),
        lines: machineLines(asked),
      })
    : null;
  if (!made) {
    return null;
  }
  return request.replace
    ? remadeDepthEdit(asked, request.replace, made)
    : depthEdit(asked, from, made, text("depth.name", { name: picture.name }));
}

/**
 * The step that makes a picture larger and sharp: by the model, tile by tile, as the
 * bar above the canvas shows, or by Lanczos where the main process has no model;
 * engraved again where it was engraved; all of it off the page. Null where CanvasKit
 * can't read the picture.
 */
async function upscaleStep(
  asked: Document,
  request: Extract<GeometryRequest, { kind: "upscale" }>,
): Promise<Edit | null> {
  const id = request.ids[0] as string;
  const picture = asked.objects[id];
  if (picture?.kind !== "image") {
    return null;
  }
  const made = await sharpening(
    {
      kind: "upscale",
      picture,
      factor: request.factor,
      model: request.method === "model",
      lines: machineLines(asked),
    },
    (done, total) => showDepthLook({ kind: "upscaling", done, total }),
  );
  if (!made) {
    return null;
  }
  setUpscaledLocally(request.method === "model" && made.local ? id : null);
  return upscaleEdit(asked, id, made.src, made.engraved);
}

/** What the model made four times larger of the pictures that came last, for a new size of one. */
const ppiLarger = new LargerPictures();

/**
 * The step that brings a picture to 500 pixels per inch of its size, from the picture
 * that it came as: by Lanczos where the main process asks it so, or what the model made
 * of it before; by the model tile by tile where it asks that; as the bar above the
 * canvas shows. Decoded, made another size, encoded and engraved again where it is
 * engraved, all of it off the page. Null where the picture can't be read.
 */
async function ppiStep(
  asked: Document,
  request: Extract<GeometryRequest, { kind: "ppi" }>,
): Promise<Edit | null> {
  const id = request.ids[0] as string;
  const picture = asked.objects[id];
  if (picture?.kind !== "image" || picture.unscaled === undefined) {
    return null;
  }
  const unscaled = picture.unscaled;
  // What the model made of it before moves to the worker, and back with the answer.
  const larger = ppiLarger.take(unscaled);
  const made = await sharpening(
    {
      kind: "ppi",
      // Made from what it came as: its pixels now and before an engraving stay here.
      picture: (({ original: _original, ...rest }) => ({
        ...rest,
        src: unscaled,
      }))(picture),
      width: request.width,
      height: request.height,
      // The model not for a picture that prints no colour, as varnish alone.
      model: request.method === "model" && modelWorth(picture),
      larger,
      lines: machineLines(asked),
    },
    (done, total) =>
      showDepthLook({ kind: "ppi", name: picture.name, done, total }),
  );
  if (made?.larger) {
    ppiLarger.keep(unscaled, made.larger);
  }
  return made ? ppiEdit(asked, id, made.src, made.engraved, made.sharp) : null;
}

/**
 * The step that the chat asked for, computed with CanvasKit, as the inspector does it;
 * `alive` hears that a long one is still at work.
 */
async function answerOf(
  asked: Document,
  request: GeometryRequest,
  alive: () => void = () => {},
) {
  let edit: Edit | null;
  if (request.kind === "combine") {
    edit = await combineShown(asked, request.ids, request.op, true, alive);
  } else if (request.kind === "bleed") {
    edit = await bleedStep(asked, request.ids, request.reach);
  } else if (request.kind === "contour") {
    const tracing = await tracingOf(asked, request.ids, request.holes);
    edit = request.stickers
      ? await contoursOf(
          asked,
          request.ids,
          request.distance,
          tracing,
          request.holes,
        )
      : offsetEdit(
          asked,
          request.ids,
          request.distance,
          tracing,
          (name) => text("inspector.contourOf", { name }),
          request.holes,
        );
  } else if (request.kind === "stroke") {
    edit = strokeEdit(asked, request.ids, geometry);
  } else if (request.kind === "kerf") {
    await sheetsLoaded();
    const cut = asked.layers.flatMap((layer) =>
      layer.kerf ? layer.objects : [],
    );
    edit = await kerfEdit(
      asked,
      outlinesFor(asked, request.ids.length > 0 ? request.ids : cut),
      request.ids,
      alive,
    );
  } else if (
    request.kind === "stencil" ||
    request.kind === "weld" ||
    request.kind === "topper"
  ) {
    edit = await lettersAnswer(
      asked,
      request,
      geometry,
      outlinesFor(asked, "ids" in request ? request.ids : []),
    );
  } else if (request.kind === "stamp") {
    await sheetsLoaded();
    edit = stampEdit(
      asked,
      request.ids,
      request.stamp,
      geometry,
      stampNames(),
      request.material,
      locale,
      modulesHere(),
    );
  } else if (request.kind === "icon") {
    edit = iconEdit(asked, request.icon, request.place, iconGeometry);
  } else if (request.kind === "crop") {
    edit = await cropStep(asked, request.ids[0] as string, request.area);
  } else if (request.kind === "clip") {
    edit = await clipStep(asked, request);
  } else if (request.kind === "background") {
    const made = await backgroundStep(
      asked,
      request.ids[0] as string,
      request.tolerance,
      request.upscale,
      request.method,
      request.silhouette,
    );
    if (made && "unavailable" in made) {
      return made;
    }
    edit = made;
  } else if (request.kind === "object") {
    const made = await objectStep(
      asked,
      request.ids[0] as string,
      request.point,
      request.part,
    );
    if (made && "unavailable" in made) {
      return made;
    }
    edit = made;
  } else if (request.kind === "lines") {
    const made = await linesStep(asked, request.ids[0] as string);
    if (made && "unavailable" in made) {
      return made;
    }
    edit = made;
  } else if (request.kind === "trace" && request.colors) {
    const id = request.ids[0] as string;
    const picture = asked.objects[id];
    edit =
      picture?.kind === "image"
        ? colorTracedEdit(
            asked,
            id,
            await pictureJobs({
              kind: "colors",
              picture,
              count: request.colors,
              speck: request.speck,
            }),
            text("inspector.tracedOf", { name: picture.name }),
          )
        : null;
  } else if (request.kind === "vectorize") {
    edit = await vectorizeStep(asked, request.ids[0] as string, request);
  } else if (request.kind === "layered") {
    await sheetsLoaded();
    edit = await layeredStep(asked, request.ids[0] as string, request);
  } else if (request.kind === "depth") {
    edit = await depthStep(asked, request);
  } else if (request.kind === "upscale") {
    edit = await upscaleStep(asked, request);
  } else if (request.kind === "ppi") {
    edit = await ppiStep(asked, request);
  } else if (request.kind === "inlay") {
    await sheetsLoaded();
    const made = inlayEdit(
      asked,
      request.ids,
      request.inlay,
      inlayNamesOf(locale),
      geometry,
    );
    edit = "refused" in made ? null : made;
  } else if (request.kind === "trace") {
    const id = request.ids[0] as string;
    const picture = asked.objects[id];
    const made =
      picture?.kind === "image"
        ? await pictureJobs(traceJob(picture, request.threshold, request.speck))
        : null;
    edit =
      made?.d && picture
        ? tracedEdit(
            asked,
            id,
            made.d,
            text("inspector.tracedOf", { name: picture.name }),
          )
        : null;
  } else {
    const picture = asked.objects[request.ids[0] as string];
    const src =
      request.raster && picture?.kind === "image"
        ? await pictureJobs({
            kind: "engrave",
            picture,
            raster: request.raster,
            lines: machineLines(asked),
            most: MAX_RASTER_PIXELS,
          })
        : null;
    edit = rasterEdit(asked, request.ids[0] as string, request.raster, src);
  }
  return edit ? { label: edit.label, operations: edit.operations } : null;
}

/** The names of a stamp and of what it makes, in the language. */
export function stampNames(): StampNames {
  return {
    group: text("stamp.name.group"),
    engraving: text("stamp.name.engraving"),
    outline: text("stamp.name.outline"),
    engraveLayer: text("process.engrave-vector"),
    cutLayer: text("process.cut"),
  };
}

export function wireAnswers(): void {
  // The geometry that the chat asks for: the page computes the step on the document
  // that the main process sends, as only the page has CanvasKit.
  // The document of a request comes as a patch on the last one that the page got, else
  // whole; where the page hasn't the one patched, it says so and gets it whole.
  window.app.onGeometry((carried) => {
    const { id, request } = carried;
    const asked = documents.carried(carried);
    if (!asked) {
      window.app.answerGeometry(id, MISSED_BASE);
      return;
    }
    void answered(
      answerOf(asked, request, () => window.app.geometryProgress(id)),
      (why) => ({ unavailable: failedHere(why, "make the step") }),
      (answer) => window.app.answerGeometry(id, answer),
    );
  });
  // The picture of the artboard that the export asks for, drawn by CanvasKit: its
  // pictures whole for an export, and at the size that it shows them, decoded off the
  // page first, for a preview of the chat. Its document comes as a patch on the last one
  // that the page got, else whole; where the page hasn't the one patched, it says so and
  // gets it whole.
  window.app.onPicture((carried) => {
    const { id, dpi, look, view } = carried;
    const asked = documents.carried(carried);
    if (!asked) {
      window.app.answerPicture(id, MISSED_BASE);
      return;
    }
    void exportPicture(asked, dpi, look, view).then(
      (answer) => window.app.answerPicture(id, answer),
      (why: unknown) => {
        // A trap of CanvasKit here starts the canvas again too.
        renewKit?.(why);
        window.app.answerPicture(
          id,
          `The window couldn't draw the picture: ${failureMessage(why)}`,
        );
      },
    );
  });
  // A WebP that came in, which the main process reads not, written again as the PNG or
  // the JPEG that it becomes, as Chromium reads it.
  window.app.onWebp(({ id, bytes, type }) => {
    void webpAs(bytes, type, picturePage).then((answer) =>
      window.app.answerWebp(id, answer),
    );
  });
  // The 3D pictures of render_3d, drawn with three.js as the 3D view draws the model, lit
  // with shadows; the code of the view comes as its chunk the first time.
  window.app.onModelStills(({ id, model, plans, width, height }) => {
    void import("../../model3d/index.ts")
      .then((viewer) =>
        viewer.renderStills(model, plans, {
          text,
          width,
          height,
          most: WINDOW_PIXELS,
          // Each picture on a face from the window's own drawing, as the 3D view takes it.
          pictureSource: (layer) => {
            const picture = current?.objects[layer.id];
            return picture?.kind === "image" ? picture.src : null;
          },
          progress: () => window.app.modelStillsProgress(id),
        }),
      )
      .then(
        (drawn) =>
          window.app.answerModelStills(id, {
            pictures: [...drawn.pictures],
            sheet: drawn.sheet,
          }),
        (error: unknown) =>
          window.app.answerModelStills(
            id,
            `the window couldn't draw the model: ${error instanceof Error ? error.message : String(error)}`,
          ),
      );
  });
  // The product pictures and animations of render_product, drawn with three.js in the
  // light of a studio, each frame one after another: the row of the tool in the chat and
  // the command of the 3D view say how far it is. The code comes as its chunk the first time.
  window.app.onModelProduct(({ id, ...asked }) => {
    const rows = () =>
      [...messages.querySelectorAll<HTMLElement>("li.tool:not([data-ok])")].at(
        -1,
      );
    const progress = (done: number, of: number) => {
      const line = text("chat.productProgress", { done, of });
      rows()?.setAttribute("data-progress", line);
      if (productWaiting) {
        productStatus.textContent = `${text("model3d.productMaking")} ${line}`;
      }
      if (of > 1) {
        productProgress(line);
      }
      window.app.modelProductProgress(id);
    };
    void import("../../product/index.ts")
      .then((viewer) =>
        viewer.renderProduct(asked, {
          text,
          most: WINDOW_PIXELS,
          // Each picture on a face from the window's own drawing, as the 3D view takes it.
          pictureSource: (layer) => {
            const picture = current?.objects[layer.id];
            return picture?.kind === "image" ? picture.src : null;
          },
          frame: (at, pixels) =>
            window.app.modelProductFrame(asked.ticket, at, pixels),
          progress,
        }),
      )
      .then(
        (drawn) =>
          window.app.answerModelProduct(id, {
            bytes: drawn.bytes,
            preview: drawn.preview,
          }),
        (error: unknown) =>
          window.app.answerModelProduct(
            id,
            `the window couldn't draw the product picture: ${error instanceof Error ? error.message : String(error)}`,
          ),
      );
  });
}
