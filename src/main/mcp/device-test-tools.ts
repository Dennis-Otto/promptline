/**
 * The chat's side of the guided test of the user's devices: what the user found as they
 * tested the X1, the C1 and the O1 step by step in the window, so that they can say
 * "look at what failed". Reading only: the answers are the user's, as is every start of a
 * device, and the steps run by the tools that do the same as the window's buttons.
 */
import { z } from "zod";
import { DEVICE_TESTS } from "../../shared/device-test-list.ts";
import { withoutSecrets } from "../../shared/device-test-report.ts";
import {
  bladeLines,
  type DeviceTest,
  runLabel,
  said,
  type TestResult,
  type TestResults,
  testCount,
} from "../../shared/device-tests.ts";
import { DocumentError } from "../../shared/document/model.ts";
import type { Tool, ToolImage, Workspace } from "./workspace.ts";

/** What the tool reads of the tests, which the main process keeps. */
export interface DeviceTestReader {
  results(): TestResults;
  /** The photo or the scan kept with a test; null where none is. */
  photo(id: string): Uint8Array | null;
}

/** A result as the agent reads it, its words without addresses, serial numbers or tokens. */
function resultEntry(test: DeviceTest, result: TestResult) {
  return {
    day: result.at.slice(0, 10),
    promptline: result.app,
    firmware: result.firmware,
    ...(result.note ? { userSaw: withoutSecrets(result.note) } : {}),
    ...(result.answer === "fails"
      ? {
          failedAt: {
            step: result.step,
            of: test.steps.length,
            does: said(
              (test.steps[result.step - 1] ?? test.steps[0]).say,
              "en",
            ),
          },
        }
      : {}),
    ...(result.said.length > 0
      ? {
          promptlineSaid: result.said.map(({ step, text, failed }) => ({
            step,
            text: withoutSecrets(text),
            ...(failed ? { failed } : {}),
          })),
        }
      : {}),
    ...(result.photo ? { photo: true } : {}),
  };
}

export const DEVICE_TEST_TOOLS = [
  {
    name: "read_device_tests",
    title: "Read the device tests",
    description:
      "Reads what the user found as they tested their X1, C1 and O1 with the guide of the window, Test My Devices…: each test with its id, its devices and its answer (works, fails, skipped or open), and of those answered the day, the version of Promptline, the firmware where the device says it, what the user saw, what Promptline said in each step, and where it failed the step. With test, one test whole: what it tests, what it needs, every step with what to look at and the command it runs, what a pass looks like and what may go wrong, its result, and the photo or the scan that the user kept with it as a picture. Use it where the user asks about a test, such as to look at what failed. It only reads: the answers are the user's own, in the window or on the phone.",
    input: {
      test: z
        .string()
        .optional()
        .describe("The id of a test, such as x1-height, to read it whole"),
    },
    readOnly: true,
    run: (
      workspace: Workspace,
      { test: id }: { test?: string },
    ): ToolImage | object => {
      const kept = workspace.deviceTests;
      if (!kept) {
        throw new DocumentError(
          "This takes the window of Promptline, which keeps the tests of the devices.",
        );
      }
      const results = kept.results();
      if (id === undefined) {
        return {
          ...testCount(DEVICE_TESTS, results),
          tests: DEVICE_TESTS.map((test) => {
            const result = results[test.id];
            return {
              id: test.id,
              title: said(test.title, "en"),
              devices: test.devices,
              answer: result?.answer ?? "open",
              ...(result ? resultEntry(test, result) : {}),
            };
          }),
        };
      }
      const test = DEVICE_TESTS.find((each) => each.id === id);
      if (!test) {
        throw new DocumentError(
          `There is no test ${id}: read_device_tests without test lists them.`,
        );
      }
      const result = results[test.id];
      const whole = {
        id: test.id,
        title: said(test.title, "en"),
        devices: test.devices,
        tests: said(test.what, "en"),
        needs: said(test.needs, "en"),
        steps: test.steps.map((step, at) => ({
          step: at + 1,
          say: said(step.say, "en"),
          ...(step.look ? { lookAt: said(step.look, "en") } : {}),
          ...(step.run ? { runs: runLabel(step.run, "en") } : {}),
          ...(step.does ? { device: step.does } : {}),
          ...(step.blade ? { values: bladeLines(step.blade, "en") } : {}),
        })),
        pass: said(test.pass, "en"),
        mayGoWrong: said(test.wrong, "en"),
        answer: result?.answer ?? "open",
        ...(result ? resultEntry(test, result) : {}),
      };
      const photo = kept.photo(test.id);
      return photo
        ? {
            image: photo,
            type: photo[0] === 0x89 ? "image/png" : "image/jpeg",
            text: JSON.stringify(whole),
          }
        : whole;
    },
  },
] as unknown as readonly Tool[];
