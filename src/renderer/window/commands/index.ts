/**
 * The commands of the menus, the shortcuts and the palette, each in one place.
 */

import { removeMarksEdit } from "../../../shared/document/align-marks.ts";
import { BACKGROUND_TOLERANCE } from "../../../shared/document/background.ts";
import {
  pieceAt,
  pieceOutlinesEdit,
} from "../../../shared/document/bed-shapes.ts";
import { breakApartEdit } from "../../../shared/document/break.ts";
import { exactEdit } from "../../../shared/document/exact.ts";
import { pointOnPicture } from "../../../shared/document/image.ts";
import { joinEdit } from "../../../shared/document/join.ts";
import { canvasBed } from "../../../shared/document/model.ts";
import { normalizeEdit } from "../../../shared/document/normalize.ts";
import {
  DEFAULT_REGISTRATION,
  plateSheet,
  registrationEdit,
} from "../../../shared/document/print-cut.ts";
import {
  fillHolesEdit,
  removeSubpathsEdit,
} from "../../../shared/document/subpaths.ts";
import { importSvg } from "../../../shared/document/svg-import.ts";
import { locale, text } from "../../language.ts";
import {
  duplicateLayerEdit,
  layerObjects,
  mergeDownEdit,
  stepLayerEdit,
} from "../../layers.ts";
import { layerMenu, type MenuCommand } from "../../menu.ts";
import {
  arrangeEdit,
  type Copied,
  type CopiedStyle,
  clipboardMark,
  clipboardSvg,
  copiedStyle,
  copyOf,
  duplicateEdit,
  pastedEdit,
  pasteEdit,
  pasteSource,
  pasteStyleEdit,
  selectAll,
  selectSame,
} from "../../tools/edit.ts";
import {
  freeName,
  groupEdit,
  namedUnits,
  ungroupEdit,
} from "../../tools/groups.ts";
import { removeEdit, stillThere } from "../../tools/select.ts";
import { generatedEdit } from "../../tools/shapes.ts";
import { flipEdit } from "../../tools/transform.ts";
import { openBlankSheet } from "../blanks/index.ts";
import { openBoxSheet } from "../box/index.ts";
import { openChatFind } from "../chat-rows/index.ts";
import { openCodeSheet } from "../codes/index.ts";
import { openCompare } from "../compare/index.ts";
import { refer } from "../composer/index.ts";
import { makeDepth } from "../depth/index.ts";
import { actInTests } from "../device-sheet/index.ts";
import { openOffsetSheet } from "../device-steps/index.ts";
import { openLaserSheet } from "../devices/index.ts";
import { dictate } from "../dictation/index.ts";
import { documents } from "../documents/index.ts";
import { comingIn, takeFiles } from "../dropped-files/index.ts";
import { bedShapeNames, keepHolders, removePhoto } from "../edits/index.ts";
import { note } from "../elements/index.ts";
import { openFoldingSheet } from "../folding/index.ts";
import { openIconSheet } from "../icons/index.ts";
import { openInlaySheet } from "../inlay/index.ts";
import { keepProblem } from "../kit/index.ts";
import { PUZZLE_DEFAULTS, puzzleEdit, sheetsLoaded } from "../later/index.ts";
import { layerList } from "../layers/index.ts";
import { openLetteringSheet } from "../lettering/index.ts";
import { liveButton } from "../live-video/index.ts";
import { openLivingSheet } from "../living-hinge/index.ts";
import { selectionFrame } from "../marks/index.ts";
import { applyMaterialKerf } from "../material-choice/index.ts";
import { openCellPresetSheet, openMaterialsSheet } from "../materials/index.ts";
import { openMechanismSheet } from "../mechanism/index.ts";
import { openMediaSheet } from "../media/index.ts";
import {
  assembleIn3d,
  buildInSolidcraft,
  openCrystalSheet,
  openModelSheet,
} from "../model-sheets/index.ts";
import { openNamesSheet } from "../names/index.ts";
import { openOrderSheet } from "../order/index.ts";
import { openOrders } from "../orders/index.ts";
import { showPanel } from "../panels/index.ts";
import { openFlatSheet, openPapercraftSheet } from "../papercraft/index.ts";
import { combine, smoothPaths, transformPath } from "../paths/index.ts";
import { openPhoneSheet } from "../phone-sheet/index.ts";
import {
  backgroundStep,
  objectStep,
  pictureStep,
  stepOf,
} from "../picture-steps/index.ts";
import { plateShown } from "../plates/index.ts";
import { startPoints } from "../points/index.ts";
import { openProblemSheet } from "../problem/index.ts";
import { openApprovalSheet, openProductSheet } from "../product/index.ts";
import { openQuoteSheet } from "../quote/index.ts";
import { pointer } from "../rulers/index.ts";
import { openSeriesSheet } from "../series/index.ts";
import { openShortcuts } from "../settings/index.ts";
import { openSlotsSheet } from "../slots/index.ts";
import { openSplitSheet } from "../split/index.ts";
import { openStampSheet } from "../stamp/index.ts";
import {
  current,
  foundButton,
  menuLayer,
  menuPoint,
  menuTab,
  photoButton,
  selection,
  setMenuLayer,
  setSelection,
  settings,
  shownTab,
  view,
} from "../state/index.ts";
import { addPeelTabs, placeMarks } from "../stickers/index.ts";
import { openStockSheet } from "../stock/index.ts";
import { openStretchSheet } from "../stretch/index.ts";
import { openTemplateSheet } from "../templates/index.ts";
import { openGridSheet, openKerfSheet } from "../test-grids/index.ts";
import { openTopperSheet } from "../topper/index.ts";
import {
  commit,
  fitArtboard,
  repaint,
  zoomedView,
  zoomToSelection,
} from "../view/index.ts";
import {
  gridButton,
  lookButton,
  outlineButton,
  savePreview,
  snapButton,
} from "../view-buttons/index.ts";
import { openWrapSheet } from "../wrap/index.ts";

