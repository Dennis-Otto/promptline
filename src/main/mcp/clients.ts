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
import { readFileSync, writeFileSync } from "node:fs";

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

/** The clients in the file; none for a file that is missing or broken, and each one that isn't a client left out. */
function readKept(file: string): Kept[] {
  try {
    const raw: unknown = JSON.parse(readFileSync(file, "utf8"));
    return Array.isArray(raw) ? raw.filter(isKept) : [];
  } catch {
    return [];
  }
}

/** The clients that the user allows; without a file, they stay in memory. */
export class AllowedClients {
  private kept: Kept[];
  private readonly file: string | null;
  private readonly now: () => Date;

  constructor(file: string | null, now: () => Date = () => new Date()) {
    this.file = file;
    this.now = now;
    this.kept = file ? readKept(file) : [];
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
    this.kept = [
      ...this.kept,
      { ...client, hash: hashOf(token).toString("hex") },
    ];
    this.save();
    return { client, token };
  }

  /** Takes a client back; false for one that isn't allowed. */
  revoke(id: string): boolean {
    const left = this.kept.filter((each) => each.id !== id);
    if (left.length === this.kept.length) {
      return false;
    }
    this.kept = left;
    this.save();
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
        this.save();
      } catch {}
    }
    return found.name;
  }

  private save(): void {
    if (this.file) {
      writeFileSync(this.file, `${JSON.stringify(this.kept, null, 2)}\n`, {
        mode: 0o600,
      });
    }
  }
}

/** The command that adds Promptline to Claude Code in a terminal, with the token of a client. */
export function claudeCommand(url: string, token: string): string {
  return `claude mcp add --transport http promptline ${url} --header "Authorization: Bearer ${token}"`;
}
