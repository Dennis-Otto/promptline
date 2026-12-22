/**
 * The crystal in 3D, which the user turns: its block of glass with its edges, the
 * points that the laser makes inside it as tiny white specks, and its sizes to
 * measure on its edges, with the box of what it engraves. A left drag turns it, a
 * right or middle drag moves it, the wheel zooms; the buttons look from the front, at
 * an angle, from the side, from above or from the back. In mm: x to the right, the
 * depth from the front away from the eye, up. Loaded as a chunk of its own, with
 * three.js, as the 3D view of the model is.
 */
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  EdgesGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineDashedMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Quaternion,
  Scene,
  Shape,
  Vector3,
  WebGLRenderer,
} from "three";
import { heartOutline } from "../../shared/crystal/points.ts";
import type { Vector } from "../../shared/document/assembly.ts";
import { Gestures, wheelGesture } from "../model3d/gestures.ts";
import {
  depthRange,
  eyeOf,
  FOV,
  fitOrbit,
  type Orbit,
  panned,
  TURN_RATE,
  zoomed,
} from "../model3d/orbit.ts";
import {
  type CrystalTexts,
  crystalControls,
  markView,
  mmOf,
  rewriteControls,
} from "./facts.ts";

/** The crystal as the main process makes it for the view. */
export interface CrystalScene {
  readonly block: {
    readonly width: number;
    readonly height: number;
    readonly depth: number;
    readonly shape: "block" | "heart";
    readonly margin: number;
    readonly pitch: number;
    readonly layer: number;
  };
  /** How many points the laser makes, and how many of them the view shows. */
  readonly count: number;
  readonly shown: number;
  /** The points shown, x from the left, y from the top and z from the front of the block, in mm. */
  readonly points: Float32Array;
  readonly box: {
    readonly x: readonly [number, number];
    readonly y: readonly [number, number];
    readonly z: readonly [number, number];
  } | null;
  readonly outside: number;
  readonly full: boolean;
}

/** The views by their names, as render_crystal takes them: degrees round the block to the right, and from above. */
export const VIEWS = {
  angle: [32, 18],
  front: [0, 0],
  side: [90, 0],
  top: [0, 89],
  back: [180, 0],
} as const;

export type ViewName = keyof typeof VIEWS;

export interface CrystalViewOptions extends CrystalTexts {
  /** Saves the crystal where the user chooses, as a cloud of points or a mesh. */
  readonly exportFile: () => Promise<string | null>;
}

export interface CrystalView {
  /** Shows the crystal anew, as a change made it, keeping where the user looks from. */
  update(scene: CrystalScene): void;
  /** Looks from a view. */
  look(view: ViewName): void;
  dispose(): void;
}

/** The colour of the ground behind the glass, of its edges and of the points. */
const GROUND = 0x0b0e13;
const GLASS = 0x9fc4ff;
const EDGE = 0xc8dcff;
const SPECK = 0xe6eeff;
const MEASURE = 0x8ea3bf;
const CONTENT = 0x6fb2ff;

/** A point of the block, in mm from its left, top and front, in the world of the view. */
function worldOf(
  block: CrystalScene["block"],
  x: number,
  y: number,
  z: number,
): Vector {
  return [x - block.width / 2, z - block.depth / 2, block.height / 2 - y];
}

/** The orbit of a view, round the middle of the block. */
function orbitOf(
  block: CrystalScene["block"],
  view: ViewName,
  aspect: number,
): Orbit {
  const half: Vector = [block.width / 2, block.depth / 2, block.height / 2];
  const fitted = fitOrbit([-half[0], -half[1], -half[2]], half, aspect);
  const [yaw, pitch] = VIEWS[view];
  return {
    ...fitted,
    // The orbit turns to the left as its yaw grows; a view turns to the right.
    yaw: (-yaw * Math.PI) / 180,
    pitch: (pitch * Math.PI) / 180,
    distance: fitted.distance * 1.08,
  };
}

/** The glass of the block: a cuboid, or a heart seen from the front. */
function glassGeometry(block: CrystalScene["block"]): BufferGeometry {
  if (block.shape !== "heart") {
    return new BoxGeometry(block.width, block.depth, block.height);
  }
  const outline = heartOutline(block.width, block.height);
  const shape = new Shape();
  outline.forEach(([x, y], index) => {
    const [px, py] = [x - block.width / 2, block.height / 2 - y];
    if (index === 0) {
      shape.moveTo(px, py);
    } else {
      shape.lineTo(px, py);
    }
  });
  const geometry = new ExtrudeGeometry(shape, {
    depth: block.depth,
    bevelEnabled: false,
    curveSegments: 1,
  });
  // The outline lies in x and up; it reaches away from the eye.
  geometry.rotateX(Math.PI / 2);
  geometry.translate(0, block.depth / 2, 0);
  return geometry;
}

