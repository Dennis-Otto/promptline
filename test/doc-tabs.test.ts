import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { tabForKey, tabsHtml } from "../src/renderer/doc-tabs.ts";

const press = (
  key: string,
  more: Partial<Record<"ctrlKey" | "shiftKey" | "altKey", boolean>> = {},
) => ({
  key,
  ctrlKey: true,
  shiftKey: false,
  altKey: false,
  ...more,
});

describe("the tab bar of the documents", () => {
  it("shows each tab with its name, a dot for changes and a button to close it", () => {
    const html = tabsHtml(
      {
        active: 2,
        tabs: [
          { id: 1, name: "Beispielprojekt", dirty: false },
          { id: 2, name: "Deckel <A>", dirty: true },
        ],
      },
      "de",
    );
    assert.match(
      html,
      /<div class="doc-tab" role="tab" data-tab="1" aria-selected="false" tabindex="-1" title="Beispielprojekt"><span class="doc-name">Beispielprojekt<\/span><button type="button" class="doc-close" data-close-tab="1" tabindex="-1" aria-label="Beispielprojekt schließen"/,
    );
    assert.match(
      html,
      /data-tab="2" aria-selected="true" tabindex="0" title="Deckel &lt;A&gt; — Bearbeitet"><span class="doc-name">Deckel &lt;A&gt;<\/span><span class="doc-dirty" aria-hidden="true"><\/span>/,
    );
    assert.match(
      html,
      /<button type="button" class="doc-new" data-new-tab aria-label="Neuer Tab"/,
    );
  });

  it("knows the keys of the tabs on Windows and Linux, which the menu bar runs on macOS", () => {
    assert.equal(tabForKey(press("t"), "win32"), "new-tab");
    assert.equal(tabForKey(press("W"), "linux"), "close-tab");
    assert.equal(tabForKey(press("Tab"), "win32"), "next-tab");
    assert.equal(
      tabForKey(press("Tab", { shiftKey: true }), "win32"),
      "previous-tab",
    );
    assert.equal(tabForKey(press("t", { shiftKey: true }), "win32"), null);
    assert.equal(tabForKey(press("x"), "win32"), null);
    assert.equal(tabForKey(press("t", { altKey: true }), "win32"), null);
    assert.equal(tabForKey(press("t", { ctrlKey: false }), "win32"), null);
    assert.equal(tabForKey(press("t"), "darwin"), null);
  });
});
