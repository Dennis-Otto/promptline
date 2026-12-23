import assert from "node:assert/strict";
import { request } from "node:http";
import { describe, it } from "node:test";
import {
  BACKLOG,
  ENDED_KEPT,
  FRAME_BACKLOG,
  LEASE,
  type LiveOut,
  liveAskOf,
  PhoneLive,
  type PhoneLiveSource,
  PIP_LIMIT,
  phoneLiveState,
} from "../src/main/phone/live.ts";
import type { BedCamera } from "../src/shared/document/bed.ts";
import {
  LIVE_IDLE,
  type LiveStatus,
  type LiveUnit,
} from "../src/shared/live.ts";
import { boxesOf, SPS_480, unitOf } from "./live-mp4-helpers.ts";
import { call, served } from "./phone-helpers.ts";
import { FakeClock } from "./x1-fakes.ts";

/** The live video as the phones take it: its status, its units, and what the phones asked. */
function fakeSource() {
  const listeners: ((status: LiveStatus) => void)[] = [];
  const sends = new Set<(unit: LiveUnit) => void>();
  const asked: unknown[][] = [];
  let subscribed = 0;
  const source: PhoneLiveSource & { status: LiveStatus; camera: BedCamera } = {
    status: { state: "live", camera: "far" },
    camera: "far",
    onStatus(listener) {
      listeners.push(listener);
      return () => undefined;
    },
    watch(send) {
      subscribed += 1;
      sends.add(send);
      return () => sends.delete(send);
    },
    phones: async (...args) => {
      asked.push(args);
    },
  };
  return {
    source,
    asked,
    subscribed: () => subscribed,
    watching: () => sends.size,
    emit(unit: LiveUnit) {
      for (const send of sends) {
        send(unit);
      }
    },
    tell(status: LiveStatus) {
      source.status = status;
      for (const listener of listeners) {
        listener(status);
      }
    },
  };
}

/** An answer to a page, as node:http's is, which keeps what was written. */
function fakeOut(backlog = 0) {
  const written: (Uint8Array | string)[] = [];
  const out: LiveOut & { ended: boolean; writableLength: number } = {
    ended: false,
    writableLength: backlog,
    write: (bytes) => written.push(bytes),
    end: () => {
      out.ended = true;
    },
  };
  return { out, written };
}

/** The four letters of the boxes written, as a player sees them come. */
const kinds = (written: readonly (Uint8Array | string)[]) =>
  written.flatMap((each) =>
    typeof each === "string" ? ["text"] : boxesOf(each).map((box) => box.type),
  );

/** The phones' live video, with keys counted, its clock and the still pictures it asked for. */
function phoneLive() {
  const fake = fakeSource();
  const clock = new FakeClock();
  const frames: boolean[] = [];
  let keys = 0;
  const live = new PhoneLive(
    fake.source,
    clock,
    (on) => frames.push(on),
    () => {
      keys += 1;
      return `key${keys}`;
    },
  );
  /** A unit of a camera, which came a twentieth of a second after the one before. */
  const unit = (camera: BedCamera, key: boolean, sps?: readonly number[]) => {
    clock.time += 50;
    fake.emit(unitOf(camera, key, sps));
  };
  return { fake, clock, frames, live, unit };
}

