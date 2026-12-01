import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS, type Workspace } from "../src/main/mcp/tools.ts";
import { fieldEdit, inspect } from "../src/renderer/inspector.ts";
import { documentDxf } from "../src/shared/document/dxf.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  DocumentError,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { apply, applyAll } from "../src/shared/document/operations.ts";
import { documentSvg } from "../src/shared/document/svg.ts";
import {
  MAX_TABS,
  tabbedPath,
  tabbedPolylines,
  tabsProblem,
} from "../src/shared/document/tabs.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** A square of 10 mm, its outline 40 mm long. */
const square: DrawObject = {
  id: "s",
  kind: "rect",
  name: "Square",
  transform: [1, 0, 0, 1, 0, 0],
  style: DEFAULT_STYLE,
  process: null,
  width: 10,
  height: 10,
  cornerRadius: 0,
};
const bounds = () => [0, 0, 10, 10] as const;

function withSquare(extra: Partial<DrawObject> = {}): Document {
  return apply(createDocument(), {
    type: "add-object",
    layer: "layer-1",
    index: 0,
    object: { ...square, ...extra } as DrawObject,
  }).document;
}

describe("holding tabs", () => {
  it("cut gaps evenly along a closed outline, each centred on its place", () => {
    // Two gaps of 2 mm, centred at 10 and 30 mm along the outline from its corner.
    assert.equal(
      tabbedPath(square, { count: 2, width: 2 }),
      "M10 1 L10 10 L1 10 M0 9 L0 0 L9 0",
    );
    const lines = tabbedPolylines(square, { count: 4, width: 1 });
    assert.equal(lines?.length, 4);
    assert.ok(lines?.every((line) => !line.closed));
    // An open path keeps no tabs; a gap wider than its share leaves none.
    const open: DrawObject = {
      ...square,
      kind: "path",
      d: "M0 0 L10 0",
    } as never;
    assert.deepEqual(tabbedPolylines(open, { count: 2, width: 1 }), [
      {
        points: [
          [0, 0],
          [10, 0],
        ],
        closed: false,
      },
    ]);
    assert.equal(tabbedPath(square, { count: 4, width: 10 }), null);
    // A point twice in a row adds no length, and changes nothing of the gaps.
    const twice = {
      ...square,
      kind: "path",
      d: "M0 0 L0 0 L10 0 L10 10 L0 10 Z",
    } as never;
    assert.equal(
      tabbedPath(twice, { count: 2, width: 2 }),
      tabbedPath(square, { count: 2, width: 2 }),
    );
    const text = {
      ...square,
      kind: "text",
      text: "",
      fontFamily: "Inter",
      fontSize: 1,
    };
    assert.equal(tabbedPath(text as never, { count: 1, width: 1 }), null);
  });

  it("are 1 to 100, each wider than 0 mm", () => {
    assert.equal(tabsProblem({ count: 3, width: 0.5 }), null);
    assert.match(String(tabsProblem({ count: 0, width: 1 })), /1 to 100/);
    assert.match(
      String(tabsProblem({ count: MAX_TABS + 1, width: 1 })),
      /1 to 100/,
    );
    assert.match(String(tabsProblem({ count: 2, width: 0 })), /width/);
    assert.match(String(tabsProblem(null)), /1 to 100/);
    assert.throws(
      () => withSquare({ tabs: { count: 0, width: 1 } }),
      DocumentError,
    );
  });

  it("change in the inspector, 0 taking them away", () => {
    const document = withSquare();
    assert.equal(inspect(document, ["s"], bounds).fields.at(-1)?.key, "tabs");
    const four = fieldEdit(document, ["s"], "tabs", "4", bounds);
    assert.ok(four && typeof four !== "string");
    const tabbed = applyAll(document, four.operations).document;
    assert.deepEqual(tabbed.objects.s?.tabs, { count: 4, width: 1 });
    assert.deepEqual(
      inspect(tabbed, ["s"], bounds)
        .fields.slice(-2)
        .map((each) => [each.key, each.value]),
      [
        ["tabs", "4"],
        ["tabWidth", "1"],
      ],
    );
    const wider = fieldEdit(tabbed, ["s"], "tabWidth", "2", bounds);
    assert.ok(wider && typeof wider !== "string");
    assert.deepEqual(
      applyAll(tabbed, wider.operations).document.objects.s?.tabs,
      { count: 4, width: 2 },
    );
    // More of them keep their width.
    const wide = applyAll(tabbed, wider.operations).document;
    const six = fieldEdit(wide, ["s"], "tabs", "6", bounds);
    assert.ok(six && typeof six !== "string");
    assert.deepEqual(applyAll(wide, six.operations).document.objects.s?.tabs, {
      count: 6,
      width: 2,
    });
    const none = fieldEdit(tabbed, ["s"], "tabs", "0", bounds);
    assert.ok(none && typeof none !== "string");
    assert.equal(
      applyAll(tabbed, none.operations).document.objects.s?.tabs,
      undefined,
    );
    assert.match(
      String(fieldEdit(document, ["s"], "tabWidth", "-1", bounds)),
      /1 to 100/,
    );
    assert.equal(
      fieldEdit(welcomeDocument(), ["title"], "tabs", "2", bounds),
      null,
    );
    assert.equal(
      fieldEdit(welcomeDocument(), ["frame", "star"], "tabs", "2", bounds),
      null,
    );
  });

  it("go into the SVG and the DXF as the outline with its gaps, a fill apart", () => {
    const filled = withSquare({
      tabs: { count: 2, width: 2 },
      style: { fill: "#ff0000", stroke: "#000000", strokeWidth: 0.1 },
    });
    const svg = documentSvg(filled).svg;
    assert.match(svg, /<rect [^>]*fill="#ff0000"[^>]*stroke="none"/);
    assert.match(svg, /<path [^>]*fill="none"[^>]*d="M10 1 L10 10/);
    const cut = documentSvg(withSquare({ tabs: { count: 2, width: 2 } })).svg;
    assert.equal(cut.includes("<rect"), false);
    // Two open polylines in the DXF, flagged 0.
    const dxf = documentDxf(withSquare({ tabs: { count: 2, width: 2 } })).dxf;
    assert.equal(dxf.split("\nPOLYLINE\n").length - 1, 2);
    // Gaps too wide for the outline leave the shape as it is.
    const wide = documentSvg(withSquare({ tabs: { count: 4, width: 10 } })).svg;
    assert.match(wide, /<rect /);
  });

  it("come from the chat, null taking them away", () => {
    const space: Workspace = {
      history: new History(withSquare()),
      client: "Test agent",
      changed: () => {},
    };
    const update = (tabs: unknown) =>
      TOOLS.find((each) => each.name === "update_object")?.run(space, {
        id: "s",
        tabs,
      } as never);
    update({ count: 3, width: 1.5 });
    assert.deepEqual(space.history.document.objects.s?.tabs, {
      count: 3,
      width: 1.5,
    });
    update(null);
    assert.equal(space.history.document.objects.s?.tabs, undefined);
  });
});
