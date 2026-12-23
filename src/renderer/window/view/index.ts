/**
 * The canvas: it draws the document, shows a preview of a sheet, moves its view, and
 * sends each step to the main process.
 */

import CanvasKitInit from "canvaskit";
import { bedOnPlate } from "../../../shared/document/bed.ts";
import type { Pixels } from "../../../shared/document/compare.ts";
import {
  bedPlate,
  canvasBed,
  type Document,
  type DrawObject,
} from "../../../shared/document/model.ts";
import { applyAll } from "../../../shared/document/operations.ts";
import { documentLook } from "../../../shared/document/own-look.ts";
import {
  greyBoard,
  materialLook,
  placedSize,
  scanUnder,
} from "../../../shared/document/pass-look.ts";
import {
  keptPassMask,
  maskShare,
  maskTint,
  passPixels,
} from "../../../shared/document/pass-mask.ts";
import { platesOf } from "../../../shared/document/plates.ts";
import { variantsOf } from "../../../shared/document/variants.ts";
import type { Zoom } from "../../../shared/window-view.ts";
import {
  DECODED_DRAW,
  DISTANCE_COLOR,
  type Drawn,
  type DrawPart,
  decodeOffPage,
  decodingPictures,
  drawDocument,
  drawFindingMark,
  drawGuides,
  drawHighlight,
  drawingRun,
  drawMarquee,
  drawMeasure,
  drawPoints,
  drawSelection,
  drawSnapMark,
  forgetKit,
  keepPicturesOf,
  LINE_PIXELS,
  pictureBytes,
  pictureFailed,
  picturesFor,
  RULER_GUIDE_COLOR,
} from "../../canvas/draw.ts";
import { gridSpacing, minorStrength } from "../../canvas/grid.ts";
import {
  heapBytes,
  isKitTrap,
  MOST_RENEWALS,
  RENEW_WAIT,
  showRenewed,
} from "../../canvas/kit-life.ts";
import {
  drawPassOverlay,
  drawPassStroke,
  forgetPassOverlay,
  type PassOverlay,
} from "../../canvas/pass-overlay.ts";
import { readingFast } from "../../canvas/path-commands.ts";
import {
  liftedRegion,
  objectsWithin,
  pictureRegions,
  type Redrawn,
  type Region,
  type RegionDrawing,
  redrawnObjects,
  redrawRegion,
  regionDrawings,
} from "../../canvas/redraw.ts";
import {
  drawScene,
  panelsDue,
  panelsWait,
  REST,
  type Scene,
  sameView,
} from "../../canvas/scene.ts";
import { fitBox, type Insets, type View, zoom } from "../../canvas/view.ts";
import {
  freeMiddle,
  percentOf,
  scaleOf,
  steppedZoom,
  zoomRange,
  zoomShown,
} from "../../canvas/zooming.ts";
import { framePace } from "../../document-stream.ts";
import { failureMessage, showFailure } from "../../failure.ts";
import { locale, text } from "../../language.ts";
import { layerSize } from "../../live-frame.ts";
import { layerTransform } from "../../live-view.ts";
import { canvasColors } from "../../page.ts";
import { activeOf, tintOf, toolOver } from "../../pass-stack.ts";
import { plateBox } from "../../plate-bar.ts";
import { fieldsSay, PreviewPace } from "../../preview-pace.ts";
import { refusedStep } from "../../refused-step.ts";
import { tabbedUnits } from "../../tools/groups.ts";
import { draggedGuides, rulerLines } from "../../tools/guides.ts";
import { marqueeRect } from "../../tools/marquee.ts";
import { changedObjects } from "../../tools/preview.ts";
import { boundsOf, stillThere } from "../../tools/select.ts";
import type { Box, Edit } from "../../tools/shapes.ts";
import { showQuickActions } from "../attachments/index.ts";
import { checked, showCheck } from "../check/index.ts";
import { showDeviceButton } from "../device-bar/index.ts";
import { canvas, note, panelPress } from "../elements/index.ts";
import { showInspector } from "../inspector/index.ts";
import {
  decoder,
  drawing,
  kit,
  kitFile,
  life,
  opening,
  parts,
  scenes,
  setRenewKit,
} from "../kit/index.ts";
import { markTree } from "../layers/index.ts";
import {
  frameOf,
  liveHoleNow,
  overlayOf,
  pointsOverlay,
  showDistanceTags,
  showMarks,
  syncPoints,
} from "../marks/index.ts";
import {
  passKey,
  passPicture,
  passTarget,
  passUiOf,
} from "../pass-pictures/index.ts";
import {
  distances,
  plateAsks,
  plateShown,
  plateShownCorner,
  platesSeen,
  setPlateAsks,
  setPlateShown,
  setPlatesSeen,
  setVariantsSeen,
  showBedToggles,
  showPlates,
  showVariantPicks,
  variantsSeen,
  wholeArea,
} from "../plates/index.ts";
import {
  accent,
  blurred,
  drawRulers,
  type Frame,
  lastFlush,
  setBlurred,
  setLastFlush,
  shownOnly,
  zoomField,
  zoomTypedIn,
} from "../rulers/index.ts";
import { showStartPage } from "../start-page/index.ts";
import {
  bedView,
  checkList,
  current,
  currentTab,
  dark,
  draggedStop,
  drawingSheets,
  findingSpot,
  gesture,
  gliding,
  gridSetting,
  gridShown,
  guideDrag,
  guides,
  liveLayer,
  liveOnCanvas,
  liveStatus,
  looking,
  materialView,
  measure,
  measuring,
  nearBox,
  nudgesSent,
  orderShown,
  outlineView,
  passStroke,
  passUi,
  pen,
  pendingText,
  pickHover,
  pictureOf,
  pictures,
  pictureTab,
  points,
  selection,
  setAutoView,
  setCurrent,
  setGliding,
  setInlayViewBefore,
  setLooking,
  setOrderShown,
  setSelection,
  setView,
  shownTab,
  sliderHold,
  snapMark,
  view,
} from "../state/index.ts";

