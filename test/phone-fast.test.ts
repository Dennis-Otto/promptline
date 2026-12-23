// The phone as fast with a large project as with a small one: what changed alone goes
// to it and is drawn, the words of the agent as they stream, the pictures of the canvas
// as large as they show, and a canvas that moves as one picture under the fingers.
import assert from "node:assert/strict";
import { connect } from "node:net";
import { describe, it } from "node:test";
import { BEAT, GATHER, RETRY } from "../src/main/phone/server.ts";
import { markdownHtml } from "../src/renderer/page.ts";
import {
  canvasPictureAt,
  drawnPictures,
  drawnTooFar,
  KEPT_WORDS,
  linePatch,
  movedBy,
  objectLineId,
  phoneChatHtml,
  phoneChatRows,
  picturesToLoad,
  sketchPictures,
  WRITING_ROW,
  waitingPictures,
  wordsHtml,
  writingRowHtml,
} from "../src/renderer/phone/view.ts";
import type { ChatEntry, ChatLog } from "../src/shared/chat-log.ts";
import type { Document, DrawObject } from "../src/shared/document/model.ts";
import { startDocument } from "../src/shared/document/start.ts";
import { textOf } from "../src/shared/i18n.ts";
import {
  canvasChange,
  changedLines,
  PHONE_ENTRIES,
  PHONE_PICTURE_SIZES,
  type PhoneCanvas,
  type PhoneCanvasChange,
  phoneCanvas,
  phoneChat,
  phoneChatChange,
  phonePictureSize,
  writingAfter,
  writingChange,
} from "../src/shared/phone.ts";
import { call, listen, served, until, wait } from "./phone-helpers.ts";

const text = textOf("en");

/** A rectangle to cut, by its id, in a row of them. */
function rectOf(id: string, at: number): DrawObject {
  return {
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, 5 + (at % 20) * 12, 5 + Math.floor(at / 20) * 12],
    style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
    process: null,
    width: 10,
    height: 10,
    cornerRadius: 0,
  } as DrawObject;
}

/** A drawing of `count` rectangles on its first layer. */
function withRects(count: number, named = (id: string) => id): Document {
  const document = startDocument();
  const [first, ...rest] = document.layers;
  const objects = Array.from({ length: count }, (_, at) => {
    const object = rectOf(`rect-${at}`, at);
    return { ...object, name: named(object.id) } as DrawObject;
  });
  return {
    ...document,
    layers: [
      {
        ...(first as Document["layers"][number]),
        objects: objects.map((object) => object.id),
      },
      ...rest,
    ],
    objects: Object.fromEntries(objects.map((object) => [object.id, object])),
  };
}

/** A canvas with its version and the lines of its SVG, as the server keeps it. */
function kept(canvas: PhoneCanvas, version?: number) {
  const versioned = version === undefined ? canvas : { ...canvas, version };
  return { canvas: versioned, lines: versioned.svg.split("\n") };
}

const entry = (words: string) =>
  ({ type: "text", text: words }) as { type: "text"; text: string } & ChatEntry;

