import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  actionEdit,
  artboardEdit,
  colorPickerHtml,
  fieldEdit,
  fitEdit,
  formatMm,
  inspect,
  inspectorHtml,
  ownMachineChange,
  ownMachineField,
  PALETTE,
  parseColor,
  parseMm,
  steppedNumber,
} from "../src/renderer/inspector.ts";
import { boundsOf, type PathBounds } from "../src/renderer/tools/select.ts";
import type { Edit } from "../src/renderer/tools/shapes.ts";
import type { Machine } from "../src/shared/document/machines.ts";
import {
  createDocument,
  type Document,
  type Ellipse,
  type Picture,
  type Rect,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const bounds: PathBounds = () => [0, 0, 100, 90];
const welcome = welcomeDocument();
const after = (edit: Edit | string | null): Document => {
  assert.ok(edit && typeof edit !== "string", `No step: ${edit}`);
  return applyAll(welcome, edit.operations).document;
};
const values = (selection: string[]) =>
  Object.fromEntries(
    inspect(welcome, selection, bounds)?.fields.map((each) => [
      each.key,
      each.value,
    ]) ?? [],
  );

describe("the inspector", () => {
  it("shows the position, size, corners, colours and stroke of a rectangle", () => {
    const inspection = inspect(welcome, ["frame"], bounds);
    assert.equal(inspection?.title, "Frame");
    assert.equal(inspection?.detail, "Rectangle");
    assert.deepEqual(values(["frame"]), {
      x: "20",
      y: "20",
      width: "260",
      height: "160",
      cornerRadius: "8",
      rotation: "0",
      fill: "",
      stroke: "#d6336c",
      strokeWidth: "0.1",
      tabs: "0",
    });
  });

  it("shows the size of an ellipse, a path without one, and a text without a position", () => {
    assert.deepEqual(values(["circle"]), {
      x: "170",
      y: "60",
      width: "80",
      height: "80",
      rotation: "0",
      fill: "#f59f00",
      stroke: "#000000",
      strokeWidth: "0.5",
      tabs: "0",
    });
    assert.deepEqual(Object.keys(values(["star"])), [
      "x",
      "y",
      "width",
      "height",
      "rotation",
      "fill",
      "stroke",
      "strokeWidth",
      "tabs",
    ]);
    assert.deepEqual(Object.keys(values(["title"])), [
      "text",
      "fontSize",
      "letterSpacing",
      "lineHeight",
      "x",
      "y",
      "rotation",
      "fill",
      "stroke",
      "strokeWidth",
    ]);
  });

  it("shows the box of several objects, and nothing without a selection", () => {
    const inspection = inspect(welcome, ["frame", "circle", "gone"], bounds);
    assert.equal(inspection?.title, "2 objects");
    // The circle lies inside the frame.
    assert.equal(inspection?.detail, "260 × 160 mm · overlapping");
    assert.deepEqual(values(["frame", "circle"]), {
      x: "20",
      y: "20",
      width: "260",
      height: "160",
      // The two have neither a colour nor a stroke in common.
      fill: "",
      stroke: "",
      strokeWidth: "",
    });
    assert.equal(
      inspect(welcome, ["title", "title"], bounds)?.detail,
      "100 × 90 mm",
    );
    assert.equal(inspect(welcome, ["gone"], bounds).title, "Artboard");
  });

  it("is HTML with each field, escaped, or a hint without a selection", () => {
    const html = inspectorHtml(inspect(welcome, ["frame"], bounds));
    assert.match(html, /<strong>Frame<\/strong><span>Rectangle<\/span>/);
    assert.match(
      html,
      /<input name="width" value="260" spellcheck="false" autocomplete="off" inputmode="decimal" data-formula="field">(?:<button[\s\S]*?<\/button>)?<span class="unit">mm<\/span>/,
    );
    assert.match(
      html,
      /<button type="button" class="swatch none" data-pick="fill" aria-label="Choose the fill" title="Choose the fill" aria-haspopup="dialog"><\/button>/,
    );
    assert.match(html, /data-color="#d6336c"/);
    assert.match(html, /placeholder="None"/);
    assert.match(
      inspectorHtml({
        title: "<b>",
        detail: "",
        fields: [{ key: "fill", label: "Fill", value: '"x', kind: "color" }],
      }),
      /&lt;b&gt;.*value="&quot;x"/,
    );
    assert.match(inspectorHtml(null), /Select an object/);
  });

  it("formats lengths with two decimals at most", () => {
    assert.equal(formatMm(12.3456), "12.35");
    assert.equal(formatMm(-0.001), "0");
    assert.equal(formatMm(7), "7");
  });
});

describe("the picker of colours", () => {
  it("offers none, the palette and the picker of the system, with the current colour marked", () => {
    // The picker of the fill begins with its kind, a colour or a gradient.
    assert.match(
      colorPickerHtml("fill", "", "de", "linear"),
      /<div class="fill-kind" role="group" aria-label="Farbverlauf"><button type="button" data-act="gradient:none" aria-pressed="false">Farbe<\/button><button type="button" data-act="gradient:linear" aria-pressed="true">Linear<\/button>/,
    );
    const html = colorPickerHtml("fill", "#E03131");
    assert.ok(!html.includes("fill-kind"));
    assert.match(html, /data-for="fill"/);
    assert.match(html, /aria-label="The fill"/);
    assert.equal(html.match(/data-choose=/g)?.length, PALETTE.length + 1);
    assert.match(
      html,
      /class="swatch none" data-choose="" aria-label="None" aria-pressed="false"/,
    );
    assert.match(
      html,
      /data-choose="#e03131" data-color="#e03131" aria-label="#e03131" aria-pressed="true"/,
    );
    assert.match(html, /<input type="color" value="#e03131">/);
    assert.equal(new Set(PALETTE).size, PALETTE.length);
  });

  it("marks none for an empty colour, and starts the picker of the system at black", () => {
    const html = colorPickerHtml("stroke", "");
    assert.match(html, /aria-label="The stroke"/);
    assert.match(html, /data-choose="" aria-label="None" aria-pressed="true"/);
    assert.match(html, /<input type="color" value="#000000">/);
  });
});

describe("a value typed into the inspector", () => {
  it("reads numbers with a point or a comma, and colours with or without #", () => {
    assert.equal(parseMm(" 12,5 "), 12.5);
    assert.equal(parseMm("-3"), -3);
    assert.equal(parseMm(".5"), 0.5);
    assert.equal(parseMm(""), null);
    assert.equal(parseColor("FF0000"), "#ff0000");
    assert.equal(parseColor("#00ff00"), "#00ff00");
    assert.equal(parseColor(" none "), null);
    assert.equal(parseColor(""), null);
    assert.equal(parseColor("red"), undefined);
    // Three digits are each twice, and none is said as the empty field says it.
    assert.equal(parseColor("#F0a"), "#ff00aa");
    assert.equal(parseColor("Keine", "de"), null);
    assert.equal(parseColor("keine"), undefined);
  });

  it("reads a sum, and a length in cm or inches, and nothing that means two lengths", () => {
    for (const [typed, mm] of [
      ["90 mm", 90],
      ["12mm", 12],
      ["9 cm", 90],
      ["9,5 cm", 95],
      ["-3cm", -30],
      ["1 in", 25.4],
      ["3/8 in", 9.525],
      ['3/8"', 9.525],
      ["1 1/2 Zoll", 38.1],
      ["90/2", 45],
      ["90/2 + 5", 50],
      ["=90/2", 45],
      ["(90 - 3) / 2 mm", 43.5],
      ["1,5 * 2", 3],
      ["100/3", 33.3333],
    ] as const) {
      assert.equal(parseMm(typed), mm, typed);
    }
    for (const typed of [
      // The first part of the sum could be mm.
      "90 + 5 cm",
      // More than now, or 5?
      "+5",
      // Of what?
      "50 %",
      "1 1/2",
      "10 20",
      "1.234,5",
      "1/0",
      "width/2",
      "mm",
      "cm",
      "90 min",
      "45°",
    ]) {
      assert.equal(parseMm(typed), null, typed);
    }
    // In a field, as a plain number is.
    assert.equal(
      (
        after(fieldEdit(welcome, ["frame"], "width", "9 cm", bounds)).objects
          .frame as Rect
      ).width,
      90,
    );
    assert.match(
      String(fieldEdit(welcome, ["frame"], "x", "links", bounds, "de")),
      /etwa 12,5, eine Rechnung, etwa 90\/2, oder eine Zahl in cm oder Zoll/,
    );
    // An arrow key steps what a sum makes, but no formula, which it would take away.
    assert.equal(steppedNumber("90/2", "ArrowUp", {}), "46");
    assert.equal(steppedNumber("=90/2", "ArrowUp", {}), null);
  });

  it("moves the selection to an x or a y", () => {
    const moved = after(fieldEdit(welcome, ["frame"], "x", "25", bounds));
    assert.deepEqual(
      (moved.objects.frame as Rect).transform,
      [1, 0, 0, 1, 25, 20],
    );
    const down = after(
      fieldEdit(welcome, ["frame", "circle"], "y", "30", bounds),
    );
    assert.equal((down.objects.circle as Ellipse).transform[5], 110);
    assert.equal(fieldEdit(welcome, ["frame"], "x", "20", bounds), null);
  });

  it("sizes a rectangle from its corner and an ellipse from its left and top edges", () => {
    const wide = after(fieldEdit(welcome, ["frame"], "width", "100", bounds));
    assert.equal((wide.objects.frame as Rect).width, 100);
    const tall = after(
      fieldEdit(welcome, ["frame"], "height", "50.555", bounds),
    );
    assert.equal((tall.objects.frame as Rect).height, 50.56);
    const round = after(
      fieldEdit(welcome, ["frame"], "cornerRadius", "0", bounds),
    );
    assert.equal((round.objects.frame as Rect).cornerRadius, 0);
    const ellipse = after(
      fieldEdit(welcome, ["circle"], "width", "40", bounds),
    );
    const circle = ellipse.objects.circle as Ellipse;
    assert.deepEqual(
      [circle.radiusX, circle.transform[4], circle.transform[5]],
      [20, 190, 100],
    );
    const flat = after(fieldEdit(welcome, ["circle"], "height", "20", bounds))
      .objects.circle as Ellipse;
    assert.deepEqual([flat.radiusY, flat.transform[5]], [10, 70]);
  });

  it("names each control beside another in one label, which names only its first", () => {
    const text = {
      ...inspect(welcome, ["title"], bounds),
      bend: { direction: "up", degrees: 90, radius: "10" },
    } as const;
    for (const inspection of [
      text,
      inspect(welcome, ["frame"], bounds),
      inspect(welcome, ["star"], bounds),
      inspect(welcome, [], bounds),
    ]) {
      const html = inspectorHtml(inspection);
      for (const [, label] of html.matchAll(
        /<label\b[^>]*>([\s\S]*?)<\/label>/g,
      )) {
        const controls = (label as string).match(
          /<(?:input|select|button)\b[^>]*>/g,
        );
        for (const control of (controls ?? []).slice(1)) {
          assert.match(control, / aria-label="[^"]+"/);
        }
      }
    }
    assert.match(
      inspectorHtml(inspect(welcome, ["frame"], bounds, "de"), "de"),
      /<input name="fill" aria-label="Füllung"/,
    );
    assert.match(
      inspectorHtml(text, "de"),
      /<input name="bend-degrees" [^>]*aria-label="Winkel"/,
    );
  });

  it("sizes a turned ellipse along its own side, the edge at the left or the top staying", () => {
    const circle = welcome.objects.circle as Ellipse;
    /** The end of a side that stays, and the one that moves, of an ellipse turned by degrees and widened. */
    const ends = (degrees: number, key: "width" | "height") => {
      const turn = (degrees * Math.PI) / 180;
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      const turned: Document = {
        ...welcome,
        objects: {
          ...welcome.objects,
          circle: {
            ...circle,
            radiusX: 20,
            radiusY: 10,
            transform: [cos, sin, -sin, cos, 100, 100],
          },
        },
      };
      const edit = fieldEdit(turned, ["circle"], key, "60", bounds) as Edit;
      const made = applyAll(turned, edit.operations).document.objects
        .circle as Ellipse;
      const { radiusX, radiusY } = made;
      const [a, b, c, d, e, f] = made.transform;
      const [x, y, radius] =
        key === "width" ? [a, b, radiusX] : [c, d, radiusY];
      assert.equal(radius, 30);
      return [
        [e - x * radius, f - y * radius],
        [e + x * radius, f + y * radius],
      ].map((end) => end.map((each) => Math.round(each * 100) / 100 + 0));
    };
    // Unturned: from 80 to the right, and from 90 down.
    assert.deepEqual(ends(0, "width"), [
      [80, 100],
      [140, 100],
    ]);
    // A quarter round, its width goes down from its top at 80, no way to the side.
    assert.deepEqual(ends(90, "width"), [
      [100, 80],
      [100, 140],
    ]);
    // Its height goes to the right from its left edge at 90.
    assert.deepEqual(ends(90, "height"), [
      [150, 100],
      [90, 100],
    ]);
    // Upside down, the left edge stays all the same.
    assert.deepEqual(ends(180, "width"), [
      [140, 100],
      [80, 100],
    ]);
    // Askew, along the side.
    assert.deepEqual(ends(45, "width"), [
      [85.86, 85.86],
      [128.28, 128.28],
    ]);
  });

  it("keeps the left and the top edge of a flipped or turned rectangle as it grows", () => {
    const frame = welcome.objects.frame as Rect;
    /** The box of the frame, 40 × 20 mm, under a transform, once a side is 60 mm. */
    const grown = (
      [a, b, c, d]: readonly [number, number, number, number],
      key: "width" | "height",
      formula = false,
    ) => {
      const turned: Document = {
        ...welcome,
        objects: {
          ...welcome.objects,
          frame: {
            ...frame,
            width: 40,
            height: 20,
            transform: [a, b, c, d, 100, 100],
          },
        },
      };
      const edit = fieldEdit(
        turned,
        ["frame"],
        key,
        formula ? "=60" : "60",
        bounds,
      ) as Edit;
      const made = applyAll(turned, edit.operations).document.objects.frame;
      const box = boundsOf(made as Rect, bounds);
      return [box?.x, box?.y, box?.width, box?.height];
    };
    for (const formula of [false, true]) {
      // As it was drawn, from its own corner.
      assert.deepEqual(
        grown([1, 0, 0, 1], "width", formula),
        [100, 100, 60, 20],
      );
      // Flipped side to side, its corner is at the right: the left edge stays.
      assert.deepEqual(
        grown([-1, 0, 0, 1], "width", formula),
        [60, 100, 60, 20],
      );
      // Flipped upside down, and turned half round.
      assert.deepEqual(
        grown([1, 0, 0, -1], "height", formula),
        [100, 80, 40, 60],
      );
      assert.deepEqual(
        grown([-1, 0, 0, -1], "width", formula),
        [60, 80, 60, 20],
      );
      // A quarter round, its height goes to the right and its width down.
      assert.deepEqual(
        grown([0, 1, -1, 0], "height", formula),
        [80, 100, 60, 40],
      );
      assert.deepEqual(
        grown([0, 1, -1, 0], "width", formula),
        [80, 100, 20, 60],
      );
    }
  });

  it("says that a locked object is locked rather than drop its new place or size", () => {
    const locked = applyAll(welcome, [
      { type: "update-object", id: "frame", patch: { locked: true } },
    ]).document;
    for (const [key, typed] of [
      ["x", "30"],
      ["width", "90"],
      ["rotation", "45"],
      ["cornerRadius", "2"],
    ] as const) {
      assert.match(
        String(fieldEdit(locked, ["frame"], key, typed, bounds, "de")),
        /^Frame ist gesperrt/,
      );
    }
    // Its colours aren't, and of two objects the one that isn't locked takes the place.
    assert.ok(fieldEdit(locked, ["frame"], "stroke", "#ff0000", bounds));
    const moved = fieldEdit(locked, ["frame", "circle"], "x", "30", bounds);
    assert.deepEqual(
      (moved as Edit).operations.map((each) => "id" in each && each.id),
      ["circle"],
    );
  });

  it("changes nothing when the value stays, or the object has no such field", () => {
    for (const [id, key, typed] of [
      ["frame", "width", "260"],
      ["frame", "cornerRadius", "8"],
      ["circle", "width", "80"],
      ["circle", "height", "80"],
      ["circle", "cornerRadius", "3"],
      ["star", "width", "100"],
      ["title", "width", "5"],
      ["frame", "rotation", "360"],
      ["frame", "stroke", "#D6336C"],
      ["frame", "fill", ""],
      ["frame", "strokeWidth", "0.1"],
    ] as const) {
      assert.equal(fieldEdit(welcome, [id], key, typed, bounds), null);
    }
    assert.equal(fieldEdit(welcome, [], "x", "3", bounds), null);
  });

  it("sets the colours and the stroke of every selected object", () => {
    const red = after(
      fieldEdit(welcome, ["frame", "circle"], "fill", "ff0000", bounds),
    );
    assert.equal(red.objects.frame?.style.fill, "#ff0000");
    assert.equal(red.objects.circle?.style.fill, "#ff0000");
    assert.equal(red.objects.circle?.style.stroke, "#000000");
    const none = after(fieldEdit(welcome, ["circle"], "stroke", "", bounds));
    assert.equal(none.objects.circle?.style.stroke, null);
    const wide = fieldEdit(welcome, ["circle"], "strokeWidth", "0,75", bounds);
    assert.equal((wide as Edit).label, "Change the stroke width");
    assert.equal(after(wide).objects.circle?.style.strokeWidth, 0.75);
  });

  it("shows the colours and the stroke of several objects, and where they differ", () => {
    const looks = (document: Document, ids: string[], locale?: "de") =>
      inspect(document, ids, bounds, locale)
        .fields.filter((each) =>
          ["fill", "stroke", "strokeWidth"].includes(each.key),
        )
        .map((each) => [each.key, each.value, each.placeholder]);
    const style = {
      fill: "#ffff00",
      stroke: "#000000",
      strokeWidth: 0.5,
    };
    const alike = applyAll(
      welcome,
      ["frame", "circle"].map((id) => ({
        type: "update-object" as const,
        id,
        patch: { style },
      })),
    ).document;
    assert.deepEqual(looks(alike, ["frame", "circle"]), [
      ["fill", "#ffff00", undefined],
      ["stroke", "#000000", undefined],
      ["strokeWidth", "0.5", undefined],
    ]);
    // Another width, none for a colour, and a gradient that begins with the same colour.
    const other = applyAll(alike, [
      {
        type: "update-object",
        id: "circle",
        patch: {
          style: {
            ...style,
            stroke: null,
            strokeWidth: 1,
            gradient: {
              kind: "linear",
              angle: 0,
              stops: [
                { offset: 0, color: "#ffff00" },
                { offset: 1, color: "#800080" },
              ],
            },
          },
        },
      },
    ]).document;
    assert.deepEqual(looks(other, ["frame", "circle"], "de"), [
      ["fill", "", "Verschieden"],
      ["stroke", "", "Verschieden"],
      ["strokeWidth", "", "Verschieden"],
    ]);
    const html = inspectorHtml(inspect(other, ["frame", "circle"], bounds));
    assert.match(
      html,
      /class="swatch mixed" data-pick="fill"[^>]*><\/button><input name="fill" [^>]*placeholder="Mixed"/,
    );
    // None for all of them is none, not mixed.
    const none = after(
      fieldEdit(welcome, ["frame", "circle"], "fill", "", bounds),
    );
    assert.match(
      inspectorHtml(inspect(none, ["frame", "circle"], bounds)),
      /class="swatch none" data-pick="fill"[^>]*><\/button><input name="fill" [^>]*placeholder="None"/,
    );
  });

  it("has the corners of several rectangles, and sets them in one step", () => {
    const frame = welcome.objects.frame as Rect;
    const two = applyAll(welcome, [
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: { ...frame, id: "other", cornerRadius: frame.cornerRadius + 1 },
      },
    ]).document;
    const ids = ["frame", "other"];
    const corners = (shown: Document) =>
      inspect(shown, ids, bounds).fields.find(
        ({ key }) => key === "cornerRadius",
      );
    assert.equal(corners(two)?.placeholder, "Mixed");
    const edit = fieldEdit(two, ids, "cornerRadius", "3", bounds);
    assert.ok(edit && typeof edit !== "string");
    assert.equal(edit.operations.length, 2);
    const same = applyAll(two, edit.operations).document;
    assert.equal(corners(same)?.value, "3");
    assert.equal(fieldEdit(same, ids, "cornerRadius", "3", bounds), null);
    assert.match(
      String(fieldEdit(same, ids, "cornerRadius", "-1", bounds)),
      /corner|0/,
    );
  });

  it("leaves the pictures of a selection out of its colours", () => {
    const photo = (id: string): Picture => ({
      id,
      kind: "image",
      name: id,
      transform: [1, 0, 0, 1, 10, 20],
      style: { fill: null, stroke: null, strokeWidth: 0 },
      process: null,
      width: 40,
      height: 30,
      src: "data:image/png;base64,AAAA",
    });
    const document = applyAll(
      welcome,
      ["one", "two"].map((id) => ({
        type: "add-object" as const,
        layer: "engrave",
        index: 0,
        object: photo(id),
      })),
    ).document;
    const keys = (ids: string[]) =>
      inspect(document, ids, bounds).fields.map((each) => each.key);
    assert.ok(!keys(["one", "two"]).includes("fill"));
    assert.ok(keys(["one", "frame"]).includes("fill"));
    const edit = fieldEdit(
      document,
      ["one", "frame"],
      "stroke",
      "#ff0000",
      bounds,
    );
    assert.deepEqual(
      (edit as Edit).operations.map((each) => "id" in each && each.id),
      ["frame"],
    );
    assert.equal(
      fieldEdit(document, ["one", "two"], "stroke", "#ff0000", bounds),
      null,
    );
  });

  it("says what a field takes when the value doesn't fit", () => {
    const refused = (key: Parameters<typeof fieldEdit>[2], typed: string) =>
      fieldEdit(welcome, ["frame"], key, typed, bounds);
    assert.match(String(refused("fill", "red")), /#rrggbb/);
    assert.match(String(refused("x", "left")), /number of mm/);
    assert.match(String(refused("strokeWidth", "-1")), /0 mm wide/);
    assert.match(String(refused("cornerRadius", "-1")), /0 mm round/);
    assert.match(String(refused("width", "0")), /more than 0 mm/);
  });

  it("shows the artboard without a selection: its size, the machines, turn and fit", () => {
    const inspection = inspect(welcome, [], bounds, "de");
    assert.equal(inspection.title, "Arbeitsfläche");
    assert.equal(inspection.detail, "300 × 200 mm");
    assert.deepEqual(
      inspection.fields.map((each) => [each.key, each.label, each.value]),
      [
        ["artboardWidth", "B", "300"],
        ["artboardHeight", "H", "200"],
      ],
    );
    // The working areas of the machines only, no sizes of paper.
    assert.deepEqual(
      inspection.actions?.map((action) => [action.act, action.pressed]),
      [
        ["machine:x1", false],
        ["machine:c1", false],
        ["machine:o1", false],
        ["machine:o1-small", false],
        ["machine:o1-rotary", false],
        ["machine:x1-rotary", false],
        ["machine:x1-crystal", false],
        ["save-machine", undefined],
        ["swap", undefined],
        ["fit", undefined],
      ],
    );
    const html = inspectorHtml(inspection, "de");
    // A list, in which none of them is chosen yet.
    assert.match(
      html,
      /<select name="machine"><option value="" selected disabled>Keine: eigene Größe<\/option><option value="machine:x1" data-act="machine:x1" title="Die Arbeitsfläche zum Arbeitsbereich des xTool X1 machen: 615 × 320 mm[^"]*">X1<\/option>/,
    );
    assert.match(html, /data-act="machine:c1"[^>]*>C1<\/option>/);
    // The O1 by its board, in the language of the window.
    assert.match(
      html,
      /data-act="machine:o1-small" title="Die Arbeitsfläche zum Arbeitsbereich des xTool O1 · kleine Platte machen: 330 × 122 mm[^"]*">O1 · kleine Platte<\/option>/,
    );
    assert.match(html, /data-act="machine:o1-rotary"[^>]*>O1 · Drehaufsatz</);
    // With the materials beside it, as the window gives them.
    assert.doesNotMatch(html, /name="sheet-material"/);
    assert.match(
      inspectorHtml(
        { ...inspection, materials: '<option value="birch-3">Birke</option>' },
        "de",
      ),
      /<select name="sheet-material" data-picker title="[^"]+"><option value="birch-3">Birke</,
    );
    assert.doesNotMatch(html, /preset:|>A4<|>A3</);
    assert.match(
      html,
      /data-act="swap" title="Breite und Höhe tauschen: Hoch- oder Querformat">Hoch ⇄ quer</,
    );
    assert.match(html, /An Inhalt anpassen \(5 mm Rand\)/);
    assert.match(html, /Die Fläche drumherum ist unbegrenzt/);
    // An artboard of the size of A4, turned or not, presses no button.
    for (const artboard of [
      { width: 210, height: 297 },
      { width: 297, height: 210 },
    ]) {
      const paper = applyAll(welcome, [
        { type: "set-artboard", artboard },
      ]).document;
      assert.ok(
        !inspect(paper, [], bounds).actions?.some((action) => action.pressed),
      );
    }
  });

  it("sets the size of the artboard as typed, with a comma, in one step", () => {
    const typed = (key: "artboardWidth" | "artboardHeight", value: string) =>
      fieldEdit(welcome, [], key, value, bounds, "de");
    assert.deepEqual(typed("artboardWidth", "420,5"), {
      label: "Set the artboard to 420.5 × 200 mm",
      operations: [
        { type: "set-artboard", artboard: { width: 420.5, height: 200 } },
      ],
    });
    assert.deepEqual(after(typed("artboardHeight", "150")).artboard, {
      width: 300,
      height: 150,
    });
    assert.equal(typed("artboardWidth", "300"), null);
    assert.match(String(typed("artboardWidth", "0")), /mehr als 0 mm/);
    // Rounded to a hundredth, it would be none, which no drawing takes.
    assert.match(String(typed("artboardWidth", "0,004")), /mehr als 0 mm/);
    assert.match(String(typed("artboardHeight", "breit")), /Zahl/);
    assert.equal(artboardEdit(welcome, 300.001, 200), null);
  });

  it("lays the artboard round a cup on the O1's rotary attachment by its diameters and handle", () => {
    const set = (act: string, document: Document = welcome) =>
      applyAll(document, actionEdit(document, act, bounds)?.operations ?? [])
        .document;
    // The rotary attachment takes a straight cup of 100 mm until told otherwise.
    const rotary = set("machine:o1-rotary");
    assert.deepEqual(rotary.artboard, {
      width: 314.16,
      height: 150,
      machine: "o1-rotary",
    });
    const shown = inspect(rotary, [], bounds, "de");
    assert.deepEqual(
      shown.fields.map((each) => [each.key, each.label, each.value]),
      [
        ["cupTop", "⌀ oben", "100"],
        ["cupBottom", "⌀ unten", "100"],
        ["cupHandle", "Griff", "0"],
        ["artboardHeight", "H", "150"],
      ],
    );
    // A picture that goes all the way round it, and its size is the cup's: no turn, no fit.
    assert.ok(shown.actions?.some((action) => action.act === "wrap-picture"));
    assert.ok(
      !shown.actions?.some(
        (action) => action.act === "swap" || action.act === "fit",
      ),
    );
    const typed = (
      document: Document,
      key: "cupTop" | "cupBottom" | "cupHandle" | "artboardHeight",
      value: string,
    ) => fieldEdit(document, [], key, value, bounds, "de");
    const tapered = after(typed(rotary, "cupBottom", "67,1"));
    assert.deepEqual(tapered.artboard, {
      width: 314.16,
      height: 150,
      machine: "o1-rotary",
      cup: { top: 100, bottom: 67.1, handle: 0 },
    });
    assert.equal(
      (typed(rotary, "cupBottom", "67,1") as Edit).label,
      "Lay the artboard round a cup of 100/67.1 mm",
    );
    assert.match(
      inspect(tapered, [], bounds, "de").detail ?? "",
      /314,16 × 150 mm · xTool O1 · Drehaufsatz · am schmalen Ende 33 % schmaler/,
    );
    // A handle takes its part of the width; the length keeps the cup.
    const mug = after(typed(tapered, "cupHandle", "90"));
    assert.equal(mug.artboard.width, 235.62);
    const longer = after(typed(mug, "artboardHeight", "95"));
    assert.deepEqual(longer.artboard.cup, {
      top: 100,
      bottom: 67.1,
      handle: 90,
    });
    assert.equal(longer.artboard.height, 95);
    assert.equal(
      (typed(rotary, "cupTop", "100") as Edit | null) === null,
      false,
    );
    assert.equal(typed(tapered, "cupBottom", "67,1"), null);
    assert.match(String(typed(rotary, "cupTop", "5")), /10 bis 300 mm/);
    assert.match(String(typed(rotary, "cupHandle", "rund")), /Zahl/);
    // Another machine leaves the cup behind.
    assert.equal(set("machine:o1", longer).artboard.cup, undefined);
  });

  it("turns the artboard, and takes no size of paper any more", () => {
    const set = (act: string, document: Document = welcome) =>
      applyAll(document, actionEdit(document, act, bounds)?.operations ?? [])
        .document.artboard;
    assert.deepEqual(set("swap"), { width: 200, height: 300 });
    const portrait = applyAll(welcome, [
      { type: "set-artboard", artboard: { width: 100, height: 200 } },
    ]).document;
    assert.deepEqual(set("swap", portrait), { width: 200, height: 100 });
    // The sizes of paper that the artboard once offered do nothing now.
    for (const act of ["preset:A4", "preset:A3", "preset:300 × 200"]) {
      assert.equal(actionEdit(welcome, act, bounds), null);
      assert.equal(actionEdit(portrait, act, bounds), null);
    }
    assert.equal(actionEdit(welcome, "nothing", bounds), null);
  });

  it("makes the artboard the working area of a machine, and keeps the user's own", () => {
    const set = (act: string, document: Document = welcome) =>
      applyAll(document, actionEdit(document, act, bounds)?.operations ?? [])
        .document;
    // A machine's area lies as the machine does, and turns with the artboard; another
    // machine takes its place.
    const x1 = set("machine:x1");
    assert.deepEqual(x1.artboard, { width: 615, height: 320, machine: "x1" });
    assert.equal(actionEdit(x1, "machine:x1", bounds), null);
    assert.equal(actionEdit(x1, "preset:A4", bounds), null);
    assert.deepEqual(set("swap", x1).artboard, {
      width: 320,
      height: 615,
      machine: "x1",
    });
    assert.equal(set("machine:c1", x1).artboard.machine, "c1");
    const shown = inspect(x1, [], bounds, "de");
    assert.equal(shown.detail, "615 × 320 mm · xTool X1");
    assert.deepEqual(
      shown.actions
        ?.filter((action) => action.pressed !== undefined)
        .map((action) => [action.act, action.pressed]),
      [
        ["machine:x1", true],
        ["machine:c1", false],
        ["machine:o1", false],
        ["machine:o1-small", false],
        ["machine:o1-rotary", false],
        ["machine:x1-rotary", false],
        ["machine:x1-crystal", false],
      ],
    );
    assert.ok(!shown.actions?.some((action) => action.act === "save-machine"));
    // Saved as the user's own, with its name, finest detail and lines to change.
    const saved = ownMachineChange(welcome, "save-machine", [], "Mine");
    assert.ok(saved);
    const [mine] = saved.machines;
    assert.equal(mine?.id, "own-1");
    const named = applyAll(welcome, saved.edit?.operations ?? []).document;
    assert.deepEqual(named.artboard, {
      width: 300,
      height: 200,
      machine: "own-1",
    });
    const own = inspect(
      named,
      [],
      bounds,
      "en",
      "2",
      undefined,
      "5",
      "2",
      undefined,
      saved.machines,
    );
    assert.deepEqual(
      own.fields.map((each) => [each.key, each.value]),
      [
        ["artboardWidth", "300"],
        ["artboardHeight", "200"],
        ["machineName", "Mine"],
        ["machineFinest", "0.1"],
        ["machineLines", "10"],
      ],
    );
    // Its name takes no arrows of a number, which its other fields have, and the button
    // that deletes it says so, as each button does.
    const ownHtml = inspectorHtml(own);
    assert.match(
      ownHtml,
      /data-act="remove-machine" title="Delete this machine of yours; the artboard keeps its size">/,
    );
    assert.match(
      inspectorHtml({ ...own, actions: [{ act: "new", label: "New" }] }),
      /<button type="button" data-act="new">New<\/button>/,
    );
    assert.doesNotMatch(ownHtml, /<input name="machineName"[^>]*inputmode/);
    assert.match(ownHtml, /<input name="machineLines"[^>]*inputmode/);
    assert.deepEqual(
      own.actions?.map((action) => [action.act, action.pressed]),
      [
        ["machine:x1", false],
        ["machine:c1", false],
        ["machine:o1", false],
        ["machine:o1-small", false],
        ["machine:o1-rotary", false],
        ["machine:x1-rotary", false],
        ["machine:x1-crystal", false],
        ["machine:own-1", true],
        ["remove-machine", undefined],
        ["swap", undefined],
        ["fit", undefined],
      ],
    );
    assert.deepEqual(
      applyAll(
        welcome,
        actionEdit(welcome, "machine:own-1", bounds, saved.machines)
          ?.operations ?? [],
      ).document.artboard,
      { width: 300, height: 200, machine: "own-1" },
    );
    const field = (
      key: "machineName" | "machineFinest" | "machineLines",
      value: string,
    ) => ownMachineField(named, saved.machines, key, value, "de");
    assert.equal(
      (field("machineName", " Werkstatt ") as Machine[])[0]?.name,
      "Werkstatt",
    );
    assert.equal(
      (field("machineFinest", "0,15") as Machine[])[0]?.finest,
      0.15,
    );
    assert.equal((field("machineLines", "12") as Machine[])[0]?.linesPerMm, 12);
    assert.match(String(field("machineName", " ")), /1 bis 60 Zeichen/);
    assert.match(
      String(field("machineName", "x".repeat(61))),
      /1 bis 60 Zeichen/,
    );
    assert.match(String(field("machineFinest", "20")), /0,01 bis 10/);
    assert.match(String(field("machineLines", "viele")), /1 bis 50/);
    // Another machine of the user's own stays as it is.
    const other = {
      ...(mine as NonNullable<typeof mine>),
      id: "own-2",
      name: "Other",
    };
    assert.deepEqual(
      (
        ownMachineField(
          named,
          [...saved.machines, other],
          "machineLines",
          "20",
          "en",
        ) as { id: string; linesPerMm: number }[]
      ).map((each) => [each.id, each.linesPerMm]),
      [
        ["own-1", 20],
        ["own-2", 10],
      ],
    );
    // Removed, the artboard names none; the most machines kept, no more are saved.
    const removed = ownMachineChange(
      named,
      "remove-machine",
      saved.machines,
      "",
    );
    assert.deepEqual(removed?.machines, []);
    assert.deepEqual(
      applyAll(named, removed?.edit?.operations ?? []).document.artboard,
      { width: 300, height: 200 },
    );
    const many = Array.from({ length: 20 }, (_, at) => ({
      ...other,
      id: `own-${at + 1}`,
    }));
    assert.equal(ownMachineChange(welcome, "save-machine", many, "More"), null);
    assert.equal(ownMachineChange(welcome, "swap", [], ""), null);
  });

  it("fits the artboard around every object with a margin, moving them in", () => {
    const edit = fitEdit(welcome, bounds);
    assert.ok(edit);
    assert.equal(edit.label, "Fit the artboard to the content");
    const fitted = applyAll(welcome, edit.operations).document;
    // The frame spans 20…280 × 20…180 and holds the rest: 260 × 160 and 5 mm around.
    assert.deepEqual(fitted.artboard, { width: 270, height: 170 });
    assert.deepEqual(fitted.objects.frame?.transform, [1, 0, 0, 1, 5, 5]);
    // Fitted once, it fits.
    assert.equal(fitEdit(fitted, bounds), null);
    // Only the size changes where the content starts at the margin already.
    const wide = applyAll(fitted, [
      { type: "set-artboard", artboard: { width: 500, height: 170 } },
    ]).document;
    assert.deepEqual(fitEdit(wide, bounds)?.operations, [
      { type: "set-artboard", artboard: { width: 270, height: 170 } },
    ]);
    // Only the objects move where the size fits already.
    const shifted = applyAll(
      fitted,
      Object.values(fitted.objects).map((object) => {
        const [a, b, c, d, e, f] = object.transform;
        return {
          type: "update-object" as const,
          id: object.id,
          patch: { transform: [a, b, c, d, e + 2, f] as const },
        };
      }),
    ).document;
    assert.ok(
      fitEdit(shifted, bounds)?.operations.every(
        (operation) => operation.type === "update-object",
      ),
    );
    const empty = createDocument();
    assert.equal(fitEdit(empty, bounds), null);
    assert.equal(actionEdit(welcome, "fit", bounds)?.label, edit.label);
  });

  it("scales a path or several objects by the size of their box", () => {
    const scaled: string[] = [];
    const transformPath = (d: string, matrix: readonly number[]) => {
      scaled.push(matrix.join(","));
      return `${d} Z`;
    };
    // The star's box is 100 × 90 at 40, 50: 200 wide from its left edge.
    const wide = fieldEdit(
      welcome,
      ["star"],
      "width",
      "200",
      bounds,
      "en",
      transformPath,
    );
    assert.equal((wide as Edit).label, "Scale Star");
    assert.deepEqual(scaled, ["2,0,0,1,0,0"]);
    assert.equal(after(wide).objects.star?.transform[4], 40);
    // Without CanvasKit, the scale stays in the transform of the path.
    const narrow = after(fieldEdit(welcome, ["star"], "width", "50", bounds));
    assert.equal(narrow.objects.star?.transform[0], 0.5);
    const both = after(
      fieldEdit(welcome, ["frame", "circle"], "height", "80", bounds),
    );
    const frame = both.objects.frame;
    assert.ok(frame?.kind === "rect");
    assert.equal(frame.height, 80);
    assert.match(
      String(fieldEdit(welcome, ["star"], "height", "0", bounds)),
      /more than 0 mm/,
    );
  });

  it("shows the gradient of one shape, and a fill colour takes its place", () => {
    const gradient = {
      kind: "linear" as const,
      angle: 45,
      stops: [
        { offset: 0, color: "#ffff00" },
        { offset: 1, color: "#800080" },
      ],
    };
    const shaded = applyAll(welcome, [
      {
        type: "update-object",
        id: "frame",
        patch: {
          style: { fill: "#ffff00", stroke: null, strokeWidth: 0, gradient },
        },
      },
    ]).document;
    const inspection = inspect(shaded, ["frame"], bounds);
    assert.deepEqual(inspection.gradient, { value: gradient });
    assert.equal(
      inspect(welcome, ["frame", "circle"], bounds).gradient,
      undefined,
    );
    assert.deepEqual(inspect(welcome, ["title"], bounds).gradient, {
      value: null,
    });
    const html = inspectorHtml(inspection, "en", 1);
    assert.match(html, /<div class="gradient-bar"/);
    assert.match(html, /data-pick="stop" data-color="#800080"/);
    // The same colour as the fill still takes the gradient away.
    const plain = fieldEdit(shaded, ["frame"], "fill", "#ffff00", bounds);
    const after = applyAll(shaded, (plain as Edit).operations).document;
    assert.deepEqual(after.objects.frame?.style, {
      fill: "#ffff00",
      stroke: null,
      strokeWidth: 0,
      gradient: null,
    });
    assert.match(
      colorPickerHtml("stop", "#FF0000"),
      /aria-label="The colour of the marker"/,
    );
  });

  it("turns an object to the angle typed, about the middle of its box", () => {
    const turned = after(
      fieldEdit(welcome, ["frame"], "rotation", "90", bounds),
    );
    const frame = turned.objects.frame;
    assert.ok(frame?.kind === "rect");
    assert.deepEqual(frame.transform, [0, 1, -1, 0, 230, -30]);
    assert.equal(values(["frame"]).rotation, "0");
    assert.equal(
      inspect(turned, ["frame"], bounds).fields.find(
        (each) => each.key === "rotation",
      )?.value,
      "90",
    );
    // 270 is the same as -90: the shorter way round.
    const back = fieldEdit(welcome, ["frame"], "rotation", "270", bounds);
    assert.equal((back as Edit).label, "Rotate Frame by -90°");
    assert.match(
      inspectorHtml(inspect(welcome, ["frame"], bounds)),
      /<input name="rotation" value="0" spellcheck="false" autocomplete="off" inputmode="decimal"><span class="unit">°<\/span>/,
    );
  });
});