describe("the live video on the phones", () => {
  it("remuxes once for three phones, a late one starting at the next key picture, and lets one go", () => {
    const { fake, live, unit } = phoneLive();
    const one = live.ask("phone-1", { on: true, mode: "mse" });
    const two = live.ask("phone-2", { on: true, mode: "mse" });
    assert.deepEqual(
      [one, two],
      [
        { watcher: "key1", ended: null },
        { watcher: "key2", ended: null },
      ],
    );
    // The video is asked for once, and its units are taken once, however many phones watch.
    assert.deepEqual(fake.asked, [[true]]);
    assert.equal(live.watching, true);
    assert.equal(fake.subscribed(), 1);
    assert.equal(live.phoneOf("key2"), "phone-2");
    const first = fakeOut();
    const second = fakeOut();
    live.stream("key1", first.out);
    live.stream("key2", second.out);
    unit("far", true);
    unit("far", false);
    unit("far", false);
    // Each player gets the init segment, then each picture from the key picture on.
    assert.deepEqual(kinds(first.written), [
      "ftyp",
      "moov",
      "moof",
      "mdat",
      "moof",
      "mdat",
    ]);
    // The very same bytes go to both: one remux, not one for each phone.
    assert.equal(first.written.length, second.written.length);
    first.written.forEach((each, index) => {
      assert.equal(each, second.written[index]);
    });
    // A third phone joins late: the init segment at once, its pictures from the next key picture.
    const three = live.ask("phone-3", { on: true, mode: "mse" });
    const third = fakeOut();
    live.stream(three.watcher as string, third.out);
    assert.deepEqual(kinds(third.written), ["ftyp", "moov"]);
    unit("far", false);
    unit("far", true);
    assert.deepEqual(kinds(third.written), ["ftyp", "moov"]);
    unit("far", false);
    assert.deepEqual(kinds(third.written), ["ftyp", "moov", "moof", "mdat"]);
    assert.equal(third.written.at(-1), first.written.at(-1));
    assert.equal(fake.subscribed(), 1);
    // One goes: its answer ends, the others watch on, and the video runs on.
    assert.deepEqual(live.ask("phone-2", { on: false, watcher: "key2" }), {
      watcher: null,
      ended: null,
    });
    assert.equal(second.out.ended, true);
    assert.deepEqual(fake.asked, [[true]]);
    unit("far", false);
    assert.equal(third.written.length, 3);
    // The last ones go: the video stops for the phones, and nothing more is taken of it.
    live.ask("phone-1", { on: false, watcher: "key1" });
    live.ask("phone-3", { on: false, watcher: three.watcher as string });
    assert.deepEqual(fake.asked, [[true], [false]]);
    assert.equal(fake.watching(), 0);
    assert.equal(live.watching, false);
  });

  it("switches the camera for every phone at once, each starting at the new video's key picture", () => {
    const { fake, live, unit } = phoneLive();
    const outs = ["phone-1", "phone-2", "phone-3"].map((phone) => {
      const { watcher } = live.ask(phone, { on: true });
      const out = fakeOut();
      live.stream(watcher as string, out.out);
      return out;
    });
    unit("far", true);
    unit("far", false);
    // One phone chooses the close camera, for everyone.
    live.ask("phone-2", {
      on: true,
      watcher: "key2",
      camera: "near",
      touched: true,
    });
    assert.deepEqual(fake.asked, [[true], [true, "near", false]]);
    unit("near", false, SPS_480);
    unit("near", true, SPS_480);
    unit("near", false, SPS_480);
    // Each phone: the far camera's last picture, then the close camera's video from its
    // init segment and key picture; a picture of it before its parameter sets is left out.
    for (const { written } of outs) {
      assert.deepEqual(kinds(written), [
        "ftyp",
        "moov",
        "moof",
        "mdat",
        "moof",
        "mdat",
        "ftyp",
        "moov",
        "moof",
        "mdat",
      ]);
    }
    // "Try again" goes to the video as such.
    live.ask("phone-1", { on: true, watcher: "key1", again: true });
    assert.deepEqual(fake.asked.at(-1), [true, undefined, true]);
  });

  it("ends the last picture of a video that pauses, and starts over once nobody plays it", () => {
    const { fake, live, unit } = phoneLive();
    live.ask("phone-1", { on: true });
    const { out, written } = fakeOut();
    live.stream("key1", out);
    unit("far", true);
    fake.tell({ state: "paused", camera: "far" });
    assert.deepEqual(kinds(written), ["ftyp", "moov", "moof", "mdat"]);
    fake.tell({ state: "live", camera: "far" });
    assert.equal(written.length, 2);
    live.ask("phone-1", { on: false, watcher: "key1" });
    // The next phone starts with a new init segment.
    live.ask("phone-2", { on: true });
    const next = fakeOut();
    live.stream("key2", next.out);
    assert.deepEqual(next.written, []);
    unit("far", true);
    assert.deepEqual(kinds(next.written), ["ftyp", "moov"]);
  });

  it("lets a slow phone skip to the next key picture rather than fall ever further behind", () => {
    const { live, unit } = phoneLive();
    live.ask("phone-1", { on: true });
    const slow = fakeOut();
    live.stream("key1", slow.out);
    // An init segment and a picture are one write each.
    unit("far", true);
    unit("far", false);
    assert.equal(slow.written.length, 2);
    slow.out.writableLength = BACKLOG + 1;
    unit("far", false);
    unit("far", false);
    assert.equal(slow.written.length, 2);
    slow.out.writableLength = 0;
    unit("far", false);
    unit("far", true);
    assert.equal(slow.written.length, 2);
    unit("far", false);
    assert.equal(slow.written.length, 3);
  });

  it("serves HLS from the same fragments, named for each phone's watch", () => {
    const { live, unit } = phoneLive();
    live.ask("phone-1", { on: true, mode: "hls" });
    assert.equal(live.playlist("key1"), "");
    assert.equal(live.playlist("nobody"), null);
    for (let index = 0; index < 41; index += 1) {
      unit("far", index % 20 === 0);
    }
    const playlist = live.playlist("key1") as string;
    assert.match(playlist, /init-1\.mp4\?w=key1/);
    assert.match(playlist, /s-0\.m4s\?w=key1/);
    assert.ok(live.segment("key1", 0));
    assert.ok(live.init("key1", 1));
    assert.equal(live.segment("nobody", 0), null);
    assert.equal(live.init("nobody", 1), null);
    assert.equal(live.stream("nobody", fakeOut().out), null);
  });

  it("asks the window for still pictures while a phone shows them, and sends them on", () => {
    const { fake, frames, live } = phoneLive();
    live.ask("phone-1", { on: true, mode: "jpeg" });
    // Still pictures only: the video runs, but its units aren't remuxed.
    assert.deepEqual(fake.asked, [[true]]);
    assert.equal(fake.subscribed(), 0);
    assert.deepEqual(frames, [true]);
    const page = fakeOut();
    const stop = live.frames("key1", page.out);
    live.frame(new Uint8Array([255, 216]));
    assert.deepEqual(page.written, ["data: /9g=\n\n"]);
    // A slow phone misses some.
    page.out.writableLength = FRAME_BACKLOG + 1;
    live.frame(new Uint8Array([1]));
    assert.equal(page.written.length, 1);
    stop?.();
    live.ask("phone-1", { on: false, watcher: "key1" });
    assert.deepEqual(frames, [true, false]);
  });

  it("counts a phone while its page is in front or in picture-in-picture, and heard from lately", () => {
    const { clock, fake, live } = phoneLive();
    live.ask("phone-1", { on: true });
    // Behind another app without picture-in-picture, the page doesn't count.
    live.ask("phone-1", { on: true, watcher: "key1", visible: false });
    assert.deepEqual(fake.asked, [[true], [false]]);
    // In picture-in-picture it counts, even behind, and while its player holds the video
    // open, even where the page is too asleep to say so.
    live.ask("phone-1", { on: true, watcher: "key1", pip: true });
    assert.deepEqual(fake.asked.at(-1), [true]);
    const { out } = fakeOut();
    live.stream("key1", out);
    clock.time += LEASE * 3;
    live.look();
    assert.deepEqual(fake.asked.at(-1), [true]);
    // A page in front that isn't heard from any more stops counting, and goes after a while.
    live.ask("phone-2", { on: true });
    live.ask("phone-1", { on: false, watcher: "key1" });
    clock.time += LEASE + 1;
    live.look();
    assert.deepEqual(fake.asked.at(-1), [false]);
    assert.equal(live.phoneOf("key2"), "phone-2");
    clock.time += ENDED_KEPT;
    live.look();
    assert.equal(live.phoneOf("key2"), undefined);
    // The watches are looked at every second, only while there are any.
    assert.equal(clock.beats.length, 0);
    live.ask("phone-3", { on: true });
    clock.time += LEASE + 1;
    for (const beat of clock.beats) {
      beat();
    }
    assert.deepEqual(fake.asked.at(-1), [false]);
  });

  it("makes its own keys, and asks for still pictures nowhere unless told where", () => {
    const fake = fakeSource();
    const live = new PhoneLive(fake.source, new FakeClock());
    const { watcher } = live.ask("phone-1", { on: true, mode: "jpeg" });
    assert.match(String(watcher), /^[0-9a-f]{32}$/);
    assert.deepEqual(fake.asked, [[true]]);
  });

  it("stops a page in front after 10 minutes without a touch, and one in picture-in-picture after 30", () => {
    const { clock, live } = phoneLive();
    live.ask("phone-1", { on: true });
    live.ask("phone-2", { on: true });
    const front = fakeOut();
    live.stream("key1", front.out);
    // A touch keeps it; the watch of the other phone goes into picture-in-picture.
    clock.time += LIVE_IDLE - 1000;
    live.ask("phone-1", { on: true, watcher: "key1", touched: true });
    live.ask("phone-2", { on: true, watcher: "key2", pip: true });
    clock.time += LIVE_IDLE - 1000;
    live.ask("phone-1", { on: true, watcher: "key1" });
    live.ask("phone-2", { on: true, watcher: "key2", pip: true });
    clock.time += 2000;
    live.look();
    assert.equal(front.out.ended, true);
    assert.equal(live.stream("key1", fakeOut().out), null);
    // The page hears why, once; then it starts anew.
    assert.deepEqual(live.ask("phone-1", { on: true, watcher: "key1" }), {
      watcher: null,
      ended: "idle",
    });
    assert.equal(live.ask("phone-1", { on: true }).ended, null);
    // Picture-in-picture outlasts the 10 minutes, up to its own limit.
    assert.equal(live.phoneOf("key2"), "phone-2");
    clock.time += PIP_LIMIT - LIVE_IDLE;
    live.ask("phone-2", { on: true, watcher: "key2", pip: true });
    live.look();
    assert.deepEqual(live.ask("phone-2", { on: true, watcher: "key2" }), {
      watcher: null,
      ended: "pip",
    });
    // A watch that ended and wasn't asked about goes after a while.
    live.ask("phone-3", { on: true });
    clock.time += LIVE_IDLE;
    live.look();
    clock.time += ENDED_KEPT;
    live.look();
    assert.equal(live.phoneOf("key4"), undefined);
  });

  it("ends the playlist of a watch that ran its time, its last segments still there, also where nobody else watches", () => {
    const { clock, fake, live, unit } = phoneLive();
    live.ask("phone-1", { on: true, mode: "hls", pip: true });
    const seconds = (count: number) => {
      for (let index = 0; index <= count * 20; index += 1) {
        unit("far", index % 20 === 0);
      }
    };
    seconds(3);
    // The phone in the drawer: its page sleeps, and only its player still asks.
    clock.time += PIP_LIMIT;
    live.look();
    assert.deepEqual(fake.asked.at(-1), [false]);
    const last = live.playlist("key1", "far") as string;
    assert.match(last, /\n#EXT-X-ENDLIST\n$/);
    const numbers = [...last.matchAll(/s-(\d+)\.m4s\?w=key1/g)].map((found) =>
      Number(found[1]),
    );
    assert.deepEqual(numbers, [0, 1]);
    assert.ok(numbers.every((n) => live.segment("key1", n)));
    const video = Number(/init-(\d+)\.mp4/.exec(last)?.[1]);
    assert.ok(live.init("key1", video));
    // Another phone starts afresh, and nothing of its video goes to the one that ended.
    live.ask("phone-2", { on: true, mode: "hls" });
    assert.equal(live.playlist("key2"), "");
    seconds(2);
    assert.match(live.playlist("key2") as string, /s-3\.m4s/);
    assert.equal(live.playlist("key1", "far"), last);
    clock.time += ENDED_KEPT;
    live.look();
    assert.equal(live.playlist("key1"), null);
  });

  it("ends the watches of a phone taken off the list, and all of them as the server stops", () => {
    const { clock, live } = phoneLive();
    live.ask("phone-1", { on: true });
    live.ask("phone-2", { on: true });
    // A phone can't take over the watch of another.
    assert.equal(
      live.ask("phone-1", { on: true, watcher: "key2" }).watcher,
      "key3",
    );
    const two = fakeOut();
    live.stream("key2", two.out);
    live.drop("phone-2");
    assert.equal(two.out.ended, true);
    assert.equal(live.phoneOf("key1"), "phone-1");
    const one = fakeOut();
    live.stream("key1", one.out);
    live.close();
    assert.equal(one.out.ended, true);
    assert.equal(live.watching, false);
    assert.ok(clock.stopped > 0);
  });

  it("checks what a page asks, and says how the video stands for the phones", () => {
    assert.deepEqual(liveAskOf({ on: true, camera: "near", mode: "hls" }), {
      on: true,
      camera: "near",
      mode: "hls",
    });
    for (const wrong of [
      null,
      {},
      { on: "yes" },
      { on: true, watcher: 5 },
      { on: true, watcher: "x".repeat(65) },
      { on: true, camera: "side" },
      { on: true, mode: "webrtc" },
      { on: true, pip: "yes" },
    ]) {
      assert.equal(liveAskOf(wrong), null);
    }
    const fake = fakeSource();
    const asked = { n: 2, on: true, camera: "near" as const };
    assert.deepEqual(
      phoneLiveState(
        { live: fake.source as never, available: () => true },
        asked,
      ),
      { paired: true, state: "live", camera: "far", asked },
    );
    fake.source.status = { state: "off", camera: null };
    fake.source.camera = "near";
    assert.equal(
      phoneLiveState(
        { live: fake.source as never, available: () => false },
        asked,
      ).camera,
      "near",
    );
  });
});

/** A request whose answer streams: its status and type, its first piece, and what ends it. */
function opened(port: number, at: string, cookie?: string) {
  return new Promise<{
    status: number;
    type: string;
    first: Promise<Buffer>;
    close: () => void;
  }>((resolve, reject) => {
    const asked = request(
      {
        host: "127.0.0.1",
        port,
        path: at,
        headers: { host: `127.0.0.1:${port}`, ...(cookie ? { cookie } : {}) },
      },
      (answer) => {
        resolve({
          status: answer.statusCode as number,
          type: String(answer.headers["content-type"]),
          first: new Promise((done) => answer.once("data", done)),
          close: () => asked.destroy(),
        });
      },
    );
    asked.on("error", reject);
    asked.end();
  });
}

describe("the live video on the server of the phone", () => {
  it("lets only a paired phone watch, and its video only by the key of its watch", async () => {
    const { fake, live, unit } = phoneLive();
    const { running, pair } = await served({ live });
    try {
      const cookie = await pair();
      const other = await pair();
      const post = (body: unknown, who?: string) =>
        call(running.port, "POST", "/api/live", {
          headers: {
            "content-type": "application/json",
            ...(who ? { cookie: who } : {}),
          },
          body: JSON.stringify(body),
        });
      // Not paired, a wrong body, then a watch.
      assert.equal((await post({ on: true })).status, 401);
      assert.equal((await post({ on: "yes" }, cookie)).status, 400);
      const watched = await post({ on: true, mode: "hls" }, cookie);
      assert.equal(watched.status, 200);
      const { watcher } = JSON.parse(watched.body.toString()) as {
        watcher: string;
      };
      assert.equal(fake.asked.length, 1);
      const get = (at: string, who?: string) =>
        call(running.port, "GET", at, {
          headers: who ? { cookie: who } : {},
        });
      // The playlist waits for the first segment.
      const waiting = await get(`/api/live/live.m3u8?w=${watcher}`);
      assert.equal(waiting.status, 404);
      assert.equal(waiting.headers["cache-control"], "no-store");
      for (let index = 0; index < 41; index += 1) {
        unit("far", index % 20 === 0);
      }
      // Safari's player asks without the page's cookie, by the key alone.
      const playlist = await get(`/api/live/live.m3u8?w=${watcher}`);
      assert.equal(playlist.status, 200);
      assert.equal(
        playlist.headers["content-type"],
        "application/vnd.apple.mpegurl",
      );
      assert.match(
        playlist.body.toString(),
        new RegExp(`s-0.m4s\\?w=${watcher}`),
      );
      // For a camera: its newest video, and nothing while the other camera's plays; a
      // camera that is none is no camera.
      assert.equal(
        (await get(`/api/live/live.m3u8?w=${watcher}&c=far`)).status,
        200,
      );
      assert.equal(
        (await get(`/api/live/live.m3u8?w=${watcher}&c=near`)).status,
        404,
      );
      assert.equal(
        (await get(`/api/live/live.m3u8?w=${watcher}&c=side`)).status,
        200,
      );
      const segment = await get(`/api/live/s-0.m4s?w=${watcher}`, cookie);
      assert.equal(segment.status, 200);
      assert.equal(segment.headers["content-type"], "video/mp4");
      assert.equal(segment.headers["x-content-type-options"], "nosniff");
      assert.equal(
        (await get(`/api/live/init-1.mp4?w=${watcher}`)).status,
        200,
      );
      assert.equal((await get(`/api/live/s-99.m4s?w=${watcher}`)).status, 404);
      assert.equal(
        (await get(`/api/live/init-9.mp4?w=${watcher}`)).status,
        404,
      );
      assert.equal((await get(`/api/live/other?w=${watcher}`)).status, 404);
      // Without the key, with a key that is no watch, with another phone's cookie, or
      // another method: nothing.
      assert.equal((await get("/api/live/live.m3u8")).status, 401);
      assert.equal((await get("/api/live/live.m3u8?w=nobody")).status, 401);
      assert.equal(
        (await get(`/api/live/live.m3u8?w=${watcher}`, other)).status,
        401,
      );
      assert.equal(
        (await call(running.port, "PUT", `/api/live/stream?w=${watcher}`))
          .status,
        401,
      );
      // Only from the home network, by an address, as every request of the phone.
      const named = await call(
        running.port,
        "GET",
        `/api/live/live.m3u8?w=${watcher}`,
        {
          headers: { host: "promptline.example" },
        },
      );
      assert.notEqual(named.status, 200);
    } finally {
      await running.close();
    }
  });

  it("streams fragments and still pictures to a page as they come, and ends them with the server", async () => {
    const { live, unit } = phoneLive();
    const { running, pair } = await served({ live });
    const cookie = await pair();
    try {
      const watch = await call(running.port, "POST", "/api/live", {
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({ on: true }),
      });
      const { watcher } = JSON.parse(watch.body.toString()) as {
        watcher: string;
      };
      const stream = await opened(
        running.port,
        `/api/live/stream?w=${watcher}`,
        cookie,
      );
      assert.deepEqual([stream.status, stream.type], [200, "video/mp4"]);
      unit("far", true);
      assert.deepEqual(
        boxesOf(new Uint8Array(await stream.first)).map((box) => box.type)[0],
        "ftyp",
      );
      const frames = await opened(
        running.port,
        `/api/live/frames?w=${watcher}`,
      );
      assert.deepEqual(
        [frames.status, frames.type],
        [200, "text/event-stream"],
      );
      live.frame(new Uint8Array([255, 216]));
      assert.equal((await frames.first).toString(), "data: /9g=\n\n");
      frames.close();
      stream.close();
      // A phone taken off the list watches no more.
      const id = live.phoneOf(watcher) as string;
      running.drop(id);
      assert.equal(live.phoneOf(watcher), undefined);
    } finally {
      await running.close();
    }
  });

  it("answers at once and ends a stream whose watch already ended", async () => {
    const { clock, live } = phoneLive();
    const { running, pair } = await served({ live });
    const cookie = await pair();
    try {
      const watch = await call(running.port, "POST", "/api/live", {
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({ on: true }),
      });
      const { watcher } = JSON.parse(watch.body.toString()) as {
        watcher: string;
      };
      clock.time += LIVE_IDLE;
      live.look();
      const ended = await call(
        running.port,
        "GET",
        `/api/live/stream?w=${watcher}`,
      );
      assert.deepEqual([ended.status, ended.body.length], [200, 0]);
    } finally {
      await running.close();
    }
  });

  it("has no live video where Promptline has none", async () => {
    const { running, pair } = await served();
    try {
      const cookie = await pair();
      const answer = await call(running.port, "POST", "/api/live", {
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({ on: true }),
      });
      assert.equal(answer.status, 404);
    } finally {
      await running.close();
    }
  });
});