/** The lines of a measure along an edge, with its ticks: from a to b, the ticks along `tick`. */
function measureLines(a: Vector, b: Vector, tick: Vector): number[] {
  const end = (p: Vector) => [
    p[0] - tick[0],
    p[1] - tick[1],
    p[2] - tick[2],
    p[0] + tick[0],
    p[1] + tick[1],
    p[2] + tick[2],
  ];
  return [...a, ...b, ...end(a), ...end(b)];
}

/** Saves the crystal by the button of the export, and says in the note where its file went. */
async function exportFrom(controls: HTMLElement, options: CrystalViewOptions) {
  let said: string;
  try {
    const name = await options.exportFile();
    said = name ? options.text("crystal.exported", { name }) : "";
  } catch (error) {
    said = options.text("crystal.failed", {
      reason: error instanceof Error ? error.message : String(error),
    });
  }
  // Only now, as a change of the drawing meanwhile wrote the controls anew.
  const note = controls.querySelector(".crystal3d-note[aria-live]");
  if (note) {
    note.textContent = said;
  }
}

/** The button of the controls that has the keyboard, if any. */
function heldIn(controls: HTMLElement): HTMLElement | null {
  const held = document.activeElement;
  return held instanceof HTMLElement && controls.contains(held) ? held : null;
}

/**
 * The sheet where the system gives no WebGL, as a server without a graphics card: no
 * view, but the size of the block and of the engraving, its points, its warnings and
 * its export, which need none, with the note that says why no view starts.
 */
function mountFacts(
  stage: HTMLElement,
  controls: HTMLElement,
  first: CrystalScene,
  options: CrystalViewOptions,
): CrystalView {
  const say = (crystal: CrystalScene) => {
    rewriteControls(
      controls,
      crystalControls(crystal, options, null),
      heldIn(controls),
    );
  };
  const onClick = (event: Event) => {
    if ((event.target as HTMLElement).closest("[data-crystal-export]")) {
      void exportFrom(controls, options);
    }
  };
  // The stage would stay an empty dark box.
  stage.hidden = true;
  controls.addEventListener("click", onClick);
  say(first);
  return {
    update: say,
    look: () => undefined,
    dispose() {
      controls.removeEventListener("click", onClick);
      stage.hidden = false;
    },
  };
}

/**
 * Mounts the view of the crystal in the stage, its buttons and what it says in
 * `controls`; where the system gives no WebGL, only what it says, with the reason.
 */
