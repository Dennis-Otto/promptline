/**
 * The 3D view of the design, which the user turns, in the window and on the phone, as
 * decision 0449 says: three.js draws the model of src/shared/solid/model.ts with WebGL,
 * only while something changes, so that it costs nothing at rest. The page loads this
 * module only when the view opens: the window as a chunk of its own, the phone as
 * model3d.js. What it computes comes from the plain functions beside it, which the tests
 * take; this file only ties them to the page, as the step App of the e2e test covers it.
 */
import {
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DirectionalLight,
  type Material,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  type Texture,
  Vector3,
  WebGLRenderer,
} from "three";
import type { Vector } from "../../shared/document/assembly.ts";
import type { Locale, Text } from "../../shared/i18n.ts";
import { WOOD } from "../../shared/solid/build.ts";
import type { SolidModel } from "../../shared/solid/model.ts";
import {
  controlsHtml,
  facePixels,
  jointValueText,
  sizedSvg,
  svgUrl,
} from "./controls.ts";
import { Gestures, wheelGesture } from "./gestures.ts";
import { partMesh } from "./mesh.ts";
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

/** A part as the view draws it: its mesh and its box at rest. */
interface DrawnPart {
  readonly mesh: Mesh;
  readonly min: Vector;
  readonly max: Vector;
}

/** The pictures of faces by their SVG, which a change elsewhere keeps. */
type Pictures = Map<string, Promise<Texture | null>>;

/** The picture of the marks of a face, on the wood, as a texture; null where it doesn't load. */
function facePicture(
  svg: string,
  width: number,
  height: number,
  most: number,
  anisotropy: number,
): Promise<Texture | null> {
  const [pixelsX, pixelsY] = facePixels(width, height, most);
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = pixelsX;
      canvas.height = pixelsY;
      const context = canvas.getContext("2d");
      if (!context) {
        resolve(null);
        return;
      }
      context.fillStyle = WOOD;
      context.fillRect(0, 0, pixelsX, pixelsY);
      context.drawImage(image, 0, 0, pixelsX, pixelsY);
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = anisotropy;
      resolve(texture);
    };
    image.onerror = () => resolve(null);
    image.src = svgUrl(sizedSvg(svg, pixelsX, pixelsY));
  });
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
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const pictures: Pictures = new Map();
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
      part.mesh.matrix
        .makeTranslation(offset)
        .multiply(matrices.get(id) ?? new Matrix4());
      part.mesh.matrixWorldNeedsUpdate = true;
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

  const textureOf = (
    svg: string,
    width: number,
    height: number,
  ): Promise<Texture | null> => {
    let made = pictures.get(svg);
    if (!made) {
      loading += 1;
      made = facePicture(svg, width, height, options.most, anisotropy).then(
        (texture) => {
          loading -= 1;
          return texture;
        },
      );
      pictures.set(svg, made);
    }
    return made;
  };

  const build = () => {
    for (const part of drawn.values()) {
      scene.remove(part.mesh);
      part.mesh.geometry.dispose();
      for (const material of part.mesh.material as Material[]) {
        if (material !== wood && material !== edge) {
          material.dispose();
        }
      }
    }
    drawn = new Map();
    const used = new Set<string>();
    for (const part of model.parts) {
      const triangles = partMesh(part, model.thickness);
      const geometry = new BufferGeometry();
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
      const materials: Material[] = [wood, wood, edge];
      const mesh = new Mesh(geometry, materials);
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
      drawn.set(part.id, { mesh, min: triangles.min, max: triangles.max });
      const faces = [
        { at: 0, svg: part.front },
        { at: 1, svg: part.back?.svg ?? null },
      ];
      for (const face of faces) {
        if (face.svg === null) {
          continue;
        }
        used.add(face.svg);
        void textureOf(face.svg, part.width, part.height).then((texture) => {
          if (texture && !disposed && drawn.get(part.id)?.mesh === mesh) {
            materials[face.at] = new MeshLambertMaterial({ map: texture });
            redraw();
          }
        });
      }
    }
    // The pictures of faces that the model no longer has go.
    for (const [svg, made] of pictures) {
      if (!used.has(svg)) {
        pictures.delete(svg);
        void made.then((texture) => texture?.dispose());
      }
    }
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
        part.mesh.geometry.dispose();
      }
      for (const made of pictures.values()) {
        void made.then((texture) => texture?.dispose());
      }
      wood.dispose();
      edge.dispose();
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
