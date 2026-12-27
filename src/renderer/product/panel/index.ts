/**
 * A canvas on its frame or a thin panel of aluminium or another sheet, as a product
 * picture shows it: the print over its whole front, the weave of the canvas or the satin
 * of the ink over it, its white or bare sides, and the gap that a panel keeps from the
 * wall. It needs the page, as the e2e test covers it.
 */
import {
  CanvasTexture,
  Mesh,
  MeshPhysicalMaterial,
  RepeatWrapping,
} from "three";
import type { PanelScene } from "../../../shared/product/scene.ts";
import { panel } from "../../../shared/product/shapes.ts";
import type { ProductBackground } from "../../../shared/solid/product.ts";
import { facePixels } from "../../model3d/controls.ts";
import { canvasLike, colourMap, marksOn } from "../faces/index.ts";
import { boxCorners } from "../plates/index.ts";
import { geometryOf, type Subject, type Tools } from "../studio/index.ts";

/** How many threads the tile of the weave has on each side, and how many mm it spans: some 16 threads a cm. */
const THREADS = 16;
const WEAVE_MM = 10;

/** How far a panel hangs off the wall, and a canvas, whose frame lies on it, in mm. */
const GAP = { panel: 14, canvas: 0.5 } as const;

/** The weave of a canvas as heights: threads over and under each other, each a little of its own. */
function weave(): HTMLCanvasElement {
  const each = 12;
  const size = THREADS * each;
  return canvasLike({ width: size, height: size }, (context) => {
    const image = context.createImageData(size, size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const [column, row] = [Math.floor(x / each), Math.floor(y / each)];
        const over = (column + row) % 2 === 0;
        const [across, along] = [
          Math.sin((((x % each) + 0.5) / each) * Math.PI),
          Math.sin((((y % each) + 0.5) / each) * Math.PI),
        ];
        // A thread is round across itself and bows over the one below it.
        const bow = over
          ? along ** 0.5 * (0.45 + 0.55 * across)
          : across ** 0.5 * (0.45 + 0.55 * along);
        const own = 0.88 + 0.12 * Math.sin(column * 12.9898 + row * 78.233);
        const at = (y * size + x) * 4;
        image.data.fill(Math.round(255 * bow * own), at, at + 3);
        image.data[at + 3] = 255;
      }
    }
    context.putImageData(image, 0, 0);
  });
}

/** A canvas or a panel with its print. */
export async function panelSubject(
  { face, made, depth, sheet, side }: PanelScene,
  background: ProductBackground,
  { kept, anisotropy, most, pictureSource }: Tools,
): Promise<Subject> {
  const { width, height } = face;
  const canvas = made === "canvas";
  // As sharp as the picture shows it, twice as fine as the face of a plate.
  const pixels = facePixels(width, height, most * 2);
  const marks = await marksOn(
    {
      layers: face.layers,
      width,
      height,
      pixels,
      name: canvas ? "the canvas" : "the panel",
      burnt: new Set(face.burnt),
      burn: "#2b2b2b",
    },
    pictureSource,
  );
  const map = kept(
    colourMap(
      canvasLike(marks, (context) => {
        context.fillStyle = sheet;
        context.fillRect(0, 0, marks.width, marks.height);
        context.drawImage(marks, 0, 0);
      }),
      anisotropy,
    ),
  );
  const woven = (across: number, up: number) => {
    const bump = kept(new CanvasTexture(weave()));
    bump.wrapS = RepeatWrapping;
    bump.wrapT = RepeatWrapping;
    bump.anisotropy = anisotropy;
    bump.repeat.set(across / WEAVE_MM, up / WEAVE_MM);
    return bump;
  };
  const shape = panel(width, height, depth, canvas ? 2.2 : 0.35);
  const front = new Mesh(
    kept(geometryOf(shape.front)),
    kept(
      new MeshPhysicalMaterial({
        map,
        ...(canvas
          ? {
              roughness: 0.82,
              specularIntensity: 0.4,
              bumpMap: woven(width, height),
              bumpScale: 0.3,
            }
          : { roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.25 }),
      }),
    ),
  );
  const sides = new Mesh(
    kept(geometryOf(shape.sides)),
    kept(
      new MeshPhysicalMaterial({
        color: side,
        ...(canvas
          ? {
              roughness: 0.9,
              specularIntensity: 0.3,
              bumpMap: woven(100, 100),
              bumpScale: 0.3,
            }
          : { roughness: 0.35, metalness: 0.85 }),
      }),
    ),
  );
  for (const mesh of [front, sides]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  const corners = boxCorners([-width / 2, 0, 0], [width / 2, depth, height]);
  return {
    objects: [front, sides],
    contact: 0.62,
    band: background === "wall" ? depth + GAP[made] : 12,
    upright: true,
    lay: () => corners,
    soft: true,
    ...(background === "wall"
      ? { wall: depth + GAP[made] }
      : { backlit: true }),
    ...(background === "dark" ? { mirrored: 0.12 } : {}),
  };
}
