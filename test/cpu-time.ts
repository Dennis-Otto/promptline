/**
 * How long a piece of work takes the processor, in ms, the better of two runs: the time of
 * this process alone, which another one at work on the same computer doesn't lengthen as it
 * does the time on the clock.
 */
export function cpuTime(work: () => void): number {
  const once = () => {
    const before = process.cpuUsage();
    work();
    const { user, system } = process.cpuUsage(before);
    return (user + system) / 1000;
  };
  return Math.min(once(), once());
}