let decodedSoon = false;

// The data of the pictures that came together, and whether each decoded; the next
// drawing draws anew where they lie, over the picture of the drawing.
export let decodedSrcs = new Set<string>();
export function setDecodedSrcs(value: typeof decodedSrcs): void {
  decodedSrcs = value;
}

let decodedWell = true;

let picturesCame: ReadonlySet<string> | null = null;

/** Draws the pictures that came decoded, those of a while together. */
function drawDecodedSoon(ms: number) {
  if (!decodedSoon) {
    decodedSoon = true;
    setTimeout(() => {
      decodedSoon = false;
      drawDecoded();
    }, ms);
  }
}

/** Draws the pictures that came decoded; those of a project that is still being drawn once it is. */
export function drawDecoded() {
  if (opening.drawing || decodedSrcs.size === 0) {
    return;
  }
  // During a drag, or where one decoded not, the whole is drawn anew.
  if (decodedWell && !gesture) {
    picturesCame = decodedSrcs;
    scenes.forgetOther();
  } else {
    scenes.forget();
  }
  decodedSrcs = new Set();
  decodedWell = true;
  liveRedraw();
}

// CanvasKit made anew where it trapped, the canvas drawn again; told once.
let renewing = false;

// The sheet whose preview the canvas shows, how it makes it, and the document it was
// last made from (see previewSheet).
let sheetPreview: (() => SheetMade | Promise<SheetMade>) | null = null;

let sheetPreviewRun = 0;

// When it is made anew: at the next frame, or once the keys rest where it takes long.
const previewPace = new PreviewPace(() => void showSheetPreview(), {
  frame: (run) => {
    const asked = requestAnimationFrame(run);
    return () => cancelAnimationFrame(asked);
  },
  rest: (run, ms) => {
    const asked = setTimeout(run, ms);
    return () => clearTimeout(asked);
  },
});

let sheetPreviewBase: Document | null = null;

/** Closes them as another drawing takes the place of theirs, without a step. */
export function closeDrawingSheets() {
  endSheetPreview(false);
  // The view that they bring back as they close was of that drawing too.
  setInlayViewBefore(undefined);
  setOrderShown(0);
  for (const sheet of drawingSheets) {
    if (sheet.open) {
      sheet.close();
    }
  }
}

/** What the canvas shows over that picture, made for a key of what it shows, and the one being made. */
let passShown: {
  readonly key: string;
  readonly id: string;
  readonly overlay: PassOverlay;
} | null = null;

let passMaking: string | null = null;

let liveLayerShown = "";

function seeVariants(shown: Document) {
  const variants = variantsOf(shown);
  const last = variants.at(-1);
  const seen = variantsSeen ?? variants.length;
  const [more, gone] = [
    variants.length > seen,
    variants.length === 0 && seen > 0,
  ];
  setVariantsSeen(variants.length);
  if (gone) {
    fitArtboard();
  } else if (more && last && last.name !== "A") {
    glide(fitBox(wholeArea(shown), canvas.width, canvas.height, insets()));
  }
}

/** When the drawing takes more plates than before, the view shows them all. */
function seePlates(shown: Document) {
  const plates = platesOf(shown);
  const seen = platesSeen ?? plates;
  setPlatesSeen(plates);
  if (plates > seen && !opening.settling) {
    fitArtboard();
  } else if (plates > seen && view) {
    // A project that was just opened shows whole from its first part on, rather than
    // drawn in the view of the drawing before and then once more in its own.
    setGliding(gliding + 1);
    setView(zoomedView(shown, view, "fit"));
  }
}

/** What else shows the plate chosen; the sheet of the devices, which stands on the canvas, sets it. */
let plateChosen = () => {};
/** Has something shown anew each time that another plate is chosen. */
export function onPlateChosen(show: () => void): void {
  plateChosen = show;
}

/**
 * Shows a plate, which xTool Studio then opens, and the view glides to it; or, from
 * its name over the canvas, makes it the plate shown where the view stays, so that a
 * second click of a double click finds the name where it was. A plate that the agent
 * showed, the main process knows already, and its tool moved the photo of the bed.
 */
export function showPlate(at: number, glideTo = true, byAgent = false) {
  if (!current) {
    return;
  }
  setPlateShown(Math.min(Math.max(at, 0), platesOf(current) - 1));
  setPlateAsks(plateAsks + 1);
  if (!byAgent) {
    void window.app.plate(plateShown);
  }
  // The photo of the bed or the scan, with what was found on it, follows the plate
  // chosen, as the material for it lies in the laser; the live picture does by itself.
  if (!byAgent && current.bed && bedPlate(current) !== plateShown) {
    void commit({
      label: `Move the bed photo to plate ${plateShown + 1}`,
      operations: [
        { type: "set-bed", bed: bedOnPlate(current.bed, plateShown) },
      ],
    }).then(plateChosen);
  }
  plateChosen();
  if (glideTo) {
    glide(
      fitBox(
        plateBox(current, plateShown),
        canvas.width,
        canvas.height,
        insets(),
      ),
    );
  }
  repaint();
}

