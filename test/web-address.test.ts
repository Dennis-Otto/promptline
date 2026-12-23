import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { trimmedAddress, webLink } from "../src/shared/web-address.ts";

describe("an address that an answer leads to", () => {
  it("is a page of the public web by https, on a site with a name", () => {
    assert.deepEqual(webLink("https://www.NABU.de/voegel?art=meise#maße"), {
      address: "https://www.nabu.de/voegel?art=meise#ma%C3%9Fe",
      site: "nabu.de",
    });
    assert.equal(webLink("https://example.com.")?.site, "example.com");
    // A name of other letters shows as the net writes it, not as another site.
    assert.equal(webLink("https://аpple.com/")?.site, "xn--pple-43d.com");
  });

  it("is never a device of the home network, a number, or one that says more than its site", () => {
    for (const address of [
      "http://example.com/",
      "https://192.168.1.20/device/move",
      "https://0xc0a80114/",
      "https://[fe80::1]/",
      "https://localhost/",
      "https://xtool-x1/",
      "https://xtool-x1.local/",
      "https://xtool-x1.home.arpa/",
      "https://example.com:8080/",
      "https://bank.com@example.com/",
      "https://:word@example.com/",
      "javascript:alert(1)",
      "file:///C:/",
      "no address",
      null,
      undefined,
      42,
    ]) {
      assert.equal(webLink(address), null, String(address));
    }
  });

  it("ends before the marks and the bracket of its sentence", () => {
    assert.equal(trimmedAddress("https://a.de/b."), "https://a.de/b");
    assert.equal(trimmedAddress("https://a.de/b).**"), "https://a.de/b");
    assert.equal(
      trimmedAddress("https://a.de/Kerf_(cut)"),
      "https://a.de/Kerf_(cut)",
    );
  });
});
