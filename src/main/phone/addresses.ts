/**
 * The addresses of this computer in the home network, for the QR code of the window:
 * the IPv4 addresses of a private network, the likeliest first, those of a Wi-Fi or a
 * cable before those of virtual machines, WSL and VPNs.
 */
import { type NetworkInterfaceInfo, networkInterfaces } from "node:os";
import { privateAddress } from "./guard.ts";

/** Adapters that a phone never reaches: those of virtual machines, containers and tunnels. */
const VIRTUAL =
  /vEthernet|WSL|Hyper-V|VirtualBox|vboxnet|VMware|vmnet|docker|br-|veth|utun|tun|tap|ZeroTier|Tailscale|Loopback/i;

/** How likely a phone reaches an address: 192.168 before 10 before 172.16, those of real adapters first. */
function rank(name: string, address: string): number {
  const family = address.startsWith("192.168.")
    ? 0
    : address.startsWith("10.")
      ? 1
      : 2;
  return (VIRTUAL.test(name) ? 10 : 0) + family;
}

/** The addresses of the home network, the likeliest first, without loopback and link-local ones. */
export function homeAddresses(
  adapters: NodeJS.Dict<NetworkInterfaceInfo[]> = networkInterfaces(),
): string[] {
  const found: { address: string; rank: number }[] = [];
  for (const [name, infos] of Object.entries(adapters)) {
    for (const info of infos ?? []) {
      if (
        info.family === "IPv4" &&
        !info.internal &&
        privateAddress(info.address) &&
        !info.address.startsWith("169.254.") &&
        !info.address.startsWith("127.")
      ) {
        found.push({ address: info.address, rank: rank(name, info.address) });
      }
    }
  }
  return [
    ...new Set(
      found.sort((a, b) => a.rank - b.rank).map((each) => each.address),
    ),
  ];
}
