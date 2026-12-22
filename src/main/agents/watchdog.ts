/**
 * The watch over a turn of an agent that hangs: where its stream says nothing for a
 * while, a longer one while it writes the call of a tool, and other than while a tool
 * of Promptline runs, the chat hears that it stalled,
 * again after each further while, so that the user may try once more or stop it.
 * Plain functions over the events of a turn, with a clock to give, for the tests.
 */
import type { ChatEvent } from "./claude.ts";

/** How long a turn may say nothing before the chat shows that it waits, in ms. */
export const STALL_AFTER = 60_000;

/**
 * How many times as long it may say nothing while it writes the call of a tool: the
 * stream says which tool it calls, then nothing until all that goes with it is written,
 * which for a whole drawing in one batch takes minutes.
 */
export const CALL_PATIENCE = 5;

/** A turn that has said nothing for a while: for how long, in whole seconds. */
export interface Stalled {
  readonly type: "stalled";
  readonly seconds: number;
}

/** The timers of the watch. */
export interface Clock {
  set(run: () => void, ms: number): unknown;
  clear(timer: unknown): void;
}

const TIMERS: Clock = {
  set: (run, ms) => setTimeout(run, ms),
  clear: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
};

/**
 * The events of a turn as they come, and between them that it stalled, after each
 * `after` ms in which it said nothing, the first time only after CALL_PATIENCE as many
 * while it writes the call of a tool; never while a tool of Promptline that it called
 * runs, as a nesting or a wait for pictures may take minutes.
 */
export async function* watchdog(
  events: AsyncIterable<ChatEvent>,
  after: number = STALL_AFTER,
  clock: Clock = TIMERS,
): AsyncGenerator<ChatEvent | Stalled> {
  const iterator = events[Symbol.asyncIterator]();
  // The tools of Promptline that run, by the ids of their calls.
  const running = new Set<string>();
  let pending: Promise<IteratorResult<ChatEvent>> | null = null;
  // Whether it writes a call, and for how many ms it said nothing.
  let writing = false;
  let quiet = 0;
  for (;;) {
    pending ??= iterator.next();
    let timer: unknown = null;
    const patience = writing && quiet === 0 ? after * CALL_PATIENCE : after;
    const next = await (running.size > 0
      ? pending
      : Promise.race([
          pending,
          new Promise<null>((resolve) => {
            timer = clock.set(() => resolve(null), patience);
          }),
        ]));
    clock.clear(timer);
    if (next === null) {
      quiet += patience;
      yield { type: "stalled", seconds: Math.round(quiet / 1000) };
      continue;
    }
    if (next.done) {
      return;
    }
    pending = null;
    quiet = 0;
    const event = next.value;
    writing = event.type === "calling";
    if (event.type === "tool") {
      running.add(event.id);
    } else if (event.type === "tool-result") {
      running.delete(event.id);
    }
    yield event;
  }
}

/**
 * The message that a turn tried again sends: the same where the agent changed nothing
 * before it hung, else one that has it go on from the drawing as it is now.
 */
export function retryMessage(message: string, changed: boolean): string {
  return changed
    ? `Your answer to the message below stopped while you worked, after you had changed the drawing. Read it again with get_document and go on with what is left, without doing again what is done. The message was:\n${message}`
    : message;
}
