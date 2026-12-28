/**
 * The orders in the main process: kept on their shelf, which the user's computers share,
 * each with its project and the files that went to xTool Studio for it. A file is known by
 * its digest, so that *Do it again* opens exactly the one that ran, and says so where it
 * or the drawing changed since. docs/orders.md
 */
import { readFile, stat } from "node:fs/promises";
import type { Offsets } from "../../shared/document/device-offset.ts";
import { DEFAULT_MODULES } from "../../shared/document/materials.ts";
import { type Document, DocumentError } from "../../shared/document/model.ts";
import { modulesOn } from "../../shared/document/x1-rotary.ts";
import type { BookedOrder, Run } from "../../shared/orders/book.ts";
import {
  changedOrder,
  newOrder,
  nextNumber,
  numbersOf,
  type OrderChanges,
} from "../../shared/orders/change.ts";
import {
  jobDevice,
  jobValues,
  sameWork,
  type WorkValues,
} from "../../shared/orders/job-values.ts";
import { isOpen } from "../../shared/orders/list.ts";
import {
  askedRun,
  lastRan,
  ranRuns,
  sameFile,
  withRan,
  withRun,
} from "../../shared/orders/runs.ts";
import type { RecordStore } from "../library/record-store.ts";
import type { SentFile, SentPart } from "../sent-file.ts";
import { digestOf } from "../written-files.ts";
import { candidates, isPlaceOf, placeOf } from "./place.ts";

/** What the book takes from the app. */
export interface OrderBookHost {
  readonly store: RecordStore<BookedOrder>;
  /** The folder of the shared library; null while nothing is shared. */
  readonly folder: () => string | null;
  readonly platform: NodeJS.Platform;
  readonly now: () => Date;
  readonly newId: () => string;
  /** The material of a drawing by its name in the user's language; none where it has none. */
  readonly materialOf: (
    document: Document,
  ) => { readonly id: string; readonly name: string } | undefined;
  /** Reads a file of xTool Studio as a drawing, off the main process. */
  readonly readXs: (file: string, bytes: Uint8Array) => Promise<Document>;
  /** Opens a file in xTool Studio as it is; null, or why it didn't open. */
  readonly openXtool: (file: string) => Promise<string | null>;
  /** The file of the project of the window now; null for one without. */
  readonly projectFile: () => string | null;
  /** Opens a project in a tab, or shows the tab that has it; whether it did. */
  readonly openProject: (file: string) => Promise<boolean>;
  /** The digests that a part of the drawing of the window has now (Project.designsNow). */
  readonly designsNow: (
    part: SentPart,
    offsets: Offsets,
  ) => Promise<readonly string[] | null>;
  readonly offsets: () => Offsets;
  /** Hears of what went wrong without the user's doing, for the report of a problem. */
  readonly failed: (error: unknown) => void;
}

/** How a file of a run is now: the very same, changed since, or gone. */
export type RunFile =
  | { readonly state: "same" | "changed"; readonly path: string }
  | { readonly state: "missing" };

/** What came of *Do it again*. */
export type Again =
  | {
      readonly result: "opened";
      readonly order: BookedOrder;
      /** The run that ran, whose file is open now. */
      readonly run: Run;
      /** Whether the file is the one that ran, bit for bit. */
      readonly same: boolean;
      /** The project: shown, to open once the agent is done, not to be found, none, or one that didn't open. */
      readonly project: "open" | "later" | "missing" | "none" | "closed";
      /** Whether the drawing is as it ran; unknown where that can't be told. */
      readonly design: "same" | "changed" | "unknown";
    }
  /** The file isn't the one that ran, or gone: the project may still make it again. */
  | {
      readonly result: "changed" | "missing";
      readonly order: BookedOrder;
      readonly run: Run;
    }
  /** Several plates ran: which one. */
  | {
      readonly result: "choose";
      readonly order: BookedOrder;
      readonly runs: readonly Run[];
    }
  | { readonly result: "never"; readonly order: BookedOrder }
  | { readonly result: "failed"; readonly why: string };

export class OrderBook {
  readonly #host: OrderBookHost;
  /** What is being noted, one after the other, which a click right after waits for. */
  #noting: Promise<unknown> = Promise.resolve();

  constructor(host: OrderBookHost) {
    this.#host = host;
  }

  list(): readonly BookedOrder[] {
    return this.#host.store.list();
  }

  /** The number of an order as it shows. */
  number(order: BookedOrder): string {
    return numbersOf(this.list()).get(order.id) as string;
  }

