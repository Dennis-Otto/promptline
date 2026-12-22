/**
 * The limits of the user's plans as Claude Code and Codex told them last, kept in a
 * file of their own in the user's data, so that the chat shows them as it opens,
 * before the agent answers again; apart from the settings, as they are no choice of
 * the user.
 */
import { readFileSync } from "node:fs";
import {
  type AgentLimits,
  type KnownLimits,
  knownLimitsFrom,
} from "../shared/agent-usage.ts";
import { writeWholeSync } from "./write-whole.ts";

/** The limits of a file, each where it is right; none where the file is missing or no JSON. */
export function readLimits(file: string): KnownLimits {
  try {
    return knownLimitsFrom(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    return {};
  }
}

/**
 * Writes the limits, readable and writable by the user alone. Where they can't be
 * written, they stay in memory until they are told anew: a turn that is done ends all
 * the same.
 */
export function writeLimits(file: string, limits: KnownLimits): void {
  try {
    writeWholeSync(file, `${JSON.stringify(limits, null, 2)}\n`);
  } catch {
    // Told anew with the next turn.
  }
}

/** The limits known with those that an agent told now, unless those known are newer. */
export function withLimits(
  known: KnownLimits,
  limits: AgentLimits,
): KnownLimits {
  const before = known[limits.agent];
  return before && before.at > limits.at
    ? known
    : { ...known, [limits.agent]: limits };
}
