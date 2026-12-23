import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { followWith, nearestSide } from "../src/shared/document/follow.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";

const base = { style: DEFAULT_STYLE, process: null };
const panel = {
  id: "panel",
  kind: "path",
  name: "Panel",
  transform: [1, 0, 0, 1, 10, 20],
  d: "M0 0 L100 0 L100 60 L0 60 Z",
  ...base,
} as unknown as DrawObject;

function plate(follows?: unknown): Document {
  return applyAll(createDocument(), [
    { type: "add-object", layer: "layer-1", index: 0, object: panel as never },
    {
      type: "add-object",
      layer: "layer-1",
      index: 1,
      object: {
        id: "hole",
        kind: "ellipse",
        name: "Hole",
        transform: [1, 0, 0, 1, 0, 0],
        radiusX: 5,
        radiusY: 5,
        ...(follows ? { follows } : {}),
        ...base,
      } as never,
    },
  ]).document;
}

describe("following a side from the window", () => {
  it("takes the side of a path nearest to a click, and where along it", () => {
    assert.deepEqual(nearestSide(panel, [35, 18]), {
      side: 0,
      at: 0.25,
      distance: 2,
    });
    assert.deepEqual(nearestSide(panel, [112, 50]), {
      side: 1,
      at: 0.5,
      distance: 2,
    });
    // A side that slants, 100 mm long: a quarter along it and 5 mm beside it.
    const slant = { ...panel, d: "M0 0 L80 60" } as DrawObject;
    assert.deepEqual(nearestSide(slant, [10 + 20 - 3, 20 + 15 + 4]), {
      side: 0,
      at: 0.25,
      distance: 5,
    });
    // Beyond its end, a side is nearest at its end; a point of a side of no length too.
    assert.equal(nearestSide(panel, [-30, 20])?.at, 0);
    const turned = { ...panel, transform: [0, 1, -1, 0, 0, 0] } as DrawObject;
    assert.equal(nearestSide(turned, [-1, 50])?.side, 0);
    const dot = { ...panel, d: "M5 5 L5 5" } as DrawObject;
    assert.equal(nearestSide(dot, [0, 0])?.at, 0);
    assert.equal(
      nearestSide(
        { ...panel, transform: [0, 0, 0, 0, 0, 0] } as DrawObject,
        [0, 0],
      ),
      null,
    );
    // A rectangle has four sides, clockwise from its top; a picture has none.
    const rect = {
      ...panel,
      kind: "rect",
      width: 100,
      height: 60,
    } as unknown as DrawObject;
    assert.deepEqual(nearestSide(rect, [112, 50])?.side, 1);
    assert.deepEqual(nearestSide(rect, [60, 85])?.side, 2);
    assert.equal(
      nearestSide({ ...panel, kind: "image" } as unknown as DrawObject, [0, 0]),
      null,
    );
    assert.equal(
      nearestSide({ ...panel, d: "M0 0" } as DrawObject, [0, 0]),
      null,
    );
  });

  it("shows what the object follows, with a button to let go, or a button to choose a side", () => {
    const bounds = () => null;
    const free = inspect(plate(), ["hole"], bounds, "de");
    assert.deepEqual(free.follow, { label: null });
    assert.match(
      inspectorHtml(free, "de"),
      /<div class="link-row"><button type="button" class="bend-option" data-act="follow:pick" title="Dann auf eine Seite[^"]*"><svg[\s\S]*?<\/svg><span>An eine Seite heften<\/span><\/button><button type="button" class="bend-option" data-act="centre:pick" title="Dann auf das Objekt klicken[^"]*"><svg[\s\S]*?<\/svg><span>Auf ein Objekt zentrieren<\/span><\/button><\/div>/,
    );
    const held = inspect(
      plate({ id: "panel", side: 1, at: 0.5 }),
      ["hole"],
      bounds,
      "de",
    );
    assert.deepEqual(held.follow, {
      label: "Folgt Seite 2 von Panel bei 50 %",
      at: "50",
      offset: "0",
      turn: "",
    });
    assert.match(
      inspectorHtml(held, "de"),
      /<div class="follow-fields"><label class="field field-mm"><span class="label"[^>]*>Position<\/span><input name="follow-at" value="50"[^>]*><span class="unit">%<\/span><\/label><label class="field field-mm"><span class="label"[^>]*>Abstand<\/span><input name="follow-offset" value="0"[^>]*><span class="unit">mm<\/span><\/label><label class="field field-mm"><span class="label"[^>]*>Drehung<\/span><input name="follow-turn" value="" placeholder="eigene" title="Der Winkel zur Seite[^"]*"[^>]*><span class="unit">°<\/span><\/label><\/div>/,
    );
    assert.match(
      inspectorHtml(held, "de"),
      /<span>Folgt Seite 2 von Panel bei 50 %<\/span><button type="button" class="remove-constraint" data-act="follow:release" aria-label="Von der Seite lösen"/,
    );
    // A distance from the side, in the words of the locale.
    assert.deepEqual(
      inspect(
        plate({ id: "panel", side: 1, at: 0.5, offset: 2.5 }),
        ["hole"],
        bounds,
        "de",
      ).follow,
      {
        label: "Folgt Seite 2 von Panel bei 50 %, 2,5 mm daneben",
        at: "50",
        offset: "2,5",
        turn: "",
      },
    );
    // A turn of its own to the side, which its field shows.
    assert.equal(
      inspect(
        plate({ id: "panel", side: 1, at: 0.5, turn: 22.5 }),
        ["hole"],
        bounds,
        "de",
      ).follow?.turn,
      "22,5",
    );
    // Several objects, or none, show neither.
    assert.equal(inspect(plate(), ["hole", "panel"], bounds).follow, undefined);
    assert.equal(
      inspectorHtml(inspect(plate(), [], bounds)).includes("link-row"),
      false,
    );
  });

  it("takes a share in percent and a distance in mm from the fields", () => {
    const follow = { id: "panel", side: 1, at: 0.5, offset: 2 };
    assert.deepEqual(followWith(follow, "at", 12.34), { ...follow, at: 0.123 });
    assert.deepEqual(followWith(follow, "offset", -3.456), {
      ...follow,
      offset: -3.46,
    });
    // 0 keeps the centre on the side.
    assert.deepEqual(followWith(follow, "offset", 0), {
      id: "panel",
      side: 1,
      at: 0.5,
    });
    for (const [field, value] of [
      ["at", 101],
      ["at", -1],
      ["offset", 10_000.01],
      ["offset", null],
      ["at", Number.NaN],
    ] as const) {
      assert.equal(followWith(follow, field, value), null);
    }
  });
});
