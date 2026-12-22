/**
 * The guided test of the user's devices: what a test is made of, what hangs on it, and
 * what became of it, for the window, the phone, the chat and the main process that keeps
 * the results. The tests themselves are data of their own in device-test-list.ts. Many
 * functions for the X1, the C1 and the O1 were built on recorded or made-up answers and
 * carry a mark, Experimental: a test that the user passed on their own device takes it
 * away on this computer, and one that failed says so there. Nothing here moves, cuts or
 * prints: a step names a command of the window, which asks before a device moves as it
 * always does, and a job is started by the user in xTool Studio or at the machine.
 */
import {
  C1_TOOL_INFO,
  type C1Settings,
  type C1Tool,
} from "./document/c1-tools.ts";
import { formatNumber, type Locale, type MessageKey, textOf } from "./i18n.ts";

/** The devices that a test runs on. */
export const TEST_DEVICES = ["x1", "c1", "o1"] as const;
export type TestDevice = (typeof TEST_DEVICES)[number];

/**
 * How far a test goes, in the order that the user makes them: it only looks, with
 * nothing that moves; the device moves, and nothing is cut or printed; it makes
 * something of material.
 */
export const TEST_STAGES = ["look", "move", "make"] as const;
export type TestStage = (typeof TEST_STAGES)[number];

/** Words of a test in both languages, which may name a text of the window as {laser.measure}. */
export type Said = Readonly<Record<Locale, string>>;

/** The words in a language, each text of the window that they name put in, its dots left out. */
export function said(words: Said, locale: Locale): string {
  return words[locale].replace(/\{([\w.-]+)\}/g, (_whole, key: string) =>
    commandName(key as MessageKey, locale),
  );
}

/**
 * What carries the mark Experimental until it ran on a real device: its name in the
 * window, and whether the window shows the mark, else only the documentation says it.
 */
export const DEVICE_MARKS = {
  "x1-height": { label: "laser.measure", shown: true },
  "x1-photo-height": { label: "laser.captureMeasured", shown: true },
  "x1-detail": { label: "laser.captureMosaic", shown: true },
  "x1-on-material": { label: "laser.onMaterial", shown: true },
  "x1-marks": { label: "laser.alignMarks", shown: true },
  "x1-live": { label: "laser.live", shown: false },
  "x1-rotary": { label: "machine.x1-rotary", shown: true },
  "x1-crystal": { label: "crystal.export", shown: false },
  "c1-scan": { label: "laser.startScan", shown: true },
  "c1-marks": { label: "laser.alignMarks", shown: true },
  "c1-outline": { label: "laser.o1Trace", shown: false },
  "c1-fine-cut": { label: "c1.tool.fine-cut", shown: false },
  "c1-deep-cut": { label: "c1.tool.deep-cut", shown: false },
  "c1-knife": { label: "c1.tool.knife", shown: false },
  "c1-rotary": { label: "c1.tool.rotary", shown: false },
  "c1-ultrasonic": { label: "c1.tool.ultrasonic", shown: false },
  "c1-chop": { label: "c1.tool.ultrasonic-chop", shown: true },
  "c1-bleed": { label: "c1.bleed", shown: false },
  "c1-pen": { label: "c1.tool.pen-line", shown: false },
  "c1-foil": { label: "c1.tool.foil-line", shown: false },
  "c1-vinyl": { label: "inspector.vinyl", shown: false },
  "c1-iron-on": { label: "layers.ironOn", shown: false },
  "c1-iron-template": { label: "inspector.ironTemplate", shown: false },
  "o1-scan": { label: "laser.startScan", shown: true },
  "o1-trace": { label: "laser.o1Trace", shown: true },
  "o1-blanks": { label: "laser.o1Blanks", shown: true },
  "o1-parts": { label: "laser.o1Parts", shown: true },
  "o1-jig": { label: "laser.o1Jig", shown: true },
  "o1-jig-fill": { label: "laser.o1JigFill", shown: true },
  "o1-passes": { label: "pass.title", shown: true },
  "o1-rotary": { label: "machine.o1-rotary", shown: false },
} as const satisfies Readonly<
  Record<string, { readonly label: MessageKey; readonly shown: boolean }>
