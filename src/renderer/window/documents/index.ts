/**
 * The document as the main process sends it, step by step, and how the window changes to
 * another tab.
 */

import { seedBoxes } from "../../../shared/document/check.ts";
import { isCrystal } from "../../../shared/document/crystal.ts";
import type { Document } from "../../../shared/document/model.ts";
import { takeAhead } from "../../../shared/document/plates.ts";
import { measuredAhead, pricedAhead } from "../../../shared/document/price.ts";
import { receivedLook } from "../../../shared/nest-look.ts";
import { fitBox, fitsAnew, type View } from "../../canvas/view.ts";
import {
  DocumentStream,
  framePace,
  typesInField,
} from "../../document-stream.ts";
import { AHEAD } from "../../opening.ts";
import { typesText } from "../../page.ts";
import { canvas, inspector, laserSheet } from "../elements/index.ts";
import { importCard } from "../imported/index.ts";
import { opening, parts, scenes } from "../kit/index.ts";
import { showLayers } from "../layers/index.ts";
import { cancelGesture, endGuideDrag } from "../marks/index.ts";
import {
  setMosaicGrowing,
  setSheetAfterMosaic,
  showNestLook,
} from "../nesting/index.ts";
import { showFeatures, showHistory } from "../panels/index.ts";
import { endPick } from "../picking/index.ts";
import {
  plateAsks,
  plateShown,
  setPlateAsks,
  setPlateShown,
  setPlatesSeen,
  setVariantsSeen,
  wholeArea,
} from "../plates/index.ts";
import { blurred } from "../rulers/index.ts";
import {
  autoView,
  checkButton,
  current,
  filesComing,
  gesture,
  gliding,
  looking,
  measuredBox,
  nudgesSent,
  pen,
  pictureOf,
  pictures,
  putCropping,
  selection,
  setAutoView,
  setConstraintProblem,
  setCurrent,
  setCurrentTab,
  setGliding,
  setLooking,
  setMeasuring,
  setPictureTab,
  setPoints,
  setRelating,
  setSelection,
  setShownRevision,
  setShownTab,
  setView,
  showMeasured,
  shownTab,
  view,
} from "../state/index.ts";
import {
  closeDrawingSheets,
  draw,
  drawDecoded,
  fitArtboard,
  insets,
  paint,
  repaint,
  setDecodedSrcs,
} from "../view/index.ts";

/** The picture that shows above the canvas now, until the drawing is drawn. */
let pictureShown: HTMLCanvasElement | null = null;

function hidePicture() {
  pictureShown?.remove();
  pictureShown = null;
}

export const tabViews = new Map<
  number,
  {
    view: View | undefined;
    selection: string[];
    /** Whether the view fits the artboard as it did by itself, and follows the window. */
    fitted: boolean;
  }
>();

/**
 * Takes up the tab whose document comes, before it is drawn once: keeps the view and
 * the selection of the tab shown, and brings back those of the tab, or shows the
 * whole of a document that the window sees for the first time, given it.
 */
export function enterTab(id: number, shown: Document | undefined) {
  if (shownTab !== null) {
    const fitted = view !== undefined && view === autoView;
    tabViews.set(shownTab, { view, selection, fitted });
    endChoices();
  }
  setShownTab(id);
  setPictureTab(id);
  importCard.close();
  const kept = tabViews.get(id);
  setSelection(kept?.selection ?? []);
  // A tab with a view of its own keeps it; a new one shows all its variants.
  setVariantsSeen(kept?.view ? null : 0);
  setPlatesSeen(kept?.view ? null : 1);
  // The plate that the project of the tab shows, drawn again only where it is another.
  setPlateAsks(plateAsks + 1);
  const asked = plateAsks;
  void window.app.plate().then((at) => {
    if (asked === plateAsks && at !== plateShown) {
      setPlateShown(at);
      repaint();
    }
  });
  // Another document shows in its own place at once, rather than gliding there from
  // the place of the one before, which is no place of its own.
  const next = kept?.view
    ? kept.view
    : shown
      ? fitBox(wholeArea(shown), canvas.width, canvas.height, insets())
      : undefined;
  if (next) {
    // A view set by hand ends a glide.
    setGliding(gliding + 1);
    setView(next);
    if (!kept?.view || kept.fitted) {
      setAutoView(next);
    }
  }
}

