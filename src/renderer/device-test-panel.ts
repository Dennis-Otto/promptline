/**
 * The panel of the guided test of the devices, beside the canvas, so that the photos and
 * the scans of a step stay in sight and a click reaches them: the list of the tests with
 * what is done and what is open, what a test is about before it begins, and one step after
 * the other, large enough to read beside a machine, with the button that runs its command,
 * a warning before a device moves, cuts or prints, and its answers. Plain functions, so
 * that the tests run them without a page; index.ts wires them, and runs each command by
 * the same calls as the window's own buttons, with the same questions.
 */
import {
  Check,
  ChevronLeft,
  Circle,
  type IconNode,
  Play,
  SkipForward,
  TriangleAlert,
  X,
} from "lucide";
import { DEVICE_TESTS } from "../shared/device-test-list.ts";
import { dayText } from "../shared/device-test-report.ts";
import {
  commandName,
  DEVICE_MARKS,
  type DeviceTest,
  type DeviceTestsState,
  nextTest,
  type StepView,
  said,
  stepView,
  TEST_DEVICES,
  TEST_STAGES,
  type TestAnswer,
  type TestDevice,
  type TestRun,
  testCount,
  testDoes,
  testsFor,
} from "../shared/device-tests.ts";
import { type Locale, type MessageKey, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { iconOfSize } from "./page.ts";

/** What the panel shows besides what the main process keeps. */
export interface DeviceTestPanel {
  readonly state: DeviceTestsState;
  /** Whether each device is paired. */
  readonly paired: Readonly<Record<TestDevice, boolean>>;
  /** What Promptline says while a command of the step runs; null while none does. */
  readonly doing: string | null;
  /** Whether a photo or a scan lies under the drawing, which an answer may keep. */
  readonly photo: boolean;
  /** What the user typed and ticked in the step. */
  readonly note: string;
  readonly keepPhoto: boolean;
  /** What the panel says of its last button, such as that the report is copied. */
  readonly message: string;
}

const ICONS: Readonly<Record<TestAnswer | "open", IconNode>> = {
  works: Check,
  fails: X,
  skipped: SkipForward,
  open: Circle,
};

/** The command that the step under way runs; null where it runs none. */
export function stepRun(state: DeviceTestsState): TestRun | null {
  const { now } = state;
  const test = DEVICE_TESTS.find((each) => each.id === now?.test);
  return (now && test?.steps[now.step - 1]?.run) ?? null;
}

/** A button of the panel, by what it does. */
function button(
  act: string,
  label: string,
  kind = "",
  disabled = false,
): string {
  return `<button type="button" data-device-test="${escapeHtml(act)}" class="device-test-button${kind ? ` ${kind}` : ""}"${disabled ? " disabled" : ""}>${label}</button>`;
}

/** The head of the panel: the way back to the list, and the button that ends the guide for now. */
function headHtml(locale: Locale, list: boolean): string {
  const text = textOf(locale);
  const close = escapeHtml(text("deviceTest.close"));
  return `<header>${
    list
      ? `<h2 id="device-test-title">${escapeHtml(text("deviceTest.title"))}</h2>`
      : button(
          "list",
          `${iconOfSize(ChevronLeft, 18)}<span id="device-test-title">${escapeHtml(text("deviceTest.list"))}</span>`,
          "device-test-back",
        )
  }<button type="button" data-device-test="close" class="device-test-button device-test-close" title="${close}" aria-label="${close}">${iconOfSize(X, 18)}</button></header>`;
}

/** The devices to test, each with whether it is paired, and the button that pairs it. */
function devicesHtml(panel: DeviceTestPanel, locale: Locale): string {
  const text = textOf(locale);
  const rows = TEST_DEVICES.map((device) => {
    const chosen = panel.state.devices.includes(device);
    const paired = panel.paired[device];
    const name = device.toUpperCase();
    return (
      `<li class="device-test-device"><label><input type="checkbox" name="device" value="${device}"${chosen ? " checked" : ""}> <b>${name}</b> ` +
      `<span class="hint">${escapeHtml(text(paired ? "deviceTest.paired" : "laser.notPaired"))}</span></label>` +
      (chosen && !paired
        ? button(
            `pair:${device}`,
            escapeHtml(text("deviceTest.pair", { device: name })),
            "device-test-small",
          )
        : "") +
      "</li>"
    );
  }).join("");
  return `<fieldset class="device-test-devices"><legend>${escapeHtml(text("deviceTest.devices"))}</legend><ul class="device-test-list">${rows}</ul></fieldset>`;
}

/** The list of the tests: how far the user is, the button that goes on, and each test with its answer. */
function listHtml(panel: DeviceTestPanel, locale: Locale): string {
  const text = textOf(locale);
  const say = (key: MessageKey, values = {}) => escapeHtml(text(key, values));
  const { results, now, devices } = panel.state;
  const tests = testsFor(DEVICE_TESTS, devices);
  const count = testCount(tests, results);
  // The test under way, else the first that is open.
  const under = tests.find((test) => test.id === now?.test);
  const next = under ?? nextTest(tests, results);
  const begun = under !== undefined || Object.keys(results).length > 0;
  const on = next
    ? button(
        `show:${next.id}`,
        `${say(begun ? "deviceTest.goOn" : "deviceTest.begin")}: ${escapeHtml(said(next.title, locale))}`,
        "device-test-large primary",
      )
    : `<p class="device-test-done">${say("deviceTest.allDone")}</p>`;
  const stages = TEST_STAGES.map((stage) => {
    const rows = tests
      .filter((test) => test.stage === stage)
      .map((test) => {
        const answer = results[test.id]?.answer ?? "open";
        return (
          `<li><button type="button" data-device-test="show:${test.id}" class="device-test-button device-test-row ${answer}">` +
          `<span class="device-test-state">${iconOfSize(ICONS[answer], 16)}</span>` +
          `<span class="device-test-name">${escapeHtml(said(test.title, locale))}</span>` +
          `<span class="device-test-meta">${test.devices.map((device) => device.toUpperCase()).join(" + ")} · ${say("deviceTest.minutes", { minutes: test.minutes })} · ${say(`deviceTest.state.${answer}`)}</span></button></li>`
        );
      })
      .join("");
    return `<h3>${say(`deviceTest.stage.${stage}`)}</h3><ol class="device-test-list">${rows}</ol>`;
  }).join("");
  return (
    `${headHtml(locale, true)}<div class="device-test-body">` +
    `<p>${say("deviceTest.intro")}</p>${devicesHtml(panel, locale)}` +
    `<p class="device-test-count">${say("deviceTest.count", { ...count })}${count.failed > 0 ? ` · ${say("deviceTest.countFailed", { ...count })}` : ""}</p>` +
    `<progress max="${Math.max(1, count.of)}" value="${count.done}"></progress>${on}${messageHtml(panel)}${stages}` +
    `<div class="device-test-foot">${button("copy", say("deviceTest.copy"))}${button("save", say("deviceTest.save"))}</div></div>`
  );
}

/** What the panel says of its last button. */
function messageHtml(panel: DeviceTestPanel): string {
  return panel.message
    ? `<p class="device-test-message" role="status">${escapeHtml(panel.message)}</p>`
    : "";
}

/** What a test is about, before its first step. */
function aboutHtml(
  panel: DeviceTestPanel,
  test: DeviceTest,
  locale: Locale,
): string {
  const text = textOf(locale);
  const say = (key: MessageKey, values = {}) => escapeHtml(text(key, values));
  const result = panel.state.results[test.id];
  const part = (key: MessageKey, words: string) =>
    `<h3>${say(key)}</h3><p>${escapeHtml(words)}</p>`;
  const marks = test.marks
    .filter((mark) => DEVICE_MARKS[mark].shown)
    .map((mark) => commandName(DEVICE_MARKS[mark].label, locale));
  const does = testDoes(test);
  return (
    `${headHtml(locale, false)}<div class="device-test-body">` +
    `<h2>${escapeHtml(said(test.title, locale))}</h2>` +
    `<p class="device-test-meta">${test.devices.map((device) => device.toUpperCase()).join(" + ")} · ${say("deviceTest.minutes", { minutes: test.minutes })}</p>` +
    `<p class="device-test-say">${escapeHtml(said(test.what, locale))}</p>` +
    `<p class="${does ? "device-test-warning" : "hint"}">${does ? iconOfSize(TriangleAlert, 20) : ""}<span class="device-test-words">${say(`deviceTest.does.${does ?? "none"}`)}</span></p>` +
    part("deviceTest.needs", said(test.needs, locale)) +
    part("deviceTest.pass", said(test.pass, locale)) +
    part("deviceTest.wrong", said(test.wrong, locale)) +
    (marks.length > 0
      ? `<p class="hint">${say("deviceTest.marks", { marks: marks.join(", ") })}</p>`
      : "") +
    (result
      ? `<p class="hint">${say("deviceTest.last", {
          state: text(`deviceTest.state.${result.answer}`),
          day: dayText(result.at, locale),
          app: result.app,
        })}${result.note ? ` ${escapeHtml(result.note)}` : ""}</p>`
      : "") +
    messageHtml(panel) +
    `<div class="device-test-answers">${button("start", say(result ? "deviceTest.startAgain" : "deviceTest.start"), "device-test-large primary")}${button("answer:skipped", say("deviceTest.skip"), "device-test-large")}</div>${
      result
        ? `<div class="device-test-foot">${button(`forget:${test.id}`, say("deviceTest.forget"))}</div>`
        : ""
    }</div>`
  );
}

/** One step of a test, with its button, what to look at and its answers. */
function stepHtml(
  panel: DeviceTestPanel,
  test: DeviceTest,
  step: StepView,
  locale: Locale,
): string {
  const text = textOf(locale);
  const say = (key: MessageKey, values = {}) => escapeHtml(text(key, values));
  const { state, doing } = panel;
  const run = stepRun(state);
  const words = state.now?.said.find((each) => each.step === step.at);
  const told =
    doing !== null
      ? `<p class="device-test-said" role="status">${doing ? escapeHtml(doing) : say("deviceTest.working")}</p>`
      : words
        ? `<p class="device-test-said${words.failed ? " refusal" : ""}" role="status"><b>${say("deviceTest.said")}:</b> ${escapeHtml(words.text)}</p>`
        : "";
  return (
    `${headHtml(locale, false)}<div class="device-test-body">` +
    `<p class="device-test-meta">${escapeHtml(step.title)} · ${step.device}</p>` +
    `<h2>${say("deviceTest.step", { at: step.at, of: step.of })}</h2>` +
    `<progress max="${step.of}" value="${step.at}"></progress>` +
    (state.drawing
      ? ""
      : `<p class="device-test-drawing"><span>${say("deviceTest.noDrawing")}</span> ${button("open", say("deviceTest.openDrawing"), "device-test-small")}</p>`) +
    `<p class="device-test-say">${escapeHtml(step.say)}</p>` +
    (step.values.length > 0
      ? `<div class="device-test-values"><p class="hint">${say("deviceTest.values")}</p>${step.values.map((line) => `<p class="device-test-line">${escapeHtml(line)}</p>`).join("")}</div>`
      : "") +
    (step.warning
      ? `<p class="device-test-warning" role="note">${iconOfSize(TriangleAlert, 20)}<span class="device-test-words">${escapeHtml(step.warning)}</span></p>`
      : "") +
    (step.run
      ? button(
          "run",
          `${iconOfSize(Play, 18)}<span>${escapeHtml(step.run)}</span>`,
          "device-test-large device-test-run",
          doing !== null,
        )
      : "") +
    // A button of a device that isn't paired yet can do nothing: the way to pair it.
    (run?.kind === "device" && !panel.paired[run.device]
      ? `<p class="device-test-drawing"><span>${run.device.toUpperCase()}: ${say("laser.notPaired")}</span> ${button(`pair:${run.device}`, say("deviceTest.pair", { device: run.device.toUpperCase() }), "device-test-small")}</p>`
      : "") +
    told +
    messageHtml(panel) +
    (step.look
      ? `<h3>${say("deviceTest.look")}</h3><p class="device-test-look">${escapeHtml(step.look)}</p>` +
        `<details><summary>${say("deviceTest.wrong")}</summary><p>${escapeHtml(said(test.wrong, locale))}</p></details>` +
        `<input type="text" name="note" maxlength="500" value="${escapeHtml(panel.note)}" placeholder="${say("deviceTest.note")}" aria-label="${say("deviceTest.note")}" autocomplete="off">` +
        (panel.photo
          ? `<label class="device-test-keep"><input type="checkbox" name="photo"${panel.keepPhoto ? " checked" : ""}> ${say("deviceTest.photo")}</label>`
          : "")
      : "") +
    `<div class="device-test-answers">${step.answers
      .map(({ answer, label }, at) =>
        button(
          `answer:${answer}`,
          `${answer === "next" ? "" : iconOfSize(ICONS[answer as TestAnswer], 18)}<span>${escapeHtml(label)}</span>`,
          `device-test-large ${answer}${at === 0 ? " primary" : ""}`,
        ),
      )
      .join(
        "",
      )}</div><div class="device-test-foot">${button("answer:back", say("deviceTest.back"))}</div></div>`
  );
}

/** The panel as HTML; empty while the guide is closed. */
export function deviceTestPanelHtml(
  panel: DeviceTestPanel,
  locale: Locale = "en",
): string {
  const { shows, now } = panel.state;
  const test = DEVICE_TESTS.find((each) => each.id === now?.test);
  if (shows === null) {
    return "";
  }
  if (shows === "list" || !test) {
    return listHtml(panel, locale);
  }
  const step = stepView(DEVICE_TESTS, now, locale);
  return step
    ? stepHtml(panel, test, step, locale)
    : aboutHtml(panel, test, locale);
}
