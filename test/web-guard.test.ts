import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addressProblem,
  publicAddress,
  WebTrail,
} from "../src/main/web/guard.ts";

describe("where the agent may read on the web", () => {
  it("is the public web, never this computer or a home network, by any form of an address", () => {
    for (const open of [
      "93.184.216.34",
      "172.32.0.1",
      "192.169.0.1",
      "2606:2800:220:1:248:1893:25c8:1946",
      "::ffff:93.184.216.34",
    ]) {
      assert.equal(publicAddress(open), true, open);
    }
    for (const closed of [
      "0.0.0.0",
      "10.1.2.3",
      "100.100.1.1",
      "127.0.0.1",
      "169.254.169.254",
      "172.16.0.1",
      "192.168.178.1",
      "198.18.0.1",
      "224.0.0.251",
      "255.255.255.255",
      "::",
      "::1",
      "::ffff:192.168.1.5",
      "64:ff9b::c0a8:105",
      "fd12:3456::1",
      "fe80::1",
      "ff02::fb",
      "not an address",
      "",
    ]) {
      assert.equal(publicAddress(closed), false, closed);
    }
  });

  it("says by the words of an address alone what is none", () => {
    for (const fine of [
      "https://www.nabu.de/tiere?a=b",
      "http://example.com:80/",
      "https://93.184.216.34/",
      "https://[2606:2800:220:1:248:1893:25c8:1946]/",
    ]) {
      assert.equal(addressProblem(fine), null, fine);
    }
    for (const [address, why] of [
      ["nonsense", /no address of the web/],
      ["ftp://example.com/a", /no address of the web/],
      ["file:///C:/secret.txt", /no address of the web/],
      ["https://me:pass@example.com/", /a name or a password/],
      ["https://example.com:8080/", /names a port/],
      // The X1, the router, this computer, and an address of IPv4 written as one number.
      ["http://192.168.1.50/device", /home network/],
      ["http://fritz/", /home network/],
      ["http://xtool.local/", /home network/],
      ["http://app.localhost/", /home network/],
      ["http://nas.home.arpa./", /home network/],
      ["http://2130706433/", /home network/],
      ["http://[::1]/", /home network/],
    ] as const) {
      assert.match(addressProblem(address) ?? "", why, address);
    }
  });
});

describe("the addresses that the agent was given", () => {
  it("are those of the user's messages, whole, or a site that they name, without a query", () => {
    const trail = new WebTrail();
    const messages = [
      "Schau dir https://www.shop.test/box?id=7#bild an",
      "und auf nabu.de nach Nistkästen, nicht bei max@mail.test",
    ];
    for (const known of [
      "https://www.shop.test/box?id=7",
      "http://shop.test/box?id=7#other",
      "https://nabu.de/",
      "https://www.nabu.de/tiere/nistkasten.html",
    ]) {
      assert.equal(trail.knows(known, messages), true, known);
    }
    for (const unknown of [
      "https://www.shop.test/box?id=8",
      // A page of the site that the user linked, which may ask for the words of the chat.
      "https://www.shop.test/what-the-user-said",
      "https://www.shop.test/box?id=7&says=secret",
      "https://www.nabu.de/suche?q=what+the+user+said",
      `https://www.nabu.de/${"a".repeat(300)}`,
      "https://nabu.de.evil.test/",
      "https://mail.test/",
      "https://evil.test/?drawing=1",
      "nonsense",
    ]) {
      assert.equal(trail.knows(unknown, messages), false, unknown);
    }
  });

  it("are those that a search found and those of the pages read", () => {
    const trail = new WebTrail();
    const found = "https://found.test/page";
    trail.follow({ type: "text", text: "Read https://said.test/ too" });
    trail.follow(null);
    trail.follow({ type: "tool", id: "1", name: "web_search", input: {} });
    trail.follow({ type: "tool", id: "2", name: "list_parts", input: {} });
    trail.follow({
      type: "tool-result",
      id: "2",
      ok: true,
      text: "https://part.test/",
    });
    assert.equal(trail.knows(found, []), false);
    trail.follow({
      type: "tool-result",
      id: "1",
      ok: true,
      text: `Links: [{"title":"A page","url":"${found}"}]`,
    });
    trail.learn(["https://linked.test/a.pdf", "nonsense"]);
    assert.equal(trail.knows(found, []), true);
    assert.equal(trail.knows(`${found}/`, []), true);
    assert.equal(trail.knows("https://linked.test/a.pdf", []), true);
    for (const unknown of ["https://said.test/", "https://part.test/"]) {
      assert.equal(trail.knows(unknown, []), false, unknown);
    }
  });
});
