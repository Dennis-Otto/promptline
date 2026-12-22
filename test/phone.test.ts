import assert from "node:assert/strict";
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { connect } from "node:net";
import path from "node:path";
import { describe, it } from "node:test";
import { gunzipSync } from "node:zlib";
import { homeAddresses } from "../src/main/phone/addresses.ts";
import { madeCertificate } from "../src/main/phone/certificate.ts";
import { PhoneControl } from "../src/main/phone/control.ts";
import {
  COOKIE,
  cookieOf,
  hostAllowed,
  ownOrigin,
  phoneName,
  privateAddress,
  sentAsJson,
} from "../src/main/phone/guard.ts";
import {
  MAX_MISSES,
  MAX_PHONES,
  MISS_PAUSE,
  PairedPhones,
  USE_INTERVAL,
} from "../src/main/phone/phones.ts";
import {
  builtPage,
  dispositionOf,
  keptFor,
  MAX_FILES,
  MAX_OBJECTS,
  MAX_PROMPT,
  messageIdOf,
  messageOf,
  PORT_TRIES,
  pageBuild,
  photoOf,
} from "../src/main/phone/server.ts";
import { whenText } from "../src/renderer/mcp-clients-view.ts";
import {
  canvasSvg,
  fitView,
  installHint,
  jobRowHtml,
  MAX_SCALE,
  MIN_SCALE,
  pairCodeOf,
  panView,
  phoneChatHtml,
  phoneRepliesHtml,
  photosHtml,
  pickSizeText,
  pinchView,
  staleBuild,
  typedCode,
  viewBoxOf,
  zoomView,
} from "../src/renderer/phone/view.ts";
import {
  phoneSheetHtml,
  pictureType,
  qrSvg,
} from "../src/renderer/phone-sheet.ts";
import { type ChatEntry, EMPTY_CHAT } from "../src/shared/chat-log.ts";
import type { Document } from "../src/shared/document/model.ts";
import { startDocument } from "../src/shared/document/start.ts";
import { textOf } from "../src/shared/i18n.ts";
import {
  chatPictureKey,
  PAIR_TIME,
  PHONE_ENTRIES,
  type PhoneEntry,
  type PhoneStatus,
  pairAddress,
  phoneCanvas,
  phoneChat,
  photoKey,
  shrunk,
} from "../src/shared/phone.ts";
import { solidModel } from "../src/shared/solid/model.ts";

import {
  call,
  folder,
  JPEG,
  listen,
  NO_EXTRAS,
  served,
  until,
  withPhoto,
} from "./phone-helpers.ts";

const text = textOf("en");

describe("the guard of the phone", () => {
  it("lets in only addresses of this computer and of private networks", () => {
    for (const address of [
      "10.1.2.3",
      "127.0.0.1",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.178.20",
      "169.254.1.1",
      "::ffff:192.168.1.5",
      "::1",
      "fd12:3456::1",
      "fc00::1",
      "fe80::1",
    ]) {
      assert.equal(privateAddress(address), true, address);
    }
    for (const address of [
      undefined,
      "",
      "8.8.8.8",
      "172.15.0.1",
      "172.32.0.1",
      "192.169.0.1",
      "169.253.0.1",
      "300.1.1.1",
      "2001:db8::1",
      "::ffff:8.8.8.8",
    ]) {
      assert.equal(privateAddress(address), false, String(address));
    }
  });

  it("answers only a Host that is an address or localhost, at its port", () => {
    assert.equal(hostAllowed("192.168.1.2:47323", 47323), true);
    assert.equal(hostAllowed("[::1]:47323", 47323), true);
    assert.equal(hostAllowed("localhost:47323", 47323), true);
    assert.equal(hostAllowed("192.168.1.2:47324", 47323), false);
    assert.equal(hostAllowed("evil.example:47323", 47323), false);
    assert.equal(hostAllowed("192.168.1.2", 47323), false);
    assert.equal(hostAllowed(undefined, 47323), false);
  });

  it("lets only the page of this server ask for something, by its address and port", () => {
    const host = "192.168.1.20:47323";
    for (const own of [
      "http://192.168.1.20:47323",
      "HTTP://192.168.1.20:47323",
      // Safari may send none, or "null", such as after a link of the app.
      undefined,
      "null",
      "",
      "capacitor://localhost",
    ]) {
      assert.equal(ownOrigin(own, host), true, String(own));
    }
    for (const other of [
      "http://evil.example",
      "https://evil.example",
      "http://192.168.1.20:8080",
      "http://192.168.1.20",
      "http://192.168.1.20:47323.evil.example",
      "http://192.168.1.21:47323",
    ]) {
      assert.equal(ownOrigin(other, host), false, other);
    }
    assert.equal(ownOrigin("http://192.168.1.20", undefined), false);
  });

  it("knows a request that is sent as JSON, as the page sends each", () => {
    for (const json of [
      "application/json",
      "application/json; charset=utf-8",
      "APPLICATION/JSON",
    ]) {
      assert.equal(sentAsJson(json), true, json);
    }
    for (const other of [
      undefined,
      "",
      "text/plain",
      "text/plain; application/json",
      "application/jsonp",
      "application/x-www-form-urlencoded",
      "multipart/form-data; boundary=x",
    ]) {
      assert.equal(sentAsJson(other), false, String(other));
    }
  });

  it("reads a cookie by its name", () => {
    assert.equal(cookieOf(`a=1; ${COOKIE}= key `, COOKIE), "key");
    assert.equal(cookieOf("=no; other", COOKIE), undefined);
    assert.equal(cookieOf(undefined, COOKIE), undefined);
  });

  it("names a phone by its kind and its browser", () => {
    const cases: [string | undefined, string][] = [
      [
        "Mozilla/5.0 (iPad; CPU OS 17_0) Version/17.0 Safari/604.1",
        "iPad · Safari",
      ],
      [
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) CriOS/120 Safari/604.1",
        "iPhone · Chrome",
      ],
      [
        "Mozilla/5.0 (Linux; Android 14) SamsungBrowser/23.0 Chrome/115",
        "Android · Samsung Internet",
      ],
      [
        "Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537.36 Edg/120",
        "Windows · Edge",
      ],
      [
        "Mozilla/5.0 (Macintosh; Intel Mac OS X) Firefox/121.0",
        "Mac · Firefox",
      ],
      ["Mozilla/5.0 (X11; Linux x86_64)", "Linux"],
      ["Safari/604.1", "Safari"],
      ["curl/8.5", "Browser"],
      [undefined, "Browser"],
    ];
    for (const [agent, name] of cases) {
      assert.equal(phoneName(agent), name);
    }
  });
});

describe("the addresses of the home network", () => {
  it("are the private IPv4 addresses, those of a Wi-Fi first, virtual ones last", () => {
    const info = (address: string, family = "IPv4", internal = false) =>
      ({ address, family, internal }) as never;
    assert.deepEqual(
      homeAddresses({
        "vEthernet (WSL)": [info("172.20.0.1")],
        Ethernet: [info("10.0.0.5")],
        WLAN: [info("fe80::1", "IPv6"), info("192.168.1.20")],
        Again: [info("192.168.1.20")],
        lo: [info("127.0.0.1", "IPv4", true)],
        Odd: [info("127.0.0.2")],
        APIPA: [info("169.254.3.4")],
        Public: [info("8.8.8.8")],
        Gone: undefined,
      }),
      ["192.168.1.20", "10.0.0.5", "172.20.0.1"],
    );
    // Of the computer itself, whatever its networks are.
    assert.ok(Array.isArray(homeAddresses()));
  });
});

