/**
 * The phones that the user paired, and whether a phone may reach the app at all. The
 * QR code of the window holds a code that pairs one phone within PAIR_TIME, and the
 * window shows six digits beside it that do the same where they are typed, as in an
 * app on the home screen of an iPhone, which keeps no cookie of Safari. The phone
 * gets a key of its own for its browser, of which the app keeps only the SHA-256 hash,
 * in a file of the user's data that the user alone may read. A phone taken off the
 * list gets 401 at its next call.
 *
 * A paired phone may also hand its pairing to Safari, as the app on the home screen of
 * an iPhone does, which has no picture-in-picture: a link that pairs one browser, once,
 * within HANDOVER_TIME, as "<name of the phone> · Safari". Each phone has one such entry,
 * which a later link gives a new key.
 */
import {
  createHash,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { PAIR_TIME, type PairedPhone } from "../../shared/phone.ts";
import { readKept, writeWholeSync } from "../write-whole.ts";
import { type HomeAssistant, homeAssistantOf } from "./notify.ts";

/** The most phones that stay paired; a new one beyond takes the place of the one longest unused. */
export const MAX_PHONES = 10;
/** The wrong codes that end a pairing, so that six digits can't be guessed. */
export const MAX_MISSES = 5;
/** How long no code pairs after them, in ms, so that a new one is no new chance to guess at once. */
export const MISS_PAUSE = 20_000;
/** How long a link that hands a phone's pairing to Safari holds, in ms. */
export const HANDOVER_TIME = 2 * 60_000;
/** What the name of a phone paired by such a link ends in. */
export const SAFARI = " · Safari";
/** How long a last use stays as it is, so that a phone that asks often doesn't write the file each time. */
export const USE_INTERVAL = 60_000;

interface Kept extends PairedPhone {
  /** The SHA-256 hash of its key, as hex. */
  readonly hash: string;
  /** The phone whose link to Safari paired it, by its id. */
  readonly from?: string;
}

/** What the file keeps: whether the server runs, the phones, and where the push goes. */
interface Stored {
  readonly on: boolean;
  readonly phones: readonly Kept[];
  readonly notify?: HomeAssistant;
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
    (each.lastUsed === undefined || typeof each.lastUsed === "string") &&
    (each.from === undefined || typeof each.from === "string")
  );
}

/** A phone as the window and the server see it: without the hash of its key, or where it came from. */
function shownOf({ hash: _hash, from: _from, ...phone }: Kept): PairedPhone {
  return phone;
}

/**
 * What the file says; off and none for a file that is missing, or that is broken, which
 * is put aside.
 */
function readStored(file: string): Stored {
  return readKept<Stored>(
    file,
    (text) => {
      const raw = JSON.parse(text) as Record<string, unknown> | null;
      const notify = homeAssistantOf(raw?.notify);
      return {
        on: raw?.on === true,
        phones: Array.isArray(raw?.phones) ? raw.phones.filter(isKept) : [],
        ...(notify ? { notify } : {}),
      };
    },
    { on: false, phones: [] },
  );
}

/** When a phone last asked for anything, else when it was paired, in ms since 1970. */
function usedAt({ lastUsed, created }: Kept): number {
  return Date.parse(lastUsed ?? created);
}

/**
 * The phones with room for one more, and the ids of those that made it: the one longest
 * unused goes first, one whose page is open only after all others, and never `spared`,
 * the phone whose link pairs the new one.
 */
function withRoom(
  phones: readonly Kept[],
  open: readonly string[],
  spared?: Kept,
): { phones: Kept[]; gone: string[] } {
  const last = (each: Kept) =>
    open.includes(each.id) ? Number.MAX_SAFE_INTEGER : usedAt(each);
  const gone = phones
    .filter((each) => each !== spared)
    .sort((one, other) => last(one) - last(other))
    .slice(0, Math.max(0, phones.length - (MAX_PHONES - 1)))
    .map((each) => each.id);
  return { phones: phones.filter((each) => !gone.includes(each.id)), gone };
}

