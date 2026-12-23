/**
 * What each button of the sheet of the devices does.
 */

import { testCrossEdit } from "../../../shared/camera/cross.ts";
import { type BedCamera, bedOnPlate } from "../../../shared/document/bed.ts";
import { bedPlate } from "../../../shared/document/model.ts";
import {
  bedPieces,
  materialDesign,
  type OnMaterial,
  onMaterialEdit,
} from "../../../shared/document/pieces.ts";
import { plateMiddle } from "../../../shared/document/plates.ts";
import { locale, text } from "../../language.ts";
import {
  alignedText,
  boardEdit,
  boardScannedText,
  boardText,
  cutText,
  DEVICE_NAMES,
  deviceOf,
  forgottenHeights,
  foundDevices,
  freedText,
  helpToggled,
  measuredShotChanges,
  measuredShotText,
  mosaicChanges,
  mosaicRequest,
  mosaicText,
  readThickness,
  type SheetDevice,
  scannedText,
  shotText,
  takenSuggestion,
} from "../../laser-sheet.ts";
import { stillThere } from "../../tools/select.ts";
import { deviceCalls } from "../device-bar/index.ts";
import {
  actInTests,
  deviceStatuses,
  laserCall,
  laserFields,
  sheetAgain,
  showLaser,
} from "../device-sheet/index.ts";
import { openOffsetSheet } from "../device-steps/index.ts";
import {
  pairDevice,
  searchDevices,
  seriesAction,
  useDevice,
} from "../devices/index.ts";
import { keepHolders, removePhoto } from "../edits/index.ts";
import { canvas, laserForm, laserSheet } from "../elements/index.ts";
import { setLiveInput, syncLive } from "../live-video/index.ts";
import { frameIn } from "../marks/index.ts";
import { showMeasureHint } from "../measure/index.ts";
import { endBedPick, endPick, showPickHint } from "../picking/index.ts";
import { onPlateShown, plateShown, setPlateShown } from "../plates/index.ts";
import { leaveStart } from "../start-page/index.ts";
import {
  current,
  currentTab,
  laserState,
  library,
  liveCamera,
  liveInSheet,
  modulesHere,
  selection,
  setLaserState,
  setLiveCamera,
  setLiveInSheet,
  setMeasurePicking,
  setMeasurePoints,
  setSelection,
  setTracePicking,
} from "../state/index.ts";
import { commit, fitArtboard, showPlate } from "../view/index.ts";

/**
 * Runs what a button of the sheet of the devices does, by its data-laser, for the sheet
 * itself and for a step of the guided test of the devices.
 */
