/**
 * The live video of the X1 in the main process: the link opens the socket of the video
 * and starts the camera, with a heartbeat of its own; the video goes to the window with
 * the parameter sets in front of every IDR, starts only once the one stopping ended,
 * pauses for a photo, and says when another client holds the video or takes it over,
 * without fighting for it; and the calls of the window and of the chat. The fake X1
 * stands in for the laser: no real X1 is ever reached.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CAMERA_LIVE,
  LaserError,
  type LiveEnd,
  PING_ID,
  X1Link,
} from "../src/main/x1/link.ts";
import {
  FIRST_PICTURE,
  type LiveLaser,
  LiveVideo,
} from "../src/main/x1/live.ts";
import {
  type LiveChannel,
  type LiveRequest,
  liveHandlers,
  SHOW_WAIT,
  settledFor,
  stillOf,
} from "../src/main/x1/live-ipc.ts";
import type { History } from "../src/shared/document/history.ts";
import type { LivePlace, LiveStatus, LiveUnit } from "../src/shared/live.ts";
import {
  FakeClock,
  FakeX1,
  IDR,
  type Json,
  PPS,
  SLICE,
  SPS,
  settle,
  unitOf,
} from "./x1-fakes.ts";

const ok = { code: 0, data: {} };

/** A link with the fake X1, its session open. */
async function connected() {
  const x1 = new FakeX1();
  const clock = new FakeClock();
  const link = new X1Link((channel) => x1.open(channel), clock, "UTC");
  await link.connect("token-1");
  x1.answers.set(CAMERA_LIVE, ok);
  return { x1, clock, link };
}

const lives = (x1: FakeX1) =>
  x1.requests
    .filter((request) => request.url === CAMERA_LIVE)
    .map((request) => (request.params as Json).action);

describe("the link's live video", () => {
  it("opens the socket of the video, starts the camera, beats, and stops it", async () => {
    const { x1, clock, link } = await connected();
    const units: number[][] = [];
    const ended: LiveEnd[] = [];
    const beats = clock.beats.length;
    const stop = await link.live(
      "far",
      (unit) => units.push([...unit]),
      (why) => ended.push(why),
    );
    // The socket of the video first, then the camera, as ha-xtool does.
    assert.deepEqual(x1.opened, ["instruction", "media_stream"]);
    assert.deepEqual(
      x1.requests.filter((request) => request.url === CAMERA_LIVE)[0]?.params,
      { name: "far", action: "start" },
    );
    // Each unit without the byte of its stream; a frame of another kind, or with
    // nothing behind the byte, is no unit.
    x1.video(unitOf(SPS, PPS));
    x1.video(unitOf(IDR));
    x1.video(new Uint8Array(0));
    x1.media
      .at(-1)
      ?.receive(new Uint8Array([0xba, 0xbe, 0, 0, 0, 0x04, 0, 0, 0, 0]));
    await settle();
    assert.deepEqual(units, [[...unitOf(SPS, PPS)], [...unitOf(IDR)]]);
    // Its own heartbeat on the socket of the video (ha-xtool #96).
    assert.equal(clock.beats.length, beats + 1);
    const beat = clock.beats.at(-1) as () => void;
    beat();
    assert.deepEqual(
      x1.mediaRequests.map((request) => [request.url, request.transactionId]),
      [["/v1/user/ping", PING_ID]],
    );
    await stop();
    assert.deepEqual(lives(x1), ["start", "stop"]);
    assert.equal(x1.media.at(-1)?.closed, true);
    assert.equal(clock.beats.length, beats);
    // A beat that was due as it closed sends nothing; a unit after the stop goes nowhere.
    beat();
    assert.equal(x1.mediaRequests.length, 1);
    x1.media.at(-1)?.listener?.message(unitOf([0xba, 0xbe], [0, 0, 1, 0xa2]));
    await stop();
    assert.deepEqual(lives(x1), ["start", "stop"]);
    assert.deepEqual(ended, []);
  });

  it("hears when the laser takes the video away, or the link closes", async () => {
    const { x1, link } = await connected();
    const ended: LiveEnd[] = [];
    await link.live(
      "far",
      () => undefined,
      (why) => ended.push(why),
    );
    x1.dropVideo();
    assert.deepEqual(ended, ["taken"]);
    // Two videos on one link: the first ending leaves the second's end in place.
    const first = await link.live(
      "near",
      () => undefined,
      (why) => ended.push(`first ${why}` as LiveEnd),
    );
    await link.live(
      "far",
      () => undefined,
      (why) => ended.push(why),
    );
    await first();
    link.close();
    assert.deepEqual(ended, ["taken", "closed"]);
    assert.equal(x1.media.at(-1)?.closed, true);
  });

  it("fails where the camera refuses, the socket can't open, or the link is closed", async () => {
    const refused = await connected();
    refused.x1.answers.set(CAMERA_LIVE, { code: 3, msg: "busy" });
    const beats = refused.clock.beats.length;
    await assert.rejects(
      refused.link.live(
        "far",
        () => undefined,
        () => undefined,
      ),
      (error: unknown) => (error as LaserError).problem === "refused",
    );
    assert.equal(refused.x1.media.at(-1)?.closed, true);
    assert.equal(refused.clock.beats.length, beats);
    const unreachable = await connected();
    unreachable.x1.unreachable = true;
    await assert.rejects(
      unreachable.link.live(
        "far",
        () => undefined,
        () => undefined,
      ),
      (error: unknown) => (error as LaserError).problem === "unreachable",
    );
    const clock = new FakeClock();
    const closed = new X1Link(
      () => Promise.reject(new Error("no")),
      clock,
      "UTC",
    );
    await assert.rejects(
      closed.live(
        "far",
        () => undefined,
        () => undefined,
      ),
      (error: unknown) => (error as LaserError).problem === "closed",
    );
  });

  it("fails where the laser closes the video as it starts, and stops even where the stop is refused", async () => {
    const { x1, link } = await connected();
    const ended: LiveEnd[] = [];
    x1.answers.set(CAMERA_LIVE, () => {
      x1.dropVideo();
      return ok;
    });
    await assert.rejects(
      link.live(
        "far",
        () => undefined,
        (why) => ended.push(why),
      ),
      (error: unknown) => (error as LaserError).problem === "closed",
    );
    assert.deepEqual(ended, []);
    x1.answers.set(CAMERA_LIVE, (request) =>
      (request.params as Json).action === "stop" ? { code: 5 } : ok,
    );
    const stop = await link.live(
      "far",
      () => undefined,
      () => undefined,
    );
    await stop();
    assert.equal(x1.media.at(-1)?.closed, true);
  });
});

