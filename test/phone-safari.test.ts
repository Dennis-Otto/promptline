import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { COOKIE } from "../src/main/phone/guard.ts";
import {
  HANDOVER_TIME,
  MAX_PHONES,
  PairedPhones,
} from "../src/main/phone/phones.ts";
import {
  handoverCodeOf,
  SAFARI_WAIT,
  safariLink,
  safariOpened,
} from "../src/renderer/phone/live/safari.ts";
import { call, folder, listen, served } from "./phone-helpers.ts";

/** Paired phones that are on, with a clock that the test moves, and one phone paired. */
function pairedOn(file: string | null = null) {
  const clock = { time: Date.parse("2026-12-10T09:00:00Z") };
  const phones = new PairedPhones(file, () => new Date(clock.time));
  phones.setOn(true);
  const app = phones.pair(phones.code().code, "iPhone");
  assert.ok(app);
  return { clock, phones, app: app.phone };
}

describe("the link that hands a phone's pairing to Safari", () => {
  it("pairs one browser once, as the phone's Safari, and keeps only hashes", () => {
    const file = path.join(folder(), "phones.json");
    const { clock, phones, app } = pairedOn(file);
    const link = phones.handover(app.id);
    assert.ok(link);
    assert.match(link.code, /^[A-Za-z0-9_-]{32}$/);
    assert.equal(link.expires, clock.time + HANDOVER_TIME);
    const taken = phones.takeHandover(link.code);
    assert.ok(taken);
    assert.equal(taken.phone.name, "iPhone · Safari");
    assert.equal(taken.replaced, false);
    assert.equal(phones.phone(taken.key)?.id, taken.phone.id);
    // Once only.
    assert.equal(phones.takeHandover(link.code), null);
    // The file keeps where the entry came from, and neither the code nor the key.
    const saved = readFileSync(file, "utf8");
    assert.equal(saved.includes(link.code), false);
    assert.equal(saved.includes(taken.key), false);
    assert.equal(JSON.parse(saved).phones[1].from, app.id);
    // The window sees the phones without it.
    assert.deepEqual(
      phones.list().map((phone) => phone.name),
      ["iPhone", "iPhone · Safari"],
    );
    assert.equal("from" in (phones.list()[1] as object), false);
    assert.equal("from" in (phones.phone(taken.key) as object), false);
    // The file brings the entry back with where it came from: a later link renews it.
    const again = new PairedPhones(file, () => new Date(clock.time));
    const renewed = again.takeHandover(
      (again.handover(app.id) as { code: string }).code,
    );
    assert.equal(renewed?.phone.id, taken.phone.id);
  });

  it("holds two minutes, and not for a wrong code, a phone removed or a server off", () => {
    const { clock, phones, app } = pairedOn();
    const late = phones.handover(app.id);
    clock.time += HANDOVER_TIME;
    assert.equal(phones.takeHandover((late as { code: string }).code), null);
    phones.handover(app.id);
    assert.equal(phones.takeHandover("x".repeat(32)), null);
    assert.equal(phones.takeHandover(""), null);
    // No link for a phone that isn't paired.
    assert.equal(phones.handover("none"), null);
    // Its phone taken off the list: the link pairs nothing.
    const gone = phones.handover(app.id);
    phones.remove(app.id);
    assert.equal(phones.takeHandover((gone as { code: string }).code), null);
    // Turned off: no link, and the links of before end, also once on again.
    const other = pairedOn();
    const before = other.phones.handover(other.app.id);
    other.phones.setOn(false);
    assert.equal(other.phones.handover(other.app.id), null);
    assert.equal(
      other.phones.takeHandover((before as { code: string }).code),
      null,
    );
    other.phones.setOn(true);
    assert.equal(
      other.phones.takeHandover((before as { code: string }).code),
      null,
    );
    // Off from the start, as a server that never ran.
    const off = new PairedPhones(null);
    const paired = off.pair(off.code().code, "iPhone");
    assert.equal(
      off.handover((paired as { phone: { id: string } }).phone.id),
      null,
    );
  });

  it("holds only as the newest link of its phone, and is spent by a browser paired already", () => {
    const { clock, phones, app } = pairedOn();
    const other = phones.pair(phones.code().code, "Android");
    assert.ok(other);
    const theirs = phones.handover(other.phone.id) as { code: string };
    const first = phones.handover(app.id) as { code: string };
    const second = phones.handover(app.id) as { code: string };
    assert.equal(phones.takeHandover(first.code), null);
    phones.spendHandover(second.code);
    assert.equal(phones.takeHandover(second.code), null);
    // The link of another phone holds meanwhile.
    assert.equal(
      phones.takeHandover(theirs.code)?.phone.name,
      "Android · Safari",
    );
    // One run out is forgotten as the next link is made.
    const late = phones.handover(other.phone.id) as { code: string };
    clock.time += HANDOVER_TIME;
    phones.handover(app.id);
    assert.equal(phones.takeHandover(late.code), null);
    assert.equal(phones.list().length, 3);
  });

  it("gives each phone one Safari, whose key a later link renews, and which outlives its phone", () => {
    const { phones, app } = pairedOn();
    const first = phones.takeHandover(
      (phones.handover(app.id) as { code: string }).code,
    );
    const second = phones.takeHandover(
      (phones.handover(app.id) as { code: string }).code,
    );
    assert.ok(first && second);
    assert.equal(second.replaced, true);
    assert.equal(second.phone.id, first.phone.id);
    assert.equal(phones.phone(first.key), undefined);
    assert.equal(phones.phone(second.key)?.id, first.phone.id);
    assert.deepEqual(
      phones.list().map((phone) => phone.name),
      ["iPhone", "iPhone · Safari"],
    );
    // Another phone has a Safari of its own; a name of Safari already isn't doubled.
    const ipad = phones.pair(phones.code().code, "iPad · Safari");
    assert.ok(ipad);
    const theirs = phones.takeHandover(
      (phones.handover(ipad.phone.id) as { code: string }).code,
    );
    assert.equal(theirs?.phone.name, "iPad · Safari");
    assert.equal(phones.list().length, 4);
    // The phone of the link taken off the list: its Safari stays.
    phones.remove(app.id);
    assert.equal(phones.phone(second.key)?.name, "iPhone · Safari");
  });

  it("makes room at the most phones, never by the phone of the link", () => {
    const { phones, app } = pairedOn();
    for (let at = 1; at < MAX_PHONES; at += 1) {
      phones.pair(phones.code().code, `Sample ${at}`);
    }
    assert.equal(phones.list().length, MAX_PHONES);
    const taken = phones.takeHandover(
      (phones.handover(app.id) as { code: string }).code,
    );
    assert.ok(taken);
    const names = phones.list().map((phone) => phone.name);
    assert.equal(names.length, MAX_PHONES);
    assert.equal(names[0], "iPhone");
    assert.equal(names.includes("Sample 1"), false);
    assert.equal(names.at(-1), "iPhone · Safari");
  });

  it("reads a file with or without where an entry came from", () => {
    const file = path.join(folder(), "phones.json");
    const good = {
      id: "a",
      name: "iPhone",
      created: "2026-12-10T09:00:00.000Z",
      hash: "0".repeat(64),
    };
    writeFileSync(
      file,
      JSON.stringify({
        on: true,
        phones: [
          good,
          { ...good, id: "b", name: "iPhone · Safari", from: "a" },
          { ...good, id: "c", from: 5 },
        ],
      }),
    );
    assert.deepEqual(
      new PairedPhones(file).list().map((phone) => phone.id),
      ["a", "b"],
    );
  });
});

