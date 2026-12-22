/**
 * What the main process keeps of the guided test of the user's devices: the results in a
 * folder of the app's data, beside the settings, with the photo or the scan that the user
 * kept with one, never sent anywhere; the test under way, so that the guide goes on where
 * it was after a restart; the versions of the firmware that the X1 and the O1 name as they
 * are searched for in the network, which moves nothing; and the drawing of each test in a
 * tab of its own. It runs no command of a device: the window does, by the same calls and
 * after the same question as its own buttons.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type * as Electron from "electron";
import { DEVICE_TESTS } from "../shared/device-test-list.ts";
import { deviceTestReport } from "../shared/device-test-report.ts";
import {
  type DeviceTest,
  type DeviceTestsState,
  MAX_NOTE,
  markStates,
  nextTest,
  STEP_ANSWERS,
  type StepAnswer,
  type StepSaid,
  type StepView,
  said,
  stepped,
  stepView,
  TEST_ANSWERS,
  TEST_DEVICES,
  type TestAction,
  type TestAnswer,
  type TestDesign,
  type TestDevice,
  type TestNow,
  type TestResult,
  testsFor,
} from "../shared/device-tests.ts";
import type { Document } from "../shared/document/model.ts";
import { type Locale, textOf } from "../shared/i18n.ts";
import { readKept, writeWhole, writeWholeSync } from "./write-whole.ts";
import type { FoundLaser } from "./x1/discovery.ts";
import type { LaserIpc } from "./x1/ipc.ts";
import type { LaserStatus } from "./x1/laser.ts";

/** What the folder keeps in its file. */
interface Kept {
  readonly results: Record<string, TestResult>;
  readonly now: TestNow | null;
  readonly devices: readonly TestDevice[];
}
const NOTHING: Kept = { results: {}, now: null, devices: TEST_DEVICES };

/** What the tests need of a paired device: how it stands, and the search that says its firmware. */
export interface TestedDevice {
  status(): LaserStatus;
  discover(): Promise<FoundLaser[]>;
}

/** A device as the tests need it, of the calls that the app has of it. */
export function searched(
  device: Pick<TestedDevice, "status"> & {
    discover(addresses?: readonly string[]): Promise<FoundLaser[]>;
  },
): TestedDevice {
  return {
    status: () => device.status(),
    // By its groups, and at the address of the pairing, which they may not reach.
    discover: () => {
      const { ip } = device.status();
      return device.discover(ip ? [ip] : []);
    },
  };
}

/** What the tests need of the app. */
export interface DeviceTestHost {
  /** The folder of the results; null keeps them in memory. */
  readonly folder: string | null;
  readonly app: string;
  readonly locale: () => Locale;
  readonly devices: Readonly<Partial<Record<TestDevice, TestedDevice>>>;
  readonly document: () => Document;
  /** The tab that shows, and the ids of all that are open. */
  readonly tabs: () => {
    readonly active: number;
    readonly ids: readonly number[];
  };
  readonly selectTab: (id: number) => boolean;
  /** Puts a tab away that isn't worked on and has no file, for reopen to bring back; whether it did. */
  readonly putAway: (id: number) => boolean;
  /** Opens a drawing in a tab of its own, under a name; false where it didn't. */
  readonly openDrawing: (document: Document, name: string) => Promise<boolean>;
  /** Draws a drawing of the tests in the language of the window. */
  readonly draw: (design: TestDesign, locale: Locale) => Promise<Document>;
  /** Tells the windows and the phones that something changed. */
  readonly changed: (state: DeviceTestsState) => void;
  readonly now?: () => Date;
}

const isText = (value: unknown): value is string => typeof value === "string";
const record = (value: unknown) => (value ?? {}) as Record<string, unknown>;

/** What Promptline said in the steps, as a file or the window gives it; what isn't such stays out. */
function saidOf(raw: unknown): StepSaid[] {
  return (Array.isArray(raw) ? raw : []).flatMap((each) => {
    const { step, text, failed } = record(each);
    return typeof step === "number" && isText(text)
      ? [{ step, text, failed: failed === true }]
      : [];
  });
}

/** The devices of a list that are ones; null where none is left. */
function devicesOf(raw: unknown): readonly TestDevice[] | null {
  const devices = TEST_DEVICES.filter(
    (device) => Array.isArray(raw) && raw.includes(device),
  );
  return devices.length > 0 ? devices : null;
}

