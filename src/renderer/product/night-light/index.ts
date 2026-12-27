/**
 * An acrylic in the wooden base that lights it from its edge, as a product picture shows
 * it: by day a clear plate with its engraving frosted in it, in the dark the engraving
 * and what is printed on white glow, brighter near the base, as do the edges of the
 * plate, and the light falls on the wood round the slot. Also the base alone, which a
 * crystal stands on. It needs the page, as the e2e test covers it.
 */
import {
  AdditiveBlending,
  Color,
  DoubleSide,
  FrontSide,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  PointLight,
  RepeatWrapping,
  type Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type {
  LightBase,
  NightLightScene,
} from "../../../shared/product/scene.ts";
import type { ModelPart } from "../../../shared/solid/model.ts";
import { GRAIN_MM } from "../../../shared/solid/product.ts";
import { facePixels } from "../../model3d/controls.ts";
import { BACK, FRONT, partMesh, WALL } from "../../model3d/mesh.ts";
import { canvasLike, colourMap, grainCanvas, marksOn } from "../faces/index.ts";
import { boxCorners } from "../plates/index.ts";
import { GLOW, geometryOf, type Subject, type Tools } from "../studio/index.ts";
import { FROST_BY_DAY, glassMaterial } from "../vessel/index.ts";

/** How round the edges of a base are, in mm. */
const ROUND = 3;

/** A soft round spot of light as a picture, white in its middle. */
function spot(): HTMLCanvasElement {
  return canvasLike({ width: 256, height: 256 }, (context) => {
    const light = context.createRadialGradient(128, 128, 0, 128, 128, 128);
    light.addColorStop(0, "rgba(255, 255, 255, 1)");
    light.addColorStop(0.35, "rgba(255, 255, 255, 0.42)");
    light.addColorStop(0.7, "rgba(255, 255, 255, 0.09)");
    light.addColorStop(1, "rgba(255, 255, 255, 0)");
    context.fillStyle = light;
    context.fillRect(0, 0, 256, 256);
  });
}

/** A base with its light, its bottom on z = 0, and the slot of a plate of so many mm in it, where it holds one. */
export function lightBase(
  base: LightBase,
  { kept, anisotropy }: Tools,
  slot: { readonly width: number; readonly depth: number } | null = null,
): { readonly objects: Object3D[]; readonly corners: Vector3[] } {
  const { width, depth, height, wood, grain } = base;
  const light = new Color(base.light);
  const objects: Object3D[] = [];
  const geometry = kept(
    new RoundedBoxGeometry(
      width,
      height,
      depth,
      5,
      Math.min(ROUND, height / 3),
    ),
  );
  // The box is made y up.
  geometry.rotateX(Math.PI / 2);
  const material = kept(
    new MeshStandardMaterial({
      color: wood,
      roughness: grain ? 0.62 : 0.36,
      // Its edges show in the dark as well.
      envMapIntensity: base.lit && !grain ? 3 : 1,
    }),
  );
  if (grain) {
    const map = kept(colourMap(grainCanvas(wood, grain), anisotropy));
    map.wrapS = RepeatWrapping;
    map.wrapT = RepeatWrapping;
    map.repeat.set(width / GRAIN_MM, Math.max(depth, height) / GRAIN_MM);
    material.map = map;
  }
  const body = new Mesh(geometry, material);
  body.position.z = height / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  objects.push(body);
  // The slot with its row of lamps, or the lit middle that a crystal stands on.
  const opening = slot ?? {
    width: Math.min(width, depth) * 0.62,
    depth: Math.min(width, depth) * 0.62,
  };
  const mouth = new Mesh(
    kept(new PlaneGeometry(opening.width, opening.depth)),
    kept(
      new MeshBasicMaterial({
        color: base.lit ? light : "#3b3630",
        toneMapped: !base.lit,
        ...(slot || !base.lit
          ? {}
          : { map: kept(colourMap(spot(), anisotropy)), transparent: true }),
      }),
    ),
  );
  mouth.position.z = height + 0.05;
  objects.push(mouth);
  if (base.lit) {
    const lamps = slot ? 7 : 1;
    for (let at = 0; at < lamps; at += 1) {
      const lamp = new PointLight(
        light,
        (slot ? 26 : 60) * (opening.width / 100) ** 1.2,
        width * 1.6,
        1.4,
      );
      lamp.position.set(
        lamps === 1
          ? 0
          : (at / (lamps - 1) - 0.5) * (opening.width - opening.depth * 2),
        0,
        height + (slot ? 9 : 14),
      );
      objects.push(lamp);
    }
    // What of it falls on the table.
    const pool = new Mesh(
      kept(new PlaneGeometry(width * 3.2, width * 2.6)),
      kept(
        new MeshBasicMaterial({
          map: kept(colourMap(spot(), anisotropy)),
          color: light.clone().multiplyScalar(0.16),
          transparent: true,
          depthWrite: false,
          blending: AdditiveBlending,
        }),
      ),
    );
    pool.position.z = 0.03;
    pool.renderOrder = -1;
    objects.push(pool);
  }
  return {
    objects,
    corners: boxCorners(
      [-width / 2, -depth / 2, 0],
      [width / 2, depth / 2, height],
    ),
  };
}

/** An acrylic in its base, lit or not. */
export async function nightLightSubject(
  { model, look, sunk, base }: NightLightScene,
  tools: Tools,
): Promise<Subject> {
  const { kept, anisotropy, most, pictureSource } = tools;
  const part = model.parts[0] as ModelPart;
  const { lit } = base;
  const light = new Color(base.light);
  // What glows is a little whiter than the light, as it is bright there.
  const bright = light.clone().lerp(new Color("#ffffff"), 0.2);
  const lifted = base.height - sunk;
  const triangles = partMesh(part, model.thickness);
  /** One group of the triangles of the plate: a face or its walls. */
  const group = (which: number) => {
    const { start, count } = triangles.groups.find(
      ({ material }) => material === which,
    ) as { start: number; count: number };
    return kept(
      geometryOf({
        ...triangles,
        indices: triangles.indices.slice(start, start + count),
      }),
    );
  };
  const [front, back, walls] = [group(FRONT), group(BACK), group(WALL)];
  const objects: Object3D[] = [];
  const add = (mesh: Mesh, order: number, away = 0) => {
    mesh.renderOrder = order;
    mesh.position.set(0, away, lifted);
    objects.push(mesh);
    return mesh;
  };
  // The clear plate itself, faint, its edges brighter.
  const clear = { dark: lit, least: 0.03, most: 0.3, shine: lit ? 0.6 : 1 };
  add(new Mesh(back, kept(glassMaterial(DoubleSide, clear))), 1);
  add(new Mesh(front, kept(glassMaterial(FrontSide, clear))), 6);
  if (lit) {
    // The edges gather the light that goes up the plate, as the marks do.
    const edges = add(
      new Mesh(
        walls,
        kept(
          new MeshBasicMaterial({
            map: kept(colourMap(fallingLight(), anisotropy)),
            color: light,
            toneMapped: false,
            transparent: true,
            opacity: 0.6,
            side: DoubleSide,
            depthWrite: false,
          }),
        ),
      ),
      5,
    );
    edges.layers.enable(GLOW);
  } else {
    add(
      new Mesh(
        walls,
        kept(
          glassMaterial(DoubleSide, {
            dark: false,
            least: 0.3,
            most: 0.75,
            tint: "#7f979c",
          }),
        ),
      ),
      5,
    );
  }
  const layers = part.front ?? [];
  if (layers.length > 0) {
    const pixels = facePixels(part.width, part.height, most * 2);
    const marks = await marksOn(
      {
        layers,
        width: part.width,
        height: part.height,
        pixels,
        name: part.name,
        burnt: new Set(look.burnt),
        burn: look.burn,
      },
      pictureSource,
    );
    // Lit, each mark is as bright as the light that reaches it, less the farther up.
    const shown = lit
      ? canvasLike(marks, (context) => {
          context.drawImage(marks, 0, 0);
          context.globalCompositeOperation = "source-atop";
          const fade = context.createLinearGradient(0, 0, 0, marks.height);
          fade.addColorStop(0, "rgba(0, 0, 0, 0.24)");
          fade.addColorStop(0.75, "rgba(0, 0, 0, 0.05)");
          fade.addColorStop(1, "rgba(0, 0, 0, 0)");
          context.fillStyle = fade;
          context.fillRect(0, 0, marks.width, marks.height);
        })
      : marks;
    const map = kept(colourMap(shown, anisotropy));
    const drawn = (opacity: number) =>
      kept(
        lit
          ? new MeshBasicMaterial({
              map,
              color: bright,
              toneMapped: false,
              transparent: true,
              opacity,
              depthWrite: false,
              side: DoubleSide,
            })
          : new MeshStandardMaterial({
              map,
              transparent: true,
              opacity,
              depthWrite: false,
              roughness: 0.9,
              color: FROST_BY_DAY,
              side: DoubleSide,
            }),
      );
    add(new Mesh(front, drawn(1)), 4, -0.03).layers.enable(GLOW);
    // Its image in the other face of the plate, as thick as the plate behind it.
    add(new Mesh(front, drawn(lit ? 0.13 : 0.07)), 2, model.thickness - 0.03);
  }
  const stand = lightBase(base, tools, {
    width: Math.min(part.width + 3, base.width - 8),
    depth: model.thickness + 1.6,
  });
  const middle = (triangles.min[1] + triangles.max[1]) / 2;
  for (const object of stand.objects) {
    object.position.y += middle;
  }
  const corners = [
    ...boxCorners(triangles.min, triangles.max).map((corner) =>
      corner.setZ(corner.z + lifted),
    ),
    ...stand.corners,
  ];
  return {
    objects: [...objects, ...stand.objects],
    contact: lit ? 0 : 0.62,
    band: base.height * 0.6,
    upright: true,
    light: lit ? "dark" : "lamps",
    ...(lit ? { glows: 1 } : {}),
    lay: () => corners,
    ...(lit ? { mirrored: 0.3 } : {}),
  };
}

/** The light along the walls of a plate, brightest at the bottom of their picture. */
function fallingLight(): HTMLCanvasElement {
  return canvasLike({ width: 4, height: 128 }, (context) => {
    const fall = context.createLinearGradient(0, 0, 0, 128);
    fall.addColorStop(0, "#9c9c9c");
    fall.addColorStop(1, "#ffffff");
    context.fillStyle = fall;
    context.fillRect(0, 0, 4, 128);
  });
}