// A plate that the agent shows, as the user's click on it does: the view glides to it,
// so that the user watches where the agent works. One that the drawing doesn't take
// yet waits for the step that adds it.
export let plateComing: number | null = null;
export function setPlateComing(value: number | null): void {
  plateComing = value;
}

/** The plate that the agent showed before the step that adds it came, once it came. */
function showPlateComing(shown: Document) {
  if (plateComing !== null && plateComing < platesOf(shown)) {
    const at = plateComing;
    plateComing = null;
    showPlate(at, true, true);
  }
}

/** The parts of the canvas that the title bar, the tools and the sidebar cover, in pixels of the canvas. */
export function insets(): Insets {
  const ratio = window.devicePixelRatio;
  const edge = (
    selector: string,
    side: "top" | "bottom" | "right" | "left",
  ) => {
    const element = document.querySelector<HTMLElement>(selector);
    if (!element || element.getClientRects().length === 0) {
      return 0;
    }
    const box = element.getBoundingClientRect();
    return side === "left"
      ? innerWidth - box.left
      : side === "top"
        ? innerHeight - box.top
        : side === "right"
          ? box.right
          : box.bottom;
  };
  return {
    top: edge("#ruler-x", "bottom") * ratio,
    left: edge("#tools", "right") * ratio,
    right:
      Math.max(edge("#sidebar", "left"), edge("#device-test", "left")) * ratio,
    // The bar at the foot floats over the canvas: plates in rows reach down to it.
    bottom: edge("#statusbar", "top") * ratio,
  };
}

