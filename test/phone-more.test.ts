// The phone beyond the chat and the canvas, as docs/phone.md describes it: the note as
// the agent is done or asks, and the push of Home Assistant.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { PhoneControl } from "../src/main/phone/control.ts";
import {
  type HomeAssistant,
  homeAssistantOf,
  pushNote,
} from "../src/main/phone/notify.ts";
import { PairedPhones } from "../src/main/phone/phones.ts";
import {
  actionOf,
  MAX_ACT,
  MAX_MASK_TEXT,
  MAX_RUN_FIELDS,
  MAX_RUN_NAME,
  MAX_RUN_VALUE,
  type RunningPhone,
} from "../src/main/phone/server.ts";
import {
  cached,
  MAX_PHONE_TEMPLATES,
  phoneShortcuts,
} from "../src/main/phone/shortcuts.ts";
import { MAX_REGION_PROMPT } from "../src/main/region-job.ts";
import {
  lookSvg,
  MAX_PICKS,
  objectChipsHtml,
  pickAt,
  picksSvg,
  projectsHtml,
  shortcutFieldsHtml,
  shortcutsHtml,
  toggled,
} from "../src/renderer/phone/view.ts";
import { phoneNotifyHtml } from "../src/renderer/phone-sheet.ts";
import type { ChatEntry } from "../src/shared/chat-log.ts";
import { startDocument } from "../src/shared/document/start.ts";
import { textOf } from "../src/shared/i18n.ts";
import {
  LOOK_PIXELS,
  lookDpi,
  NOTE_LENGTH,
  phoneCanvas,
  turnNote,
} from "../src/shared/phone.ts";
import { signDocument } from "./lettering-fixtures.ts";
import {
  call,
  folder,
  listen,
  NO_EXTRAS,
  served,
  until,
} from "./phone-helpers.ts";

const text = textOf("en");

describe("the note as the agent ends its turn", () => {
  it("says that it is done, with its last message as plain words", () => {
    const entries: ChatEntry[] = [
      { type: "user", prompt: "A star", chips: [] },
      { type: "text", text: "First I **look**." },
      { type: "tool", id: "1", name: "add_shape", input: {} },
      { type: "text", text: "Here is a [star](https://x.test) in `red`.\n" },
      { type: "done", ok: true, text: "" },
    ];
    assert.deepEqual(turnNote(entries, text), {
      kind: "done",
      title: "Promptline is done",
      message: "Here is a star in red.",
    });
  });

  it("says that it asks where its last paragraph has a question mark", () => {
    const asked: ChatEntry[] = [
      { type: "user", prompt: "A star", chips: [] },
      {
        type: "text",
        text: "Done with the outline.\n\nRed or blue? I can also leave it.",
      },
      // A message written while it worked doesn't end the turn.
      { type: "user", prompt: "Hurry", chips: [], steered: true },
    ];
    // Never the customers of the user's orders, on a locked phone.
    const listed: ChatEntry[] = [
      {
        type: "user",
        prompt: "Which orders are open?",
        chips: [],
        local: true,
      },
      { type: "text", text: "**No. 1** Sign, Muster", kept: "1 open order." },
    ];
    assert.equal(turnNote(listed, text).message, "1 open order.");
    assert.equal(turnNote(asked, text).kind, "asks");
    assert.equal(turnNote(asked, text).title, "Promptline asks you");
    // Nor is an address with a question mark in it one.
    const linked: ChatEntry[] = [
      {
        type: "text",
        text: "The board is at https://shop.example/wood?mm=3&kind=birch.",
      },
    ];
    assert.equal(turnNote(linked, text).kind, "done");
    // A question before the last paragraph is no question to the user.
    const told: ChatEntry[] = [
      { type: "text", text: "Red or blue?\n\nI took red." },
    ];
    assert.equal(turnNote(told, textOf("de")).kind, "done");
    assert.equal(turnNote(told, textOf("de")).title, "Promptline ist fertig");
  });

  it("says what failed, and cuts a long message short", () => {
    assert.deepEqual(
      turnNote([{ type: "error", message: "No *server*" }], text),
      {
        kind: "failed",
        title: "Promptline couldn't go on",
        message: "No server",
      },
    );
    assert.equal(
      turnNote([{ type: "done", ok: false, text: "" }], text).message,
      text("chat.stopped"),
    );
    assert.equal(
      turnNote([{ type: "done", ok: false, text: "Out of time" }], text)
        .message,
      "Out of time",
    );
    const long = turnNote([{ type: "text", text: "word ".repeat(100) }], text);
    assert.equal(long.message.length, NOTE_LENGTH);
    assert.ok(long.message.endsWith("…"));
    // No words at all: that it is done.
    assert.equal(
      turnNote(
        [
          { type: "user", prompt: "Go", chips: [] },
          { type: "text", text: "  " },
        ],
        text,
      ).message,
      "The agent finished its turn.",
    );
  });
});