/** Where a camera's picture lies, made up, by the thickness that it lies at. */
const placeOf = (camera: "far" | "near", thickness: number): LivePlace => ({
  camera,
  x: thickness,
  y: 0,
  width: 100,
  height: 50,
  columns: 1,
  rows: 1,
  points: [0, 0, 100, 0, 0, 50, 100, 50],
  uv: [0, 0, 1, 0, 0, 1, 1, 1],
});

/** A link of the fake laser, whose video the test steers. */
class FakeLink {
  closed = false;
  camera = "";
  unit: (bytes: Uint8Array) => void = () => undefined;
  ended: (why: LiveEnd) => void = () => undefined;
  stops = 0;
  /** What the start does: nothing, or fail. */
  refuse: Error | null = null;
  /** A stop that waits for the test, as a slow laser's. */
  slowStop: (() => void) | null = null;
  readonly events: string[];

  constructor(events: string[]) {
    this.events = events;
  }

  async live(
    camera: string,
    unit: (bytes: Uint8Array) => void,
    ended: (why: LiveEnd) => void,
  ): Promise<() => Promise<void>> {
    this.camera = camera;
    this.events.push(`start ${camera}`);
    if (this.refuse) {
      throw this.refuse;
    }
    this.unit = unit;
    this.ended = ended;
    return async () => {
      this.stops += 1;
      this.events.push(`stop ${camera}`);
      if (this.slowStop) {
        await new Promise<void>((resolve) => {
          this.slowStop = resolve;
        });
      }
      this.events.push(`stopped ${camera}`);
    };
  }

  close(): void {
    this.closed = true;
    this.events.push(`close ${this.camera}`);
  }
}