>;
export type DeviceMark = keyof typeof DEVICE_MARKS;

/** The drawings that the tests take, which Promptline makes itself in a tab of their own. */
export const TEST_DESIGNS = [
  // Empty ones for each device, which take its photos and scans.
  "x1",
  "c1",
  "o1",
  "label",
  "cross",
  "crystal",
  "parts",
  "logo",
  "acrylic",
  "cup",
  "cup-x1",
  "marks-x1",
  "marks-c1",
  "stickers",
  "vinyl",
  "iron",
  "envelope",
  "card",
  "blade-fine-cut",
  "blade-deep-cut",
  "blade-knife",
  "blade-rotary",
  "blade-ultrasonic",
  "blade-chop",
] as const;
export type TestDesign = (typeof TEST_DESIGNS)[number];

/** What the button of a step runs, each a command that the window has anyway. */
export type TestRun = {
  /** What the button says: the name that the command has in the window. */
  readonly label: MessageKey;
} & (
  | {
      /** A button of the sheet of the devices, on a device of it. */
      readonly kind: "device";
      readonly device: TestDevice;
      readonly action: string;
    }
  | {
      /** A command of the search, by its id. */
      readonly kind: "command";
      readonly id: string;
    }
  | {
      /** The job of one device of the plate alone, in xTool Studio, as the bar of the steps opens it. */
      readonly kind: "job";
      readonly device: TestDevice;
    }
  | {
      /** A button of the prints of the picture on the O1, as the inspector has it: align, or open:2 for the third. */
      readonly kind: "pass";
      readonly act: string;
    }
);

/**
 * What a step has the device do: it moves; it should refuse and not move, which the
 * user watches with their hands off; or it cuts, engraves or prints a job that the user
 * starts.
 */
export type TestDoes = "moves" | "refuses" | "makes";

/** One step of a test, as the guide shows it: one thing to do, and what to look at. */
export interface TestStep {
  readonly say: Said;
  /** What to look at: the step is answered by Works or Doesn't work; without it, by Next. */
  readonly look?: Said;
  /** Whether it asks if the user has a tool or a material: Skip leaves the test out. */
  readonly have?: true;
  readonly run?: TestRun;
  readonly does?: TestDoes;
  /** The device that it is about; that of its command, else the first of the test, unless given. */
  readonly device?: TestDevice;
  /** The blade of the C1 whose values the file of the step sets, which the guide lists. */
  readonly blade?: TestBlade;
}

/** One test: its device, what it tests, what it takes, its steps, and what hangs on it. */
export interface DeviceTest {
  readonly id: string;
  /** The device that it tests, then others that it needs. */
  readonly devices: readonly [TestDevice, ...TestDevice[]];
  readonly stage: TestStage;
  readonly title: Said;
  /** What it tests, in a sentence. */
  readonly what: Said;
  /** The material and the tools that it takes. */
  readonly needs: Said;
  /** How long it takes, about. */
  readonly minutes: number;
  /** The drawing that it runs in. */
  readonly design: TestDesign;
  readonly marks: readonly DeviceMark[];
  /** What a pass looks like, and what may go wrong. */
  readonly pass: Said;
  readonly wrong: Said;
  readonly steps: readonly [TestStep, ...TestStep[]];
}

/**
 * What the test files of the blades of the C1 run with: a cut through, and for the
 * fine-point blade, the only one whose half cut xTool Studio has, a kiss cut as well.
 * Careful values to start with, by the kind of blade and of material, not xTool's own
 * and not yet tried: the guide says which one to change where a cut isn't clean.
 */
export const TEST_BLADES = {
  "fine-cut": { through: { pressure: 250 }, kiss: { pressure: 100 } },
  "deep-cut": { through: { pressure: 600, passes: 2 } },
  knife: { through: { pressure: 600, passes: 6 } },
  rotary: { through: { pressure: 1200 } },
  ultrasonic: { through: { pressure: 200, speed: 10, power: 60 } },
  chop: { through: { pressure: 200, speed: 10, power: 60 } },
} as const satisfies Readonly<
  Record<
    string,
    {
      readonly through: Omit<C1Settings, "tool">;
      readonly kiss?: Omit<C1Settings, "tool">;
    }
  >
