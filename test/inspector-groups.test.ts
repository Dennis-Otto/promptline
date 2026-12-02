import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  GROUPS,
  type Inspection,
  inspect,
  inspectorHtml,
} from "../src/renderer/inspector.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const bounds = () => null;
const document = welcomeDocument("de");
const frame = inspect(document, ["frame"], bounds, "de") as Inspection;
const title = inspect(document, ["title"], bounds, "de") as Inspection;
const groups = (html: string) =>
  [...html.matchAll(/<details class="group" data-group="(\w+)"( open)?>/g)].map(
    ([, name, open]) => `${name}${open ? "+" : ""}`,
  );
const dotted = (html: string) =>
  [
    ...html.matchAll(
      /data-group="(\w+)"[^>]*><summary title="[^"]+"><span>[^<]+<\/span><span class="set"/g,
    ),
  ].map(([, name]) => name);

describe("the groups of the inspector that fold away", () => {
  it("are closed, unless they were left open", () => {
    assert.deepEqual(groups(inspectorHtml(frame, "de")), [
      "make",
      "link",
      "laser",
    ]);
    assert.deepEqual(
      groups(inspectorHtml(title, "de", null, false, new Set(GROUPS))),
      ["bend+", "make+", "link+", "laser+"],
    );
    const html = inspectorHtml(frame, "de");
    assert.match(
      html,
      /<summary title="Neue Formen aus der Auswahl: Konturen, runde Ecken, Wiederholungen"><span>Erzeugen<\/span><\/summary>/,
    );
    assert.match(
      html,
      /<summary title="Wie der Laser[^"]+"><span>Laser<\/span><\/summary>/,
    );
    // The laser holds the helper, the tabs and the lengths of the ways.
    assert.match(
      html,
      /data-group="laser"><summary title=[\s\S]*?data-act="helper"[\s\S]*?<input name="tabs"[\s\S]*?Länge der Wege/,
    );
  });

  it("show a dot where they hold something set", () => {
    assert.deepEqual(dotted(inspectorHtml(frame, "de")), []);
    const tabbed = applyAll(document, [
      {
        type: "update-object",
        id: "frame",
        patch: { tabs: { count: 2, width: 1 } },
      },
    ]).document;
    assert.deepEqual(
      dotted(inspectorHtml(inspect(tabbed, ["frame"], bounds, "de"), "de")),
      ["laser"],
    );
    assert.deepEqual(dotted(inspectorHtml({ ...frame, helper: true }, "de")), [
      "laser",
    ]);
    assert.deepEqual(
      dotted(
        inspectorHtml(
          {
            ...frame,
            follow: { label: "An Rahmen", at: "50", offset: "0", turn: "" },
          },
          "de",
        ),
      ),
      ["link"],
    );
    assert.deepEqual(
      dotted(
        inspectorHtml(
          { ...frame, follow: { label: null, centre: "Mittig" } },
          "de",
        ),
      ),
      ["link"],
    );
    const bend = title.bend as NonNullable<Inspection["bend"]>;
    for (const set of [
      { direction: "up" as const },
      { along: { label: "x", at: "50", offset: "0", flip: false } },
      { arcFrom: { label: "x", offset: "0" } },
    ]) {
      assert.deepEqual(
        dotted(inspectorHtml({ ...title, bend: { ...bend, ...set } }, "de")),
        ["bend"],
      );
    }
  });

  it("leave the lengths of the artboard as they are", () => {
    const html = inspectorHtml(inspect(document, [], bounds, "de"), "de");
    assert.equal(html.includes('data-group="laser"'), false);
    assert.match(html, /Länge der Wege/);
  });
});
