/**
 * How the window finds, pairs and opens a device, and how far a scan is.
 */

import type { FoundLaser } from "../../../main/x1/discovery.ts";
import type { ScanDevice, ScanProgress } from "../../../shared/device-scan.ts";
import { documentMaterial } from "../../../shared/document/look.ts";
import { locale, text } from "../../language.ts";
import {
  bedToggled,
  blanksText,
  DEVICE_NAMES,
  foundDevices,
  jigFillText,
  jigText,
  laserSheetState,
  openingDevice,
  partsText,
  plateDeviceEdit,
  type SheetDevice,
  scanProgressText,
  unpaired,
} from "../../laser-sheet.ts";
import { nextSheetDevice } from "../../step-bar.ts";
import { stillThere } from "../../tools/select.ts";
import { deviceCalls } from "../device-bar/index.ts";
import {
  deviceStatuses,
  laserCall,
  laserFields,
  sheetAgain,
  showLaser,
} from "../device-sheet/index.ts";
import { canvas, laserForm, laserSheet } from "../elements/index.ts";
import { setLivePaired, showLiveControls } from "../live-video/index.ts";
import { chooseMaterial } from "../material-choice/index.ts";
import { plateShown } from "../plates/index.ts";
import {
  current,
  documentMachine,
  laserState,
  library,
  selection,
  setLaserState,
} from "../state/index.ts";
import { commit, fitArtboard } from "../view/index.ts";
import { showBed } from "../view-buttons/index.ts";

export async function openLaserSheet() {
  const statuses = await deviceStatuses();
  // Opened anew, it starts without what was typed the last time.
  laserForm.innerHTML = "";
  setLaserState({
    ...laserSheetState(
      statuses,
      current ? documentMaterial(current) : null,
      // A project on several devices opens on the device of its next step.
      openingDevice(
        (current && nextSheetDevice(current)) ?? documentMachine(),
        statuses,
        laserState?.device,
      ),
      library.materials,
    ),
  });
  showLaser();
  if (!laserSheet.open) {
    laserSheet.showModal();
  }
  if (laserState?.adding) {
    void searchDevices();
  }
}

/**
 * A series on the O1's board from its sheet, with the newest scan and the selection:
 * the design onto the blanks, the prints onto the parts that the X1 cut, a jig made
 * from the outline selected or the blank scanned, or the design into the jig. The
 * sheet gives way to the canvas while the prints glide into place, then says what
 * came of it.
 */
export async function seriesAction(
  action: "board-blanks" | "board-parts" | "board-jig" | "board-jig-fill",
) {
  const ids = current ? stillThere(current, selection) : [];
  const { printer } = window.app;
  if (action === "board-blanks") {
    await laserCall(
      "laser.o1Blanking",
      () => printer.blanks(ids),
      (placed) => blanksText(placed, locale),
    );
  } else if (action === "board-parts") {
    await laserCall(
      "laser.o1Parting",
      () => printer.parts(),
      (printed) => partsText(printed, locale),
    );
  } else if (action === "board-jig") {
    await laserCall(
      "laser.o1Jigging",
      () => printer.jig(ids),
      (made) => jigText(made, locale),
    );
  } else {
    await laserCall(
      "laser.o1JigFilling",
      () => printer.jigFill(ids),
      (filled) => jigFillText(filled, locale),
    );
  }
  // The sheet, out of the way while the prints glided, says what came of them.
  sheetAgain();
}

/** Both devices searched for in the network, and at the address typed. */
export async function searchDevices() {
  const address = laserFields().address?.trim();
  const addresses = address ? [address] : [];
  // The devices paired already don't show again among those to pair.
  let pairedOnly = false;
  const found = await laserCall(
    "laser.searching",
    async () => {
      const answer = foundDevices(
        await Promise.all([
          window.app.laser.discover(addresses),
          window.app.cutter.discover(addresses),
          window.app.printer.discover(addresses),
        ]),
      );
      if (!(answer.ok && laserState)) {
        return answer;
      }
      const fresh = unpaired(answer.value, laserState.statuses);
      pairedOnly = fresh.length === 0 && answer.value.length > 0;
      return { ok: true as const, value: fresh };
    },
    (devices) =>
      devices.length > 0
        ? ""
        : text(pairedOnly ? "laser.allPaired" : "laser.noneFoundAny"),
  );
  if (found) {
    showLaser({ found });
  }
}

