/**
 * The runs of an order: each file that went to xTool Studio for it, of which the user
 * says which one really ran. A file opened again without having run is the same run,
 * later; once it ran, the next time is a run of its own, so that the history stays. Plain
 * functions, for the main process, the window and the tests.
 */
import { type BookedOrder, MAX_RUNS, type Run } from "./book.ts";

/** For how long after it was opened a file is asked about, in ms: a weekend between the laser and the desk. */
export const ASKED_FOR = 3 * 24 * 60 * 60 * 1000;

/** Whether two runs are of one file. */
export function sameFile(
  one: Pick<Run, "file">,
  two: Pick<Run, "file">,
): boolean {
  return (
    one.file.here === two.file.here ||
    (one.file.shared !== undefined && one.file.shared === two.file.shared)
  );
}

/** What a run made, whichever file it came from: the same plate, or part of it, on the same device. */
export function runKey({ plate, name, device }: Run): string {
  return `${plate} ${device} ${name}`;
}

/** The runs that an order keeps, as many as fit: the oldest that never ran go first, then the oldest. */
function kept(runs: readonly Run[]): Run[] {
  const left = [...runs];
  while (left.length > MAX_RUNS) {
    const idle = left.findIndex(({ ran }) => !ran);
    // The newest one, just added, is never the one to go.
    left.splice(idle >= 0 && idle < left.length - 1 ? idle : 0, 1);
  }
  return left;
}

/** The order with a run more, in place of one of the same file that didn't run. */
export function withRun(order: BookedOrder, run: Run): BookedOrder {
  const idle = order.runs.find((each) => !each.ran && sameFile(each, run));
  return {
    ...order,
    runs: kept([
      ...order.runs.filter((each) => each !== idle),
      idle ? { ...run, id: idle.id } : run,
    ]),
  };
}

/**
 * The order with a run that ran, or, `ran` null, one that didn't after all. An order
 * that was only asked for or approved is in production once something of it ran.
 */
export function withRan(
  order: BookedOrder,
  id: string,
  ran: Date | null,
  facts: Partial<Pick<Run, "hash" | "values" | "edited">> = {},
): BookedOrder {
  return {
    ...order,
    ...(ran && (order.state === "offer" || order.state === "approved")
      ? { state: "making" as const }
      : {}),
    runs: order.runs.map((run) => {
      if (run.id !== id) {
        return run;
      }
      const { ran: _before, ...rest } = run;
      return { ...rest, ...facts, ...(ran ? { ran: ran.toISOString() } : {}) };
    }),
  };
}

/** The run that ran last; undefined where none did. */
export function lastRan(order: Pick<BookedOrder, "runs">): Run | undefined {
  return order.runs
    .filter(({ ran }) => ran)
    .sort((a, b) => (a.ran as string).localeCompare(b.ran as string))
    .at(-1);
}

/** The run that ran last of each plate and part, as *Do it again* offers them, in the order they ran. */
export function ranRuns(order: Pick<BookedOrder, "runs">): Run[] {
  const last = new Map<string, Run>();
  const ran = order.runs
    .filter((run) => run.ran)
    .sort((a, b) => (a.ran as string).localeCompare(b.ran as string));
  for (const run of ran) {
    last.delete(runKey(run));
    last.set(runKey(run), run);
  }
  return [...last.values()];
}

/**
 * The run that the user is asked about: the newest file opened that didn't run yet, of
 * a plate of which none ran after it; none once it was opened too long ago.
 */
export function askedRun(
  order: Pick<BookedOrder, "runs">,
  now: Date,
): Run | undefined {
  return order.runs
    .filter(
      (run) =>
        !run.ran &&
        now.getTime() - Date.parse(run.opened) < ASKED_FOR &&
        !order.runs.some(
          (other) =>
            other.ran &&
            other.opened > run.opened &&
            runKey(other) === runKey(run),
        ),
    )
    .sort((a, b) => a.opened.localeCompare(b.opened))
    .at(-1);
}

/**
 * The run that ran last, where nobody said yet how it came out and it ran as short a
 * while ago as a file is asked about.
 */
export function untoldRun(
  order: Pick<BookedOrder, "runs">,
  now: Date,
  results: { readonly has: (run: string) => boolean },
): Run | undefined {
  const last = lastRan(order);
  return last &&
    last.values.length > 0 &&
    now.getTime() - Date.parse(last.ran as string) < ASKED_FOR &&
    !results.has(last.id)
    ? last
    : undefined;
}

/** The runs as an open order shows them, the newest first. */
export function shownRuns(order: Pick<BookedOrder, "runs">): Run[] {
  const time = (run: Run) => run.ran ?? run.opened;
  return [...order.runs].sort((a, b) => time(b).localeCompare(time(a)));
}