describe("the push of Home Assistant", () => {
  it("takes an address and a service of notify, and nothing else", () => {
    assert.deepEqual(
      homeAssistantOf({
        url: " http://homeassistant.local:8123/ ",
        service: "notify.mobile_app_pixel_8",
      }),
      { url: "http://homeassistant.local:8123", service: "mobile_app_pixel_8" },
    );
    assert.deepEqual(
      homeAssistantOf({ url: "https://ha.test/base/", service: "phone" }),
      { url: "https://ha.test/base", service: "phone" },
    );
    for (const wrong of [
      null,
      { url: 1, service: "phone" },
      { url: "http://ha.test" },
      { url: "not an address", service: "phone" },
      { url: "ftp://ha.test", service: "phone" },
      { url: "http://me@ha.test", service: "phone" },
      { url: "http://me:secret@ha.test", service: "phone" },
      { url: "http://ha.test/?a=1", service: "phone" },
      { url: "http://ha.test/#top", service: "phone" },
      { url: `http://ha.test/${"a".repeat(300)}`, service: "phone" },
      { url: "http://ha.test", service: "Phone 1" },
      { url: "http://ha.test", service: "" },
    ]) {
      assert.equal(homeAssistantOf(wrong), null, JSON.stringify(wrong));
    }
  });

  it("sends the note with the address of the page, and says why where it isn't taken", async () => {
    const home: HomeAssistant = { url: "http://ha.test", service: "phone" };
    const asked: { url: string; init: RequestInit }[] = [];
    const answering =
      (status: number): typeof fetch =>
      async (url, init) => {
        asked.push({ url: String(url), init: init as RequestInit });
        return new Response(null, { status });
      };
    const note = { title: "Promptline is done", message: "A star" };
    assert.equal(
      await pushNote(
        answering(200),
        home,
        "token",
        note,
        "http://192.168.1.20:47323/",
      ),
      null,
    );
    assert.equal(asked[0]?.url, "http://ha.test/api/services/notify/phone");
    assert.equal(asked[0]?.init.method, "POST");
    assert.deepEqual(asked[0]?.init.headers, {
      authorization: "Bearer token",
      "content-type": "application/json",
    });
    assert.deepEqual(JSON.parse(String(asked[0]?.init.body)), {
      ...note,
      data: {
        url: "http://192.168.1.20:47323/",
        clickAction: "http://192.168.1.20:47323/",
      },
    });
    // Without the page, the note alone; a token that is wrong, its status.
    assert.equal(
      await pushNote(answering(401), home, "wrong", note, null),
      "HTTP 401",
    );
    assert.deepEqual(JSON.parse(String(asked[1]?.init.body)), note);
    assert.equal(
      await pushNote(
        async () => {
          throw new Error("ECONNREFUSED");
        },
        home,
        "token",
        note,
        null,
      ),
      "ECONNREFUSED",
    );
    // fetch says only that it failed; the system's words are its cause, or its code alone.
    const failing = (cause: unknown) =>
      pushNote(
        async () => {
          throw new TypeError("fetch failed", { cause });
        },
        home,
        "token",
        note,
        null,
      );
    assert.equal(
      await failing(new Error("getaddrinfo ENOTFOUND ha.test")),
      "getaddrinfo ENOTFOUND ha.test",
    );
    assert.equal(
      await failing({ message: "", code: "ECONNREFUSED" }),
      "ECONNREFUSED",
    );
    assert.equal(await failing({}), "fetch failed");
    // One that takes too long is given up.
    assert.match(
      String(
        await pushNote(
          (_url, init) =>
            new Promise((_done, fail) =>
              init?.signal?.addEventListener("abort", () =>
                fail(new Error("timed out")),
              ),
            ),
          home,
          "token",
          note,
          null,
          10,
        ),
      ),
      /timed out/,
    );
  });

  it("is kept in the file of the phones, and forgotten", () => {
    const file = path.join(folder(), "phones.json");
    const phones = new PairedPhones(file);
    assert.equal(phones.notify, null);
    phones.setNotify({ url: "http://ha.test", service: "phone" });
    assert.deepEqual(new PairedPhones(file).notify, {
      url: "http://ha.test",
      service: "phone",
    });
    phones.setNotify(null);
    assert.equal(new PairedPhones(file).notify, null);
    assert.equal(JSON.parse(readFileSync(file, "utf8")).notify, undefined);
    // One that the file holds wrong is none.
    writeFileSync(
      file,
      JSON.stringify({ on: true, phones: [], notify: { url: "ftp://x" } }),
    );
    assert.equal(new PairedPhones(file).notify, null);
  });

  it("goes in the sheet of the phone, with what the last change came to", () => {
    const none = phoneNotifyHtml(
      { url: "", service: "", token: false, keychain: true },
      "en",
    );
    assert.match(none, /Push through Home Assistant/);
    assert.match(none, /name="url" type="url" value=""/);
    assert.match(none, /data-notify="test" disabled/);
    assert.match(none, /data-notify="remove" disabled/);
    assert.match(none, /name="token" type="password" placeholder=""/);
    assert.match(none, /<p class="phone-notify-said" role="status"><\/p>/);
    const set = phoneNotifyHtml(
      {
        url: "http://ha.test",
        service: "phone",
        token: true,
        keychain: true,
      },
      "de",
      { kind: "saved" },
    );
    assert.match(set, /value="http:\/\/ha.test"/);
    assert.match(set, /value="phone"/);
    assert.match(set, /placeholder="Im Schlüsselbund gespeichert"/);
    assert.doesNotMatch(set, /disabled/);
    assert.match(set, /Gespeichert\./);
    // Without a keychain, no token; what was typed stays where it was refused.
    const refused = phoneNotifyHtml(
      { url: "", service: "", token: false, keychain: false },
      "en",
      { kind: "refused", why: "address" },
      { url: "ha.test", service: "a b" },
    );
    assert.match(
      refused,
      /name="token" type="password" placeholder="" disabled/,
    );
    assert.match(refused, /value="ha.test"/);
    assert.match(refused, /class="phone-notify-said refusal"/);
    assert.match(refused, /Takes an address such as/);
    const missing = { url: "", service: "", token: false, keychain: true };
    assert.match(
      phoneNotifyHtml(missing, "en", { kind: "refused", why: "empty" }),
      /Takes a key of 1 to 400 characters/,
    );
    assert.match(
      phoneNotifyHtml(missing, "en", { kind: "refused", why: "no-keychain" }),
      /no keychain/,
    );
    assert.match(
      phoneNotifyHtml(missing, "en", { kind: "sent" }),
      /Sent: look at your phone/,
    );
    assert.match(
      phoneNotifyHtml(missing, "en", {
        kind: "failed",
        message: "<b>HTTP 401</b>",
      }),
      /didn&#39;t take it: &lt;b&gt;HTTP 401&lt;\/b&gt;<\/p>$/,
    );
  });
});

