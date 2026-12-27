/**
 * Where the window offers the user's blanks: the menu, the start page, the inspector of the
 * artboard and the names of the steps.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { appMenu, menuBar } from "../src/main/app/menu-items.ts";
import { reviewPrompt } from "../src/main/review.ts";
import {
  actionEdit,
  inspect,
  inspectorHtml,
} from "../src/renderer/inspector.ts";
import { startPageHtml } from "../src/renderer/start-page.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import {
  type BlankRecord,
  blankFrom,
} from "../src/shared/blanks/blank-record.ts";
import { takeBlankEdit } from "../src/shared/blanks/use-blank.ts";
import { checkDocument } from "../src/shared/document/check.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { boundsOf } from "../src/shared/document/region.ts";
import { textOf } from "../src/shared/i18n.ts";

const slate = (more: object = {}): BlankRecord =>
  blankFrom({
    id: "slate",
    name: "Schiefer <Probe>",
    kind: "flat",
    width: 100,
    height: 60,
    margins: { top: 10, left: 5 },
    ...more,
  }) as BlankRecord;

/** A new drawing on a blank. */
const on = (blank: BlankRecord): Document => {
  const document = createDocument({ width: 300, height: 200, machine: "x1" });
  return applyAll(
    document,
    takeBlankEdit(document, blank, { library: [], locale: "de" }).operations,
  ).document;
};

const bounds = () => null as never;

describe("the user's blanks in the window", () => {
  it("open from the menu of the title bar and of macOS", () => {
    let opened = 0;
    const open = () => {
      opened += 1;
    };
    const none = () => {};
    const click = (items: readonly Electron.MenuItemConstructorOptions[]) => {
      const item = items.find(({ label }) => label === "Meine Rohlinge …");
      (item?.click as (() => void) | undefined)?.();
    };
    const de = textOf("de");
    click(
      appMenu(
        none,
        none,
        none,
        de,
        undefined,
        none,
        none,
        none,
        none,
        none,
        none,
        none,
        none,
        open,
      ),
    );
    assert.equal(opened, 1);
    for (const { submenu } of menuBar(
      none,
      none,
      de,
      undefined,
      none,
      none,
      none,
      none,
      none,
      none,
      none,
      none,
      open,
    )) {
      click((submenu ?? []) as Electron.MenuItemConstructorOptions[]);
    }
    assert.equal(opened, 2);
  });

  it("begin a drawing from the start page, the others behind a button", () => {
    const html = startPageHtml([], [], "de", "", [slate()]);
    assert.match(
      html,
      /<h3>Meine Rohlinge<\/h3>.*data-start-blank="slate" title="Schiefer &lt;Probe&gt; nehmen: 100 × 60 mm"[^>]*>Schiefer &lt;Probe&gt;</,
    );
    assert.doesNotMatch(html, /data-start="blanks"/);
    const many = startPageHtml(
      [],
      [],
      "de",
      "",
      Array.from({ length: 8 }, (_, at) =>
        slate({ id: `s-${at}`, name: `Probe ${8 - at}` }),
      ),
    );
    assert.equal(many.match(/data-start-blank=/g)?.length, 6);
    assert.ok(many.indexOf("Probe 1") < many.indexOf("Probe 2"));
    assert.match(many, /data-start="blanks">Alle Rohlinge …</);
  });

  it("show at the artboard which one it is, to take another or to leave it", () => {
    const html = inspectorHtml(inspect(on(slate()), [], bounds, "de"), "de");
    assert.match(html, /aria-label="Rohling: Schiefer &lt;Probe&gt;"/);
    assert.match(html, /data-act="leave-blank"[^>]*>Rohling lösen</);
    assert.doesNotMatch(html, /data-act="leave-blank"[^>]*aria-pressed/);
    assert.doesNotMatch(html, /data-act="save-blank"/);
    const plain = inspectorHtml(
      inspect(createDocument({ width: 90, height: 60 }), [], bounds, "de"),
      "de",
    );
    assert.match(plain, /data-act="save-blank"[^>]*>Als Rohling sichern …</);
    assert.match(plain, /data-act="blanks"[^>]*>Meine Rohlinge …</);
  });

  it("turn with the artboard where they lie flat, and end with another size", () => {
    const document = on(slate());
    const edit = actionEdit(document, "swap", bounds);
    assert.ok(edit);
    const turned = applyAll(document, edit.operations).document;
    assert.deepEqual(
      [turned.artboard.width, turned.artboard.height],
      [60, 100],
    );
    assert.deepEqual(boundsOf(turned.blank?.area ?? []), {
      x: 0,
      y: 5,
      width: 50,
      height: 95,
    });
    // One without a blank turns as before.
    const plain = createDocument({ width: 90, height: 60 });
    assert.equal(actionEdit(plain, "swap", bounds)?.operations.length, 1);
  });

  it("name their steps in the language of the window", () => {
    assert.equal(
      stepLabel("Take the blank Weinglas 350 ml", "de"),
      "Rohling „Weinglas 350 ml“ nehmen",
    );
    assert.equal(
      stepLabel("Leave the blank Weinglas 350 ml", "de"),
      "Rohling „Weinglas 350 ml“ lösen",
    );
  });

  it("tell the agent what to do about what reaches beyond them", () => {
    const document = on(slate());
    const drawn: Document = {
      ...document,
      objects: {
        name: {
          id: "name",
          kind: "rect",
          name: "Name",
          transform: [1, 0, 0, 1, 1, 20],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: "engrave-raster",
          width: 30,
          height: 10,
          cornerRadius: 0,
        },
      },
      layers: document.layers.map((layer) => ({ ...layer, objects: ["name"] })),
    };
    const findings = checkDocument(drawn);
    assert.ok(findings.some(({ kind }) => kind === "blank-area"));
    assert.match(
      reviewPrompt(findings, drawn),
      /Name \(name\) reaches beyond where the blank takes print/,
    );
  });
});
