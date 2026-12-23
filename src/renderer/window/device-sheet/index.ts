/**
 * The sheet of the devices as it stands now, with the tests of a device in it.
 */

import type { LaserAnswer } from "../../../main/x1/ipc.ts";
import type {
  DeviceTestsState,
  TestAction,
} from "../../../shared/device-tests.ts";
import { markGroups } from "../../../shared/document/align-marks.ts";
import type { BedCamera } from "../../../shared/document/bed.ts";
import { freeHolders } from "../../../shared/document/bed-shapes.ts";
import { chosenMaterial } from "../../../shared/document/material-library.ts";
import { bedPlate, plateNameOf } from "../../../shared/document/model.ts";
import {
  type PlateSummary,
  plateSummaries,
  platesOf,
} from "../../../shared/document/plates.ts";
import type { MessageKey } from "../../../shared/i18n.ts";
import { liveIdle } from "../../../shared/live.ts";
import { plainReason } from "../../failure.ts";
import { locale, text } from "../../language.ts";
import {
  type DeviceStatuses,
  followedMaterial,
  type LaserSheetState,
  laserProblemText,
  laserSheetHtml,
  type SheetDevice,
  sheetFields,
} from "../../laser-sheet.ts";
import { livePanelHtml } from "../../live-view.ts";
import { PanelRedraw } from "../../panel-redraw.ts";
import { plateWhat } from "../../plate-bar.ts";
import { stillThere } from "../../tools/select.ts";
import { laserForm, laserSheet } from "../elements/index.ts";
import { drawPanel } from "../focus/index.ts";
import { showInspector } from "../inspector/index.ts";
import { keepProblem } from "../kit/index.ts";
import { testPanel, testPanelLoaded } from "../later/index.ts";
import { showLayers } from "../layers/index.ts";
import {
  liveBar,
  liveInput,
  livePaired,
  liveSheet,
  mountLivePicture,
  postLive,
  setLivePaired,
  setLivePanelShown,
  showLiveControls,
  syncLive,
} from "../live-video/index.ts";
import { setSheetAfterMosaic, sheetAfterMosaic } from "../nesting/index.ts";
import { plateShown } from "../plates/index.ts";
import { leaveStart } from "../start-page/index.ts";
import {
  bedView,
  current,
  deviceMarks,
  documentMachine,
  laserState,
  library,
  liveCamera,
  liveInSheet,
  liveOnCanvas,
  liveStatus,
  selection,
  setDeviceMarks,
  setLaserState,
  setLiveCamera,
  setLiveInSheet,
  setLiveOnCanvas,
  setLiveStatus,
  setTestRuns,
  setTests,
  testRuns,
  tests,
  testsShown,
} from "../state/index.ts";
import { fitArtboard, liveRedraw, onPlateChosen } from "../view/index.ts";

/** The status of each device, as the main process says it now. */
export async function deviceStatuses(): Promise<DeviceStatuses> {
  const [x1, c1, o1] = await Promise.all([
    window.app.laser.status(),
    window.app.cutter.status(),
    window.app.printer.status(),
  ]);
  setLivePaired(x1.paired);
  if (!livePaired) {
    setLiveOnCanvas(false);
    setLiveInSheet(false);
  }
  syncLive();
  return { x1, c1, o1 };
}

const laserRedraw = new PanelRedraw();

/** What the sheet shows: a device, or the pairing of one. */
let laserShows = "";

/**
 * Shows the sheet of the devices again, with changes. What is typed into it meanwhile,
 * such as an address while the search still runs, stays, and so does the focus.
 */