/** What the file keeps, each result and the test under way checked: those of a test that is gone stay out. */
export function keptOf(raw: unknown): Kept {
  const { results, now, devices } = record(raw);
  const known = (id: unknown) => DEVICE_TESTS.find((test) => test.id === id);
  const kept: Record<string, TestResult> = {};
  for (const [id, each] of Object.entries(record(results))) {
    const result = record(each);
    if (
      known(id) &&
      TEST_ANSWERS.includes(result.answer as TestAnswer) &&
      typeof result.step === "number" &&
      isText(result.at) &&
      Number.isFinite(Date.parse(result.at))
    ) {
      kept[id] = {
        answer: result.answer as TestAnswer,
        step: result.step,
        note: isText(result.note) ? result.note : "",
        said: saidOf(result.said),
        app: isText(result.app) ? result.app : "",
        firmware: Object.fromEntries(
          Object.entries(record(result.firmware)).filter(
            ([device, version]) =>
              TEST_DEVICES.includes(device as TestDevice) && isText(version),
          ),
        ),
        at: result.at,
        photo: result.photo === true,
      };
    }
  }
  const { test, step, note, said: words } = record(now);
  const under = known(test);
  return {
    results: kept,
    now:
      under && typeof step === "number"
        ? {
            test: under.id,
            step: Math.min(Math.max(0, Math.trunc(step)), under.steps.length),
            note: isText(note) ? note : "",
            said: saidOf(words),
          }
        : null,
    devices: devicesOf(devices) ?? TEST_DEVICES,
  };
}

/** A picture of a data URL of base64: its bytes, and the ending of its file. */
function pictureOf(
  src: string,
): { readonly bytes: Uint8Array; readonly ending: "jpg" | "png" } | null {
  const found = /^data:image\/(png|jpeg);base64,/.exec(src);
  return found
    ? {
        bytes: Buffer.from(src.slice(found[0].length), "base64"),
        ending: found[1] === "png" ? "png" : "jpg",
      }
    : null;
}

export class DeviceTests {
  #kept: Kept;
  #shows: DeviceTestsState["shows"] = null;
  /** The versions that the devices said since the app started. */
  readonly #firmware: Partial<Record<TestDevice, string>> = {};
  /** The drawing of the tests that each tab holds. */
  readonly #drawings = new Map<number, TestDesign>();
  /** The photos kept where there is no folder. */
  readonly #photos = new Map<string, Uint8Array>();
  readonly #host: DeviceTestHost;

  constructor(host: DeviceTestHost) {
    this.#host = host;
    this.#kept = host.folder
      ? readKept(
          path.join(host.folder, "results.json"),
          (text) => keptOf(JSON.parse(text)),
          NOTHING,
        )
      : NOTHING;
  }

  /** The tests of the devices that the user has. */
  #tests(): DeviceTest[] {
    return testsFor(DEVICE_TESTS, this.#kept.devices);
  }

  /** The test under way, as the list has it. */
  #test(): DeviceTest | undefined {
    return DEVICE_TESTS.find((test) => test.id === this.#kept.now?.test);
  }

  state(): DeviceTestsState {
    const { results, now, devices } = this.#kept;
    const design = this.#test()?.design;
    return {
      results,
      now,
      devices,
      marks: markStates(DEVICE_TESTS, results),
      drawing:
        design !== undefined &&
        this.#drawings.get(this.#host.tabs().active) === design,
      shows: this.#shows,
    };
  }

  /** The step under way in words, as the phone shows it; null while the guide is closed or shows none. */
  step(): StepView | null {
    return this.#shows === "test"
      ? stepView(DEVICE_TESTS, this.#kept.now, this.#host.locale())
      : null;
  }

  #keep(changes: Partial<Kept>): void {
    this.#kept = { ...this.#kept, ...changes };
    const { folder } = this.#host;
    if (folder) {
      mkdirSync(folder, { recursive: true });
      writeWholeSync(
        path.join(folder, "results.json"),
        `${JSON.stringify(this.#kept, null, 2)}\n`,
      );
    }
  }