describe("the server's link to Safari", () => {
  it("gives a paired phone a link while it is on, which opening changes nothing of", async () => {
    const { running, phones, pair } = await served();
    try {
      assert.equal(
        (await call(running.port, "POST", "/api/handover")).status,
        401,
      );
      const cookie = await pair("Mozilla/5.0 (iPhone) Mobile/15E148");
      // Off, as the user turned it while the page was open.
      const off = await call(running.port, "POST", "/api/handover", {
        headers: { cookie },
      });
      assert.equal(off.status, 409);
      assert.equal(off.headers["referrer-policy"], "no-referrer");
      phones.setOn(true);
      const asked = await call(running.port, "POST", "/api/handover", {
        headers: { cookie },
      });
      assert.equal(asked.status, 200);
      assert.equal(asked.headers["cache-control"], "no-store");
      assert.equal(asked.headers["referrer-policy"], "no-referrer");
      const {
        path: at,
        expires,
        secure,
      } = JSON.parse(asked.body.toString()) as {
        path: string;
        expires: number;
        secure: number | null;
      };
      // No HTTPS bridge here: the page offers the link to copy.
      assert.equal(secure, null);
      assert.match(at, /^\/handover\?c=[A-Za-z0-9_-]{32}$/);
      assert.ok(expires > Date.now());
      // The page, kept nowhere, with no referrer, and only in the home network.
      const page = await call(running.port, "GET", at);
      assert.equal(page.status, 200);
      assert.match(String(page.headers["content-type"]), /^text\/html/);
      assert.equal(page.headers["cache-control"], "no-store");
      assert.equal(page.headers["referrer-policy"], "no-referrer");
      assert.match(
        String(page.headers["content-security-policy"]),
        /script-src 'self'/,
      );
      assert.match(page.body.toString(), /phone\.html/);
      const elsewhere = await call(running.port, "GET", at, {
        headers: { host: `promptline.example:${running.port}` },
      });
      assert.equal(elsewhere.status, 403);
      // Opening it took nothing: the page takes the code by a request of its own.
      const code = at.split("=")[1] as string;
      const taken = await call(running.port, "POST", "/api/handover/take", {
        body: JSON.stringify({ code }),
      });
      assert.equal(taken.status, 200);
      assert.deepEqual(JSON.parse(taken.body.toString()), {
        name: "iPhone · Safari",
      });
      assert.equal(taken.headers["cache-control"], "no-store");
      assert.equal(taken.headers["referrer-policy"], "no-referrer");
      const safari = String(taken.headers["set-cookie"]);
      assert.match(
        safari,
        new RegExp(
          `^${COOKIE}=[A-Za-z0-9_-]+; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000$`,
        ),
      );
      const safariCookie = safari.split(";")[0] as string;
      assert.equal(
        (
          await call(running.port, "GET", "/api/hello", {
            headers: { cookie: safariCookie },
          })
        ).status,
        204,
      );
    } finally {
      await running.close();
    }
  });

  it("takes a link once, pairs nothing new for a browser paired already, and renews the key of the phone's Safari", async () => {
    const { running, phones, pair, asked } = await served({}, [
      "every",
      "heartbeat",
    ]);
    try {
      const cookie = await pair("Mozilla/5.0 (iPhone) Mobile/15E148");
      phones.setOn(true);
      const link = async () => {
        const answer = await call(running.port, "POST", "/api/handover", {
          headers: { cookie },
        });
        return (
          JSON.parse(answer.body.toString()) as { path: string }
        ).path.split("=")[1] as string;
      };
      const take = (code: string, headers: Record<string, string> = {}) =>
        call(running.port, "POST", "/api/handover/take", {
          headers,
          body: JSON.stringify({ code }),
        });
      // A wrong code, none, and a body that is no JSON.
      for (const [body, status] of [
        [JSON.stringify({ code: "x".repeat(32) }), 403],
        [JSON.stringify({}), 403],
        ["", 403],
        ["{", 400],
      ] as const) {
        const answer = await call(running.port, "POST", "/api/handover/take", {
          body,
        });
        assert.equal(answer.status, status, body);
        assert.equal(answer.headers["set-cookie"], undefined);
      }
      const first = await link();
      const before = asked.length;
      const taken = await take(first);
      assert.equal(taken.status, 200);
      assert.equal(asked.length, before + 1);
      const safari = String(taken.headers["set-cookie"]).split(
        ";",
      )[0] as string;
      assert.equal((await take(first)).status, 403);
      // Safari opens a new link while it is paired: nothing new, and the link is spent.
      const second = await link();
      const again = await take(second, { cookie: safari });
      assert.equal(again.status, 200);
      assert.equal(again.headers["set-cookie"], undefined);
      assert.deepEqual(JSON.parse(again.body.toString()), {
        name: "iPhone · Safari",
      });
      assert.equal((await take(second)).status, 403);
      assert.equal(phones.list().length, 2);
      // Another browser with the next link: the same entry with a new key; the page of
      // the key of before ends, and that key gets 401.
      const page = await listen(running.port, safari);
      await page.next(1);
      const renewed = await take(await link());
      assert.equal(renewed.status, 200);
      await page.ended;
      assert.equal(
        (
          await call(running.port, "GET", "/api/hello", {
            headers: { cookie: safari },
          })
        ).status,
        401,
      );
      const fresh = String(renewed.headers["set-cookie"]).split(";")[0];
      assert.equal(
        (
          await call(running.port, "GET", "/api/hello", {
            headers: { cookie: fresh as string },
          })
        ).status,
        204,
      );
      assert.deepEqual(
        phones.list().map((phone) => phone.name),
        ["iPhone", "iPhone · Safari"],
      );
    } finally {
      await running.close();
    }
  });
});

