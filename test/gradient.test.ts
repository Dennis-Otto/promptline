import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  gradientEdit,
  gradientEditorHtml,
  movedStop,
  recolored,
  reversed,
  startGradient,
  stopStep,
  withoutStop,
  withStopAt,
} from "../src/renderer/gradient-editor.ts";
import {
  colorAt,
  type Gradient,
  gradientGeometry,
  gradientProblem,
  localBox,
  MAX_STOPS,
  sortedStops,
} from "../src/shared/document/gradient.ts";
import {
  DEFAULT_STYLE,
  type Document,
  DocumentError,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { documentSvg } from "../src/shared/document/svg.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const black: Gradient = {
  kind: "linear",
  angle: 0,
  stops: [
    { offset: 0, color: "#000000" },
    { offset: 1, color: "#ffffff" },
  ],
};
const welcome = welcomeDocument();
const object = (id: string, document: Document = welcome) =>
  document.objects[id] as DrawObject;

describe("gradients", () => {
  it("are linear or radial, with an angle and 2 to 16 stops of colours", () => {
    assert.equal(gradientProblem(black), null);
    assert.equal(
      gradientProblem({ ...black, kind: "conic" }),
      "its kind is linear or radial",
    );
    assert.match(String(gradientProblem({ ...black, angle: "0" })), /degrees/);
    assert.match(String(gradientProblem({ ...black, stops: [] })), /2 to 16/);
    assert.match(
      String(
        gradientProblem({
          ...black,
          stops: Array.from({ length: MAX_STOPS + 1 }, () => black.stops[0]),
        }),
      ),
      /2 to 16/,
    );
    for (const stop of [
      { offset: 2, color: "#000000" },
      { offset: 0, color: "red" },
      null,
    ]) {
      assert.match(
        String(gradientProblem({ ...black, stops: [stop, black.stops[1]] })),
        /each stop/,
      );
    }
    assert.match(String(gradientProblem(null)), /kind/);
    // The document refuses a broken one, and takes a good one or none.
    const set = (gradient: unknown) =>
      applyAll(welcome, [
        {
          type: "update-object",
          id: "frame",
          patch: { style: { ...DEFAULT_STYLE, gradient } as never },
        },
      ]);
    assert.throws(() => set({ kind: "x" }), DocumentError);
    assert.doesNotThrow(() => set(black));
    assert.doesNotThrow(() => set(null));
  });

  it("run over the box of the shape, from edge to edge in their direction", () => {
    const frame = object("frame");
    assert.deepEqual(localBox(frame), [0, 0, 260, 160]);
    assert.deepEqual(gradientGeometry(frame, black), {
      kind: "linear",
      start: [0, 80],
      end: [260, 80],
    });
    const down = gradientGeometry(frame, { ...black, angle: 90 });
    assert.ok(down?.kind === "linear");
    assert.deepEqual(
      down.start.map((value) => Math.round(value) + 0),
      [130, 0],
    );
    assert.deepEqual(down.end.map(Math.round), [130, 160]);
    const circle = object("circle");
    assert.deepEqual(localBox(circle), [-40, -40, 40, 40]);
    const radial = gradientGeometry(circle, { ...black, kind: "radial" });
    assert.ok(radial?.kind === "radial");
    assert.deepEqual(radial.centre, [0, 0]);
    assert.equal(Math.round(radial.radius * 100) / 100, 56.57);
    assert.ok(localBox(object("star")));
    assert.ok(localBox(object("title")));
    const { d: _outline, ...bare } = object("title") as DrawObject & {
      d: string;
    };
    assert.equal(localBox(bare as DrawObject), null);
    assert.equal(gradientGeometry(bare as DrawObject, black), null);
    // A shape without width or height still has a gradient that runs somewhere.
    const dot = { ...frame, kind: "path", d: "M5 5" } as DrawObject;
    assert.deepEqual(gradientGeometry(dot, black), {
      kind: "linear",
      start: [4.5, 5],
      end: [5.5, 5],
    });
    assert.equal(
      (
        gradientGeometry(dot, { ...black, kind: "radial" }) as {
          radius: number;
        }
      ).radius,
      1,
    );
    assert.equal(
      localBox({ ...frame, kind: "path", d: "M" } as DrawObject),
      null,
    );
  });

  it("run over a path of more points than a function takes arguments", () => {
    const d = `M0 0 ${Array.from({ length: 200_000 }, (_, at) => `L${at % 50} ${at % 30}`).join(" ")} Z`;
    assert.deepEqual(
      localBox({ kind: "path", d } as DrawObject),
      [0, 0, 49, 29],
    );
  });

  it("mix the colours between their stops", () => {
    const three: Gradient = {
      ...black,
      stops: [
        { offset: 1, color: "#0000ff" },
        { offset: 0.5, color: "#ff0000" },
        { offset: 0.5, color: "#00ff00" },
        { offset: 0.2, color: "#000000" },
      ],
    };
    assert.deepEqual(
      sortedStops(three).map((stop) => stop.offset),
      [0.2, 0.5, 0.5, 1],
    );
    assert.equal(colorAt(three, 0), "#000000");
    assert.equal(colorAt(three, 1.5), "#0000ff");
    assert.equal(colorAt(three, 0.275), "#400000");
    assert.equal(colorAt(three, 0.75), "#008080");
    assert.equal(colorAt(three, 0.5), "#ff0000");
  });

  it("go into the export, in the shape's own coordinates", () => {
    const document = applyAll(welcome, [
      {
        type: "update-object",
        id: "frame",
        patch: {
          style: {
            fill: "#000000",
            stroke: null,
            strokeWidth: 0,
            gradient: black,
          },
        },
      },
      {
        type: "update-object",
        id: "circle",
        patch: {
          style: {
            fill: "#000000",
            stroke: null,
            strokeWidth: 0,
            gradient: { ...black, kind: "radial" },
          },
        },
      },
    ]).document;
    const { svg } = documentSvg(document);
    assert.match(
      svg,
      /<defs>\n {4}<linearGradient id="gradient-1" gradientUnits="userSpaceOnUse" x1="0" y1="80" x2="260" y2="80"><stop offset="0" stop-color="#000000"\/><stop offset="1" stop-color="#ffffff"\/><\/linearGradient>\n {4}<radialGradient id="gradient-2" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="56.5685">/,
    );
    assert.match(svg, /<rect id="frame"[^>]* fill="url\(#gradient-1\)"/);
    assert.match(svg, /<ellipse id="circle"[^>]* fill="url\(#gradient-2\)"/);
    assert.ok(!documentSvg(welcome).svg.includes("<defs>"));
  });
});