/** Draws a document, the current one or a preview of a step, and marks the canvas. */
export function draw(shown: Document, frame: Frame = "whole") {
  const ratio = window.devicePixelRatio;
  // One surface for every drawing at this size, as surface.ts keeps it.
  const surface = drawing.surface(
    canvas,
    Math.round(canvas.clientWidth * ratio),
    Math.round(canvas.clientHeight * ratio),
  );
  canvas.dataset.renderer = drawing.renderer;
  const viewNow =
    view ?? fitBox(wholeArea(shown), canvas.width, canvas.height, insets());
  if (!view) {
    setView(viewNow);
    setAutoView(viewNow);
  }
  // The grid follows the zoom in pixels of the screen, not of the canvas.
  const spacing = gridSpacing(gridSetting, viewNow.scale / ratio);
  const colors = canvasColors(dark.matches);
  const plates = Math.max(platesOf(shown), looking ? orderShown : 1);
  // The frame of the live video under the canvas, which the drawing leaves clear; its
  // layer moves with the view, and a picture of the video draws nothing here.
  const hole = liveHoleNow();
  placeLiveLayer(viewNow, ratio);
  // What a picture of the drawing shows, which a moving view takes only for the same.
  const shows = [
    shown,
    colors,
    gridShown,
    gridSetting,
    outlineView,
    materialView,
    bedView.photo,
    bedView.found,
    plates,
    hole,
  ];
  // The picture of the last drawing, where it shows the same: scaled for a moving view,
  // as it was where only what lies over it changes, such as the selection; not where
  // pictures came decoded since, which are drawn anew over it where they lie.
  const came = picturesCame;
  picturesCame = null;
  const scene =
    came || frame === "part"
      ? null
      : scenes.usable(surface, shows, frame === "view" ? null : viewNow);
  /** Puts a picture of a drawing onto the canvas, where the viewNow shows it now. */
  const putPicture = (picture: Pick<Scene, "image" | "view">) =>
    drawScene(
      kit,
      surface.getCanvas(),
      picture,
      viewNow as View,
      colors.background,
      hole,
      drawing.renderer === "software",
    );
  const drawingOf = (document: Document, part: DrawPart | null = null) =>
    [
      kit,
      surface.getCanvas(),
      document,
      viewNow as View,
      colors,
      gridShown && !materialView
        ? {
            spacing,
            strength: minorStrength(spacing, (viewNow as View).scale / ratio),
          }
        : null,
      outlineView,
      materialView ? documentLook(document) : null,
      bedView,
      plates,
      part,
      hole,
      // No line thinner than 1.5 pixels of the screen, as the phone draws them.
      LINE_PIXELS * ratio,
      part && !("skip" in part) ? null : shownOnly(document, viewNow as View),
    ] as const;
  const drawOf = (document: Document, part: DrawPart | null = null) =>
    drawDocument(...drawingOf(document, part));
  // A frame of a drag of a slow drawing: the objects it moves over the picture of the
  // others, which the first frame takes.
  const moved =
    !scene && gesture && current && scenes.slow()
      ? changedObjects(current, shown)
      : null;
  // A frame of a step of a slow drawing, such as a move of an object, a nudge or an
  // agent's: the picture of the drawing before it, and the part of the canvas that it
  // changes; or of the drawing, and the parts where pictures came decoded.
  const before =
    !scene && !moved && frame !== "view" && frame !== "part"
      ? came
        ? scenes.shown(surface, shows, viewNow)
        : scenes.before(surface, shows, viewNow)
      : null;
  let anew: { drawings: RegionDrawing[]; step?: Redrawn } | null = null;
  if (before && came) {
    const regions = pictureRegions(
      shown,
      came,
      viewNow,
      nearBox,
      LINE_PIXELS * ratio,
      canvas.width,
      canvas.height,
    );
    anew = regions && {
      drawings: regionDrawings(
        shown,
        regions,
        viewNow,
        nearBox,
        LINE_PIXELS * ratio,
      ),
    };
  } else if (before) {
    const step = redrawRegion(
      before.shows[0] as Document,
      shown,
      viewNow,
      nearBox,
      LINE_PIXELS * ratio,
      canvas.width,
      canvas.height,
      pictureFailed,
      before.drawn,
      materialView ? documentLook(shown) : null,
    );
    anew = step && { drawings: [], step };
  }
  const stepped = before && anew ? ([before, anew] as const) : null;
  let drawn: Drawn;
  if (scene) {
    putPicture(scene);
    drawn = scene.drawn;
  } else if (moved && current) {
    const rest = [...shows.slice(1), current, viewNow, [...moved].join(" ")];
    let under = scenes.under(surface, rest);
    // The first frame: the picture of the drawing as the drag began, drawn anew where
    // the objects that it moves lay, without them; or all but them, drawn anew.
    const start = under
      ? null
      : scenes.shown(surface, [current, ...shows.slice(1)], viewNow);
    const lifting =
      start &&
      liftedRegion(
        current,
        moved,
        viewNow,
        nearBox,
        LINE_PIXELS * ratio,
        canvas.width,
        canvas.height,
      );
    // The others count as in the drawing as it began, less what the moved ones count.
    const others = { objects: 0, skipped: 0 };
    if (under) {
      putPicture(under);
    } else if (start && lifting) {
      putPicture(start);
      surface.getCanvas().save();
      surface
        .getCanvas()
        .clipRect(
          kit.XYWHRect(lifting.x, lifting.y, lifting.width, lifting.height),
          kit.ClipOp.Intersect,
          false,
        );
      const within = objectsWithin(
        current,
        lifting,
        viewNow,
        nearBox,
        LINE_PIXELS * ratio,
      );
      for (const id of moved) {
        within.delete(id);
      }
      drawOf(current, { redraw: within });
      surface.getCanvas().restore();
      under = scenes.drewUnder(surface, viewNow, others, rest);
    } else {
      under = scenes.drewUnder(
        surface,
        viewNow,
        drawOf(shown, { skip: moved }),
        rest,
      );
    }
    const over = drawOf(shown, { only: moved });
    if (start && lifting) {
      others.objects = start.drawn.objects - over.objects;
      others.skipped = start.drawn.skipped - over.skipped;
    }
    drawn = {
      objects: under.drawn.objects + over.objects,
      skipped: under.drawn.skipped + over.skipped,
    };
  } else if (stepped) {
    // A step that changed a few objects of a slow drawing: the picture of the drawing
    // before it, and anew only where they were and are; or where pictures came.
    const [before, { drawings, step }] = stepped;
    putPicture(before);
    drawn = before.drawn;
    const drawAnew = (
      region: Region,
      document: Document,
      redraw: ReadonlySet<string>,
    ) => {
      surface.getCanvas().save();
      surface
        .getCanvas()
        .clipRect(
          kit.XYWHRect(region.x, region.y, region.width, region.height),
          kit.ClipOp.Intersect,
          false,
        );
      const redrawn = drawOf(document, { redraw });
      surface.getCanvas().restore();
      return redrawn;
    };
    const enough = opening.part();
    for (const [at, { region, document, redraw }] of drawings.entries()) {
      // Where they take long, as all pictures of a large drawing that came at once, the
      // others come with the next frame.
      if (at > 0 && enough()) {
        for (const id of drawings
          .slice(at)
          .flatMap((each) => [...each.redraw])) {
          const object = shown.objects[id];
          if (object?.kind === "image" && came?.has(object.src)) {
            decodedSrcs.add(object.src);
          }
        }
        drawDecodedSoon(0);
        break;
      }
      drawAnew(region, document, redraw);
    }
    if (step) {
      const within = redrawnObjects(
        shown,
        step,
        viewNow,
        nearBox,
        LINE_PIXELS * ratio,
        () => shownOnly(shown, viewNow as View) !== null,
      );
      // It counts each object as the drawing before did, but those it counts anew.
      drawn = within.counted(drawn, drawAnew(step, shown, within.redraw));
    }
    scenes.redrew(surface, shows, drawn);
  } else if (opening.drawing && !gesture && !looking) {
    // A project that was just opened: as much of it as a frame may take, over what the
    // frames before drew.
    const part = parts.next(
      scenes,
      surface,
      viewNow,
      shows,
      () => drawingRun(...drawingOf(shown)),
      () => opening.part(),
      (image) => putPicture({ image, view: viewNow as View }),
      shownTab,
      lastFlush,
    );
    if (part.over) {
      // Begun anew for another view or after a step: what showed stays until it is back.
      putPicture(part.over);
    }
    if (part.done) {
      opening.drew();
    }
    drawn = part.drawn;
  } else {
    const started = performance.now();
    drawn = drawOf(shown);
    // Before the guides and the selection come over it, the picture of a slow drawing,
    // of this tab.
    scenes.drew(
      surface,
      viewNow,
      drawn,
      shows,
      performance.now() - started + lastFlush,
      shownTab,
    );
  }
  setBlurred(scene !== null && !sameView(scene.view, viewNow));
  canvas.toggleAttribute("data-coming", opening.settling);
  // Which picture the canvas shows: of the last drawing, scaled or as it was; of all
  // but what a drag moves, under it; of the drawing before a step, drawn anew where
  // the step changed it; or none, drawn anew.
  const picture = scene ? "kept" : moved ? "under" : stepped ? "stepped" : "";
  canvas.dataset.picture = blurred ? "scaled" : picture;
  canvas.dataset.look = materialView ? documentLook(shown).material : "";
  canvas.dataset.outline = String(outlineView);
  // How many pictures are still on their way from the worker that decodes them, and
  // the MB that the decoded ones and all of CanvasKit's memory take.
  canvas.dataset.decoding = String(decodingPictures());
  canvas.dataset.pictureMb = String(Math.round(pictureBytes() / 2 ** 20));
  canvas.dataset.heapMb = String(Math.round(heapBytes(kit) / 2 ** 20));
  drawRulers(viewNow);
  // The guides of the rulers, with the one being dragged where it is.
  const rulerGuides = guideDrag
    ? draggedGuides(shown.guides ?? [], guideDrag)
    : (shown.guides ?? []);
  drawGuides(
    kit,
    surface.getCanvas(),
    rulerLines(rulerGuides, viewNow, canvas.width, canvas.height),
    viewNow,
    ratio,
    RULER_GUIDE_COLOR,
  );
  canvas.dataset.guides = String(shown.guides?.length ?? 0);
  const zoomNow = zoomShown(percentOf(viewNow.scale, ratio), locale);
  if (!zoomTypedIn && zoomField.value !== zoomNow) {
    zoomField.value = zoomNow;
  }
  // The mask of the pass being edited, or the prints on the material, over the picture.
  drawPasses(shown, surface.getCanvas(), viewNow);
  const selected = stillThere(shown, selection);
  const boxes = selected.flatMap((id) => {
    const box = boundsOf(shown.objects[id] as DrawObject, measure);
    return box ? [box] : [];
  });
  drawSelection(
    kit,
    surface.getCanvas(),
    boxes,
    viewNow,
    accent,
    ratio,
    canvas.dataset.activeTool === "select" && !points ? frameOf(boxes) : null,
  );
  if (guides.length > 0) {
    drawGuides(kit, surface.getCanvas(), guides, viewNow, ratio);
  }
  if (distances.length > 0) {
    drawGuides(
      kit,
      surface.getCanvas(),
      distances,
      viewNow,
      ratio,
      DISTANCE_COLOR,
    );
  }
  showDistanceTags(viewNow);
  showVariantPicks(viewNow, shown);
  if (frame !== "part") {
    showPlates(viewNow, shown);
  }
  if (snapMark) {
    drawSnapMark(kit, surface.getCanvas(), snapMark, viewNow, ratio);
  }
  if (findingSpot && !checkList.hidden) {
    drawFindingMark(kit, surface.getCanvas(), findingSpot, viewNow, ratio);
  }
  const hovered = pickHover ? shown.objects[pickHover] : undefined;
  if (hovered) {
    drawHighlight(kit, surface.getCanvas(), hovered, viewNow, accent, ratio);
  }
  canvas.dataset.snapped = snapMark ? snapMark.join(",") : "";
  // The place of a finding that the ring marks, for the walks of the tests.
  canvas.dataset.finding =
    findingSpot && !checkList.hidden ? findingSpot.join(",") : "";
  if (gesture?.kind === "marquee" || gesture?.kind === "crop") {
    drawMarquee(
      kit,
      surface.getCanvas(),
      marqueeRect(gesture.from, gesture.to),
      viewNow,
      accent,
      ratio,
    );
  }
  if (measuring && canvas.dataset.activeTool === "measure") {
    drawMeasure(
      kit,
      surface.getCanvas(),
      measuring.from,
      measuring.to,
      viewNow,
      accent,
      ratio,
    );
  }
  const overlay = overlayOf();
  if (overlay) {
    drawPoints(kit, surface.getCanvas(), overlay, viewNow, accent, ratio);
  }
  showMarks(ratio);
  canvas.dataset.selected = selected.join(" ");
  // Where the artboard is, in pixels of the page: a mm, and where its origin lies.
  if (viewNow) {
    canvas.dataset.view = [viewNow.scale, viewNow.offsetX, viewNow.offsetY]
      .map((value) => value / ratio)
      .join(",");
  }
  if (frame === "whole") {
    markTree(selected);
    showBedToggles(shown);
  }
  // The points being edited: how many, and where the first is in pixels of the page.
  const editing = pointsOverlay();
  if (editing && viewNow) {
    const [x, y] = editing.anchors[0]?.at ?? [0, 0];
    canvas.dataset.points = String(editing.anchors.length);
    canvas.dataset.firstPoint = `${(x * viewNow.scale + viewNow.offsetX) / ratio},${(y * viewNow.scale + viewNow.offsetY) / ratio}`;
  } else {
    delete canvas.dataset.points;
    delete canvas.dataset.firstPoint;
  }
  // While a marker of a gradient moves, its bar stays as it is under the pointer.
  // The inspector stays while a marker of a gradient or the slider of a bend or of an
  // adjustment moves, and while the view alone moves, which changes nothing it shows.
  if (frame === "whole" && !(draggedStop || sliderHold.held)) {
    showPanels(shown, selected);
  }
  const flushed = performance.now();
  surface.flush();
  setLastFlush(scene || moved ? lastFlush : performance.now() - flushed);
  canvas.dataset.objects = String(drawn.objects);
  canvas.dataset.skipped = String(drawn.skipped);
  return drawn;
}

