/**
 * The live video of the user's X1, as the window watches it: one camera at a time, as
 * the laser sends one, on a session of its own that is open only while a video runs.
 * The window says which camera it wants; the video starts, stops or changes camera as
 * that changes, one after the other, so that a video that starts waits until the one
 * still stopping has ended, as ha-xtool's stream source does since its pull request
 * #97 (thecodingdad/ha-xtool). Each access unit goes to the viewers, the parameter sets
 * in front of every IDR, and a viewer that joins late from the next IDR on. The video
 * pauses while the laser takes a photo or measures, and goes on afterwards. Where
 * another client, such as Home Assistant or xTool Studio, refuses Promptline the video
 * or takes it over, or where the laser goes away, it says so and waits until the user
 * tries again, rather than fighting over the camera.
 */
import type { BedCamera } from "../../shared/document/bed.ts";
import {
  LIVE_OFF,
  type LivePlace,
  type LiveStatus,
  type LiveUnit,
  ParameterSets,
  startsVideo,
} from "../../shared/live.ts";
import type { LivePause, LiveSession } from "./laser.ts";
import { type Clock, LaserError, type LiveEnd, type X1Link } from "./link.ts";

/** What the live video takes of the laser: a session for a camera's video, and where its picture lies. */
export interface LiveLaser {
  openLive(
    camera: BedCamera,
    thickness: number,
    height?: number,
  ): Promise<LiveSession>;
  livePlace(
    link: X1Link,
    camera: BedCamera,
    thickness: number,
    height?: number,
  ): Promise<LivePlace>;
}

/** What the window wants to watch: a camera, for material of a thickness in mm, or at a height that the red dot measured. */
export interface LiveWish {
  readonly camera: BedCamera;
  readonly thickness: number;
  readonly height?: number | undefined;
}

/**
 * How long a video that started may send no picture before Promptline takes it as shown
 * to another client, in ms.
 */
export const FIRST_PICTURE = 10_000;

/** The video that runs: its camera, its session, what it lies straight for, and how it stops. */
interface Running {
  readonly camera: BedCamera;
  readonly link: X1Link;
  thickness: number;
  height: number | undefined;
  stop: (() => Promise<void>) | null;
  /** How many units came. */
  units: number;
}

/** A viewer of the video, which gets each unit from the next key picture on. */
interface Viewer {
  readonly send: (unit: LiveUnit) => void;
  started: boolean;
}

/** Why a video that is wanted doesn't run, until the user tries again. */
interface Problem {
  readonly state: "elsewhere" | "unavailable";
  readonly detail: string;
}

export class LiveVideo implements LivePause {
  #wanted: LiveWish | null = null;
  /** How many works of the laser run, for which the video pauses. */
  #paused = 0;
  #problem: Problem | null = null;
  #running: Running | null = null;
  /**
   * Where the picture of the last video lies, which stays while the video pauses, so
   * that the canvas keeps its last picture in place meanwhile.
   */
  #place: LivePlace | null = null;
  /** The changes of the video, one after the other. */
  #queue: Promise<void> = Promise.resolve();
  /** How many videos stopped so far, so that a pause knows whether it stopped one. */
  #stops = 0;
  #sets = new ParameterSets();
  #sequence = 0;
  #viewers = new Set<Viewer>();
  #listeners = new Set<(status: LiveStatus) => void>();
  #shown = JSON.stringify(LIVE_OFF);

  private readonly laser: LiveLaser;
  private readonly clock: Clock;

  constructor(laser: LiveLaser, clock: Clock) {
    this.laser = laser;
    this.clock = clock;
  }

  /** How the video stands now. */
  get status(): LiveStatus {
    const wanted = this.#wanted;
    if (!wanted) {
      return LIVE_OFF;
    }
    const { camera } = wanted;
    const running = this.#running;
    const place = this.#place?.camera === camera ? this.#place : null;
    if (this.#paused > 0) {
      return { state: "paused", camera, place };
    }
    if (this.#problem) {
      return {
        state: this.#problem.state,
        camera,
        detail: this.#problem.detail,
      };
    }
    return {
      state:
        running?.camera === camera && running.units > 0 ? "live" : "starting",
      camera,
      place,
    };
  }