describe("the editor of a gradient", () => {
  it("starts from the fill, adds colours where they are, and moves them in order", () => {
    assert.deepEqual(startGradient("radial", "#ff0000").stops, [
      { offset: 0, color: "#ff0000" },
      { offset: 1, color: "#ffffff" },
    ]);
    assert.equal(startGradient("linear", null).stops[0]?.color, "#000000");
    const added = withStopAt(black, 0.25);
    assert.equal(added.index, 1);
    assert.deepEqual(added.gradient.stops[1], {
      offset: 0.25,
      color: "#404040",
    });
    const moved = movedStop(added.gradient, 1, 1.4);
    assert.equal(moved.index, 1);
    assert.deepEqual(moved.gradient.stops[1], {
      offset: 1,
      color: "#404040",
    });
    const full: Gradient = {
      ...black,
      stops: Array.from({ length: MAX_STOPS }, (_, at) => ({
        offset: at / (MAX_STOPS - 1),
        color: "#000000",
      })),
    };
    assert.equal(withStopAt(full, 0.5).index, -1);
  });

  it("moves a colour by the arrow keys, ten times as far with Shift", () => {
    assert.equal(stopStep("ArrowLeft", false), -0.01);
    assert.equal(stopStep("ArrowDown", true), -0.1);
    assert.equal(stopStep("ArrowRight", false), 0.01);
    assert.equal(stopStep("ArrowUp", true), 0.1);
    assert.equal(stopStep("Enter", false), null);
  });

  it("removes a colour while two stay, reverses, and recolours", () => {
    const three = withStopAt(black, 0.5).gradient;
    assert.deepEqual(withoutStop(three, 1), { ...black });
    assert.equal(withoutStop(black, 0), null);
    assert.deepEqual(reversed(withStopAt(black, 0.2).gradient).stops, [
      { offset: 0, color: "#ffffff" },
      { offset: 0.8, color: "#333333" },
      { offset: 1, color: "#000000" },
    ]);
    assert.equal(recolored(black, 1, "#ff0000").stops[1]?.color, "#ff0000");
  });

  it("gives the shapes a gradient in one step, the fill taking its first colour", () => {
    const edit = gradientEdit(welcome, ["frame", "circle"], black);
    assert.equal(edit?.label, "Change the gradient");
    const shaded = applyAll(welcome, edit?.operations ?? []).document;
    assert.deepEqual(object("frame", shaded).style, {
      ...object("frame").style,
      fill: "#000000",
      gradient: black,
    });
    assert.equal(gradientEdit(shaded, ["frame"], black), null);
    const plain = gradientEdit(shaded, ["frame"], null);
    assert.equal(plain?.label, "Remove the gradient");
    assert.equal(
      object("frame", applyAll(shaded, plain?.operations ?? []).document).style
        .gradient,
      null,
    );
  });

  it("shows the kind, and with a gradient its bar, its markers, its angle and its tools", () => {
    // Without a gradient, nothing: the picker of the fill begins one.
    assert.equal(gradientEditorHtml(null, null, "de"), "");
    const html = gradientEditorHtml(withStopAt(black, 0.5).gradient, 1, "de");
    assert.match(
      html,
      /<div class="gradient-bar" data-colors="#000000 0%,#808080 50%,#ffffff 100%">/,
    );
    assert.match(
      html,
      /<button type="button" class="stop" data-stop="1" data-offset="0.5" data-color="#808080" aria-pressed="true" aria-label="#808080 bei 50 %"><\/button>/,
    );
    assert.match(html, /<input name="gradientAngle" value="0"/);
    assert.match(html, /data-pick="stop" data-color="#808080"/);
    assert.match(html, /data-act="gradient:remove">Farbe entfernen/);
    const two = gradientEditorHtml({ ...black, kind: "radial" }, 0, "en");
    assert.match(two, /data-act="gradient:remove" disabled>Remove colour/);
    assert.ok(!two.includes("gradientAngle"));
    assert.ok(!gradientEditorHtml(black, null).includes("data-pick"));
  });
});
