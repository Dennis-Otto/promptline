/**
 * The report of the guided test of the devices as Markdown, to paste into the chat or an
 * issue: every test with its answer, and of those that failed the step, what Promptline
 * said and what the user saw. It names no serial number, address or token: those of the
 * paired devices are taken out by name, and whatever else looks like one as well, as the
 * user's words and a device's answer may hold any of them.
 */
import {
  type DeviceTest,
  said,
  type TestResult,
  type TestResults,
  testCount,
} from "./device-tests.ts";
import { type Locale, textOf } from "./i18n.ts";

/** What stands in place of something private. */
const HIDDEN = "[…]";

/**
 * Words of the user or of a device without what names the user's devices or opens them:
 * the secrets given, such as serial numbers and addresses, every address of IPv4, IPv6 or
 * of a network card, the names under xtooldevice.com, and every long run of letters and
 * digits, as a token or a UUID is.
 */
export function withoutSecrets(
  text: string,
  secrets: readonly string[] = [],
): string {
  return secrets
    .filter((secret) => secret.length > 3)
    .reduce((left, secret) => left.replaceAll(secret, HIDDEN), text)
    .replace(/\b[\w-]+\.xtooldevice\.com\b/gi, HIDDEN)
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, HIDDEN)
    .replace(/\b(?:[\da-f]{1,4}:){3,7}:?[\da-f]{0,4}\b/gi, HIDDEN)
    .replace(/\b[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\b/gi, HIDDEN)
    .replace(/\b(?=[\w+/]*\d)(?=[\w+/]*[a-z])[\w+/]{16,}={0,2}/gi, HIDDEN);
}

/** A day in the way of the language. */
export function dayText(at: string, locale: Locale): string {
  return new Date(at).toLocaleDateString(locale === "de" ? "de-DE" : "en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/** What a cell of a table holds, its bars and line breaks out of the way. */
const cell = (text: string) =>
  text.replace(/\s+/g, " ").replaceAll("|", "\\|").trim();

/** The firmware of the devices of a result, such as "X1 40.51.1"; "–" where none said its own. */
function firmwareText(result: TestResult): string {
  return (
    Object.entries(result.firmware)
      .map(([device, version]) => `${device.toUpperCase()} ${version}`)
      .join(", ") || "–"
  );
}

/** The report of the results in a language, without the secrets given. */
export function deviceTestReport(
  tests: readonly DeviceTest[],
  results: TestResults,
  secrets: readonly string[],
  locale: Locale,
): string {
  const text = textOf(locale);
  // The words of the user and of the devices alone: a version of a firmware may read
  // like an address.
  const clean = (words: string) => cell(withoutSecrets(words, secrets));
  const { done, failed, of } = testCount(tests, results);
  const answered = tests.flatMap((test) => {
    const result = results[test.id];
    return result ? [{ test, result }] : [];
  });
  const open = tests.filter((test) => results[test.id] === undefined);
  const rows = answered.map(({ test, result }) =>
    [
      said(test.title, locale),
      test.devices.map((device) => device.toUpperCase()).join(", "),
      text(`deviceTest.state.${result.answer}`),
      dayText(result.at, locale),
      result.app,
      firmwareText(result),
      withoutSecrets(result.note, secrets),
    ]
      .map(cell)
      .join(" | "),
  );
  const details = answered
    .filter(({ result }) => result.answer === "fails")
    .flatMap(({ test, result }) => [
      `### ${said(test.title, locale)}`,
      "",
      `- ${text("deviceTest.report.step", { at: result.step, of: test.steps.length })}: ${cell(said((test.steps[result.step - 1] ?? test.steps[0]).say, locale))}`,
      ...(result.note
        ? [`- ${text("deviceTest.report.note")}: ${clean(result.note)}`]
        : []),
      ...result.said.map(
        (each) =>
          `- ${text("deviceTest.report.said", { at: each.step })}: ${clean(each.text)}`,
      ),
      ...(result.photo ? [`- ${text("deviceTest.report.photo")}`] : []),
      "",
    ]);
  const lines = [
    `# ${text("deviceTest.report.title")}`,
    "",
    [
      text("deviceTest.count", { done, of }),
      ...(failed > 0 ? [text("deviceTest.countFailed", { failed })] : []),
    ].join(" · "),
    "",
    ...(rows.length > 0
      ? [
          `| ${(
            [
              "deviceTest.report.test",
              "deviceTest.report.device",
              "deviceTest.report.result",
              "deviceTest.report.day",
              "deviceTest.report.app",
              "deviceTest.report.firmware",
              "deviceTest.report.note",
            ] as const
          )
            .map((key) => text(key))
            .join(" | ")} |`,
          `|${" --- |".repeat(7)}`,
          ...rows.map((row) => `| ${row} |`),
          "",
        ]
      : []),
    ...(details.length > 0
      ? [`## ${text("deviceTest.report.failed")}`, "", ...details]
      : []),
    ...(open.length > 0
      ? [
          `## ${text("deviceTest.report.open")}`,
          "",
          ...open.map((test) => `- ${said(test.title, locale)}`),
          "",
        ]
      : []),
  ];
  return lines.join("\n");
}
