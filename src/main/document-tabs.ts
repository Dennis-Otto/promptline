/**
 * The documents of the window, each in a tab. One of them is worked on: its history,
 * its project and its chat are the ones that the window, the menus and the agents
 * use. The others are parked, with their steps, their file and their chat, and a tab
 * that is chosen takes their place, so that nothing else needs to know of tabs.
 */
import path from "node:path";
import { unzipSync } from "fflate";
import { type ChatLog, EMPTY_CHAT } from "../shared/chat-log.ts";
import type { History, HistoryState } from "../shared/document/history.ts";
import type { Document } from "../shared/document/model.ts";
import type { ChatHolder, Project, ProjectState } from "./project.ts";
import { sameFile } from "./recent.ts";
import { inlineWork, type Work } from "./work/jobs.ts";

/** What the tabs do, from the menus, the keys and the tab bar. */
export const TAB_COMMANDS = [
  "new-tab",
  "close-tab",
  "next-tab",
  "previous-tab",
  "reopen-tab",
] as const;

/** How often a project that waits for its tab looks whether it is free, in ms. */
const FREE_EVERY = 100;

/** How many closed tabs come back, the newest first. */
export const CLOSED_TABS = 10;
export type TabCommand = (typeof TAB_COMMANDS)[number];

/** A tab as the tab bar shows it. */
export interface TabInfo {
  readonly id: number;
  readonly name: string;
  readonly dirty: boolean;
}

/** The tabs and the one that is worked on, for the tab bar. */
export interface TabList {
  readonly tabs: readonly TabInfo[];
  readonly active: number;
}

/**
 * Reads a project and puts it into the tab worked on, once `place` says that it may:
 * right before it takes the place of what is there. Whether it opened.
 */
export type Load = (place: () => boolean) => Promise<boolean>;

interface Parked {
  readonly history: HistoryState;
  readonly project: ProjectState;
  readonly chat: ChatLog;
}

export class Tabs {
  readonly #history: History;
  readonly #project: Project;
  readonly #chat: ChatHolder;
  readonly #fresh: () => Document;
  readonly #changed: () => void;
  readonly #busy: () => boolean;
  readonly #ids: number[] = [1];
  readonly #parked = new Map<number, Parked>();
  /** The tabs closed last, the newest at the end, which reopen brings back. */
  readonly #closed: Parked[] = [];
  #active = 1;
  #next = 2;
  /** What asks, saves or reads for a tab now, which the next such waits for. */
  #last: Promise<unknown> = Promise.resolve();
  /** Whether such work keeps the tab, which it is about, until it is done. */
  #held = false;
  readonly #later: (() => void) | undefined;
  readonly #platform: string;

  /**
   * @param fresh the document of a new tab, in the language of the moment.
   * @param changed called after the tab changed, so that the windows draw it.
   * @param busy whether an agent works on the document now, which keeps the tab.
   * @param later says that a project opens once the tab is free, as an agent keeps it;
   *   without it, a project that needs a tab of its own doesn't open meanwhile.
   * @param platform the system, on which the case of a file's name tells files apart or not.
   */
  constructor(
    history: History,
    project: Project,
    chat: ChatHolder,
    fresh: () => Document,
    changed: () => void,
    busy: () => boolean,
    later?: () => void,
    platform: string = process.platform,
  ) {
    this.#platform = platform;
    this.#history = history;
    this.#project = project;
    this.#chat = chat;
    this.#fresh = fresh;
    this.#changed = changed;
    this.#busy = busy;
    this.#later = later;
  }