/** A pairing: the code of the QR code, the six digits to type, and when both end, in ms since 1970. */
export interface PairingCode {
  readonly code: string;
  readonly short: string;
  readonly expires: number;
}

/** Whether two secrets are the same, in a time that tells nothing of where they differ. */
function same(a: string, b: string): boolean {
  const [left, right] = [Buffer.from(a), Buffer.from(b)];
  return left.length === right.length && timingSafeEqual(left, right);
}

/** A link to Safari on its way: the phone it came from, and when it ends, in ms since 1970. */
interface Handover {
  readonly from: string;
  readonly expires: number;
}

/** The phones that the user paired; without a file, they stay in memory. */
export class PairedPhones {
  private stored: Stored;
  private pairing: PairingCode | null = null;
  /** The links to Safari on their way, by the SHA-256 hash of their code, as hex. */
  private handovers = new Map<string, Handover>();
  /** The wrong codes since the pairing began. */
  private misses = 0;
  /** When a new code may take the place of one that wrong codes ended, in ms since 1970. */
  private pausedUntil = 0;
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
    this.handovers.clear();
    this.save();
  }

  /** Where the push of Home Assistant goes, which tells the phone that the agent is done; null for nowhere. */
  get notify(): HomeAssistant | null {
    return this.stored.notify ?? null;
  }

  setNotify(notify: HomeAssistant | null): void {
    const { notify: _before, ...rest } = this.stored;
    this.stored = notify ? { ...rest, notify } : rest;
    this.save();
  }

  /** The phones, in the order they were paired. */
  list(): PairedPhone[] {
    return this.stored.phones.map(shownOf);
  }

  /** Whether wrong codes ended the last pairing a moment ago, so that there is no new code yet. */
  get paused(): boolean {
    return this.now().getTime() < this.pausedUntil;
  }

  /** The code that pairs one more phone: the one of before while it holds, else a new one. */
  code(): PairingCode {
    const now = this.now().getTime();
    if (!this.pairing || this.pairing.expires - now < PAIR_TIME / 2) {
      this.pairing = {
        code: randomBytes(18).toString("base64url"),
        short: String(randomInt(1_000_000)).padStart(6, "0"),
        expires: now + PAIR_TIME,
      };
      this.misses = 0;
    }
    return this.pairing;
  }

  /**
   * Pairs a phone by the code of the QR code or by the six digits, which then pair no
   * other, and returns the key of the phone, and the ids of those that made room for
   * it, those whose page is `open` last; null for a code that is wrong or ran out. The
   * fifth wrong code ends the pairing.
   */
  pair(
    code: string,
    name: string,
    open: readonly string[] = [],
  ): { key: string; phone: PairedPhone; gone: string[] } | null {
    const pairing = this.pairing;
    if (!pairing || pairing.expires <= this.now().getTime()) {
      return null;
    }
    const digits = code.replace(/\s/g, "");
    const right = /^\d{6}$/.test(digits)
      ? same(digits, pairing.short)
      : same(code, pairing.code);
    if (!right) {
      this.misses += 1;
      if (this.misses >= MAX_MISSES) {
        this.pairing = null;
        this.pausedUntil = this.now().getTime() + MISS_PAUSE;
      }
      return null;
    }
    this.pairing = null;
    const key = randomBytes(32).toString("base64url");
    const phone: PairedPhone = {
      id: randomUUID(),
      name,
      created: this.now().toISOString(),
    };
    const { phones, gone } = withRoom(this.stored.phones, open);
    this.stored = {
      ...this.stored,
      phones: [...phones, { ...phone, hash: hashOf(key).toString("hex") }],
    };
    this.save();
    return { key, phone, gone };
  }

  /** The phone of a key, its use noted; undefined for a key of no paired phone. */
  phone(key: string): PairedPhone | undefined {
    const hash = hashOf(key);
    const found = this.stored.phones.find((each) =>
      timingSafeEqual(Buffer.from(each.hash, "hex"), hash),
    );
    return found && shownOf(this.noted(found));
  }

  /** Notes that a phone was used until now, as its page closes, which only listened. */
  used(id: string): void {
    const found = this.stored.phones.find((each) => each.id === id);
    if (found) {
      this.noted(found);
    }
  }

  /** A phone with its use of now noted, once in USE_INTERVAL. */
  private noted(phone: Kept): Kept {
    const now = this.now();
    if (
      phone.lastUsed !== undefined &&
      now.getTime() - Date.parse(phone.lastUsed) < USE_INTERVAL
    ) {
      return phone;
    }
    const used: Kept = { ...phone, lastUsed: now.toISOString() };
    this.stored = {
      ...this.stored,
      phones: this.stored.phones.map((each) => (each === phone ? used : each)),
    };
    this.save();
    return used;
  }

  /**
   * A link that hands the pairing of a phone to Safari: its code, which only the hash of
   * it is kept of, in memory, and when it ends. A newer link of the same phone ends the
   * one before. Null while the server is off, or for a phone that isn't paired.
   */
  handover(id: string): { code: string; expires: number } | null {
    if (!this.stored.on || !this.stored.phones.some((each) => each.id === id)) {
      return null;
    }
    const now = this.now().getTime();
    for (const [hash, each] of this.handovers) {
      if (each.from === id || each.expires <= now) {
        this.handovers.delete(hash);
      }
    }
    const code = randomBytes(24).toString("base64url");
    const expires = now + HANDOVER_TIME;
    this.handovers.set(hashOf(code).toString("hex"), { from: id, expires });
    return { code, expires };
  }

  /**
   * Uses up a link to Safari without pairing anything, as for a browser that is paired
   * already. Each link holds once, however it is used.
   */
  spendHandover(code: string): void {
    this.useHandover(code);
  }

  /**
   * Pairs the browser that opened a link to Safari, as "<name of the phone> · Safari",
   * and returns its key, as pair() does. Where the phone paired a browser so before,
   * that one gets the new key, so that each phone has one Safari on the list and the
   * key of before gets 401: its id is among those gone. Null for a link that is wrong,
   * used, ran out, or whose phone was taken off the list, and while the server is off.
   */
  takeHandover(
    code: string,
    open: readonly string[] = [],
  ): {
    key: string;
    phone: PairedPhone;
    replaced: boolean;
    gone: string[];
  } | null {
    const from = this.useHandover(code);
    if (!from) {
      return null;
    }
    const key = randomBytes(32).toString("base64url");
    const hash = hashOf(key).toString("hex");
    const name = from.name.endsWith(SAFARI)
      ? from.name
      : `${from.name}${SAFARI}`;
    const before = this.stored.phones.find((each) => each.from === from.id);
    let phones: Kept[];
    let kept: Kept;
    let gone: string[];
    if (before) {
      gone = [before.id];
      kept = { ...before, name, hash };
      phones = this.stored.phones.map((each) =>
        each === before ? kept : each,
      );
    } else {
      kept = {
        id: randomUUID(),
        name,
        created: this.now().toISOString(),
        hash,
        from: from.id,
      };
      const room = withRoom(this.stored.phones, open, from);
      gone = room.gone;
      phones = [...room.phones, kept];
    }
    this.stored = { ...this.stored, phones };
    this.save();
    return { key, phone: shownOf(kept), replaced: before !== undefined, gone };
  }

  /** The phone that a link to Safari came from, the link used up; null for none that holds. */
  private useHandover(code: string): Kept | null {
    // By the hash of the code, so that how long the search takes says nothing of it.
    const hash = hashOf(code).toString("hex");
    const handover = this.handovers.get(hash);
    this.handovers.delete(hash);
    // The links end as the server is turned off, which forgets them.
    if (!handover || handover.expires <= this.now().getTime()) {
      return null;
    }
    return this.stored.phones.find((each) => each.id === handover.from) ?? null;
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

  /**
   * Writes the file whole, as it is written again each minute that a phone is used and a
   * crash in between would forget every phone; one that can't be written leaves the
   * phones in memory, as they are.
   */
  private save(): void {
    if (this.file) {
      try {
        writeWholeSync(this.file, `${JSON.stringify(this.stored, null, 2)}\n`);
      } catch {}
    }
  }
}
