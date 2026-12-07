/**
 * The phones that the user paired, and whether a phone may reach the app at all. The
 * QR code of the window holds a code that pairs one phone within PAIR_TIME; the phone
 * gets a key of its own for its browser, of which the app keeps only the SHA-256 hash,
 * in a file of the user's data that the user alone may read. A phone taken off the
 * list gets 401 at its next call.
 */
import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { PAIR_TIME, type PairedPhone } from "../../shared/phone.ts";

/** The most phones that stay paired; a new one beyond takes the place of the one paired first. */
export const MAX_PHONES = 10;
/** How long a last use stays as it is, so that a phone that asks often doesn't write the file each time. */
export const USE_INTERVAL = 60_000;

interface Kept extends PairedPhone {
  /** The SHA-256 hash of its key, as hex. */
  readonly hash: string;
}

/** What the file keeps: whether the server runs, and the phones. */
interface Stored {
  readonly on: boolean;
  readonly phones: readonly Kept[];
}

function hashOf(key: string): Buffer {
  return createHash("sha256").update(key).digest();
}

function isKept(raw: unknown): raw is Kept {
  const each = raw as Record<string, unknown> | null;
  return (
    typeof each === "object" &&
    each !== null &&
    typeof each.id === "string" &&
    typeof each.name === "string" &&
    typeof each.created === "string" &&
    typeof each.hash === "string" &&
    /^[0-9a-f]{64}$/.test(each.hash) &&
    (each.lastUsed === undefined || typeof each.lastUsed === "string")
  );
}

/** What the file says; off and none for a file that is missing or broken. */
function readStored(file: string): Stored {
  try {
    const raw = JSON.parse(readFileSync(file, "utf8")) as Record<
      string,
      unknown
    > | null;
    return {
      on: raw?.on === true,
      phones: Array.isArray(raw?.phones) ? raw.phones.filter(isKept) : [],
    };
  } catch {
    return { on: false, phones: [] };
  }
}

/** Whether two secrets are the same, in a time that tells nothing of where they differ. */
function same(a: string, b: string): boolean {
  const [left, right] = [Buffer.from(a), Buffer.from(b)];
  return left.length === right.length && timingSafeEqual(left, right);
}

/** The phones that the user paired; without a file, they stay in memory. */
export class PairedPhones {
  private stored: Stored;
  private pairing: { readonly code: string; readonly expires: number } | null =
    null;
  private readonly file: string | null;
  private readonly now: () => Date;

  constructor(file: string | null, now: () => Date = () => new Date()) {
    this.file = file;
    this.now = now;
    this.stored = file ? readStored(file) : { on: false, phones: [] };
  }

  /** Whether a phone may reach the app, as the user last chose. */
  get on(): boolean {
    return this.stored.on;
  }

  setOn(on: boolean): void {
    this.stored = { ...this.stored, on };
    this.pairing = null;
    this.save();
  }

  /** The phones, in the order they were paired. */
  list(): PairedPhone[] {
    return this.stored.phones.map(({ hash: _hash, ...phone }) => phone);
  }

  /** The code that pairs one more phone: the one of before while it holds, else a new one. */
  code(): { readonly code: string; readonly expires: number } {
    const now = this.now().getTime();
    if (!this.pairing || this.pairing.expires - now < PAIR_TIME / 2) {
      this.pairing = {
        code: randomBytes(18).toString("base64url"),
        expires: now + PAIR_TIME,
      };
    }
    return this.pairing;
  }

  /**
   * Pairs a phone by the code of the QR code, which then pairs no other, and returns
   * the key of the phone; null for a code that is wrong or ran out.
   */
  pair(code: string, name: string): { key: string; phone: PairedPhone } | null {
    const pairing = this.pairing;
    if (
      !pairing ||
      pairing.expires <= this.now().getTime() ||
      !same(code, pairing.code)
    ) {
      return null;
    }
    this.pairing = null;
    const key = randomBytes(32).toString("base64url");
    const phone: PairedPhone = {
      id: randomUUID(),
      name,
      created: this.now().toISOString(),
    };
    this.stored = {
      ...this.stored,
      phones: [
        ...this.stored.phones.slice(-(MAX_PHONES - 1)),
        { ...phone, hash: hashOf(key).toString("hex") },
      ],
    };
    this.save();
    return { key, phone };
  }

  /** The phone of a key, its use noted; undefined for a key of no paired phone. */
  phone(key: string): PairedPhone | undefined {
    const hash = hashOf(key);
    let found = this.stored.phones.find((each) =>
      timingSafeEqual(Buffer.from(each.hash, "hex"), hash),
    );
    if (!found) {
      return undefined;
    }
    const now = this.now();
    if (
      found.lastUsed === undefined ||
      now.getTime() - Date.parse(found.lastUsed) >= USE_INTERVAL
    ) {
      const used: Kept = { ...found, lastUsed: now.toISOString() };
      this.stored = {
        ...this.stored,
        phones: this.stored.phones.map((each) =>
          each === found ? used : each,
        ),
      };
      found = used;
      this.save();
    }
    const { hash: _hash, ...phone } = found;
    return phone;
  }

  /** Takes a phone off the list; false for one that isn't on it. */
  remove(id: string): boolean {
    const left = this.stored.phones.filter((each) => each.id !== id);
    if (left.length === this.stored.phones.length) {
      return false;
    }
    this.stored = { ...this.stored, phones: left };
    this.save();
    return true;
  }

  /** Writes the file; one that can't be written leaves the phones in memory, as they are. */
  private save(): void {
    if (this.file) {
      try {
        writeFileSync(this.file, `${JSON.stringify(this.stored, null, 2)}\n`, {
          mode: 0o600,
        });
      } catch {}
    }
  }
}