/** When the panels beside the canvas followed last, and how long that took, in ms. */
let panelsAt = 0;

let panelsTook = 0;

/** The panels of a frame of a drag that they skipped, which follow a moment later. */
let panelsLater: ReturnType<typeof setTimeout> | undefined;

/**
 * Shows the inspector, the quick actions and the start page for a drawing. While a drag
 * goes on, panels that take long follow it a few times a second, and the frame they
 * skipped a moment later, so that the canvas keeps up with the pointer.
 */
function showPanels(shown: Document, selected: readonly string[]) {
  const now = performance.now();
  clearTimeout(panelsLater);
  // A project that is still coming shows in them once it is there, but what the user
  // selects of it shows at once.
  if (opening.settling && selected.length === 0) {
    showStartPage(shown);
    return;
  }
  if (panelPress.holds("inspector", () => showPanels(shown, selected))) {
    return;
  }
  // The pen between two points, a guide and the edge of the sidebar drag as well.
  const dragging =
    gesture ||
    pen.draft ||
    guideDrag ||
    document.body.classList.contains("resizing-sidebar");
  if (dragging && !panelsDue(now, panelsAt, panelsTook)) {
    panelsLater = setTimeout(
      () => showPanels(shown, selected),
      panelsWait(now, panelsAt, panelsTook),
    );
    return;
  }
  showInspector(shown, selected);
  showQuickActions(shown, selected);
  showStartPage(shown);
  panelsAt = now;
  panelsTook = performance.now() - now;
}

