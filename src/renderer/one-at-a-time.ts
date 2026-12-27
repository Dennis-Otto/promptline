/**
 * What a click does once although it is clicked twice: the second click comes while the
 * first is still on its way to the main process, and would keep, book or add the same again.
 */

/** A step that does nothing while it runs already. */
export function oneAtATime(run: () => Promise<void>): () => Promise<void> {
  let running = false;
  return async () => {
    if (running) {
      return;
    }
    running = true;
    try {
      await run();
    } finally {
      running = false;
    }
  };
}

/** Steps that come one after the other, each once the one before it is done, however that ended. */
export function inTurn(): (run: () => Promise<void>) => Promise<void> {
  let last: Promise<void> = Promise.resolve();
  return (run) => {
    const next = last.then(run);
    last = next.catch(() => {});
    return next;
  };
}