/**
 * Ends what the user was about to do in the tab shown before, such as cropping a picture
 * or choosing a side: it names its object by an id, and the drawing of the next tab has
 * another object of the same id, which it would change.
 */
function endChoices() {
  cancelGesture();
  nudgesSent.forget();
  putCropping(null);
  delete canvas.dataset.cropping;
  setPoints(null);
  setRelating(null);
  setConstraintProblem(null);
  setMeasuring(null);
  showMeasured();
  endPick();
  endGuideDrag();
  pen.draft = null;
  pen.hover = null;
  pen.dragging = false;
}

/** Whether a nesting searches now, of the window or of an agent, which Escape ends. */
export let nestSearching = false;

// A step, by hand or of an agent, changed the document: draw it, and list its layers,
// again. The main process sends what the step changed, which the stream applies to the
// document before, so that every object the step left alone stays the same object.
export const documents = new DocumentStream(
  () => window.app.documentWhole(),
  (changed, message) => {
    setShownRevision(message.revision);
    setCurrentTab(message.tab);
    // The document of another tab takes up its tab first, and is drawn once, in its view.
    const switched =
      message.tab !== undefined &&
      shownTab !== null &&
      message.tab !== shownTab;
    // Another tab or another project takes the place of one that was still coming.
    const project = "opened" in message ? message.opened : null;
    if (switched || project) {
      opening.end();
      openedProject = null;
      parts.drop(scenes);
      setDecodedSrcs(new Set());
      closeDrawingSheets();
    }
    if (switched) {
      enterTab(message.tab as number, changed);
    }
    // An artboard that becomes the front of a crystal, or of a crystal of another size,
    // shows whole, as small as a block of glass is.
    const before = current?.artboard;
    const refit =
      !switched &&
      before !== undefined &&
      isCrystal(changed.artboard) &&
      (!isCrystal(before) ||
        before.width !== changed.artboard.width ||
        before.height !== changed.artboard.height);
    if (
      !switched &&
      fitsAnew(
        before,
        changed.artboard,
        view !== undefined && view === autoView,
      )
    ) {
      setView(undefined);
    }
    // What the user brought in is what the next step is about: its size, how a picture is
    // engraved.
    if (filesComing > 0 && current && !switched && !project) {
      const { objects } = current;
      const fresh = Object.keys(changed.objects).filter((id) => !objects[id]);
      if (fresh.length > 0) {
        setSelection(fresh);
      }
    }
    // The lists first, so that they show the document whether the canvas can draw or not.
    showLayers(changed, true);
    importCard.show(changed);
    void showHistory();
    showFeatures(changed);
    // A large drawing of a tab chosen again shows as its picture at once, and is drawn
    // once the picture shows.
    const picture = switched
      ? pictures.picture(message.tab as number, pictureOf())
      : null;
    hidePicture();
    if (project) {
      beginOpening(changed, project.opening);
    }
    if (!picture) {
      paint(changed);
      if (project && !opening.drawing) {
        // A small project shows whole at once, its panels too.
        opening.end();
        paint(changed);
      }
      if (refit) {
        fitArtboard();
      }
      return;
    }
    // The picture itself goes above the canvas, as a layer that lets the pointer through.
    setCurrent(changed);
    picture.id = "canvas-picture";
    picture.setAttribute("aria-hidden", "true");
    canvas.after(picture);
    pictureShown = picture;
    canvas.dataset.picture = String(message.tab);
    requestAnimationFrame(() =>
      setTimeout(() => {
        if (current) {
          paint(current);
        }
        hidePicture();
      }),
    );
  },
  // The very document drawn already, as after a save: its revision and its history,
  // without drawing a large drawing again for a title that changed.
  (message) => {
    setShownRevision(message.revision);
    setCurrentTab(message.tab);
    void showHistory();
  },
  // The steps of a run, such as of run_tools, show once a frame where each takes long.
  framePace(),
);