export function showLaser(changes: Partial<LaserSheetState> = {}) {
  if (!laserState) {
    return;
  }
  // The picker shows the drawing's material, as the layers panel does, and the
  // thickness follows it where it changed.
  const chosen = current
    ? chosenMaterial(current, library.materials, locale)
    : null;
  setLaserState(
    followedMaterial(
      { ...laserState, ...laserFields(), ...changes },
      chosen?.id ?? null,
      library.materials,
    ),
  );
  const plates = current ? platesOf(current) : 1;
  const live = liveSheet();
  const html = laserSheetHtml(
    // The holders that no area keeps free yet, whose button keeps them free; the live
    // picture where it is open.
    {
      ...laserState,
      openHolders: current ? freeHolders(current).length : 0,
      live,
      marks: deviceMarks,
    },
    current?.bed,
    locale,
    documentMachine(),
    current && plates > 1
      ? {
          at: plateShown,
          of: plates,
          what: plateWhat(
            plateSummaries(current)[plateShown] as PlateSummary,
            locale,
          ),
          name: plateNameOf(current, plateShown),
          ...(current.bed?.photo ? { bed: bedPlate(current) } : {}),
        }
      : undefined,
    library.materials,
    chosen,
    bedView,
    current ? markGroups(current).length > 0 : false,
  );
  const shows = laserState.adding ? "adding" : laserState.device;
  drawPanel(laserRedraw, laserForm, shows === laserShows, () => {
    laserForm.innerHTML = html;
  });
  laserShows = shows;
  setLivePanelShown(live ? livePanelHtml(live, locale) : "");
  mountLivePicture();
  tellTest(laserState);
}

/** What the fields of the sheet say now, kept when it draws again. */
export function laserFields(): Partial<LaserSheetState> {
  const values: Record<string, string> = {};
  for (const field of laserForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input:not([type=checkbox]), select")) {
    values[field.name] = field.value;
  }
  return sheetFields(values);
}

/** Runs a call of a device while the sheet says what it does, and shows its answer. */
export async function laserCall<T>(
  doing: MessageKey,
  call: () => Promise<LaserAnswer<T>>,
  done: (value: T) => string,
  values: Record<string, string> = {},
  device: SheetDevice = laserState?.device ?? "x1",
): Promise<T | null> {
  if (!laserState) {
    return null;
  }
  showLaser({
    ...laserFields(),
    busy: true,
    message: text(doing, values),
    failed: false,
  });
  let answer: LaserAnswer<T>;
  try {
    answer = await call();
  } catch (error) {
    // The sheet says what failed, and its buttons work again.
    keepProblem(error);
    showLaser({ busy: false, message: plainReason(error), failed: true });
    return null;
  }
  if (laserState) {
    setLaserState({ ...laserState, busy: false });
  }
  const statuses = await deviceStatuses();
  showLaser(
    answer.ok
      ? { statuses, message: done(answer.value), failed: false }
      : {
          statuses,
          message: laserProblemText(answer, locale, device),
          failed: true,
        },
  );
  return answer.ok ? answer.value : null;
}

/**
 * The sheet again, where it gave way to the canvas, as for the photos and the prints that
 * landed there or a click on it; not where the guide of the tests runs the command, whose
 * panel says what came of it.
 */
export function sheetAgain() {
  if (sheetAfterMosaic && laserState && !laserSheet.open && !testRuns) {
    laserSheet.showModal();
  }
  setSheetAfterMosaic(false);
}

// The guided test of the devices: its panel beside the canvas, whose steps run the
// window's own commands, with the questions that these ask before a device moves. The
// main process keeps where it stands, and the answers of the phone come through it.
export const testSection = document.querySelector(
  "#device-test",
) as HTMLElement;

/** What the panel shows besides: what a command does now, and what the user typed and ticked. */
export let testDoing: string | null = null;

export let testNote = "";
export function setTestNote(value: typeof testNote): void {
  testNote = value;
}

export let testPhoto = false;
export function setTestPhoto(value: typeof testPhoto): void {
  testPhoto = value;
}

export let testMessage = "";
export function setTestMessage(value: typeof testMessage): void {
  testMessage = value;
}

/** The step that the panel shows, and whether each device is paired. */
let testShown = "";

let testPaired = { x1: false, c1: false, o1: false };

/** Takes how the tests stand: the marks of the window by them, and the panel. */
export async function takeTests(state: DeviceTestsState): Promise<void> {
  const marked = JSON.stringify(state.marks) !== JSON.stringify(deviceMarks);
  setTests(state);
  if (marked) {
    setDeviceMarks(state.marks);
    if (laserSheet.open) {
      showLaser(laserFields());
    }
    if (current) {
      showLayers(current);
      showInspector(current, stillThere(current, selection));
    }
  }
  if (state.shows !== null) {
    await testPanelLoaded();
  }
  showTests();
}