/** The style that Copy Style took, which Paste Style gives the selection. */
export let styleCopied: CopiedStyle | null = null;

// The commands of the context menu and of their shortcuts. What copy keeps stays in
// the page, for this window.
export let copied: Copied[] = [];

/** The tab of the drawing that they were copied from. */
let copiedIn: number | null = null;

/**
 * What the clipboard holds for what Promptline copied last, to know its own copy again:
 * its SVG, or what lay there before where that didn't fit onto it.
 */
let clipboardOwn: Promise<string | null> = Promise.resolve(null);

/** Puts the SVG of what was copied onto the clipboard; the mark of what lies there then. */
async function keepOnClipboard(svg: string): Promise<string | null> {
  const kept = await window.app.writeClipboard(svg).catch(() => false);
  return kept ? svg : clipboardMark(await window.app.readClipboard());
}

/** The copies that come before the next: made of one drawing, two in a row had the same new ids, and the second was lost. */
let copying: Promise<unknown> = Promise.resolve();

/** Pastes what was copied last, here or in another program, or duplicates the selection. */
async function addCopies(command: "paste" | "duplicate"): Promise<void> {
  // The drawing as the copies before left it.
  documents.flush();
  if (!current) {
    return;
  }
  // What another program copied since comes before what Promptline copied.
  // A copy just made is on it first, however fast the keys come.
  const own = command === "paste" ? await clipboardOwn : null;
  const pasted = command === "paste" ? await window.app.readClipboard() : null;
  const source = pasted ? pasteSource(pasted, own) : "own";
  // Files copied in a file manager come in as those dropped onto the window do.
  if (pasted && source === "files") {
    await takeFiles(
      pasted.files.map((_name, at) => () => window.app.pasteFile(at)),
    );
    return;
  }
  // A PDF comes in as an import does, its paths true to size on layers by colour.
  if (source === "pdf") {
    await window.app.pastePdf();
    return;
  }
  const foreign =
    source === "svg"
      ? { shapes: importSvg(pasted?.svg ?? "").shapes }
      : source === "picture"
        ? { shapes: [], picture: pasted?.picture ?? null }
        : null;
  const made =
    command === "paste"
      ? foreign
        ? pastedEdit(current, foreign)
        : pasteEdit(current, copied, settings.copyOffset, copiedIn !== shownTab)
      : duplicateEdit(current, selection, settings.copyOffset);
  if (made) {
    await commit(made.edit);
    // The copies become the selection, once the document has them.
    setSelection(made.ids);
    repaint();
  }
}

