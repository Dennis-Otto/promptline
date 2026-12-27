/**
 * The plates of a model as a product picture shows them: each in the colour and the
 * grain of its material, its engravings burnt in and its prints in their colours, its
 * walls dark from the laser, a clear sheet see-through. It needs the page, as the e2e
 * test covers it.
 */
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  type Texture,
  Vector3,
} from "three";
import type { PlatesScene } from "../../../shared/product/scene.ts";
import type { FaceLayer, ModelPart } from "../../../shared/solid/model.ts";
import {
  CLEAR_EDGE,
  CLEAR_SHEET,
  GRAIN_MM,
  GRAIN_PIXELS,
  grainOffset,
  type ProductBackground,
  type ProductFinish,
  type ProductFrame,
  withOpacity,
} from "../../../shared/solid/product.ts";
import type { Pose } from "../../../shared/solid/views.ts";
import { facePixels } from "../../model3d/controls.ts";
import { partMesh } from "../../model3d/mesh.ts";
import { poseMatrices } from "../../model3d/motion.ts";
import { colourMap, grainCanvas, inColour, marksOn } from "../faces/index.ts";
import type { Subject, Tools } from "../studio/index.ts";

/** How each finish takes the light. */
const FINISHES: Readonly<
  Record<ProductFinish, { roughness: number; metalness: number }>
> = {
  wood: { roughness: 0.74, metalness: 0 },
  matte: { roughness: 0.86, metalness: 0 },
  gloss: { roughness: 0.16, metalness: 0 },
  metal: { roughness: 0.42, metalness: 0.2 },
};

/** How rough what the laser engraves into a shining sheet is, as frosted glass. */
const ENGRAVED_ROUGHNESS = 0.85;

/** A roughness from 0 to 1 as a map of it takes it, by its green. */
const roughnessColour = (roughness: number) =>
  `rgb(0, ${Math.round(roughness * 255)}, 0)`;

/** The picture of a face, and how rough each place of it is where its sheet shines. */
interface FaceTextures {
  readonly map: Texture | null;
  readonly rough: Texture | null;
}

/** A part as the product shows it: its mesh and the corners of its box at rest. */
interface ShownPart {
  readonly mesh: Mesh;
  readonly corners: readonly Vector3[];
}

/** How far a plate hangs off the wall, in mm, as its nail or its spacers hold it. */
const GAP = 5;

