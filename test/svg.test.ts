import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { documentSvg, svgNumber } from "../src/shared/document/svg.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

describe("the SVG for xTool Studio", () => {
  it("measures the page in mm, with the artboard as its view", () => {
    const { svg, skipped } = documentSvg(welcomeDocument());
    assert.match(
      svg,
      /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="300mm" height="200mm" viewBox="0 0 300 200">\n/,
    );
    assert.ok(svg.endsWith("</svg>\n"));
    assert.deepEqual(skipped, []);
    // Text goes out as its outline.
    assert.match(
      svg,
      /<path id="title" data-name="Title" transform="translate\(30 26\)" fill="#212529" stroke="none" d="M2\.168 11\.625/,
    );
  });

  it("groups each layer from the bottom up, with its name and process", () => {
    const { svg } = documentSvg(welcomeDocument());
    const cut = svg.indexOf(
      '<g id="layer-1" data-name="Cut" data-process="cut">',
    );
    const engrave = svg.indexOf(
      '<g id="engrave" data-name="Engrave" data-process="engrave-vector">',
    );
    assert.ok(cut > 0 && engrave > cut);
    assert.match(
      svg,
      /<rect id="frame" data-name="Frame" transform="translate\(20 20\)" fill="none" stroke="#d6336c" stroke-width="0\.1" width="260" height="160" rx="8" ry="8"\/>/,
    );
    assert.match(
      svg,
      /<ellipse id="circle" data-name="Circle" transform="translate\(210 100\)" fill="#f59f00" stroke="#000000" stroke-width="0\.5" rx="40" ry="40"\/>/,
    );
    assert.match(
      svg,
      /<path id="star" data-name="Star" transform="translate\(40 50\)" fill="#1c7ed6" stroke="none" d="M/,
    );
  });

  it("keeps corners round that are rounder than half of a side, as the canvas draws them", () => {
    const { svg } = documentSvg(
      applyAll(createDocument(), [
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: {
            id: "slot",
            kind: "rect",
            name: "Slot",
            transform: [1, 0, 0, 1, 0, 0],
            style: DEFAULT_STYLE,
            process: null,
            width: 40,
            height: 10,
            cornerRadius: 12,
          },
        },
      ]).document,
    );
    assert.match(svg, /width="40" height="10" rx="5" ry="5"/);
  });

  it("leaves hidden layers out, and names an own process, a turn and odd names safely", () => {
    let document: Document = createDocument({ width: 100.5, height: 50 });
    document = applyAll(document, [
      {
        type: "add-layer",
        layer: {
          id: "hidden",
          name: "Hidden",
          visible: false,
          locked: false,
          process: "cut",
          objects: [],
        },
        index: 1,
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "a",
          kind: "rect",
          name: '<b>"A" & co</b>',
          transform: [0, 1, -1, 0, 10, 0],
          style: DEFAULT_STYLE,
          process: "score",
          width: 1 / 3,
          height: 2,
          cornerRadius: 0,
        },
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 1,
        object: {
          id: "b",
          kind: "ellipse",
          name: "B",
          transform: [1, 0, 0, 1, 0, 0],
          style: DEFAULT_STYLE,
          process: "none",
          radiusX: 1,
          radiusY: 2,
        },
      },
      {
        type: "add-object",
        layer: "hidden",
        index: 0,
        object: {
          id: "c",
          kind: "path",
          name: "C",
          transform: [1, 0, 0, 1, 0, 0],
          style: DEFAULT_STYLE,
          process: null,
          d: "M0 0L1 1",
        },
      },
    ]).document;
    const { svg, skipped } = documentSvg(document);
    assert.match(svg, /width="100\.5mm" height="50mm" viewBox="0 0 100\.5 50"/);
    assert.ok(!svg.includes("Hidden"));
    assert.ok(!svg.includes('id="c"'));
    assert.match(
      svg,
      /<rect id="a" data-name="&lt;b&gt;&quot;A&quot; &amp; co&lt;\/b&gt;" data-process="score" transform="matrix\(0 1 -1 0 10 0\)" fill="none" stroke="#000000" stroke-width="0\.1" width="0\.3333" height="2"\/>/,
    );
    // The process of its layer it doesn't repeat; without a transform it has none.
    assert.match(svg, /<ellipse id="b" data-name="B" fill="none"/);
    assert.deepEqual(skipped, []);
  });

  it("writes numbers to a ten-thousandth of a mm, without a negative zero", () => {
    assert.equal(svgNumber(1.23456), "1.2346");
    assert.equal(svgNumber(-0.00001), "0");
    assert.equal(svgNumber(12), "12");
  });
});