  /** Does what the user did in the guide, in the window or on the phone; the state after it. */
  act(raw: unknown): DeviceTestsState {
    const action = record(raw) as Partial<TestAction> & Record<string, unknown>;
    const { now } = this.#kept;
    if (action.do === "list" || action.do === "close") {
      this.#shows = action.do === "list" ? "list" : null;
      if (action.do === "list") {
        void this.#ask();
      }
    } else if (action.do === "show") {
      const test = DEVICE_TESTS.find(
        ({ id }) => id === (action.test ?? now?.test),
      );
      if (test) {
        this.#shows = "test";
        if (test.id !== now?.test) {
          this.#keep({ now: { test: test.id, step: 0, note: "", said: [] } });
        }
      }
    } else if (action.do === "devices") {
      const devices = devicesOf(action.devices);
      if (devices) {
        this.#keep({ devices });
      }
    } else if (action.do === "forget" && isText(action.test)) {
      const { [action.test]: gone, ...results } = this.#kept.results;
      if (gone) {
        this.#dropPhoto(action.test);
        this.#keep({ results });
      }
    } else if (action.do === "said" && now && isText(action.text)) {
      const { step } = now;
      this.#keep({
        now: {
          ...now,
          said: [
            ...now.said.filter((each) => each.step !== step),
            {
              step,
              text: action.text.slice(0, MAX_NOTE),
              failed: action.failed === true,
            },
          ],
        },
      });
    } else if (
      action.do === "answer" &&
      STEP_ANSWERS.includes(action.answer as StepAnswer)
    ) {
      this.#answer(
        action.answer as StepAnswer,
        isText(action.note) ? action.note.trim().slice(0, MAX_NOTE) : undefined,
        action.photo === true,
      );
    }
    const state = this.state();
    this.#host.changed(state);
    return state;
  }

  #answer(answer: StepAnswer, note: string | undefined, photo: boolean): void {
    const test = this.#test();
    const { now, results } = this.#kept;
    if (!(test && now)) {
      return;
    }
    const after = stepped(test, { ...now, note: note ?? now.note }, answer);
    if (!("ended" in after)) {
      this.#keep({ now: after.now });
      return;
    }
    // A test done before and skipped as it was made again keeps what it came to.
    const before = results[test.id];
    const stays =
      after.ended === "skipped" &&
      before !== undefined &&
      before.answer !== "skipped";
    const left = stays
      ? results
      : {
          ...results,
          [test.id]: {
            answer: after.ended,
            step: now.step,
            note: after.now.note,
            said: now.said,
            app: this.#host.app,
            firmware: Object.fromEntries(
              test.devices.flatMap((device) =>
                this.#firmware[device]
                  ? [[device, this.#firmware[device]]]
                  : [],
              ),
            ),
            at: (this.#host.now?.() ?? new Date()).toISOString(),
            photo: this.#keepPhoto(test.id, photo),
          } satisfies TestResult,
        };
    const next = nextTest(this.#tests(), left, test.id);
    this.#shows = next ? "test" : "list";
    this.#keep({
      results: left,
      now: next ? { test: next.id, step: 0, note: "", said: [] } : null,
    });
  }

  /** The file of the photo kept with a test, by its ending. */
  #photoFile(id: string, ending: string): string {
    return path.join(this.#host.folder as string, `${id}.${ending}`);
  }

  /** Takes the photo kept with a test away, where there is one. */
  #dropPhoto(id: string): void {
    this.#photos.delete(id);
    if (this.#host.folder) {
      for (const ending of ["jpg", "png"]) {
        rmSync(this.#photoFile(id, ending), { force: true });
      }
    }
  }

  /** Keeps the photo or the scan under the drawing with a test in place of an older one; whether it is kept. */
  #keepPhoto(id: string, wanted: boolean): boolean {
    const { folder } = this.#host;
    this.#dropPhoto(id);
    const src = this.#host.document().bed?.photo?.src;
    const picture = wanted && src ? pictureOf(src) : null;
    if (!picture) {
      return false;
    }
    if (folder) {
      mkdirSync(folder, { recursive: true });
      writeFileSync(this.#photoFile(id, picture.ending), picture.bytes, {
        mode: 0o600,
      });
    } else {
      this.#photos.set(id, picture.bytes);
    }
    return true;
  }

  /** The photo or the scan kept with a test; null where none is. */
  photo(id: string): Uint8Array | null {
    const held = this.#photos.get(id);
    if (held || !this.#host.folder || !this.#kept.results[id]?.photo) {
      return held ?? null;
    }
    for (const ending of ["jpg", "png"]) {
      try {
        return readFileSync(this.#photoFile(id, ending));
      } catch {
        // The other ending, or the user took it away.
      }
    }
    return null;
  }

  /**
   * Asks the network once for the firmware of each paired device that hasn't said it
   * since the app started: the X1 and the O1 name it as they answer the search, which
   * moves nothing; the C1 names none.
   */
  async #ask(): Promise<void> {
    await Promise.all(
      TEST_DEVICES.map(async (device) => {
        const tested = this.#host.devices[device];
        const status = tested?.status();
        if (!(tested && status?.paired) || this.#firmware[device]) {
          return;
        }
        const found = await tested.discover().catch(() => []);
        const own = found.find((each) =>
          status.serial ? each.serial === status.serial : each.ip === status.ip,
        );
        if (own?.firmware) {
          this.#firmware[device] = own.firmware;
        }
      }),
    );
  }

  /**
   * Brings the drawing of the test under way to the front: the tab that shows where it
   * holds it already, another that does, else a new one; whether it is there now.
   */
  async open(): Promise<boolean> {
    const test = this.#test();
    if (!test) {
      return false;
    }
    const { design } = test;
    const { active, ids } = this.#host.tabs();
    // A tab closed meanwhile holds nothing any more.
    for (const id of this.#drawings.keys()) {
      if (!ids.includes(id)) {
        this.#drawings.delete(id);
      }
    }
    if (this.#drawings.get(active) === design) {
      return true;
    }
    const other = [...this.#drawings].find(([, each]) => each === design);
    const opened = other
      ? this.#host.selectTab(other[0])
      : await this.#openNew(test);
    this.#host.changed(this.state());
    return opened;
  }

  async #openNew({ design, title }: DeviceTest): Promise<boolean> {
    const locale = this.#host.locale();
    const device = TEST_DEVICES.find((each) => each === design);
    const opened = await this.#host.openDrawing(
      await this.#host.draw(design, locale),
      textOf(locale)("deviceTest.drawing", {
        // An empty drawing serves several tests of its device.
        name: device ? device.toUpperCase() : said(title, locale),
      }),
    );
    if (opened) {
      // The drawing of the test before gives way, so that the tabs don't pile up, each
      // with a question as the window closes; one that the user saved stays.
      for (const id of this.#drawings.keys()) {
        if (this.#host.putAway(id)) {
          this.#drawings.delete(id);
        }
      }
      this.#drawings.set(this.#host.tabs().active, design);
    }
    return opened;
  }

  /** The report of the results as Markdown, without what names the user's devices. */
  report(): string {
    const secrets = TEST_DEVICES.flatMap((device) => {
      const status = this.#host.devices[device]?.status();
      return [status?.serial, status?.ip].filter(isText);
    });
    return deviceTestReport(
      this.#tests(),
      this.#kept.results,
      secrets,
      this.#host.locale(),
    );
  }
}

