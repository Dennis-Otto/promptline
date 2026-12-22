/**
 * The page's link to Promptline on the computer: the stream of events that it listens
 * to, what it says of it, and when it listens anew. A computer that goes to sleep and a
 * phone that leaves the Wi-Fi end nothing: the stream stays open and hears nothing more,
 * and a try to open one gets no answer for minutes. So the page goes by the app's
 * heartbeat, and gives each try only a moment. index.ts wires it to the browser.
 */
import type { PhoneAction } from "../../shared/phone.ts";

/**
 * How long a stream may hear nothing, in ms, neither a part nor the heartbeat, which
 * comes every 25 s: then the page listens anew.
 */
export const QUIET = 40_000;

/** How long a try to listen may go without an answer, in ms, before the next one. */
export const ANSWER_WITHIN = 6_000;

/** How long the page goes without the app before it says so, in ms: a short break, as the phone wakes, says nothing. */
export const AWAY_AFTER = 1_500;

/** The tries in a row that failed, after which the page tries only now and then, which saves the battery. */
export const TRIES = 5;
export const TRY_LATER = 15_000;

/** As soon as the browser would try again, by the retry that the app gives it, in ms. */
export const RETRY_AFTER = 1_000;

/** How long the page waits before it listens again once the app said no, in ms. */
export const REFUSED_AFTER = 3_000;

/** How long a tap may take to Promptline, in ms. */
export const TAP_WITHIN = 10_000;
/** The same for a recipe or a template, which the window has ten seconds to run. */
export const RUN_WITHIN = 15_000;
/** The same for what has the X1 or the app work first, such as a photo of the bed. */
export const WORK_WITHIN = 60_000;

/**
 * How long what a tap asks for may take, in ms. After that the page gives it up and says
 * so, so that Promptline doesn't do it once the computer woke up a minute later, when
 * nobody waits for it any more, or once for each tap.
 */
export function tapWithin(type: PhoneAction["type"]): number {
  if (type === "bed-photo" || type === "region-edit") {
    return WORK_WITHIN;
  }
  return type === "run" ? RUN_WITHIN : TAP_WITHIN;
}

/** How the page stands to the app, as the dot in its bar shows it. */
export type LinkState = "connecting" | "on" | "off";

/** The stream that the page listens to: an EventSource, as far as the link needs it. */
export interface LinkStream {
  readonly url: string;
  /** 2 once it is closed, by the page or as the app said no. */
  readonly readyState: number;
  addEventListener(
    name: "open" | "beat" | "message" | "error",
    heard: () => void,
  ): void;
  close(): void;
}

/** What the link asks of its page. */
export interface LinkPage {
  /** The address of the events, with the version of the canvas that the page has now. */
  address(): string;
  /** Listens at the address. */
  open(address: string): LinkStream;
  /** The status of the app's answer to a phone that asks whether it is paired. */
  hello(): Promise<number>;
  /** Shows how the page stands to the app. */
  show(state: LinkState): void;
  /** Says that Promptline can't be reached, or no more. */
  away(on: boolean): void;
  /** Whether the phone is paired, as the app answered. */
  paired(on: boolean): void;
  /** Whether the page is in front. */
  front(): boolean;
  /** The time now, in ms. */
  now(): number;
  /** Runs something later, unless the function that it gives takes it back. */
  later(run: () => void, ms: number): () => void;
}

const CLOSED = 2;

export class AppLink {
  readonly #page: LinkPage;
  #stream: LinkStream | null = null;
  #state: LinkState = "connecting";
  /** When the page last heard the app, a part or its heartbeat. */
  #heard = 0;
  /** The tries in a row that failed. */
  #failed = 0;
  /** What waits: the next try, the end of the quiet or of a try without an answer, and the note. */
  #next: (() => void) | null = null;
  #silent: (() => void) | null = null;
  #note: (() => void) | null = null;

  constructor(page: LinkPage) {
    this.#page = page;
  }