/** Whether a tab closed since the canvas drew, whose pictures it then frees. */
export let tabClosed = false;
export function setTabClosed(value: typeof tabClosed): void {
  tabClosed = value;
}

export function paint(shown: Document) {
  setCurrent(shown);
  if (tabClosed) {
    tabClosed = false;
    keepPicturesOf(shown);
  }
  picturesFor(shownTab);
  seeVariants(shown);
  seePlates(shown);
  showPlateComing(shown);
  if (!opening.settling) {
    showDeviceButton();
  }
  if (pendingText && shown.objects[pendingText]) {
    setSelection([pendingText]);
  }
  setSelection(stillThere(shown, selection));
  syncPoints(shown);
  if (shown !== checked && !opening.settling) {
    showCheck(shown);
  }
  // A document changed under an open sheet, by an agent or by undo: its preview anew.
  if (sheetPreview && shown !== sheetPreviewBase) {
    previewPace.ask();
  }
  const drawn = draw(looking ?? shown);
  // The picture of the tab, while WebGL still holds the drawing, which it clears once shown.
  if (pictureTab !== null && !opening.drawing) {
    pictures.keep(pictureTab, pictureOf(), drawn.objects);
  }
  return drawn;
}

/**
 * Commits a step by hand; a step that the document refuses leaves it as it was, and the
 * window says why. Whether the document took it.
 */
export async function commit(edit: Edit | null): Promise<boolean> {
  if (!edit || edit.operations.length === 0) {
    return false;
  }
  // Another step than a nudge takes the drawing as it is.
  nudgesSent.forget();
  const refused = await window.app.edit(
    edit.label,
    edit.operations,
    edit.joins,
    currentTab,
  );
  if (refused) {
    console.warn(`The document refused "${edit.label}":`, refused);
    note(text(refusedStep(refused)));
    repaint();
  }
  return !refused;
}

/** Puts the layer of the live video where the view shows its frame, by its transform alone. */
function placeLiveLayer(shown: View, ratio: number) {
  const place = liveOnCanvas ? liveStatus.place : null;
  liveLayer.hidden = !place;
  if (!place) {
    return;
  }
  const size = layerSize(place);
  const transform = layerTransform(place, shown, ratio, plateShownCorner());
  const style = `${size.width} ${size.height} ${transform}`;
  if (style !== liveLayerShown) {
    liveLayerShown = style;
    liveLayer.style.width = `${size.width}px`;
    liveLayer.style.height = `${size.height}px`;
    liveLayer.style.transform = transform;
  }
}

/** Draws the canvas alone anew, as where the frame of the live video opens or closes. */
export function liveRedraw() {
  const shown = looking ?? current;
  if (shown) {
    draw(shown, "sharp");
  }
}

export function repaint(next?: View) {
  if (current) {
    if (next) {
      // A view set by hand ends a glide.
      setGliding(gliding + 1);
    }
    setView(next ?? view);
    paint(current);
  }
}

/** The wait until the canvas draws sharp what a moving view showed as a picture. */
let rest: ReturnType<typeof setTimeout> | undefined;

/**
 * Draws a frame of a view that moves, as a zoom, a pan or a glide does: the canvas
 * alone, a large document as the picture of its last drawing, which the canvas draws
 * sharp again once the view rests a moment.
 */
export function viewFrame() {
  const shown = looking ?? current;
  if (!shown) {
    return;
  }
  draw(shown, "view");
  clearTimeout(rest);
  if (blurred) {
    rest = setTimeout(() => {
      const still = looking ?? current;
      if (blurred && still) {
        draw(still, "sharp");
      }
    }, REST);
  }
}

/** Moves the view by hand, as the wheel or the hand does, which ends a glide. */
export function moveView(next: View) {
  if (current) {
    setGliding(gliding + 1);
    setView(next);
    viewFrame();
  }
}

/**
 * Moves the view to another in a quarter of a second, zooming evenly, as the zoom
 * buttons and fitting the artboard or the selection do; at once where the system asks
 * for less motion.
 */
export function glide(target: View) {
  const from = view;
  if (
    !(from && current) ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    repaint(target);
    return;
  }
  setGliding(gliding + 1);
  const mine = gliding;
  const start = performance.now();
  const step = (now: number) => {
    if (mine !== gliding || !current) {
      return;
    }
    const t = Math.min(1, (now - start) / 260);
    const eased = 1 - (1 - t) ** 3;
    setView({
      scale: from.scale * (target.scale / from.scale) ** eased,
      offsetX: from.offsetX + (target.offsetX - from.offsetX) * eased,
      offsetY: from.offsetY + (target.offsetY - from.offsetY) * eased,
    });
    // The frames on the way show the canvas alone; the last draws all anew, sharp.
    if (t < 1) {
      viewFrame();
      requestAnimationFrame(step);
    } else {
      clearTimeout(rest);
      paint(current);
    }
  };
  requestAnimationFrame(step);
}