describe("whether the page of the phone is in front", () => {
  it("is so while a page listens, until it says otherwise", async () => {
    const { running, pair } = await served();
    try {
      assert.equal(running.watching(), false);
      const cookie = await pair();
      const page = await listen(running.port, cookie);
      await page.next(1);
      assert.equal(running.watching(), true);
      const seen = (body: string) =>
        call(running.port, "POST", "/api/seen", {
          headers: { cookie },
          body,
        });
      assert.equal((await seen('{"visible":false}')).status, 204);
      assert.equal(running.watching(), false);
      assert.equal((await seen('{"visible":"no"}')).status, 400);
      assert.equal((await seen("")).status, 400);
      assert.equal((await seen('{"visible":true}')).status, 204);
      assert.equal(running.watching(), true);
      page.close();
      await until(
        () => !running.watching(),
        "The server hearing of the page that closed",
      );
    } finally {
      await running.close();
    }
  });

  it("holds as the phone said it last by its own clock, however late what it said before comes", async () => {
    const { running, pair } = await served();
    try {
      const cookie = await pair();
      const page = await listen(running.port, cookie);
      await page.next(1);
      const seen = (visible: boolean, at: number) =>
        call(running.port, "POST", "/api/seen", {
          headers: { cookie },
          body: JSON.stringify({ visible, at }),
        });
      await seen(false, 1000);
      assert.equal(running.watching(), false);
      // It fell asleep as it said so, and says both as it wakes.
      await seen(true, 9000);
      await seen(false, 8000);
      assert.equal(running.watching(), true);
      // A second page of the phone goes; the first still says how it stands.
      const second = await listen(running.port, cookie);
      await second.next(1);
      await seen(false, 9500);
      second.close();
      await until(
        () => running.connected() === 1,
        "the end of the second page",
      );
      assert.equal(running.watching(), false);
      // A page opened later starts afresh, also where the clock was put back.
      page.close();
      await until(() => running.connected() === 0, "the end of the page");
      const later = await listen(running.port, cookie);
      await later.next(1);
      assert.equal(running.watching(), true);
      await seen(false, 500);
      assert.equal(running.watching(), false);
      later.close();
    } finally {
      await running.close();
    }
  });

  it("is told by the control, with the address that a push opens", async () => {
    let watching = true;
    let told = 0;
    const start = async (): Promise<RunningPhone> => ({
      port: 47323,
      securePort: null,
      connected: () => 1,
      open: () => [],
      watching: () => watching,
      drop: () => {},
      changed: () => {
        told += 1;
      },
      close: async () => {},
    });
    let addresses = ["192.168.1.20", "10.0.0.5"];
    const control = new PhoneControl(
      new PairedPhones(null),
      {} as never,
      () => {},
      () => addresses,
      start,
    );
    assert.equal(control.watching(), false);
    assert.equal(control.link(), null);
    // Told of a change while the server is off, nothing hears it.
    control.update();
    await control.set(true);
    assert.equal(control.watching(), true);
    control.update();
    assert.equal(told, 1);
    watching = false;
    assert.equal(control.watching(), false);
    assert.equal(control.link(), "http://192.168.1.20:47323/");
    addresses = [];
    assert.equal(control.link(), null);
    await control.close();
  });
});