/** The plates of a model in a pose, those of the frames that show any of them; one alone may hang on the wall. */
export async function platesSubject(
  { model, look }: PlatesScene,
  {
    pose,
    shown,
    alone,
    background,
  }: {
    readonly pose: Pose;
    readonly shown: ReadonlySet<string>;
    /** Whether it is one plate that stands or hangs, rather than plates put together. */
    readonly alone: boolean;
    readonly background: ProductBackground;
  },
  { kept, anisotropy, most, pictureSource }: Tools,
): Promise<Subject> {
  const finish = FINISHES[look.finish];
  const grain = look.grain ? grainCanvas(look.wood, look.grain) : null;
  const grainTexture = grain ? kept(colourMap(grain, anisotropy)) : null;
  if (grainTexture) {
    grainTexture.wrapS = RepeatWrapping;
    grainTexture.wrapT = RepeatWrapping;
  }
  const burnt = new Set(look.burnt);
  /**
   * The picture of a face: the wood, its marks from the bottom up, and the grain over
   * all of it, as the grain shows through an engraving; null for a face without marks,
   * which takes the tile of the grain itself.
   */
  const faceTexture = async (
    layers: readonly FaceLayer[] | null,
    part: ModelPart,
  ): Promise<FaceTextures> => {
    if (!layers?.length) {
      return { map: null, rough: null };
    }
    const pixels = facePixels(part.width, part.height, most);
    const face = document.createElement("canvas");
    [face.width, face.height] = pixels;
    const drawing = face.getContext("2d") as CanvasRenderingContext2D;
    // On a clear sheet, the marks lie frosted on what shows through it.
    drawing.fillStyle = look.clear
      ? withOpacity(look.wood, CLEAR_SHEET)
      : look.wood;
    drawing.fillRect(0, 0, pixels[0], pixels[1]);
    // The marks alone first, whose shapes say where a shining sheet is matt.
    const alone = await marksOn(
      {
        layers,
        width: part.width,
        height: part.height,
        pixels,
        name: part.name,
        burnt,
        burn: look.burn,
      },
      pictureSource,
    );
    drawing.drawImage(alone, 0, 0);
    // What is engraved into a shining sheet is matt, whatever lies round it shines on.
    let rough: Texture | null = null;
    if (look.finish === "gloss") {
      rough = kept(
        new CanvasTexture(
          inColour(
            alone,
            roughnessColour(ENGRAVED_ROUGHNESS),
            roughnessColour(finish.roughness),
          ),
        ),
      );
      rough.anisotropy = anisotropy;
    }
    if (grain) {
      const pattern = drawing.createPattern(grain, "repeat") as CanvasPattern;
      const density = pixels[0] / Math.max(part.width, 1e-3);
      const [across, down] = grainOffset(part.id);
      pattern.setTransform(
        new DOMMatrix()
          .scale((density * GRAIN_MM) / GRAIN_PIXELS)
          .translate(-across * GRAIN_PIXELS, -down * GRAIN_PIXELS),
      );
      drawing.globalCompositeOperation = "multiply";
      drawing.fillStyle = pattern;
      drawing.fillRect(0, 0, pixels[0], pixels[1]);
      drawing.globalCompositeOperation = "source-over";
    }
    return { map: kept(colourMap(face, anisotropy)), rough };
  };
  /** The tile of the grain on a face without marks, as large as on the others. */
  const plainGrain = (part: ModelPart): Texture | null => {
    if (!grainTexture) {
      return null;
    }
    const map = kept(grainTexture.clone());
    map.repeat.set(part.width / GRAIN_MM, part.height / GRAIN_MM);
    map.offset.set(...grainOffset(part.id));
    return map;
  };
  // What shows through a clear sheet: its own back as well, and the parts behind it.
  const seenThrough = (opacity: number) =>
    look.clear
      ? {
          transparent: true,
          opacity,
          depthWrite: false,
          side: DoubleSide,
        }
      : {};
  const surface = (
    map: Texture | null,
    color: string,
    rough: Texture | null = null,
  ) =>
    kept(
      new MeshStandardMaterial({
        ...finish,
        // The map says how rough each place is, of 1.
        ...(rough ? { roughness: 1, roughnessMap: rough } : {}),
        color,
        // The picture of a face says itself how much one sees through it.
        ...seenThrough(map ? 1 : CLEAR_SHEET),
        ...(map ? { map } : {}),
      }),
    );
  const walls = kept(
    new MeshStandardMaterial({
      ...seenThrough(CLEAR_EDGE),
      color: look.edge,
      roughness: 0.9,
      metalness: look.finish === "metal" ? finish.metalness : 0,
    }),
  );
  const made = await Promise.all(
    model.parts
      .filter((part) => shown.has(part.id))
      .map(async (part) => {
        const triangles = partMesh(part, model.thickness);
        const geometry = kept(new BufferGeometry());
        geometry.setAttribute(
          "position",
          new BufferAttribute(triangles.positions, 3),
        );
        geometry.setAttribute(
          "normal",
          new BufferAttribute(triangles.normals, 3),
        );
        geometry.setAttribute("uv", new BufferAttribute(triangles.uvs, 2));
        geometry.setIndex(new BufferAttribute(triangles.indices, 1));
        for (const group of triangles.groups) {
          geometry.addGroup(group.start, group.count, group.material);
        }
        const [front, back] = await Promise.all([
          faceTexture(part.front, part),
          faceTexture(part.back?.layers ?? null, part),
        ]);
        // A face with marks shows its picture, which holds the wood; one without, the wood and its grain.
        const faces = [front, back].map(({ map, rough }) =>
          map
            ? surface(map, "#ffffff", rough)
            : surface(plainGrain(part), look.wood),
        );
        const mesh = new Mesh(geometry, [...faces, walls]);
        mesh.matrixAutoUpdate = false;
        // Light goes through a clear sheet: it lies on the floor by its contact alone.
        mesh.castShadow = !look.clear;
        mesh.receiveShadow = !look.clear;
        const { min, max } = triangles;
        return [part.id, { mesh, corners: boxCorners(min, max) }] as const;
      }),
  );
  const parts = new Map<string, ShownPart>(made);
  const matrices = poseMatrices(model, pose);
  const hung = background === "wall";
  return {
    objects: [...parts.values()].map(({ mesh }) => mesh),
    // Light goes through a clear sheet onto the floor below it.
    contact: look.clear ? 0.12 : 0.62,
    band: hung ? model.thickness + GAP : model.thickness * 4,
    upright: alone,
    soft: alone,
    backlit: alone && !hung,
    ...(hung ? { wall: model.thickness + GAP } : {}),
    ...(background === "dark" ? { mirrored: 0.12 } : {}),
    lay: (frame: ProductFrame) => {
      const seen = new Set(frame.shown);
      const corners: Vector3[] = [];
      for (const [id, part] of parts) {
        part.mesh.visible = seen.has(id);
        if (!part.mesh.visible) {
          continue;
        }
        const matrix = new Matrix4()
          .makeTranslation(...(frame.moves[id] ?? [0, 0, 0]))
          .multiply(matrices.get(id) ?? new Matrix4());
        part.mesh.matrix.copy(matrix);
        part.mesh.matrixWorldNeedsUpdate = true;
        corners.push(
          ...part.corners.map((corner) => corner.clone().applyMatrix4(matrix)),
        );
      }
      return corners;
    },
  };
}

/** The eight corners of a box in the world. */
export function boxCorners(
  min: readonly [number, number, number],
  max: readonly [number, number, number],
): Vector3[] {
  return [0, 1, 2, 3, 4, 5, 6, 7].map(
    (bits) =>
      new Vector3(
        bits & 1 ? max[0] : min[0],
        bits & 2 ? max[1] : min[1],
        bits & 4 ? max[2] : min[2],
      ),
  );
}