describe("the chat as it changes on the phone", () => {
  it("sends only the entries from the first that changed, after those the phone has", () => {
    const entries = [entry("a"), entry("b"), entry("c")];
    const before: ChatLog = { session: null, entries };
    // Another chat, or the first: whole.
    assert.deepEqual(
      phoneChatChange(undefined, undefined, before, false),
      phoneChat(before, false),
    );
    assert.deepEqual(
      phoneChatChange(before, 1, before, false, [], undefined, 2),
      phoneChat(before, false, [], undefined, 2),
    );
    // One more: that alone, from its place.
    const more: ChatLog = { session: null, entries: [...entries, entry("d")] };
    assert.deepEqual(phoneChatChange(before, 0, more, true), {
      entries: [{ type: "text", text: "d" }],
      working: true,
      chat: 0,
      start: 3,
      first: 0,
      patch: true,
    });
    // The last one changed, with a message that waits: from it on.
    const changed: ChatLog = {
      session: null,
      entries: [entries[0] as ChatEntry, entries[1] as ChatEntry, entry("C")],
    };
    const waiting = [{ prompt: "Next", chips: [] }];
    const patch = phoneChatChange(before, 0, changed, true, waiting);
    assert.equal(patch.start, 2);
    assert.deepEqual(patch.entries, [{ type: "text", text: "C" }]);
    assert.deepEqual(patch.waiting, waiting);
    // A file that the chat offers, without a server that links it: no link.
    const offered: ChatLog = {
      session: null,
      entries: [
        ...entries,
        { type: "download", file: "/guides/a.pdf", name: "a.pdf", size: 1 },
      ],
    };
    assert.deepEqual(
      (
        phoneChatChange(before, 0, offered, false).entries[0] as {
          link: string;
        }
      ).link,
      "",
    );
    // Nothing but the agent at rest: no entry.
    assert.deepEqual(phoneChatChange(before, 0, before, false).entries, []);
    // Fewer entries than the phone has, as a chat cleared: all from the first on.
    const shorter: ChatLog = { session: null, entries: [entry("x")] };
    const cleared = phoneChatChange(before, 0, shorter, false);
    assert.equal(cleared.start, 0);
    assert.deepEqual(cleared.entries, [{ type: "text", text: "x" }]);
  });

  it("starts where the phone's newest entries start, once the chat is longer than they are", () => {
    const many = Array.from({ length: PHONE_ENTRIES + 5 }, (_, at) =>
      entry(`${at}`),
    );
    const before: ChatLog = { session: null, entries: many, dropped: 10 };
    const after: ChatLog = {
      session: null,
      entries: [...many, entry("new")],
      dropped: 10,
    };
    const patch = phoneChatChange(before, 0, after, false);
    assert.equal(patch.patch, true);
    assert.equal(patch.first, 10);
    assert.equal(patch.start, 10 + PHONE_ENTRIES + 5);
    assert.deepEqual(patch.entries, [{ type: "text", text: "new" }]);
    // A chat whose newest entries start before those of the phone: whole.
    const cut: ChatLog = { session: null, entries: many.slice(0, 3) };
    assert.equal(phoneChatChange(before, 0, cut, false).patch, undefined);
  });

  it("sends the words that the agent writes, only those that are new", () => {
    assert.equal(writingChange("", ""), null);
    assert.equal(writingChange("Hello", ""), null);
    assert.deepEqual(writingChange("", "Hel"), { at: 0, text: "Hel" });
    assert.deepEqual(writingChange("Hel", "Hello"), { at: 3, text: "lo" });
    // Words that are not the ones before go whole.
    assert.deepEqual(writingChange("Hello", "Bye"), { at: 0, text: "Bye" });
  });

  it("keeps the words of the agent's answer as its pieces stream, until its entry comes", () => {
    let writing = "";
    writing = writingAfter(writing, {
      type: "delta",
      kind: "text",
      text: "Hel",
    });
    writing = writingAfter(writing, {
      type: "delta",
      kind: "thinking",
      text: "hmm",
    });
    writing = writingAfter(writing, {
      type: "delta",
      kind: "text",
      text: "lo",
    });
    assert.equal(writing, "Hello");
    assert.equal(
      writingAfter(writing, { type: "delta", kind: "text" }),
      writing,
    );
    assert.equal(writingAfter(writing, { type: "text", text: "Hello" }), "");
    assert.equal(writingAfter(writing, null), "");
  });

  it("draws the words that stream after the entries, and each answer once", () => {
    const html = phoneChatHtml([entry("Done.")], text, [], {
      writing: "Now **this**",
    });
    assert.ok(html.endsWith(`${writingRowHtml("Now **this**")}`));
    assert.ok(writingRowHtml("x").startsWith(WRITING_ROW));
    assert.doesNotMatch(
      phoneChatHtml([entry("Done.")], text, [], { writing: "  " }),
      /writing/,
    );
    // Each row is one element, as the page draws the rows that changed alone.
    const rows = phoneChatRows([entry("a"), entry("b")], text, [], {
      start: 4,
      older: true,
      writing: "c",
    });
    assert.equal(rows.length, 4);
    assert.match(rows[0] as string, /older-row/);
    assert.match(rows[1] as string, /data-entry="4"/);
    assert.match(rows[3] as string, /writing/);
    // The same words drawn again, the latest kept; more than are kept, the oldest go.
    assert.equal(wordsHtml("**a**"), markdownHtml("**a**"));
    for (let at = 0; at <= KEPT_WORDS; at += 1) {
      wordsHtml(`answer ${at}`);
    }
    assert.equal(wordsHtml("answer 1"), markdownHtml("answer 1"));
    assert.equal(wordsHtml("**a**"), markdownHtml("**a**"));
  });
});

