/**
 * The 3D view of the design, which the user turns, in the window and on the phone, as
 * decision 0449 says: three.js draws the model of src/shared/solid/model.ts with WebGL,
 * only while something changes, so that it costs nothing at rest. The page loads this
 * module only when the view opens: the window as a chunk of its own, the phone as
 * model3d.js. A model that changed keeps what the view drew of each part that didn't,
 * and each picture on a face is decoded once, off the page's thread, at the size that
 * the face shows it, not at its 500 pixels per inch. What it computes comes from the
 * plain functions beside it, which the tests take; this file only ties them to the
 * page, as the step App of the e2e test covers it.
 */
import {
  AmbientLight,
  BatchedMesh,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  EdgesGeometry,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  type MeshStandardMaterialParameters,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  type Texture,
  Vector3,
  WebGLRenderer,
} from "three";
import type { Vector } from "../../shared/document/assembly.ts";
import type { Locale, Text } from "../../shared/i18n.ts";
import { eyeOf as aimEye } from "../../shared/solid/aim.ts";
import { WOOD } from "../../shared/solid/build.ts";
import type {
  FaceLayer,
  ModelPart,
  SolidModel,
} from "../../shared/solid/model.ts";
import type { StillPlan } from "../../shared/solid/stills.ts";
import {
  controlsHtml,
  faceKey,
  facePixels,
  jointValueText,
  type PictureLayer,
  pictureOnFace,
  sizedSvg,
  svgUrl,
} from "./controls.ts";
import { Gestures, wheelGesture } from "./gestures.ts";
import { partMesh, WALL } from "./mesh.ts";
import { apartOffsets, flyInApart, poseMatrices } from "./motion.ts";
import {
  depthRange,
  eyeOf,
  FOV,
  fitOrbit,
  type Orbit,
  panned,
  turned,
  zoomed,
} from "./orbit.ts";

/** The colour of the walls of a part, which the laser burns dark as it cuts. */
const EDGE = "#7a5434";

/** What the view needs of the page. */
export interface ModelViewOptions {
  readonly text: Text;
  readonly locale: Locale;
  /** Whether it is the phone's, which fingers turn. */
  readonly touch: boolean;
  /** The longest side of the picture of a face, in pixels. */
  readonly most: number;
  /** Assembles the parts by their joints, for the button beside parts that lie flat. */
  readonly assemble?: () => void;
  /**
   * Where the data of a picture on a face loads from: the window's own drawing has it,
   * the phone loads it by its key; null for one that is gone.
   */
  readonly pictureSource: (layer: PictureLayer) => string | null;
}

/** What the e2e test and the agent read of the view. */
export interface ModelProbe {
  /** Where a point of the world shows on the view, in CSS pixels from its top left corner. */
  project(point: Vector): [number, number];
  /** How the view stands: the camera, how far apart, how many frames it drew and how long they took. */
  state(): {
    readonly yaw: number;
    readonly pitch: number;
    readonly distance: number;
    readonly apart: number;
    /** How many parts the view shows moved apart, and how many it draws. */
    readonly moved: number;
    readonly drawn: number;
    readonly frames: number;
    readonly drawMs: number;
    readonly pictures: number;
    readonly loading: number;
    /** How many times the model was laid out, and how long the last took, in ms. */
    readonly builds: number;
    readonly buildMs: number;
    /** The bytes of the pictures of faces on the graphics card, their smaller copies included. */
    readonly textureBytes: number;
  };
}

/** A view of the model in a stage of the page, with its controls. */
export interface ModelView {
  /** Shows the model as it changed, the camera and the joints where they stand. */
  update(model: SolidModel): void;
  /** Brings the camera back to show the model whole. */
  reset(): void;
  /** Brings the parts together from apart, as they were just assembled. */
  flyIn(): void;
  dispose(): void;
}

/**
 * A part as the view draws it: its mesh, or its place in the batch of plain parts, its
 * box at rest, the key of its shape and the faces on it.
 */
interface DrawnPart {
  /**
   * Its mesh, where a face of it shows marks; null for a part of plain wood, which the
   * batch draws with all the others in one go: thousands of parts lying flat would else
   * take three draws each, and turn at a few frames a second.
   */
  readonly mesh: Mesh | null;
  /** Its geometry and its instance in the batch; -1 until it is in it, or for a mesh. */
  geometry: number;
  instance: number;
  readonly min: Vector;
  readonly max: Vector;
  readonly key: string;
  /** The materials of its laser side, its back and its walls, which a picture of a face takes. */
  readonly materials: Material[];
  /** The key of the picture on its laser side and on its back; null for plain wood. */
  readonly faces: [string | null, string | null];
}

/** A picture loaded and decoded, as an image of the page; null where it doesn't load. */
async function loaded(
  source: string,
  decode: (image: HTMLImageElement) => Promise<ImageBitmap | HTMLImageElement>,
): Promise<ImageBitmap | HTMLImageElement | null> {
  const image = new Image();
  image.decoding = "async";
  image.src = source;
  try {
    // The browser decodes it off the page's thread.
    await image.decode();
    return await decode(image);
  } catch {
    return null;
  }
}

