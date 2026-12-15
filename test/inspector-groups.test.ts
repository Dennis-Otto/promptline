import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { commandOfAct } from "../src/renderer/commands.ts";
import {
  GROUPS,
  type Inspection,
  inspect,
  inspectorHtml,
  MAX_PRIMARY,
  MORE_TASKS,
} from "../src/renderer/inspector.ts";
import { RASTER_MODES } from "../src/shared/document/dither.ts";
import type { DrawObject } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const bounds = () => null;
const document = welcomeDocument("de");
const frame = inspect(document, ["frame"], bounds, "de") as Inspection;
const title = inspect(document, ["title"], bounds, "de") as Inspection;

/** A picture beside the welcome, engraved in dots where asked. */
const picture = (raster?: { mode: "atkinson"; invert?: boolean }) =>
  applyAll(document, [
    {
      type: "add-object",
      layer: "engrave",
      index: 0,
      object: {
        id: "photo",
        kind: "image",
        name: "Foto",
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: 10,
        height: 5,
        src: "data:image/png;base64,AAAA",
        ...(raster ? { raster } : {}),
      } as DrawObject,
    },
  ]).document;

/** The buttons in sight, before "More …". */
const primary = (html: string) =>
  [
    ...(html.match(/<div class="actions primary">(.*?)<\/div>/)?.[1] ?? "")
      .replaceAll(/<button type="button" class="more-button".*$/g, "")
      .matchAll(/data-act="([^"]+)"/g),
  ].map(([, act]) => act);

/** What "More …" holds, task by task: its heading and the acts in it. */
const more = (html: string) =>
  Object.fromEntries(
    [
      ...html.matchAll(
        /<section class="more-group" data-task="(\w+)"><h4>([^<]+)<\/h4>(.*?)<\/section>/g,
      ),
    ].map(([, task, heading, body]) => [
      task,
      `${heading}: ${[...(body as string).matchAll(/data-act="([^"]+)"/g)].map(([, act]) => act).join(" ")}`,
    ]),
  );

const dotted = (html: string) =>
  /class="more-button"[^>]*>[^<]+<span class="set"/.test(html);