describe("the phones paired", () => {
  it("pair by the code of the QR code, once, and keep only the hash of the key", () => {
    const file = path.join(folder(), "phones.json");
    let time = Date.parse("2026-12-07T10:00:00Z");
    const phones = new PairedPhones(file, () => new Date(time));
    assert.equal(phones.on, false);
    phones.setOn(true);
    assert.equal(phones.on, true);
    // No code asked for yet: nothing pairs.
    assert.equal(phones.pair("x".repeat(24), "iPhone"), null);
    const { code, expires } = phones.code();
    assert.equal(expires, time + PAIR_TIME);
    assert.match(code, /^[A-Za-z0-9_-]{24}$/);
    // The same code while more than half of its time is left, a new one after.
    time += PAIR_TIME / 2 - 1;
    assert.equal(phones.code().code, code);
    time += 2;
    const fresh = phones.code().code;
    assert.notEqual(fresh, code);
    assert.equal(phones.pair(code, "iPhone"), null);
    assert.equal(phones.pair(`${fresh}x`, "iPhone"), null);
    assert.equal(
      phones.pair(
        `${fresh.slice(0, -1)}${fresh.endsWith("A") ? "B" : "A"}`,
        "iPhone",
      ),
      null,
    );
    const paired = phones.pair(fresh, "iPhone · Safari");
    assert.ok(paired);
    assert.equal(paired.phone.name, "iPhone · Safari");
    assert.equal(paired.phone.created, new Date(time).toISOString());
    // Once only.
    assert.equal(phones.pair(fresh, "Android"), null);
    const saved = readFileSync(file, "utf8");
    assert.equal(saved.includes(paired.key), false);
    assert.match(saved, /"hash": "[0-9a-f]{64}"/);
    assert.equal(JSON.parse(saved).on, true);
    if (process.platform !== "win32") {
      assert.equal(statSync(file).mode & 0o777, 0o600);
    }
    // The file brings them back.
    const again = new PairedPhones(file, () => new Date(time));
    assert.equal(again.on, true);
    assert.deepEqual(again.list(), [paired.phone]);
    assert.deepEqual(again.phone(paired.key)?.id, paired.phone.id);
  });

  it("pair by the six digits too, which five wrong codes end", () => {
    let time = Date.parse("2026-12-07T10:00:00Z");
    const phones = new PairedPhones(null, () => new Date(time));
    const { code, short } = phones.code();
    assert.match(short, /^\d{6}$/);
    const wrong = short === "000000" ? "000001" : "000000";
    // Four wrong codes, of either kind, leave the pairing as it is.
    for (const each of [wrong, `${code}x`, wrong, "12 34"]) {
      assert.equal(phones.pair(each, "iPhone"), null);
    }
    assert.equal(phones.code().short, short);
    // Typed with a space, as the window shows them.
    const paired = phones.pair(
      ` ${short.slice(0, 3)} ${short.slice(3)} `,
      "iPhone",
    );
    assert.ok(paired);
    assert.equal(phones.pair(short, "iPhone"), null);
    // The fifth wrong code ends the pairing: the right one pairs no more.
    const next = phones.code();
    assert.notEqual(next.code, code);
    const miss = next.short === "000000" ? "000001" : "000000";
    for (let at = 0; at < MAX_MISSES; at += 1) {
      assert.equal(phones.pair(miss, "Android"), null);
    }
    assert.equal(phones.pair(next.short, "Android"), null);
    assert.equal(phones.pair(next.code, "Android"), null);
    // A new pairing counts its misses afresh.
    const fresh = phones.code();
    assert.notEqual(fresh.code, next.code);
    for (let at = 0; at < MAX_MISSES - 1; at += 1) {
      assert.equal(
        phones.pair(miss === fresh.short ? "000002" : miss, "Android"),
        null,
      );
    }
    assert.ok(phones.pair(fresh.short, "Android"));
    // Between the two, a moment without a code, so that a new one is no new chance.
    assert.equal(phones.paused, true);
    time += MISS_PAUSE - 1;
    assert.equal(phones.paused, true);
    time += 1;
    assert.equal(phones.paused, false);
    // A code that ran out pairs nothing, right or wrong.
    const late = phones.code();
    time += PAIR_TIME;
    assert.equal(phones.pair(late.short, "Android"), null);
  });

  it("note when a phone was last used, at most once a minute", () => {
    const where = folder();
    const file = path.join(where, "phones.json");
    let time = Date.parse("2026-12-07T10:00:00Z");
    const phones = new PairedPhones(file, () => new Date(time));
    const paired = phones.pair(phones.code().code, "Android") as {
      key: string;
      phone: { id: string };
    };
    assert.equal(phones.phone("not a key"), undefined);
    assert.equal(
      phones.phone(paired.key)?.lastUsed,
      new Date(time).toISOString(),
    );
    const first = phones.phone(paired.key)?.lastUsed;
    time += USE_INTERVAL - 1;
    assert.equal(phones.phone(paired.key)?.lastUsed, first);
    time += 1;
    assert.equal(
      phones.phone(paired.key)?.lastUsed,
      new Date(time).toISOString(),
    );
    // A file that can't be written keeps the phones in memory.
    rmSync(where, { recursive: true, force: true });
    time += USE_INTERVAL;
    assert.equal(
      phones.phone(paired.key)?.lastUsed,
      new Date(time).toISOString(),
    );
  });

  it("keep the ten used last: the one longest unused makes room, not the one paired first", () => {
    let time = Date.parse("2026-12-07T10:00:00Z");
    const phones = new PairedPhones(null, () => new Date(time));
    const pair = (name: string) => {
      time += 1000;
      const paired = phones.pair(phones.code().code, name);
      assert.ok(paired);
      return paired;
    };
    const mine = pair("Mine");
    for (let at = 1; at < MAX_PHONES; at += 1) {
      pair(`Phone ${at}`);
    }
    // The phone paired first is the one in use.
    time += USE_INTERVAL;
    assert.ok(phones.phone(mine.key));
    const eleventh = pair("Phone 10");
    assert.equal(eleventh.gone.length, 1);
    assert.ok(phones.phone(mine.key));
    const names = phones.list().map((phone) => phone.name);
    assert.equal(names.length, MAX_PHONES);
    assert.equal(names.includes("Phone 1"), false);
    assert.equal(names[0], "Mine");
    // A page that only listens asks for nothing: open, it stays, however long ago it began.
    const [, second, third] = phones.list();
    assert.ok(second && third);
    const twelfth = phones.pair(phones.code().code, "Phone 11", [second.id]);
    assert.deepEqual(twelfth?.gone, [third.id]);
    // As it closes, it was used until then.
    time += USE_INTERVAL;
    phones.used(second.id);
    phones.used("another");
    assert.equal(
      phones.list().find((phone) => phone.id === second.id)?.lastUsed,
      new Date(time).toISOString(),
    );
    assert.equal(pair("Phone 12").gone.includes(second.id), false);
  });

  it("stay as they were where the file can't be written whole", () => {
    const where = folder();
    const file = path.join(where, "phones.json");
    let time = Date.parse("2026-12-07T10:00:00Z");
    const phones = new PairedPhones(file, () => new Date(time));
    phones.setOn(true);
    const paired = phones.pair(phones.code().code, "iPhone");
    assert.ok(paired);
    const before = readFileSync(file, "utf8");
    // Nothing can be written beside the file, as on a full disk: it keeps what it has.
    mkdirSync(`${file}.part`);
    time += USE_INTERVAL;
    assert.ok(phones.phone(paired.key));
    assert.equal(readFileSync(file, "utf8"), before);
    assert.ok(new PairedPhones(file).phone(paired.key));
  });

  it("keep the newest ten, and take a phone off the list", () => {
    const phones = new PairedPhones(null);
    const ids: string[] = [];
    for (let at = 0; at <= MAX_PHONES; at += 1) {
      ids.push(
        (
          phones.pair(phones.code().code, `Phone ${at}`) as {
            phone: { id: string };
          }
        ).phone.id,
      );
    }
    const listed = phones.list();
    assert.equal(listed.length, MAX_PHONES);
    assert.equal(listed[0]?.name, "Phone 1");
    assert.equal(phones.remove(ids[0] as string), false);
    assert.equal(phones.remove(ids[1] as string), true);
    assert.equal(phones.list().length, MAX_PHONES - 1);
    // In memory only: no file.
    phones.setOn(true);
    assert.equal(phones.on, true);
  });

  it("read a file that is missing, broken or odd as off and none", () => {
    const where = folder();
    assert.equal(new PairedPhones(path.join(where, "none.json")).on, false);
    const broken = path.join(where, "broken.json");
    writeFileSync(broken, "{");
    assert.deepEqual(new PairedPhones(broken).list(), []);
    // Put aside, not written over: it may hold phones that someone can still save.
    assert.deepEqual(
      readdirSync(where).filter((name) =>
        name.startsWith("broken.json.broken-"),
      ).length,
      1,
    );
    const empty = path.join(where, "null.json");
    writeFileSync(empty, "null");
    assert.equal(new PairedPhones(empty).on, false);
    const odd = path.join(where, "odd.json");
    const good = {
      id: "a",
      name: "iPhone",
      created: "2026-12-07T10:00:00.000Z",
      hash: "0".repeat(64),
    };
    writeFileSync(
      odd,
      JSON.stringify({
        on: "yes",
        phones: [
          null,
          good,
          { ...good, id: 5 },
          { ...good, name: 5 },
          { ...good, created: 5 },
          { ...good, hash: 5 },
          { ...good, hash: "x" },
          { ...good, lastUsed: 5 },
          { ...good, id: "b", lastUsed: "2026-12-07T11:00:00.000Z" },
        ],
      }),
    );
    const read = new PairedPhones(odd);
    assert.equal(read.on, false);
    assert.deepEqual(
      read.list().map((phone) => phone.id),
      ["a", "b"],
    );
    writeFileSync(odd, JSON.stringify({ on: true, phones: "none" }));
    assert.equal(new PairedPhones(odd).on, true);
    assert.deepEqual(new PairedPhones(odd).list(), []);
  });

  it("forget the code when the phone is turned off", () => {
    const phones = new PairedPhones(null);
    const { code } = phones.code();
    phones.setOn(false);
    assert.equal(phones.pair(code, "iPhone"), null);
  });
});

