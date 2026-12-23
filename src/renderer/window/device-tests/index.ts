/**
 * The tests of a device, step by step.
 */

import type { StepAnswer, TestDevice } from "../../../shared/device-tests.ts";
import { documentMaterial } from "../../../shared/document/look.ts";
import { projectSteps } from "../../../shared/document/steps.ts";
import type { CommandId } from "../../commands.ts";
import { text } from "../../language.ts";
import { laserSheetState, machineDevice } from "../../laser-sheet.ts";
import { passAct } from "../../pass-stack.ts";
import { runLaser } from "../device-actions/index.ts";
import {
  actInTests,
  deviceStatuses,
  pairedForTests,
  setTestMessage,
  setTestNote,
  setTestPhoto,
  showLaser,
  showTests,
  takeTests,
  testDoing,
  testNote,
  testPhoto,
  testSection,
} from "../device-sheet/index.ts";
import { openLaserSheet } from "../devices/index.ts";
import { documents } from "../documents/index.ts";
import { laserForm, laserSheet } from "../elements/index.ts";
import { showInspector } from "../inspector/index.ts";
import { testPanel } from "../later/index.ts";
import { endMeasurePick } from "../measure/index.ts";
import { runCommand } from "../palette/index.ts";
import { showPanel } from "../panels/index.ts";
import { passDo } from "../pass-actions/index.ts";
import { passUiNow } from "../pass-pictures/index.ts";
import {
  current,
  library,
  measurePicking,
  passUi,
  selection,
  setLaserState,
  setSelection,
  setTestRuns,
  tests,
  testsShown,
} from "../state/index.ts";
import { repaint } from "../view/index.ts";

/** Runs the command of the step under way, by the same call as the window's own button. */
async function runTestStep(): Promise<void> {
  const run = tests && testPanel.stepRun(tests);
  if (!run) {
    return;
  }
  setTestMessage("");
  if (run.kind === "device") {
    // The sheet of the devices on the device of the step, which stays closed: the
    // panel says what it says.
    laserSheet.close();
    const statuses = await deviceStatuses();
    laserForm.innerHTML = "";
    setLaserState({
      ...laserSheetState(
        statuses,
        current ? documentMaterial(current) : null,
        run.device,
        library.materials,
      ),
      adding: false,
    });
    showLaser();
    setTestRuns(true);
    if (run.device === "x1" && !statuses.x1.paired) {
      // The sheet of an X1 that isn't paired has none of its fields, nor its buttons.
      showLaser({
        message: `X1: ${text("laser.notPaired")}`,
        failed: true,
      });
      return;
    }
    runLaser(run.action);
    return;
  }
  if (run.kind === "job") {
    // The main process asks first where a step before it isn't done, as on the bar.
    const step = current
      ? projectSteps(current).find(
          (each) => machineDevice(each.device) === run.device,
        )
      : undefined;
    if (step) {
      await window.app.workflow({ type: "open-step", key: step.key });
    }
    return;
  }
  if (run.kind === "pass") {
    const picture = Object.values(current?.objects ?? {}).find(
      (object) => object.kind === "image" && object.passes,
    );
    if (picture?.kind === "image" && current) {
      setSelection([picture.id]);
      showPanel("inspector");
      showInspector(current, selection);
      repaint();
      await passDo(picture, passAct(picture, `pass:${run.act}`, passUiNow()));
      // What aligning said; opening a print says nothing.
      if (passUi.note && run.act === "align") {
        await actInTests({ do: "said", text: passUi.note, failed: false });
      }
    }
    return;
  }
  runCommand(run.id as CommandId);
}

/** Begins the test shown: its drawing in front first, for which it waits while the chat works in another. */
async function startTest(): Promise<void> {
  const waits = setTimeout(() => {
    setTestMessage(text("deviceTest.waits"));
    showTests();
  }, 800);
  const there = await window.app.deviceTests
    .open()
    .finally(() => clearTimeout(waits));
  setTestMessage(there ? "" : text("deviceTest.waits"));
  if (there && tests?.now?.step === 0) {
    await actInTests({ do: "answer", answer: "next" });
  } else {
    showTests();
  }
}

export function wireDeviceTests(): void {
  testSection.addEventListener("click", (event) => {
    const act = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-device-test]",
    )?.dataset.deviceTest;
    if (!act) {
      return;
    }
    const [what, of] = act.split(":") as [string, string | undefined];
    if (what === "list" || what === "close") {
      void actInTests({ do: what });
    } else if (what === "show" && of) {
      void actInTests({ do: "show", test: of });
    } else if (what === "forget" && of) {
      void actInTests({ do: "forget", test: of });
    } else if (what === "answer") {
      // A command that still waits for a click on the canvas is given up with its step.
      if (measurePicking) {
        endMeasurePick();
      }
      void actInTests({
        do: "answer",
        answer: of as StepAnswer,
        note: testNote,
        photo: testPhoto,
      });
    } else if (what === "start" || what === "open") {
      void startTest();
    } else if (what === "run") {
      void runTestStep();
    } else if (what === "pair") {
      // Paired in the sheet of the devices, by the button on the device.
      void openLaserSheet().then(() => runLaser("add"));
    } else if (what === "copy" || what === "save") {
      void window.app.deviceTests.report(what).then((went) => {
        setTestMessage(
          went === true
            ? text(what === "copy" ? "deviceTest.copied" : "deviceTest.saved")
            : (went ?? ""),
        );
        showTests();
      });
    }
  });
  testSection.addEventListener("input", (event) => {
    const field = event.target as HTMLInputElement;
    if (field.name === "note") {
      setTestNote(field.value);
    } else if (field.name === "photo") {
      setTestPhoto(field.checked);
    } else if (field.name === "device") {
      const devices = [
        ...testSection.querySelectorAll<HTMLInputElement>('[name="device"]'),
      ]
        .filter((each) => each.checked)
        .map((each) => each.value as TestDevice);
      void actInTests({ do: "devices", devices });
    }
  });
  // A device paired or removed in the sheet shows in the panel; a photo that a step took
  // offers to be kept with its answer.
  laserSheet.addEventListener("close", () => {
    if (testsShown()) {
      void pairedForTests().then(showTests);
    }
  });
  documents.follow(() => {
    if (testsShown() && testDoing === null) {
      showTests();
    }
  });
  window.app.onDeviceTests((state) => void takeTests(state));
  void window.app.deviceTests.state().then(takeTests);
}