/** The video with a fake laser that opens fake links, and what happened. */
function video() {
  const events: string[] = [];
  const links: FakeLink[] = [];
  const clock = new FakeClock();
  const laser = {
    openFails: null as Error | null,
    refuse: null as Error | null,
    placeFails: false,
    places: 0,
    async openLive(camera: "far" | "near", thickness: number, height?: number) {
      events.push(`open ${camera} ${thickness} ${height}`);
      if (this.openFails) {
        throw this.openFails;
      }
      const link = new FakeLink(events);
      link.refuse = this.refuse;
      links.push(link);
      return { link, place: placeOf(camera, thickness) };
    },
    async livePlace(_link: unknown, camera: "far" | "near", thickness: number) {
      this.places += 1;
      if (this.placeFails) {
        throw new Error("The calibration is gone.");
      }
      return placeOf(camera, thickness);
    },
  };
  const live = new LiveVideo(laser as unknown as LiveLaser, clock);
  const statuses: LiveStatus[] = [];
  live.onStatus((status) => statuses.push(status));
  const states = () => statuses.map((status) => status.state);
  return { live, laser, links, events, clock, statuses, states };
}

const far = { camera: "far" as const, thickness: 3 };

describe("the live video of the X1", () => {
  it("sends the parameter sets once, in front of every IDR, and a late viewer from the next IDR", async () => {
    const { live, links, states } = video();
    const first: LiveUnit[] = [];
    const late: LiveUnit[] = [];
    live.watch((unit) => first.push(unit));
    assert.equal((await live.want(far)).state, "starting");
    const link = links[0] as FakeLink;
    assert.equal(link.camera, "far");
    // The X1 sends its parameter sets once, in a unit of their own.
    link.unit(unitOf(SPS, PPS));
    assert.equal(live.status.state, "live");
    link.unit(unitOf(IDR));
    link.unit(unitOf(SLICE));
    const unwatch = live.watch((unit) => late.push(unit));
    link.unit(unitOf(SLICE));
    link.unit(unitOf(IDR));
    unwatch();
    link.unit(unitOf(SLICE));
    assert.deepEqual(
      first.map(({ n, key, camera }) => [n, key, camera]),
      [
        [1, true, "far"],
        [2, false, "far"],
        [3, false, "far"],
        [4, true, "far"],
        [5, false, "far"],
      ],
    );
    assert.deepEqual(first[0]?.unit, unitOf(SPS, PPS, IDR));
    assert.deepEqual(first[3]?.unit, unitOf(SPS, PPS, IDR));
    // The late viewer from the next IDR on, with the sets in front.
    assert.deepEqual(
      late.map(({ n, key }) => [n, key]),
      [[4, true]],
    );
    assert.deepEqual(late[0]?.unit, unitOf(SPS, PPS, IDR));
    // Starting, then starting with its place, then live.
    assert.deepEqual(states(), ["starting", "starting", "live"]);
    assert.deepEqual(live.status.place, placeOf("far", 3));
  });

  it("starts a video only once the one stopping has ended (ha-xtool #97)", async () => {
    const { live, links, events } = video();
    await live.want(far);
    const slow = links[0] as FakeLink;
    slow.slowStop = () => undefined;
    const near = live.want({ camera: "near", thickness: 3 });
    await settle();
    assert.deepEqual(events, ["open far 3 undefined", "start far", "stop far"]);
    slow.slowStop?.();
    assert.equal((await near).state, "starting");
    assert.deepEqual(events.slice(3), [
      "stopped far",
      "close far",
      "open near 3 undefined",
      "start near",
    ]);
    // The units of the camera that stopped go nowhere.
    const units: LiveUnit[] = [];
    live.watch((unit) => units.push(unit));
    slow.unit(unitOf(SPS, PPS, IDR));
    slow.ended("taken");
    assert.deepEqual(units, []);
    assert.equal(live.status.state, "starting");
  });

  it("pauses for a photo and goes on afterwards, its picture kept in place", async () => {
    const { live, links, events } = video();
    // Nothing runs: nothing to pause.
    assert.equal(await live.pause(), false);
    live.resume();
    await live.want(far);
    (links[0] as FakeLink).unit(unitOf(SPS, PPS, IDR));
    assert.equal(await live.pause(), true);
    assert.deepEqual(live.status, {
      state: "paused",
      camera: "far",
      place: placeOf("far", 3),
    });
    assert.equal((links[0] as FakeLink).closed, true);
    live.resume();
    await settle();
    assert.equal(live.status.state, "starting");
    assert.equal(events.filter((event) => event.startsWith("open")).length, 2);
    // A second resume counts no lower than none.
    live.resume();
    assert.equal(live.status.state, "starting");
  });

  it("says when another client holds the video, and tries again only when asked", async () => {
    const { live, laser, links, events } = video();
    laser.refuse = new LaserError("refused", "The laser refused it: 3 busy");
    const refused = await live.want(far);
    assert.equal(refused.state, "elsewhere");
    assert.equal(refused.detail, "The laser refused it: 3 busy");
    assert.equal((links[0] as FakeLink).closed, true);
    // The same camera asked again doesn't fight for it.
    assert.equal((await live.want(far)).state, "elsewhere");
    assert.equal(events.filter((event) => event.startsWith("open")).length, 1);
    // Try again: once more, and now it's free.
    laser.refuse = null;
    assert.equal((await live.want(far, true)).state, "starting");
    // Another failure of the start, the laser gone.
    laser.refuse = new Error("The socket closed.");
    await live.want(null);
    assert.equal((await live.want(far)).state, "unavailable");
    laser.refuse = null;
    laser.openFails = new LaserError("unreachable", "No route to the laser.");
    const away = await live.want({ camera: "near", thickness: 3 });
    assert.deepEqual(away, {
      state: "unavailable",
      camera: "near",
      detail: "No route to the laser.",
    });
  });

  it("says when another client takes the video over, or the laser goes", async () => {
    const { live, links } = video();
    await live.want(far);
    const link = links[0] as FakeLink;
    link.unit(unitOf(SPS, PPS, IDR));
    link.ended("taken");
    assert.equal(live.status.state, "elsewhere");
    assert.equal(link.closed, true);
    await settle();
    assert.equal(links.length, 1);
    await live.want(far, true);
    (links[1] as FakeLink).ended("closed");
    assert.equal(live.status.state, "unavailable");
    assert.match(live.status.detail ?? "", /closed/);
  });

  it("takes a video that sends nothing for shown elsewhere", async () => {
    const { live, links, clock } = video();
    await live.want(far);
    clock.fire(FIRST_PICTURE);
    await settle();
    assert.equal(live.status.state, "elsewhere");
    assert.equal(live.status.detail, "The laser sent no picture.");
    assert.equal((links[0] as FakeLink).stops, 1);
    // A video with pictures, or one that stopped, keeps its state.
    await live.want(far, true);
    (links[1] as FakeLink).unit(unitOf(SPS, PPS, IDR));
    clock.fire(FIRST_PICTURE);
    await settle();
    assert.equal(live.status.state, "live");
    // The wait of a video that stopped meanwhile counts for nothing.
    await live.want({ camera: "near", thickness: 3 });
    await live.want(far);
    clock.fire(FIRST_PICTURE);
    await settle();
    assert.equal(links.length, 4);
    assert.equal(live.status.state, "elsewhere");
  });

  it("lays the picture anew for another thickness or height, while it runs", async () => {
    const { live, laser } = video();
    await live.want(far);
    await live.want({ ...far, thickness: 6 });
    assert.equal(live.status.place?.x, 6);
    await live.want({ ...far, thickness: 6, height: 20 });
    assert.equal(laser.places, 2);
    laser.placeFails = true;
    await live.want({ ...far, thickness: 9 });
    assert.equal(live.status.place?.x, 6);
    // The same again lays nothing.
    await live.want({ ...far, thickness: 9 });
    assert.equal(laser.places, 3);
  });

  it("ends for good, and lets its listeners go", async () => {
    const { live, links, statuses } = video();
    await live.want(far);
    const heard: LiveStatus[] = [];
    const stop = live.onStatus((status) => heard.push(status));
    stop();
    live.end();
    await settle();
    assert.deepEqual(live.status, { state: "off", camera: null });
    assert.equal((links[0] as FakeLink).closed, true);
    assert.deepEqual(heard, []);
    assert.equal(statuses.at(-1)?.state, "off");
    // A paused video of another camera than the place's shows no place.
    await live.want(far);
    await live.pause();
    live.want({ camera: "near", thickness: 3 });
    assert.equal(live.status.place, null);
  });
});

