/**
 * How long something takes this computer to work out, in ms of the processor that this
 * process used for it. A clock on the wall counts the time that the process waited too:
 * beside eleven other test runs, the tabs of 2,000 stickers took over 4 s by it, and
 * 0.4 s by the processor, so that a limit of 4 s failed for the load alone. Each test
 * file has a process of its own, so nothing else of the tests counts.
 */
export function cpuTime(work: () => void): number {
  const before = process.cpuUsage();
  work();
  const { user, system } = process.cpuUsage(before);
  return (user + system) / 1000;
}
