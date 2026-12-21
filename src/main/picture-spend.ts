/**
 * What the pictures of the user's own keys cost, month by month, in US dollars as the
 * providers charge: the app adds what each request cost, the settings show the month
 * so far, and a job waits for the next month once the month reaches the budget. The
 * file of the user's data keeps the months, the last twelve of them.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { monthOf } from "../shared/picture-models.ts";

/** How many months the file keeps. */
const KEPT_MONTHS = 12;

/** The spending of the pictures; without a file, it stays in memory. */
export class PictureSpend {
  #months: Record<string, number>;
  readonly #file: string | null;
  readonly #now: () => number;

  constructor(file: string | null, now: () => number = Date.now) {
    this.#file = file;
    this.#now = now;
    this.#months = file ? readMonths(file) : {};
  }

  /** What the pictures cost this month so far. */
  month(): number {
    return this.#months[monthOf(this.#now())] ?? 0;
  }

  /** Adds what a request cost to this month; nothing for a cost that is none. */
  add(cost: number): void {
    if (!(Number.isFinite(cost) && cost > 0)) {
      return;
    }
    const month = monthOf(this.#now());
    const months = { ...this.#months, [month]: this.month() + cost };
    this.#months = Object.fromEntries(
      Object.entries(months)
        .sort(([a], [b]) => b.localeCompare(a))
        .slice(0, KEPT_MONTHS),
    );
    if (this.#file) {
      writeFileSync(this.#file, `${JSON.stringify(this.#months, null, 2)}\n`, {
        mode: 0o600,
      });
    }
  }
}

/** The months in the file, each with what it cost; none from a file that is missing or broken. */
function readMonths(file: string): Record<string, number> {
  try {
    const raw = JSON.parse(readFileSync(file, "utf8")) as unknown;
    return Object.fromEntries(
      Object.entries(
        raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {},
      ).flatMap(([month, cost]) =>
        /^\d{4}-\d{2}$/.test(month) &&
        typeof cost === "number" &&
        Number.isFinite(cost) &&
        cost >= 0
          ? [[month, cost]]
          : [],
      ),
    );
  } catch {
    return {};
  }
}