/** An ipcMain that keeps the handlers, for the test to call. */
type Handler = (
  event: {
    readonly sender: { send(channel: string, ...args: unknown[]): void };
  },
  ...args: unknown[]
) => unknown;
function fakeIpc() {
  const handlers = new Map<string, Handler>();
  return {
    handlers,
    handle(channel: string, run: Handler) {
      handlers.set(channel, run);
    },
  };
}

/** The ports of the channels made, what went through them, their close events and what the page sent back. */
function fakeChannels() {
  const made: {
    sent: unknown[];
    closed: boolean;
    started: boolean;
    closing: (() => void) | null;
    message: ((event: { readonly data: unknown }) => void) | null;
  }[] = [];
  const channel = (): LiveChannel => {
    const port = {
      sent: [] as unknown[],
      closed: false,
      started: false,
      closing: null as (() => void) | null,
      message: null as ((event: { readonly data: unknown }) => void) | null,
    };
    made.push(port);
    return {
      port1: {
        postMessage: (message) => port.sent.push(message),
        close: () => {
          port.closed = true;
          port.closing?.();
        },
        on: (event: "close" | "message", listener: never) => {
          if (event === "close") {
            port.closing = listener;
          } else {
            port.message = listener;
          }
        },
        start: () => {
          port.started = true;
        },
      },
      port2: `port ${made.length}`,
    };
  };
  return { made, channel };
}