/** The highlight of the tab chosen in the sidebar, which slides to it; made at the first. */
export function placeIndicator() {
  const segmented = document.querySelector(".segmented") as HTMLElement;
  let indicator = segmented.querySelector<HTMLElement>(".segmented-indicator");
  if (!indicator) {
    indicator = document.createElement("span");
    indicator.className = "segmented-indicator";
    indicator.setAttribute("aria-hidden", "true");
    segmented.prepend(indicator);
    new ResizeObserver(placeIndicator).observe(segmented);
  }
  const chosen = segmented.querySelector<HTMLElement>('[aria-selected="true"]');
  if (chosen) {
    indicator.style.width = `${chosen.offsetWidth}px`;
    indicator.style.translate = `${chosen.offsetLeft}px 0`;
  }
}

// What Tab selected on the canvas, for a screen reader: its name, and where it is.
export const canvasStatus = document.querySelector(
  "#canvas-status",
) as HTMLElement;

export function sayTabbed(shown: Document, ids: readonly string[]) {
  const units = tabbedUnits(shown);
  const at = units.findIndex((unit) => unit.includes(ids[0] as string));
  const group = shown.objects[ids[0] as string]?.group;
  const name =
    (ids.length > 1 && group ? shown.groups?.[group]?.name : undefined) ??
    shown.objects[ids[0] as string]?.name ??
    "";
  canvasStatus.textContent = text("canvas.tabbed", {
    name,
    at: at + 1,
    of: units.length,
  });
}

/**
 * The view that a zoom of the title bar, the menu View or the agent goes to from the
 * view `from`: the whole drawing, the real size, the next level nearer or farther
 * about the middle of the canvas in sight, or the box of the selection, which is the
 * whole drawing when nothing is selected.
 */
export function zoomedView(shown: Document, from: View, how: Zoom): View {
  const ratio = window.devicePixelRatio;
  const { least, most } = zoomRange(ratio);
  const fitted = (box: Box) =>
    fitBox(box, canvas.width, canvas.height, insets());
  switch (how) {
    case "actual":
      return zoomedTo(from, 100);
    case "in":
    case "out":
      return zoomedTo(
        from,
        steppedZoom(percentOf(from.scale, ratio), how, least, most),
      );
    case "selection": {
      const box = frameOf(
        stillThere(shown, selection).flatMap((id) => {
          const each = boundsOf(shown.objects[id] as DrawObject, measure);
          return each ? [each] : [];
        }),
      );
      return fitted(box ?? wholeArea(shown));
    }
    case "fit":
      return fitted(wholeArea(shown));
  }
}

/** The view `from` zoomed to a percent of the real size about the middle of the canvas in sight. */
export function zoomedTo(from: View, percent: number): View {
  return zoom(
    from,
    scaleOf(percent, window.devicePixelRatio) / from.scale,
    ...freeMiddle(canvas.width, canvas.height, insets()),
  );
}

/**
 * Fits the artboard into the view, with the plates or the variants beside it, and the
 * photo of the bed where the canvas shows it.
 */
export function fitArtboard() {
  if (current && view) {
    glide(zoomedView(current, view, "fit"));
  } else if (current) {
    glide(fitBox(wholeArea(current), canvas.width, canvas.height, insets()));
  }
}

/** Zooms to the box of the selection; to the artboard when nothing is selected. */
export function zoomToSelection() {
  if (current && view) {
    glide(zoomedView(current, view, "selection"));
  }
}

// The live preview of a sheet that makes something: what its numbers make, drawn on
// the canvas beside the sheet while it is open and as the numbers change; nothing is a
// step until its button. A refusal shows nothing, and says why only on the button.
type SheetMade = Edit | string | null;

/** Makes the sheet preview what `made` makes; the returned function shows it now. */
export function previewSheet(
  sheet: HTMLDialogElement,
  form: HTMLFormElement,
  made: () => SheetMade | Promise<SheetMade>,
): () => void {
  sheet.classList.add("previews");
  drawingSheets.add(sheet);
  // What the fields said as the preview was asked for last.
  let said = "";
  const says = () => fieldsSay(form.elements as Iterable<HTMLInputElement>);
  const show = () => {
    if (!sheet.open) {
      return;
    }
    sheetPreview = made;
    said = says();
    previewPace.ask();
  };
  form.addEventListener("input", show);
  // Leaving a field says again what its last key said, for which the preview is made.
  form.addEventListener("change", () => {
    if (says() !== said) {
      show();
    }
  });
  sheet.addEventListener("close", () => {
    if (sheetPreview === made) {
      endSheetPreview();
    }
  });
  return show;
}

async function showSheetPreview() {
  const run = ++sheetPreviewRun;
  const make = sheetPreview;
  const base = current;
  if (!(make && base)) {
    return;
  }
  sheetPreviewBase = base;
  const started = performance.now();
  let shown: Document | null = null;
  try {
    const made = await make();
    shown =
      made && typeof made === "object"
        ? applyAll(base, made.operations).document
        : null;
  } catch {
    // What can't be made shows nothing; the button says why.
  }
  if (run !== sheetPreviewRun || make !== sheetPreview || base !== current) {
    return;
  }
  setLooking(shown);
  draw(looking ?? base);
  canvas.dataset.previewing = String(looking !== null);
  previewPace.took(performance.now() - started);
}

/** Ends the preview; the canvas shows the document again, unless a step comes at once. */
export function endSheetPreview(repaintNow = true) {
  sheetPreview = null;
  sheetPreviewBase = null;
  sheetPreviewRun += 1;
  previewPace.end();
  delete canvas.dataset.previewing;
  if (looking) {
    setLooking(null);
    if (repaintNow) {
      repaint();
    }
  }
}