  /**
   * Runs what waits for the user or for a file, one after the other and with the tab
   * kept: another tab chosen meanwhile lost its drawing to the project that was read,
   * or was closed in the place of the one asked about.
   */
  #alone<T>(run: () => Promise<T>): Promise<T> {
    const mine = this.#last.then(async () => {
      this.#held = true;
      try {
        return await run();
      } finally {
        this.#held = false;
      }
    });
    this.#last = mine.catch(() => {});
    return mine;
  }

  /** The tabs in their order, each with its name and whether it has changes. */
  list(): TabList {
    return {
      active: this.#active,
      tabs: this.#ids.map((id) => {
        const parked = this.#parked.get(id);
        const { name, dirty } = parked
          ? this.#described(parked)
          : { name: this.#project.name, dirty: this.#project.dirty };
        return { id, name, dirty };
      }),
    };
  }

  /** The tab that is worked on. */
  get active(): number {
    return this.#active;
  }

  /** Whether any tab has changes that aren't saved. */
  get dirty(): boolean {
    return this.list().tabs.some((tab) => tab.dirty);
  }

  /** The name of a parked tab, and whether it has changes. */
  #described(parked: Parked): { name: string; dirty: boolean } {
    return this.#project.describe(
      parked.project,
      parked.history.revision,
      parked.chat,
    );
  }

  #park(): void {
    this.#parked.set(this.#active, {
      history: this.#history.park(),
      project: this.#project.park(),
      chat: this.#chat.get(),
    });
  }

  /**
   * Works on a parked tab, and has the windows draw it: its document first, then its
   * chat, whose long list takes the page longer to lay out than the canvas to draw.
   */
  #take(id: number): void {
    const parked = this.#parked.get(id) as Parked;
    this.#parked.delete(id);
    this.#history.resume(parked.history);
    this.#project.resume(parked.project, parked.chat);
    this.#active = id;
    this.#changed();
    this.#project.settle();
  }

  /** Works on a tab that is there, whatever keeps the one worked on. */
  #show(id: number): void {
    if (id !== this.#active) {
      this.#park();
      this.#take(id);
    }
  }

  /**
   * Works on another tab; false for one that isn't there, or while an agent works or
   * something asks or reads for the tab worked on.
   */
  select(id: number): boolean {
    if (
      id === this.#active ||
      !this.#ids.includes(id) ||
      this.#busy() ||
      this.#held
    ) {
      return false;
    }
    this.#show(id);
    return true;
  }

  /** The tab beside the one worked on, after it or before it, round the ends. */
  step(by: 1 | -1): boolean {
    const at = this.#ids.indexOf(this.#active);
    const count = this.#ids.length;
    return this.select(this.#ids[(at + by + count) % count] as number);
  }

  /**
   * A new tab after the one worked on, with a new document; null while an agent works,
   * or while something asks or reads for the tab worked on.
   */
  add(): number | null {
    return this.#held ? null : this.#insert(this.#new());
  }

  /** What a new tab holds. */
  #new(): Parked {
    return {
      history: { document: this.#fresh(), done: [], undone: [], revision: 0 },
      project: { file: null, named: null, saved: 0 },
      chat: EMPTY_CHAT,
    };
  }

  /** A tab after the one worked on, which takes up what was parked; null while an agent works. */
  #insert(parked: Parked): number | null {
    if (this.#busy()) {
      return null;
    }
    this.#park();
    const id = this.#next;
    this.#next += 1;
    this.#ids.splice(this.#ids.indexOf(this.#active) + 1, 0, id);
    this.#parked.set(id, parked);
    this.#take(id);
    return id;
  }

  /** The tab closed last, back after the one worked on, as it was; false without one. */
  reopen(): boolean {
    const last = this.#closed.at(-1);
    if (!last || this.#held || this.#insert(last) === null) {
      return false;
    }
    this.#closed.pop();
    return true;
  }

  /**
   * A copy of a tab beside it, with its steps and its chat, as a new document
   * without a file, which saving asks where to put.
   */
  duplicate(id: number = this.#active): boolean {
    if (!this.#ids.includes(id) || this.#busy() || this.#held) {
      return false;
    }
    this.#show(id);
    const copy: Parked = {
      // A drawing of its own, which a call at work on the other doesn't change.
      history: { ...this.#history.park(), drawing: undefined },
      project: { file: null, named: null, saved: -1 },
      chat: this.#chat.get(),
    };
    return this.#insert(copy) !== null;
  }

  /** Moves a tab to another place in the row, counted from the left. */
  move(id: number, index: number): boolean {
    const at = this.#ids.indexOf(id);
    if (at === -1 || !Number.isInteger(index)) {
      return false;
    }
    this.#ids.splice(at, 1);
    this.#ids.splice(Math.max(0, Math.min(index, this.#ids.length)), 0, id);
    this.#changed();
    return true;
  }

  /** Closes every other tab, each once its changes are safe; false where the user cancels one. */
  closeOthers(id: number): Promise<boolean> {
    return this.#alone(async () => {
      if (!this.#ids.includes(id)) {
        return false;
      }
      for (const other of this.#ids.filter((each) => each !== id)) {
        if (!(await this.#close(other))) {
          return false;
        }
      }
      this.#show(id);
      return true;
    });
  }

  /** The tab whose project has the file, undefined where none has. */
  #holding(file: string): number | undefined {
    return this.#ids.find((id) => {
      const parked = this.#parked.get(id);
      const has = parked ? parked.project.file : this.#project.file;
      return (
        has !== null &&
        sameFile(path.resolve(has), path.resolve(file), this.#platform)
      );
    });
  }

  /**
   * Opens a project in a tab: the one worked on where it is new as it began, else a
   * new one, which goes again if the project doesn't open. While an agent keeps the
   * tab, it opens once the agent is done. The project of a file that a tab has already
   * shows in that tab, with its changes, and a new tab that it was opened from goes: in
   * two tabs, each save of the one wrote over what the other had saved.
   */
  async open(load: Load, file?: string): Promise<boolean> {
    const opened = await this.#alone(() => this.#open(load, file));
    if (opened !== null) {
      return opened;
    }
    if (!this.#later) {
      return false;
    }
    this.#later();
    while (this.#busy()) {
      await new Promise((resolve) => setTimeout(resolve, FREE_EVERY).unref());
    }
    return this.open(load, file);
  }

  /** Whether the project opened, or null where an agent keeps the tab. */
  async #open(load: Load, file?: string): Promise<boolean | null> {
    const there = file === undefined ? undefined : this.#holding(file);
    if (there !== undefined) {
      const from = this.#active;
      if (there === from) {
        return true;
      }
      if (this.#busy()) {
        return null;
      }
      // A new tab as it began goes, whose place the project would have taken.
      const blank = this.#project.pristine;
      if (blank) {
        this.#ids.splice(this.#ids.indexOf(from), 1);
      }
      this.#show(there);
      if (blank) {
        this.#parked.delete(from);
      }
      return true;
    }
    const added = this.#pristine ? null : this.#insert(this.#new());
    if (added === null && !this.#pristine) {
      return null;
    }
    let kept = false;
    // A large project takes seconds to read, and the window answers meanwhile: what the
    // user drew or wrote in the tab by then stays, and the project gets one of its own.
    const place = () => {
      kept = !this.#pristine && this.#insert(this.#new()) === null;
      return !kept;
    };
    let opened = false;
    try {
      opened = await load(place);
    } finally {
      if (!opened && added !== null && this.#pristine) {
        this.#drop(added);
      }
    }
    return kept ? null : opened;
  }

  /** Whether the tab worked on is new as it began, and nothing at work changes it. */
  get #pristine(): boolean {
    return this.#project.pristine && !this.#busy();
  }

  /**
   * Closes a tab once its changes are safe, which it asks about as the tab worked
   * on; the last one leaves a new document in its place.
   */
  close(id: number = this.#active): Promise<boolean> {
    return this.#alone(() => this.#close(id));
  }

  async #close(id: number): Promise<boolean> {
    if (!this.#ids.includes(id) || this.#busy()) {
      return false;
    }
    this.#show(id);
    // An agent that began while the user was asked keeps its tab.
    if (!(await this.#project.mayLeave()) || this.#busy()) {
      return false;
    }
    this.#keepClosed({
      history: this.#history.park(),
      project: this.#project.park(),
      chat: this.#chat.get(),
    });
    this.#drop(id);
    return true;
  }

  /** Keeps a tab that closes as it was, for reopen. */
  #keepClosed(tab: Parked): void {
    this.#closed.push(tab);
    if (this.#closed.length > CLOSED_TABS) {
      this.#closed.shift();
    }
  }

  /**
   * Puts a tab away without asking, for a drawing that Promptline made for a moment, as
   * one of the guided test of the devices whose place the next one takes: with its
   * changes, which reopen brings back. Never the tab worked on, nor one that has a file.
   */
  putAway(id: number): boolean {
    const parked = this.#parked.get(id);
    if (!parked || parked.project.file !== null) {
      return false;
    }
    this.#parked.delete(id);
    this.#ids.splice(this.#ids.indexOf(id), 1);
    this.#keepClosed(parked);
    this.#changed();
    return true;
  }

  /** Takes the tab worked on away without asking, and works on its neighbour. */
  #drop(id: number): void {
    const at = this.#ids.indexOf(id);
    if (this.#ids.length === 1) {
      // The last tab goes: a new one takes its place.
      this.#ids.length = 0;
      this.#ids.push(id);
      this.#parked.clear();
      this.#history.reset(this.#fresh());
      this.#project.resume(
        {
          file: null,
          named: null,
          saved: this.#history.revision,
        },
        EMPTY_CHAT,
      );
      this.#changed();
      this.#project.settle();
      return;
    }
    this.#ids.splice(at, 1);
    this.#take(this.#ids[Math.min(at, this.#ids.length - 1)] as number);
  }

  /** Runs what the menus, the keys and the tab bar ask of the tabs. */
  async run(command: TabCommand): Promise<boolean> {
    switch (command) {
      case "new-tab":
        return this.add() !== null;
      case "close-tab":
        return this.close();
      case "next-tab":
        return this.step(1);
      case "previous-tab":
        return this.step(-1);
      case "reopen-tab":
        return this.reopen();
    }
  }

  /**
   * Whether the window may close: each tab with changes is shown in turn and asks
   * what to do with them; false as soon as the user cancels one. Each is shown also
   * while an agent keeps the tab: the question was about the tab that stayed then, and
   * the changes of the others went without one.
   */
  mayLeave(): Promise<boolean> {
    return this.#alone(async () => {
      for (const { id } of this.list().tabs.filter((tab) => tab.dirty)) {
        this.#show(id);
        if (!(await this.#project.mayLeave())) {
          return false;
        }
      }
      return true;
    });
  }

  /**
   * Changes the chat of a parked tab, or of one closed that reopen brings back, by its
   * drawing, as pictures made in the background come after the user went on to another
   * tab; whether there is such a tab.
   */
  changeChat(drawing: object, change: (chat: ChatLog) => ChatLog): boolean {
    for (const [id, parked] of this.#parked) {
      if (parked.history.drawing === drawing) {
        this.#parked.set(id, { ...parked, chat: change(parked.chat) });
        return true;
      }
    }
    const at = this.#closed.findIndex(
      (each) => each.history.drawing === drawing,
    );
    const closed = this.#closed[at];
    if (!closed) {
      return false;
    }
    this.#closed[at] = { ...closed, chat: change(closed.chat) };
    return true;
  }

  /** The projects with changes, each its document and its chat, in the order of the tabs. */
  unsaved(): { document: Document; chat: ChatLog }[] {
    return this.#ids.flatMap((id) => {
      const parked = this.#parked.get(id);
      if (!parked) {
        return this.#project.dirty
          ? [{ document: this.#history.document, chat: this.#chat.get() }]
          : [];
      }
      return this.#described(parked).dirty
        ? [{ document: parked.history.document, chat: parked.chat }]
        : [];
    });
  }

  /**
   * What the copy after a crash holds, the document and the chat of each project with
   * changes in turn, which stay the same values as long as nothing changes them.
   */
  unsavedParts(): unknown[] {
    return this.unsaved().flatMap(({ document, chat }) => [document, chat]);
  }

  /**
   * The projects with changes, for the copy after a crash, packed by the work given:
   * one is its project file, several are files of an archive of their own, which
   * restore takes apart.
   */
  packed(app: string, work: Work = inlineWork): Promise<Uint8Array> {
    return work.run("packTabs", { tabs: this.unsaved(), app });
  }
}

/** The projects of a copy after a crash: one, or each of those that tabs kept. */
export function unpackTabs(copy: Uint8Array): Uint8Array[] {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(copy);
  } catch {
    return [copy];
  }
  const tabs = Object.keys(files)
    .filter((name) => /^tab-\d+\.promptline$/.test(name))
    .sort(
      (a, b) =>
        Number.parseInt(a.slice(4), 10) - Number.parseInt(b.slice(4), 10),
    );
  return files["tabs.json"] && tabs.length > 0
    ? tabs.map((name) => files[name] as Uint8Array)
    : [copy];
}