describe("what the phone sees", () => {
  it("is the drawing as an SVG in mm, with the photo of the bed by its key", () => {
    const document = startDocument();
    const canvas = phoneCanvas(document);
    assert.equal(canvas.width, document.artboard.width);
    assert.equal(canvas.height, document.artboard.height);
    assert.equal(canvas.svg.includes("<svg"), false);
    assert.equal(canvas.photo, null);
    const photographed = phoneCanvas(withPhoto(document));
    assert.deepEqual(photographed.photo, {
      key: photoKey(JPEG, "2026-12-07T10:00:00.000Z"),
      x: 1,
      y: 2,
      width: 300,
      height: 200,
    });
    // As the toggle Photo/Scan of the window shows it, whatever the drawing said once.
    assert.equal(phoneCanvas(withPhoto(document), false).photo, null);
    assert.notEqual(phoneCanvas(withPhoto(document, false)).photo, null);
    assert.notEqual(photoKey(JPEG, "a"), photoKey(JPEG, "b"));
    assert.notEqual(photoKey(JPEG, "a"), photoKey(`${JPEG}AAAA`, "a"));
  });

  it("is the newest of the chat, each picture by its key, without its data", () => {
    const entries: ChatEntry[] = [
      ...Array.from({ length: PHONE_ENTRIES }, (_, at) => ({
        type: "text" as const,
        text: `${at}`,
      })),
      { type: "picture", src: JPEG },
    ];
    const chat = phoneChat({ session: null, entries }, true);
    assert.equal(chat.working, true);
    assert.equal("waiting" in chat, false);
    // The messages written meanwhile go with it until the agent reads them.
    const waiting = [{ prompt: "Rounder", chips: [{ name: "Star" }] }];
    assert.deepEqual(
      phoneChat({ session: null, entries }, true, waiting).waiting,
      waiting,
    );
    assert.equal(chat.entries.length, PHONE_ENTRIES);
    // A file that the chat offers goes by the link that the server gives it, never by
    // its path; without a server it has none.
    const offered: ChatEntry[] = [
      { type: "download", file: "/guides/Box.pdf", name: "Box.pdf", size: 12 },
    ];
    // With when it was made, where the chat knows it.
    assert.deepEqual(
      phoneChat(
        {
          session: null,
          entries: [
            {
              type: "download",
              file: "/guides/Box.pdf",
              name: "Box.pdf",
              size: 12,
              made: 7,
            },
          ],
        },
        false,
      ).entries[0],
      { type: "download", name: "Box.pdf", size: 12, link: "", made: 7 },
    );
    assert.deepEqual(
      phoneChat(
        { session: null, entries: offered },
        false,
        [],
        (file, name) => `/file/${file.length}/${name}`,
      ).entries,
      [
        {
          type: "download",
          name: "Box.pdf",
          size: 12,
          link: "/file/15/Box.pdf",
        },
      ],
    );
    assert.deepEqual(
      phoneChat({ session: null, entries: offered }, false).entries[0],
      { type: "download", name: "Box.pdf", size: 12, link: "" },
    );
    assert.deepEqual(chat.entries[0], { type: "text", text: "1" });
    assert.deepEqual(chat.entries.at(-1), {
      type: "picture",
      key: chatPictureKey(JPEG),
    });
  });

  it("pairs by an address with the code in its fragment", () => {
    assert.equal(
      pairAddress("192.168.1.20", 47323, "abc"),
      "http://192.168.1.20:47323/#abc",
    );
  });
});

describe("a message of the phone", () => {
  it("takes a prompt and photos, their names made safe", () => {
    const data = Buffer.from("photo").toString("base64");
    assert.deepEqual(
      messageOf({ prompt: "  Make it round ", files: undefined }),
      {
        prompt: "Make it round",
        files: [],
        objects: [],
      },
    );
    // The objects that it points at, each once.
    assert.deepEqual(
      messageOf({ prompt: "Red", objects: ["star", "ring", "star"] })?.objects,
      ["star", "ring"],
    );
    const message = messageOf({
      prompt: "",
      files: [
        { name: "C:\\Users\\me\\IMG<1>.jpg", data },
        { name: "", data },
        { name: "a/b/\u0001x?.png", data },
      ],
    });
    assert.deepEqual(
      message?.files.map((file) => file.name),
      ["IMG_1_.jpg", "photo.jpg", "_x_.png"],
    );
    assert.equal(
      Buffer.from(message?.files[0]?.data as Uint8Array).toString(),
      "photo",
    );
  });

  it("takes a sketch drawn on the phone with the part of the artboard that it lies over", () => {
    const data = Buffer.from("sketch").toString("base64");
    const frame = { x: 0, y: 0, width: 300, height: 200 };
    const message = messageOf({
      prompt: "A lid like this",
      files: [
        { name: "Skizze.png", data, sketch: { frame } },
        { name: "Skizze.png", data, sketch: { frame: null } },
        { name: "photo.jpg", data },
      ],
    });
    assert.deepEqual(
      message?.files.map((file) => file.sketch),
      [{ frame }, { frame: null }, undefined],
    );
    assert.ok(!("sketch" in (message?.files[2] ?? {})));
  });

  it("refuses what is no message", () => {
    const data = "AAAA";
    for (const raw of [
      null,
      {},
      { prompt: 5 },
      { prompt: "x".repeat(MAX_PROMPT + 1) },
      { prompt: "x", files: "no" },
      {
        prompt: "x",
        files: Array.from({ length: MAX_FILES + 1 }, () => ({
          name: "a",
          data,
        })),
      },
      { prompt: "x", files: [null] },
      { prompt: "x", files: [{ name: 5, data }] },
      { prompt: "x", files: [{ name: "a", data: 5 }] },
      { prompt: "x", files: [{ name: "a", data: "not base64!" }] },
      { prompt: "x", files: [{ name: "a", data, sketch: { frame: 5 } }] },
      { prompt: "   ", files: [] },
      { prompt: "x", objects: "star" },
      { prompt: "x", objects: [5] },
      { prompt: "x", objects: [""] },
      { prompt: "x", objects: ["x".repeat(101)] },
      {
        prompt: "x",
        objects: Array.from({ length: MAX_OBJECTS + 1 }, (_, at) => `o${at}`),
      },
    ]) {
      assert.equal(messageOf(raw), null, JSON.stringify(raw)?.slice(0, 60));
    }
  });

  it("knows a message again by the id that the page gives it", () => {
    assert.equal(messageIdOf({ prompt: "x", id: "0f1e2d3c" }), "0f1e2d3c");
    for (const raw of [
      null,
      {},
      { id: 5 },
      { id: "short" },
      { id: "a b c d e" },
    ]) {
      assert.equal(messageIdOf(raw), null);
    }
  });

  it("finds the photo of the bed by its key", () => {
    const document = withPhoto(startDocument());
    const key = phoneCanvas(document).photo?.key as string;
    assert.deepEqual(photoOf(document, key), {
      type: "image/jpeg",
      data: new Uint8Array([255, 216, 255, 217]),
    });
    assert.equal(photoOf(document, "other"), null);
    assert.equal(photoOf(startDocument(), key), null);
    const odd = {
      ...document,
      bed: {
        ...document.bed,
        photo: { ...document.bed?.photo, src: "data:image/gif;base64,AAAA" },
      },
    } as Document;
    assert.equal(
      photoOf(
        odd,
        photoKey("data:image/gif;base64,AAAA", "2026-12-07T10:00:00.000Z"),
      ),
      null,
    );
  });
});

describe("the page that the phone keeps", () => {
  const files: Record<string, string> = {
    "phone.html":
      '<meta charset="utf-8" /><link rel="stylesheet" href="/phone.css" /><script type="module" src="/phone.js"></script>',
    "phone.js": "run();",
    "phone.css": "p {}",
  };
  const asset = (name: string) =>
    name in files ? new TextEncoder().encode(files[name]) : null;

  it("has a build of its page, its script and its style", () => {
    const build = pageBuild(asset);
    assert.match(build, /^[0-9a-f]{12}$/);
    assert.equal(pageBuild(asset), build);
    assert.notEqual(
      pageBuild((name) =>
        name === "phone.js" ? new TextEncoder().encode("ran();") : asset(name),
      ),
      build,
    );
    // A file that is missing counts as empty.
    assert.match(
      pageBuild(() => null),
      /^[0-9a-f]{12}$/,
    );
    assert.equal(
      builtPage(files["phone.html"] as string, "abc"),
      '<meta charset="utf-8" /><meta name="promptline-build" content="abc" /><link rel="stylesheet" href="/phone.css?v=abc" /><script type="module" src="/phone.js?v=abc"></script>',
    );
  });

  it("is kept a year, its script and its style by their build, and nothing else", () => {
    assert.equal(
      keptFor("phone.html", null, "abc"),
      "private, max-age=31536000",
    );
    assert.equal(
      keptFor("phone.js", "abc", "abc"),
      "private, max-age=31536000, immutable",
    );
    assert.equal(keptFor("phone.css", "old", "abc"), "no-cache");
    assert.equal(keptFor("phone.js", null, "abc"), "no-cache");
    assert.equal(keptFor("icon.svg", null, "abc"), "no-cache");
  });

  it("comes from the server with its build, which the first message says too", async () => {
    const { running, pair } = await served({ asset });
    try {
      const build = pageBuild(asset);
      const page = await call(running.port, "GET", "/");
      assert.equal(page.headers["cache-control"], "private, max-age=31536000");
      assert.match(
        page.body.toString(),
        new RegExp(`src="/phone.js\\?v=${build}"`),
      );
      const script = await call(running.port, "GET", `/phone.js?v=${build}`);
      assert.equal(
        script.headers["cache-control"],
        "private, max-age=31536000, immutable",
      );
      assert.equal(script.body.toString(), "run();");
      assert.equal(
        (await call(running.port, "GET", "/phone.css")).headers[
          "cache-control"
        ],
        "no-cache",
      );
      const cookie = await pair();
      const stream = await listen(running.port, cookie);
      await stream.next(1);
      assert.equal((stream.parts[0] as { build: string }).build, build);
      stream.close();
    } finally {
      await running.close();
    }
  });
});

