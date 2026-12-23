/**
 * A clock of the time that this process takes the processor, in ms from now on, for a test
 * that asks that work never takes minutes again: another process at work on the same
 * computer doesn't lengthen it as it does the time on the clock. Windows counts it in
 * steps of some 16 ms, so work to compare with another has to take many of them.
 */
export function cpuClock(): () => number {
  const before = process.cpuUsage();
  return () => {
    const { user, system } = process.cpuUsage(before);
    return (user + system) / 1000;
  };
}

/**
 * How long a piece of work takes the processor, in ms, the better of two runs, as
 * cpuClock measures it.
 */
export function cpuTime(work: () => void): number {
  const once = () => {
    const spent = cpuClock();
    work();
    return spent();
  };
  return Math.min(once(), once());
}
