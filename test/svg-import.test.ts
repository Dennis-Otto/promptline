import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { outlineBox } from "../src/shared/document/measure.ts";
import type { DrawObject } from "../src/shared/document/model.ts";
import { documentSvg } from "../src/shared/document/svg.ts";
import {
  importSvg,
  lengthMm,
  MAX_ELEMENTS,
  parseColor,
  parseTransform,
  scalePathData,
} from "../src/shared/document/svg-import.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

describe("lengths, colours and transforms of SVG", () => {
  it("measures lengths in mm, from every unit of CSS that a drawing takes", () => {
    assert.equal(lengthMm("10mm"), 10);
    assert.equal(lengthMm(" 2cm "), 20);
    assert.equal(lengthMm("1in"), 25.4);
    assert.equal(lengthMm("72pt"), 25.4);
    assert.equal(lengthMm("6pc"), 25.4);
    assert.equal(lengthMm("96"), 25.4);
    assert.equal(lengthMm("96px"), 25.4);
    assert.equal(lengthMm("1e1mm"), 10);
    assert.equal(lengthMm("100%"), null);
    assert.equal(lengthMm(undefined), null);
  });

  it("reads colours as #rrggbb, none as null, and gradients as unknown", () => {
    assert.equal(parseColor("#ABC"), "#aabbcc");
    assert.equal(parseColor("#D6336C"), "#d6336c");
    assert.equal(parseColor("rgb(255, 0, 10)"), "#ff000a");
    assert.equal(parseColor("rgba(100%,0%,50%,0.5)"), "#ff0080");
    assert.equal(parseColor("rgb(300,0,0)"), undefined);
    assert.equal(parseColor("Red"), "#ff0000");
    assert.equal(parseColor("none"), null);
    assert.equal(parseColor("transparent"), null);
    assert.equal(parseColor("currentColor"), "#000000");
    assert.equal(parseColor("url(#gradient)"), undefined);
    // Every name of CSS, a colour with how solid it is, and one by its hue.
    assert.equal(parseColor("tomato"), "#ff6347");
    assert.equal(parseColor("RebeccaPurple"), "#663399");
    assert.equal(parseColor("aliceblue"), "#f0f8ff");
    assert.equal(parseColor("yellowgreen"), "#9acd32");
    assert.equal(parseColor("constructor"), undefined);
    assert.equal(parseColor("#f00c"), "#ff0000");
    assert.equal(parseColor("#00ff0080"), "#00ff00");
    assert.equal(parseColor("#12345"), undefined);
    assert.equal(parseColor("hsl(0, 100%, 50%)"), "#ff0000");
    assert.equal(parseColor("hsl(210 50% 40% / 0.8)"), "#336699");
    assert.equal(parseColor("hsla(-120,100%,25%,1)"), "#000080");
    assert.equal(parseColor("hsl(10 20%)"), undefined);
    // What is wholly clear paints nothing.
    assert.equal(parseColor("#ff000000"), null);
    assert.equal(parseColor("rgba(0,0,0,0)"), null);
    assert.equal(parseColor("rgb(0 0 0 / 0%)"), null);
  });

  it("reads every kind of transform, one after the other", () => {
    assert.deepEqual(parseTransform("translate(10 20)"), [1, 0, 0, 1, 10, 20]);
    assert.deepEqual(parseTransform("translate(5)"), [1, 0, 0, 1, 5, 0]);
    assert.deepEqual(parseTransform("scale(2)"), [2, 0, 0, 2, 0, 0]);
    assert.deepEqual(parseTransform("scale(2,3)"), [2, 0, 0, 3, 0, 0]);
    assert.deepEqual(parseTransform("matrix(1,2,3,4,5,6)"), [1, 2, 3, 4, 5, 6]);
    assert.deepEqual(
      parseTransform("translate(10,0) scale(2)"),
      [2, 0, 0, 2, 10, 0],
    );
    const turned = parseTransform("rotate(90 10 10)").map(
      (value) => Math.round(value * 1000) / 1000 + 0,
    );
    assert.deepEqual(turned, [0, 1, -1, 0, 20, 0]);
    assert.equal(Math.round(parseTransform("skewX(45)")[2] * 1000) / 1000, 1);
    assert.equal(Math.round(parseTransform("skewY(45)")[1] * 1000) / 1000, 1);
    assert.deepEqual(parseTransform("matrix(2)"), [2, 0, 0, 1, 0, 0]);
    assert.deepEqual(parseTransform(undefined), [1, 0, 0, 1, 0, 0]);
    assert.deepEqual(parseTransform("bend(3)"), [1, 0, 0, 1, 0, 0]);
  });

  it("scales the lengths of path data, but not the turn or the flags of an arc", () => {
    assert.equal(
      scalePathData("M10,20 L30 40 h5 v-5 Z", 2),
      "M20 40 L60 80 h10 v-10 Z",
    );
    assert.equal(
      scalePathData("M0 0 C1 2 3 4 5 6 S7 8 9 10 Q1 1 2 2 T3 3", 0.5),
      "M0 0 C0.5 1 1.5 2 2.5 3 S3.5 4 4.5 5 Q0.5 0.5 1 1 T1.5 1.5",
    );
    assert.equal(
      scalePathData("M0 0 A10 20 30 1 0 40 50 a5,5 0 0110,10", 2),
      "M0 0 A20 40 30 1 0 80 100 a10 10 0 0 1 20 20",
    );
    // After M, more pairs are lines, as SVG reads them.
    assert.equal(scalePathData("m1 1 2 2 3 3z", 10), "m10 10 20 20 30 30 z");
    assert.equal(scalePathData("L1 1", 2), null);
    assert.equal(scalePathData("M1 1 X2 2", 2), null);
    assert.equal(scalePathData("M1", 2), null);
    assert.equal(scalePathData("M0 0 A1 1 0 2 0 1 1", 2), null);
    assert.equal(scalePathData("M0 0 Z 5", 2), null);
  });
});

