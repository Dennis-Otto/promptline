/** Which steps of the walk of test/e2e.mjs a run takes, and how long each took. */

/** A step of the walk: its name, what it does, and the steps whose drawing or chat it goes on with. */
type Step<Work> = readonly [
  name: string,
  work: Work,
  after?: readonly string[],
];

/** The steps with these names and those that they go on with, in the order of the walk. */
function withThoseBefore<Work>(
  walk: readonly Step<Work>[],
  names: Iterable<string>,
): readonly Step<Work>[] {
  const taken = new Set(names);
  for (const each of taken) {
    for (const before of walk.find(([name]) => name === each)?.[2] ?? []) {
      taken.add(before);
    }
  }
  return walk.filter(([name]) => taken.has(name));
}

/**
 * The steps that the environment asks for: with PROMPTLINE_E2E_ONLY those that it names,
 * such as `quote,plates`, with those that they go on with; with PROMPTLINE_E2E_HALF the
 * first or the second half, so that two runs share the walk; else all of them.
 */
export function chosenSteps<Work>(
  walk: readonly Step<Work>[],
  secondHalf: string,
  environment: Readonly<Record<string, string | undefined>>,
): readonly Step<Work>[] {
  const names = walk.map(([name]) => name);
  const only = (environment.PROMPTLINE_E2E_ONLY ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name !== "");
  const unknown = only.filter((name) => !names.includes(name));
  if (unknown.length > 0) {
    throw new Error(
      `The walk has no step ${unknown.join(", ")}. Its steps: ${names.join(", ")}.`,
    );
  }
  if (only.length > 0) {
    return withThoseBefore(walk, only);
  }
  const half = environment.PROMPTLINE_E2E_HALF;
  if (!half) {
    return walk;
  }
  const middle = names.indexOf(secondHalf);
  if (middle < 1 || !["1", "2"].includes(half)) {
    throw new Error(
      `PROMPTLINE_E2E_HALF is 1 or 2, not ${half}, and the second half begins at a step of the walk, not at ${secondHalf}.`,
    );
  }
  return half === "1"
    ? walk.slice(0, middle)
    : withThoseBefore(walk, names.slice(middle));
}

/** How long the walk took, and which of its steps took longest. */
export function stepTimes(
  took: readonly (readonly [name: string, ms: number])[],
  longest = 10,
): string {
  const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
  const all = took.reduce((sum, [, ms]) => sum + ms, 0);
  const slowest = [...took]
    .sort(([, one], [, other]) => other - one)
    .slice(0, longest)
    .map(([name, ms]) => `${name} ${seconds(ms)}`);
  return `The walk: ${took.length} steps in ${seconds(all)}; the longest: ${slowest.join(", ")}.`;
}
