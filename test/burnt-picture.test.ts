import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { burntPicture } from "../src/renderer/burnt-picture.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";
import { solidModel } from "../src/shared/solid/model.ts";

/** A canvas of the page that holds two pixels, black and white, as the picture drawn on it has them. */
function fakeCanvas() {
  const seen: unknown[] = [];
  const data = Uint8ClampedArray.from([0, 0, 0, 255, 255, 255, 255, 255]);
  const context = {
    drawImage: (...drawn: unknown[]) => seen.push(drawn),
    getImageData: () => ({ data }),
    putImageData: (pixels: { data: Uint8ClampedArray }) =>
      seen.push([...pixels.data]),
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => context,
  } as unknown as HTMLCanvasElement;
  return { canvas, seen };
}

describe("an engraved picture burnt into the material", () => {
  it("is as large as the picture, its dark the burn and its light clear", () => {
    const { canvas, seen } = fakeCanvas();
    const image = { width: 2, height: 1 } as ImageBitmap;
    assert.equal(burntPicture(image, "#5b3a1f", canvas), canvas);
    assert.deepEqual([canvas.width, canvas.height], [2, 1]);
    assert.deepEqual(seen, [
      [image, 0, 0],
      [0x5b, 0x3a, 0x1f, 255, 0x5b, 0x3a, 0x1f, 0],
    ]);
  });

  it("is made of the canvas of the page unless given one", (context) => {
    const { canvas } = fakeCanvas();
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: { createElement: () => canvas },
    });
    context.after(() => Reflect.deleteProperty(globalThis, "document"));
    const image = { width: 2, height: 1 } as ImageBitmap;
    assert.equal(burntPicture(image, "#000000"), canvas);
  });

  it("lies on the face of a part in the colour of the burn, a printed one in its own", () => {
    const base = createDocument({ width: 300, height: 200 });
    const shown = (process: string) => {
      const style = { fill: null, stroke: "#ff0000", strokeWidth: 0.1 };
      const placed = { transform: [1, 0, 0, 1, 10, 10], style, process: null };
      const document = {
        ...base,
        layers: [
          { ...base.layers[0], id: "marks", process, objects: ["photo"] },
          { ...base.layers[0], id: "cut", process: "cut", objects: ["lid"] },
        ],
        objects: {
          photo: {
            ...placed,
            id: "photo",
            kind: "image",
            name: "Photo",
            width: 20,
            height: 20,
            src: "data:image/png;base64,AAAA",
          },
          lid: {
            ...placed,
            id: "lid",
            kind: "rect",
            name: "Lid",
            width: 50,
            height: 40,
            cornerRadius: 0,
          },
        },
      } as unknown as Document;
      const [layer] = solidModel(document, []).parts[0]?.front ?? [];
      return layer?.kind === "picture" ? layer.burn : layer;
    };
    assert.equal(shown("engrave-raster"), "#5b3a1f");
    assert.equal(shown("print-and-cut"), undefined);
  });
});