describe("importing an SVG file", () => {
  it("measures the shapes in mm from the size of the file and its viewBox", () => {
    const { shapes, skipped, size } = importSvg(`<?xml version="1.0"?>
<!-- A plate -->
<!DOCTYPE svg>
<svg xmlns="http://www.w3.org/2000/svg" width="200mm" height="100mm" viewBox="0 0 400 200">
  <rect id="plate" x="10" y="20" width="100" height="50" rx="4" fill="none" stroke="#f00" stroke-width="2"/>
  <circle cx="200" cy="100" r="20" style="fill: rgb(0,0,255); stroke: none"/>
  <ellipse cx="300" cy="100" rx="40" ry="20"></ellipse>
</svg>`);
    assert.deepEqual(size, { width: 200, height: 100 });
    assert.deepEqual(skipped, []);
    assert.deepEqual(shapes, [
      {
        kind: "rect",
        name: "plate",
        transform: [1, 0, 0, 1, 5, 10],
        style: { fill: null, stroke: "#ff0000", strokeWidth: 1 },
        width: 50,
        height: 25,
        cornerRadius: 2,
      },
      {
        kind: "ellipse",
        name: "Circle 1",
        transform: [1, 0, 0, 1, 100, 50],
        style: { fill: "#0000ff", stroke: null, strokeWidth: 0.5 },
        radiusX: 10,
        radiusY: 10,
      },
      {
        kind: "ellipse",
        name: "Ellipse 1",
        transform: [1, 0, 0, 1, 150, 50],
        style: { fill: "#000000", stroke: null, strokeWidth: 0.5 },
        radiusX: 20,
        radiusY: 10,
      },
    ]);
  });

  it("takes groups with their transforms and styles, lines and polygons as paths", () => {
    const { shapes } =
      importSvg(`<svg viewBox="10 10 100 100" width="100mm" height="100mm">
  <g transform="translate(20 0)" stroke="#000" fill="#ccc" stroke-width="0.5">
    <g inkscape:label="Inner" style="fill:inherit">
      <line x1="10" y1="10" x2="20" y2="10" inkscape:label="Edge"/>
      <polyline points="10,10 20,20 30,10"/>
      <polygon points="0 0 10 0 10 10"/>
      <path d="M10 10 h5"><title>a path</title></path>
    </g>
  </g>
</svg>`);
    assert.deepEqual(
      shapes.map((shape) => [shape.kind, shape.name, shape.transform]),
      [
        ["path", "Edge", [1, 0, 0, 1, 10, -10]],
        ["path", "Line 1", [1, 0, 0, 1, 10, -10]],
        ["path", "Line 2", [1, 0, 0, 1, 10, -10]],
        ["path", "Path 1", [1, 0, 0, 1, 10, -10]],
      ],
    );
    const [line, polyline, polygon, path] = shapes;
    assert.ok(line?.kind === "path" && polyline?.kind === "path");
    assert.equal(line.d, "M10 10 L20 10");
    assert.equal(line.style.fill, null);
    assert.equal(line.style.stroke, "#000000");
    assert.equal(polyline.d, "M10 10 L20 20 L30 10");
    assert.equal(polyline.style.fill, "#cccccc");
    assert.ok(polygon?.kind === "path");
    assert.equal(polygon.d, "M0 0 L10 0 L10 10 Z");
    assert.ok(path?.kind === "path");
    assert.equal(path.d, "M10 10 h5");
  });

  it("takes the paint of the svg element itself, and the rules of the classes of its styles", () => {
    // Paint on the svg element goes to every shape inside it, as some tools write it.
    const outlined =
      importSvg(`<svg viewBox="0 0 10 10" width="10mm" fill="none" stroke="#000000" stroke-width="0.5">
  <path d="M1 1 L9 1 L9 9 Z"/>
  <circle cx="5" cy="5" r="2" fill="#ff0000"/>
</svg>`).shapes;
    assert.deepEqual(
      outlined.map((shape) => shape.style),
      [
        { fill: null, stroke: "#000000", strokeWidth: 0.5 },
        { fill: "#ff0000", stroke: "#000000", strokeWidth: 0.5 },
      ],
    );
    // Classes as Illustrator and CorelDRAW write them; other selectors are left out.
    const { shapes } = importSvg(`<svg viewBox="0 0 10 10" width="10mm">
  <defs><style><![CDATA[
    /* Illustrator */
    .cls-1, .cls-2 { fill: none; stroke: #00f }
    .cls-2 { stroke-width: 2 }
    path.cls-3, #a { fill: #f00 }
  ]]></style></defs>
  <rect class="cls-1" width="4" height="4"/>
  <rect class=" cls-1  cls-2 " width="4" height="4" style="stroke: #0f0"/>
  <rect class="cls-3" width="4" height="4"/>
  <rect width="4" height="4" fill="#ccc"/>
</svg>`);
    assert.deepEqual(
      shapes.map((shape) => [
        shape.style.fill,
        shape.style.stroke,
        shape.style.strokeWidth,
      ]),
      [
        [null, "#0000ff", 1],
        [null, "#00ff00", 2],
        ["#000000", null, 1],
        ["#cccccc", null, 1],
      ],
    );
  });

  it("leaves out what is hidden, defined, or not drawn yet, and says what that is", () => {
    const { shapes, skipped, size } = importSvg(`<svg>
  <defs><rect width="5" height="5"/></defs>
  <style>rect { fill: red }</style>
  <rect width="5" height="5" display="none"/>
  <g style="visibility:hidden"><circle r="3"/></g>
  <text x="1" y="1">Hi &amp; bye</text>
  <image href="a.png" width="1" height="1"/>
  <use href="#a"/>
  <rect width="0" height="5"/>
  <circle r="0"/>
  <path d="Q1 1"/>
  <path/>
  <path d=" "/>
  <polygon points="1 2"/>
  <rect width="96" height="96" fill="url(#g)"/>
  <unknown/>
</svg>
<rect width="9" height="9"/>`);
    assert.equal(size, null);
    // A path whose data can't be read is named, one without data draws nothing anyway.
    assert.deepEqual(skipped, ["text", "image", "use", "path"]);
    // One unit is a pixel at 96 per inch: 96 of them make an inch.
    assert.deepEqual(
      shapes.map(
        (shape) => shape.kind === "rect" && [shape.width, shape.style.fill],
      ),
      [[25.4, "#000000"]],
    );
  });

  it("draws what a use tag names again, moved, in its paint, as clones and symbols are", () => {
    const { shapes, skipped } =
      importSvg(`<svg width="100mm" height="100mm" viewBox="0 0 100 100">
  <defs>
    <g id="leaf"><rect width="4" height="2"/><circle cx="9" r="1" fill="none" stroke="red"/></g>
    <symbol id="star" viewBox="0 0 10 10"><rect width="10" height="10"/></symbol>
  </defs>
  <use href="#leaf" x="10" y="20" fill="blue"/>
  <use xlink:href="#leaf" transform="translate(50 0) scale(2)"/>
  <use href="#star" x="5" y="6" width="20" height="20"/>
  <svg id="own" x="70" y="70" width="10" height="10"><rect width="100%" height="50%"/></svg>
  <use href="#own" x="-10"/>
  <use href="#leaf" display="none"/>
</svg>`);
    assert.deepEqual(skipped, []);
    assert.deepEqual(
      shapes.map(({ kind, style, transform: [a, , , d, x, y], ...shape }) => [
        kind,
        "width" in shape
          ? [shape.width * a, shape.height * d]
          : "radiusX" in shape && shape.radiusX * a,
        x,
        y,
        style.fill,
        style.stroke,
      ]),
      [
        ["rect", [4, 2], 10, 20, "#0000ff", null],
        ["ellipse", 1, 19, 20, null, "#ff0000"],
        ["rect", [8, 4], 50, 0, "#000000", null],
        ["ellipse", 2, 68, 0, null, "#ff0000"],
        ["rect", [20, 20], 5, 6, "#000000", null],
        ["rect", [10, 5], 70, 70, "#000000", null],
        ["rect", [10, 5], 60, 70, "#000000", null],
      ],
    );
  });

  it("names a use of nothing in the file, and ends one that uses itself or draws without end", () => {
    const { shapes, skipped } = importSvg(`<svg>
  <use href="other.svg#a"/><use/><use href="#none"/>
  <g id="a"><rect width="96" height="96"/><use href="#a"/></g>
</svg>`);
    assert.equal(shapes.length, 1);
    assert.deepEqual(skipped, ["use"]);
    // One that never closes holds all that follows.
    assert.equal(
      importSvg(
        '<svg><use href="#open"/><g id="open"><rect width="96" height="96"/>',
      ).shapes.length,
      2,
    );
    // Ten of ten of ten and so on, of nothing at all, would take for ever.
    const rows = Array.from(
      { length: 9 },
      (_, at) => `<g id="g${at + 1}">${`<use href="#g${at}"/>`.repeat(10)}</g>`,
    ).join("");
    assert.throws(
      () => importSvg(`<svg><g id="g0"/>${rows}</svg>`),
      /draws more than 20000 elements, some of them again and again/,
    );
  });

  it("measures by the height where the width is a percentage, and by pixels without a size", () => {
    const tall = importSvg(
      '<svg width="100%" height="50mm" viewBox="0 0 10 5"><rect width="10" height="5"/></svg>',
    );
    assert.deepEqual(tall.size, { width: 100, height: 50 });
    assert.equal(tall.shapes[0]?.kind === "rect" && tall.shapes[0].width, 100);
    const bare = importSvg(
      '<svg viewBox="0 0 96 96"><rect width="96" height="96"/></svg>',
    );
    assert.deepEqual(bare.size, { width: 25.4, height: 25.4 });
    const none = importSvg(
      '<svg viewBox="0 0 0 0"><rect width="96" height="96"/></svg>',
    );
    assert.equal(none.size, null);
    // Entities, single quotes, a tag before the svg, and a polygon without points.
    const entity = importSvg(
      `<meta/><svg><rect id="a&#38;b&#x26;c&lt;" width="1" height="1"/><rect id='&nope;' width='1' height='1'/><polygon/></svg>`,
    );
    assert.deepEqual(
      entity.shapes.map((shape) => shape.name),
      ["a&b&c<", "&nope;"],
    );
  });

  it("leaves a shape empty whose own paint it can't read, below a group without a fill", () => {
    const { shapes } = importSvg(`<svg viewBox="0 0 10 10">
  <g fill="none" stroke="none"><rect width="5" height="5" fill="url(#g)" stroke="url(#g)"/></g>
  <g fill="#00f"><rect width="5" height="5" fill="url(#g)"/></g>
</svg>`);
    assert.deepEqual(
      shapes.map(({ style }) => [style.fill, style.stroke]),
      [
        // A line in a paint that it can't read is a line, which the laser follows.
        [null, "#000000"],
        ["#0000ff", null],
      ],
    );
  });

  /** What each shape draws, by its box on the artboard: left, top, width and height in mm. */
  const boxes = (markup: string) =>
    importSvg(markup).shapes.map((shape) => {
      const box = outlineBox({
        ...shape,
        id: "a",
        process: null,
      } as DrawObject);
      assert.ok(box);
      return [box.x, box.y, box.width, box.height].map(
        (value) => Math.round(value * 1000) / 1000 + 0,
      );
    });

  it("takes lengths with a unit and shares in % as a browser does", () => {
    // Without a viewBox, a unit of the file is a pixel, of which 96 make an inch.
    assert.deepEqual(
      boxes(`<svg width="200mm" height="100mm">
  <rect x="10mm" y="1cm" width="80mm" height="50mm"/>
  <circle cx="100mm" cy="50mm" r="10mm"/>
  <ellipse cx="50%" cy="50%" rx="10%" ry="10%"/>
  <line x1="10mm" y1="0" x2="1in" y2="96"/>
  <rect width="100%" height="100%"/>
</svg>`),
      [
        [10, 10, 80, 50],
        [90, 40, 20, 20],
        [80, 40, 40, 20],
        [10, 0, 15.4, 25.4],
        [0, 0, 200, 100],
      ],
    );
    const { shapes } =
      importSvg(`<svg width="30mm" height="40mm" viewBox="0 0 30 40">
  <circle cx="15" cy="20" r="10%" fill="none" stroke="#000" stroke-width="1%"/>
  <rect width="5" height="5" stroke-width="wide" stroke="#000"/>
</svg>`);
    const [circle, rect] = shapes;
    assert.ok(circle?.kind === "ellipse");
    // A share of both sides, as of the diagonal of 50 over the root of two.
    assert.equal(circle.radiusX, 3.5355);
    assert.equal(circle.style.strokeWidth, 0.3536);
    assert.equal(rect?.style.strokeWidth, 1);
  });

  it("keeps the size of a drawing in thousandths of a mm, or within 0 and 1, by the scale of its transforms", () => {
    const wrapped = (inside: string) =>
      `<svg width="100mm" height="100mm" viewBox="0 0 100 100">${inside}</svg>`;
    assert.deepEqual(
      boxes(
        wrapped(`<g transform="scale(0.012346)"><rect width="8000" height="4000"/></g>
<g transform="matrix(0.000264583 0 0 0.000264583 0 0)"><rect width="300000" height="100000"/></g>
<g transform="scale(0.00004)"><path d="M0 0H2000000V1000000H0Z"/></g>
<g transform="translate(5 6) scale(100 50)"><path d="M0.12345 0.23456L0.98765 0.87654"/></g>
<g transform="scale(-20 20)"><circle cx="-1" cy="1" r="0.5"/></g>`),
      ),
      [
        [0, 0, 98.768, 49.384],
        [0, 0, 79.375, 26.458],
        [0, 0, 80, 40],
        [17.345, 17.728, 86.42, 32.099],
        [10, 10, 20, 20],
      ],
    );
    // The size goes into the shape and the width of its line, the rest stays its transform.
    const [turned, flat] = importSvg(
      wrapped(
        '<g transform="rotate(30) scale(4)"><rect width="10" height="5" rx="1" stroke="#000" stroke-width="0.5"/></g><rect transform="scale(3 0)" width="5" height="5"/>',
      ),
    ).shapes;
    assert.ok(turned?.kind === "rect" && flat);
    assert.deepEqual(
      [turned.width, turned.height, turned.cornerRadius],
      [40, 20, 4],
    );
    assert.equal(turned.style.strokeWidth, 2);
    assert.equal(turned.transform[1], 0.5);
    assert.ok(Math.abs(turned.transform[0] - Math.sqrt(3) / 2) < 1e-9);
    assert.deepEqual(flat.transform.slice(0, 4), [3, 0, 0, 0]);
  });

  it("fits a drawing into its sides and an svg into its place, as preserveAspectRatio says", () => {
    const page = (preserve: string) =>
      `<svg width="100mm" height="100mm" viewBox="10 10 100 200"${preserve}><rect x="10" y="10" width="100" height="200"/></svg>`;
    assert.deepEqual(boxes(page("")), [[25, 0, 50, 100]]);
    assert.deepEqual(boxes(page(' preserveAspectRatio="xMinYMax meet"')), [
      [0, 0, 50, 100],
    ]);
    assert.deepEqual(boxes(page(' preserveAspectRatio="xMidYMax slice"')), [
      [0, -100, 100, 200],
    ]);
    assert.deepEqual(boxes(page(' preserveAspectRatio="none"')), [
      [0, 0, 100, 100],
    ]);
    // Sides rounded by the program that wrote the file stay as they were.
    assert.deepEqual(
      boxes(
        '<svg width="210mm" height="297mm" viewBox="0 0 744 1052"><rect width="744" height="1052"/></svg>',
      ),
      [[0, 0, 210, 296.936]],
    );
    assert.deepEqual(
      boxes(`<svg width="100mm" height="100mm" viewBox="0 0 100 100">
  <svg x="20" y="10%" width="50" height="50" viewBox="0 0 10 10"><rect width="10" height="100%"/></svg>
  <g transform="scale(2)"><svg x="5"><rect width="50%" height="10"/></svg></g>
  <svg viewBox="0 0 10 10"><rect width="1" height="1"/></svg>
  <rect width="3" height="3"/>
</svg>`),
      [
        [20, 10, 50, 50],
        [10, 0, 100, 20],
        [0, 0, 10, 10],
        [0, 0, 3, 3],
      ],
    );
  });

  it("draws a line in a paint that it can't read, and a character number that nothing has as it is written", () => {
    const { shapes } = importSvg(`<svg viewBox="0 0 10 10" width="10mm">
  <path id="&#x110000;" d="M0 0L5 5" fill="none" stroke="url(#shade)"/>
  <g stroke="#00f"><path d="M0 0L5 5" fill="none" stroke="color(display-p3 1 0 0)"/></g>
  <path d="M0 0L5 5" fill="none" stroke="brown"/>
</svg>`);
    assert.deepEqual(
      shapes.map(({ name, style }) => [name, style.fill, style.stroke]),
      [
        ["&#x110000;", null, "#000000"],
        ["Path 1", null, "#0000ff"],
        ["Path 2", null, "#a52a2a"],
      ],
    );
  });

  it("refuses markup without an svg, and too many elements", () => {
    assert.throws(() => importSvg("<html></html>"), /no <svg>/);
    assert.throws(
      () => importSvg(`<svg>${"<g/>".repeat(MAX_ELEMENTS)}</svg>`),
      /20000 at most/,
    );
  });

  it("takes back what Promptline exports, in the same places", () => {
    const exported = documentSvg(welcomeDocument()).svg;
    const { shapes, size } = importSvg(exported);
    assert.deepEqual(size, { width: 300, height: 200 });
    assert.deepEqual(
      shapes.map((shape) => [
        shape.name,
        shape.transform[4],
        shape.transform[5],
      ]),
      [
        ["Frame", 20, 20],
        ["Star", 40, 50],
        ["Circle", 210, 100],
        ["Title", 30, 26],
      ],
    );
  });
});
