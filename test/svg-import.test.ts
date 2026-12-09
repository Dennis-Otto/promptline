import assert from "node:assert/strict";
import { describe, it } from "node:test";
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
  <polygon points="1 2"/>
  <rect width="96" height="96" fill="url(#g)"/>
  <unknown/>
</svg>
<rect width="9" height="9"/>`);
    assert.equal(size, null);
    assert.deepEqual(skipped, ["text", "image", "use"]);
    // One unit is a pixel at 96 per inch: 96 of them make an inch.
    assert.deepEqual(
      shapes.map(
        (shape) => shape.kind === "rect" && [shape.width, shape.style.fill],
      ),
      [[25.4, "#000000"]],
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
