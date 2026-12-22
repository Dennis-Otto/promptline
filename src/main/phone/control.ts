/**
 * The phone as the window turns it on and off: the server of server.ts while the user
 * wants it, the phones of phones.ts, and the status that the sheet of the window
 * shows, with the QR code that pairs one more phone. docs/phone.md
 */
import type { PhoneStatus } from "../../shared/phone.ts";
import { homeAddresses } from "./addresses.ts";
import type { PhoneCertificate } from "./certificate.ts";
import type { PairedPhones } from "./phones.ts";
import { type PhoneOptions, type RunningPhone, startPhone } from "./server.ts";

/** What the server needs of the app, without the phones and without what the control adds. */
export type PhoneHost = Omit<
  PhoneOptions,
  "phones" | "changed" | "certificate"
> & {
  /** The certificate of the HTTPS bridge for the addresses of the computer; none without it. */
  readonly certificate?:
    | ((addresses: string[]) => PhoneCertificate)
    | undefined;
};

export class PhoneControl {
  private running: RunningPhone | null = null;
  /** The start or the stop under way, which the next waits for; it never fails. */
  private busy: Promise<unknown> = Promise.resolve();
  private problem: string | null = null;

  private readonly phones: PairedPhones;
  private readonly host: PhoneHost;
  private readonly changed: () => void;
  private readonly addresses: () => string[];
  private readonly start: typeof startPhone;

  constructor(
    phones: PairedPhones,
    host: PhoneHost,
    /** Called as the status changes: a phone paired, connected or gone. */
    changed: () => void,
    addresses: () => string[] = homeAddresses,
    start: typeof startPhone = startPhone,
  ) {
    this.phones = phones;
    this.host = host;
    this.changed = changed;
    this.addresses = addresses;
    this.start = start;
  }

  /** Starts the server where the user left it on at the last start of the app. */
  resume(): Promise<PhoneStatus> {
    return this.set(this.phones.on, false);
  }

  /** Lets phones reach the app, or no more; the status once the server runs or is gone. */
  set(on: boolean, pairs = true): Promise<PhoneStatus> {
    const next = this.busy.then(async () => {
      if (on !== this.phones.on) {
        this.phones.setOn(on);
      }
      if (on && !this.running) {
        try {
          const { certificate, ...host } = this.host;
          this.running = await this.start({
            ...host,
            phones: this.phones,
            changed: this.changed,
            ...(certificate
              ? { certificate: certificate(this.addresses()) }
              : {}),
          });
          this.problem = null;
        } catch (error) {
          this.problem = (error as Error).message;
        }
      } else if (!on) {
        this.problem = null;
        const running = this.running;
        this.running = null;
        await running?.close();
      }
      return this.status(pairs);
    });
    this.busy = next;
    return next;
  }

  /** Takes a phone off the list, and closes its page where it is open. */
  remove(id: string): PhoneStatus {
    if (this.phones.remove(id)) {
      this.running?.drop(id);
    }
    return this.status();
  }

  /** Tells the pages of the phones that the chat or the drawing changed, which they get a moment later. */
  update(): void {
    this.running?.changed();
  }

  /** Whether the page of a phone is open and in front. */
  watching(): boolean {
    return this.running?.watching() ?? false;
  }

  /** The address of the page, as a push opens it; null while the server is off or there is no network. */
  link(): string | null {
    const running = this.running;
    const first = running ? this.addresses()[0] : undefined;
    return running && first ? `http://${first}:${running.port}/` : null;
  }

  /**
   * What the sheet shows: the code to pair with only while the server runs, and only
   * where the sheet asks for it by `pairs`, so that no code pairs a phone while nobody
   * looks at it; none for a moment after wrong codes ended the last.
   */
  status(pairs = true): PhoneStatus {
    const running = this.running;
    const paused = running !== null && this.phones.paused;
    const pairing = running && pairs && !paused ? this.phones.code() : null;
    return {
      on: this.phones.on,
      port: running?.port ?? null,
      addresses: running ? this.addresses() : [],
      code: pairing?.code ?? null,
      short: pairing?.short ?? null,
      expires: pairing?.expires ?? null,
      phones: this.phones.list(),
      connected: running?.connected() ?? 0,
      open: running?.open() ?? [],
      problem: this.phones.on ? this.problem : null,
      ...(paused ? { paused } : {}),
    };
  }

  /** Ends the server, as the app quits; the choice of the user stays for the next start. */
  async close(): Promise<void> {
    await this.busy;
    const running = this.running;
    this.running = null;
    await running?.close();
  }
}
