import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mainFont } from "../src/main/font.ts";
import {
  arcFor,
  arcForSigned,
  bendOf,
  MAX_BEND,
  signedBend,
  snapBend,
} from "../src/renderer/bend.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { textOutline, textWidth } from "../src/shared/document/text.ts";

const font = mainFont();

/** One text, bent by the radius given. */
function sign(arc?: number): Document {
  return applyAll(createDocument(), [
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "sign",
        kind: "text",
        name: "Sign",
        transform: [1, 0, 0, 1, 10, 20],
        text: "PROMPTLINE",
        fontFamily: "Inter",
        fontSize: 10,
        ...(arc === undefined ? {} : { arc }),
        style: DEFAULT_STYLE,
        process: null,
      } as never,
    },
  ]).document;
}

describe("bending a text", () => {
  it("measures a text straight, its widest line, with its letter spacing", () => {
    const width = textWidth(font, "PROMPTLINE", 10);
    assert.ok(width > 50 && width < 80, `${width}`);
    assert.equal(textWidth(font, "PROMPTLINE\nPRO", 10), width);
    assert.ok(textWidth(font, "PROMPTLINE", 10, { letterSpacing: 1 }) > width);
  });

  it("turns the radius of an arc into a direction and an angle, and back", () => {
    const width = 100 * Math.PI;
    // A half circle of a text 100π mm long has a radius of 100 mm.
    assert.equal(arcFor("up", 180, width), 100);
    assert.equal(arcFor("down", 180, width), -100);
    assert.deepEqual(bendOf(100, width), { direction: "up", degrees: 180 });
    assert.deepEqual(bendOf(-50, width), { direction: "down", degrees: 360 });
    // More than a whole circle is a whole circle; none, or no width, is straight.
    assert.deepEqual(bendOf(-10, width), {
      direction: "down",
      degrees: MAX_BEND,
    });
    assert.equal(arcFor("up", 720, width), 50);
    assert.deepEqual(bendOf(0, width), { direction: "none", degrees: 0 });
    assert.deepEqual(bendOf(undefined, null), {
      direction: "none",
      degrees: 0,
    });
    assert.deepEqual(bendOf(100, null), { direction: "up", degrees: null });
    for (const [direction, degrees, length] of [
      ["none", 90, width],
      ["up", 0, width],
      ["up", 90, 0],
    ] as const) {
      assert.equal(arcFor(direction, degrees, length), 0);
    }
  });

  it("reads the angle from the middle of its slider, and goes straight near it", () => {
    const width = 100 * Math.PI;
    assert.equal(signedBend(100, width), 180);
    assert.equal(signedBend(-100, width), -180);
    assert.equal(signedBend(0, width), 0);
    assert.equal(signedBend(100, null), null);
    assert.equal(arcForSigned(180, width), 100);
    assert.equal(arcForSigned(-180, width), -100);
    assert.equal(arcForSigned(0, width), 0);
    assert.equal(snapBend(7.9), 0);
    assert.equal(snapBend(-7), 0);
    assert.equal(snapBend(8.4), 8);
    assert.equal(snapBend(-90.6), -91);
  });

  it("spans the angle that it says on its circle", () => {
    const width = textWidth(font, "PROMPTLINE", 10);
    const arc = arcFor("up", 180, width);
    // Bent up by a half circle, the text is about as wide as its circle.
    const d = textOutline(font, "PROMPTLINE", 10, { arc }) as string;
    const xs = (d.match(/-?\d+(\.\d+)?/g) ?? [])
      .map(Number)
      .filter((_, at) => at % 2 === 0);
    const span = Math.max(...xs) - Math.min(...xs);
    // Its letters stand outward on the circle, at most a size of the font each side.
    assert.ok(
      span > 2 * arc - 2 && span < 2 * arc + 20,
      `${span} vs ${2 * arc}`,
    );
  });

  it("shows straight, up and down in the inspector, and where bent its angle and radius", () => {
    const widthOf = (): number | null => 100 * Math.PI;
    const html = (document: Document, width = widthOf) =>
      inspectorHtml(
        inspect(
          document,
          ["sign"],
          () => null,
          "de",
          "2",
          undefined,
          "5",
          "2",
          width,
        ),
        "de",
      );
    // Straight: the slider in its middle, its angle 0, and no radius.
    const straight = html(sign());
    assert.match(
      straight,
      /<div class="bend"><span class="title">Biegen<\/span><label class="field bend-angle"><span class="label"[^>]*>Winkel<\/span><input type="range" name="bend-angle" min="-360" max="360" step="1" value="0" list="bend-marks"[^>]*><datalist id="bend-marks"><option value="0"><\/option><\/datalist><input name="bend-degrees" value="0"[^>]*><span class="unit">°<\/span><\/label><div class="bend-kind" role="group" aria-label="Biegen"><button type="button" class="bend-option" data-act="along:pick" aria-pressed="false"[^>]*>An Kurve<\/button><button type="button" class="bend-option" data-act="arcFrom:pick" aria-pressed="false"[^>]*>Radius übernehmen<\/button><\/div><\/div>/,
    );
    // Up to the right, down to the left, with its radius.
    const up = html(sign(100));
    assert.match(up, /name="bend-angle"[^>]* value="180"/);
    assert.match(up, /<input name="bend-degrees" value="180"/);
    assert.match(html(sign(-100)), /<input name="bend-degrees" value="-180"/);
    assert.match(up, /<input name="bend-radius" value="100"/);
    // Bent down, before its font is read: the radius, without its angle.
    const down = html(sign(-12.5), () => null);
    assert.match(down, /<input name="bend-radius" value="12,5"/);
    assert.equal(down.includes("bend-angle"), false);
    // Not for other objects, nor for two texts.
    assert.equal(inspect(sign(), [], () => null).bend, undefined);
  });
});