export function mountCrystal(
  stage: HTMLElement,
  controls: HTMLElement,
  first: CrystalScene,
  options: CrystalViewOptions,
): CrystalView {
  const { text, locale } = options;
  const canvas = document.createElement("canvas");
  canvas.className = "crystal3d-canvas";
  const attributes: WebGLContextAttributes = {
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  };
  const context = canvas.getContext("webgl2", attributes);
  if (!context) {
    return mountFacts(stage, controls, first, options);
  }
  const labels = document.createElement("div");
  labels.className = "crystal3d-labels";
  stage.replaceChildren(canvas, labels);
  const renderer = new WebGLRenderer({ canvas, context, ...attributes });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(new Color(GROUND), 1);
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 1, 1000);
  camera.up.set(0, 0, 1);
  const world = new Group();
  scene.add(world);

  let crystal = first;
  let view: ViewName = "angle";
  /** Whether the crystal was turned by hand since, so that it shows none of the views. */
  let turned = false;
  let orbit: Orbit = orbitOf(crystal.block, view, 1);
  let fitted = false;
  let pending = 0;
  let disposed = false;
  let drawnSize: [number, number] = [0, 0];
  // The labels of the measures, each at a point of the world.
  let marks: { element: HTMLElement; at: Vector }[] = [];

  const size = () => {
    const box = stage.getBoundingClientRect();
    return {
      width: Math.max(1, Math.round(box.width)),
      height: Math.max(1, Math.round(box.height)),
    };
  };

  /** Everything of the world anew: the glass, its measures, the box of the engraving and the points. */
  const build = () => {
    for (const child of [...world.children]) {
      world.remove(child);
      const each = child as Mesh | LineSegments | Points;
      each.geometry.dispose();
      (each.material as { dispose(): void }).dispose();
    }
    const { block } = crystal;
    const glass = glassGeometry(block);
    world.add(
      new Mesh(
        glass,
        new MeshBasicMaterial({
          color: GLASS,
          transparent: true,
          opacity: 0.07,
          side: DoubleSide,
          depthWrite: false,
        }),
      ),
    );
    world.add(
      new LineSegments(
        new EdgesGeometry(glass, 20),
        new LineBasicMaterial({
          color: EDGE,
          transparent: true,
          opacity: 0.55,
        }),
      ),
    );
    // The measures outside the block: its width below its front, its height left of
    // it, its depth below its right side.
    const gap = Math.max(block.width, block.height, block.depth) * 0.06;
    const tick = gap * 0.25;
    const [w, d, h] = [block.width / 2, block.depth / 2, block.height / 2];
    const lines = [
      ...measureLines([-w, -d, -h - gap], [w, -d, -h - gap], [0, 0, tick]),
      ...measureLines([-w - gap, -d, -h], [-w - gap, -d, h], [tick, 0, 0]),
      ...measureLines([w + gap, -d, -h], [w + gap, d, -h], [tick, 0, 0]),
    ];
    const measures = new BufferGeometry();
    measures.setAttribute("position", new Float32BufferAttribute(lines, 3));
    world.add(
      new LineSegments(measures, new LineBasicMaterial({ color: MEASURE })),
    );
    const label = (value: number, at: Vector, kind: string) => {
      const element = document.createElement("span");
      element.className = `crystal3d-label crystal3d-${kind}`;
      element.textContent = `${mmOf(value, locale)} mm`;
      labels.append(element);
      marks.push({ element, at });
    };
    labels.replaceChildren();
    marks = [];
    label(block.width, [0, -d, -h - gap * 1.9], "width");
    label(block.height, [-w - gap * 2.2, -d, 0], "height");
    label(block.depth, [w + gap * 2.2, 0, -h], "depth");
    // The box of what the laser engraves, dashed, with its size beside it.
    if (crystal.box) {
      const { x, y, z } = crystal.box;
      const min = worldOf(block, x[0], y[1], z[0]);
      const max = worldOf(block, x[1], y[0], z[1]);
      const box = new BoxGeometry(
        max[0] - min[0] || 0.01,
        max[1] - min[1] || 0.01,
        max[2] - min[2] || 0.01,
      );
      box.translate(
        (min[0] + max[0]) / 2,
        (min[1] + max[1]) / 2,
        (min[2] + max[2]) / 2,
      );
      const edges = new LineSegments(
        new EdgesGeometry(box),
        new LineDashedMaterial({
          color: CONTENT,
          dashSize: gap * 0.3,
          gapSize: gap * 0.2,
          transparent: true,
          opacity: 0.8,
        }),
      );
      edges.computeLineDistances();
      box.dispose();
      world.add(edges);
    }
    // The points as specks of light, which add up where they lie behind each other, as
    // they do in the glass: fainter, the more there are.
    const points = new BufferGeometry();
    const positions = new Float32Array(crystal.points.length);
    for (let at = 0; at < positions.length; at += 3) {
      const [px, py, pz] = worldOf(
        block,
        crystal.points[at] as number,
        crystal.points[at + 1] as number,
        crystal.points[at + 2] as number,
      );
      positions[at] = px;
      positions[at + 1] = py;
      positions[at + 2] = pz;
    }
    points.setAttribute("position", new BufferAttribute(positions, 3));
    world.add(
      new Points(
        points,
        new PointsMaterial({
          color: SPECK,
          size: 1.6,
          sizeAttenuation: false,
          transparent: true,
          opacity: Math.min(
            0.9,
            Math.max(
              0.1,
              0.9 * Math.sqrt(150_000 / Math.max(1, crystal.shown)),
            ),
          ),
          blending: AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
  };

  /** What it says under the view: the size of the block and of the engraving, the points and what was left out. */
  const say = () => {
    rewriteControls(
      controls,
      crystalControls(crystal, options, {
        names: Object.keys(VIEWS) as ViewName[],
        chosen: turned ? null : view,
      }),
      heldIn(controls),
    );
  };

  const draw = () => {
    pending = 0;
    if (disposed) {
      return;
    }
    const { width, height } = size();
    if (!fitted) {
      orbit = orbitOf(crystal.block, view, width / height);
      fitted = true;
    }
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
    renderer.render(scene, camera);
    camera.updateMatrixWorld();
    for (const mark of marks) {
      // The measures turn with the crystal; their labels stay upright.
      const at = new Vector3(...mark.at)
        .applyMatrix4(world.matrixWorld)
        .project(camera);
      const hidden = at.z > 1 || at.z < -1;
      mark.element.hidden = hidden;
      mark.element.style.transform = `translate(${((at.x + 1) / 2) * width}px, ${((1 - at.y) / 2) * height}px) translate(-50%, -50%)`;
    }
  };

  const redraw = () => {
    if (!pending && !disposed) {
      pending = requestAnimationFrame(draw);
    }
  };

  /**
   * Turns the crystal freely, as a hand turns a block of glass: a drag to the side
   * round the upright of the screen, a drag up or down round its horizontal, so that
   * it turns over its top and its bottom as well.
   */
  const turnFreely = (dx: number, dy: number) => {
    // Turned by hand, it shows none of the views any more.
    turned = true;
    markView(controls, null);
    camera.updateMatrixWorld();
    const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const across = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    world.quaternion.premultiply(
      new Quaternion()
        .setFromAxisAngle(up, dx * TURN_RATE)
        .multiply(new Quaternion().setFromAxisAngle(across, dy * TURN_RATE)),
    );
    redraw();
  };

  const gestures = new Gestures();
  const onDown = (event: PointerEvent) => {
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // A pointer that the browser doesn't know: it turns the crystal all the same.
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
      if (gesture.kind === "turn") {
        turnFreely(gesture.dx, gesture.dy);
        continue;
      }
      orbit =
        gesture.kind === "pan"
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
  // A double click brings back the view chosen last; the arrow keys turn by 15°.
  const onDouble = () => look(view);
  const STEP = (15 * Math.PI) / 180 / TURN_RATE;
  const onKey = (event: KeyboardEvent) => {
    const turn = {
      ArrowLeft: [-STEP, 0],
      ArrowRight: [STEP, 0],
      ArrowUp: [0, -STEP],
      ArrowDown: [0, STEP],
    }[event.key];
    if (turn) {
      event.preventDefault();
      turnFreely(turn[0] as number, turn[1] as number);
    }
  };
  const look = (name: ViewName) => {
    view = name;
    turned = false;
    world.quaternion.identity();
    const { width, height } = size();
    orbit = orbitOf(crystal.block, view, width / height);
    fitted = true;
    markView(controls, name);
    redraw();
  };
  const onClick = async (event: Event) => {
    const target = event.target as HTMLElement;
    const chosen = target.closest<HTMLElement>("[data-crystal-view]");
    if (chosen) {
      look(chosen.dataset.crystalView as ViewName);
      return;
    }
    if (target.closest("[data-crystal-export]")) {
      await exportFrom(controls, options);
    }
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("contextmenu", onMenu);
  canvas.addEventListener("dblclick", onDouble);
  canvas.addEventListener("keydown", onKey);
  canvas.tabIndex = 0;
  // The arrow keys turn it, which a screen reader leaves to an application alone.
  canvas.setAttribute("role", "application");
  canvas.setAttribute("aria-label", text("crystal.hint"));
  controls.addEventListener("click", onClick);
  // The system took the drawing away for a while, as when its GPU started again: three.js
  // sets its context up anew, and nothing else would draw before the next turn.
  canvas.addEventListener("webglcontextrestored", redraw);
  const resized = new ResizeObserver(redraw);
  resized.observe(stage);

  build();
  say();
  redraw();

  return {
    update(next) {
      const sameBlock =
        next.block.width === crystal.block.width &&
        next.block.height === crystal.block.height &&
        next.block.depth === crystal.block.depth;
      crystal = next;
      if (!sameBlock) {
        fitted = false;
      }
      build();
      say();
      redraw();
    },
    look,
    dispose() {
      disposed = true;
      if (pending) {
        cancelAnimationFrame(pending);
      }
      resized.disconnect();
      controls.removeEventListener("click", onClick);
      for (const child of [...world.children]) {
        const each = child as Mesh | LineSegments | Points;
        each.geometry.dispose();
        (each.material as { dispose(): void }).dispose();
      }
      renderer.dispose();
      // The context goes at once, not once the page cleans up: a system has few of them.
      renderer.forceContextLoss();
      stage.replaceChildren();
    },
  };
}