describe("the canvas as it changes on the phone", () => {
  it("sends the lines of the objects that changed, and the phone puts them in their place", () => {
    const before = kept(phoneCanvas(withRects(30)), 1);
    const renamed = withRects(30, (id) => (id === "rect-7" ? "Seven" : id));
    const after = kept(phoneCanvas(renamed), 2);
    const change = canvasChange(before, after) as PhoneCanvasChange;
    assert.equal(change.base, 1);
    assert.equal(change.version, 2);
    assert.equal(change.hunks.length, 1);
    const [hunk] = change.hunks;
    assert.equal(hunk?.drop, 1);
    assert.equal(hunk?.lines.length, 1);
    assert.match(hunk?.lines[0] as string, /data-name="Seven"/);
    assert.equal("svg" in change.canvas, false);
    assert.deepEqual(changedLines(before.lines, change), after.lines);
    // Objects that changed in several places: each alone; one added at the end.
    const several = kept(
      phoneCanvas(
        withRects(31, (id) =>
          id === "rect-2" ? "Two" : id === "rect-20" ? "Twenty" : id,
        ),
      ),
      3,
    );
    const runs = canvasChange(before, several) as PhoneCanvasChange;
    assert.deepEqual(
      runs.hunks.map(({ drop, lines }) => [drop, lines.length]),
      [
        [1, 1],
        [1, 1],
        [0, 1],
      ],
    );
    assert.deepEqual(changedLines(before.lines, runs), several.lines);
    // Objects gone: their lines alone go.
    const fewer = canvasChange(
      before,
      kept(phoneCanvas(withRects(2)), 3),
    ) as PhoneCanvasChange;
    assert.deepEqual(
      fewer.hunks.map(({ drop, lines }) => [drop, lines.length]),
      [[28, 0]],
    );
    // An object that moved to the other end of the layer: gone there, come here.
    const moved = startDocument();
    const turned = withRects(30);
    const [layer] = turned.layers;
    const reordered = {
      ...turned,
      layers: [
        {
          ...(layer as Document["layers"][number]),
          objects: [
            ...(layer as Document["layers"][number]).objects.slice(1),
            "rect-0",
          ],
        },
        ...moved.layers.slice(1),
      ],
    } as Document;
    const back = kept(phoneCanvas(reordered), 5);
    const there = canvasChange(before, back) as PhoneCanvasChange;
    assert.deepEqual(
      there.hunks.map(({ drop, lines }) => [drop, lines.length]),
      [
        [1, 0],
        [0, 1],
      ],
    );
    assert.deepEqual(changedLines(before.lines, there), back.lines);
    // The last lines changed, up to the end: from there on.
    const end = canvasChange(
      { canvas: { ...before.canvas }, lines: ["a", "b", "c", "d"] },
      {
        canvas: { ...before.canvas, version: 6 },
        lines: ["a", "b", "c", "e"],
      },
    ) as PhoneCanvasChange;
    assert.deepEqual(end.hunks, [{ from: 3, drop: 1, lines: ["e"] }]);
    // Lines that the old SVG has twice, as the ends of groups, take nothing up again.
    const twice = canvasChange(
      { canvas: { ...before.canvas }, lines: ["a", "</g>", "b", "</g>", "c"] },
      {
        canvas: { ...before.canvas, version: 6 },
        lines: ["a", "x", "</g>", "b", "</g>", "c"],
      },
    ) as PhoneCanvasChange;
    assert.deepEqual(changedLines(["a", "</g>", "b", "</g>", "c"], twice), [
      "a",
      "x",
      "</g>",
      "b",
      "</g>",
      "c",
    ]);
    // Without a version, or most of the lines new: whole.
    assert.equal(canvasChange(kept(phoneCanvas(withRects(30))), after), null);
    assert.equal(canvasChange(before, kept(phoneCanvas(withRects(30)))), null);
    const all = kept(phoneCanvas(withRects(30, (id) => `${id}!`)), 4);
    assert.equal(canvasChange(before, all), null);
  });

  it("draws a change of objects alone, before or after an object, or first in a layer", () => {
    const lines = phoneCanvas(withRects(4)).svg.split("\n");
    const at = lines.findIndex((line) => line.includes('id="rect-1"'));
    const change = (from: number, drop: number, added: string[]) => ({
      from,
      drop,
      lines: added,
    });
    const line = (id: string) => `    <rect id="${id}" width="1" height="1"/>`;
    assert.deepEqual(linePatch(lines, change(at, 1, [line("new")])), {
      remove: ["rect-1"],
      before: "rect-2",
    });
    // The last object of its layer: after the one before it.
    const last = lines.findIndex((each) => each.includes('id="rect-3"'));
    assert.deepEqual(linePatch(lines, change(last, 1, [])), {
      remove: ["rect-3"],
      after: "rect-2",
    });
    // The first and only object of a layer: first in it.
    const one = phoneCanvas(withRects(1)).svg.split("\n");
    const only = one.findIndex((each) => each.includes('id="rect-0"'));
    const layer = /id="([^"]+)"/.exec(one[only - 1] as string)?.[1];
    assert.deepEqual(linePatch(one, change(only, 1, [line("a&amp;b")])), {
      remove: ["rect-0"],
      into: layer,
    });
    // A layer or a group that changed, or no place to put them: whole.
    assert.equal(linePatch(lines, change(at, 1, ["  </g>"])), null);
    assert.equal(linePatch(["<g>", "</g>"], change(1, 0, [line("x")])), null);
    assert.equal(linePatch([], change(0, 0, [line("x")])), null);
  });

  it("knows the lines of one object each from those of layers and groups", () => {
    assert.equal(objectLineId('    <rect id="a" width="1"/>'), "a");
    assert.equal(
      objectLineId('    <path id="t" d="M0 0"/><path id="t" d="M1 1"/>'),
      "t",
    );
    assert.equal(
      objectLineId('<text id="w&quot;&lt;&gt;&apos;">Hi</text>'),
      `w"<>'`,
    );
    assert.equal(objectLineId('  <g id="layer" data-name="Cut">'), null);
    assert.equal(objectLineId("  </g>"), null);
    assert.equal(objectLineId('<text id="x">Hi'), null);
  });

  it("moves the canvas drawn in one view to another by a transform", () => {
    assert.equal(
      movedBy({ scale: 2, x: 10, y: 20 }, { scale: 4, x: 5, y: -10 }),
      "translate(-15px, -50px) scale(2)",
    );
    assert.equal(
      movedBy({ scale: 3, x: 0, y: 0 }, { scale: 1, x: 0, y: 0 }),
      "translate(0px, 0px) scale(0.333)",
    );
  });

  it("draws the canvas anew under two fingers only once they zoomed it far", () => {
    const at = (scale: number) =>
      drawnTooFar({ scale: 2, x: 0, y: 0 }, { scale, x: 9, y: 9 });
    assert.deepEqual([2, 1.6, 3.9].map(at), [false, false, false]);
    assert.deepEqual([4.1, 1.4].map(at), [true, true]);
  });
});