/** A canvas of the picture of a face, on the wood, its marks drawn as given from the bottom up. */
function drawnFace(
  pixels: readonly [number, number],
  drawn: readonly ((context: CanvasRenderingContext2D) => void)[],
  ground: string = WOOD,
): HTMLCanvasElement | null {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = pixels;
  const context = canvas.getContext("2d");
  if (!context) {
    return null;
  }
  context.fillStyle = ground;
  context.fillRect(0, 0, pixels[0], pixels[1]);
  context.imageSmoothingQuality = "high";
  for (const draw of drawn) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    draw(context);
  }
  return canvas;
}

/** A picture on a face, decoded at the size that the face shows it; null where it doesn't load. */
type FacePicture = (
  layer: PictureLayer,
  pixels: readonly [number, number],
) => Promise<ImageBitmap | HTMLImageElement | null>;

/** A mark of a face, drawn onto its canvas. */
type FaceMark = (context: CanvasRenderingContext2D) => void;

/**
 * The marks of a face, loaded, from the bottom up: its drawings as SVG and its pictures
 * where they lie; without those that don't load.
 */
async function faceMarks(
  layers: readonly FaceLayer[],
  pixels: readonly [number, number],
  width: number,
  height: number,
  pictureOf: FacePicture,
): Promise<FaceMark[]> {
  const drawn = await Promise.all(
    layers.map(
      async (
        layer,
      ): Promise<((context: CanvasRenderingContext2D) => void) | null> => {
        if (layer.kind === "svg") {
          const image = await loaded(
            svgUrl(sizedSvg(layer.svg, pixels[0], pixels[1])),
            async (svg) => svg,
          );
          return image
            ? (context) => context.drawImage(image, 0, 0, pixels[0], pixels[1])
            : null;
        }
        const placed = pictureOnFace(layer, width, height, pixels);
        const image = await pictureOf(layer, placed.pixels);
        return image
          ? (context) => {
              context.setTransform(...placed.matrix);
              context.drawImage(image, 0, 0, layer.width, layer.height);
            }
          : null;
      },
    ),
  );
  return drawn.filter((draw) => draw !== null);
}

/**
 * The picture of the marks of a face on the wood, as a canvas; null where the page draws
 * no canvas.
 */
async function markedFace(
  layers: readonly FaceLayer[],
  pixels: readonly [number, number],
  width: number,
  height: number,
  pictureOf: FacePicture,
): Promise<HTMLCanvasElement | null> {
  return drawnFace(
    pixels,
    await faceMarks(layers, pixels, width, height, pictureOf),
  );
}

/** A picture on a face from where the page has it, decoded at the size that the face shows it. */
function facePicture(
  source: (layer: PictureLayer) => string | null,
): FacePicture {
  return (layer, pixels) => {
    const url = source(layer);
    return url
      ? loaded(url, (image) =>
          createImageBitmap(image, {
            resizeWidth: Math.min(pixels[0], image.naturalWidth),
            resizeHeight: Math.min(pixels[1], image.naturalHeight),
            resizeQuality: "high",
          }),
        )
      : Promise.resolve(null);
  };
}

/** What the pictures of the model need of the page. */
export interface StillOptions {
  readonly text: Text;
  /** The size of each picture, in pixels. */
  readonly width: number;
  readonly height: number;
  /** The longest side of the picture of a face, in pixels. */
  readonly most: number;
  /** Where the data of a picture on a face loads from; null for one that is gone. */
  readonly pictureSource: (layer: PictureLayer) => string | null;
  /** Says that one more picture is done, so that the main process waits on. */
  readonly progress?: (done: number) => void;
}

/** The pictures of the model as JPEGs, in the order of their plans, and a sheet of all of them, numbered. */
export interface StillsDrawn {
  readonly pictures: readonly Uint8Array[];
  readonly sheet: Uint8Array;
}

/**
 * The colours of the pictures, sober as a technical manual's: the new parts in a muted
 * steel blue, as SolidCraft's views outline them in blue, their walls and edges darker,
 * the arrows in the dark blue of the edges, and the edges of the others dark brown.
 */
const NEW_PART = "#a9c4e2";
const NEW_WALL = "#5d7fa5";
const NEW_EDGE = "#1f4e7a";
const ARROW = "#1f4e7a";
const PART_EDGE = "#2b2118";

/** The angle of view of the pictures from top to bottom, in degrees: narrow, so that the parts keep their shape. */
const STILL_FOV = 28;

/** How much of the picture the model fills, at most, along its width and its height. */
const STILL_FILL = 0.9;

/** The width of a picture on the sheet, in pixels, and the room of its number. */
const SHEET_WIDTH = 360;
const SHEET_GAP = 8;

/** A canvas as the bytes of a JPEG. */
async function jpegOf(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.92),
  );
  if (!blob) {
    throw new Error("The page made no JPEG of the picture.");
  }
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * The camera of a plan, close enough that what shows fills the picture: from the
 * direction of the plan, at the distance where the sphere round it fits, then nearer and
 * moved until the corners of the parts fill it, as a guide to assembling furniture
 * shows each step large.
 */