describe("the objects that a tap on the canvas points at", () => {
  const boxes = [
    { id: "board", left: 0, top: 0, width: 300, height: 200 },
    { id: "star", left: 100, top: 50, width: 40, height: 40 },
    // A line, thin to hit.
    { id: "line", left: 200, top: 120, width: 80, height: 0 },
  ];

  it("is the smallest box around the spot, a few pixels around it count", () => {
    assert.equal(pickAt(boxes, [120, 70]), "star");
    assert.equal(pickAt(boxes, [20, 20]), "board");
    assert.equal(pickAt(boxes, [240, 128]), "line");
    assert.equal(pickAt(boxes, [240, 128], 4), "board");
    assert.equal(pickAt(boxes, [500, 500]), null);
    assert.equal(pickAt([], [0, 0]), null);
  });

  it("goes on the list once, and off it at the next tap", () => {
    assert.deepEqual(toggled([], "star"), ["star"]);
    assert.deepEqual(toggled(["star", "ring"], "star"), ["ring"]);
    const many = Array.from({ length: MAX_PICKS }, (_, at) => `o${at}`);
    assert.deepEqual(toggled(many, "new").slice(-2), ["o49", "new"]);
    assert.equal(toggled(many, "new").length, MAX_PICKS);
  });

  it("is framed in mm, and goes over the field of the chat as a chip", () => {
    assert.equal(
      picksSvg([{ id: "star", left: 110, top: 70, width: 40, height: 20 }], {
        scale: 2,
        x: 10,
        y: 20,
      }),
      '<rect class="pick" x="50" y="25" width="20" height="10"/>',
    );
    assert.equal(
      picksSvg([{ id: "a", left: 1, top: 1, width: 1, height: 1 }], {
        scale: 3,
        x: 0,
        y: 0,
      }),
      '<rect class="pick" x="0.33" y="0.33" width="0.33" height="0.33"/>',
    );
    assert.equal(
      objectChipsHtml([{ id: "s<1>", name: "Star & co" }], text),
      '<li class="photo-chip object-chip"><span class="file-name">Star &amp; co</span><button type="button" data-unpick="s&lt;1&gt;" aria-label="Remove Star &amp; co">×</button></li>',
    );
  });

  it("goes with a message of the phone", async () => {
    const pointed: string[][] = [];
    const { running, pair } = await served({
      prompt: (_prompt, _files, objects) => pointed.push([...objects]) > 0,
    });
    try {
      const cookie = await pair();
      const sent = await call(running.port, "POST", "/api/chat", {
        headers: { cookie },
        body: JSON.stringify({ prompt: "Red", objects: ["star"] }),
      });
      assert.equal(sent.status, 202);
      assert.deepEqual(pointed, [["star"]]);
    } finally {
      await running.close();
    }
  });
});

