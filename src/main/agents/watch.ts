/**
 * The processes of Claude Code that wait for the next message of the chat, in a file
 * of the profile, so that a start of the app after a crash ends those that outlived
 * it. Each goes in with the app that started it and with a mark of its command line,
 * the configuration of MCP of the profile: a process that only got the number of one
 * after it ended, or one that another app started, is never ended.
 */

/** A process that an app started, by its number. */
export interface Watched {
  readonly pid: number;
  /** What its command line holds, such as the path of the configuration of MCP. */
  readonly mark: string;
  /** The number of the app that started it. */
  readonly owner: number;
}

/** What the watch needs of the system. */
export interface ProcessSystem {
  /** The text of the file of the profile; null where there is none. */
  read(): string | null;
  write(text: string): void;
  /** Whether a process of the number runs. */
  alive(pid: number): boolean;
  /** The command line of a process, or null where none runs. */
  commandLine(pid: number): Promise<string | null>;
  /** Ends a process with all that it started, and waits until it did. */
  end(pid: number): Promise<void>;
}

/** The processes of the file, without what is no process. */
function parsed(text: string | null): Watched[] {
  let rows: unknown;
  try {
    rows = JSON.parse(text ?? "[]");
  } catch {
    return [];
  }
  return Array.isArray(rows)
    ? rows.filter(
        (row): row is Watched =>
          Number.isInteger(row?.pid) &&
          typeof row.mark === "string" &&
          row.mark !== "" &&
          Number.isInteger(row.owner),
      )
    : [];
}

/** The processes of the chat of this app, in the file that the next start reads. */
export class ProcessWatch {
  readonly #system: ProcessSystem;
  readonly #owner: number;

  /** `owner` is the number of this app. */
  constructor(system: ProcessSystem, owner: number) {
    this.#system = system;
    this.#owner = owner;
  }

  #save(rows: readonly Watched[]): void {
    this.#system.write(JSON.stringify(rows));
  }

  /** Notes a process that this app started. */
  started(pid: number, mark: string): void {
    this.#save([
      ...parsed(this.#system.read()),
      { pid, mark, owner: this.#owner },
    ]);
  }

  /** Takes a process that ended out of the file. */
  ended(pid: number): void {
    this.#save(
      parsed(this.#system.read()).filter(
        (row) => !(row.pid === pid && row.owner === this.#owner),
      ),
    );
  }

  /**
   * Ends the processes that an app that no longer runs left, as this one starts, where
   * their command line still holds their mark; the numbers of those it ended.
   */
  async sweep(): Promise<number[]> {
    const left = parsed(this.#system.read()).filter(
      (row) => row.owner !== this.#owner && !this.#system.alive(row.owner),
    );
    const ended: number[] = [];
    for (const row of left) {
      const line = await this.#system.commandLine(row.pid);
      if (line?.includes(row.mark)) {
        await this.#system.end(row.pid);
        ended.push(row.pid);
      }
    }
    // What came in meanwhile stays, and so do the processes of an app that runs.
    this.#save(
      parsed(this.#system.read()).filter(
        (row) => !left.some((each) => each.pid === row.pid),
      ),
    );
    return ended;
  }
}
