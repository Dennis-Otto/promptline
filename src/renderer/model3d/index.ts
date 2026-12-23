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
  DoubleSide,
  EdgesGeometry,
  FrontSide,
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
import {
  type Flip,
  thickOf,
  type Vector,
} from "../../shared/document/assembly.ts";
import type { Locale, Text } from "../../shared/i18n.ts";
import { eyeOf as aimEye } from "../../shared/solid/aim.ts";
import { WOOD } from "../../shared/solid/build.ts";
import type {
  FaceLayer,
  ModelLook,
  ModelPart,
  SolidModel,
} from "../../shared/solid/model.ts";
import {
  type PackedModel,
  type PackedPart,
  type PackedShape,
  sameShape,
} from "../../shared/solid/packed.ts";
import {
  CLEAR_EDGE,
  CLEAR_SHEET,
  withOpacity,
} from "../../shared/solid/product.ts";
import type { StillDetail, StillPlan } from "../../shared/solid/stills.ts";
import { burntPicture } from "../burnt-picture.ts";
import { canvasFile } from "../canvas-file/index.ts";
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
import {
  type Gesture,
  Gestures,
  keyGesture,
  wheelGesture,
} from "./gestures.ts";
import { type PartMesh, partMesh, placedMatrix, worldBounds } from "./mesh.ts";
import { type MeshShape, type MeshWorker, mesher } from "./mesher.ts";
import { apartOffsets, flyInApart, poseMatrices } from "./motion.ts";
import {
  depthRange,
  eyeOf,
  FOV,
  fitOrbit,
  type ModelViewName,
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
  /** Starts the worker that makes the meshes of the parts; without, the page makes them between its frames. */
  readonly worker?: () => MeshWorker;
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
    /** How many parts the view shows moved apart, how many it draws, and how many of them it shows already, their shapes made. */
    readonly moved: number;
    readonly drawn: number;
    readonly shown: number;
    readonly frames: number;
    readonly drawMs: number;
    readonly pictures: number;
    readonly loading: number;
    /** How many times the model was laid out, and how long the last took, in ms. */
    readonly builds: number;
    readonly buildMs: number;
    /** The bytes of the pictures of faces on the graphics card, their smaller copies included. */
    readonly textureBytes: number;
    /** How many meshes of shapes the view made since it opened, how many it is making, and whether a worker makes them. */
    readonly meshes: number;
    readonly meshing: number;
    readonly offPage: boolean;
  };
}

/** A view of the model in a stage of the page, with its controls. */
export interface ModelView {
  /** Shows the model as it changed, the camera and the joints where they stand. */
  update(model: PackedModel): void;
  /** Brings the camera back to show the model whole. */
  reset(): void;
  /** Brings the parts together from apart, as they were just assembled. */
  flyIn(): void;
  dispose(): void;
}

/**
 * A shape that the view makes once, for all the parts of the same points, thickness and
 * kind, such as the copies of a wheel, wherever they lie: for meshes of their own, or
 * for the batch of plain parts, in the colours of their corners.
 */
interface ShapeMade {
  readonly key: string;
  readonly shape: PackedShape;
  /** The size of the box of its parts, and how their backs were turned over. */
  readonly width: number;
  readonly height: number;
  readonly flip: Flip;
  /** How thick it is, in mm. */
  readonly thickness: number;
  readonly coloured: boolean;
  /** Its geometry for meshes of their own, once made. */
  geometry: BufferGeometry | null;
  /** Its geometry in the batch, once made; -1 until then. */
  batched: number;
  /** Whether it was made, and whether no part takes it any more. */
  ready: boolean;
  gone: boolean;
  /** The parts that take it. */
  readonly users: Set<DrawnPart>;
}

/**
 * A part as the view draws it: its shape, its mesh or its place in the batch of plain
 * parts once the shape is made, where it lies and its box there at rest, the key of its
 * shape where it lies and the faces on it.
 */