describe("the steps of the last turn on the phone", () => {
  it("are what the phone asks besides a message, and nothing else", () => {
    assert.deepEqual(actionOf({ type: "keep" }), { type: "keep" });
    assert.deepEqual(actionOf({ type: "bed-photo" }), { type: "bed-photo" });
    assert.deepEqual(actionOf({ type: "tab", id: 2, more: 1 }), {
      type: "tab",
      id: 2,
    });
    for (const id of [undefined, "2", 1.5]) {
      assert.equal(actionOf({ type: "tab", id }), null);
    }
    // The answer to a step of the test of the devices, its words no longer than a result keeps.
    const step = {
      type: "device-test",
      test: "x1-height",
      at: 3,
      answer: "fails",
      note: "It stood still",
    };
    assert.deepEqual(actionOf({ ...step, more: 1 }), step);
    assert.equal(
      (actionOf({ ...step, note: "a".repeat(900) }) as { note: string }).note
        .length,
      500,
    );
    for (const wrong of [
      { test: "../x" },
      { test: 3 },
      { at: "3" },
      { answer: "perhaps" },
      { note: null },
    ]) {
      assert.equal(actionOf({ ...step, ...wrong }), null);
    }
    const run = {
      type: "run",
      kind: "recipe",
      shortcut: "plate",
      values: { Name: "Ada" },
    };
    assert.deepEqual(actionOf({ ...run, more: 1 }), run);
    assert.deepEqual(actionOf({ ...run, kind: "template", values: {} }), {
      ...run,
      kind: "template",
      values: {},
    });
    for (const wrong of [
      { kind: "macro" },
      { shortcut: 7 },
      { shortcut: "x".repeat(MAX_RUN_NAME + 1) },
      { values: null },
      { values: ["Ada"] },
      { values: { Name: 7 } },
      { values: { ["x".repeat(MAX_RUN_NAME + 1)]: "" } },
      { values: { Name: "x".repeat(MAX_RUN_VALUE + 1) } },
      {
        values: Object.fromEntries(
          Array.from({ length: MAX_RUN_FIELDS + 1 }, (_, n) => [`f${n}`, ""]),
        ),
      },
    ]) {
      assert.equal(actionOf({ ...run, ...wrong }), null);
    }
    assert.deepEqual(
      actionOf({ type: "undo-answer", turn: "turn-a", more: 1 }),
      {
        type: "undo-answer",
        turn: "turn-a",
        all: false,
      },
    );
    assert.deepEqual(
      actionOf({ type: "undo-answer", turn: "turn-a", all: true }),
      { type: "undo-answer", turn: "turn-a", all: true },
    );
    assert.deepEqual(
      actionOf({ type: "redo-answer", turn: "turn-a", all: true }),
      {
        type: "redo-answer",
        turn: "turn-a",
      },
    );
    for (const wrong of [
      null,
      {},
      { type: "nap" },
      "keep",
      { type: "discard" },
      { type: "undo-answer" },
      { type: "redo-answer", turn: "a b" },
      { type: "undo-answer", turn: "x".repeat(101) },
    ]) {
      assert.equal(actionOf(wrong), null);
    }
  });

  it("cancel a job of pictures by its id, and nothing that is no job's", () => {
    assert.deepEqual(
      actionOf({ type: "cancel-pictures", id: "pictures-12", more: 1 }),
      { type: "cancel-pictures", id: "pictures-12" },
    );
    for (const id of [
      undefined,
      12,
      "pictures-",
      "pictures-1234567890",
      "codex-1",
      "pictures-1 ",
    ]) {
      assert.equal(actionOf({ type: "cancel-pictures", id }), null, `${id}`);
    }
  });

  it("choose the style and the background of new pictures, any style too", () => {
    assert.deepEqual(
      actionOf({ type: "picture-style", style: "woodcut", clear: true }),
      { type: "picture-style", style: "woodcut", clear: true },
    );
    assert.deepEqual(
      actionOf({ type: "picture-style", style: "", clear: false, more: 1 }),
      { type: "picture-style", style: "", clear: false },
    );
    for (const wrong of [
      { style: "neon", clear: true },
      { style: "line" },
      { style: "line", clear: "yes" },
      { clear: true },
      { style: null, clear: false },
    ]) {
      assert.equal(
        actionOf({ type: "picture-style", ...wrong }),
        null,
        JSON.stringify(wrong),
      );
    }
  });

  it("turn the style of the project on or off, take it away, or make a picture of the chat it", () => {
    const style = (body: Record<string, unknown>) =>
      actionOf({ type: "style-reference", ...body });
    assert.deepEqual(style({ remove: true }), {
      type: "style-reference",
      remove: true,
    });
    // Taking it away comes before the switch, and the switch before a picture.
    assert.deepEqual(style({ remove: true, use: true, key: "slide-1" }), {
      type: "style-reference",
      remove: true,
    });
    assert.deepEqual(style({ use: false }), {
      type: "style-reference",
      use: false,
    });
    assert.deepEqual(style({ use: true, key: "slide-1" }), {
      type: "style-reference",
      use: true,
    });
    assert.deepEqual(style({ key: "slide-1", remove: false }), {
      type: "style-reference",
      key: "slide-1",
    });
    for (const wrong of [
      {},
      { remove: "yes" },
      { use: "on" },
      { key: "../slide" },
      { key: 5 },
      { key: null },
    ]) {
      assert.equal(style(wrong), null, JSON.stringify(wrong));
    }
  });

  it("change one spot of a picture of the chat by its mask and what changes there, trimmed", () => {
    const region = {
      type: "region-edit",
      key: "slide-2",
      mask: "iVBORw0KGgo=",
      prompt: "  a red hat \n",
    };
    assert.deepEqual(actionOf({ ...region, more: 1 }), {
      type: "region-edit",
      key: "slide-2",
      mask: "iVBORw0KGgo=",
      prompt: "a red hat",
    });
    // As long as the body of an action takes, with room for the rest.
    assert.ok(MAX_MASK_TEXT < MAX_ACT);
    const longest = "A".repeat(MAX_MASK_TEXT);
    assert.equal(
      (actionOf({ ...region, mask: longest }) as { mask: string }).mask.length,
      MAX_MASK_TEXT,
    );
    assert.equal(
      (
        actionOf({
          ...region,
          prompt: "x".repeat(MAX_REGION_PROMPT),
        }) as { prompt: string }
      ).prompt.length,
      MAX_REGION_PROMPT,
    );
    for (const wrong of [
      { key: undefined },
      { key: "a/b" },
      { mask: 7 },
      { mask: "" },
      { mask: `${longest}A` },
      { mask: "not base64!" },
      { mask: "AAAA===" },
      { prompt: 3 },
      { prompt: " \n " },
      { prompt: "x".repeat(MAX_REGION_PROMPT + 1) },
    ]) {
      assert.equal(
        actionOf({ ...region, ...wrong }),
        null,
        JSON.stringify(wrong).slice(0, 60),
      );
    }
  });

  it("come with what the phone shows, and go as the user decides", async () => {
    const { running, pair, set, acted } = await served();
    try {
      const cookie = await pair();
      const page = await listen(running.port, cookie);
      await page.next(2);
      assert.deepEqual(
        (page.parts[0] as { extras: unknown }).extras,
        NO_EXTRAS,
      );
      set.extras({ ...NO_EXTRAS, turn: { turn: "turn-a", count: 2 } });
      await page.next(3);
      assert.deepEqual(page.parts[2], {
        extras: { ...NO_EXTRAS, turn: { turn: "turn-a", count: 2 } },
      });
      const act = (body: string) =>
        call(running.port, "POST", "/api/act", { headers: { cookie }, body });
      const kept = await act('{"type":"keep"}');
      assert.equal(kept.status, 200);
      assert.deepEqual(JSON.parse(kept.body.toString()), { ok: true });
      assert.deepEqual(acted, [{ type: "keep" }]);
      assert.equal((await act('{"type":"nap"}')).status, 400);
      // Before: the canvas before the turn, while there is one.
      const before = () =>
        call(running.port, "GET", "/api/before", { headers: { cookie } });
      assert.equal((await before()).status, 404);
      set.before(startDocument());
      const shown = await before();
      assert.equal(shown.status, 200);
      assert.equal(
        JSON.parse(shown.body.toString()).width,
        startDocument().artboard.width,
      );
      // The look: the picture of the window, or 503 where it draws none.
      const look = () =>
        call(running.port, "GET", "/api/look", { headers: { cookie } });
      assert.equal((await look()).status, 503);
      set.look(new Uint8Array([137, 80, 78, 71]));
      const drawn = await look();
      assert.equal(drawn.status, 200);
      assert.equal(drawn.headers["content-type"], "image/png");
      assert.equal(drawn.headers["cache-control"], "no-store");
      assert.deepEqual([...drawn.body], [137, 80, 78, 71]);
      page.close();
    } finally {
      await running.close();
    }
  });
});