describe("the calls of the window and the chat to the live video", () => {
  const history = (heights: unknown = undefined) =>
    ({
      document: { bed: heights ? { heights } : undefined },
    }) as unknown as History;

  it("gives the page a port of the units, and switches the video", async () => {
    const { live, links, events } = video();
    const ipc = fakeIpc();
    const { made, channel } = fakeChannels();
    const broadcasts: LiveStatus[] = [];
    const clock = new FakeClock();
    liveHandlers(
      ipc,
      live,
      channel,
      history([{ x: 1, y: 1, height: 12 }]),
      (status) => broadcasts.push(status),
      () => true,
      clock,
    );
    const pages: unknown[][] = [];
    const event = {
      sender: {
        send: () => undefined,
        postMessage: (...args: unknown[]) => pages.push(args),
      },
    };
    const call = (...args: unknown[]) =>
      ipc.handlers.get("laser-live")?.(event, ...args) as Promise<{
        ok: boolean;
        value?: LiveStatus;
        problem?: string;
      }>;
    const started = await call("far", 3);
    assert.equal(started.ok, true);
    assert.equal(started.value?.camera, "far");
    assert.deepEqual(pages, [["laser-live-port", null, ["port 1"]]]);
    await settle();
    assert.equal(events[0], "open far 3 12");
    (links[0] as FakeLink).unit(unitOf(SPS, PPS, IDR));
    assert.equal((made[0]?.sent[0] as LiveUnit | undefined)?.key, true);
    assert.equal(broadcasts.at(-1)?.state, "live");
    // Another camera on the same port; a page that loaded again asks for a new one.
    await call("near", 3, {});
    assert.equal(pages.length, 1);
    await call("near", 3, { port: true, again: true });
    assert.equal(pages.length, 2);
    assert.equal(made[0]?.closed, true);
    // None: the port closes, the video stops.
    assert.equal((await call(null, 0)).value?.state, "off");
    assert.equal(made[1]?.closed, true);
    // A page that goes closes its port, and the video stops.
    await call("far", 3);
    await settle();
    assert.equal(live.status.state, "starting");
    made[2]?.closing?.();
    await settle();
    assert.equal(live.status.state, "off");
    // A wrong camera is refused.
    const wrong = await call("side", 3);
    assert.deepEqual([wrong.ok, wrong.problem], [false, "input"]);
  });

  it("keeps the port for a phone's still pictures without a camera, and passes them on", async () => {
    const { live, links } = video();
    const ipc = fakeIpc();
    const { made, channel } = fakeChannels();
    const stills: number[][] = [];
    liveHandlers(
      ipc,
      live,
      channel,
      history(),
      () => undefined,
      () => true,
      new FakeClock(),
      (jpeg) => stills.push([...jpeg]),
    );
    const event = {
      sender: { send: () => undefined, postMessage: () => undefined },
    };
    const call = (...args: unknown[]) =>
      ipc.handlers.get("laser-live")?.(event, ...args);
    // The window watches nothing itself, but holds the port, which the units of the
    // phones' video go through.
    await call(null, 0, { frames: true, port: true });
    assert.equal(made.length, 1);
    assert.equal(made[0]?.started, true);
    assert.equal(live.status.state, "off");
    await live.want(far);
    await settle();
    (links[0] as FakeLink).unit(unitOf(SPS, PPS, IDR));
    assert.equal(made[0]?.sent.length, 1);
    // What the worker sends back: a JPEG as its bytes or a view of them; nothing else.
    const message = made[0]?.message;
    message?.({ data: { kind: "jpeg", jpeg: new Uint8Array([1, 2]).buffer } });
    message?.({
      data: { kind: "jpeg", jpeg: new Uint8Array([0, 3, 4]).subarray(1) },
    });
    message?.({ data: { kind: "jpeg", jpeg: "no" } });
    message?.({ data: { kind: "other" } });
    message?.({ data: null });
    assert.deepEqual(stills, [
      [1, 2],
      [3, 4],
    ]);
    // No more still pictures: the port closes.
    await call(null, 0);
    assert.equal(made[0]?.closed, true);
    // Where the app takes no still pictures, they go nowhere.
    const alone = fakeIpc();
    liveHandlers(
      alone,
      live,
      channel,
      history(),
      () => undefined,
      () => true,
      new FakeClock(),
    );
    await alone.handlers.get("laser-live")?.(event, null, 0, { frames: true });
    made[1]?.message?.({
      data: { kind: "jpeg", jpeg: new ArrayBuffer(1) },
    });
    assert.equal(
      stillOf({ kind: "jpeg", jpeg: new ArrayBuffer(1) })?.length,
      1,
    );
    assert.equal(stills.length, 2);
  });

  it("waits for the chat's request to settle, or a while", async () => {
    const { live, links, events } = video();
    const ipc = fakeIpc();
    const clock = new FakeClock();
    const told: LiveRequest[] = [];
    const view = liveHandlers(
      ipc,
      live,
      fakeChannels().channel,
      history(),
      () => undefined,
      (request) => {
        told.push(request);
        void live.want(request.on ? { ...far, camera: request.camera } : null);
        return true;
      },
      clock,
    );
    // Off is settled at once.
    assert.equal((await view.show({ camera: "far", on: false })).state, "off");
    // On settles once the video runs.
    const on = view.show({ camera: "far", on: true });
    await settle();
    (links[0] as FakeLink).unit(unitOf(SPS, PPS, IDR));
    assert.equal((await on).state, "live");
    // A video that never starts answers after a while, as it stands then.
    const near = view.show({ camera: "near", on: true });
    await settle();
    clock.fire(SHOW_WAIT.on);
    assert.equal((await near).state, "starting");
    // Off, where the video doesn't stop, after a shorter while.
    const off = liveHandlers(
      fakeIpc(),
      live,
      fakeChannels().channel,
      history(),
      () => undefined,
      () => true,
      clock,
    ).show({ camera: "near", on: false });
    await settle();
    clock.fire(SHOW_WAIT.off);
    assert.equal((await off).state, "starting");
    assert.deepEqual(told.length, 3);
    // Without a window, nothing shows.
    const alone = liveHandlers(
      fakeIpc(),
      live,
      fakeChannels().channel,
      history(),
      () => undefined,
      () => false,
      clock,
    );
    await assert.rejects(alone.show({ camera: "far", on: true }), /window/);
    // Without heights measured, the picture lies at the thickness.
    const page = {
      sender: { send: () => undefined, postMessage: () => undefined },
    };
    await ipc.handlers.get("laser-live")?.(page, "far", 4);
    await settle();
    assert.equal(events.at(-2), "open far 4 undefined");
  });

  it("knows where a request of the chat comes to rest", () => {
    const on = { camera: "far" as const, on: true };
    assert.equal(settledFor(on, { state: "live", camera: "far" }), true);
    assert.equal(settledFor(on, { state: "elsewhere", camera: "far" }), true);
    assert.equal(settledFor(on, { state: "starting", camera: "far" }), false);
    assert.equal(settledFor(on, { state: "paused", camera: "far" }), false);
    assert.equal(settledFor(on, { state: "live", camera: "near" }), false);
    assert.equal(
      settledFor({ ...on, on: false }, { state: "off", camera: null }),
      true,
    );
    assert.equal(
      settledFor({ ...on, on: false }, { state: "live", camera: "far" }),
      false,
    );
  });
});
