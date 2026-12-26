import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { granted, held } from "../src/main/microphone.ts";

const PAGE = "app://bundle/index.html";
const yes = async () => true;
const hears = {
  requestingUrl: PAGE,
  isMainFrame: true,
  mediaTypes: ["audio"],
};

describe("what the page may use of the computer", () => {
  it("is full screen, and the microphone where the system lets the app hear it", async () => {
    assert.equal(await granted("fullscreen", {}, PAGE, yes), true);
    assert.equal(await granted("media", hears, PAGE, yes), true);
    assert.equal(
      await granted(
        "media",
        { ...hears, requestingUrl: `${PAGE}?window=1#chat` },
        PAGE,
        yes,
      ),
      true,
    );
    assert.equal(await granted("media", hears, PAGE, async () => false), false);
  });

  it("is no camera, no other page, no frame, and nothing else", async () => {
    let asked = 0;
    const system = async () => {
      asked += 1;
      return true;
    };
    for (const each of [
      { ...hears, mediaTypes: ["video"] },
      { ...hears, mediaTypes: ["audio", "video"] },
      { ...hears, mediaTypes: [] },
      { requestingUrl: PAGE, isMainFrame: true },
      { ...hears, isMainFrame: false },
      { ...hears, requestingUrl: "https://example.com/" },
      { ...hears, requestingUrl: `${PAGE}.example.com` },
      { isMainFrame: true, mediaTypes: ["audio"] },
    ]) {
      assert.equal(await granted("media", each, PAGE, system), false);
    }
    assert.equal(await granted("geolocation", hears, PAGE, system), false);
    // The system asks the user only for what the app would grant.
    assert.equal(asked, 0);
  });

  it("is what a page checks for before it asks: of what records, the microphone alone", () => {
    const checked = { requestingUrl: PAGE, isMainFrame: true };
    assert.equal(held("media", { ...checked, mediaType: "audio" }, PAGE), true);
    assert.equal(
      held("media", { ...checked, mediaType: "video" }, PAGE),
      false,
    );
    assert.equal(held("media", checked, PAGE), false);
    assert.equal(
      held("media", { isMainFrame: true, mediaType: "audio" }, PAGE),
      false,
    );
    assert.equal(held("clipboard-sanitized-write", checked, PAGE), true);
  });
});
