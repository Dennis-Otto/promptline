// The helpers of the tests of the phone: a server of the phone on this computer only,
// the requests of a phone to it, and a page that listens to its events.
import assert from "node:assert/strict";
import { type IncomingMessage, request } from "node:http";
import { PairedPhones } from "../src/main/phone/phones.ts";
import {
  type PhoneOptions,
  photoOf,
  startPhone,
} from "../src/main/phone/server.ts";
import { type ChatLog, EMPTY_CHAT } from "../src/shared/chat-log.ts";
import type { Document } from "../src/shared/document/model.ts";
import { startDocument } from "../src/shared/document/start.ts";
import type {
  PhoneAction,
  PhoneExtras,
  PhoneWaiting,
} from "../src/shared/phone.ts";
import { solidModel } from "../src/shared/solid/model.ts";
import { tempFolder } from "./temp.ts";

/** What a phone may do besides, where there is nothing to. */
export const NO_EXTRAS: PhoneExtras = {
  turn: null,
  laser: false,
  live: null,
  tabs: { active: 1, list: [] },
  shortcuts: [],
};

export function folder(): string {
  return tempFolder("promptline-phone-");
}

/** A tiny JPEG as a data URL, which is all the server looks at. */
export const JPEG = `data:image/jpeg;base64,${Buffer.from([255, 216, 255, 217]).toString("base64")}`;

export function withPhoto(document: Document, shown = true): Document {
  return {
    ...document,
    bed: {
      shown,
      kept: true,
      photo: {
        src: JPEG,
        x: 1,
        y: 2,
        width: 300,
        height: 200,
        taken: "2026-12-07T10:00:00.000Z",
        camera: "far",
        thickness: 3,
      },
    },
  } as Document;
}

export interface Answer {
  status: number;
  headers: IncomingMessage["headers"];
  body: Buffer;
}

/**
 * A request of a phone to the server, as node:http makes it: a POST as JSON, as the page
 * sends it, and no other header that the test doesn't give.
 */
export function call(
  port: number,
  method: string,
  at: string,
  options: { headers?: Record<string, string>; body?: string | Buffer } = {},
): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const asked = request(
      {
        host: "127.0.0.1",
        port,
        method,
        path: at,
        headers: {
          host: `127.0.0.1:${port}`,
          ...(method === "POST" ? { "content-type": "application/json" } : {}),
          ...options.headers,
        },
      },
      (answer) => {
        const chunks: Buffer[] = [];
        answer.on("data", (chunk: Buffer) => chunks.push(chunk));
        answer.on("end", () =>
          resolve({
            status: answer.statusCode as number,
            headers: answer.headers,
            body: Buffer.concat(chunks),
          }),
        );
      },
    );
    asked.on("error", reject);
    asked.end(options.body);
  });
}

/** The events of a page that listens, as they come; `close` ends it as the phone does. */
export function listen(
  port: number,
  cookie: string,
  at = "/api/events",
): Promise<{
  parts: unknown[];
  raw: () => string;
  next: (count: number) => Promise<void>;
  close: () => void;
  ended: Promise<void>;
}> {
  return new Promise((resolve, reject) => {
    let raw = "";
    const parts: unknown[] = [];
    const waiting: { count: number; done: () => void }[] = [];
    let ended: () => void = () => {};
    const endedPromise = new Promise<void>((done) => {
      ended = done;
    });
    const asked = request(
      {
        host: "127.0.0.1",
        port,
        path: at,
        headers: { host: `127.0.0.1:${port}`, cookie },
      },
      (answer) => {
        assert.equal(answer.statusCode, 200);
        assert.equal(answer.headers["content-type"], "text/event-stream");
        answer.setEncoding("utf8");
        answer.on("data", (chunk: string) => {
          raw += chunk;
          const events = raw.split("\n\n");
          const data = events
            .filter((each) => each.startsWith("data: "))
            .map((each) => JSON.parse(each.slice(6)));
          parts.splice(0, parts.length, ...data);
          for (const wait of [...waiting]) {
            if (parts.length >= wait.count) {
              waiting.splice(waiting.indexOf(wait), 1);
              wait.done();
            }
          }
        });
        answer.on("end", () => ended());
        answer.on("error", () => ended());
        resolve({
          parts,
          raw: () => raw,
          next: (count) =>
            new Promise((done) => {
              if (parts.length >= count) {
                done();
              } else {
                waiting.push({ count, done });
              }
            }),
          close: () => asked.destroy(),
          ended: endedPromise,
        });
      },
    );
    asked.on("error", (error: NodeJS.ErrnoException) => {
      if (error.code !== "ECONNRESET") {
        reject(error);
      }
    });
    asked.end();
  });
}