interface DrawnPart {
  readonly made: ShapeMade;
  /**
   * Its mesh, where a face of it shows marks; null for a part of plain wood, which the
   * batch draws with all the others in one go: thousands of parts lying flat would else
   * take three draws each, and turn at a few frames a second.
   */
  mesh: Mesh | null;
  /** Its instance in the batch; -1 until it is in it, or for a mesh. */
  instance: number;
  readonly marked: boolean;
  /** Where its shape lies, from its own frame. */
  readonly placed: Matrix4;
  min: Vector;
  max: Vector;
  key: string;
  /** The materials of its laser side, its back and its walls, which a picture of a face takes. */
  readonly materials: Material[];
  /** The key of the picture on its laser side and on its back; null for plain wood. */
  readonly faces: [string | null, string | null];
  /** The part that it took the place of, which the view draws until its shape is made. */
  replaces: DrawnPart | null;
}

/** A picture as a canvas draws it: decoded, as the page loaded it, or burnt in. */
type Drawable = ImageBitmap | HTMLImageElement | HTMLCanvasElement;

/** A picture loaded and decoded, as an image of the page; null where it doesn't load. */
async function loaded(
  source: string,
  decode: (image: HTMLImageElement) => Promise<Drawable>,
): Promise<Drawable | null> {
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
) => Promise<Drawable | null>;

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
 * The picture of the marks of a face on its material, as a canvas; null where the page
 * draws no canvas.
 */
async function markedFace(
  layers: readonly FaceLayer[],
  pixels: readonly [number, number],
  width: number,
  height: number,
  pictureOf: FacePicture,
  ground: string,
): Promise<HTMLCanvasElement | null> {
  return drawnFace(
    pixels,
    await faceMarks(layers, pixels, width, height, pictureOf),
    ground,
  );
}

/** The colours of a model where its design names no material: plywood, its walls darker. */
const PLYWOOD: ModelLook = { sheet: WOOD, edge: EDGE, clear: false };

/** The ground of the marks of a face: the sheet, or how little of a clear one shows. */
const groundOf = ({ sheet, clear }: ModelLook) =>
  clear ? withOpacity(sheet, CLEAR_SHEET) : sheet;

/** How a material of a clear sheet, of its faces or its walls, lets see what lies behind it. */
const seenThrough = (clear: boolean, opacity: number) => ({
  transparent: clear,
  opacity: clear ? opacity : 1,
  depthWrite: !clear,
  side: clear ? DoubleSide : FrontSide,
});

/**
 * A picture on a face from where the page has it, decoded at the size that the face shows
 * it, and burnt in where the laser engraves it.
 */
