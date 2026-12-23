/**
 * The clients that the user allows to call the MCP server, each with a token of its
 * own, such as Claude Code in a terminal or another agent. The app shows a new token
 * once and keeps only its SHA-256 hash, in a file of the user's data that the user
 * alone may read; a client taken back gets 401 at its next call.
 */
import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { readKept, writeWholeSync } from "../write-whole.ts";

/** A client that the user allows, without its token. */
export interface AllowedClient {
  readonly id: string;
  readonly name: string;
  /** When the user allowed it, as an ISO time. */
  readonly created: string;
  /** When it last called the server, as an ISO time; none before its first call. */
  readonly lastUsed?: string;
}

/** Why a client wasn't allowed: no name or one too long, or a name that another or the chat has. */
export type AllowRefusal = "name" | "taken";

interface Kept extends AllowedClient {
  /** The SHA-256 hash of its token, as hex. */
  readonly hash: string;
}

/**
 * The names that the agents of the chat and Promptline itself give their steps: a client
 * of the same name would have its steps counted, and taken back, as those of an answer.
 */
export const OWN_NAMES: readonly string[] = [
  "Claude Code",
  "Codex",
  "Promptline",
];

/** The longest name of a client. */
export const NAME_LIMIT = 40;
/** How long a last use stays as it is, so that a busy client doesn't write the file at each call. */
export const USE_INTERVAL = 60_000;
/** The start of each token, so that the user tells it from other secrets. */
export const TOKEN_PREFIX = "pl_";

function hashOf(token: string): Buffer {
  return createHash("sha256").update(token).digest();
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

/**
 * The clients in the file, each one that isn't a client left out; none for a file that is
 * missing, or for a broken one, which is put aside, as it may hold what can be saved.
 */
function readClients(file: string): Kept[] {
  return readKept(
    file,
    (text) => {
      const raw: unknown = JSON.parse(text);
      if (!Array.isArray(raw)) {
        throw new Error("The file holds no list of clients.");
      }
      return raw.filter(isKept);
    },
    [],
  );
}

/** The clients that the user allows; without a file, they stay in memory. */
export class AllowedClients {
  private kept: Kept[];
  private readonly file: string | null;
  private readonly now: () => Date;

  constructor(file: string | null, now: () => Date = () => new Date()) {
    this.file = file;
    this.now = now;
    this.kept = file ? readClients(file) : [];
  }

  /** The clients, in the order the user allowed them. */
  list(): AllowedClient[] {
    return this.kept.map(({ hash: _hash, ...client }) => client);
  }

  /** Allows a client by its name, and returns its token, which the app shows this once. */
  allow(
    name: string,
  ):
    | { readonly client: AllowedClient; readonly token: string }
    | { readonly refused: AllowRefusal } {
    const trimmed = name.trim();
    if (trimmed.length === 0 || trimmed.length > NAME_LIMIT) {
      return { refused: "name" };
    }
    if (
      [...OWN_NAMES, ...this.kept.map((each) => each.name)].some(
        (name) => name.toLowerCase() === trimmed.toLowerCase(),
      )
    ) {
      return { refused: "taken" };
    }
    const token = `${TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;
    const client: AllowedClient = {
      id: randomUUID(),
      name: trimmed,
      created: this.now().toISOString(),
    };
    const kept = [
      ...this.kept,
      { ...client, hash: hashOf(token).toString("hex") },
    ];
    // Written first: a client whose token nobody saw, as the disk took no more, is none.
    this.save(kept);
    this.kept = kept;
    return { client, token };
  }

  /** Takes a client back; false for one that isn't allowed. */
  revoke(id: string): boolean {
    const left = this.kept.filter((each) => each.id !== id);
    if (left.length === this.kept.length) {
      return false;
    }
    // Taken back at once, also where the file can't be written, which says so.
    this.kept = left;
    this.save(left);
    return true;
  }

  /** The name of the client of a token, its use noted; undefined for a token of no allowed client. */
  get(token: string): string | undefined {
    const hash = hashOf(token);
    const found = this.kept.find((each) =>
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
      this.kept = this.kept.map((each) =>
        each === found ? { ...each, lastUsed: now.toISOString() } : each,
      );
      // A file that can't be written leaves the call allowed; the use stays in memory.
      try {
        this.save(this.kept);
      } catch {}
    }
    return found.name;
  }

  /** Writes the file whole, so that a crash in between locks no client out. */
  private save(kept: readonly Kept[]): void {
    if (this.file) {
      writeWholeSync(this.file, `${JSON.stringify(kept, null, 2)}\n`);
    }
  }
}

/** The command that adds Promptline to Claude Code in a terminal, with the token of a client. */
export function claudeCommand(url: string, token: string): string {
  return `claude mcp add --transport http promptline ${url} --header "Authorization: Bearer ${token}"`;
}