describe("the look of the drawing on the phone", () => {
  it("has a density that gives its longer side the pixels of the phone, within 20 to 300 dpi", () => {
    const at = (width: number, height: number) =>
      lookDpi({
        ...startDocument(),
        artboard: { ...startDocument().artboard, width, height },
      });
    assert.equal(at(254, 100), (LOOK_PIXELS / 254) * 25.4);
    assert.equal(at(100, 254), (LOOK_PIXELS / 254) * 25.4);
    assert.equal(at(10, 10), 300);
    assert.equal(at(5000, 100), 20);
  });

  it("lies over the artboard as the picture of the window, which a new version loads anew", () => {
    const canvas = phoneCanvas(startDocument());
    const svg = lookSvg(canvas, 3);
    assert.match(
      svg,
      new RegExp(
        `^<rect class="artboard" width="${canvas.width}" height="${canvas.height}"/>`,
      ),
    );
    assert.match(svg, /<image class="look" href="\/api\/look\?v=3"/);
    assert.match(svg, /preserveAspectRatio="none"\/>$/);
  });
});

describe("the projects on the phone", () => {
  it("are the tabs of the window, the one worked on chosen, with a dot while one has changes", () => {
    assert.equal(
      projectsHtml({
        active: 2,
        list: [
          { id: 1, name: "Box <A>", dirty: false },
          { id: 2, name: "Sign", dirty: true },
        ],
      }),
      '<option value="1">Box &lt;A&gt;</option><option value="2" selected>Sign •</option>',
    );
    assert.equal(projectsHtml({ active: 1, list: [] }), "");
  });
});