/** A PNG of the size in pixels, as a data URL: its signature and its header, enough to read its size. */
function pngUrl(width: number, height: number): string {
  const u32 = (value: number) => [
    (value >>> 24) & 255,
    (value >>> 16) & 255,
    (value >>> 8) & 255,
    value & 255,
  ];
  const ascii = (type: string) =>
    type.split("").map((character) => character.charCodeAt(0));
  const bytes = [
    ...[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    ...u32(13),
    ...ascii("IHDR"),
    ...u32(width),
    ...u32(height),
    ...[8, 6, 0, 0, 0],
    ...u32(0),
    ...u32(0),
    ...ascii("IEND"),
    ...u32(0),
  ];
  return `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`;
}

describe("a picture too coarse for its size", () => {
  /** The welcome drawing with a photo of 40 × 30 mm of those pixels, done by the process. */
  const withPhoto = (
    width: number,
    height: number,
    process: Picture["process"],
    extra: Partial<Picture> = {},
  ) =>
    applyAll(welcome, [
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: {
          id: "photo",
          kind: "image",
          name: "Photo",
          transform: [1, 0, 0, 1, 10, 20],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process,
          width: 40,
          height: 30,
          src: pngUrl(width, height),
          ...extra,
        },
      },
    ]).document;

  it("warns of an engraved picture with too few pixels, and offers to bring it to 500 PPI", () => {
    const inspection = inspect(
      withPhoto(200, 150, "engrave-raster"),
      ["photo"],
      bounds,
    );
    assert.deepEqual(inspection.warning, {
      text: "Too coarse for its size: 127 dpi, the laser needs about 254 dpi.",
      act: "ppi",
      label: "Bring to 500 PPI",
    });
    assert.deepEqual(inspection.ppi, { text: "127 PPI" });
    assert.ok(
      inspectorHtml(inspection).includes(
        '</form><div class="inspector-ppi" role="status"><span class="inspector-ppi-text">127 PPI</span></div>' +
          '<div class="inspector-warning" role="status">' +
          '<p class="inspector-warning-text">Too coarse for its size: 127 dpi, the laser needs about 254 dpi.</p>' +
          '<button type="button" class="inspector-warning-button" data-act="ppi">Bring to 500 PPI</button></div>',
      ),
    );
  });

  it("offers the same for a picture far too coarse, in German too", () => {
    const inspection = inspect(
      withPhoto(50, 38, "engrave-raster"),
      ["photo"],
      bounds,
      "de",
    );
    assert.deepEqual(inspection.warning, {
      text: "Zu grob für diese Größe: 32 dpi, der Laser braucht etwa 254 dpi.",
      act: "ppi",
      label: "Auf 500 PPI bringen",
    });
    assert.match(
      inspectorHtml(inspection, "de"),
      /data-act="ppi">Auf 500 PPI bringen<\/button><\/div>/,
    );
  });

  it("warns of a printed picture by what a sharp print needs", () => {
    assert.deepEqual(
      inspect(withPhoto(200, 150, "print-and-cut"), ["photo"], bounds).warning,
      {
        text: "Too coarse to print sharp: 127 dpi, the print needs about 300 dpi.",
        act: "ppi",
        label: "Bring to 500 PPI",
      },
    );
  });

  it("says nothing of a picture sharp enough, nor of one that isn't engraved in raster", () => {
    for (const [width, height, process] of [
      [400, 300, "engrave-raster"],
      [50, 38, "engrave-vector"],
      [50, 38, null],
    ] as const) {
      const inspection = inspect(
        withPhoto(width, height, process),
        ["photo"],
        bounds,
      );
      assert.equal(inspection.warning, undefined, `${width} ${process}`);
      assert.doesNotMatch(inspectorHtml(inspection), /inspector-warning/);
    }
  });

  it("shows the pixels per inch of a photo, with the button that keeps it at 500", () => {
    const inspection = inspect(
      withPhoto(400, 300, "engrave-raster"),
      ["photo"],
      bounds,
    );
    assert.deepEqual(inspection.ppi, { text: "254 PPI", act: "ppi" });
    assert.ok(
      inspectorHtml(inspection).includes(
        '<div class="inspector-ppi" role="status"><span class="inspector-ppi-text">254 PPI</span>' +
          '<button type="button" class="inspector-ppi-button" data-act="ppi" title="',
      ),
    );
    assert.match(
      inspectorHtml(inspection),
      />Bring to 500 PPI<\/button><\/div>/,
    );
  });

  it("says that a picture keeps 500 PPI, or is being brought there, and warns of none", () => {
    const kept = inspect(
      withPhoto(787, 591, "engrave-raster", { unscaled: pngUrl(20, 15) }),
      ["photo"],
      bounds,
      "de",
    );
    assert.deepEqual(kept.ppi, {
      text: "500 PPI, bleibt beim Skalieren bei 500",
    });
    assert.equal(kept.warning, undefined);
    assert.doesNotMatch(inspectorHtml(kept, "de"), /inspector-ppi-button/);
    // Engraved, by the pixels before the engraving.
    const engraved = inspect(
      withPhoto(20, 15, "engrave-raster", {
        original: pngUrl(787, 591),
        unscaled: pngUrl(20, 15),
      }),
      ["photo"],
      bounds,
    );
    assert.deepEqual(engraved.ppi, {
      text: "500 PPI, kept at 500 when its size changes",
    });
    const making = inspect(
      withPhoto(20, 15, "engrave-raster", { unscaled: pngUrl(20, 15) }),
      ["photo"],
      bounds,
    );
    assert.deepEqual(making.ppi, { text: "13 PPI, being brought to 500" });
    assert.equal(making.warning, undefined);
  });

  it("says that a picture too large for 500 PPI keeps as many as it can", () => {
    const huge = applyAll(
      withPhoto(20, 15, null, { unscaled: pngUrl(20, 15) }),
      [
        {
          type: "update-object",
          id: "photo",
          patch: {
            width: 1000,
            height: 750,
            src: pngUrl(8165, 6124),
            unscaled: pngUrl(20, 15),
          },
        },
      ],
    ).document;
    assert.deepEqual(inspect(huge, ["photo"], bounds).ppi, {
      text: "207 PPI, as many as a picture this large can keep",
    });
  });

  it("shows no pixels per inch of a picture that it can't read", () => {
    const unread = applyAll(welcome, [
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: {
          id: "photo",
          kind: "image",
          name: "Photo",
          transform: [1, 0, 0, 1, 10, 20],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 40,
          height: 30,
          src: "data:image/png;base64,AAAA",
        },
      },
    ]).document;
    assert.equal(inspect(unread, ["photo"], bounds).ppi, undefined);
  });
});