export function runLaser(action: string) {
  if (!laserState) {
    return;
  }
  if (action === "close") {
    laserSheet.close();
  } else if (action === "test") {
    laserSheet.close();
    void actInTests({ do: "list" });
  } else if (action === "device-offset") {
    laserSheet.close();
    openOffsetSheet();
  } else if (action === "remove-photo") {
    void removePhoto();
  } else if (action === "live") {
    // The live picture opens under its button, or closes again.
    setLiveInSheet(!liveInSheet);
    setLiveInput(performance.now());
    syncLive();
    showLaser(laserFields());
  } else if (action.startsWith("camera:")) {
    // One camera at a time: the other's still makes it live, as the toggle does.
    setLiveCamera(action.slice(7) as BedCamera);
    setLiveInput(performance.now());
    syncLive();
    showLaser({ ...laserFields(), camera: liveCamera });
  } else if (action === "live-again") {
    syncLive(true);
  } else if (action.startsWith("help:")) {
    // The "?" of an action shows its explanation under it, or hides it again.
    setLaserState(
      helpToggled({ ...laserState, ...laserFields() }, action.slice(5)),
    );
    showLaser();
  } else if (action === "cancel-mosaic") {
    // The photo of the moment ends first, then the head goes home.
    void window.app.laser.cancelMosaic();
    showLaser({ message: text("laser.mosaicCancelling") });
  } else if (action.startsWith("use:")) {
    useDevice(action.slice(4) as SheetDevice);
  } else if (action.startsWith("forget:")) {
    const device = action.slice(7) as SheetDevice;
    void deviceCalls(device)
      .forget()
      .then(deviceStatuses)
      .then((statuses) =>
        showLaser({ statuses, found: [], message: "", failed: false }),
      );
  } else if (action === "add") {
    showLaser({ adding: true, found: [], message: "", failed: false });
    void searchDevices();
  } else if (action === "back") {
    showLaser({ adding: false, message: "", failed: false });
  } else if (action === "scan") {
    // The scan fetched: the view shows all of the mat.
    void laserCall(
      "laser.scanning",
      () => window.app.cutter.scan(),
      (scanned) => scannedText(scanned, locale),
    ).then((scanned) => {
      if (scanned) {
        fitArtboard();
      }
    });
  } else if (action === "cut-scan") {
    // The scan with its cut lines: the view shows all of the mat.
    void laserCall(
      "laser.cutting",
      () => window.app.cutter.cut(),
      (cut) => cutText(cut, locale),
    ).then((cut) => {
      if (cut) {
        fitArtboard();
      }
    });
  } else if (action === "align-marks") {
    // The cut lines onto the print of the O1 by its marks, on the X1 or the C1 of the
    // plate shown: the main process asks before the head moves, and the canvas shows
    // each stage; the marks of the design selected, else of the one that the photo shows.
    // The X1's photos lie for the thickness of the field; the C1's scan needs none.
    const thickness =
      laserState?.device === "x1"
        ? readThickness(laserFields().thickness ?? "", locale)
        : 0;
    if (typeof thickness === "string") {
      showLaser({ ...laserFields(), message: thickness, failed: true });
      return;
    }
    void laserCall(
      "laser.aligningMarks",
      () => window.app.laser.alignMarks(thickness, selection),
      (aligned) => aligned.message,
    );
  } else if (action === "cut-print") {
    // The cut lines around the print on the photo of the X1's bed under the drawing.
    void laserCall(
      "laser.cuttingPrint",
      () =>
        window.app.laser.cutPrint({
          light: laserState?.printLight === true,
          burns: laserState?.printBurns === true,
        }),
      (cut) => cutText(cut, locale, "x1"),
    );
  } else if (action === "board-cut") {
    // The scan of the O1's board with its cut lines: the view shows all of the board.
    void laserCall(
      "laser.cutting",
      () => window.app.printer.cut(),
      (cut) => cutText(cut, locale, "o1"),
    ).then((cut) => {
      if (cut) {
        fitArtboard();
      }
    });
  } else if (
    action === "board-blanks" ||
    action === "board-parts" ||
    action === "board-jig" ||
    action === "board-jig-fill"
  ) {
    void seriesAction(action);
  } else if (action === "board-start-scan") {
    // The O1 scans its board once the user agreed: the view shows all of the board.
    void laserCall(
      "laser.startScanning",
      () => window.app.printer.startScan(),
      (scanned) =>
        scanned
          ? boardScannedText(scanned, locale)
          : text("laser.scanDeclined"),
      { device: DEVICE_NAMES.o1 },
    ).then((scanned) => {
      sheetAgain();
      if (scanned) {
        fitArtboard();
      }
    });
  } else if (action === "start-scan") {
    // The C1 scans its mat once the user agreed: the view shows all of the mat.
    void laserCall(
      "laser.startScanning",
      () => window.app.cutter.startScan(),
      (scanned) =>
        scanned ? scannedText(scanned, locale) : text("laser.scanDeclined"),
      { device: DEVICE_NAMES.c1 },
    ).then((scanned) => {
      if (scanned) {
        fitArtboard();
      }
    });
  } else if (action === "board-trace") {
    // The next click on a blank on the scan under the drawing traces it exactly; the
    // sheet gives way to the canvas until then.
    laserSheet.close();
    endPick();
    endBedPick();
    setTracePicking(true);
    showPickHint(text("laser.o1TraceClick"));
  } else if (action === "board-scan") {
    // The scan of the O1's board from xTool Studio: the view shows all of the board.
    void laserCall(
      "laser.scanning",
      () => window.app.printer.scan(),
      (scanned) => boardScannedText(scanned, locale),
    ).then((scanned) => {
      sheetAgain();
      if (scanned) {
        fitArtboard();
      }
    });
  } else if (action === "board") {
    // The board that lies in the O1 becomes the artboard, as one step.
    void laserCall(
      "laser.o1Boarding",
      () => window.app.printer.board(),
      (board) => boardText(board, locale),
    ).then((board) => {
      const edit = board && current ? boardEdit(current, board) : null;
      if (edit) {
        void commit(edit).then(fitArtboard);
      }
    });
  } else if (action === "free") {
    // What of the sheet is still free: the canvas shows the zone that nesting fills.
    void laserCall(
      "laser.freeing",
      () => window.app.cutter.free(),
      (freed) => freedText(freed, locale),
    );
  } else if (action === "search") {
    void searchDevices();
  } else if (action.startsWith("pair:")) {
    const found = laserState.found[Number(action.slice(5))];
    if (found) {
      void pairDevice(found, deviceOf(found));
    }
  } else if (action === "pair-address") {
    // A C1 or an O1 confirms itself at the address; otherwise it is an X1, as before.
    const ip = laserFields().address?.trim() ?? "";
    if (!ip) {
      // Without an address, the field asks for one.
      laserForm.querySelector<HTMLInputElement>('[name="address"]')?.focus();
      return;
    }
    void laserCall(
      "laser.searching",
      async () =>
        foundDevices(
          await Promise.all([
            window.app.cutter.discover([ip]),
            window.app.printer.discover([ip]),
          ]),
        ),
      () => "",
      {},
      "c1",
    ).then((found) => {
      const confirmed = found?.[0];
      void pairDevice(
        confirmed ?? {
          ip,
          name: "xTool X1",
          serial: "",
          firmware: "",
          code: "",
        },
        confirmed ? deviceOf(confirmed) : "x1",
      );
    });
  } else if (action === "measure" || action === "measure-points") {
    // The sheet gives way to the canvas, where a click says where the red dot measures,
    // or clicks say where it measures several points; the start page of an empty tab,
    // which would hide the material, goes aside.
    setLaserState({ ...laserState, ...laserFields() });
    laserSheet.close();
    leaveStart();
    endPick();
    endBedPick();
    setMeasurePicking(true);
    setMeasurePoints(action === "measure-points" ? [] : null);
    canvas.dataset.measuring = "true";
    showMeasureHint();
  } else if (action === "keep-holders") {
    // The holders of the photo kept free, as one step that undo takes back.
    void keepHolders().then((count) =>
      showLaser({
        message: text("laser.holdersDone", { count }),
        failed: false,
      }),
    );
  } else if (action === "forget-height") {
    // The photos lie for the thickness again, as one step that undo takes back.
    if (current?.bed?.heights) {
      void commit({
        label: "Forget the measured height",
        operations: [{ type: "set-bed", bed: forgottenHeights(current.bed) }],
      });
    }
  } else if (action === "take") {
    // The material that the photo suggests, taken as one step for the layers.
    if (current) {
      const taken = takenSuggestion(
        { ...laserState, ...laserFields() },
        current,
        locale,
        library.materials,
        modulesHere(),
      );
      showLaser(taken.changes);
      if (taken.edit) {
        void commit(taken.edit);
      }
    }
  } else if (action === "cross") {
    if (current) {
      const made = testCrossEdit(current);
      setSelection([made.id]);
      void commit(made);
    }
  } else if (action === "bed-here") {
    // The photo of the bed, and what the camera found on it, under the plate shown.
    if (current?.bed) {
      void commit({
        label: `Move the bed photo to plate ${plateShown + 1}`,
        operations: [
          { type: "set-bed", bed: bedOnPlate(current.bed, plateShown) },
        ],
      }).then(() => showLaser());
    }
  } else if (action === "plate-open" || action === "plate-next") {
    // The plates one after the other: the one shown, or the next, into xTool Studio,
    // with a laser paired or none, as no field of the sheet counts for it.
    if (current) {
      if (action === "plate-next") {
        showPlate(plateShown + 1);
      }
      void window.app
        .plate(plateShown)
        .then(() => window.app.project("open-in-xtool"));
      showLaser();
    }
  } else {
    const thickness = readThickness(laserFields().thickness ?? "", locale);
    if (typeof thickness === "string") {
      showLaser({ ...laserFields(), message: thickness, failed: true });
    } else if (action === "capture") {
      // A photo taken: the view shows all of the bed.
      void laserCall(
        "laser.capturing",
        () =>
          window.app.laser.capture(laserFields().camera ?? "far", thickness),
        (shot) => shotText(shot, locale),
      ).then((shot) => {
        if (shot) {
          // The photo is the work now, which the start page would hide; its largest
          // piece suggests its material.
          leaveStart();
          fitArtboard();
          showLaser({ suggestion: shot.material ?? null });
        }
      });
    } else if (action === "capture-measured") {
      // The photo and the height in one go: the main process asks before the head
      // moves; where nothing is measured, the photo stays, straight for the height
      // measured last or else for the field's thickness. The red dot aims at the
      // middle of the design on the plate shown, where it lies on the material.
      const aim = current ? plateMiddle(current, plateShown) : null;
      void laserCall(
        "laser.capturingMeasured",
        () => window.app.laser.captureMeasured(thickness, aim),
        (shot) => measuredShotText(shot, locale),
      ).then((shot) => {
        if (shot) {
          leaveStart();
          fitArtboard();
          showLaser(measuredShotChanges(shot));
        }
      });
    } else if (action === "on-material") {
      // In one go: the photo and the height, then the design onto the middle of the
      // largest piece, at its own size, then into xTool Studio where it lies wholly on it.
      // The design of the plate shown, which the new photo lies under.
      const design = current
        ? materialDesign(current, stillThere(current, selection), plateShown)
        : [];
      if (design.length === 0) {
        showLaser({
          ...laserFields(),
          message: text("laser.onMaterialNothing"),
          failed: true,
        });
        return;
      }
      const tab = currentTab;
      void laserCall(
        "laser.capturingMeasured",
        () => window.app.laser.captureMeasured(thickness),
        (shot) => measuredShotText(shot, locale),
      ).then(async (shot) => {
        // The design is of the drawing that it began in, not of a tab chosen since.
        if (!shot || !current || currentTab !== tab) {
          return;
        }
        leaveStart();
        let laid: OnMaterial;
        try {
          laid = onMaterialEdit(current, design);
        } catch {
          // No piece on the bed, or a design that draws nothing.
          fitArtboard();
          showLaser({
            ...measuredShotChanges(shot),
            message: `${measuredShotText(shot, locale)} ${text(
              bedPieces(current.bed?.zone).length === 0
                ? "laser.onMaterialNoPiece"
                : "laser.onMaterialNothing",
            )}`,
            failed: true,
          });
          return;
        }
        setSelection(design);
        const placed = await commit(laid);
        fitArtboard();
        if (!placed) {
          // Not on the material, it doesn't go to the laser either.
          showLaser({
            ...measuredShotChanges(shot),
            message: `${measuredShotText(shot, locale)} ${text("laser.onMaterialRefused")}`,
            failed: true,
          });
          return;
        }
        showLaser({
          ...measuredShotChanges(shot),
          message: `${measuredShotText(shot, locale)} ${text(
            laid.fits ? "laser.onMaterialDone" : "laser.onMaterialTooLarge",
          )}`,
          failed: !laid.fits,
        });
        if (laid.fits) {
          // The material that the camera found is that of the plate under its photo.
          setPlateShown(bedPlate(current));
          void window.app
            .plate(plateShown)
            .then(() => window.app.project("open-in-xtool"));
        }
      });
    } else if (action === "capture-mosaic") {
      // The detail photo of the selection, else of the largest piece, else of the whole
      // bed: the main process asks before the head moves, and it says how far it is.
      const area = current
        ? mosaicRequest(
            onPlateShown(frameIn(current)),
            current.bed?.zone,
            locale,
          )
        : null;
      if (typeof area === "string") {
        showLaser({ ...laserFields(), message: area, failed: true });
        return;
      }
      void laserCall(
        "laser.mosaicStarting",
        () => window.app.laser.captureMosaic(thickness, area),
        (shot) => mosaicText(shot, locale),
      ).then((shot) => {
        if (shot?.result === "taken") {
          leaveStart();
          fitArtboard();
        }
        // The sheet, out of the way while the photos landed, says what came of them.
        sheetAgain();
        showLaser(shot ? mosaicChanges(shot) : { mosaic: null });
      });
    } else if (action === "align") {
      void laserCall(
        "laser.aligning",
        () => window.app.laser.align(thickness),
        (aligned) => alignedText(aligned, locale),
      );
    }
  }
}

export function wireDeviceActions(): void {
  // Enter in the address searches there, as its button does; in the thickness it takes the
  // value. The browser would close the sheet, as its form has one field to type into.
  laserForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (laserState?.adding && !laserState.busy) {
      runLaser("search");
    }
  });
  laserForm.addEventListener("click", (event) => {
    const action = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-laser]",
    )?.dataset.laser;
    if (action && laserState) {
      runLaser(action);
    }
  });
}