function stillCamera(
  plan: StillPlan,
  corners: readonly Vector3[],
  aspect: number,
): PerspectiveCamera {
  const camera = new PerspectiveCamera(STILL_FOV, aspect, 1, 1000);
  camera.up.set(0, 0, 1);
  const eye = new Vector3(...aimEye(plan.yaw, plan.pitch));
  const half = (STILL_FOV * Math.PI) / 360;
  const across = Math.atan(Math.tan(half) * aspect);
  const radius = Math.max(plan.radius, 1);
  let distance = radius / Math.sin(Math.min(half, across));
  const target = new Vector3(...plan.target);
  const place = () => {
    camera.position.copy(target).addScaledVector(eye, distance);
    camera.lookAt(target);
    camera.near = Math.max(0.1, distance - radius * 4);
    camera.far = distance + radius * 4;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };
  place();
  // Twice: the picture of a nearer camera shows the parts a little otherwise.
  for (let round = 0; round < 2 && corners.length > 0; round += 1) {
    let [left, right, bottom, top] = [1, -1, 1, -1];
    for (const corner of corners) {
      const at = corner.clone().project(camera);
      left = Math.min(left, at.x);
      right = Math.max(right, at.x);
      bottom = Math.min(bottom, at.y);
      top = Math.max(top, at.y);
    }
    const spread = Math.max((right - left) / 2, (top - bottom) / 2, 1e-3);
    // The middle of what shows, moved to the middle of the picture, at its depth.
    const middle = new Vector3((left + right) / 2, (bottom + top) / 2, 0)
      .setZ(target.clone().project(camera).z)
      .unproject(camera);
    target.copy(middle);
    distance *= spread / STILL_FILL;
    place();
  }
  return camera;
}

/**
 * Pictures of the model, one for each plan of src/shared/solid/stills.ts, as the steps
 * of an assembly guide show them: the parts on a white floor, lit from above with soft
 * shadows so that their depth shows, their edges drawn in a fine line, the marks of
 * their faces as the plates show them; the new parts in orange, lifted out of place
 * with a red arrow to where they go, and the parts that hide them see-through. Each
 * part and the picture of each face is made once for all the plans.
 */