describe("the recipes and templates of the phone", () => {
  it("are the recipes with their words in braces, then the templates with their fields", () => {
    const template = (id: string) => ({
      id,
      name: `Tag ${id}`,
      document: {
        ...startDocument(),
        parameters: {
          width: { name: "width", expression: "40" },
          half: { name: "half", expression: "width / 2" },
        },
      },
    });
    const shortcuts = phoneShortcuts(
      [
        {
          id: "plate",
          name: "Plate",
          prompts: ["A plate for {Name}", "{Name} again"],
        },
      ],
      Array.from({ length: MAX_PHONE_TEMPLATES + 1 }, (_, n) =>
        template(`t${n}`),
      ),
    );
    assert.equal(shortcuts.length, 1 + MAX_PHONE_TEMPLATES);
    assert.deepEqual(shortcuts[0], {
      kind: "recipe",
      id: "plate",
      name: "Plate",
      fields: [{ name: "Name", value: "" }],
    });
    assert.deepEqual(shortcuts[1], {
      kind: "template",
      id: "t0",
      name: "Tag t0",
      fields: [{ name: "width", value: "40" }],
    });
    // A name within the outline of a design is a field with the name that it has now.
    const [named] = phoneShortcuts(
      [],
      [{ id: "sign", name: "Sign", document: signDocument() }],
    );
    assert.deepEqual(named?.fields, [{ name: "Name", value: "Muster" }]);
  });

  it("are read anew where their files changed, looked for every few seconds, or at once after a change", () => {
    let clock = 0;
    let reads = 0;
    let state = "a";
    const kept = cached(
      () => {
        reads += 1;
        return reads;
      },
      3000,
      () => state,
      () => clock,
    );
    assert.equal(kept.get(), 1);
    // Nothing changed: nothing is read, however long a phone listens.
    for (clock = 0; clock < 60_000; clock += 400) {
      assert.equal(kept.get(), 1);
    }
    state = "b";
    assert.equal(kept.get(), 1);
    clock += 3000;
    assert.equal(kept.get(), 2);
    kept.clear();
    assert.equal(kept.get(), 3);
    assert.equal(
      cached(
        () => "now",
        10,
        () => "",
      ).get(),
      "now",
    );
  });

  it("are buttons under their headings, and fields with their values", () => {
    const text = textOf("en");
    assert.equal(
      shortcutsHtml(
        [
          { kind: "template", id: "t<1>", name: "Tag & co", fields: [] },
          {
            kind: "recipe",
            id: "plate",
            name: "Plate",
            fields: [{ name: "Name", value: "" }],
          },
        ],
        text,
      ),
      '<li class="group">Recipes</li><li><button type="button" data-kind="recipe" data-shortcut="plate">Plate…</button></li>' +
        '<li class="group">Templates</li><li><button type="button" data-kind="template" data-shortcut="t&lt;1&gt;">Tag &amp; co</button></li>',
    );
    assert.equal(shortcutsHtml([], text), "");
    assert.equal(
      shortcutFieldsHtml({
        kind: "template",
        id: "t",
        name: "Tag",
        fields: [{ name: 'Width "mm"', value: "40" }],
      }),
      '<label class="field"><span>Width &quot;mm&quot;</span><input data-field="Width &quot;mm&quot;" value="40" autocomplete="off" enterkeyhint="go"></label>',
    );
  });
});
