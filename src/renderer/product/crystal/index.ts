/**
 * A block of crystal with the points that the laser made inside it, as a product
 * picture shows it: clear faces that mirror faintly, bright polished bevels, the points
 * glowing white in the glass, on a dark table or on a base that lights it from below. It
 * needs the page, as the e2e test covers it.
 */
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  FrontSide,
  Mesh,
  type Object3D,
  Points,
  PointsMaterial,
} from "three";
import { heartOutline } from "../../../shared/crystal/points.ts";
import type { CrystalScene } from "../../../shared/product/scene.ts";
import { cutBlock, type Turned } from "../../../shared/product/shapes.ts";
import { lightBase } from "../night-light/index.ts";
import { boxCorners } from "../plates/index.ts";
import {
  FILL,
  GLOW,
  geometryOf,
  type Subject,
  type Tools,
} from "../studio/index.ts";
import { glassMaterial } from "../vessel/index.ts";

/** How wide the bevels are, as a share of the smallest side of the block, and at most, in mm. */
const BEVEL = 0.026;
const MOST_BEVEL = 3;

/** How much of the front the points lie before, about, and how bright they add up there. */
const DRAWN = 0.16;
const SEEN = 0.6;

/** The fewest points that a small picture shows of many. */
const FEWEST = 60_000;

/** The outline of the front of a block from the front, z up, anticlockwise, its bottom on z = 0. */
function outlineOf(
  { width, height, shape }: CrystalScene["block"],
  bevel: number,
): Turned[] {
  if (shape === "heart") {
    const outline = heartOutline(width, height).map(
      ([x, y]): Turned => [x - width / 2, height - y],
    );
    const area = outline.reduce((sum, [x, z], at) => {
      const [nx, nz] = outline[(at + 1) % outline.length] as Turned;
      return sum + x * nz - nx * z;
    }, 0);
    return area < 0 ? outline.reverse() : outline;
  }
  const half = width / 2;
  // The corners between the sides are cut as the edges of the front are.
  return [
    [-half + bevel, 0],
    [half - bevel, 0],
    [half, bevel],
    [half, height - bevel],
    [half - bevel, height],
    [-half + bevel, height],
    [-half, height - bevel],
    [-half, bevel],
  ];
}

/** A crystal with its points. */
export async function crystalSubject(
  { block, points, base }: CrystalScene,
  tools: Tools,
): Promise<Subject> {
  const { kept } = tools;
  const { width, height, depth } = block;
  const bevel = Math.min(MOST_BEVEL, Math.min(width, height, depth) * BEVEL);
  const cut = cutBlock(
    outlineOf(block, bevel),
    depth,
    bevel,
    block.shape === "heart",
  );
  const lifted = base ? base.height + 0.2 : 0;
  const lit = base?.lit ?? false;
  const light = new Color(base && lit ? base.light : "#f4f8ff");
  const objects: Object3D[] = [];
  const glass = (
    shape: (typeof cut)["faces"],
    front: boolean,
    look: Parameters<typeof glassMaterial>[1],
    order: number,
  ) => {
    const mesh = new Mesh(
      kept(geometryOf(shape)),
      kept(glassMaterial(front ? FrontSide : BackSide, look)),
    );
    mesh.renderOrder = order;
    mesh.position.z = lifted;
    objects.push(mesh);
    return mesh;
  };
  const tint = `#${new Color("#dfe9f5").lerp(light, lit ? 0.5 : 0.1).getHexString()}`;
  const faces = { dark: true, least: 0.012, most: 0.22, shine: 1.6, tint };
  const bevels = { dark: true, least: 0.2, most: 0.55, shine: 5, tint };
  glass(cut.faces, false, { ...faces, shine: 0.8 }, 1);
  glass(cut.bevels, false, { ...bevels, least: 0.12, shine: 2.5 }, 1);
  glass(cut.faces, true, faces, 4);
  glass(cut.bevels, true, bevels, 5);

  // The points, where the light of a base comes from below brighter near it.
  const all = points.length / 3;
  const size = Math.max(width, height, depth) * 0.0011;
  // No point is drawn smaller than a pixel. Where a small picture would make each that
  // large, fewer of them stand for all, spread evenly, or they would melt into white.
  const pixel = Math.max(width, height) / (FILL * tools.pixels);
  const share = Math.min(1, (size / pixel) ** 2);
  const count = Math.max(Math.min(all, FEWEST), Math.floor(all * share));
  const positions = new Float32Array(count * 3);
  const colours = new Float32Array(count * 3);
  for (let one = 0; one < count; one += 1) {
    const from = Math.floor((one * all) / count) * 3;
    const at = one * 3;
    const up = height - (points[from + 1] as number);
    const deep = points[from + 2] as number;
    positions[at] = (points[from] as number) - width / 2;
    positions[at + 1] = deep - depth / 2;
    positions[at + 2] = up;
    const bright = lit
      ? 0.42 + 0.58 * Math.exp((-1.6 * up) / height)
      : 0.82 + 0.18 * (1 - deep / depth);
    colours[at] = light.r * bright;
    colours[at + 1] = light.g * bright;
    colours[at + 2] = light.b * bright;
  }
  const geometry = kept(new BufferGeometry());
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("color", new BufferAttribute(colours, 3));
  const wide = Math.max(size, pixel);
  const layers = (count * wide * wide) / (width * height * DRAWN);
  const cloud = new Points(
    geometry,
    kept(
      new PointsMaterial({
        size,
        sizeAttenuation: true,
        vertexColors: true,
        transparent: true,
        // Fainter the more of them lie behind each other, so that a body shows its form.
        opacity: Math.min(0.85, Math.max(0.03, SEEN / Math.max(1e-3, layers))),
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  cloud.position.z = lifted;
  cloud.renderOrder = 2;
  cloud.layers.enable(GLOW);
  objects.push(cloud);

  const stand = base ? lightBase(base, tools) : null;
  objects.push(...(stand?.objects ?? []));
  const corners = [
    ...boxCorners(
      [-width / 2, -depth / 2, lifted],
      [width / 2, depth / 2, lifted + height],
    ),
    ...(stand?.corners ?? []),
  ];
  return {
    objects,
    contact: 0,
    band: 10,
    upright: true,
    light: "dark",
    glows: 0.35,
    mirrored: 0.3,
    lay: () => corners,
  };
}