describe("the inspector: the buttons in sight and More …", () => {
  it("keeps More … closed, unless it was left open", () => {
    assert.deepEqual(GROUPS, ["more"]);
    const html = inspectorHtml(frame, "de");
    assert.match(
      html,
      /<button type="button" class="more-button" data-more aria-expanded="false" aria-controls="more-actions" title="Alles Weitere für die Auswahl, nach Aufgaben">Mehr …<\/button><\/div><div class="more-actions" id="more-actions" hidden>/,
    );
    assert.match(
      inspectorHtml(frame, "de", null, false, new Set(GROUPS)),
      /aria-expanded="true"[^>]*>Mehr …<\/button><\/div><div class="more-actions" id="more-actions">/,
    );
    assert.match(inspectorHtml(frame), /class="more-button"[^>]*>More…</);
  });

  it("holds the rest by task, under its heading, in their order", () => {
    const html = inspectorHtml(frame, "de");
    assert.deepEqual(primary(html), ["dimension"]);
    assert.deepEqual(more(html), {
      make: "Herstellen: sticker weeding vinyl inlay menu:stamp",
      arrange: "Anordnen: repeat:grid repeat:circle follow:pick centre:pick",
      shape: "Form: outline-stroke contour:out contour:in",
      laser: "Laser: helper reserved",
    });
    assert.deepEqual(
      Object.keys(more(html)),
      MORE_TASKS.filter((task) => task !== "picture"),
    );
    // The laser holds the helper, the tabs and the lengths of the ways.
    assert.match(
      html,
      /data-task="laser"><h4>Laser<\/h4>[\s\S]*?data-act="helper"[\s\S]*?<input name="tabs"[\s\S]*?Länge der Wege/,
    );
    // A text: its series in sight, its letters and its bend under Make and Shape.
    const text = inspectorHtml(title, "de");
    assert.deepEqual(primary(text), ["series", "dimension"]);
    assert.match(
      more(text).make as string,
      /letters:stencil letters:weld letters:bar/,
    );
    assert.match(more(text).shape as string, /^Form: along:pick arcFrom:pick/);
    assert.match(text, /<div class="bending"><span class="title">Biegen/);
  });

  it("shows few buttons for each kind, and nothing of the selection goes missing", () => {
    const grouped = applyAll(document, [
      { type: "add-group", group: { id: "g", name: "Gruppe" } },
      { type: "update-object", id: "frame", patch: { group: "g" } },
    ]).document;
    const photo = picture({ mode: "atkinson" });
    const cases: [string, Inspection][] = [
      ["path", inspect(document, ["star"], bounds, "de") as Inspection],
      ["rect", frame],
      ["text", title],
      ["picture", inspect(photo, ["photo"], bounds, "de") as Inspection],
      [
        "several",
        inspect(grouped, ["frame", "star"], bounds, "de") as Inspection,
      ],
      ["artboard", inspect(document, [], bounds, "de") as Inspection],
    ];
    for (const [name, inspection] of cases) {
      const html = inspectorHtml(inspection, "de");
      assert.ok(
        primary(html).length <= MAX_PRIMARY,
        `${name} shows ${primary(html)}`,
      );
      // Each action of the selection is in the inspector, in sight or in More ….
      for (const action of inspection.actions ?? []) {
        assert.ok(
          html.includes(`data-act="${action.act}"`),
          `${name} lost ${action.act}`,
        );
      }
    }
    const photoInspection = (cases[3] as [string, Inspection])[1];
    const several = (cases[4] as [string, Inspection])[1];
    assert.equal(photoInspection.kind, "image");
    assert.deepEqual(primary(inspectorHtml(several, "de")), [
      "menu:group",
      "menu:ungroup",
      "nest",
      "nest:turn",
      "dimension",
    ]);
    assert.equal(several.kind, "several");
    // Not grouped, Ungroup isn't offered.
    assert.ok(
      !inspectorHtml(
        inspect(document, ["frame", "star"], bounds, "de"),
        "de",
      ).includes("menu:ungroup"),
    );
  });

  it("chooses how a picture is engraved in one pop-up button, the rest by task", () => {
    const html = inspectorHtml(
      inspect(
        picture({ mode: "atkinson", invert: true }),
        ["photo"],
        bounds,
        "de",
      ),
      "de",
    );
    const options = [
      ...html.matchAll(/<option value="([^"]+)" data-act="raster:\1"/g),
    ].map(([, mode]) => mode);
    assert.deepEqual(options, ["none", ...RASTER_MODES]);
    assert.match(
      html,
      /<div class="engrave-row"><label class="field field-select"><span class="label">Gravur<\/span><select name="raster-mode" title="Wie der Laser[^"]+">/,
    );
    assert.match(html, /<option value="atkinson" [^>]*selected>/);
    assert.match(
      html,
      /<\/select><\/label><div class="actions"><button type="button" data-act="raster:invert"[^>]*aria-pressed="true">[^<]+<\/button><button type="button" data-act="raster:levels"/,
    );
    assert.deepEqual(primary(html), [
      "raster:optimize",
      "raster:compare",
      "vectorize",
      "background",
      "crop",
    ]);
    assert.deepEqual(more(html), {
      make: "Herstellen: dimension sticker weeding vinyl menu:stamp",
      arrange: "Anordnen: repeat:grid repeat:circle follow:pick centre:pick",
      shape: "Form: contour:out contour:in contour:holes",
      picture: "Bild: trace trace:colors layered depth",
      laser: "Laser: helper reserved",
    });
    // As it came: no toggles, None chosen.
    const plain = inspectorHtml(
      inspect(picture(), ["photo"], bounds, "de"),
      "de",
    );
    assert.match(plain, /<option value="none" [^>]*selected>/);
    assert.ok(!plain.includes("raster:invert"));
  });

  it("offers Join where open paths meet", () => {
    const open = applyAll(document, [
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: {
          id: "a",
          kind: "path",
          name: "A",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: "cut",
          d: "M0 0 L10 0",
        } as DrawObject,
      },
      {
        type: "add-object",
        layer: "engrave",
        index: 1,
        object: {
          id: "b",
          kind: "path",
          name: "B",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: "cut",
          d: "M10 0 L10 10",
        } as DrawObject,
      },
    ]).document;
    const html = inspectorHtml(inspect(open, ["a", "b"], bounds, "de"), "de");
    assert.match(more(html).shape as string, /menu:join/);
    assert.match(
      html,
      /data-act="menu:join" title="Offene Pfade[^"]+">Pfade verbinden</,
    );
    assert.ok(
      !inspectorHtml(inspect(document, ["star"], bounds, "de"), "de").includes(
        "menu:join",
      ),
    );
  });

  it("names each of its buttons in the search of commands", () => {
    const selections: [ReturnType<typeof picture>, string[]][] = [
      [picture({ mode: "atkinson" }), ["photo"]],
      [document, ["frame"]],
      [document, ["star"]],
      [document, ["title"]],
      [document, ["frame", "star", "title"]],
    ];
    // The boxes that qualify a button aren't commands of their own.
    const qualifiers = [
      "nest:turn",
      "letters:bar",
      "fit-text:lines",
      "contour:holes",
    ];
    for (const [shown, ids] of selections) {
      const html = inspectorHtml(inspect(shown, ids, bounds, "de"), "de");
      for (const [, act] of html.matchAll(/data-act="([^"]+)"/g)) {
        assert.ok(
          qualifiers.includes(act as string) || commandOfAct(act as string),
          `no command runs ${act}`,
        );
      }
    }
  });

  it("shows a dot on More … where it holds something set", () => {
    assert.equal(dotted(inspectorHtml(frame, "de")), false);
    const tabbed = applyAll(document, [
      {
        type: "update-object",
        id: "frame",
        patch: { tabs: { count: 2, width: 1 } },
      },
    ]).document;
    assert.ok(
      dotted(inspectorHtml(inspect(tabbed, ["frame"], bounds, "de"), "de")),
    );
    assert.ok(dotted(inspectorHtml({ ...frame, helper: true }, "de")));
    assert.ok(
      dotted(
        inspectorHtml(
          {
            ...frame,
            follow: { label: "An Rahmen", at: "50", offset: "0", turn: "" },
          },
          "de",
        ),
      ),
    );
    assert.ok(
      dotted(
        inspectorHtml(
          { ...frame, follow: { label: null, centre: "Mittig" } },
          "de",
        ),
      ),
    );
    assert.equal(
      dotted(inspectorHtml({ ...frame, follow: { label: null } }, "de")),
      false,
    );
    const bend = title.bend as NonNullable<Inspection["bend"]>;
    for (const set of [
      { direction: "up" as const },
      { along: { label: "x", at: "50", offset: "0", flip: false } },
      { arcFrom: { label: "x", offset: "0" } },
    ]) {
      assert.ok(
        dotted(inspectorHtml({ ...title, bend: { ...bend, ...set } }, "de")),
      );
    }
    assert.equal(dotted(inspectorHtml(title, "de")), false);
  });

  it("leaves the lengths of the artboard as they are, without More …", () => {
    const html = inspectorHtml(inspect(document, [], bounds, "de"), "de");
    assert.equal(html.includes("more-button"), false);
    assert.equal(html.includes('data-task="laser"'), false);
    assert.match(html, /Länge der Wege/);
  });
});
