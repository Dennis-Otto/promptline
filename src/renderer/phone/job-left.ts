/**
 * How long the job on the laser still takes, under the live video of the phone: Promptline
 * reckons how long the laser runs the plate, and whoever stands at it says when it starts,
 * as the laser tells nobody. As plain functions, so that the tests run them without a page.
 */
import type { Text } from "../../shared/i18n.ts";
import type { PhoneJobTime } from "../../shared/phone.ts";
import { escapeHtml } from "../html.ts";

/** A job that somebody started, as the phone keeps it: its plate, when it began, in ms since 1970, and how long it takes. */
export interface RunningJob {
  readonly name: string;
  readonly started: number;
  readonly seconds: number;
}

/** How long after its end a job is forgotten, in ms: nobody looks at it the next day. */
const FORGOTTEN = 6 * 60 * 60 * 1000;

/** A job as the phone kept it; null for none, a broken one, or one long done. */
export function keptJob(kept: string | null, now: number): RunningJob | null {
  let raw: unknown;
  try {
    raw = JSON.parse(kept ?? "null");
  } catch {
    return null;
  }
  const { name, started, seconds } = (raw ?? {}) as Partial<RunningJob>;
  return typeof name === "string" &&
    Number.isFinite(started) &&
    Number.isFinite(seconds) &&
    now < (started as number) + (seconds as number) * 1000 + FORGOTTEN
    ? { name, started: started as number, seconds: seconds as number }
    : null;
}

/** A time to wait in whole minutes, as a reckoned time is no better than that, rounded up. */
export function minutesText(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** What the plate is called: by its name, by its number of several, or nothing for the only one. */
export function plateText({ plate, plates, name }: PhoneJobTime, text: Text) {
  return name || (plates > 1 ? text("plates.plate", { at: plate }) : "");
}

/** When a job is done, as a clock shows it. */
const clock = (at: number, language: string) =>
  new Intl.DateTimeFormat(language, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(at);

/**
 * The line under the live video as HTML: how long the plate takes, with the button that
 * starts its clock, or what is left of the job that runs; nothing where the laser has
 * nothing to do.
 */
export function jobHtml(
  running: RunningJob | null,
  time: PhoneJobTime | null,
  now: number,
  text: Text,
  language: string,
): string {
  const line = (words: string, more: string, act: string, label: string) =>
    `<p class="job-words"><b>${escapeHtml(words)}</b><span class="job-more">${escapeHtml(more)}</span></p><button type="button" data-job="${act}">${escapeHtml(label)}</button>`;
  if (running) {
    const end = running.started + running.seconds * 1000;
    const left = (end - now) / 1000;
    const share = Math.min(1, Math.max(0, 1 - left / running.seconds));
    const name = running.name ? `${running.name} · ` : "";
    return (
      line(
        left > 0
          ? text("phone.jobLeft", { time: minutesText(left) })
          : text("phone.jobOver"),
        name + text("phone.jobEnd", { time: clock(end, language) }),
        "end",
        text(left > 0 ? "phone.jobStop" : "phone.jobDone"),
      ) +
      `<progress class="job-bar" max="1" value="${share.toFixed(3)}" aria-hidden="true"></progress>`
    );
  }
  if (!time || !(time.seconds >= 1)) {
    return "";
  }
  const name = plateText(time, text);
  return line(
    text("phone.jobTakes", { time: minutesText(time.seconds) }),
    (name ? `${name} · ` : "") +
      text(time.guessed ? "phone.jobGuessed" : "phone.jobHint"),
    "start",
    text("phone.jobStart"),
  );
}
