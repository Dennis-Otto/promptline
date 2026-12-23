import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import {
  layeredSheetHtml,
  readLayeredSheet,
} from "../src/renderer/layered-sheet.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { History } from "../src/shared/document/history.ts";
import {
  LAYERED_DEFAULTS,
  layeredEdit,
  layeredOutlines,
  layerOutline,
  layerThresholds,
  stackedPreviewSvg,
} from "../src/shared/document/layered.ts";
import { lookOf } from "../src/shared/document/look.ts";
import {
  createDocument,
  type Document,
  type Path,
  type Picture,
  plateCornerOf,
  type Text,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import type { GeometryRequest } from "../src/shared/geometry-request.ts";

/**
 * A picture of pixels at 1 per mm, one grey for each character: "#" black, "+" a dark
 * grey, "-" a light grey, "." white.
 */
function pixels(rows: readonly string[]) {
  const greys: Record<string, number> = { "#": 0, "+": 90, "-": 170, ".": 255 };
  const [width, height] = [(rows[0] as string).length, rows.length];
  const rgba = new Uint8Array(width * height * 4);
  rows.forEach((row, y) => {
    [...row].forEach((character, x) => {
      const grey = greys[character] as number;
      rgba.set([grey, grey, grey, 255], (y * width + x) * 4);
    });
  });
  return { rgba, width, height };
}

/** A picture of 10 × 10 mm: white around a light ring around a dark core. */
const TARGET = pixels([
  "..........",
  "..........",
  "..------..",
  "..------..",
  "..--++--..",
  "..--++--..",
  "..------..",
  "..------..",
  "..........",
  "..........",
]);

const PICTURE: Picture = {
  id: "photo",
  kind: "image",
  name: "Photo",
  transform: [1, 0, 0, 1, 20, 30],
  style: { fill: null, stroke: null, strokeWidth: 0 },
  process: null,
  width: 40,
  height: 30,
  src: "data:image/png;base64,AAAA",
};

function withPicture(document: Document = welcomeDocument()): Document {
  return applyAll(document, [
    { type: "add-object", layer: "engrave", index: 0, object: PICTURE },
  ]).document;
}

const NAMES = {
  sheet: (number: number) => `Layer ${number}`,
  cut: "Cut",
  engrave: "Engrave",
};

describe("a layered picture", () => {
  it("keeps from each sheet up what is lighter, in even steps or in the picture's tones", () => {
    const { rgba, width, height } = TARGET;
    assert.deepEqual(
      layerThresholds(rgba, width, height, 4, "levels"),
      [0, 64, 128, 192],
    );
    // Three tones: white, light and dark grey, each sheet from halfway between two.
    assert.deepEqual(
      layerThresholds(rgba, width, height, 3, "tones"),
      [0, 130, 213],
    );
    // A picture of one tone has no second.
    const flat = pixels(["....", "...."]);
    assert.deepEqual(layerThresholds(flat.rgba, 4, 2, 4, "tones"), [0]);
    assert.equal(
      layeredOutlines(flat.rgba, 4, 2, 4, 2, {
        count: 4,
        mode: "tones",
        frame: 4,
      }),
      null,
    );
  });

  it("cuts each sheet as a frame around the picture with what is darker cut away", () => {
    const { rgba, width, height } = TARGET;
    // The lowest sheet keeps all: a plate of the picture and its frame.
    assert.equal(
      layerOutline(rgba, width, height, 10, 10, 0, 5),
      "M0 0 L20 0 L20 20 L0 20 Z",
    );
    // From 128 up, the dark core of 2 × 2 mm is cut away: a hole of 4 mm², a speck no more.
    const core = layerOutline(rgba, width, height, 10, 10, 128, 5);
    assert.equal(core.match(/M/g)?.length, 2);
    // From 192 up, the light ring goes too: one hole of 6 × 6 mm.
    const ring = layerOutline(rgba, width, height, 10, 10, 192, 5);
    assert.equal(ring.match(/M/g)?.length, 2);
    assert.match(ring, /L7 7 L7 13 L13 13 L13 7 Z$/);
    // Holes smaller than a speck stay.
    const dot = pixels(["....", ".#..", "....", "...."]);
    assert.equal(
      layerOutline(dot.rgba, 4, 4, 4, 4, 128, 4),
      "M0 0 L12 0 L12 12 L0 12 Z",
    );
    const all = layeredOutlines(rgba, width, height, 10, 10, {
      count: 4,
      mode: "levels",
      frame: 5,
    }) as string[];
    assert.equal(all.length, 4);
    assert.equal(all[0], "M0 0 L20 0 L20 20 L0 20 Z");
  });

  it("lays the sheets side by side below the picture, each grouped with its number", () => {
    const document = withPicture();
    const outlines = ["M0 0 L50 0 L50 40 L0 40 Z", "M0 0 L50 0 L50 40 L0 40 Z"];
    const made = layeredEdit(document, "photo", outlines, 5, NAMES);
    assert.equal(made.label, "Make a layered picture of Photo");
    assert.deepEqual(made.ids, ["group-1", "group-2"]);
    // The layers that cut and engrave are there: no new one.
    assert.equal(
      made.operations.some((operation) => operation.type === "add-layer"),
      false,
    );
    const after = applyAll(document, made.operations).document;
    const sheet = after.objects["path-1"] as Path;
    const second = after.objects["path-2"] as Path;
    const number = after.objects["text-1"] as Text;
    // Below the picture, which ends at 60 mm, 10 mm on; the next 55 mm to the right.
    assert.deepEqual(sheet.transform, [1, 0, 0, 1, 20, 70]);
    assert.deepEqual(second.transform, [1, 0, 0, 1, 75, 70]);
    assert.deepEqual([sheet.group, number.group], ["group-1", "group-1"]);
    assert.equal(after.groups?.["group-2"]?.name, "Layer 2");
    assert.equal(sheet.d, outlines[0]);
    assert.equal(
      after.layers.find((layer) => layer.objects.includes("path-1"))?.process,
      "cut",
    );
    assert.equal(
      after.layers.find((layer) => layer.objects.includes("text-1"))?.process,
      "engrave-vector",
    );
    // The number, 3 mm high in a frame of 5, a line of a single-line font.
    assert.deepEqual(
      [number.text, number.fontSize, number.fontFamily, number.style.fill],
      ["1", 3, "Hershey Sans", null],
    );
    assert.ok(number.d && number.d.length > 10);
    assert.deepEqual(number.transform, [1, 0, 0, 1, 20 + 1.6, 70 + 1]);
    // The next sheet covers it; the one on top has none, as it would stay in sight.
    assert.equal(after.objects["text-2"], undefined);
    // The picture stays.
    assert.ok(after.objects.photo);
    assert.throws(
      () => layeredEdit(document, "star", outlines, 5, NAMES),
      /star is no picture/,
    );
  });

  it("fills the rows of the plate that the picture lies on, not of the first", () => {
    const base = applyAll(withPicture(), [
      { type: "set-plates", plates: 2 },
    ]).document;
    const [left, top] = plateCornerOf(base, 1);
    const document = applyAll(base, [
      {
        type: "update-object",
        id: "photo",
        patch: { transform: [1, 0, 0, 1, left + 20, top + 30] },
      },
    ]).document;
    const sheet = "M0 0 L50 0 L50 40 L0 40 Z";
    const made = layeredEdit(document, "photo", [sheet, sheet], 5, NAMES);
    const after = applyAll(document, made.operations).document;
    const [one, two] = ["path-1", "path-2"].map(
      (id) => (after.objects[id] as Path).transform,
    );
    assert.equal(one?.[4], left + 20);
    assert.deepEqual([two?.[4], two?.[5]], [left + 75, one?.[5]]);
  });

  it("goes on in a new row past the artboard, onto new layers, with ids still free", () => {
    // A document without a layer that cuts or engraves, with a path-1 and a group-1.
    const base = createDocument({ width: 130, height: 200 });
    const document = withPicture(
      applyAll(
        {
          ...base,
          groups: { "group-1": { id: "group-1", name: "Old" } },
          layers: [
            ...base.layers,
            {
              id: "engrave",
              name: "Engrave",
              visible: true,
              locked: false,
              process: "none",
              objects: [],
            },
          ],
        },
        [
          {
            type: "add-object",
            layer: "layer-1",
            index: 0,
            object: { ...PICTURE, id: "path-1", name: "Old" },
          },
        ],
      ).document,
    );
    const turned = {
      ...document,
      objects: {
        ...document.objects,
        // Turned a quarter: its lowest corner lies 40 mm below its place.
        photo: { ...PICTURE, transform: [0, 1, -1, 0, 50, 10] as const },
      },
    };
    const outlines = Array.from({ length: 3 }, () => "M0 0 L1 0 L1 1 Z");
    const made = layeredEdit(turned, "photo", outlines, 5, NAMES);
    assert.deepEqual(made.ids, ["group-2", "group-3", "group-4"]);
    const added = made.operations.filter(
      (operation) => operation.type === "add-layer",
    );
    assert.deepEqual(
      added.map((operation) => [
        operation.type === "add-layer" && operation.layer.process,
        operation.type === "add-layer" && operation.layer.id,
      ]),
      [
        ["cut", "layer-2"],
        ["engrave-vector", "layer-3"],
      ],
    );
    const after = applyAll(turned, made.operations).document;
    // 50 mm wide sheets from 20 mm on 130 mm: two in a row, the third in the next.
    assert.deepEqual(
      ["path-2", "path-3", "path-4"].map(
        (id) => (after.objects[id] as Path).transform,
      ),
      [
        [1, 0, 0, 1, 20, 60],
        [1, 0, 0, 1, 75, 60],
        [1, 0, 0, 1, 20, 105],
      ],
    );
  });

  it("shows the sheets stacked, the deeper ones darker, in the colours of the material", () => {
    const look = lookOf("plywood-3");
    const svg = stackedPreviewSvg(
      [
        "M0 0 L20 0 L20 20 L0 20 Z",
        "M0 0 L20 0 L20 20 L0 20 Z M5 5 L5 15 L15 15 L15 5 Z",
      ],
      20,
      20,
      look,
    );
    assert.match(
      svg,
      /^<svg [^>]*class="stacked-sheets" viewBox="-1 -1 23 23">/,
    );
    assert.equal(svg.match(/<path /g)?.length, 4);
    // The top sheet in the colour of the material; the one below darker.
    assert.match(svg, new RegExp(`fill="${look.sheet}"`));
    assert.match(svg, /fill="#b4a27f"/);
  });

  it("is chosen in a sheet with a picture of the stack, and read from it", () => {
    const html = layeredSheetHtml(LAYERED_DEFAULTS, "de");
    assert.match(
      layeredSheetHtml({ ...LAYERED_DEFAULTS, frame: 6.5 }, "de"),
      /name="frame" value="6,5"/,
    );
    assert.match(html, /<option value="4" selected>4<\/option>/);
    assert.match(html, /<option value="levels" selected>Helligkeitsstufen/);
    assert.match(html, /<option value="tones">Farbtönen des Bildes/);
    assert.match(html, /name="frame" value="8"/);
    assert.match(
      html,
      /class="layered-preview" role="img" aria-label="Die Schichten gestapelt"/,
    );
    assert.match(html, />Schichten erstellen</);
    assert.deepEqual(
      readLayeredSheet({ count: "5", mode: "tones", frame: "6,5" }),
      { count: 5, mode: "tones", frame: 6.5 },
    );
    // A count beyond the choice is held within it; an odd mode is levels.
    assert.deepEqual(readLayeredSheet({ count: "9", mode: "x", frame: "8" }), {
      count: 6,
      mode: "levels",
      frame: 8,
    });
    assert.equal(
      readLayeredSheet({ count: "", frame: "2" }, "de"),
      "Der Rahmen ist 4 bis 50 mm breit.",
    );
    assert.equal(
      readLayeredSheet({ count: "3" }),
      "The frame is 4 to 50 mm wide.",
    );
  });

  it("is a button where a picture is worked on, and a step in both languages", () => {
    const document = withPicture();
    const html = inspectorHtml(
      inspect(document, ["photo"], () => null, "de"),
      "de",
    );
    assert.match(
      html,
      /data-act="layered" title="Macht aus dem Bild Sperrholzplatten[^"]*"[^>]*>Schichtbild …</,
    );
    assert.equal(
      stepLabel("Make a layered picture of Photo", "de"),
      "Schichtbild aus Photo erstellen",
    );
  });

  it("comes from the chat through the window, and says why it can't", async () => {
    const asked: GeometryRequest[] = [];
    const document = withPicture();
    let answer: { label: string; operations: never[] } | null = null;
    const space: Workspace = {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
      geometry: async (request) => {
        asked.push(request);
        return answer;
      },
    };
    const tool = TOOLS.find((each) => each.name === "make_layered_picture");
    assert.ok(tool);
    const call = (args: Record<string, unknown>) =>
      tool.run(space, args as never) as Promise<{ ids: string[] }>;
    answer = layeredEdit(
      document,
      "photo",
      ["M0 0 L1 0 L1 1 Z", "M0 0 L1 0 L1 1 Z"],
      8,
      NAMES,
    ) as never;
    assert.deepEqual(await call({ id: "Photo" }), {
      ids: ["group-1", "group-2"],
    });
    await call({ id: "photo", layers: 3, mode: "tones", frame: 10 }).catch(
      () => null,
    );
    assert.deepEqual(asked, [
      { kind: "layered", ids: ["photo"], count: 4, mode: "levels", frame: 8 },
      { kind: "layered", ids: ["photo"], count: 3, mode: "tones", frame: 10 },
    ]);
    answer = null;
    await assert.rejects(call({ id: "photo" }), /Photo has one tone only/);
    await assert.rejects(call({ id: "star" }), /no picture; only a picture/);
    await assert.rejects(
      TOOLS.find((each) => each.name === "make_layered_picture")?.run(
        { ...space, geometry: undefined },
        { id: "photo" } as never,
      ) as Promise<unknown>,
      /takes the window/,
    );
  });
});