export async function renderStills(
  model: SolidModel,
  plans: readonly StillPlan[],
  options: StillOptions,
): Promise<StillsDrawn> {
  const canvas = document.createElement("canvas");
  canvas.width = options.width;
  canvas.height = options.height;
  const attributes: WebGLContextAttributes = {
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
  };
  const context = canvas.getContext("webgl2", attributes);
  if (!context) {
    throw new Error(options.text("model3d.noWebgl"));
  }
  const renderer = new WebGLRenderer({ canvas, context, ...attributes });
  renderer.setPixelRatio(1);
  renderer.setSize(options.width, options.height, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = NeutralToneMapping;
  const scene = new Scene();
  scene.background = new Color("#ffffff");
  // Light from the sky and back from the floor, a lamp above that casts the shadows,
  // and a weaker one from the other side, so that no face is black.
  const sky = new HemisphereLight("#ffffff", "#cdbfae", 1.5);
  sky.position.set(0, 0, 1);
  scene.add(sky);
  const lamp = new DirectionalLight("#ffffff", 2.2);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(4096, 4096);
  lamp.shadow.radius = 4;
  scene.add(lamp, lamp.target);
  const fill = new DirectionalLight("#ffffff", 0.55);
  scene.add(fill, fill.target);
  const floor = new Mesh(
    new PlaneGeometry(1, 1),
    new ShadowMaterial({ color: "#000000", opacity: 0.2 }),
  );
  floor.receiveShadow = true;
  scene.add(floor);
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const pictureOf = facePicture(options.pictureSource);
  const disposables: { dispose(): void }[] = [];
  const kept = <T extends { dispose(): void }>(made: T): T => {
    disposables.push(made);
    return made;
  };
  const standard = (parameters: MeshStandardMaterialParameters) =>
    kept(
      new MeshStandardMaterial({
        roughness: 0.82,
        metalness: 0,
        ...parameters,
      }),
    );
  /**
   * The pictures of the marks of a face, on the wood and, for a part that a step adds,
   * on its blue as well, so that its marks keep their colours on it; null for a face
   * without marks, or where the page draws no canvas.
   */
  const texturesOf = async (
    layers: readonly FaceLayer[] | null,
    part: ModelPart,
    fresh: boolean,
  ): Promise<[Texture | null, Texture | null]> => {
    if (!layers?.length) {
      return [null, null];
    }
    const pixels = facePixels(part.width, part.height, options.most);
    const marks = await faceMarks(
      layers,
      pixels,
      part.width,
      part.height,
      pictureOf,
    );
    const textureOn = (ground: string) => {
      const face = drawnFace(pixels, marks, ground);
      if (!face) {
        return null;
      }
      const texture = kept(new CanvasTexture(face));
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = anisotropy;
      return texture;
    };
    return [textureOn(WOOD), fresh ? textureOn(NEW_PART) : null];
  };
  /** The materials of a part in each of its looks: as it is, new in the step, and see-through. */
  interface Looks {
    readonly plain: Material[];
    readonly fresh: Material[];
    readonly clear: Material[];
  }
  const parts = new Map<
    string,
    { mesh: Mesh; edges: LineSegments; looks: Looks; corners: Vector3[] }
  >();
  const shownAnywhere = new Set(plans.flatMap((plan) => plan.shown));
  const freshAnywhere = new Set(plans.flatMap((plan) => plan.focus));
  const plainEdge = kept(
    new LineBasicMaterial({
      color: PART_EDGE,
      transparent: true,
      opacity: 0.7,
    }),
  );
  const freshEdge = kept(new LineBasicMaterial({ color: NEW_EDGE }));
  const clearEdge = kept(
    new LineBasicMaterial({
      color: PART_EDGE,
      transparent: true,
      opacity: 0.25,
    }),
  );
  await Promise.all(
    model.parts
      .filter((part) => shownAnywhere.has(part.id))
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
        const fresh = freshAnywhere.has(part.id);
        const [[front, frontNew], [back, backNew]] = await Promise.all([
          texturesOf(part.front, part, fresh),
          texturesOf(part.back?.layers ?? null, part, fresh),
        ]);
        // A face with marks shows its picture, on the wood or on the blue; a face
        // without, its colour.
        const faces = (
          colour: string,
          maps: readonly (Texture | null)[],
          extra: MeshStandardMaterialParameters,
        ) =>
          maps.map((map) =>
            standard(map ? { map, ...extra } : { color: colour, ...extra }),
          );
        const looks: Looks = {
          plain: [...faces(WOOD, [front, back], {}), standard({ color: EDGE })],
          fresh: [
            ...faces(NEW_PART, [frontNew, backNew], {}),
            standard({ color: NEW_WALL }),
          ],
          clear: [
            ...faces(WOOD, [front, back], {
              transparent: true,
              opacity: 0.22,
              depthWrite: false,
            }),
            standard({
              color: EDGE,
              transparent: true,
              opacity: 0.22,
              depthWrite: false,
            }),
          ],
        };
        const mesh = new Mesh(geometry, looks.plain);
        mesh.matrixAutoUpdate = false;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const edges = new LineSegments(
          kept(new EdgesGeometry(geometry, 25)),
          plainEdge,
        );
        edges.matrixAutoUpdate = false;
        scene.add(mesh, edges);
        const { min, max } = triangles;
        const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(
          (bits) =>
            new Vector3(
              bits & 1 ? max[0] : min[0],
              bits & 2 ? max[1] : min[1],
              bits & 4 ? max[2] : min[2],
            ),
        );
        parts.set(part.id, { mesh, edges, looks, corners });
      }),
  );
  // Flat, unlit, as a drawn arrow of a manual, not a shiny thing in the scene.
  const arrowMaterial = kept(new MeshBasicMaterial({ color: ARROW }));
  const arrows: Mesh[] = [];
  const pictures: Uint8Array[] = [];
  const columns = Math.max(1, Math.ceil(Math.sqrt(plans.length)));
  const sheetHeight = Math.round(
    (SHEET_WIDTH * options.height) / options.width,
  );
  const sheet = document.createElement("canvas");
  sheet.width = columns * (SHEET_WIDTH + SHEET_GAP) + SHEET_GAP;
  sheet.height =
    Math.ceil(plans.length / columns) * (sheetHeight + SHEET_GAP) + SHEET_GAP;
  const sheetContext = sheet.getContext("2d") as CanvasRenderingContext2D;
  sheetContext.fillStyle = "#e8e8e8";
  sheetContext.fillRect(0, 0, sheet.width, sheet.height);
  try {
    for (const [at, plan] of plans.entries()) {
      const matrices = poseMatrices(model, plan.pose);
      const shown = new Set(plan.shown);
      const focus = new Set(plan.focus);
      const through = new Set(plan.through);
      const corners: Vector3[] = [];
      for (const [id, drawn] of parts) {
        const visible = shown.has(id);
        drawn.mesh.visible = visible;
        drawn.edges.visible = visible;
        if (!visible) {
          continue;
        }
        const move = plan.moves[id] ?? [0, 0, 0];
        const matrix = new Matrix4()
          .makeTranslation(...move)
          .multiply(matrices.get(id) ?? new Matrix4());
        drawn.mesh.matrix.copy(matrix);
        drawn.edges.matrix.copy(matrix);
        drawn.mesh.matrixWorldNeedsUpdate = true;
        drawn.edges.matrixWorldNeedsUpdate = true;
        const clear = through.has(id);
        drawn.mesh.material = focus.has(id)
          ? drawn.looks.fresh
          : clear
            ? drawn.looks.clear
            : drawn.looks.plain;
        drawn.mesh.castShadow = !clear;
        drawn.edges.material = focus.has(id)
          ? freshEdge
          : clear
            ? clearEdge
            : plainEdge;
        corners.push(
          ...drawn.corners.map((corner) => corner.clone().applyMatrix4(matrix)),
        );
      }
      for (const arrow of arrows.splice(0)) {
        scene.remove(arrow);
      }
      for (const { from, to, thick } of plan.arrows) {
        const start = new Vector3(...from);
        const way = new Vector3(...to).sub(start);
        const length = way.length();
        if (length < thick * 4) {
          continue;
        }
        const head = Math.min(length * 0.4, thick * 7);
        const shaft = kept(
          new CylinderGeometry(thick, thick, length - head, 16),
        );
        shaft.translate(0, (length - head) / 2, 0);
        const tip = kept(new ConeGeometry(thick * 2.4, head, 24));
        tip.translate(0, length - head / 2, 0);
        const turn = new Quaternion().setFromUnitVectors(
          new Vector3(0, 1, 0),
          way.clone().normalize(),
        );
        for (const geometry of [shaft, tip]) {
          const mesh = new Mesh(geometry, arrowMaterial);
          mesh.position.copy(start);
          mesh.quaternion.copy(turn);
          // Its shadow would lie across the parts as a stripe that means nothing.
          mesh.castShadow = false;
          scene.add(mesh);
          arrows.push(mesh);
          corners.push(start.clone(), start.clone().add(way));
        }
      }
      const camera = stillCamera(plan, corners, options.width / options.height);
      // The lamp above and to the left of the camera, its shadows to the right and back.
      const eye = camera.position.clone().sub(new Vector3(...plan.target));
      const left = new Vector3()
        .crossVectors(eye, new Vector3(0, 0, 1))
        .normalize();
      const up = new Vector3(0, 0, 1);
      const reach = Math.max(plan.radius, 1) * 2.2;
      const toward = (light: DirectionalLight, way: Vector3) => {
        light.target.position.set(...plan.target);
        light.position
          .set(...plan.target)
          .addScaledVector(way.normalize(), reach * 2);
        light.target.updateMatrixWorld();
        light.updateMatrixWorld();
      };
      toward(
        lamp,
        eye
          .clone()
          .normalize()
          .multiplyScalar(0.5)
          .addScaledVector(up, 1.1)
          .addScaledVector(left, 0.6),
      );
      toward(
        fill,
        eye
          .clone()
          .normalize()
          .addScaledVector(left, -1)
          .addScaledVector(up, 0.2),
      );
      const shadow = lamp.shadow.camera;
      shadow.left = -reach;
      shadow.right = reach;
      shadow.top = reach;
      shadow.bottom = -reach;
      shadow.near = 0.1;
      shadow.far = reach * 4;
      shadow.updateProjectionMatrix();
      lamp.shadow.bias = -0.0005;
      lamp.shadow.normalBias = (reach * 2) / 4096;
      lamp.shadow.needsUpdate = true;
      floor.position.set(plan.target[0], plan.target[1], plan.floor - 0.02);
      floor.scale.set(reach * 20, reach * 20, 1);
      renderer.render(scene, camera);
      pictures.push(await jpegOf(canvas));
      const column = at % columns;
      const row = Math.floor(at / columns);
      const x = SHEET_GAP + column * (SHEET_WIDTH + SHEET_GAP);
      const y = SHEET_GAP + row * (sheetHeight + SHEET_GAP);
      sheetContext.drawImage(canvas, x, y, SHEET_WIDTH, sheetHeight);
      sheetContext.fillStyle = "#1d1d1f";
      sheetContext.fillRect(x, y, 34, 26);
      sheetContext.fillStyle = "#ffffff";
      sheetContext.font = "bold 18px sans-serif";
      sheetContext.textBaseline = "middle";
      sheetContext.fillText(String(at + 1), x + 6, y + 13);
      options.progress?.(at + 1);
    }
    return { pictures, sheet: await jpegOf(sheet) };
  } finally {
    for (const made of disposables) {
      made.dispose();
    }
    floor.geometry.dispose();
    (floor.material as Material).dispose();
    lamp.shadow.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

/** Opens the view of a model in a stage, its controls in their own element. */
export function mountModel(
  stage: HTMLElement,
  controls: HTMLElement,
  first: SolidModel,
  options: ModelViewOptions,
): ModelView {
  const canvas = document.createElement("canvas");
  canvas.className = "model3d-canvas";
  // A system without WebGL, as a server without a graphics card, gets a reason in words.
  const attributes: WebGLContextAttributes = {
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  };
  const context = canvas.getContext("webgl2", attributes);
  if (!context) {
    throw new Error(options.text("model3d.noWebgl"));
  }
  stage.replaceChildren(canvas);
  const renderer = new WebGLRenderer({ canvas, context, ...attributes });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 1, 1000);
  camera.up.set(0, 0, 1);
  scene.add(camera);
  scene.add(new AmbientLight(0xffffff, 1.1));
  // A light from the camera, a little above it and to its left, so that each face that
  // the user turns toward them shows.
  const lamp = new DirectionalLight(0xffffff, 1.8);
  lamp.position.set(-0.4, 0.6, 1);
  camera.add(lamp);
  camera.add(lamp.target);
  const wood = new MeshLambertMaterial({ color: WOOD });
  const edge = new MeshLambertMaterial({ color: EDGE });
  // The plain parts in one batch, their wood and walls in the colours of their corners:
  // white times those colours, lit as wood and edge are.
  const plain = new MeshLambertMaterial({ vertexColors: true });
  const [woodColour, edgeColour] = [new Color(WOOD), new Color(EDGE)];
  let batch: BatchedMesh | null = null;
  const placed = new Matrix4();
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  // The pictures of faces by their keys, and the pictures on them decoded at the size
  // that a face shows them, by their keys and that size: a change elsewhere keeps both.
  const pictures = new Map<string, Promise<Texture | null>>();
  const decoded = new Map<
    string,
    Promise<ImageBitmap | HTMLImageElement | null>
  >();
  let model = first;
  let drawn = new Map<string, DrawnPart>();
  let moved = 0;
  let orbit: Orbit = fitOrbit(model.min, model.max, 1);
  let fitted = false;
  let apart = 0;
  let pose: Record<string, number> = {};
  let frames = 0;
  let drawMs = 0;
  let loading = 0;
  let builds = 0;
  let buildMs = 0;
  let textureBytes = 0;
  let pending = 0;
  let disposed = false;
  let signature = "";
  let drawnSize: [number, number] = [0, 0];
  let flight = 0;

  const size = () => {
    const box = stage.getBoundingClientRect();
    return {
      width: Math.max(1, Math.round(box.width)),
      height: Math.max(1, Math.round(box.height)),
    };
  };

  const draw = () => {
    pending = 0;
    if (disposed) {
      return;
    }
    const started = performance.now();
    const { width, height } = size();
    if (!fitted) {
      orbit = fitOrbit(model.min, model.max, width / height);
      fitted = true;
    }
    // A new size only where it changed: a canvas sized anew drops what it drew.
    if (width !== drawnSize[0] || height !== drawnSize[1]) {
      renderer.setSize(width, height, false);
      drawnSize = [width, height];
    }
    camera.aspect = width / height;
    const range = depthRange(orbit);
    camera.near = range.near;
    camera.far = range.far;
    camera.position.set(...eyeOf(orbit));
    camera.lookAt(...orbit.target);
    camera.updateProjectionMatrix();
    const matrices = poseMatrices(model, pose);
    const offsets = apartOffsets(drawn, apart);
    moved = 0;
    for (const [id, part] of drawn) {
      const offset = offsets.get(id) as Vector3;
      moved += offset.length() > 0 ? 1 : 0;
      const matrix = part.mesh?.matrix ?? placed;
      matrix
        .makeTranslation(offset)
        .multiply(matrices.get(id) ?? new Matrix4());
      if (part.mesh) {
        part.mesh.matrixWorldNeedsUpdate = true;
      } else {
        batch?.setMatrixAt(part.instance, matrix);
      }
    }
    renderer.render(scene, camera);
    frames += 1;
    drawMs += performance.now() - started;
  };

  /** Draws the next frame, once however often something asks. */
  const redraw = () => {
    if (!pending && !disposed) {
      pending = requestAnimationFrame(draw);
    }
  };

  /** A picture on a face, decoded at the size that the face shows it, once for each size. */
  const decode = facePicture(options.pictureSource);
  const pictureOf: FacePicture = (layer, pixels) => {
    const key = `${layer.key}@${pixels[0]}x${pixels[1]}`;
    let made = decoded.get(key);
    if (!made) {
      made = decode(layer, pixels);
      decoded.set(key, made);
    }
    return made;
  };

  /** The picture of the marks of a face, on the wood, as a texture; null where it doesn't load. */
  const faceTexture = async (
    layers: readonly FaceLayer[],
    pixels: readonly [number, number],
    width: number,
    height: number,
  ): Promise<Texture | null> => {
    const canvas = await markedFace(layers, pixels, width, height, pictureOf);
    if (!canvas) {
      return null;
    }
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = anisotropy;
    // With the smaller copies that the card makes of it, a third more.
    textureBytes += Math.round((pixels[0] * pixels[1] * 4 * 4) / 3);
    texture.addEventListener("dispose", () => {
      textureBytes -= Math.round((pixels[0] * pixels[1] * 4 * 4) / 3);
    });
    return texture;
  };

  const textureOf = (
    key: string,
    layers: readonly FaceLayer[],
    pixels: readonly [number, number],
    width: number,
    height: number,
  ): Promise<Texture | null> => {
    let made = pictures.get(key);
    if (!made) {
      loading += 1;
      made = faceTexture(layers, pixels, width, height).then((texture) => {
        loading -= 1;
        return texture;
      });
      pictures.set(key, made);
    }
    return made;
  };

  /**
   * The geometry of a part, as three.js takes it: for the batch with the colour of each
   * corner, wood on its faces and edge on its walls, in place of the groups of materials.
   */
  const geometryOf = (part: SolidModel["parts"][number], coloured: boolean) => {
    const triangles = partMesh(part, model.thickness);
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new BufferAttribute(triangles.positions, 3),
    );
    geometry.setAttribute("normal", new BufferAttribute(triangles.normals, 3));
    geometry.setAttribute("uv", new BufferAttribute(triangles.uvs, 2));
    geometry.setIndex(new BufferAttribute(triangles.indices, 1));
    if (coloured) {
      const colours = new Float32Array(triangles.positions.length);
      for (const group of triangles.groups) {
        const colour = group.material === WALL ? edgeColour : woodColour;
        for (let at = group.start; at < group.start + group.count; at += 1) {
          colour.toArray(colours, (triangles.indices[at] as number) * 3);
        }
      }
      geometry.setAttribute("color", new BufferAttribute(colours, 3));
    } else {
      for (const group of triangles.groups) {
        geometry.addGroup(group.start, group.count, group.material);
      }
    }
    return { geometry, min: triangles.min, max: triangles.max };
  };

  /** Drops a part that the view drew: its mesh or its place in the batch, and the materials of its faces. */
  const drop = (part: DrawnPart) => {
    if (!part.mesh) {
      batch?.deleteGeometry(part.geometry);
      return;
    }
    scene.remove(part.mesh);
    part.mesh.geometry.dispose();
    for (const material of part.materials) {
      if (material !== wood && material !== edge) {
        material.dispose();
      }
    }
  };

  /**
   * Puts plain parts into the batch, which grows where it has no room for them: first by
   * packing what it holds, then by half again as much as it needs.
   */
  const intoBatch = (
    parts: readonly { shown: DrawnPart; geometry: BufferGeometry }[],
  ) => {
    if (parts.length === 0) {
      return;
    }
    let vertices = 0;
    let indices = 0;
    for (const { geometry } of parts) {
      vertices += geometry.getAttribute("position").count;
      indices += geometry.getIndex()?.count ?? 0;
    }
    if (!batch) {
      batch = new BatchedMesh(
        Math.ceil(parts.length * 1.5) + 16,
        Math.ceil(vertices * 1.5) + 1024,
        Math.ceil(indices * 1.5) + 2048,
        plain,
      );
      // The whole batch is never left out: each part is, where the camera doesn't see it.
      batch.frustumCulled = false;
      // Opaque wood, which needs no order.
      batch.sortObjects = false;
      scene.add(batch);
    }
    if (
      batch.unusedVertexCount < vertices ||
      batch.unusedIndexCount < indices
    ) {
      batch.optimize();
    }
    if (
      batch.unusedVertexCount < vertices ||
      batch.unusedIndexCount < indices
    ) {
      const geometry = batch.geometry;
      const most = geometry.getAttribute("position").count;
      const indexed = geometry.getIndex()?.count ?? 0;
      batch.setGeometrySize(
        Math.ceil((most + vertices) * 1.5),
        Math.ceil((indexed + indices) * 1.5),
      );
    }
    if (batch.maxInstanceCount - batch.instanceCount < parts.length) {
      batch.setInstanceCount(
        Math.ceil((batch.instanceCount + parts.length) * 1.5),
      );
    }
    for (const { shown, geometry } of parts) {
      shown.geometry = batch.addGeometry(geometry);
      shown.instance = batch.addInstance(shown.geometry);
      // The batch keeps a copy of it.
      geometry.dispose();
    }
  };

  /**
   * The parts of the model as the view draws them: a part whose shape and place didn't
   * change keeps its mesh, and a face whose marks didn't change keeps its picture.
   */
  const build = () => {
    const started = performance.now();
    const before = drawn;
    drawn = new Map();
    const used = new Set<string>();
    const pictured = new Set<string>();
    // The plain parts new to the batch, with their geometry, put in once the parts that
    // went left their room.
    const batched: { shown: DrawnPart; geometry: BufferGeometry }[] = [];
    for (const part of model.parts) {
      const kept = before.get(part.id);
      const marked = Boolean(part.front?.length || part.back?.layers.length);
      let shown: DrawnPart;
      if (kept && kept.key === part.key && (kept.mesh !== null) === marked) {
        before.delete(part.id);
        shown = kept;
      } else if (!marked) {
        const { geometry, min, max } = geometryOf(part, true);
        shown = {
          mesh: null,
          geometry: -1,
          instance: -1,
          min,
          max,
          key: part.key,
          materials: [],
          faces: [null, null],
        };
        batched.push({ shown, geometry });
      } else {
        const { geometry, min, max } = geometryOf(part, false);
        const materials: Material[] = [wood, wood, edge];
        const mesh = new Mesh(geometry, materials);
        mesh.matrixAutoUpdate = false;
        scene.add(mesh);
        shown = {
          mesh,
          geometry: -1,
          instance: -1,
          min,
          max,
          key: part.key,
          materials,
          faces: [null, null],
        };
      }
      drawn.set(part.id, shown);
      if (!shown.mesh) {
        continue;
      }
      const pixels = facePixels(part.width, part.height, options.most);
      const faces = [part.front, part.back?.layers ?? null];
      faces.forEach((layers, at) => {
        const key = layers ? faceKey(layers, pixels) : null;
        if (key === shown.faces[at]) {
          if (key) {
            used.add(key);
          }
          return;
        }
        shown.faces[at] = key;
        const old = shown.materials[at] as Material;
        if (old !== wood) {
          old.dispose();
        }
        shown.materials[at] = wood;
        if (!(key && layers)) {
          redraw();
          return;
        }
        used.add(key);
        void textureOf(key, layers, pixels, part.width, part.height).then(
          (texture) => {
            if (
              texture &&
              !disposed &&
              drawn.get(part.id) === shown &&
              shown.faces[at] === key
            ) {
              shown.materials[at] = new MeshLambertMaterial({ map: texture });
              redraw();
            }
          },
        );
      });
    }
    // The parts that the model no longer has, or that changed, go. Each that leaves the
    // batch goes through all of its parts: where most of them go, the batch starts anew.
    const leaving = [...before.values()].filter((part) => !part.mesh).length;
    if (batch && leaving > 1000 && leaving * 2 > batch.instanceCount) {
      scene.remove(batch);
      batch.dispose();
      batch = null;
      const byId = new Map(model.parts.map((part) => [part.id, part]));
      for (const [id, shown] of drawn) {
        const part = byId.get(id);
        if (part && !shown.mesh && shown.geometry >= 0) {
          batched.push({ shown, geometry: geometryOf(part, true).geometry });
        }
      }
    }
    for (const part of before.values()) {
      drop(part);
    }
    intoBatch(batched);
    // The pictures of faces that the model no longer has go, and the pictures decoded
    // for them alone.
    for (const [key, made] of pictures) {
      if (!used.has(key)) {
        pictures.delete(key);
        void made.then((texture) => texture?.dispose());
      }
    }
    for (const part of model.parts) {
      for (const layers of [part.front, part.back?.layers]) {
        for (const layer of layers ?? []) {
          if (layer.kind === "picture") {
            pictured.add(layer.key);
          }
        }
      }
    }
    for (const key of decoded.keys()) {
      if (!pictured.has(key.slice(0, key.lastIndexOf("@")))) {
        decoded.delete(key);
      }
    }
    builds += 1;
    buildMs = performance.now() - started;
  };

  const showControls = () => {
    const joints = model.joints
      .map((joint) => `${joint.name}:${joint.min}:${joint.max}:${joint.kind}`)
      .join("|");
    const next = `${model.parts.length > 0}|${model.assembled}|${model.thicknessKnown}|${model.thickness}|${joints}`;
    if (next === signature) {
      return;
    }
    signature = next;
    controls.innerHTML = controlsHtml(
      model,
      options.text,
      options.locale,
      options.touch,
    );
    const slider = controls.querySelector<HTMLInputElement>("[data-apart]");
    if (slider) {
      slider.value = String(Math.round(apart * 100));
    }
    for (const input of controls.querySelectorAll<HTMLInputElement>(
      "[data-joint]",
    )) {
      const name = input.dataset.joint ?? "";
      const value = pose[name] ?? 0;
      input.value = String(value);
      showJoint(input, value);
    }
    pose = Object.fromEntries(
      model.joints.map((joint) => [joint.name, pose[joint.name] ?? 0]),
    );
  };

  const showJoint = (input: HTMLInputElement, value: number) => {
    const joint = model.joints.find(
      (each) => each.name === input.dataset.joint,
    );
    const output = input.parentElement?.querySelector("output");
    if (joint && output) {
      output.textContent = jointValueText(joint, value, options.locale);
    }
  };

  const onInput = (event: Event) => {
    const input = event.target as HTMLInputElement;
    if (input.matches("[data-apart]")) {
      cancelAnimationFrame(flight);
      apart = Number(input.value) / 100;
    } else if (input.matches("[data-joint]")) {
      const value = Number(input.value);
      pose = { ...pose, [input.dataset.joint ?? ""]: value };
      showJoint(input, value);
    }
    redraw();
  };
  const onClick = (event: Event) => {
    const target = event.target as HTMLElement;
    if (target.closest("[data-reset]")) {
      view.reset();
    } else if (target.closest("[data-assemble]")) {
      options.assemble?.();
    }
  };
  controls.addEventListener("input", onInput);
  controls.addEventListener("click", onClick);

  const gestures = new Gestures();
  const onDown = (event: PointerEvent) => {
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // A pointer that the browser doesn't know, as of a test: it moves the model all the same.
    }
    gestures.down(
      event.pointerId,
      event.clientX,
      event.clientY,
      event.shiftKey ? 2 : event.button,
      event.pointerType === "touch",
    );
  };
  const onMove = (event: PointerEvent) => {
    const { height } = size();
    for (const gesture of gestures.move(
      event.pointerId,
      event.clientX,
      event.clientY,
    )) {
      orbit =
        gesture.kind === "turn"
          ? turned(orbit, gesture.dx, gesture.dy)
          : gesture.kind === "pan"
            ? panned(orbit, gesture.dx, gesture.dy, height)
            : zoomed(orbit, gesture.factor);
      redraw();
    }
  };
  const onUp = (event: PointerEvent) => gestures.up(event.pointerId);
  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    const gesture = wheelGesture(event.deltaY, event.deltaMode === 1);
    if (gesture.kind === "zoom") {
      orbit = zoomed(orbit, gesture.factor);
      redraw();
    }
  };
  const onMenu = (event: Event) => event.preventDefault();
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("contextmenu", onMenu);
  const resized = new ResizeObserver(redraw);
  resized.observe(stage);

  const probe: ModelProbe = {
    project: (point) => {
      const { width, height } = size();
      const at = new Vector3(...point).project(camera);
      return [((at.x + 1) / 2) * width, ((1 - at.y) / 2) * height];
    },
    state: () => ({
      yaw: orbit.yaw,
      pitch: orbit.pitch,
      distance: orbit.distance,
      apart,
      moved,
      drawn: drawn.size,
      frames,
      drawMs,
      pictures: pictures.size,
      loading,
      builds,
      buildMs,
      textureBytes,
    }),
  };
  (stage as HTMLElement & { model3d?: ModelProbe }).model3d = probe;

  const view: ModelView = {
    update(next) {
      const grew =
        next.parts.length > 0 &&
        (model.parts.length === 0 ||
          next.max.some(
            (value, axis) =>
              Math.abs(value - (model.max[axis] as number)) >
              orbit.radius * 0.5,
          ));
      model = next;
      if (grew) {
        fitted = false;
      }
      showControls();
      build();
      stage.dataset.parts = String(model.parts.length);
      redraw();
    },
    reset() {
      fitted = false;
      redraw();
    },
    flyIn() {
      cancelAnimationFrame(flight);
      let started: number | null = null;
      const step = (now: number) => {
        started ??= now;
        apart = flyInApart(now - started);
        const slider = controls.querySelector<HTMLInputElement>("[data-apart]");
        if (slider) {
          slider.value = String(Math.round(apart * 100));
        }
        redraw();
        if (apart > 0 && !disposed) {
          flight = requestAnimationFrame(step);
        }
      };
      apart = 1;
      flight = requestAnimationFrame(step);
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(pending);
      cancelAnimationFrame(flight);
      resized.disconnect();
      controls.removeEventListener("input", onInput);
      controls.removeEventListener("click", onClick);
      for (const part of drawn.values()) {
        drop(part);
      }
      for (const made of pictures.values()) {
        void made.then((texture) => texture?.dispose());
      }
      decoded.clear();
      batch?.dispose();
      wood.dispose();
      edge.dispose();
      plain.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      delete (stage as HTMLElement & { model3d?: ModelProbe }).model3d;
    },
  };
  showControls();
  build();
  stage.dataset.parts = String(model.parts.length);
  redraw();
  return view;
}
