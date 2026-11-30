import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { alertHtml } from "../src/renderer/alert.ts";

describe("the alert in the page", () => {
  it("asks with the default button on the right, Cancel beside it, the other left", () => {
    const html = alertHtml({
      kind: "warning",
      message: "Save the changes to <Box>?",
      detail: "They're lost & gone.",
      buttons: ["Save", "Don't Save", "Cancel"],
      defaultId: 0,
      cancelId: 2,
    });
    assert.match(
      html,
      /<h2 id="alert-title">Save the changes to &lt;Box&gt;\?<\/h2>/,
    );
    assert.match(html, /They&#39;re lost &amp; gone\./);
    assert.match(html, /class="alert-icon alert-warning"/);
    assert.match(
      html,
      /<div class="alert-buttons"><button type="button" data-answer="1" class="other">Don&#39;t Save<\/button><button type="button" data-answer="2">Cancel<\/button><button type="button" data-answer="0" class="default">Save<\/button><\/div>/,
    );
  });

  it("tells of an error with one button", () => {
    const html = alertHtml({
      kind: "error",
      message: "No",
      detail: "Why",
      buttons: ["OK"],
      defaultId: 0,
      cancelId: 0,
    });
    assert.match(html, /alert-error/);
    assert.match(
      html,
      /<div class="alert-buttons"><button type="button" data-answer="0" class="default">OK<\/button><\/div>/,
    );
    // A button that the request lacks shows empty rather than breaking the sheet.
    assert.match(
      alertHtml({
        kind: "error",
        message: "",
        detail: "",
        buttons: [],
        defaultId: 0,
        cancelId: 0,
      }),
      /data-answer="0" class="default"><\/button>/,
    );
  });
});