describe("the page's way to Safari", () => {
  it("opens the link in Safari by HTTPS, which iOS hands to it, and offers it over HTTP to copy", () => {
    assert.deepEqual(
      safariLink("http:", "192.168.0.20:47323", "/handover?c=Sample", 47324),
      {
        link: "http://192.168.0.20:47323/handover?c=Sample",
        open: "x-safari-https://192.168.0.20:47324/handover?c=Sample",
      },
    );
    assert.equal(
      safariLink("http:", "[fd00::2]:47323", "/handover?c=Sample", 47324).open,
      "x-safari-https://[fd00::2]:47324/handover?c=Sample",
    );
    assert.equal(
      safariLink("http:", "192.168.0.20", "/handover?c=Sample", 443).open,
      "x-safari-https://192.168.0.20:443/handover?c=Sample",
    );
    // Without the bridge, only the link to copy: iOS has no x-safari-http.
    assert.deepEqual(
      safariLink("http:", "192.168.0.20:47323", "/handover?c=Sample", null),
      { link: "http://192.168.0.20:47323/handover?c=Sample", open: null },
    );
  });

  it("knows Safari opened where the app went behind within a moment, else offers the link", () => {
    assert.equal(safariOpened(1000, null), false);
    assert.equal(safariOpened(1000, 1200), true);
    assert.equal(safariOpened(1000, 1000 + SAFARI_WAIT), true);
    assert.equal(safariOpened(1000, 1001 + SAFARI_WAIT), false);
    assert.equal(safariOpened(1000, 900), false);
  });

  it("reads the code of a link to Safari from the address of the page", () => {
    assert.equal(handoverCodeOf("/handover", "?c=Sample_1-a"), "Sample_1-a");
    assert.equal(handoverCodeOf("/handover", ""), "");
    assert.equal(handoverCodeOf("/", "?c=Sample"), null);
  });
});