/** Sets the drawing up for a device, as one step, and shows what it does. */
export function useDevice(device: SheetDevice) {
  // The plate shown is made on the device; the first, the whole drawing.
  const edit = current ? plateDeviceEdit(current, plateShown, device) : null;
  if (edit) {
    // The view shows all of the new artboard.
    void commit(edit).then(fitArtboard);
  }
  showLaser({ device, adding: false, message: "", failed: false });
}

/** Pairs a device by its button; once paired, the drawing is set up for it. */
export async function pairDevice(found: FoundLaser, device: SheetDevice) {
  const status = await laserCall(
    "laser.pressButton",
    () => deviceCalls(device).pair(found),
    (paired) =>
      text("laser.paired", {
        name: paired.name ?? found.name,
        ip: paired.ip ?? found.ip,
      }),
    { device: DEVICE_NAMES[device] },
    device,
  );
  if (status && laserState) {
    const { message } = laserState;
    useDevice(device);
    showLaser({ message, found: [] });
  }
}

/**
 * A scan that the O1 or the C1 runs shows on the canvas, step by step, whether the
 * window's button or the chat started it, until it ends.
 */
function showScanLook(device: ScanDevice, progress: ScanProgress | null) {
  let bar = document.querySelector<HTMLElement>("#scan-look");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "scan-look";
    bar.setAttribute("role", "status");
    bar.innerHTML = `<span class="ring" aria-hidden="true"></span><span class="title"></span><progress max="1"></progress>`;
    canvas.parentElement?.append(bar);
  }
  bar.hidden = progress === null;
  if (progress) {
    (bar.querySelector(".title") as HTMLElement).textContent = scanProgressText(
      progress,
      locale,
      device,
    );
    (bar.querySelector("progress") as HTMLProgressElement).value =
      progress.done / Math.max(1, progress.of);
  }
}

export function wireDevices(): void {
  window.app.onLaserButton(() =>
    showLaser({ message: text("laser.pressButton", { device: "X1" }) }),
  );
  window.app.onCutterButton(() =>
    showLaser({ message: text("laser.pressButton", { device: "C1" }) }),
  );
  window.app.onPrinterButton(() =>
    showLaser({ message: text("laser.pressButton", { device: "O1" }) }),
  );
  void window.app.laser.status().then((status) => {
    setLivePaired(status.paired);
    showLiveControls();
  });
  // A scan says each step on the canvas, and in the sheet where it waits for it.
  window.app.onScanProgress((device, progress) => {
    showScanLook(device, progress);
    if (progress && laserState?.busy) {
      showLaser({ message: scanProgressText(progress, locale, device) });
    }
  });
  // The detail photo says how far it is after each photo, while it runs.
  window.app.onMosaicProgress((done, of) => {
    if (laserState?.busy) {
      showLaser({
        mosaic: { done, of },
        message: text("laser.mosaicProgress", { done, of }),
      });
    }
  });
  laserForm.addEventListener("change", (event) => {
    const field = event.target as HTMLInputElement | HTMLSelectElement;
    if (field.name === "material") {
      // The material chosen is the drawing's, as in the layers panel, as one step; the
      // sheet draws itself again once the document changed, the thickness following.
      // A choice that changes nothing goes back to the drawing's material.
      const said = chooseMaterial(field.value);
      if (said && laserState) {
        setLaserState({ ...laserState, message: said, failed: false });
      } else {
        showLaser(laserFields());
      }
      return;
    }
    // What Cut around print takes for print, which the sheet keeps while it is open.
    if (field.name === "printLight" || field.name === "printBurns") {
      if (laserState) {
        setLaserState({
          ...laserState,
          [field.name]: (field as HTMLInputElement).checked,
        });
      }
      return;
    }
    // The boxes that show the photo and what was found on it are the toggles of the
    // status bar; the one that keeps the photo is a step of the drawing.
    if (field.name === "shown" || field.name === "found") {
      showBed({
        [field.name === "shown" ? "photo" : "found"]: (
          field as HTMLInputElement
        ).checked,
      });
      return;
    }
    const bed = bedToggled(
      current?.bed,
      field.name,
      (field as HTMLInputElement).checked,
    );
    if (bed) {
      void commit({
        label: "Change the bed photo",
        operations: [{ type: "set-bed", bed }],
      });
    }
  });
}