  /**
   * Listens to the app, anew where it listens already. The canvas that the page has goes
   * along by its version: the app sends it not again where it is the same.
   */
  listen(): void {
    this.#next?.();
    this.#next = null;
    this.#stream?.close();
    if (this.#state === "on") {
      this.#show("connecting");
    }
    const stream = this.#page.open(this.#page.address());
    this.#stream = stream;
    this.#unanswered(stream, ANSWER_WITHIN);
    stream.addEventListener("open", () => {
      this.#failed = 0;
      this.#hears();
      this.#reached(true);
      this.#page.paired(true);
    });
    stream.addEventListener("beat", () => this.#hears());
    stream.addEventListener("message", () => this.#hears());
    stream.addEventListener("error", () => this.#broke(stream));
  }

  /** The user asks for a try now. */
  again(): void {
    this.#show("connecting");
    this.listen();
  }

  /**
   * The page comes to the front, as after the phone slept or Promptline was started on
   * the computer: it listens anew at once where it hears nothing, not only at the next try.
   */
  front(): void {
    if (this.#state !== "on" || this.#page.now() - this.#heard > QUIET) {
      this.listen();
    }
  }

  #show(state: LinkState): void {
    this.#state = state;
    this.#page.show(state);
  }

  /** The app was heard: the page waits for the next that it says, but not for ever. */
  #hears(): void {
    this.#heard = this.#page.now();
    this.#silent?.();
    this.#silent = this.#page.later(() => {
      // A page behind another app listens anew as it comes to the front.
      if (this.#page.front()) {
        this.listen();
      }
    }, QUIET);
  }

  /** A try that nobody answers in time is given up for the next. */
  #unanswered(stream: LinkStream, ms: number): void {
    this.#silent?.();
    this.#silent = this.#page.later(() => {
      this.#reached(false);
      this.#failed += 1;
      this.#later(stream, this.#failed >= TRIES ? TRY_LATER : RETRY_AFTER);
    }, ms);
  }

  /** Ends a stream and listens again later. */
  #later(stream: LinkStream, ms: number): void {
    stream.close();
    this.#next = this.#page.later(() => this.listen(), ms);
  }

  /** The stream broke off, or the app said no. */
  #broke(stream: LinkStream): void {
    this.#silent?.();
    this.#silent = null;
    this.#reached(false);
    this.#failed += 1;
    if (stream.readyState === CLOSED) {
      // The server said no: is the phone still paired?
      const refused = (status: number | null) => {
        // Asked of a stream that the page left meanwhile, as the user tried again.
        if (this.#stream !== stream) {
          return;
        }
        if (status === 401) {
          this.#reached(false, true);
          this.#page.paired(false);
        } else {
          this.#later(stream, REFUSED_AFTER);
        }
      };
      void this.#page.hello().then(refused, () => refused(null));
    } else if (this.#failed >= TRIES) {
      // The app is away, as the computer sleeps: the page tries again now and then, and
      // at once as it comes to the front or the network comes back.
      this.#later(stream, TRY_LATER);
    } else if (!stream.url.endsWith(this.#page.address())) {
      // The browser would try again by the address it had, with the canvas of then: the
      // page tries by the one of now, so that a canvas it has comes not again.
      this.#later(stream, RETRY_AFTER);
    } else {
      // The browser tries again by itself, which nobody may answer either.
      this.#unanswered(stream, RETRY_AFTER + ANSWER_WITHIN);
    }
  }

  /**
   * Whether the page hears the app, and whether the app answers at all, as it does to a
   * phone that isn't paired. After a moment without an answer the page says that
   * Promptline on the computer can't be reached, as while it is closed or the computer
   * is off; it tries again by itself.
   */
  #reached(on: boolean, answers = on): void {
    this.#show(on ? "on" : "off");
    if (answers) {
      this.#note?.();
      this.#note = null;
      this.#page.away(false);
    } else {
      this.#note ??= this.#page.later(() => this.#page.away(true), AWAY_AFTER);
    }
  }
}