describe("the server of the phone", () => {
  it("serves the page, packed where the browser takes it", async () => {
    const { running } = await served();
    try {
      const page = await call(running.port, "GET", "/");
      assert.equal(page.status, 200);
      assert.equal(page.headers["content-type"], "text/html; charset=utf-8");
      assert.match(
        String(page.headers["content-security-policy"]),
        /script-src 'self'/,
      );
      assert.equal(page.body.toString(), "<!-- phone.html -->");
      const packed = await call(running.port, "GET", "/phone.css", {
        headers: { "accept-encoding": "gzip, deflate, br" },
      });
      assert.equal(packed.headers["content-encoding"], "gzip");
      assert.equal(gunzipSync(packed.body).toString(), "<!-- phone.css -->");
      assert.equal((await call(running.port, "GET", "/phone.js")).status, 404);
      // What puts it on the home screen: the manifest packed, a PNG as it is.
      const manifest = await call(
        running.port,
        "GET",
        "/manifest.webmanifest",
        {
          headers: { "accept-encoding": "gzip" },
        },
      );
      assert.equal(
        manifest.headers["content-type"],
        "application/manifest+json; charset=utf-8",
      );
      assert.equal(manifest.headers["content-encoding"], "gzip");
      const icon = await call(running.port, "GET", "/apple-touch-icon.png", {
        headers: { "accept-encoding": "gzip" },
      });
      assert.equal(icon.headers["content-type"], "image/png");
      assert.equal(icon.headers["content-encoding"], undefined);
      assert.equal(icon.body.toString(), "<!-- icon-180.png -->");
      assert.equal(
        (await call(running.port, "GET", "/icon.svg")).headers["content-type"],
        "image/svg+xml; charset=utf-8",
      );
    } finally {
      await running.close();
    }
  });

  it("gives the design as a 3D model, packed where the browser takes it", async () => {
    const { running, pair } = await served();
    try {
      assert.equal((await call(running.port, "GET", "/api/model")).status, 401);
      const cookie = await pair();
      const plain = await call(running.port, "GET", "/api/model", {
        headers: { cookie },
      });
      assert.equal(plain.status, 200);
      assert.equal(plain.headers["content-type"], "application/json");
      assert.equal(plain.headers["cache-control"], "no-store");
      assert.equal(plain.headers["content-encoding"], undefined);
      const model = JSON.parse(plain.body.toString()) as {
        parts: unknown[];
        assembled: boolean;
      };
      assert.deepEqual(model.parts, []);
      assert.equal(model.assembled, false);
      const packed = await call(running.port, "GET", "/api/model", {
        headers: { cookie, "accept-encoding": "gzip, deflate, br" },
      });
      assert.equal(packed.headers["content-encoding"], "gzip");
      assert.deepEqual(
        JSON.parse(gunzipSync(packed.body).toString()),
        JSON.parse(plain.body.toString()),
      );
      // The 3D view's own script, which the page loads only when it opens, and its
      // worker, which makes the meshes of the parts off the page.
      assert.equal(
        (await call(running.port, "GET", "/model3d.js")).body.toString(),
        "<!-- model3d.js -->",
      );
      const worker = await call(running.port, "GET", "/mesher.js?v=1");
      assert.equal(worker.body.toString(), "<!-- mesher.js -->");
      assert.equal(
        worker.headers["content-type"],
        "text/javascript; charset=utf-8",
      );
    } finally {
      await running.close();
    }
  });

  it("answers only a Host that is an address, and a phone only once it is paired", async () => {
    const { running, phones, asked } = await served();
    try {
      const elsewhere = await call(running.port, "GET", "/", {
        headers: { host: `evil.example:${running.port}` },
      });
      assert.equal(elsewhere.status, 403);
      assert.deepEqual(JSON.parse(elsewhere.body.toString()), {
        error: "network",
      });
      assert.equal((await call(running.port, "GET", "/api/hello")).status, 401);
      assert.equal(
        (
          await call(running.port, "GET", "/api/hello", {
            headers: { cookie: `${COOKIE}=wrong` },
          })
        ).status,
        401,
      );
      // A wrong code, none, a body that is no JSON, and one too large.
      phones.code();
      for (const [body, status] of [
        [JSON.stringify({ code: "wrong" }), 403],
        ["", 403],
        ["{", 400],
        [JSON.stringify({ code: "x".repeat(5000) }), 413],
      ] as const) {
        assert.equal(
          (await call(running.port, "POST", "/api/pair", { body })).status,
          status,
          body.slice(0, 20),
        );
      }
      const answer = await call(running.port, "POST", "/api/pair", {
        body: JSON.stringify({ code: phones.code().code }),
      });
      assert.equal(answer.status, 200);
      assert.deepEqual(JSON.parse(answer.body.toString()), { name: "Browser" });
      assert.deepEqual(asked, ["changed"]);
      const cookie = String(answer.headers["set-cookie"]).split(
        ";",
      )[0] as string;
      assert.equal(
        (await call(running.port, "GET", "/api/hello", { headers: { cookie } }))
          .status,
        204,
      );
      assert.equal(
        (
          await call(running.port, "GET", "/api/nothing", {
            headers: { cookie },
          })
        ).status,
        404,
      );
      assert.equal(phones.list()[0]?.name, "Browser");
    } finally {
      await running.close();
    }
  });

  it("follows the toggle Photo/Scan of the window, the drawing the same", async () => {
    let shown = false;
    const { running, pair, set } = await served({ photoShown: () => shown });
    try {
      set.document(withPhoto(startDocument()));
      const cookie = await pair();
      const page = await listen(running.port, cookie);
      await page.next(2);
      const first = page.parts[1] as { canvas: { photo: unknown } };
      assert.equal(first.canvas.photo, null);
      shown = true;
      await page.next(3);
      // The drawing the same, the photo comes without it, as a change of the canvas.
      const second = page.parts[2] as {
        canvasChange: { canvas: { photo: unknown }; hunks: unknown[] };
      };
      assert.deepEqual(Object.keys(page.parts[2] as object), ["canvasChange"]);
      assert.notEqual(second.canvasChange.canvas.photo, null);
      assert.deepEqual(second.canvasChange.hunks, []);
      page.close();
    } finally {
      await running.close();
    }
  });

  it("sends the chat first, then the canvas, then each part as it changes", async () => {
    const { running, pair, set, asked } = await served();
    try {
      const cookie = await pair();
      const page = await listen(running.port, cookie);
      await page.next(2);
      const first = page.parts[0] as {
        locale: string;
        chat: unknown;
        writing: unknown;
      };
      assert.deepEqual(Object.keys(first), [
        "build",
        "locale",
        "chat",
        "writing",
        "extras",
      ]);
      assert.equal(first.locale, "en");
      // None is written: a phone that slept drops the half answer that it still has.
      assert.equal(first.writing, null);
      assert.deepEqual(first.chat, {
        entries: [],
        working: false,
        chat: 0,
        start: 0,
        first: 0,
      });
      const canvas = page.parts[1] as { canvas: { svg: string } };
      assert.deepEqual(Object.keys(canvas), ["canvas"]);
      assert.ok(canvas.canvas.svg.length > 0);
      assert.equal(running.connected(), 1);
      set.chat({
        log: { session: null, entries: [{ type: "text", text: "Hi" }] },
        working: true,
      });
      await page.next(3);
      // What is new of the same chat, after what the phone has.
      assert.deepEqual(page.parts[2], {
        chat: {
          entries: [{ type: "text", text: "Hi" }],
          working: true,
          chat: 0,
          start: 0,
          first: 0,
          patch: true,
        },
      });
      // A message written meanwhile shows at once, before the agent reads it; the
      // chat of another tab comes with its own number.
      set.chat({
        log: { session: null, entries: [{ type: "text", text: "Hi" }] },
        working: true,
        waiting: [{ prompt: "Rounder", chips: [] }],
        epoch: 3,
      });
      await page.next(4);
      assert.deepEqual(page.parts[3], {
        chat: {
          entries: [{ type: "text", text: "Hi" }],
          working: true,
          waiting: [{ prompt: "Rounder", chips: [] }],
          chat: 3,
          start: 0,
          first: 0,
        },
      });
      set.locale("de");
      await page.next(5);
      assert.deepEqual(page.parts[4], { locale: "de" });
      // A change of the drawing: the lines that changed, not the whole canvas again.
      set.document(withPhoto(startDocument()));
      await page.next(6);
      assert.deepEqual(Object.keys(page.parts[5] as object), ["canvasChange"]);
      // Nothing changes: now and then a line that says the server is still there. It
      // comes after a few quiet ticks, later on a busy machine, so the test waits for it.
      await until(
        () => page.raw().includes(": still here"),
        "The line that says the server is still there",
      );
      // A second page of the same phone, then both close.
      const second = await listen(running.port, cookie);
      await second.next(1);
      assert.equal(running.connected(), 2);
      page.close();
      second.close();
      await until(
        () => running.connected() === 0,
        "The server hearing of both pages that closed",
      );
      assert.ok(asked.filter((each) => each === "changed").length >= 5);
    } finally {
      await running.close();
    }
  });

  it("gives a file that the chat offers by its link, which holds without the cookie", async () => {
    const { running, pair, set } = await served({}, ["changed"]);
    try {
      const cookie = await pair();
      set.chat({
        log: {
          session: null,
          entries: [
            {
              type: "download",
              file: "/guides/Box guide.pdf",
              name: "Box guide.pdf",
              size: 12,
            },
            {
              type: "download",
              file: "/guides/plan.svg",
              name: "Plan „1“.svg",
              size: 3,
            },
            {
              type: "download",
              file: "/elsewhere/gone.pdf",
              name: "Gone.pdf",
              size: 3,
            },
          ],
        },
        working: false,
      });
      const page = await listen(running.port, cookie);
      await page.next(1);
      const [guide, plan, gone] = (
        page.parts[0] as { chat: { entries: { link: string }[] } }
      ).chat.entries.map((entry) => entry.link) as [string, string, string];
      page.close();
      assert.match(
        guide,
        /^\/file\/[0-9a-f]{24}\/[\w-]{32}\/Box%20guide\.pdf$/,
      );
      assert.equal(guide.includes("guides"), false);
      // A PDF shows, as a browser of its own opens it, which has no cookie of the page.
      const shown = await call(running.port, "GET", guide);
      assert.equal(shown.status, 200);
      assert.equal(shown.headers["content-type"], "application/pdf");
      assert.equal(
        shown.headers["content-disposition"],
        `inline; filename="Box guide.pdf"; filename*=UTF-8''Box%20guide.pdf`,
      );
      assert.equal(shown.headers["cache-control"], "private, no-store");
      assert.equal(shown.body.toString(), "%PDF-1.7 /guides/Box guide.pdf");
      // Download saves it; any other file is always saved, never shown.
      assert.match(
        String(
          (await call(running.port, "GET", `${guide}?save=1`)).headers[
            "content-disposition"
          ],
        ),
        /^attachment; /,
      );
      const other = await call(running.port, "GET", plan);
      assert.equal(other.headers["content-type"], "application/octet-stream");
      assert.equal(
        other.headers["content-disposition"],
        `attachment; filename="Plan _1_.svg"; filename*=UTF-8''Plan%20%E2%80%9E1%E2%80%9C.svg`,
      );
      // A file that is gone, a token of another run, a link of nothing: none.
      assert.equal((await call(running.port, "GET", gone)).status, 404);
      const forged = guide.replace(/\/[\w-]{32}\//, `/${"A".repeat(32)}/`);
      assert.equal((await call(running.port, "GET", forged)).status, 404);
      assert.equal((await call(running.port, "GET", "/file/abc")).status, 404);
      // One that the chat offers no more.
      set.chat({ log: EMPTY_CHAT, working: false });
      assert.equal((await call(running.port, "GET", guide)).status, 404);
    } finally {
      await running.close();
    }
  });

  it("names a file as old and new browsers read it", () => {
    assert.equal(
      dispositionOf("it's (1)*.pdf", true),
      `inline; filename="it's (1)*.pdf"; filename*=UTF-8''it%27s%20%281%29%2A.pdf`,
    );
    assert.equal(
      dispositionOf('a"b\\c.pdf', false),
      `attachment; filename="a_b_c.pdf"; filename*=UTF-8''a%22b%5Cc.pdf`,
    );
  });

  it("gives the photo of the bed, and takes a message, a stop, an undo and a redo", async () => {
    const { running, pair, set, asked, prompts } = await served({}, [
      "changed",
    ]);
    try {
      const cookie = await pair();
      const document = withPhoto(startDocument());
      set.document(document);
      const key = phoneCanvas(document).photo?.key as string;
      const photo = await call(running.port, "GET", `/api/photo?key=${key}`, {
        headers: { cookie },
      });
      assert.equal(photo.status, 200);
      assert.equal(photo.headers["content-type"], "image/jpeg");
      assert.deepEqual([...photo.body], [255, 216, 255, 217]);
      assert.equal(
        (await call(running.port, "GET", "/api/photo", { headers: { cookie } }))
          .status,
        404,
      );
      const sent = await call(running.port, "POST", "/api/chat", {
        headers: { cookie },
        body: JSON.stringify({
          prompt: "A star",
          files: [{ name: "a.jpg", data: "AAAA" }],
        }),
      });
      assert.equal(sent.status, 202);
      assert.deepEqual(prompts, [{ prompt: "A star", files: 1 }]);
      // A message sent again, as its answer got lost, goes to the agent once.
      const say = (prompt: string, id: string) =>
        call(running.port, "POST", "/api/chat", {
          headers: { cookie },
          body: JSON.stringify({ prompt, id }),
        });
      assert.equal((await say("A ring", "0123456789")).status, 202);
      assert.equal((await say("A ring", "0123456789")).status, 202);
      assert.equal(
        prompts.filter(({ prompt }) => prompt === "A ring").length,
        1,
      );
      // The server knows the newest hundred again, not every message for ever.
      for (let at = 0; at < 100; at += 1) {
        await say("More", `message-${at}`);
      }
      await say("A ring", "0123456789");
      assert.equal(
        prompts.filter(({ prompt }) => prompt === "A ring").length,
        2,
      );
      prompts.length = 0;
      assert.equal(
        (
          await call(running.port, "POST", "/api/chat", {
            headers: { cookie },
            body: "{}",
          })
        ).status,
        400,
      );
      for (const act of ["stop", "undo", "redo"]) {
        assert.equal(
          (
            await call(running.port, "POST", `/api/${act}`, {
              headers: { cookie },
            })
          ).status,
          204,
        );
      }
      assert.deepEqual(asked, ["stop", "undo", "redo"]);
    } finally {
      await running.close();
    }
  });

  it("measures the objects that a paired phone points at as the window does", async () => {
    const { running, pair, set } = await served();
    try {
      const rect = (id: string, x: number, group?: string) => ({
        id,
        kind: "rect" as const,
        name: id,
        transform: [1, 0, 0, 1, x, 5] as const,
        style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
        process: null,
        width: 30,
        height: 20,
        cornerRadius: 0,
        ...(group ? { group } : {}),
      });
      const start = startDocument();
      const objects = {
        one: rect("one", 10),
        two: rect("two", 50, "pair"),
        three: rect("three", 70, "pair"),
      };
      set.document({
        ...start,
        objects,
        groups: { pair: { id: "pair", name: "Pair" } },
        layers: [
          {
            ...(start.layers[0] as (typeof start.layers)[number]),
            objects: Object.keys(objects),
          },
        ],
      } as Document);
      const size = (ids: string[], cookie?: string) =>
        call(
          running.port,
          "GET",
          `/api/size?${ids.map((id) => `id=${encodeURIComponent(id)}`).join("&")}`,
          { headers: cookie ? { cookie } : {} },
        );
      assert.equal((await size(["one"])).status, 401);
      const cookie = await pair();
      const read = async (ids: string[]) =>
        JSON.parse((await size(ids, cookie)).body.toString());
      assert.deepEqual(await read(["one"]), { width: 30, height: 20 });
      // Two parts say how far apart they are, a group as one part, by its own id too.
      assert.deepEqual(await read(["one", "two", "three"]), {
        width: 90,
        height: 20,
        gap: 10,
      });
      assert.deepEqual(await read(["one", "pair"]), {
        width: 90,
        height: 20,
        gap: 10,
      });
      assert.deepEqual(await read(["two", "three"]), {
        width: 50,
        height: 20,
      });
      set.document({
        ...start,
        objects: { one: rect("one", 10), two: rect("two", 30) },
      } as Document);
      assert.deepEqual(await read(["one", "two"]), {
        width: 50,
        height: 20,
        gap: 0,
      });
      // One that is gone, or a name that every object of JavaScript has.
      for (const id of ["gone", "constructor"]) {
        assert.equal((await size([id], cookie)).status, 404);
      }
    } finally {
      await running.close();
    }
  });

  it("ends the pages of a phone taken off the list, and all as it closes", async () => {
    const { running, pair, phones } = await served({}, ["every", "heartbeat"]);
    const one = await pair("iPhone Safari");
    const other = await pair("Android Chrome");
    const first = await listen(running.port, one);
    const second = await listen(running.port, other);
    await first.next(1);
    await second.next(1);
    running.drop(phones.list()[0]?.id as string);
    await first.ended;
    assert.equal(running.connected(), 1);
    await running.close();
    await second.ended;
    assert.equal(running.connected(), 0);
  });

  it("ends the page of a phone that makes room for the eleventh, or for a Safari", async () => {
    const { running, pair, phones } = await served();
    try {
      // On, as a link to Safari holds only then.
      phones.setOn(true);
      const first = await listen(running.port, await pair("iPhone Safari"));
      await first.next(1);
      const others: string[] = [];
      for (let at = 1; at < MAX_PHONES; at += 1) {
        others.push(await pair("Android Chrome"));
      }
      // The first makes room, although all the others have their pages open too.
      const open = await Promise.all(
        others.map((cookie) => listen(running.port, cookie)),
      );
      const [second] = open;
      assert.ok(second);
      await second.next(1);
      assert.equal(running.connected(), MAX_PHONES);
      await pair("Android Chrome");
      await first.ended;
      await until(
        () => running.connected() === MAX_PHONES - 1,
        "the end of the first page",
      );
      // The Safari of the last takes the place of the second.
      const link = phones.handover(phones.list().at(-1)?.id as string);
      assert.ok(link);
      const taken = await call(running.port, "POST", "/api/handover/take", {
        body: JSON.stringify({ code: link.code }),
      });
      assert.equal(taken.status, 200);
      await second.ended;
      assert.equal(phones.list().length, MAX_PHONES);
    } finally {
      await running.close();
    }
  });

  it("does nothing that a page of another address or port asks, and says as wrong codes end the code", async () => {
    const { running, pair, phones, prompts, asked } = await served();
    try {
      const cookie = await pair();
      const own = `http://127.0.0.1:${running.port}`;
      const message = (origin?: string) =>
        call(running.port, "POST", "/api/chat", {
          headers: { cookie, ...(origin ? { origin } : {}) },
          body: JSON.stringify({ prompt: "A star", files: [] }),
        });
      // Another server on this computer: the browser sends it the cookie all the same.
      const refused = await message("http://127.0.0.1:8080");
      assert.equal(refused.status, 403);
      assert.deepEqual(JSON.parse(String(refused.body)), { error: "origin" });
      assert.equal(prompts.length, 0);
      for (const origin of [own, "null", undefined]) {
        assert.equal((await message(origin)).status, 202);
      }
      assert.equal(prompts.length, 3);
      // Nor does it take what isn't sent as the page sends it.
      for (const type of ["text/plain", "application/x-www-form-urlencoded"]) {
        const other = await call(running.port, "POST", "/api/chat", {
          headers: { cookie, origin: "null", "content-type": type },
          body: '{"prompt":"A star"}',
        });
        assert.equal(other.status, 403, type);
      }
      assert.equal(prompts.length, 3);
      // Nor does it use up the tries of the code.
      const { code, short } = phones.code();
      const wrong = short === "000000" ? "000001" : "000000";
      const tries = (origin: string, count: number) =>
        Promise.all(
          Array.from({ length: count }, () =>
            call(running.port, "POST", "/api/pair", {
              headers: { origin },
              body: JSON.stringify({ code: wrong }),
            }),
          ),
        );
      await tries("https://evil.example", MAX_MISSES);
      assert.equal(phones.code().code, code);
      // The page itself: the fifth ends the code, which the window hears of once.
      const heard = () => asked.filter((each) => each === "changed").length;
      const before = heard();
      await tries(own, MAX_MISSES - 1);
      assert.equal(heard(), before);
      await tries(own, 3);
      assert.equal(heard(), before + 1);
      assert.equal(phones.paused, true);
    } finally {
      await running.close();
    }
  });

  it("says that a body is too large, and goes on listening to the phone that sent it", async () => {
    const { running } = await served();
    const socket = connect(running.port, "127.0.0.1");
    try {
      let heard = "";
      let closed = false;
      socket.setEncoding("utf8");
      socket.on("data", (text: string) => {
        heard += text;
      });
      socket.on("error", () => {});
      socket.on("close", () => {
        closed = true;
      });
      const host = `host: 127.0.0.1:${running.port}`;
      // Half of it, as a phone in a slow Wi-Fi sends it: the answer comes before the rest.
      socket.write(
        `POST /api/pair HTTP/1.1\r\n${host}\r\ncontent-type: application/json\r\ncontent-length: 10000\r\n\r\n${"x".repeat(5000)}`,
      );
      await until(
        () => heard.includes('{"error":"large"}'),
        "the answer to a body too large",
      );
      assert.match(heard, /^HTTP\/1\.1 413 /);
      socket.write(
        `${"x".repeat(5000)}GET /api/hello HTTP/1.1\r\n${host}\r\n\r\n`,
      );
      await until(
        () => heard.includes('{"error":"pair"}') || closed,
        "the answer to the next request",
      );
      assert.equal(closed, false);
    } finally {
      socket.destroy();
      await running.close();
    }
  });

  it("says whose page is open, each phone once", async () => {
    const { running, pair, phones } = await served();
    try {
      const cookie = await pair();
      await pair("Mozilla/5.0 (Android) Chrome/140");
      assert.deepEqual(running.open(), []);
      const one = await listen(running.port, cookie);
      const two = await listen(running.port, cookie);
      assert.equal(running.connected(), 2);
      assert.deepEqual(running.open(), [phones.list()[0]?.id]);
      one.close();
      two.close();
      await until(() => running.open().length === 0, "the end of both pages");
    } finally {
      await running.close();
    }
  });

  it("closes a page whose answer fails once it began", async () => {
    let fail = false;
    const { running, pair } = await served({
      document: () => {
        if (fail) {
          throw new Error("no document");
        }
        return startDocument();
      },
    });
    try {
      const cookie = await pair();
      fail = true;
      const answer = await call(running.port, "GET", "/api/events", {
        headers: { cookie },
      });
      assert.equal(answer.status, 200);
      assert.equal(answer.body.length, 0);
    } finally {
      await running.close();
    }
  });

  it("takes the next port where another program has the first, and says what else fails", async () => {
    const { running: first } = await served();
    const { running: second } = await served({ port: first.port });
    try {
      // The next free one: the port after the first, unless a test file that runs
      // beside this one has that one now, as Windows gives out free ports in order.
      assert.ok(
        second.port > first.port && second.port < first.port + PORT_TRIES,
        `${second.port} after ${first.port}`,
      );
      await assert.rejects(served({ host: "256.1.1.1" }));
    } finally {
      await second.close();
      await first.close();
    }
  });
});

describe("the control of the phone", () => {
  const host = {
    host: "127.0.0.1",
    port: 0,
    asset: () => null,
    document: startDocument,
    chat: () => ({ log: EMPTY_CHAT, working: false }),
    locale: () => "en" as const,
    photo: () => null,
    file: () => null,
    picture: () => null,
    prompt: () => true,
    stop: () => {},
    undo: () => {},
    redo: () => {},
    extras: () => NO_EXTRAS,
    act: () => ({ ok: false }),
    before: () => null,
    look: async () => null,
    model: () => solidModel(startDocument(), []),
  };

  it("starts the server as the user turns it on, and ends it as they turn it off", async () => {
    const file = path.join(folder(), "phones.json");
    const phones = new PairedPhones(file);
    let changes = 0;
    const certified: string[][] = [];
    const control = new PhoneControl(
      phones,
      {
        ...host,
        // The certificate of the HTTPS bridge, for the addresses as the server starts.
        certificate: (addresses) => {
          certified.push(addresses);
          return madeCertificate(addresses);
        },
      },
      () => {
        changes += 1;
      },
      () => ["192.168.1.20"],
    );
    const off = await control.resume();
    assert.deepEqual(off, {
      on: false,
      port: null,
      addresses: [],
      code: null,
      short: null,
      expires: null,
      phones: [],
      connected: 0,
      open: [],
      problem: null,
    });
    const on = await control.set(true);
    assert.equal(on.on, true);
    assert.ok((on.port as number) > 0);
    assert.deepEqual(on.addresses, ["192.168.1.20"]);
    assert.ok(on.code && on.expires);
    assert.match(String(on.short), /^\d{6}$/);
    assert.deepEqual(certified, [["192.168.1.20"]]);
    // A code only for who shows it: none while the sheet of the window is closed.
    const closed = control.status(false);
    assert.deepEqual([closed.code, closed.short], [null, null]);
    assert.equal(closed.port, on.port);
    assert.equal("paused" in closed, false);
    // Again: the server that runs stays.
    assert.equal((await control.set(true)).port, on.port);
    assert.equal(certified.length, 1);
    // The next start of the app starts it again.
    const later = new PhoneControl(
      new PairedPhones(file),
      host,
      () => {},
      () => [],
    );
    const resumed = await later.resume();
    assert.deepEqual([resumed.on, resumed.code], [true, null]);
    await later.close();
    // A phone pairs, then goes off the list.
    const paired = await call(on.port as number, "POST", "/api/pair", {
      body: JSON.stringify({ code: on.code }),
    });
    assert.equal(paired.status, 200);
    assert.equal(changes, 1);
    // Wrong codes end the code, and the sheet hears that a new one comes soon.
    const { short } = control.status();
    for (let at = 0; at < MAX_MISSES; at += 1) {
      phones.pair(short === "000000" ? "000001" : "000000", "Android");
    }
    const paused = control.status();
    assert.deepEqual([paused.code, paused.paused], [null, true]);
    const id = control.status().phones[0]?.id as string;
    assert.equal(control.remove("other").phones.length, 1);
    assert.equal(control.remove(id).phones.length, 0);
    const gone = await control.set(false);
    assert.equal(gone.on, false);
    assert.equal(gone.port, null);
    await control.close();
  });

  it("says why the server didn't start, and runs the next start or stop all the same", async () => {
    const where = folder();
    const phones = new PairedPhones(path.join(where, "phones.json"));
    const control = new PhoneControl(
      phones,
      host,
      () => {},
      () => [],
      async () => {
        throw new Error("the port is taken");
      },
    );
    const failed = await control.set(true);
    assert.equal(failed.problem, "the port is taken");
    assert.equal(failed.port, null);
    assert.equal((await control.set(false)).problem, null);
    // A file that can't be written: the phones stay in memory, the control goes on.
    rmSync(where, { recursive: true, force: true });
    assert.equal((await control.set(true)).problem, "the port is taken");
    assert.equal((await control.set(false)).on, false);
    await control.close();
  });

  it("runs the real server, at the addresses of this computer", async () => {
    const control = new PhoneControl(new PairedPhones(null), host, () => {});
    const on = await control.set(true);
    assert.ok(Array.isArray(on.addresses));
    assert.ok((on.port as number) > 0);
    await control.close();
    assert.equal(control.status().port, null);
  });
});

describe("the page of the phone", () => {
  it("shows the chat: messages, the tools with how they ended, and what failed", () => {
    const html = phoneChatHtml(
      [
        { type: "user", prompt: "A <star>", chips: [{ name: "a.jpg" }] },
        { type: "text", text: "**Done**" },
        { type: "tool", id: "1", name: "add_shape", input: null },
        { type: "tool", id: "1", name: "add_shape", input: null },
        { type: "tool", id: "2", name: "no_such_tool", input: null },
        { type: "tool-result", id: "1", ok: true },
        { type: "tool-result", id: "9", ok: false },
        { type: "error", message: "It broke" },
        { type: "done", ok: true, text: "" },
        { type: "done", ok: false, text: "" },
        { type: "done", ok: false, text: "Out of turns" },
        { type: "picture", key: "kept-1" },
        {
          type: "user",
          prompt: "Rounder",
          chips: [],
          steered: true,
        },
      ],
      text,
      [{ prompt: "And <red>", chips: [] }],
    );
    assert.match(html, /A &lt;star&gt;/);
    // A PDF that the chat offers opens and downloads by its link, as in the window.
    const card = phoneChatHtml(
      [
        {
          type: "download",
          name: "Box <1>.pdf",
          size: 5_872_026,
          link: "/file/k/t/Box.pdf",
        },
        {
          type: "download",
          name: "Plan.svg",
          size: 2048,
          link: "/file/k/u/Plan.svg",
        },
        { type: "download", name: "Gone.pdf", size: 1, link: "" },
        {
          type: "download",
          name: "Box <1>.pdf",
          size: 5_872_026,
          link: "/file/k/v/Box.pdf",
          made: new Date(2026, 11, 13, 9, 46).getTime(),
        },
      ],
      text,
    );
    // The guide made again tells when, as in the window, so that the newest is plain.
    assert.match(
      card,
      /<small class="download-size">PDF · 5\.6 MB · 13\/12\/2026, 09:46<\/small>/,
    );
    assert.match(
      card,
      /<li class="message download"><div class="download-card">.*<b class="download-name">Box &lt;1&gt;\.pdf<\/b><small class="download-size">PDF · 5\.6 MB<\/small>/,
    );
    assert.match(
      card,
      /<a class="download-open" href="\/file\/k\/t\/Box\.pdf" target="_blank" rel="noopener">Open<\/a><a class="download-save" href="\/file\/k\/t\/Box\.pdf\?save=1" download="Box &lt;1&gt;\.pdf">/,
    );
    // Any other file downloads only, and one without a link has nothing to tap.
    assert.equal(card.match(/download-open/g)?.length, 2);
    assert.match(card, /<small class="download-size">2 KB<\/small>/);
    assert.match(card, /Gone\.pdf.*<div class="download-actions"><\/div>/);
    // A message written while the agent worked says so, as in the window, and one that
    // waits for its next step comes last.
    assert.match(
      html,
      new RegExp(
        `<li class="message user steered"><span class="steer-note">${text("chat.steered")}</span>Rounder`,
      ),
    );
    assert.match(
      html,
      new RegExp(
        `<li class="steer" data-steer="waiting-0"><span class="steer-text">And &lt;red&gt;</span><span class="steer-state">${text("chat.steerWaiting")}</span></li>$`,
      ),
    );
    assert.match(html, /<strong>Done<\/strong>/);
    // One row for each call, however often the agent names it.
    assert.equal(html.match(/<li class="tool/g)?.length, 2);
    assert.match(html, /data-ok="true"/);
    assert.match(html, /no_such_tool/);
    assert.match(html, /It broke/);
    assert.match(html, new RegExp(text("chat.stopped")));
    assert.match(html, /Out of turns/);
    assert.match(
      html,
      /<li class="message picture"><button type="button" class="chat-picture" data-picture="kept-1" aria-label="The picture chosen"><img src="\/api\/picture\?key=kept-1&amp;size=thumb"/,
    );
  });

  it("shows a note of the app, then each job of pictures that runs, with its time and the button that cancels it", () => {
    const html = phoneChatHtml(
      [{ type: "note", text: "Pictures <cancelled>." }],
      text,
      [{ prompt: "Later", chips: [] }],
      {},
      [
        { id: "pictures-1", count: 4, started: 1_000, ready: 0 },
        { id: "pictures-2", count: 3, started: 10_000, ready: 2 },
      ],
      66_000,
    );
    assert.ok(
      html.startsWith(
        '<li class="message note">Pictures &lt;cancelled&gt;.</li>' +
          '<li class="tool picture-job" data-job="pictures-1" data-started="1000"><span class="state"></span>' +
          '<span class="job-said">Pictures in the making: 4</span><span class="job-time">1:05</span>' +
          '<button type="button" class="job-cancel" data-cancel-job="pictures-1">Cancel</button></li>' +
          '<li class="tool picture-job" data-job="pictures-2" data-started="10000"><span class="state"></span>' +
          '<span class="job-said">Pictures in the making: 2 of 3 there</span><span class="job-time">0:56</span>' +
          '<button type="button" class="job-cancel" data-cancel-job="pictures-2">Cancel</button></li>' +
          '<li class="steer" data-steer="waiting-0">',
      ),
    );
    // Without jobs, the chat shows none.
    assert.doesNotMatch(phoneChatHtml([], text), /picture-job/);
  });

  it("shows a message that takes a while to Promptline at its end, with its photos", () => {
    const html = phoneChatHtml([], text, [{ prompt: "Later", chips: [] }], {
      sending: [
        { prompt: "A <star>", files: ["photo.jpg"] },
        { prompt: "", files: ["a.jpg", "b.jpg"] },
      ],
    });
    assert.ok(
      html.endsWith(
        '<li class="steer sending"><span class="steer-text">A &lt;star&gt;\nphoto.jpg</span><span class="steer-state">Sending …</span></li>' +
          '<li class="steer sending"><span class="steer-text">a.jpg\nb.jpg</span><span class="steer-state">Sending …</span></li>',
      ),
      html,
    );
  });

  it("says the size of what a tap points at as the window says it of a selection", () => {
    const german = textOf("de");
    assert.equal(
      pickSizeText({ width: 30.004, height: 12.5 }, text),
      "30 × 12.5 mm",
    );
    assert.equal(
      pickSizeText({ width: 70, height: 30, gap: 10.256 }, german),
      "70 × 30 mm · 10,26 mm Abstand",
    );
    assert.equal(
      pickSizeText({ width: 70, height: 30, gap: 0 }, text),
      "70 × 30 mm · overlapping",
    );
  });

  it("counts the time of a job from nought where the clock of the phone is behind, in German too", () => {
    assert.equal(
      jobRowHtml(
        { id: "pictures-3", count: 1, started: 5_000, ready: 0 },
        textOf("de"),
        1_000,
      ),
      '<li class="tool picture-job" data-job="pictures-3" data-started="5000"><span class="state"></span>' +
        '<span class="job-said">Bilder in Arbeit: 1</span><span class="job-time">0:00</span>' +
        '<button type="button" class="job-cancel" data-cancel-job="pictures-3">Abbrechen</button></li>',
    );
  });

  it("says what a job of pictures will cost, where the provider prices one", () => {
    assert.match(
      jobRowHtml(
        { id: "pictures-4", count: 4, started: 0, ready: 1, estimate: 0.536 },
        textOf("en"),
        0,
      ),
      /<span class="job-said">Pictures in the making: 1 of 4 there<\/span><span class="job-cost">≈ \$0\.536<\/span><span class="job-time">/,
    );
  });

  it("draws the canvas with the photo of the bed under the drawing", () => {
    const canvas = phoneCanvas(withPhoto(startDocument()));
    const svg = canvasSvg(canvas);
    assert.match(svg, /<rect class="artboard"/);
    assert.match(svg, /<image href="\/api\/photo\?key=/);
    assert.match(svg, /<g class="drawing">/);
    assert.equal(
      canvasSvg({ ...canvas, photo: null }).includes("<image"),
      false,
    );
  });

  it("fits, zooms, moves and pinches the view", () => {
    const box = { width: 400, height: 300 };
    const view = fitView(box, { width: 184, height: 134 });
    assert.equal(viewBoxOf(view, box).split(" ").length, 4);
    assert.equal(fitView(box, { width: 0, height: 0 }, 200).scale, MIN_SCALE);
    assert.equal(fitView(box, { width: 0, height: 0 }).scale, MAX_SCALE);
    const zoomed = zoomView({ scale: 1, x: 0, y: 0 }, [100, 100], 2);
    assert.deepEqual(zoomed, { scale: 2, x: -100, y: -100 });
    assert.equal(
      zoomView({ scale: MAX_SCALE, x: 0, y: 0 }, [0, 0], 10).scale,
      MAX_SCALE,
    );
    assert.deepEqual(panView({ scale: 1, x: 0, y: 0 }, [0, 0], [5, -5]), {
      scale: 1,
      x: 5,
      y: -5,
    });
    const pinched = pinchView(
      { scale: 1, x: 0, y: 0 },
      [
        [0, 0],
        [100, 0],
      ],
      [
        [0, 0],
        [200, 0],
      ],
    );
    assert.equal(pinched.scale, 2);
    assert.deepEqual(
      pinchView(
        { scale: 1, x: 0, y: 0 },
        [
          [5, 5],
          [5, 5],
        ],
        [
          [10, 5],
          [10, 5],
        ],
      ),
      { scale: 1, x: 5, y: 0 },
    );
    assert.equal(viewBoxOf({ scale: 2, x: 10, y: -20 }, box), "-5 10 200 150");
  });

  it("reads the code of the address, shrinks photos and lists them", () => {
    assert.equal(pairCodeOf("#abcdefghijklmnop_-123"), "abcdefghijklmnop_-123");
    assert.equal(pairCodeOf("#short"), null);
    assert.equal(pairCodeOf(""), null);
    // A page that the phone kept loads the newer one of the app, once.
    assert.equal(staleBuild("old", "new", null), true);
    assert.equal(staleBuild("new", "new", null), false);
    assert.equal(staleBuild("old", "new", "new"), false);
    assert.equal(staleBuild("", "new", null), false);
    assert.deepEqual(shrunk(4096, 3072), { width: 2048, height: 1536 });
    assert.deepEqual(shrunk(800, 600), { width: 800, height: 600 });
    assert.deepEqual(shrunk(0, 0), { width: 1, height: 1 });
    assert.doesNotMatch(photosHtml(["a.jpg"], text), /photo-coming/);
    // A ring for each photo that is still being made small.
    assert.equal(
      photosHtml([], text, 2).match(/class="photo-coming"/g)?.length,
      2,
    );
    const html = photosHtml(["a<b>.jpg"], text);
    assert.match(html, /a&lt;b&gt;\.jpg/);
    assert.match(html, /data-drop="0"/);
  });

  it("reads the six digits typed, and gives the tip of the home screen where it helps", () => {
    assert.equal(typedCode(" 482 913 "), "482913");
    assert.equal(typedCode("48291"), null);
    assert.equal(typedCode("48a913"), null);
    const phone = { agent: "", touch: true, standalone: false, closed: false };
    const iphone =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1";
    const ipad =
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15";
    const android =
      "Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/131.0 Mobile";
    assert.equal(installHint({ ...phone, agent: iphone }), "ios");
    assert.equal(installHint({ ...phone, agent: ipad }), "ios");
    assert.equal(installHint({ ...phone, agent: ipad, touch: false }), null);
    assert.equal(installHint({ ...phone, agent: android }), "android");
    assert.equal(
      installHint({ ...phone, agent: "Mozilla/5.0 (Windows NT 10.0)" }),
      null,
    );
    assert.equal(
      installHint({ ...phone, agent: iphone, standalone: true }),
      null,
    );
    assert.equal(installHint({ ...phone, agent: android, closed: true }), null);
  });

  it("offers the answers of the agent's last message, while it doesn't work", () => {
    const entries: PhoneEntry[] = [
      { type: "user", prompt: "A coaster", chips: [] },
      {
        type: "text",
        text: "Round or square?",
        replies: ["Round", "Square <b>"],
      },
    ];
    const chat = { chat: 0, start: 0, first: 0 };
    const html = phoneRepliesHtml({ ...chat, entries, working: false });
    assert.match(html, /data-reply="0"[^>]*>Round<\/button>/);
    assert.match(html, /Square &lt;b&gt;/);
    assert.equal(phoneRepliesHtml({ ...chat, entries, working: true }), "");
    assert.equal(
      phoneRepliesHtml({
        ...chat,
        entries: [...entries, { type: "user", prompt: "Round", chips: [] }],
        working: false,
      }),
      "",
    );
  });
});

describe("the sheet of the phone", () => {
  const status: PhoneStatus = {
    on: true,
    port: 47323,
    addresses: ["192.168.1.20", "10.0.0.5"],
    code: "abcdefghijklmnopqrstuvwx",
    short: "482913",
    expires: Date.parse("2026-12-07T10:10:00Z"),
    phones: [
      {
        id: "p<1>",
        name: "iPhone · Safari",
        created: "2026-12-07T09:00:00.000Z",
      },
    ],
    connected: 1,
    open: [],
    problem: null,
  };
  const now = Date.parse("2026-12-07T10:00:00Z");

  it("tells phones of one name apart by when each was last used, and whose page is open", () => {
    const phone = {
      name: "iPhone · Safari",
      created: "2026-12-01T09:00:00.000Z",
    };
    const lastUsed = "2026-12-06T18:30:00.000Z";
    const uses = (locale: "en" | "de") => {
      const html = phoneSheetHtml(
        {
          ...status,
          phones: [
            { ...phone, id: "a", lastUsed },
            { ...phone, id: "b", lastUsed },
            { ...phone, id: "c" },
          ],
          open: ["b"],
        },
        locale,
        now,
      );
      assert.equal(html.split('data-remove="').length - 1, 3);
      return [...html.matchAll(/<span class="phone-since">([^<]*)</g)].map(
        (each) => each[1],
      );
    };
    const day = (locale: string) =>
      new Date(phone.created).toLocaleDateString(locale);
    assert.deepEqual(uses("en"), [
      `since ${day("en")} · last used ${whenText(lastUsed, "en")}`,
      `since ${day("en")} · page open now`,
      `since ${day("en")}`,
    ]);
    assert.deepEqual(uses("de"), [
      `seit ${day("de")} · zuletzt ${whenText(lastUsed, "de")}`,
      `seit ${day("de")} · Seite gerade offen`,
      `seit ${day("de")}`,
    ]);
    // A reader of the screen hears which phone each button takes off the list.
    assert.match(
      phoneSheetHtml(status, "de", now),
      /data-remove="p&lt;1&gt;" aria-label="iPhone · Safari entfernen">Entfernen</,
    );
  });

  it("shows the QR code, the address and the phones", () => {
    const html = phoneSheetHtml(status, "de", now);
    assert.match(html, /<svg class="phone-qr"/);
    assert.match(html, /<code>http:\/\/192\.168\.1\.20:47323<\/code>/);
    assert.match(html, /10\.0\.0\.5:47323/);
    assert.match(html, /10 Min/);
    assert.match(html, /<strong class="phone-short">482 913<\/strong>/);
    assert.match(html, /data-remove="p&lt;1&gt;"/);
    assert.match(html, /name="on" checked/);
    // The button that closes the sheet is in the page, below the push of Home Assistant.
    assert.doesNotMatch(html, /class="primary"/);
    const one = phoneSheetHtml(
      {
        ...status,
        addresses: ["192.168.1.20"],
        short: null,
        expires: null,
        phones: [],
      },
      "en",
      now,
    );
    assert.equal(one.includes("phone-others"), false);
    assert.equal(one.includes("phone-short"), false);
    assert.match(one, /1 min/);
    assert.match(one, new RegExp(text("phone.none")));
  });

  it("says why there is no QR code", () => {
    assert.match(
      phoneSheetHtml({ ...status, problem: "EADDRINUSE" }),
      /EADDRINUSE/,
    );
    const off = phoneSheetHtml({ ...status, on: false, code: null });
    assert.match(off, new RegExp(text("phone.offHint").slice(0, 20)));
    assert.equal(off.includes(" checked"), false);
    assert.match(
      phoneSheetHtml({ ...status, addresses: [] }),
      new RegExp(text("phone.noNetwork")),
    );
    const paused = phoneSheetHtml({ ...status, code: null, paused: true });
    assert.match(paused, new RegExp(text("phone.paused")));
    assert.equal(paused.includes("phone-qr"), false);
  });

  it("draws a QR code that scanners read, and knows the photos by their names", () => {
    const svg = qrSvg("http://192.168.1.20:47323/#abc");
    assert.match(svg, /viewBox="-4 -4 \d+ \d+"/);
    assert.equal(pictureType("A.JPG"), "image/jpeg");
    assert.equal(pictureType("a.jpeg"), "image/jpeg");
    assert.equal(pictureType("a.png"), "image/png");
    assert.equal(pictureType("a.heic"), "");
  });
});