>;
export type TestBlade = keyof typeof TEST_BLADES;

/** The tools of the C1 that a test file of a blade runs: the ultrasonic chop and its punch together. */
export function bladeTools(blade: TestBlade): readonly C1Tool[] {
  return blade === "chop" ? ["ultrasonic-chop", "ultrasonic-punch"] : [blade];
}

/** Whether xTool Studio offers every tool of a test file for the C1 yet. */
export function bladeOffered(blade: TestBlade): boolean {
  return bladeTools(blade).every((tool) => C1_TOOL_INFO[tool].listed);
}

/** The speed of a blade in mm/s where its test names none, which is xTool Studio's own. */
const BLADE_SPEEDS: Readonly<Record<TestBlade, number>> = {
  "fine-cut": 50,
  "deep-cut": 20,
  knife: 20,
  rotary: 20,
  ultrasonic: 5,
  chop: 5,
};

/** The settings that a test file gives a cut of a blade, each value said. */
export function bladeSettings(
  blade: TestBlade,
  cut: "through" | "kiss" = "through",
): Omit<C1Settings, "tool"> {
  const values: { through: C1Settings; kiss?: C1Settings } = TEST_BLADES[blade];
  return {
    speed: BLADE_SPEEDS[blade],
    passes: 1,
    ...(values[cut] ?? values.through),
  };
}

/** The values that the file of a blade sets, a line for each cut, as the guide shows them. */
export function bladeLines(blade: TestBlade, locale: Locale): string[] {
  const text = textOf(locale);
  const line = (cut: "through" | "kiss") => {
    const { pressure, speed, passes, power } = bladeSettings(blade, cut);
    const value = (name: MessageKey, number: number, unit: string) =>
      `${text(name)} ${formatNumber(locale, number)}${unit}`;
    return [
      text(cut === "kiss" ? "layers.cutMode.kiss" : "layers.cutMode.through"),
      [
        value("c1.pressure", pressure as number, " g"),
        value("c1.speed", speed as number, " mm/s"),
        value("c1.passes", passes as number, ""),
        ...(power === undefined ? [] : [value("c1.power", power, " %")]),
      ].join(" · "),
    ].join(": ");
  };
  return "kiss" in TEST_BLADES[blade]
    ? [line("kiss"), line("through")]
    : [line("through")];
}

/** What the user said of a test: it works, it doesn't, or not now. */
export const TEST_ANSWERS = ["works", "fails", "skipped"] as const;
export type TestAnswer = (typeof TEST_ANSWERS)[number];

/** What a command said in a step, by the number of the step from 1. */
export interface StepSaid {
  readonly step: number;
  readonly text: string;
  readonly failed: boolean;
}

/** What became of a test: the user's answer, their words, what Promptline said, and with what. */
export interface TestResult {
  readonly answer: TestAnswer;
  /** The step that it came to, from 1: where it failed, or the last. */
  readonly step: number;
  readonly note: string;
  /** What Promptline said in its steps, the last of each. */
  readonly said: readonly StepSaid[];
  /** The version of Promptline. */
  readonly app: string;
  /** The version of each device's firmware, where the device says it. */
  readonly firmware: Readonly<Partial<Record<TestDevice, string>>>;
  /** When, as an ISO time. */
  readonly at: string;
  /** Whether the photo or the scan under the drawing was kept with it. */
  readonly photo: boolean;
}

/** The results by the ids of their tests. */
export type TestResults = Readonly<Record<string, TestResult>>;

/** The test under way: its id, the step shown, from 1, or 0 for what it is about, the words typed, and what Promptline said. */
export interface TestNow {
  readonly test: string;
  readonly step: number;
  readonly note: string;
  readonly said: readonly StepSaid[];
}

