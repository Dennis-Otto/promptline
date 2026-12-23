// The time left of the job on the laser, under the live video: the page asks Promptline
// how long the plate takes while the Live tab shows, and counts from the tap that says
// that it started, also over a reload; it buzzes once the time is up. job-left.ts is what
// it works out. docs/phone.md
import type { Text } from "../../../shared/i18n.ts";
import type { PhoneJobTime } from "../../../shared/phone.ts";
import { jobHtml, keptJob, plateText, type RunningJob } from "../job-left.ts";

/** Where the phone keeps the job that runs. */
const KEY = "promptline-job";

/** How often the line is drawn anew, and how often the page asks for the time anew, in ms. */
const DRAWN = 5_000;
const ASKED = 20_000;

export interface JobLine {
  /** Whether the Live tab is shown. */
  shown(on: boolean): void;
  localize(): void;
}

export function phoneJobLine(host: {
  text(): Text;
  toast(message: string): void;
}): JobLine {
  const line = document.querySelector(".live-job") as HTMLElement;
  let on = false;
  let time: PhoneJobTime | null = null;
  let asked = Number.NEGATIVE_INFINITY;
  let running: RunningJob | null = keptJob(
    localStorage.getItem(KEY),
    Date.now(),
  );
  /** Whether the end of the job that runs was told. */
  let told = false;

  const draw = () => {
    const now = Date.now();
    const html = jobHtml(
      running,
      time,
      now,
      host.text(),
      document.documentElement.lang,
    );
    if (line.innerHTML !== html) {
      line.innerHTML = html;
    }
    line.hidden = html === "";
    if (running && now >= running.started + running.seconds * 1000) {
      if (!told && now - running.started - running.seconds * 1000 < DRAWN * 2) {
        navigator.vibrate?.([200, 100, 200]);
        host.toast(host.text()("phone.jobOver"));
      }
      told = true;
    }
  };
  const ask = async () => {
    if (running || document.hidden || Date.now() - asked < ASKED) {
      return;
    }
    asked = Date.now();
    try {
      const answer = await fetch("/api/time");
      time =
        answer.status === 200 ? ((await answer.json()) as PhoneJobTime) : null;
    } catch {
      time = null;
    }
    draw();
  };
  line.addEventListener("click", (event) => {
    const act = (event.target as Element).closest<HTMLElement>("[data-job]")
      ?.dataset.job;
    if (act === "start" && time) {
      running = {
        name: plateText(time, host.text()),
        started: Date.now(),
        seconds: time.seconds,
      };
      told = false;
      localStorage.setItem(KEY, JSON.stringify(running));
    } else if (act === "end") {
      running = null;
      asked = Number.NEGATIVE_INFINITY;
      localStorage.removeItem(KEY);
      void ask();
    }
    draw();
  });
  setInterval(() => {
    if (on || running) {
      draw();
    }
    if (on) {
      void ask();
    }
  }, DRAWN);
  return {
    shown: (now) => {
      on = now;
      if (on) {
        asked = Number.NEGATIVE_INFINITY;
        draw();
        void ask();
      }
    },
    localize: draw,
  };
}
