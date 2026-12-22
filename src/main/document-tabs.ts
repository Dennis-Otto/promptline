/**
 * The documents of the window, each in a tab. One of them is worked on: its history,
 * its project and its chat are the ones that the window, the menus and the agents
 * use. The others are parked, with their steps, their file and their chat, and a tab
 * that is chosen takes their place, so that nothing else needs to know of tabs.
 */
import { unzipSync } from "fflate";
import { type ChatLog, EMPTY_CHAT } from "../shared/chat-log.ts";
import type { History, HistoryState } from "../shared/document/history.ts";
import type { Document } from "../shared/document/model.ts";
import type { ChatHolder, Project, ProjectState } from "./project.ts";
import { inlineWork, type Work } from "./work/jobs.ts";

/** What the tabs do, from the menus, the keys and the tab bar. */
export const TAB_COMMANDS = [
  "new-tab",
  "close-tab",
  "next-tab",
  "previous-tab",
  "reopen-tab",
] as const;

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

  /**
   * @param fresh the document of a new tab, in the language of the moment.
   * @param changed called after the tab changed, so that the windows draw it.
   * @param busy whether an agent works on the document now, which keeps the tab.
   */
  constructor(
    history: History,
    project: Project,
    chat: ChatHolder,
    fresh: () => Document,
    changed: () => void,
    busy: () => boolean,
  ) {
    this.#history = history;
    this.#project = project;
    this.#chat = chat;
    this.#fresh = fresh;
    this.#changed = changed;
    this.#busy = busy;
  }

  /** The tabs in their order, each with its name and whether it has changes. */
  list(): TabList {
    return {
      active: this.#active,
      tabs: this.#ids.map((id) => {
        const parked = this.#parked.get(id);
        const { name, dirty } = parked
          ? this.#project.describe(parked.project, parked.history.revision)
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
    this.#project.resume(parked.project);
    this.#active = id;
    this.#changed();
    this.#chat.set(parked.chat);
  }

  /** Works on another tab; false for one that isn't there, or while an agent works. */
  select(id: number): boolean {
    if (id === this.#active || !this.#ids.includes(id) || this.#busy()) {
      return false;
    }
    this.#park();
    this.#take(id);
    return true;
  }

  /** The tab beside the one worked on, after it or before it, round the ends. */
  step(by: 1 | -1): boolean {
    const at = this.#ids.indexOf(this.#active);
    const count = this.#ids.length;
    return this.select(this.#ids[(at + by + count) % count] as number);
  }

  /** A new tab after the one worked on, with a new document; null while an agent works. */
  add(): number | null {
    return this.#insert({
      history: { document: this.#fresh(), done: [], undone: [], revision: 0 },
      project: { file: null, named: null, saved: 0 },
      chat: EMPTY_CHAT,
    });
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
    if (!last || this.#insert(last) === null) {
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
    if (!this.#ids.includes(id) || this.#busy()) {
      return false;
    }
    this.select(id);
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
  async closeOthers(id: number): Promise<boolean> {
    if (!this.#ids.includes(id)) {
      return false;
    }
    for (const other of this.#ids.filter((each) => each !== id)) {
      if (!(await this.close(other))) {
        return false;
      }
    }
    return this.select(id) || this.#active === id;
  }

  /**
   * Opens a project in a tab: the one worked on where it is new as it began, else a
   * new one, which goes again if the project doesn't open.
   */
  async open(load: () => Promise<boolean>): Promise<boolean> {
    if (this.#project.pristine) {
      return load();
    }
    const added = this.add();
    if (added === null) {
      return false;
    }
    if (await load()) {
      return true;
    }
    this.#drop(added);
    return false;
  }

  /**
   * Closes a tab once its changes are safe, which it asks about as the tab worked
   * on; the last one leaves a new document in its place.
   */
  async close(id: number = this.#active): Promise<boolean> {
    if (!this.#ids.includes(id) || this.#busy()) {
      return false;
    }
    if (id !== this.#active) {
      this.select(id);
    }
    if (!(await this.#project.mayLeave())) {
      return false;
    }
    // Kept as it was, for reopen.
    this.#closed.push({
      history: this.#history.park(),
      project: this.#project.park(),
      chat: this.#chat.get(),
    });
    if (this.#closed.length > CLOSED_TABS) {
      this.#closed.shift();
    }
    this.#drop(id);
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
      this.#project.resume({
        file: null,
        named: null,
        saved: this.#history.revision,
      });
      this.#changed();
      this.#chat.set(EMPTY_CHAT);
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
   * what to do with them; false as soon as the user cancels one.
   */
  async mayLeave(): Promise<boolean> {
    for (const tab of this.list().tabs) {
      if (!tab.dirty) {
        continue;
      }
      this.select(tab.id);
      if (!(await this.#project.mayLeave())) {
        return false;
      }
    }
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
      return this.#project.describe(parked.project, parked.history.revision)
        .dirty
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