export const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/**
 * Waits until `holds` is true, as the server hears of a page that closed only a moment
 * after the page closes it, later on a busy machine; fails with `what` after five
 * seconds.
 */
export async function until(holds: () => boolean, what: string) {
  const deadline = Date.now() + 5_000;
  while (!holds()) {
    if (Date.now() > deadline) {
      assert.fail(`${what} didn't happen within five seconds.`);
    }
    await wait(10);
  }
}

/** A server of the phone on this computer only, at a free port, with what it was asked. */
export async function served(
  more: Partial<PhoneOptions> = {},
  without: readonly (keyof PhoneOptions)[] = [],
) {
  const phones = new PairedPhones(null);
  const asked: string[] = [];
  let document = startDocument();
  let chat: {
    log: ChatLog;
    working: boolean;
    waiting?: readonly PhoneWaiting[];
    epoch?: number;
    writing?: string;
  } = {
    log: EMPTY_CHAT,
    working: false,
  };
  let locale: "en" | "de" = "en";
  let extras: PhoneExtras = NO_EXTRAS;
  let before: Document | null = null;
  let look: Uint8Array | null = null;
  const prompts: { prompt: string; files: number }[] = [];
  const acted: PhoneAction[] = [];
  const options: PhoneOptions = {
    phones,
    host: "127.0.0.1",
    port: 0,
    asset: (name) =>
      name === "phone.js" ? null : new TextEncoder().encode(`<!-- ${name} -->`),
    document: () => document,
    chat: () => chat,
    locale: () => locale,
    photo: (key) => photoOf(document, key),
    // The files that the chat of the tests offers, by their paths; others are gone.
    file: (file) =>
      file.startsWith("/guides/")
        ? new TextEncoder().encode(`%PDF-1.7 ${file}`)
        : null,
    picture: (key, small) =>
      key === "slide-1"
        ? { type: "image/jpeg", data: new Uint8Array(small ? [1] : [1, 2]) }
        : null,
    prompt: (prompt, files) =>
      prompts.push({ prompt, files: files.length }) > 0,
    stop: () => asked.push("stop"),
    undo: () => asked.push("undo"),
    redo: () => asked.push("redo"),
    extras: () => extras,
    act: (action) => {
      acted.push(action);
      return { ok: true };
    },
    before: () => before,
    look: async () => look,
    model: () => solidModel(document, []),
    changed: () => asked.push("changed"),
    every: 10,
    heartbeat: 30,
    ...more,
  };
  for (const key of without) {
    delete (options as Partial<PhoneOptions>)[key];
  }
  const running = await startPhone(options);
  /** Pairs one phone, and returns its cookie. */
  const pair = async (agent = "Mozilla/5.0 (iPhone) Safari/604.1") => {
    const answer = await call(running.port, "POST", "/api/pair", {
      headers: { "content-type": "application/json", "user-agent": agent },
      body: JSON.stringify({ code: phones.code().code }),
    });
    assert.equal(answer.status, 200);
    const cookie = String(answer.headers["set-cookie"]);
    assert.match(cookie, /HttpOnly; SameSite=Strict/);
    return cookie.split(";")[0] as string;
  };
  return {
    running,
    phones,
    asked,
    prompts,
    acted,
    pair,
    set: {
      extras: (next: PhoneExtras) => {
        extras = next;
      },
      before: (next: Document | null) => {
        before = next;
      },
      look: (next: Uint8Array | null) => {
        look = next;
      },
      document: (next: Document) => {
        document = next;
      },
      chat: (next: {
        log: ChatLog;
        working: boolean;
        waiting?: readonly PhoneWaiting[];
        epoch?: number;
        writing?: string;
      }) => {
        chat = next;
      },
      locale: (next: "en" | "de") => {
        locale = next;
      },
    },
  };
}