describe("the pictures of the canvas of the phone, as large as they show", () => {
  it("are asked for in the size that fits the pixels that they show in", () => {
    assert.deepEqual(PHONE_PICTURE_SIZES, [256, 512, 1024, 2048]);
    assert.equal(phonePictureSize(1), 256);
    assert.equal(phonePictureSize(256), 256);
    assert.equal(phonePictureSize(300), 512);
    assert.equal(phonePictureSize(5000), 2048);
  });

  it("load nothing until the page gives each its size, those near the view alone", () => {
    const address = "/api/canvas-picture?key=abc";
    assert.equal(
      waitingPictures(
        `<image width="2" href="${address}"/><image href="data:x"/>`,
      ),
      `<image width="2" data-picture="${address}"/><image href="data:x"/>`,
    );
    const view = { width: 400, height: 800 };
    const shown = (left: number, width: number, size = 0) => ({
      address,
      box: { left, top: 10, width, height: width / 2 },
      size,
    });
    assert.deepEqual(
      picturesToLoad(
        [
          shown(10, 50),
          // Far out of view.
          shown(5000, 50),
          // As large as it has it already.
          shown(10, 50, 256),
          // Zoomed into: larger.
          shown(10, 300, 256),
          // Just beside the view: soon in it.
          shown(-250, 100),
          // Not a picture of the canvas.
          { ...shown(10, 50), address: "/api/canvas-picture?key=a&b=c" },
          { ...shown(10, 50), address: "javascript:alert(1)//" },
        ],
        view,
        3,
      ),
      [
        { address: `${address}&px=256`, size: 256, at: 0 },
        { address: `${address}&px=1024`, size: 1024, at: 3 },
        { address: `${address}&px=512`, size: 512, at: 4 },
      ],
    );
    assert.equal(
      canvasPictureAt("/api/canvas-picture?key=x-1_2", 512),
      "/api/canvas-picture?key=x-1_2&px=512",
    );
    assert.equal(canvasPictureAt('/api/canvas-picture?key=x"y', 512), null);
  });

  it("are found in the SVG of the canvas with their boxes, and those of a frame for a sketch", () => {
    const address = (key: string) => `/api/canvas-picture?key=${key}`;
    const svg = [
      `<image id="a" width="40" height="30" href="${address("a")}"/>`,
      `<image id="b" transform="translate(100 50)" width="20" height="10" href="${address("b")}"/>`,
      `<image id="c" transform="matrix(0 1 -1 0 300 0)" width="20" height="10" href="${address("c")}"/>`,
      `<image id="d" transform="translate(5)" width="10" height="10" href="${address("a")}"/>`,
      '<image id="e" width="10" height="10" href="data:image/png;base64,AA"/>',
    ].join("\n");
    assert.deepEqual(drawnPictures(svg), [
      { address: address("a"), x: 0, y: 0, width: 40, height: 30 },
      { address: address("b"), x: 100, y: 50, width: 20, height: 10 },
      { address: address("c"), x: 290, y: 0, width: 10, height: 20 },
      { address: address("a"), x: 5, y: 0, width: 10, height: 10 },
    ]);
    // One without its size takes no room.
    assert.deepEqual(drawnPictures(`<image href="${address("f")}"/>`), [
      { address: address("f"), x: 0, y: 0, width: 0, height: 0 },
    ]);
    // A frame of 200 × 100 mm on a pad of 600 pixels: three pixels to the mm.
    const frame = { x: 0, y: 0, width: 200, height: 100 };
    assert.deepEqual(
      [...sketchPictures(svg, frame, 600)],
      [
        [address("a"), 256],
        [address("b"), 256],
      ],
    );
    assert.deepEqual(
      [...sketchPictures(svg, { x: 250, y: -50, width: 100, height: 40 }, 600)],
      [],
    );
    assert.deepEqual(
      [...sketchPictures(svg, { x: 0, y: 0, width: 50, height: 50 }, 2000)],
      [[address("a"), 2048]],
    );
  });
});