/** What the window shows of the tests, as the main process keeps it. */
export interface DeviceTestsState {
  readonly results: TestResults;
  readonly now: TestNow | null;
  /** The devices that the user tests. */
  readonly devices: readonly TestDevice[];
  /** What became of the marks: gone, or failed; one not tested stays out. */
  readonly marks: MarkStates;
  /** Whether the drawing of the test under way is the one that shows. */
  readonly drawing: boolean;
  /** What the guide shows: the list, the test under way, or nothing while it is closed. */
  readonly shows: "list" | "test" | null;
}

/** What the user does in the guide, in the window or on the phone. */
export type TestAction =
  /** Opens the guide on the list, or goes back to it: the test under way stays where it was. */
  | { readonly do: "list" }
  /** Ends the guide for now; it goes on where it was, on another day too. */
  | { readonly do: "close" }
  /** Goes on with the test under way, or begins the one named. */
  | { readonly do: "show"; readonly test?: string }
  /** The devices that the user tests. */
  | { readonly do: "devices"; readonly devices: readonly TestDevice[] }
  /** Takes the result of a test back, as after a slip: it is open again, and its photo goes. */
  | { readonly do: "forget"; readonly test: string }
  /** What Promptline said as a command of the step ended. */
  | { readonly do: "said"; readonly text: string; readonly failed: boolean }
  | {
      readonly do: "answer";
      readonly answer: StepAnswer;
      readonly note?: string;
      /** Whether the photo or the scan under the drawing stays with the result. */
      readonly photo?: boolean;
    };

/** The answers of a step: the three of a test, and the steps on and back. */
export const STEP_ANSWERS = [...TEST_ANSWERS, "next", "back"] as const;
export type StepAnswer = (typeof STEP_ANSWERS)[number];

/** The longest words of the user that a result keeps. */
export const MAX_NOTE = 500;

/** A mark that a test took away or found failing: with when, and the user's words. */
export interface MarkState {
  readonly state: "works" | "fails";
  readonly at: string;
  readonly note: string;
}
export type MarkStates = Readonly<Partial<Record<DeviceMark, MarkState>>>;

/**
 * What the results say of each mark: failed where a test that hangs on it failed, gone
 * once each of them passed, and nothing while one of them is open or skipped.
 */
export function markStates(
  tests: readonly DeviceTest[],
  results: TestResults,
): MarkStates {
  const states: Partial<Record<DeviceMark, MarkState>> = {};
  for (const mark of Object.keys(DEVICE_MARKS) as DeviceMark[]) {
    const own = tests.filter((test) => test.marks.includes(mark));
    const of = own.map((test) => results[test.id]);
    const failed = of.find((result) => result?.answer === "fails");
    const last = failed ?? of.at(-1);
    if (last && (failed || of.every((result) => result?.answer === "works"))) {
      states[mark] = {
        state: failed ? "fails" : "works",
        at: last.at,
        note: last.note,
      };
    }
  }
  return states;
}

/** The tests that take no other device than those given. */
export function testsFor(
  tests: readonly DeviceTest[],
  devices: readonly TestDevice[],
): DeviceTest[] {
  return tests.filter((test) =>
    test.devices.every((device) => devices.includes(device)),
  );
}

/**
 * The test to go on with: the first after the one given that is open, else the first
 * open one, else the first that was skipped; null where each was answered.
 */
export function nextTest(
  tests: readonly DeviceTest[],
  results: TestResults,
  after: string | null = null,
): DeviceTest | null {
  const at = tests.findIndex((test) => test.id === after);
  const round = [...tests.slice(at + 1), ...tests.slice(0, at + 1)].filter(
    (test) => test.id !== after,
  );
  return (
    round.find((test) => results[test.id] === undefined) ??
    round.find((test) => results[test.id]?.answer === "skipped") ??
    null
  );
}

/** How many of the tests are done, and how many of them failed. */
export function testCount(
  tests: readonly DeviceTest[],
  results: TestResults,
): { readonly done: number; readonly failed: number; readonly of: number } {
  const answers = tests.map((test) => results[test.id]?.answer);
  const failed = answers.filter((answer) => answer === "fails").length;
  return {
    done: failed + answers.filter((answer) => answer === "works").length,
    failed,
    of: tests.length,
  };
}