function facePicture(
  source: (layer: PictureLayer) => string | null,
): FacePicture {
  return (layer, pixels) => {
    const url = source(layer);
    return url
      ? loaded(url, async (image) => {
          const bitmap = await createImageBitmap(image, {
            resizeWidth: Math.min(pixels[0], image.naturalWidth),
            resizeHeight: Math.min(pixels[1], image.naturalHeight),
            resizeQuality: "high",
          });
          if (layer.burn === undefined) {
            return bitmap;
          }
          const burnt = burntPicture(bitmap, layer.burn);
          bitmap.close();
          return burnt;
        })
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

/** The close look at a small part: the room beside the picture, and the circle in it, as shares of its height. */
const DETAIL_ROOM = 0.66;
const DETAIL_CIRCLE = 0.6;

/** How thick the lines round a close look are, as a share of the height of the picture. */
const DETAIL_LINE = 0.004;

/** The camera of a close look: from the direction of the plan, its circle filled by what it shows. */
function detailCamera(plan: StillPlan, detail: StillDetail): PerspectiveCamera {
  const camera = new PerspectiveCamera(STILL_FOV, 1, 1, 1000);
  camera.up.set(0, 0, 1);
  const radius = Math.max(detail.radius, 1);
  const distance = radius / Math.sin((STILL_FOV * Math.PI) / 360);
  const target = new Vector3(...detail.target);
  camera.position
    .copy(target)
    .addScaledVector(new Vector3(...aimEye(plan.yaw, plan.pitch)), distance);
  camera.lookAt(target);
  // Past what stands before the part, which would fill the circle.
  camera.near = Math.max(0.1, distance - radius * 2);
  camera.far = distance + radius * 40;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return camera;
}

/**
 * The picture with the close look beside it: a circle round the small part in the
 * picture, joined by two lines to the large circle that shows it, as a drawing of a
 * manual marks a detail. `close` draws the close look onto the canvas of the picture.
 */
function withDetail(
  canvas: HTMLCanvasElement,
  camera: PerspectiveCamera,
  detail: StillDetail,
  close: () => void,
): HTMLCanvasElement {
  const { width, height } = canvas;
  const page = document.createElement("canvas");
  page.width = Math.round(width + height * DETAIL_ROOM);
  page.height = height;
  const pen = page.getContext("2d") as CanvasRenderingContext2D;
  pen.fillStyle = "#ffffff";
  pen.fillRect(0, 0, page.width, page.height);
  pen.drawImage(canvas, 0, 0);
  // Where the part lies in the picture, and how large it is there.
  const middle = new Vector3(...detail.target);
  const at = middle.clone().project(camera);
  const depth = middle.distanceTo(camera.position);
  const small =
    (detail.radius / (depth * Math.tan((STILL_FOV * Math.PI) / 360))) *
    (height / 2);
  const [x, y] = [((at.x + 1) / 2) * width, ((1 - at.y) / 2) * height];
  const large = (height * DETAIL_CIRCLE) / 2;
  const [cx, cy] = [page.width - large - height * 0.02, height / 2];
  pen.lineWidth = height * DETAIL_LINE;
  pen.strokeStyle = ARROW;
  // The two lines that touch both circles from outside, above and below.
  const apart = Math.hypot(cx - x, cy - y);
  const heading = Math.atan2(cy - y, cx - x);
  const open = Math.acos((small - large) / apart);
  pen.beginPath();
  for (const side of [1, -1]) {
    const angle = heading + side * open;
    const [ax, ay] = [Math.cos(angle), Math.sin(angle)];
    pen.moveTo(x + small * ax, y + small * ay);
    pen.lineTo(cx + large * ax, cy + large * ay);
  }
  pen.globalAlpha = 0.45;
  pen.stroke();
  pen.globalAlpha = 1;
  pen.beginPath();
  pen.arc(x, y, small, 0, Math.PI * 2);
  pen.stroke();
  close();
  const edge = Math.min(width, height);
  pen.save();
  pen.beginPath();
  pen.arc(cx, cy, large, 0, Math.PI * 2);
  pen.clip();
  pen.drawImage(
    canvas,
    (width - edge) / 2,
    (height - edge) / 2,
    edge,
    edge,
    cx - large,
    cy - large,
    large * 2,
    large * 2,
  );
  pen.restore();
  pen.lineWidth = height * DETAIL_LINE * 1.5;
  pen.beginPath();
  pen.arc(cx, cy, large, 0, Math.PI * 2);
  pen.stroke();
  return page;
}

/** A canvas as the bytes of a JPEG. */
async function jpegOf(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  // In a worker: on the page, each would wait until the page rests.
  const bytes = await canvasFile(canvas, "image/jpeg", 0.92);
  if (!bytes) {
    throw new Error("The page made no JPEG of the picture.");
  }
  return bytes;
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
 * their faces as the plates show them; the new parts in blue, lifted out of place with
 * a dark arrow to where they go, and the parts that hide them see-through. Each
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
  const look = model.look ?? PLYWOOD;
  const pictureOf = facePicture(options.pictureSource);
  const disposables: { dispose(): void }[] = [];
  const kept = <T extends { dispose(): void }>(made: T): T => {
    disposables.push(made);
    return made;
  };
  /** Lets all of it go, the context too: a page has few of them, and past those the oldest goes, such as that of the canvas. */
  const letGo = () => {
    for (const made of disposables) {
      made.dispose();
    }
    floor.geometry.dispose();
    (floor.material as Material).dispose();
    lamp.shadow.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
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
    return [textureOn(groundOf(look)), fresh ? textureOn(NEW_PART) : null];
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
          plain: [
            ...[front, back].map((map) =>
              standard({
                ...(map ? { map } : { color: look.sheet }),
                ...seenThrough(look.clear, map ? 1 : CLEAR_SHEET),
              }),
            ),
            standard({
              color: look.edge,
              ...seenThrough(look.clear, CLEAR_EDGE),
            }),
          ],
          fresh: [
            ...faces(NEW_PART, [frontNew, backNew], {}),
            standard({ color: NEW_WALL }),
          ],
          clear: [
            ...faces(look.sheet, [front, back], {
              transparent: true,
              opacity: 0.22,
              depthWrite: false,
            }),
            standard({
              color: look.edge,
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
  ).catch((error: unknown) => {
    letGo();
    throw error;
  });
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
      const { detail } = plan;
      const picture = detail
        ? withDetail(canvas, camera, detail, () => {
            // The same scene and shadows, square in the middle of the canvas.
            const edge = Math.min(options.width, options.height);
            const [left, bottom] = [
              (options.width - edge) / 2,
              (options.height - edge) / 2,
            ];
            renderer.setViewport(left, bottom, edge, edge);
            renderer.render(scene, detailCamera(plan, detail));
            renderer.setViewport(0, 0, options.width, options.height);
          })
        : canvas;
      pictures.push(await jpegOf(picture));
      const column = at % columns;
      const row = Math.floor(at / columns);
      const x = SHEET_GAP + column * (SHEET_WIDTH + SHEET_GAP);
      const y = SHEET_GAP + row * (sheetHeight + SHEET_GAP);
      // A picture with a close look is wider: whole on the sheet, over white.
      const scale = Math.min(
        SHEET_WIDTH / picture.width,
        sheetHeight / picture.height,
      );
      sheetContext.fillStyle = "#ffffff";
      sheetContext.fillRect(x, y, SHEET_WIDTH, sheetHeight);
      sheetContext.drawImage(
        picture,
        x + (SHEET_WIDTH - picture.width * scale) / 2,
        y + (sheetHeight - picture.height * scale) / 2,
        picture.width * scale,
        picture.height * scale,
      );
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
    letGo();
  }
}

/** Opens the view of a model in a stage, its controls in their own element. */
export function mountModel(
  stage: HTMLElement,
  controls: HTMLElement,
  first: PackedModel,
  options: ModelViewOptions,
): ModelView {
  const canvas = document.createElement("canvas");
  canvas.className = "model3d-canvas";
  canvas.tabIndex = 0;
  canvas.setAttribute(
    "aria-label",
    options.text(options.touch ? "model3d.hintTouch" : "model3d.hint"),
  );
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
  const wood = new MeshLambertMaterial();
  const edge = new MeshLambertMaterial();
  // The plain parts in one batch, whose corners say by red and green whether they are of a
  // face or of a wall: the shader gives them the colours of wood and edge, so that another
  // material makes no shape anew.
  const plain = new MeshLambertMaterial({ vertexColors: true });
  const colours = {
    wood: [1, 0, 0] as unknown as Vector,
    edge: [0, 1, 0] as unknown as Vector,
  };
  const wallOpacity = { value: 1 };
  plain.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      sheetColor: { value: wood.color },
      wallColor: { value: edge.color },
      wallOpacity,
    });
    shader.fragmentShader = `uniform vec3 sheetColor;\nuniform vec3 wallColor;\nuniform float wallOpacity;\n${shader.fragmentShader.replace(
      "#include <color_fragment>",
      "diffuseColor.rgb *= vColor.r * sheetColor + vColor.g * wallColor;\n\tdiffuseColor.a *= vColor.r + vColor.g * wallOpacity;",
    )}`;
  };
  let look: ModelLook | null = null;
  /** Gives the materials of all parts the look of the model, as the user chose a material. */
  const dress = (next: ModelLook) => {
    if (look && JSON.stringify(look) === JSON.stringify(next)) {
      return;
    }
    look = next;
    stage.toggleAttribute("data-clear", next.clear);
    wood.color.set(next.sheet);
    edge.color.set(next.edge);
    wood.setValues(seenThrough(next.clear, CLEAR_SHEET));
    edge.setValues(seenThrough(next.clear, CLEAR_EDGE));
    plain.setValues(seenThrough(next.clear, CLEAR_SHEET));
    wallOpacity.value = next.clear ? CLEAR_EDGE / CLEAR_SHEET : 1;
    for (const material of [wood, edge, plain]) {
      material.needsUpdate = true;
    }
    if (batch) {
      batch.sortObjects = next.clear;
    }
  };
  let batch: BatchedMesh | null = null;
  const placing = new Matrix4();
  const still = new Matrix4();
  // The shapes made or being made, by their keys: the same points, thickness and kind.
  const shapes = new Map<string, ShapeMade[]>();
  const maker = mesher(options.worker ?? null);
  let meshes = 0;
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  // The pictures of faces by their keys, and the pictures on them decoded at the size
  // that a face shows them, by their keys and that size: a change elsewhere keeps both.
  const pictures = new Map<string, Promise<Texture | null>>();
  const decoded = new Map<string, Promise<Drawable | null>>();
  let model = first;
  let drawn = new Map<string, DrawnPart>();
  let moved = 0;
  let orbit: Orbit = fitOrbit(model.min, model.max, 1);
  let fitted = false;
  /** Where the view looks from as it is fitted next. */
  let from: ModelViewName = "corner";
  /** Whether each part lies where it shows; not once the model, a joint or the slider moved one. */
  let placed = false;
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
      orbit = fitOrbit(model.min, model.max, width / height, from);
      fitted = true;
    }
    // As sharp as the screen that the window is on now, which may be another since.
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (ratio !== renderer.getPixelRatio()) {
      renderer.setPixelRatio(ratio);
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
    if (!placed) {
      place();
      placed = true;
    }
    renderer.render(scene, camera);
    frames += 1;
    drawMs += performance.now() - started;
  };

  /**
   * Puts each part where its joints and the slider have it. A turn of the view moves only
   * the camera: at ten thousand parts, this takes nine milliseconds of a frame.
   */
  const place = () => {
    const matrices = poseMatrices(model, pose);
    const offsets = apartOffsets(drawn, apart);
    moved = 0;
    for (const [id, part] of drawn) {
      const offset = offsets.get(id) as Vector3;
      moved += offset.length() > 0 ? 1 : 0;
      const matrix = part.mesh?.matrix ?? placing;
      matrix
        .makeTranslation(offset)
        .multiply(matrices.get(id) ?? still)
        .multiply(part.placed);
      if (part.mesh) {
        part.mesh.matrixWorldNeedsUpdate = true;
      } else if (part.instance >= 0) {
        batch?.setMatrixAt(part.instance, matrix);
      }
    }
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
    const key = `${layer.key}@${pixels[0]}x${pixels[1]}${layer.burn ?? ""}`;
    let made = decoded.get(key);
    if (!made) {
      made = decode(layer, pixels);
      decoded.set(key, made);
    }
    return made;
  };

  /** The picture of the marks of a face, on its material, as a texture; null where it doesn't load. */
  const faceTexture = async (
    layers: readonly FaceLayer[],
    pixels: readonly [number, number],
    width: number,
    height: number,
  ): Promise<Texture | null> => {
    const canvas = await markedFace(
      layers,
      pixels,
      width,
      height,
      pictureOf,
      groundOf(look as ModelLook),
    );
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

  /** The geometry of a shape, as three.js takes it: for the batch with the colour of each corner, else with its groups of materials. */
  const geometryOf = (mesh: PartMesh) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(mesh.positions, 3));
    geometry.setAttribute("normal", new BufferAttribute(mesh.normals, 3));
    if (mesh.colours) {
      geometry.setAttribute("color", new BufferAttribute(mesh.colours, 3));
    } else {
      geometry.setAttribute("uv", new BufferAttribute(mesh.uvs, 2));
      for (const group of mesh.groups) {
        geometry.addGroup(group.start, group.count, group.material);
      }
    }
    geometry.setIndex(new BufferAttribute(mesh.indices, 1));
    return geometry;
  };

  /**
   * The batch of plain parts with room for so many more points, indices and parts, which
   * grows where it has none: first by packing what it holds, then by half again as much
   * as it needs.
   */
  const room = (
    vertices: number,
    indices: number,
    instances: number,
  ): BatchedMesh => {
    if (!batch) {
      batch = new BatchedMesh(
        Math.ceil(instances * 1.5) + 16,
        Math.ceil(vertices * 1.5) + 1024,
        Math.ceil(indices * 1.5) + 2048,
        plain,
      );
      // The whole batch is never left out: each part is, where the camera doesn't see it.
      batch.frustumCulled = false;
      // Opaque wood needs no order, a clear sheet is drawn from the back.
      batch.sortObjects = look?.clear === true;
      scene.add(batch);
      return batch;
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
      const kept = batch.geometry;
      const most = kept.getAttribute("position")?.count ?? 0;
      const indexed = kept.getIndex()?.count ?? 0;
      batch.setGeometrySize(
        Math.ceil((most + vertices) * 1.5),
        Math.ceil((indexed + indices) * 1.5),
      );
    }
    if (batch.maxInstanceCount - batch.instanceCount < instances) {
      batch.setInstanceCount(
        Math.ceil((batch.instanceCount + instances) * 1.5),
      );
    }
    return batch;
  };

  /** The geometries of the batch that a change lets go, deleted together once it is done; null outside a change. */
  let releasing: number[] | null = null;

  /** Lets a shape go that no part takes any more. */
  const release = (made: ShapeMade) => {
    made.gone = true;
    const list = shapes.get(made.key) ?? [];
    list.splice(list.indexOf(made), 1);
    if (list.length === 0) {
      shapes.delete(made.key);
    }
    made.geometry?.dispose();
    if (made.batched >= 0) {
      if (releasing) {
        releasing.push(made.batched);
      } else {
        batch?.deleteGeometry(made.batched);
      }
    }
  };

  /** Drops a part that the view drew: its mesh or its place in the batch, the materials of its faces, and its shape where no other part takes it. */
  const drop = (part: DrawnPart) => {
    if (part.replaces) {
      drop(part.replaces);
      part.replaces = null;
    }
    if (part.mesh) {
      scene.remove(part.mesh);
      part.mesh = null;
    }
    for (const material of part.materials) {
      if (material !== wood && material !== edge) {
        material.dispose();
      }
    }
    if (part.instance >= 0) {
      batch?.deleteInstance(part.instance);
      part.instance = -1;
    }
    part.made.users.delete(part);
    if (part.made.users.size === 0) {
      release(part.made);
    }
  };

  /** Shows a part whose shape is made: as a mesh of its own, or in the batch; the part that it replaces goes. */
  const show = (part: DrawnPart) => {
    const { made } = part;
    placed = false;
    if (part.marked) {
      const mesh = new Mesh(made.geometry as BufferGeometry, part.materials);
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
      part.mesh = mesh;
    } else {
      part.instance = room(0, 0, 1).addInstance(made.batched);
    }
    if (part.replaces) {
      drop(part.replaces);
      part.replaces = null;
    }
  };

  /** A shape made: into the batch or as a geometry, and shown on each part that takes it. */
  const madeNow = (made: ShapeMade, mesh: PartMesh) => {
    if (disposed || made.gone || made.ready) {
      return;
    }
    meshes += 1;
    const geometry = geometryOf(mesh);
    if (made.coloured) {
      made.batched = room(
        mesh.positions.length / 3,
        mesh.indices.length,
        made.users.size,
      ).addGeometry(geometry);
      // The batch keeps a copy of it.
      geometry.dispose();
    } else {
      made.geometry = geometry;
    }
    made.ready = true;
    for (const part of made.users) {
      show(part);
    }
    redraw();
  };

  /** Makes shapes off the page, each shown as it comes. */
  const request = (wanted: readonly ShapeMade[]) => {
    const job = wanted.map(
      (made): MeshShape => ({
        shape: made.shape,
        width: made.width,
        height: made.height,
        flip: made.flip,
        thickness: made.thickness,
        coloured: made.coloured,
      }),
    );
    maker.make(
      job,
      colours,
      (at, mesh) => madeNow(wanted[at] as ShapeMade, mesh),
      () => undefined,
    );
  };

  /**
   * The shape of a part: one made or being made of the same points, thickness and kind,
   * else a new one to make.
   */
  const shapeOf = (
    part: PackedPart,
    marked: boolean,
    wanted: ShapeMade[],
  ): ShapeMade => {
    const flip = part.back?.flip ?? "sideways";
    const thickness = thickOf(part, model.thickness);
    const key = marked
      ? `own|${thickness}|${flip}|${part.form}`
      : `batch|${thickness}|${part.form}`;
    const list = shapes.get(key) ?? [];
    const found = list.find(
      (made) => made.shape === part.shape || sameShape(made.shape, part.shape),
    );
    if (found) {
      return found;
    }
    const made: ShapeMade = {
      key,
      shape: part.shape,
      width: part.width,
      height: part.height,
      flip,
      thickness,
      coloured: !marked,
      geometry: null,
      batched: -1,
      ready: false,
      gone: false,
      users: new Set(),
    };
    list.push(made);
    shapes.set(key, list);
    wanted.push(made);
    return made;
  };

  /**
   * The parts of the model as the view draws them: a part whose shape and place didn't
   * change keeps its mesh, one that only moved keeps its shape, each new shape is made
   * off the page, and a face whose marks didn't change keeps its picture.
   */
  const build = () => {
    const started = performance.now();
    dress(model.look ?? PLYWOOD);
    const { clear } = look as ModelLook;
    const ground = groundOf(look as ModelLook);
    const before = drawn;
    drawn = new Map();
    placed = false;
    const used = new Set<string>();
    const pictured = new Set<string>();
    const wanted: ShapeMade[] = [];
    let instances = 0;
    for (const part of model.parts) {
      const kept = before.get(part.id);
      const marked = Boolean(part.front?.length || part.back?.layers.length);
      instances += marked ? 0 : 1;
      let shown: DrawnPart;
      if (kept && kept.key === part.key && kept.marked === marked) {
        before.delete(part.id);
        shown = kept;
      } else {
        const made = shapeOf(part, marked, wanted);
        const bounds = worldBounds(
          part.shape,
          part.frame,
          thickOf(part, model.thickness),
        );
        if (kept && kept.made === made && kept.marked === marked) {
          // The same shape elsewhere: it moves.
          before.delete(part.id);
          shown = kept;
          shown.key = part.key;
          shown.placed.fromArray(placedMatrix(part.frame));
          shown.min = bounds.min;
          shown.max = bounds.max;
        } else {
          shown = {
            made,
            mesh: null,
            instance: -1,
            marked,
            placed: new Matrix4().fromArray(placedMatrix(part.frame)),
            min: bounds.min,
            max: bounds.max,
            key: part.key,
            materials: marked ? [wood, wood, edge] : [],
            faces: [null, null],
            replaces: null,
          };
          made.users.add(shown);
          if (kept) {
            // The part as it was stays until its new shape is made.
            before.delete(part.id);
            shown.replaces = kept;
          }
          // A shape that another part has already: shown at once.
          if (made.ready) {
            show(shown);
          }
        }
      }
      drawn.set(part.id, shown);
      if (!shown.marked) {
        continue;
      }
      const pixels = facePixels(part.width, part.height, options.most);
      const faces = [part.front, part.back?.layers ?? null];
      faces.forEach((layers, at) => {
        const key = layers ? `${ground} ${faceKey(layers, pixels)}` : null;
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
              shown.materials[at] = new MeshLambertMaterial({
                map: texture,
                ...seenThrough(clear, 1),
              });
              redraw();
            }
          },
        );
      });
    }
    // The parts that the model no longer has go, and the shapes that no part takes. Each
    // shape that leaves the batch goes through all of its parts: where most of them go,
    // the batch starts anew, and the shapes that stay are made again.
    releasing = [];
    for (const part of before.values()) {
      drop(part);
    }
    const leaving = releasing;
    releasing = null;
    const inBatch = [...shapes.values()]
      .flat()
      .filter((made) => made.coloured && made.batched >= 0).length;
    if (batch && leaving.length > 1000 && leaving.length > inBatch) {
      scene.remove(batch);
      batch.dispose();
      batch = null;
      for (const made of [...shapes.values()].flat()) {
        if (made.coloured && made.ready) {
          made.ready = false;
          made.batched = -1;
          wanted.push(made);
        }
      }
      const parts = [...drawn.values()];
      for (const part of parts) {
        let each: DrawnPart | null = part;
        while (each) {
          each.instance = -1;
          each = each.replaces;
        }
      }
    } else {
      for (const geometry of leaving) {
        batch?.deleteGeometry(geometry);
      }
    }
    // Room in the batch for the shapes to make and for every plain part, at once.
    let vertices = 0;
    let indices = 0;
    for (const made of wanted) {
      if (made.coloured) {
        const points = made.shape.points.length / 2;
        vertices += points * 6;
        indices += points * 12 + made.shape.sizes.length * 12;
      }
    }
    if (vertices > 0 || instances > 0) {
      room(
        vertices,
        indices,
        Math.max(0, instances - (batch?.instanceCount ?? 0)),
      );
    }
    request(wanted);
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
    placed = false;
    redraw();
  };
  const onClick = (event: Event) => {
    const target = event.target as HTMLElement;
    const chosen = target.closest<HTMLElement>("[data-view]")?.dataset.view;
    if (chosen) {
      lookFrom(chosen as ModelViewName);
    } else if (target.closest("[data-reset]")) {
      view.reset();
    } else if (target.closest("[data-assemble]")) {
      options.assemble?.();
    }
  };
  controls.addEventListener("input", onInput);
  controls.addEventListener("click", onClick);

  /** Shows the model whole from one of the views. */
  const lookFrom = (name: ModelViewName) => {
    from = name;
    fitted = false;
    redraw();
  };

  /** What a gesture of the hands or a key does to the camera. */
  const moveBy = (gesture: Gesture) => {
    orbit =
      gesture.kind === "turn"
        ? turned(orbit, gesture.dx, gesture.dy)
        : gesture.kind === "pan"
          ? panned(orbit, gesture.dx, gesture.dy, size().height)
          : zoomed(orbit, gesture.factor);
    redraw();
  };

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
    for (const gesture of gestures.move(
      event.pointerId,
      event.clientX,
      event.clientY,
    )) {
      moveBy(gesture);
    }
  };
  const onUp = (event: PointerEvent) => gestures.up(event.pointerId);
  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    moveBy(wheelGesture(event.deltaY, event.deltaMode === 1));
  };
  const onKey = (event: KeyboardEvent) => {
    const gesture = keyGesture(event);
    if (gesture) {
      event.preventDefault();
      moveBy(gesture);
    }
  };
  const onMenu = (event: Event) => event.preventDefault();
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("contextmenu", onMenu);
  canvas.addEventListener("keydown", onKey);
  // The system took the drawing away for a while, as when its GPU started again: three.js
  // sets its context up anew, and nothing else would draw before the next turn.
  canvas.addEventListener("webglcontextrestored", redraw);
  const resized = new ResizeObserver(redraw);
  resized.observe(stage);
  // Another screen may have other pixels while the view stays as large as it was: each
  // query tells once that the screen is no longer the one that it asks for.
  let screen: MediaQueryList | null = null;
  const watchScreen = () => {
    screen?.removeEventListener("change", watchScreen);
    screen = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    screen.addEventListener("change", watchScreen);
    redraw();
  };
  watchScreen();

  /** How many shapes are being made. */
  const meshing = () => {
    let count = 0;
    for (const list of shapes.values()) {
      for (const made of list) {
        count += made.ready ? 0 : 1;
      }
    }
    return count;
  };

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
      shown: [...drawn.values()].filter(
        (part) => part.mesh !== null || part.instance >= 0,
      ).length,
      frames,
      drawMs,
      pictures: pictures.size,
      loading: loading + meshing(),
      builds,
      buildMs,
      textureBytes,
      meshes,
      meshing: meshing(),
      offPage: maker.offPage,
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
      lookFrom("corner");
    },
    flyIn() {
      cancelAnimationFrame(flight);
      let started: number | null = null;
      const step = (now: number) => {
        started ??= now;
        apart = flyInApart(now - started);
        placed = false;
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
      screen?.removeEventListener("change", watchScreen);
      controls.removeEventListener("input", onInput);
      controls.removeEventListener("click", onClick);
      maker.dispose();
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