describe("the server of the phone, as fast as what changes", () => {
  it("sends a change a moment after the app tells of it, not at its next look", async () => {
    const { running, pair, set } = await served({ every: 60_000, gather: 5 });
    try {
      // Told while no page listens: nothing to do.
      running.changed();
      const cookie = await pair();
      const page = await listen(running.port, cookie);
      await page.next(2);
      assert.match(page.raw(), new RegExp(`^retry: ${RETRY}\n\n`));
      const log: ChatLog = { session: null, entries: [entry("Hi")] };
      set.chat({ log, working: true, writing: "Wor" });
      running.changed();
      running.changed();
      await page.next(3);
      assert.deepEqual(page.parts[2], {
        chat: {
          entries: [{ type: "text", text: "Hi" }],
          working: true,
          chat: 0,
          start: 0,
          first: 0,
          patch: true,
        },
        writing: { at: 0, text: "Wor" },
      });
      set.chat({ log, working: true, writing: "Words" });
      running.changed();
      await page.next(4);
      assert.deepEqual(page.parts[3], { writing: { at: 3, text: "ds" } });
      // The words in the first part of a page that comes while the agent writes.
      const second = await listen(running.port, cookie);
      await second.next(1);
      assert.deepEqual((second.parts[0] as { writing: unknown }).writing, {
        at: 0,
        text: "Words",
      });
      second.close();
      // Told and closed before the moment is over: nothing is sent after.
      running.changed();
      page.close();
      await until(() => running.connected() === 0, "the page closing");
      await wait(GATHER / 5);
    } finally {
      await running.close();
    }
  });

  it("ends a look that waits as it closes", async () => {
    const { running, pair } = await served({ every: 60_000, gather: 60_000 });
    const cookie = await pair();
    const page = await listen(running.port, cookie);
    await page.next(2);
    running.changed();
    await running.close();
    await page.ended;
  });

  it("sends a change of the canvas, and not the canvas again to a phone that has it", async () => {
    const { running, pair, set } = await served({ heartbeat: 20 });
    try {
      set.document(withRects(40));
      const cookie = await pair();
      const page = await listen(running.port, cookie);
      await page.next(2);
      const canvas = (page.parts[1] as { canvas: PhoneCanvas }).canvas;
      assert.equal(typeof canvas.version, "number");
      set.document(withRects(40, (id) => (id === "rect-3" ? "Three" : id)));
      await page.next(3);
      const { canvasChange: change } = page.parts[2] as {
        canvasChange: PhoneCanvasChange;
      };
      assert.equal(change.base, canvas.version);
      assert.deepEqual(
        change.hunks.map((hunk) => hunk.lines.length),
        [1],
      );
      // The heartbeat is an event that the page hears.
      await until(() => page.raw().includes(BEAT), "a heartbeat");
      // A phone that has the canvas, by its version, listens anew: no canvas again.
      const again = await listen(
        running.port,
        cookie,
        `/api/events?canvas=${change.version}`,
      );
      await again.next(1);
      await wait(50);
      assert.equal(
        again.parts.some((part) => "canvas" in (part as object)),
        false,
      );
      // Another that changed meanwhile gets what changed first, then the newest canvas.
      set.document(withRects(41));
      const third = await listen(running.port, cookie, "/api/events?canvas=1");
      await third.next(2);
      assert.equal(
        (third.parts[1] as { canvas: PhoneCanvas }).canvas.svg.includes(
          "rect-40",
        ),
        true,
      );
      await until(
        () =>
          page.parts.some((part) => JSON.stringify(part).includes("rect-40")),
        "the change for the first page",
      );
      page.close();
      again.close();
      third.close();
    } finally {
      await running.close();
    }
  });

  /** A page of a paired phone, with the canvases that came to it, and drawings that say when they are read. */
  async function paged(more: Parameters<typeof served>[0]) {
    let looks = 0;
    const server = await served({ gather: 1, ...more }, ["changed"]);
    const cookie = await server.pair();
    const page = await listen(server.running.port, cookie);
    await page.next(2);
    return {
      ...server,
      page,
      seen: (visible: boolean) =>
        call(server.running.port, "POST", "/api/seen", {
          headers: { cookie },
          body: JSON.stringify({ visible }),
        }),
      canvases: () =>
        page.parts.filter((part) =>
          /"canvas(Change)?":/.test(JSON.stringify(part)),
        ).length,
      drawing: (count: number) => {
        const drawn = withRects(count);
        // The canvas reads the objects of the drawing, which this counts.
        return {
          ...drawn,
          get objects() {
            looks += 1;
            return drawn.objects;
          },
        };
      },
      looks: () => looks,
    };
  }

  it("makes no canvas while no page is in front, and sends it as one is again or as another page comes", async () => {
    // No heartbeat comes in the time of the test, which would bring the canvas as well.
    const { running, pair, set, page, seen, canvases, drawing, looks } =
      await paged({ heartbeat: 600_000 });
    try {
      await seen(false);
      const before = canvases();
      set.document(drawing(5));
      set.chat({
        log: { session: null, entries: [entry("The words still come")] },
        working: false,
      });
      await until(() => page.raw().includes("still come"), "the chat");
      assert.equal(canvases(), before);
      assert.equal(looks(), 0);
      // Back in front: at once.
      await seen(true);
      await until(() => canvases() === before + 1, "the canvas");
      assert.ok(looks() > 0);
      // Another page that comes brings the pages behind up to it, as both go on from one.
      await seen(false);
      set.document(drawing(7));
      const second = await listen(running.port, await pair("Android Chrome"));
      await second.next(2);
      await until(() => canvases() === before + 2, "the canvas of the others");
      second.close();
      page.close();
    } finally {
      await running.close();
    }
  });

  it("sends the canvas to a page behind with a heartbeat, should the phone never say more", async () => {
    const { running, set, page, seen, canvases, drawing } = await paged({
      heartbeat: 50,
    });
    try {
      await seen(false);
      const before = canvases();
      set.document(drawing(6));
      await until(
        () => canvases() === before + 1,
        "the canvas with a heartbeat",
      );
      page.close();
    } finally {
      await running.close();
    }
  });

  it("ends the stream of a page that takes nothing once too much waits for it", async () => {
    const { running, pair, set } = await served({ most: 2_000_000 });
    const cookie = await pair();
    // A phone asleep: its connection is there, and nothing reads from it.
    const asleep = connect(running.port, "127.0.0.1");
    try {
      asleep.pause();
      asleep.write(
        `GET /api/events HTTP/1.1\r\nHost: 127.0.0.1:${running.port}\r\nCookie: ${cookie}\r\n\r\n`,
      );
      await until(() => running.connected() === 1, "the page");
      let words = 0;
      const said = setInterval(() => {
        words += 1;
        set.chat({
          log: { session: null, entries: [entry(`${words}`.repeat(200_000))] },
          working: true,
        });
      }, 5);
      try {
        await until(() => running.connected() === 0, "the end of the stream");
      } finally {
        clearInterval(said);
      }
    } finally {
      asleep.destroy();
      await running.close();
    }
  });

  it("serves the files of the page from memory, each packed once", async () => {
    const asked: string[] = [];
    const { running, pair } = await served({
      asset: (name) => {
        asked.push(name);
        return name === "missing.js" ? null : new TextEncoder().encode(name);
      },
    });
    try {
      const cookie = await pair();
      for (let time = 0; time < 2; time += 1) {
        for (const at of ["/", "/phone.css", "/phone.js"]) {
          const answer = await call(running.port, "GET", at, {
            headers: { cookie, "accept-encoding": "gzip" },
          });
          assert.equal(answer.status, 200);
          assert.equal(answer.headers["content-encoding"], "gzip");
        }
        const page = await listen(running.port, cookie);
        await page.next(1);
        page.close();
      }
      // Each file read once, whatever the number of pages and phones.
      for (const name of [
        "phone.html",
        "phone.css",
        "phone.js",
        "model3d.js",
        "mesher.js",
      ]) {
        assert.equal(
          asked.filter((each) => each === name).length,
          1,
          `${name}: ${asked.join(", ")}`,
        );
      }
    } finally {
      await running.close();
    }
  });

  it("serves each picture of the canvas in the size asked for, the largest unasked", async () => {
    const sizes: (number | undefined)[] = [];
    const picture = `data:image/png;base64,${Buffer.from("png").toString("base64")}`;
    const document = startDocument();
    const [first, ...rest] = document.layers;
    const drawing: Document = {
      ...document,
      layers: [
        { ...(first as Document["layers"][number]), objects: ["p"] },
        ...rest,
      ],
      objects: {
        p: {
          id: "p",
          kind: "image",
          name: "p",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 10,
          height: 10,
          src: picture,
        } as DrawObject,
      },
    };
    const { running, pair, set } = await served({
      shrink: (bytes, longest) => {
        sizes.push(longest);
        return { type: "image/png", data: bytes };
      },
    });
    try {
      set.document(drawing);
      const cookie = await pair();
      const [found] = drawnPictures(phoneCanvas(drawing).svg);
      for (const at of ["&px=300", "", "&px=300", "&px=nothing"]) {
        const answer = await call(
          running.port,
          "GET",
          `${found?.address}${at}`,
          { headers: { cookie } },
        );
        assert.equal(answer.status, 200);
      }
      // Each size made once.
      assert.deepEqual(sizes, [512, 2048]);
    } finally {
      await running.close();
    }
  });
});