export async function run(command: MenuCommand) {
  // A command acts on the newest document, also right after a step of the agent.
  documents.flush();
  if (!current) {
    return;
  }
  switch (command) {
    case "undo":
    case "redo":
      await window.app[command]();
      return;
    case "refer":
      // A group whose members are all selected goes as the group, the rest one by one.
      refer(namedUnits(current, stillThere(current, selection)));
      return;
    case "copy":
    case "cut":
      if (selection.length === 0) {
        return;
      }
      copied = copyOf(current, selection);
      copiedIn = shownTab;
      // Other drawing programs paste it as SVG.
      clipboardOwn = keepOnClipboard(clipboardSvg(current, selection)).catch(
        () => null,
      );
      if (command === "cut") {
        await commit(removeEdit(current, selection));
      }
      return;
    case "paste-in-place": {
      // What Promptline copied, right where it was.
      const made = pasteEdit(current, copied, 0, copiedIn !== shownTab);
      if (made) {
        await commit(made.edit);
        setSelection(made.ids);
        repaint();
      }
      return;
    }
    case "paste":
    case "duplicate": {
      const tab = shownTab;
      const made = copying.then(() =>
        tab === shownTab ? addCopies(command) : undefined,
      );
      copying = made.catch(() => {});
      return made;
    }
    case "delete":
      await commit(removeEdit(current, selection));
      return;
    case "select-all":
      setSelection(selectAll(current));
      repaint();
      return;
    case "export-selection":
      await window.app.exportSelection(stillThere(current, selection));
      return;
    case "select-same-color":
    case "select-same-process":
      setSelection(
        selectSame(
          current,
          selection,
          command === "select-same-color" ? "color" : "process",
        ),
      );
      repaint();
      return;
    case "copy-style":
      styleCopied = copiedStyle(current, selection);
      return;
    case "paste-style":
      if (styleCopied) {
        await commit(pasteStyleEdit(current, selection, styleCopied));
      }
      return;
    case "layer-select":
      setSelection(layerObjects(current, menuLayer as string));
      repaint();
      return;
    case "layer-duplicate": {
      const made = duplicateLayerEdit(current, menuLayer as string, text);
      if (made) {
        await commit(made.edit);
      }
      return;
    }
    case "layer-merge-down":
      await commit(mergeDownEdit(current, menuLayer as string));
      return;
    case "layer-rename":
      // The same field as a double click on its name.
      showPanel("layers");
      layerList
        .querySelector(
          `li.layer[data-layer="${CSS.escape(menuLayer as string)}"] .name`,
        )
        ?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
      return;
    case "layer-up":
    case "layer-down":
      await commit(
        stepLayerEdit(
          current,
          menuLayer as string,
          command === "layer-up" ? "up" : "down",
        ),
      );
      return;
    case "front":
    case "forward":
    case "backward":
    case "back":
      await commit(arrangeEdit(current, selection, command));
      return;
    case "break-apart": {
      const made = breakApartEdit(current, stillThere(current, selection));
      if (made) {
        setSelection(made.ids);
        await commit(made.edit);
      }
      return;
    }
    case "fill-holes":
    case "fill-hole-here":
    case "remove-subpath-here": {
      // All the holes of the selection, or the hole or the part of the right click.
      const at = command === "fill-holes" ? null : menuPoint;
      if (command !== "fill-holes" && at === null) {
        return;
      }
      const selected = stillThere(current, selection);
      const pick = at === null ? {} : { at: [at] };
      const made =
        command === "remove-subpath-here"
          ? removeSubpathsEdit(current, selected, pick)
          : fillHolesEdit(current, selected, pick);
      if (made) {
        // A text whose holes are filled becomes a path in its place.
        setSelection([...new Set([...selected, ...made.ids])]);
        await commit(made.edit);
      }
      return;
    }
    case "peel-tabs":
      addPeelTabs();
      return;
    case "join": {
      const made = joinEdit(current, stillThere(current, selection));
      if (made) {
        setSelection([made.id]);
        await commit(made.edit);
      }
      return;
    }
    case "normalize-paths": {
      // Holes open, ends joined, and no line twice; a path left without a line goes.
      const made = normalizeEdit(current, stillThere(current, selection));
      if (made) {
        setSelection(
          stillThere(current, selection).filter(
            (id) => !made.removed.includes(id),
          ),
        );
        await commit(made);
      }
      return;
    }
    case "depth-map":
    case "depth-map-local":
      await makeDepth("local");
      return;
    case "depth-map-picture-model":
      await makeDepth("picture-model");
      return;
    case "compare-engraving": {
      const only = stillThere(current, selection);
      if (
        only.length === 1 &&
        current.objects[only[0] as string]?.kind === "image"
      ) {
        openCompare(only[0] as string);
      }
      return;
    }
    case "cut-out-object": {
      // The object under the right click, as SAM sees it, alone on the picture.
      const only = stillThere(current, selection);
      const id = only[0] as string;
      const picture = current.objects[id];
      const point =
        only.length === 1 && picture?.kind === "image" && menuPoint
          ? pointOnPicture(picture, menuPoint)
          : null;
      if (point) {
        await pictureStep(
          id,
          async (shown) => stepOf(await objectStep(shown, id, point, "whole")),
          () => {},
          () => {},
        );
      }
      return;
    }
    case "read-text": {
      // The lines of the picture written as texts in its place, read by Tesseract here;
      // the main process makes the step, and the bar says how it ended.
      const only = stillThere(current, selection);
      if (
        only.length === 1 &&
        current.objects[only[0] as string]?.kind === "image"
      ) {
        await window.app.readTextHere(only[0] as string);
      }
      return;
    }
    case "remove-background": {
      const only = stillThere(current, selection);
      const id = only[0] as string;
      if (only.length === 1) {
        // The bar says why ISNet cut nothing out.
        await pictureStep(
          id,
          async (shown) =>
            stepOf(await backgroundStep(shown, id, BACKGROUND_TOLERANCE, 1)),
          () => {},
          () => {},
        );
      }
      return;
    }
    case "smooth-paths": {
      // The steps of pixels and jagged lines become curves, within a tolerance from their steps.
      await smoothPaths(current, stillThere(current, selection));
      return;
    }
    case "exact-paths": {
      // A ring drawn a little oval becomes a circle, the edges of a bar straight lines.
      const exact = exactEdit(current, stillThere(current, selection));
      if (exact) {
        await commit(exact);
      } else {
        note(text("exact.none"));
      }
      return;
    }
    case "name-in-design":
      openLetteringSheet(stillThere(current, selection)[0]);
      return;
    case "names-list":
      await openNamesSheet();
      return;
    case "edit-points": {
      const only = stillThere(current, selection);
      if (only.length === 1) {
        await startPoints(only[0] as string);
      }
      return;
    }
    case "qr-code":
      openCodeSheet("qr");
      return;
    case "barcode":
      openCodeSheet("code128");
      return;
    case "stamp":
      openStampSheet();
      return;
    case "icon":
      void openIconSheet();
      return;
    case "template":
      void openTemplateSheet();
      return;
    case "tab-close":
      void window.app.closeTab(menuTab ?? shownTab ?? 0);
      return;
    case "tab-close-others":
      void window.app.tabAction("close-others", menuTab ?? shownTab ?? 0);
      return;
    case "tab-duplicate":
      void window.app.tabAction("duplicate", menuTab ?? shownTab ?? 0);
      return;
    case "tab-reopen":
      void window.app.project("reopen-tab");
      return;
    case "import":
      await comingIn(() => window.app.project("import"));
      return;
    case "shortcuts":
      openShortcuts();
      return;
    case "report-problem":
      void openProblemSheet();
      return;
    case "orders":
      void openOrders().catch(keepProblem);
      return;
    case "prepare-order":
      openOrderSheet();
      return;
    case "quote":
      openQuoteSheet();
      return;
    case "product-picture":
      openProductSheet();
      return;
    case "approval":
      openApprovalSheet();
      return;
    case "device-offset":
      openOffsetSheet();
      return;
    case "device-test":
      void actInTests({ do: "list" });
      return;
    case "series":
      openSeriesSheet();
      return;
    case "phone":
      void openPhoneSheet();
      return;
    case "chat-find":
      openChatFind();
      return;
    case "dictate":
      dictate();
      return;
    case "chat-media":
      openMediaSheet();
      return;
    case "devices":
      void openLaserSheet();
      return;
    case "materials":
      openMaterialsSheet();
      return;
    case "stock":
      void openStockSheet();
      return;
    case "stock-fit":
      void openStockSheet("fit");
      return;
    case "stock-book":
      void openStockSheet("book");
      return;
    case "blanks":
      void openBlankSheet();
      return;
    case "solidcraft":
      void buildInSolidcraft();
      return;
    case "model3d":
      void openModelSheet("");
      return;
    case "crystal3d":
      void openCrystalSheet();
      return;
    case "finger-box":
      openBoxSheet();
      return;
    case "mechanism":
      void openMechanismSheet();
      return;
    case "living-hinge":
      void openLivingSheet();
      return;
    case "stretch":
      void openStretchSheet();
      return;
    case "keep-slots":
      void openSlotsSheet();
      return;
    case "assemble":
      void assembleIn3d();
      return;
    case "folding-box":
      openFoldingSheet("box");
      return;
    case "card":
      openFoldingSheet("card");
      return;
    case "envelope":
      openFoldingSheet("envelope");
      return;
    case "papercraft":
      void openPapercraftSheet();
      return;
    case "flat-parts":
      void openFlatSheet();
      return;
    case "wrap-picture":
      void openWrapSheet();
      return;
    case "cake-topper":
      openTopperSheet();
      return;
    case "registration":
      setSelection([]);
      void commit(
        registrationEdit(
          current,
          DEFAULT_REGISTRATION,
          text("registration.layer"),
          plateSheet(current, plateShown),
        ),
      );
      return;
    case "align-marks":
      placeMarks();
      return;
    case "remove-align-marks": {
      const removed = removeMarksEdit(current);
      if (removed) {
        setSelection([]);
        void commit(removed);
      }
      return;
    }
    case "test-grid":
      // A sheet asks what the test tries: the material, the process, its powers and
      // its speeds.
      openGridSheet();
      return;
    case "kerf-test":
      // A sheet asks which material, and the kerfs that the slots stand for.
      openKerfSheet();
      return;
    case "apply-kerf":
      // The measured kerf of the drawing's material, to the design, once asked.
      void applyMaterialKerf("drawing");
      return;
    case "save-cell-preset":
      // The cell of a material test that was clicked, its values kept as a preset.
      openCellPresetSheet();
      return;
    case "split":
      // A sheet shows the seams, the joint and the pieces.
      void openSplitSheet();
      return;
    case "inlay":
      // A sheet asks for the materials, their kerfs and the fit.
      openInlaySheet();
      return;
    case "puzzle": {
      // Over the picture selected, else over an area where the pointer is.
      const only = stillThere(current, selection);
      const picture =
        only.length === 1 &&
        current.objects[only[0] as string]?.kind === "image"
          ? (only[0] as string)
          : null;
      const [x, y] = pointer ?? [50, 50];
      await sheetsLoaded();
      const made = puzzleEdit(
        current,
        picture ? { picture } : { x, y, width: 100, height: 75 },
        PUZZLE_DEFAULTS,
        text("process.cut"),
      );
      setSelection([made.id]);
      await commit(made);
      return;
    }
    case "polygon":
    case "star":
    case "hinge":
    case "gear":
    case "dovetail":
    case "tslot":
    case "tag":
    case "coaster":
    case "slot": {
      const edit = generatedEdit(current, command, pointer ?? [50, 50]);
      const added = edit?.operations[0];
      if (added?.type === "add-object") {
        setSelection([added.object.id]);
      }
      await commit(edit);
      return;
    }
    case "group":
      await commit(
        groupEdit(
          current,
          stillThere(current, selection),
          freeName(current, text("groups.base")),
        ),
      );
      return;
    case "ungroup":
      await commit(ungroupEdit(current, stillThere(current, selection)));
      return;
    case "union":
    case "subtract":
    case "intersect":
    case "exclude":
      await combine(command);
      return;
    case "flip-horizontal":
    case "flip-vertical": {
      const frame = selectionFrame();
      if (frame) {
        await commit(
          flipEdit(
            current,
            stillThere(current, selection),
            frame,
            command === "flip-horizontal" ? "horizontal" : "vertical",
            transformPath,
          ),
        );
      }
      return;
    }
    case "zoom-fit":
      fitArtboard();
      return;
    case "zoom-selection":
      zoomToSelection();
      return;
    case "zoom-actual":
      // The real size, about the middle of the canvas.
      if (view) {
        repaint(zoomedView(current, view, "actual"));
      }
      return;
    case "grid":
      gridButton.click();
      return;
    case "snap":
      snapButton.click();
      return;
    case "clear-guides":
      await commit({
        label: "Clear the guides",
        operations: [{ type: "set-guides", guides: [] }],
      });
      return;
    case "outline-view":
      outlineButton.click();
      return;
    case "material-view":
      lookButton.click();
      return;
    case "photo-view":
      photoButton.click();
      return;
    case "found-view":
      foundButton.click();
      return;
    case "remove-photo":
      await removePhoto();
      return;
    case "live-view":
      liveButton.click();
      return;
    case "save-preview":
      await savePreview();
      return;
    case "keep-holders":
      await keepHolders();
      return;
    case "outline-piece":
    case "outline-pieces": {
      // The piece of the right click, or every piece, as paths selected after.
      const number =
        command === "outline-piece" && menuPoint
          ? pieceAt(canvasBed(current), menuPoint)
          : null;
      if (command === "outline-piece" && number === null) {
        return;
      }
      const made = pieceOutlinesEdit(
        current,
        number === null ? undefined : [number],
        undefined,
        bedShapeNames(),
      );
      setSelection(made.ids);
      await commit(made);
      return;
    }
  }
}

export function wireCommands(): void {
  window.app.onMenuCommand((command) => void run(command));
  document
    .querySelector("#layers")
    ?.addEventListener("contextmenu", (event) => {
      const row = (event.target as Element).closest<HTMLElement>(
        "li[data-layer]",
      );
      if (!(row && current)) {
        return;
      }
      event.preventDefault();
      setMenuLayer(row.dataset.layer as string);
      const index = current.layers.findIndex((layer) => layer.id === menuLayer);
      void window.app.contextMenu(
        layerMenu(index > 0, locale, index < current.layers.length - 1),
      );
    });
}