/** Draws what the canvas shows over the picture selected, made first where it changed. */
function drawPasses(
  shown: Document,
  surface: ReturnType<ReturnType<typeof drawing.surface>["getCanvas"]>,
  shownView: View,
) {
  const picture = passTarget(shown);
  canvas.dataset.passes = picture?.passes ? (passUi.look ?? "mask") : "";
  canvas.dataset.passTool = toolOver(passUi, passUiOf, picture) ?? "";
  if (!picture?.passes) {
    return;
  }
  const key = passKey(shown, picture);
  if (passShown?.key !== key && passMaking !== key) {
    passMaking = key;
    void makePassOverlay(shown, picture, key);
  }
  if (passShown?.id === picture.id) {
    drawPassOverlay(kit, surface, passShown.overlay, shownView);
  }
  // The stroke that the brush draws now, which the mask takes once it is let go.
  const pass = picture.passes.passes[activeOf(picture.passes, passUi)];
  if (passStroke?.id === picture.id && pass) {
    drawPassStroke(
      kit,
      surface,
      {
        transform: picture.transform,
        width: picture.width,
        height: picture.height,
        points: passStroke.points,
        brush: passUi.brush,
        tint: passUi.tool === "brush" ? tintOf(pass) : null,
      },
      shownView,
    );
  }
}

/** Makes what the canvas shows over a picture: the tint of the mask of the pass being edited, or the prints on the material. */
async function makePassOverlay(
  shown: Document,
  picture: DrawObject & { kind: "image" },
  key: string,
) {
  const passes = picture.passes;
  const small = await passPicture(picture.src);
  if (!passes || !small || passMaking !== key) {
    return;
  }
  const size = placedSize(picture);
  let pixels: Pixels;
  // How much of the picture the mask shown covers, in %, for a test to read.
  let share = "";
  if (passUi.look) {
    const photo = canvasBed(shown)?.photo;
    const scan = photo ? await passPicture(photo.src, 2048) : null;
    if (passMaking !== key) {
      return;
    }
    const material =
      scan && photo
        ? scanUnder(
            scan,
            {
              x: photo.x,
              y: photo.y,
              width: photo.width,
              height: photo.height,
            },
            picture,
            false,
            small.width,
            small.height,
          )
        : greyBoard(small.width, small.height);
    pixels = materialLook(
      material,
      passes.passes
        .filter((pass) => !pass.hidden)
        .map((pass) => ({
          ink: pass.ink,
          finish: pass.finish,
          pixels: passPixels(
            small,
            keptPassMask(small, size, pass.mask),
            pass.ink,
            passes.mirror === true,
          ),
        })),
      passUi.look === "white",
    );
  } else {
    const pass = passes.passes[activeOf(passes, passUi)];
    if (!pass) {
      return;
    }
    const mask = keptPassMask(small, size, pass.mask);
    pixels = maskTint(mask, small.width, small.height, tintOf(pass), 120);
    share = String(Math.round(maskShare(mask) * 1000) / 10);
  }
  passShown = {
    key,
    id: picture.id,
    overlay: {
      transform: picture.transform,
      width: picture.width,
      height: picture.height,
      pixels,
    },
  };
  passMaking = null;
  canvas.dataset.passShare = share;
  repaint();
}

export function wireView(): void {
  decodeOffPage({
    // Of a project just opened, each in a task of its own once its first part shows, as
    // sending the pictures to the worker takes as long as drawing a part.
    decode: async (src, width, height) => {
      if (opening.drawing) {
        await new Promise<void>((resolve) =>
          framePace().frame(() => setTimeout(resolve)),
        );
      }
      return decoder.decode(src, width, height);
    },
    decoded: (src, fine) => {
      decodedSrcs.add(src);
      decodedWell &&= fine;
      drawDecodedSoon(DECODED_DRAW);
    },
  });
  setRenewKit((reason) => {
    if (!isKitTrap(reason)) {
      return false;
    }
    if (renewing) {
      return true;
    }
    if (life.renewals >= MOST_RENEWALS) {
      return false;
    }
    renewing = true;
    // While it starts again, marked for the end-to-end test; where it doesn't within a
    // while, the window says that the canvas failed rather than staying dead in silence.
    document.body.dataset.canvasRenewing = String(life.renewals + 1);
    let late: ReturnType<typeof setTimeout> | undefined = setTimeout(() => {
      late = undefined;
      showFailure(
        document,
        new Error(
          `CanvasKit didn't start again within ${RENEW_WAIT / 1000} s after: ${failureMessage(reason)}`,
        ),
        locale,
      );
    }, RENEW_WAIT);
    void CanvasKitInit({ locateFile: kitFile })
      .then((fresh) => {
        if (late === undefined) {
          // Too late: the window said that it failed.
          return;
        }
        life.renew(readingFast(fresh));
        // What the drawings kept went with the CanvasKit before.
        forgetKit(kit);
        forgetPassOverlay();
        scenes.drop();
        parts.forget();
        drawing.renewed();
        showRenewed(document, text("canvas.renewed"), life.renewals);
        repaint();
      })
      .catch((why: unknown) => showFailure(document, why, locale))
      .finally(() => {
        clearTimeout(late);
        renewing = false;
        delete document.body.dataset.canvasRenewing;
      });
    return true;
  });
  // The system may take the context of WebGL away, such as when its GPU resets, and
  // may never give it back: the canvas draws on in software at once.
  canvas.addEventListener("webglcontextlost", () => {
    scenes.forget();
    drawing.lost();
    repaint();
  });
}