  /** An order by its id or its number, such as 12, #12 or 12-2; a DocumentError where there is none. */
  find(ref: string): BookedOrder {
    const wanted = ref.trim().replace(/^(#|nr\.?|no\.?)\s*/i, "");
    const numbers = numbersOf(this.list());
    const order =
      this.#host.store.find(ref) ??
      this.list().find(({ id }) => numbers.get(id) === wanted);
    if (!order) {
      throw new DocumentError(
        `There is no order ${ref}: list_orders has their numbers.`,
        { key: "orders.gone" },
      );
    }
    return order;
  }

  add(changes: OrderChanges & { readonly name: string }): BookedOrder {
    return this.#host.store.save(
      newOrder(
        this.#host.newId(),
        nextNumber(this.list()),
        this.#host.now(),
        changes,
      ),
    );
  }

  change(ref: string, changes: OrderChanges): BookedOrder {
    return this.#host.store.save(changedOrder(this.find(ref), changes));
  }

  /** Notes that what an order took was booked out of the stock; nothing for one that is gone. */
  booked(id: string): void {
    const order = this.#host.store.find(id);
    if (order) {
      this.#host.store.save({
        ...order,
        booked: this.#host.now().toISOString(),
      });
    }
  }

  remove(ref: string): BookedOrder {
    const order = this.find(ref);
    this.#host.store.remove(order.id);
    return order;
  }

  /** The place of a file as an order keeps it. */
  place(file: string) {
    return placeOf(file, this.#host.folder(), this.#host.platform);
  }

  /** Where the project of an order lies here; null where it has none or none is there. */
  async projectOf(order: BookedOrder): Promise<string | null> {
    return order.project ? this.#there(order.project) : null;
  }

  /**
   * Where a file lies here; null where it isn't. Another one may lie at the path that the
   * other computer noted, so the one with the digest comes first where there are two, then
   * the one in the shared folder.
   */
  async #there(place: Run["file"], hash?: string): Promise<string | null> {
    const found: string[] = [];
    for (const file of candidates(
      place,
      this.#host.folder(),
      this.#host.platform,
    )) {
      const known = await stat(file).catch(() => null);
      if (known?.isFile()) {
        found.push(file);
      }
    }
    if (hash && found.length > 1) {
      for (const file of found) {
        if (digestOf(await readFile(file)) === hash) {
          return file;
        }
      }
    }
    return found[0] ?? null;
  }

  /**
   * The order that a project belongs to: of several, one that isn't handed over yet, of
   * those one in production, and the newest.
   */
  orderOf(project: string | null): BookedOrder | undefined {
    const rank = (order: BookedOrder) =>
      isOpen(order) ? (order.state === "making" ? 2 : 1) : 0;
    return this.list()
      .filter((order) => this.isOf(order, project))
      .sort((a, b) => rank(b) - rank(a) || b.number - a.number)[0];
  }

  /** Whether a project is the one of an order. */
  isOf(order: BookedOrder, project: string | null): boolean {
    return (
      order.project !== undefined &&
      project !== null &&
      isPlaceOf(
        order.project,
        project,
        this.#host.folder(),
        this.#host.platform,
      )
    );
  }

  /** Notes files that went to xTool Studio with the order of their project, one after the other. */
  note(files: readonly SentFile[]): Promise<unknown> {
    this.#noting = this.#noting.then(async () => {
      for (const file of files) {
        await this.#noted(file).catch(this.#host.failed);
      }
    });
    return this.#noting;
  }

  async #noted(sent: SentFile): Promise<void> {
    const order = this.orderOf(sent.project);
    if (!order) {
      return;
    }
    const { document, modules, own, inks, plate, step, print, some } = sent;
    const material = this.#host.materialOf(document);
    const drawn = jobValues(
      document,
      modulesOn(document.artboard, modules),
      own,
      inks?.passes,
    );
    const file = this.place(sent.file);
    const bytes = await readFile(sent.file);
    const hash = digestOf(bytes);
    // One that Promptline wrote just now holds what the drawing says; one opened again
    // may have been changed in xTool Studio, which the run before or the file tells.
    const before = sent.made
      ? undefined
      : order.runs.findLast((run) => sameFile(run, { file }));
    const facts = sent.made
      ? { values: drawn }
      : before?.hash === hash
        ? {
            values: before.values,
            ...(before.edited ? { edited: before.edited } : {}),
          }
        : await this.#read(sent.file, bytes, drawn, before !== undefined);
    const part = {
      ...(step ? { step } : {}),
      ...(print === undefined ? {} : { print }),
      ...(some ? { some } : {}),
    };
    this.#host.store.save(
      // The order as it is by now, as the file was read meanwhile.
      withRun(this.find(order.id), {
        id: this.#host.newId(),
        file,
        hash,
        design: sent.design,
        plate,
        ...(Object.keys(part).length > 0 ? { part } : {}),
        name: sent.name,
        device: jobDevice(document),
        opened: this.#host.now().toISOString(),
        ...(material ? { material } : {}),
        ...facts,
      }),
    );
  }

  /** The values that a file of xTool Studio holds now, and whether it was changed there; those known where it can't be read. */
  async #read(
    file: string,
    bytes: Uint8Array,
    known: readonly WorkValues[],
    changed: boolean,
  ): Promise<Pick<Run, "values" | "edited">> {
    try {
      const document = await this.#host.readXs(file, bytes);
      const values = jobValues(document, DEFAULT_MODULES);
      return changed || !sameWork(values, known)
        ? { values, edited: true }
        : { values: known };
    } catch (error) {
      this.#host.failed(error);
      return { values: known, ...(changed ? { edited: true as const } : {}) };
    }
  }

  /**
   * The run of an order by its id, or else the one that the user is asked about, or,
   * where it is taken back that one ran, the one that ran last; a DocumentError where
   * there is none.
   */
  #runOf(order: BookedOrder, id: string | undefined, ran: boolean): Run {
    const run =
      id === undefined
        ? ran
          ? askedRun(order, this.#host.now())
          : lastRan(order)
        : order.runs.find((each) => each.id === id);
    if (!run) {
      throw new DocumentError(
        `Order ${this.number(order)} has no such file that went to xTool Studio: get_order lists them.`,
        { key: "orders.noRun" },
      );
    }
    return run;
  }

  /**
   * Notes that a file of an order ran, the one named or the newest opened, with what it
   * holds now, as the user may have changed it in xTool Studio; or that it didn't.
   */
  async ran(
    ref: string,
    id?: string,
    ran = true,
  ): Promise<{ readonly order: BookedOrder; readonly run: Run }> {
    await this.#noting;
    const { id: order } = this.find(ref);
    const run = this.#runOf(this.find(ref), id, ran);
    let facts: Partial<Pick<Run, "hash" | "values" | "edited">> = {};
    const file = ran && !run.ran ? await this.#there(run.file, run.hash) : null;
    if (file) {
      const bytes = await readFile(file);
      const hash = digestOf(bytes);
      if (hash !== run.hash) {
        facts = { hash, ...(await this.#read(file, bytes, run.values, true)) };
      }
    }
    const saved = this.#host.store.save(
      withRan(this.find(order), run.id, ran ? this.#host.now() : null, facts),
    );
    return {
      order: saved,
      run: saved.runs.find((each) => each.id === run.id) as Run,
    };
  }

  /** How the file of a run is now. */
  async fileOf(run: Run): Promise<RunFile> {
    const path = await this.#there(run.file, run.hash);
    if (!path) {
      return { state: "missing" };
    }
    return {
      state: digestOf(await readFile(path)) === run.hash ? "same" : "changed",
      path,
    };
  }

  /**
   * Makes what ran once more: opens the project, and in xTool Studio exactly the file that
   * ran, where it is still the same; one changed since only `anyway`. An agent at work
   * keeps its tab, so that the project opens after it (`later`).
   */
  async again(
    ref: string,
    id?: string,
    { anyway = false, later = false } = {},
  ): Promise<Again> {
    await this.#noting;
    const order = this.find(ref);
    const runs = ranRuns(order);
    const run =
      id === undefined ? runs[0] : order.runs.find((each) => each.id === id);
    if (!run) {
      return { result: "never", order };
    }
    if (id === undefined && runs.length > 1) {
      return { result: "choose", order, runs };
    }
    const file = await this.fileOf(run);
    if (file.state === "missing" || (file.state === "changed" && !anyway)) {
      return { result: file.state, order, run };
    }
    const project = await this.#shown(order, later);
    const designs =
      project === "open" && run.design
        ? await this.#host.designsNow(
            { plate: run.plate, ...run.part },
            this.#host.offsets(),
          )
        : null;
    const why = await this.#host.openXtool(file.path);
    if (why) {
      return { result: "failed", why };
    }
    const { ran: _ran, ...rest } = run;
    this.#host.store.save(
      withRun(this.find(order.id), {
        ...rest,
        id: this.#host.newId(),
        opened: this.#host.now().toISOString(),
      }),
    );
    return {
      result: "opened",
      order,
      run,
      same: file.state === "same",
      project,
      design: designs
        ? designs.includes(run.design)
          ? "same"
          : "changed"
        : "unknown",
    };
  }

  /** Shows the project of an order: in its tab, or once the agent is done where one works. */
  async #shown(
    order: BookedOrder,
    later: boolean,
  ): Promise<"open" | "later" | "missing" | "none" | "closed"> {
    if (!order.project) {
      return "none";
    }
    const file = await this.projectOf(order);
    if (!file) {
      return "missing";
    }
    const now = this.#host.projectFile();
    if (now && isPlaceOf({ here: file }, now, null, this.#host.platform)) {
      return "open";
    }
    if (later) {
      void this.#host.openProject(file);
      return "later";
    }
    return (await this.#host.openProject(file)) ? "open" : "closed";
  }
}