/** Does something in the guide, and shows how it stands then. */
export async function actInTests(action: TestAction): Promise<void> {
  const opens = !testsShown();
  if (action.do === "list" && opens) {
    await pairedForTests();
  }
  await takeTests(await window.app.deviceTests.act(action));
  if (opens !== !testsShown()) {
    fitArtboard();
  }
}

export async function pairedForTests(): Promise<void> {
  const { x1, c1, o1 } = await deviceStatuses();
  testPaired = { x1: x1.paired, c1: c1.paired, o1: o1.paired };
}

/** The panel of the tests as it is now, what is typed into its field kept. */
export function showTests() {
  const { now, shows } = tests ?? { now: null, shows: null };
  document.body.classList.toggle("device-testing", shows !== null);
  testSection.hidden = shows === null;
  if (!tests || shows === null) {
    testSection.innerHTML = "";
    testShown = "";
    setTestRuns(false);
    testDoing = null;
    return;
  }
  if (tests.drawing) {
    leaveStart();
  }
  const shown = shows === "test" && now ? `${now.test} ${now.step}` : "list";
  if (shown !== testShown) {
    // Another step: the words that the test has so far, and nothing of the last command.
    testShown = shown;
    testNote = now?.note ?? "";
    testPhoto = false;
    testMessage = "";
    setTestRuns(false);
    testDoing = null;
    testSection.scrollTop = 0;
    testSection.focus({ preventScroll: true });
  }
  const typing = document.activeElement?.closest("#device-test input");
  const field = typing instanceof HTMLInputElement ? typing : null;
  const caret = field?.type === "text" ? field.selectionStart : null;
  const scrolled = testSection.querySelector(".device-test-body")?.scrollTop;
  testSection.innerHTML = testPanel.deviceTestPanelHtml(
    {
      state: tests,
      paired: testPaired,
      doing: testDoing,
      photo: current?.bed?.photo !== undefined,
      note: testNote,
      keepPhoto: testPhoto,
      message: testMessage,
    },
    locale,
  );
  testSection.querySelector(".device-test-body")?.scrollTo(0, scrolled ?? 0);
  if (field) {
    const again = testSection.querySelector<HTMLInputElement>(
      `input[name="${field.name}"]`,
    );
    again?.focus({ preventScroll: true });
    again?.setSelectionRange?.(caret, caret);
  }
}

/** What a device says as the command of a step ran goes to the step, once it is done; while it runs, the panel says it. */
function tellTest(state: LaserSheetState) {
  if (!testRuns) {
    return;
  }
  testDoing = state.busy ? state.message : null;
  if (!state.busy && state.message) {
    void actInTests({
      do: "said",
      text: state.message,
      failed: state.failed,
    });
  } else {
    showTests();
  }
}

export function wireDeviceSheet(): void {
  onPlateChosen(() => {
    if (laserSheet.open) {
      showLaser();
    }
  });
  window.app.onLiveState((status) => {
    const moved =
      JSON.stringify(status.place ?? null) !==
      JSON.stringify(liveStatus.place ?? null);
    setLiveStatus(status);
    if (moved) {
      postLive({ kind: "place", place: status.place ?? null });
    }
    // The camera is everyone's: where a phone chose the other one, the window shows it too.
    if (status.camera && status.camera !== liveCamera) {
      setLiveCamera(status.camera);
      syncLive();
      if (laserSheet.open && liveInSheet) {
        showLaser();
      }
    }
    showLiveControls();
    liveRedraw();
  });
  liveBar.addEventListener("click", (event) => {
    const action = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-live]",
    )?.dataset.live;
    if (action === "again") {
      syncLive(true);
      return;
    }
    if (action === "stop") {
      setLiveOnCanvas(false);
    } else if (action?.startsWith("camera:")) {
      setLiveCamera(action.slice(7) as BedCamera);
    } else {
      return;
    }
    syncLive();
    if (laserSheet.open) {
      showLaser();
    }
    liveRedraw();
  });
  // Nobody at it for 10 minutes: the live video stops by itself.
  setInterval(() => {
    if (
      (liveOnCanvas || liveInSheet) &&
      liveIdle(liveInput, performance.now())
    ) {
      setLiveOnCanvas(false);
      setLiveInSheet(false);
      syncLive();
      if (laserSheet.open) {
        showLaser();
      }
      liveRedraw();
    }
  }, 15_000);
}