  /** Hears how the video stands each time that changes; gives what stops it. */
  onStatus(listener: (status: LiveStatus) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** A viewer of the units, from the next key picture on; gives what ends it. */
  watch(send: (unit: LiveUnit) => void): () => void {
    const viewer: Viewer = { send, started: false };
    this.#viewers.add(viewer);
    return () => this.#viewers.delete(viewer);
  }

  /**
   * What the window wants to watch, or null for nothing. Another camera, or `again`, as
   * the user's "Try again", tries once more where the video was refused or ended; the
   * same camera asked again doesn't. Resolves once the video changed as asked.
   */
  want(wish: LiveWish | null, again = false): Promise<LiveStatus> {
    if (!wish || again || wish.camera !== this.#wanted?.camera) {
      this.#problem = null;
    }
    if (!wish) {
      this.#place = null;
    }
    this.#wanted = wish;
    this.#publish();
    return this.#settle().then(() => this.status);
  }

  async pause(): Promise<boolean> {
    this.#paused += 1;
    this.#publish();
    const stops = this.#stops;
    await this.#settle();
    return this.#stops > stops;
  }

  resume(): void {
    this.#paused = Math.max(0, this.#paused - 1);
    this.#publish();
    void this.#settle();
  }

  end(): void {
    void this.want(null);
  }

  /** Brings the video to what is wanted, after the changes before. */
  #settle(): Promise<void> {
    this.#queue = this.#queue.then(() => this.#step());
    return this.#queue;
  }

  async #step(): Promise<void> {
    const target = this.#paused === 0 && !this.#problem ? this.#wanted : null;
    const running = this.#running;
    if (running && running.camera !== target?.camera) {
      await this.#stop(running);
    } else if (
      running &&
      target &&
      (running.thickness !== target.thickness ||
        running.height !== target.height)
    ) {
      // Another thickness or height: the picture lies elsewhere, the video runs on.
      running.thickness = target.thickness;
      running.height = target.height;
      this.#place = await this.laser
        .livePlace(
          running.link,
          running.camera,
          target.thickness,
          target.height,
        )
        .catch(() => this.#place);
    }
    if (target && !this.#running) {
      await this.#start(target);
    }
    this.#publish();
  }

  async #start(target: LiveWish): Promise<void> {
    let session: LiveSession;
    try {
      session = await this.laser.openLive(
        target.camera,
        target.thickness,
        target.height,
      );
    } catch (error) {
      this.#problem = {
        state: "unavailable",
        detail: (error as Error).message,
      };
      return;
    }
    const running: Running = {
      camera: target.camera,
      link: session.link,
      thickness: target.thickness,
      height: target.height,
      stop: null,
      units: 0,
    };
    this.#sets = new ParameterSets();
    for (const viewer of this.#viewers) {
      viewer.started = false;
    }
    this.#running = running;
    this.#place = session.place;
    this.#publish();
    try {
      running.stop = await session.link.live(
        target.camera,
        (unit) => this.#unit(running, unit),
        (why) => this.#ended(running, why),
      );
    } catch (error) {
      this.#running = null;
      session.link.close();
      // Refused while the laser answers: another client shows its video.
      this.#problem = {
        state:
          error instanceof LaserError && error.problem === "refused"
            ? "elsewhere"
            : "unavailable",
        detail: (error as Error).message,
      };
      return;
    }
    // No picture in time: the laser shows its video to another client.
    void this.clock.wait(FIRST_PICTURE).then(() => {
      if (this.#running === running && running.units === 0) {
        this.#problem = {
          state: "elsewhere",
          detail: "The laser sent no picture.",
        };
        void this.#settle();
      }
    });
  }

  async #stop(running: Running): Promise<void> {
    this.#running = null;
    this.#stops += 1;
    await running.stop?.();
    running.link.close();
  }

  /** The laser ended the video that runs: another client took it over, or the laser went. */
  #ended(running: Running, why: LiveEnd): void {
    if (this.#running !== running) {
      return;
    }
    this.#running = null;
    running.link.close();
    this.#problem =
      why === "taken"
        ? {
            state: "elsewhere",
            detail: "The laser closed the live video, for another client.",
          }
        : {
            state: "unavailable",
            detail: "The connection to the laser closed.",
          };
    this.#publish();
  }

  /** A unit of the video that runs, for the viewers that take it. */
  #unit(running: Running, bytes: Uint8Array): void {
    if (this.#running !== running) {
      return;
    }
    running.units += 1;
    if (running.units === 1) {
      this.#publish();
    }
    const unit = this.#sets.pass(bytes);
    if (!unit) {
      return;
    }
    const key = startsVideo(unit);
    this.#sequence += 1;
    const sent: LiveUnit = {
      n: this.#sequence,
      camera: running.camera,
      key,
      unit,
    };
    for (const viewer of this.#viewers) {
      if (viewer.started || key) {
        viewer.started = true;
        viewer.send(sent);
      }
    }
  }

  #publish(): void {
    const status = this.status;
    const shown = JSON.stringify(status);
    if (shown === this.#shown) {
      return;
    }
    this.#shown = shown;
    for (const listener of this.#listeners) {
      listener(status);
    }
  }
}