/** The project that opens now, by the number of its opening, and what the thread worked out of it, a plate at a time. */
let openedProject: {
  readonly opening: number;
  readonly document: Document;
  taking: Generator<undefined, void> | null;
} | null = null;

/**
 * Begins to show a project that was just opened: its drawing in parts, then, a bit at a
 * time, what the first click, the first step and the panels would ask of every object,
 * and last the panels.
 */
function beginOpening(project: Document, number: number) {
  const opened: NonNullable<typeof openedProject> = {
    opening: number,
    document: project,
    taking: null,
  };
  openedProject = opened;
  // The findings of the drawing before are none of this one, whose check comes last.
  checkButton.dataset.checking = "";
  opening.begin({
    draw() {
      // Not over a drag or a view that moves, which draw the canvas themselves.
      if (current && !gesture && !looking && !blurred) {
        draw(current, "part");
      }
    },
    *follow() {
      // The box of each object as the canvas measures it, which its pictures ask for too.
      for (const object of Object.values(project.objects)) {
        measuredBox(object);
        yield;
      }
      drawDecoded();
      yield AHEAD;
      // How long each plate takes, as the thread worked it out.
      if (opened.taking) {
        yield* opened.taking;
      }
      // What the price takes, which the inspector shows where nothing is selected.
      if (!inspector.hidden) {
        yield* pricedAhead(project);
      }
    },
    settle() {
      openedProject = null;
      if (current) {
        paint(current);
      }
    },
    rest: () => measuredAhead(project),
  });
}

export function wireDocuments(): void {
  // While a nesting searches, the canvas shows each try and says which; the step that
  // follows takes its place. One of the window's button shows nothing in the chat. A
  // detail photo shows each photo where it lands, the sheet of the X1 out of the way
  // until it ends.
  window.app.onNestProgress((sent) => {
    // A look comes as what it changes in the document of the tab that the page has; one
    // that changes a document the page hasn't got yet waits for the next.
    const look = sent
      ? receivedLook(sent, (tab, base, patch) =>
          documents.patchedOf(tab, base, patch),
        )
      : null;
    if (sent && !look) {
      return;
    }
    setLooking(look?.document ?? null);
    nestSearching = look?.kind === "nesting" || look?.kind === "series";
    setMosaicGrowing(look?.kind === "mosaic");
    if (
      (look?.kind === "mosaic" ||
        look?.kind === "glide" ||
        look?.kind === "trace") &&
      look.window &&
      laserSheet.open
    ) {
      laserSheet.close();
      setSheetAfterMosaic(true);
    }
    showNestLook(
      look,
      !(
        (look?.kind === "nesting" ||
          look?.kind === "series" ||
          look?.kind === "mosaic" ||
          look?.kind === "unfolding" ||
          look?.kind === "glide" ||
          look?.kind === "trace") &&
        look.window
      ),
    );
    const shown = looking ?? current;
    if (shown) {
      draw(shown);
    }
  });
  window.app.onDocumentChanged((message) => documents.take(message));
  window.app.onOpenedAhead((message) => {
    if (openedProject?.opening !== message.opening) {
      return;
    }
    if ("boxes" in message) {
      seedBoxes(openedProject.document, message.boxes);
      return;
    }
    if (message.ahead) {
      openedProject.taking = takeAhead(openedProject.document, message.ahead);
    }
    opening.aheadCame();
  });
  // A shortcut, a click or a drag acts on the newest document, not on one that waits for
  // its frame; a key that only types into a field leaves it to its frame.
  for (const type of ["keydown", "pointerdown", "pointerup"]) {
    addEventListener(
      type,
      (event) => {
        if (!typesInField(event as KeyboardEvent, typesText(event.target))) {
          documents.flush();
        }
      },
      { capture: true },
    );
  }
}