/** The most that a test has a device do: it makes something, moves, or nothing. */
export function testDoes(test: DeviceTest): "makes" | "moves" | null {
  return test.steps.some((step) => step.does === "makes")
    ? "makes"
    : test.steps.some((step) => step.does !== undefined)
      ? "moves"
      : null;
}

/** The device of a step: the one that it names, else that of its command, else the first of the test. */
export function stepDevice(test: DeviceTest, step: TestStep): TestDevice {
  const { run } = step;
  return step.device ?? (run && "device" in run ? run.device : test.devices[0]);
}

/** What the user is told before a step in which a device moves, cuts or prints; null for one that does nothing. */
export function stepWarning(
  test: DeviceTest,
  step: TestStep,
  locale: Locale,
): string | null {
  return step.does
    ? textOf(locale)(`deviceTest.warn.${step.does}.${stepDevice(test, step)}`)
    : null;
}

/** What an answer does to the test under way: the step that it goes to, or how the test ended. */
export type Stepped =
  | { readonly now: TestNow }
  | { readonly ended: TestAnswer; readonly now: TestNow };

/**
 * The test under way after an answer: a step that works, or that only had something to
 * do, goes on to the next, and the last one ends the test as passed; one that doesn't
 * work ends it there; Skip leaves it for another time; Back goes one step back.
 */
export function stepped(
  test: DeviceTest,
  now: TestNow,
  answer: StepAnswer,
): Stepped {
  if (answer === "back") {
    return { now: { ...now, step: Math.max(0, now.step - 1) } };
  }
  if (answer === "fails" || answer === "skipped") {
    return { ended: answer, now };
  }
  return now.step < test.steps.length
    ? { now: { ...now, step: now.step + 1 } }
    : { ended: "works", now };
}

/** What the guide shows of the step under way, in the words of a language, for the window and the phone alike. */
export interface StepView {
  readonly test: string;
  readonly title: string;
  /** The step, from 1, of how many. */
  readonly at: number;
  readonly of: number;
  /** The device of the step, such as X1. */
  readonly device: string;
  readonly say: string;
  readonly look: string | null;
  /** What to watch for before the device moves, cuts or prints. */
  readonly warning: string | null;
  /** The values that the file of the step sets, a line each. */
  readonly values: readonly string[];
  /** What the button of the step says; null where it runs nothing. */
  readonly run: string | null;
  /** The answers that go on, in their order: the first two only where there is something to look at. */
  readonly answers: readonly {
    readonly answer: StepAnswer;
    readonly label: string;
  }[];
}

/** The step under way in words; null where none is, or the test only says what it is about. */
export function stepView(
  tests: readonly DeviceTest[],
  now: TestNow | null,
  locale: Locale,
): StepView | null {
  const test = tests.find((each) => each.id === now?.test);
  const step = now && test?.steps[now.step - 1];
  if (!(test && step)) {
    return null;
  }
  const text = textOf(locale);
  const label = (answer: StepAnswer, key: MessageKey) => ({
    answer,
    label: text(key),
  });
  return {
    test: test.id,
    title: said(test.title, locale),
    at: now.step,
    of: test.steps.length,
    device: stepDevice(test, step).toUpperCase(),
    say: said(step.say, locale),
    look: step.look ? said(step.look, locale) : null,
    warning: stepWarning(test, step, locale),
    values: step.blade ? bladeLines(step.blade, locale) : [],
    run: step.run ? runLabel(step.run, locale) : null,
    answers: [
      ...(step.look
        ? [
            label("works", "deviceTest.works"),
            label("fails", "deviceTest.fails"),
          ]
        : [label("next", step.have ? "deviceTest.have" : "deviceTest.next")]),
      label("skipped", "deviceTest.skip"),
    ],
  };
}

/** The name that a text of the window gives a command, without the dots of one that opens a sheet. */
export function commandName(key: MessageKey, locale: Locale): string {
  return textOf(locale)(key).replace(/\s*…$/, "");
}

/** What the button of a step says: the name of the command, with the device of a job alone. */
export function runLabel(run: TestRun, locale: Locale): string {
  const name = commandName(run.label, locale);
  return run.kind === "job" ? `${name} · ${run.device.toUpperCase()}` : name;
}