/**
 * Saves a report where the user chooses, by a name: true once it is there, null where the
 * user cancelled, or why it couldn't be written.
 */
export async function saveReport(
  dialog: Pick<Electron.Dialog, "showSaveDialog">,
  name: string,
  report: string,
): Promise<true | string | null> {
  const chosen = await dialog.showSaveDialog({
    defaultPath: name,
    filters: [{ name: "Markdown", extensions: ["md"] }],
  });
  if (chosen.canceled || !chosen.filePath) {
    return null;
  }
  try {
    await writeWhole(chosen.filePath, Buffer.from(report));
  } catch (error) {
    return (error as Error).message;
  }
  return true;
}

/** The calls of the window for the guide, each on its channel of ipcMain. */
export function deviceTestHandlers(
  ipcMain: LaserIpc,
  tests: DeviceTests,
  /** Puts a text on the clipboard. */
  copy: (text: string) => void,
  dialog: Pick<Electron.Dialog, "showSaveDialog">,
  locale: () => Locale,
): void {
  ipcMain.handle("device-tests", () => tests.state());
  ipcMain.handle("device-tests-act", (_event, action) => tests.act(action));
  ipcMain.handle("device-tests-open", () => tests.open());
  ipcMain.handle("device-tests-report", (_event, how) => {
    const report = tests.report();
    if (how === "save") {
      const name = textOf(locale())("deviceTest.report.file");
      return saveReport(dialog, `${name}.md`, report);
    }
    copy(report);
    return true;
  });
}
