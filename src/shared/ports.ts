/**
 * The ports from 1024 on that a browser and fetch open no page at, as another service
 * has them (the bad ports of the Fetch standard). A system gives one of them as a free
 * port all the same where its free ports begin that low, as on some computers with
 * Windows, where `netsh int ipv4 show dynamicport tcp` says so.
 */
export const REFUSED_PORTS: ReadonlySet<number> = new Set([
  1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666,
  6667, 6668, 6669, 6679, 6697, 10080,
]);
