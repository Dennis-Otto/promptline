/**
 * The studio of the product pictures, whatever stands in it: the light all round and the
 * key light, the floor or the wall that only its shadows show, the background, and the
 * camera close enough that the piece fills the picture. The studio stands still round the
 * camera, as the piece turns on its table, so that each side is lit alike.
 *
 * Wood and other matte plates take the soft light of a room. What shines, as a glaze,
 * steel, glass or a crystal, mirrors what stands round it: for these the studio is one of
 * large soft lamps, a tall one at each side and one above, whose long reflections say
 * that a surface is round and smooth, as a photographer lights them.
 *
 * It needs the page, as the e2e test covers it.
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Euler,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  type Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Scene,
  ShaderMaterial,
  ShadowMaterial,
  type Texture,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { HorizontalBlurShader } from "three/examples/jsm/shaders/HorizontalBlurShader.js";
import { VerticalBlurShader } from "three/examples/jsm/shaders/VerticalBlurShader.js";
import type { Triangles } from "../../../shared/product/shapes.ts";
import { eyeOf as aimEye } from "../../../shared/solid/aim.ts";
import {
  HERO_TURN,
  type ProductBackground,
  type ProductFrame,
} from "../../../shared/solid/product.ts";
import type { PictureSource } from "../faces/index.ts";

/** What a subject is made with. */
export interface Tools {
  /** Keeps what the graphics card holds, so that it goes with the picture. */
  readonly kept: <T extends { dispose(): void }>(made: T) => T;
  readonly anisotropy: number;
  /** The longest side of the picture of a face, in pixels. */
  readonly most: number;
  /** The shorter side of the picture that is drawn, in pixels. */
  readonly pixels: number;
  readonly pictureSource: PictureSource;
}

/** The light that a subject takes: of a room, of large soft lamps, or of a dark room with its lamps low. */
export type StudioLight = "room" | "lamps" | "dark";

/** What stands in the studio. */
export interface Subject {
  readonly objects: readonly Object3D[];
  /** How dark its shadow is where it touches the floor or the wall, and how far above it that shadow reaches, in mm. */
  readonly contact: number;
  readonly band: number;
  /** Lays out a frame, and gives the corners of what shows, which the camera frames. */
  readonly lay: (frame: ProductFrame) => readonly Vector3[];
  /** Whether what stands upright is upright in the picture too, however the camera looks down; not unless it says. */
  readonly upright?: boolean;
  /** The light that it takes; of a room unless it says. */
  readonly light?: StudioLight;
  /** Whether its shadow is that of a wider lamp, as of one piece alone; so unless it says, but in a room. */
  readonly soft?: boolean;
  /** Whether the key light stands behind it, so that the shadow of a sheet falls before it, where it shows. */
  readonly backlit?: boolean;
  /** Where the wall stands behind what hangs, along y, in mm. */
  readonly wall?: number;
  /** What it does before each picture, by where the camera looks from, such as what of a glass lies behind what. */
  readonly seen?: (eye: Vector3) => void;
  /** How far the light of what glows, on layer GLOW, spreads over the picture, from 0 to 1; not at all unless it says. */
  readonly glows?: number;
  /** How clearly a dark table mirrors it, from 0 to 1; not at all unless it says. */
  readonly mirrored?: number;
}

/** The layer of what glows. */
export const GLOW = 1;

/** The angle of view from top to bottom, in degrees: a long lens, as for product photos, so that the piece keeps its shape. */
const FOV = 24;

/** How much of the picture the piece fills, at most, along its width and its height: room round it, as a shop shows a product. */
export const FILL = 0.78;

/**
 * How bright the room round the piece and the key light are: so that a side toward the
 * light shows a colour of the design, such as that of the wood or of a print, as it is,
 * not washed out, and a side turned away a shade darker.
 */
const LIGHTS: Readonly<
  Record<StudioLight, { readonly room: number; readonly key: number }>
> = {
  room: { room: 0.6, key: 1.3 },
  lamps: { room: 0.92, key: 0.75 },
  dark: { room: 0.16, key: 0.12 },
};

/** The view that the room is set up for, whose heading is that of the first picture unless asked. */
const ROOM_TURN = (HERO_TURN * Math.PI) / 180;

/** How the light all round stands round the piece for a camera of a heading: upright, turned along with the camera. */
function lightRotation(light: StudioLight, yaw: number): Euler {
  return new Euler().setFromQuaternion(
    new Quaternion()
      .setFromAxisAngle(
        new Vector3(0, 0, 1),
        -(yaw + (light === "room" ? ROOM_TURN : 0)),
      )
      .multiply(
        new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2),
      ),
  );
}

/**
 * A studio of large soft lamps, y up and the camera toward z: light walls, a bright
 * table, a tall lamp at each side, a broad one above, and dark behind the camera, so
 * that a round body shows long soft lights with a darker front between them.
 */
function lampRoom(): { readonly scene: Scene; readonly free: () => void } {
  const scene = new Scene();
  const made: { dispose(): void }[] = [];
  const panel = (
    size: readonly [number, number, number],
    at: readonly [number, number, number],
    light: number,
  ) => {
    const geometry = new BoxGeometry(...size);
    const material = new MeshBasicMaterial({
      color: new Color(light, light, light),
      side: DoubleSide,
    });
    made.push(geometry, material);
    const mesh = new Mesh(geometry, material);
    mesh.position.set(...at);
    scene.add(mesh);
  };
  panel([30, 0.1, 30], [0, 9, 0], 0.7);
  panel([30, 0.1, 30], [0, -6, 0], 0.95);
  panel([30, 15, 0.1], [0, 1.5, -13], 0.95);
  panel([30, 15, 0.1], [0, 1.5, 13], 0.42);
  panel([0.1, 15, 26], [-13, 1.5, 0], 0.55);
  panel([0.1, 15, 26], [13, 1.5, 0], 0.55);
  // The lamps: a tall one at the left, a softer one at the right, a broad one above.
  panel([0.2, 14, 3.6], [-9, 1.1, 4.5], 7);
  panel([0.2, 14, 2.4], [9, 1.1, 3], 3.4);
  panel([9, 0.2, 7], [0, 8.2, 2], 4.2);
  return {
    scene,
    free: () => {
      for (const each of made) {
        each.dispose();
      }
    },
  };
}

/**
 * The shadow of the key light on the floor, as wide as a lamp of a studio throws it: its
 * edge grows with the way from what casts it. How far that is comes from the map of the
 * shadow, which says only whether something lies nearer to the light than a depth: asked
 * at a few depths, and then across a disc as wide as the lamp makes it from there. The
 * map covers four times the reach in depth and twice in width (aimLamp), so that a
 * step of its depth is twice as far as one of its width.
 */
const SOFT_SHADOW = `
float softShadow() {
  vec3 at = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w;
  at.z += directionalLightShadows[ 0 ].shadowBias;
  if ( any( lessThan( at, vec3( 0.0 ) ) ) || any( greaterThan( at, vec3( 1.0 ) ) ) ) return 1.0;
  float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
  float away = 0.0;
  for ( int step = 0; step < 6; step ++ ) {
    float deep = ( float( step ) + 0.5 ) * 0.07;
    for ( int i = 0; i < NEAR_SAMPLES; i ++ ) {
      vec2 near = vogelDiskSample( i, NEAR_SAMPLES, phi ) * LAMP * ( deep + 0.035 );
      away += 1.0 - texture( directionalShadowMap[ 0 ], vec3( at.xy + near, at.z - deep ) );
    }
  }
  float wide = LAMP * max( away * 0.07 / float( NEAR_SAMPLES ), 0.012 );
  float lit = 0.0;
  for ( int i = 0; i < WIDE_SAMPLES; i ++ ) {
    lit += texture( directionalShadowMap[ 0 ], vec3( at.xy + vogelDiskSample( i, WIDE_SAMPLES, phi ) * wide, at.z ) );
  }
  return lit / float( WIDE_SAMPLES );
}
`;

/** How wide the lamp is that throws the shadow on the floor, and how dark it lies there. */
const SHADOWS = {
  clear: { wide: 0.42, dark: 0.2 },
  soft: { wide: 0.85, dark: 0.17 },
} as const;

/**
 * The unseen floor, which shows only the soft shadow of the key light on it: `fine` as a
 * picture takes it, and with half the looks at the map for each frame of an animation,
 * which a computer without a graphics card draws sooner.
 */
function softFloor(fine: boolean, soft: boolean): ShadowMaterial {
  const { wide, dark } = SHADOWS[soft ? "soft" : "clear"];
  const floor = new ShadowMaterial({ color: "#000000", opacity: dark });
  floor.defines = {
    ...floor.defines,
    LAMP: wide.toFixed(2),
    NEAR_SAMPLES: fine ? 12 : 6,
    WIDE_SAMPLES: fine ? 48 : 24,
  };
  floor.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", `${SOFT_SHADOW}\nvoid main() {`)
      .replace("getShadowMask()", "softShadow()");
  };
  return floor;
}

/** The triangles of a shape as three.js draws them. */
export function geometryOf(triangles: Triangles): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(triangles.positions, 3),
  );
  geometry.setAttribute("normal", new BufferAttribute(triangles.normals, 3));
  geometry.setAttribute("uv", new BufferAttribute(triangles.uvs, 2));
  geometry.setIndex(new BufferAttribute(triangles.indices, 1));
  return geometry;
}

/** The steepest view that keeps its uprights upright, in radians; steeper, the picture would stretch. */
const SHIFTED = (26 * Math.PI) / 180;

/**
 * Has a camera look at a place from a direction. `upright` as photographers of products
 * do with a lens that shifts: the camera stays level and the lens moves down, so that
 * what stands upright, such as the wall of a mug beside the middle of the picture, is
 * upright in it too, where a tilted camera lets it lean.
 */
function aimed(
  camera: PerspectiveCamera,
  aspect: number,
  { target, distance }: Shot,
  { yaw, pitch }: { readonly yaw: number; readonly pitch: number },
  upright: boolean,
  around: number,
): Vector3 {
  const eye = new Vector3(...aimEye(yaw, pitch));
  camera.position.copy(target).addScaledVector(eye, distance);
  camera.near = Math.max(0.1, distance - around);
  camera.far = distance + around;
  if (upright && Math.abs(pitch) <= SHIFTED) {
    camera.lookAt(target.clone().setZ(camera.position.z));
    const down = Math.tan(pitch) / (2 * Math.tan((FOV * Math.PI) / 360));
    camera.setViewOffset(aspect, 1, 0, down, aspect, 1);
  } else {
    camera.lookAt(target);
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();
  return eye;
}

/**
 * The camera of a frame, close enough that the piece fills the picture as FILL says:
 * from the direction of the frame, at the distance where the sphere round it fits,
 * then nearer until its corners fill the picture; moved so that they lie in its middle
 * where `centre` says, else round the middle given, as a turn round the piece keeps it.
 */
export function fitted(
  corners: readonly Vector3[],
  yaw: number,
  pitch: number,
  aspect: number,
  middle: Vector3,
  radius: number,
  centre: boolean,
  upright: boolean,
): Shot {
  const camera = new PerspectiveCamera(FOV, aspect, 1, 1000);
  camera.up.set(0, 0, 1);
  const half = (FOV * Math.PI) / 360;
  const across = Math.atan(Math.tan(half) * aspect);
  const round = Math.max(radius, 1);
  let distance = round / Math.sin(Math.min(half, across));
  const target = middle.clone();
  const place = () => {
    aimed(
      camera,
      aspect,
      { target, distance },
      { yaw, pitch },
      upright,
      round * 4,
    );
  };
  place();
  for (let step = 0; step < 3 && corners.length > 0; step += 1) {
    let [left, right, bottom, top] = [1, -1, 1, -1];
    for (const corner of corners) {
      const at = corner.clone().project(camera);
      left = Math.min(left, at.x);
      right = Math.max(right, at.x);
      bottom = Math.min(bottom, at.y);
      top = Math.max(top, at.y);
    }
    let spread: number;
    if (centre) {
      spread = Math.max((right - left) / 2, (top - bottom) / 2, 1e-3);
      const shifted = new Vector3((left + right) / 2, (bottom + top) / 2, 0)
        .setZ(target.clone().project(camera).z)
        .unproject(camera);
      target.copy(shifted);
    } else {
      spread = Math.max(-left, right, -bottom, top, 1e-3);
    }
    distance *= spread / FILL;
    place();
  }
  return { target, distance };
}

/** Where a camera stands and at what it looks. */
export interface Shot {
  readonly target: Vector3;
  readonly distance: number;
}

/** What draws the frames of a subject. */
export interface Studio {
  /** The shadow where the subject touches the floor or the wall, as it lies now. */
  readonly touch: () => void;
  /** Draws a frame from a shot: the picture, what glows alone and what the table mirrors, each into the canvas in turn. */
  readonly shoot: (
    frame: ProductFrame,
    shot: Shot,
    taken: (what: "mirror" | "picture" | "glow") => void,
  ) => void;
}

/** The studio round a subject, whose box says how far its light and its shadow reach. */
export function studioFor(
  renderer: WebGLRenderer,
  subject: Subject,
  kept: Tools["kept"],
  {
    aspect,
    fine,
    ground,
    middle,
    radius,
  }: {
    readonly aspect: number;
    /** Whether the picture is one alone, for which its shadow is drawn finer than for each frame of many. */
    readonly fine: boolean;
    /** The height of the floor, in mm; the wall of the subject stands instead where it has one. */
    readonly ground: number;
    /** The middle of the subject whole, and how far round it, in mm. */
    readonly middle: Vector3;
    readonly radius: number;
  },
): Studio {
  const light = subject.light ?? "room";
  const wall = subject.wall;
  const scene = new Scene();
  const group = new Group();
  group.add(...subject.objects);
  scene.add(group);
  // The light all round, its ceiling above the piece: z is up here.
  const pmrem = kept(new PMREMGenerator(renderer));
  if (light === "room") {
    const room = new RoomEnvironment();
    scene.environment = kept(pmrem.fromScene(room, 0.04)).texture;
    room.dispose();
  } else {
    const room = lampRoom();
    scene.environment = kept(pmrem.fromScene(room.scene, 0.012)).texture;
    room.free();
  }
  scene.environmentIntensity = LIGHTS[light].room;
  // A key light above and to the left of the camera, whose soft shadow falls behind.
  const lamp = new DirectionalLight("#fffaf2", LIGHTS[light].key);
  lamp.castShadow = true;
  const shadowPixels = fine ? 4096 : 2048;
  lamp.shadow.mapSize.set(shadowPixels, shadowPixels);
  lamp.shadow.radius = 7;
  kept(lamp.shadow);
  scene.add(lamp, lamp.target);
  const reach = radius * 2.2;
  // The floor below the subject, or the wall behind it, which only shadows show.
  const floor = new Mesh(
    kept(new PlaneGeometry(1, 1)),
    kept(softFloor(fine, subject.soft ?? light !== "room")),
  );
  floor.receiveShadow = true;
  scene.add(floor);
  /** A plane of so many mm on the floor or the wall, so far before it. */
  const laidOn = (plane: Mesh, size: number, before: number) => {
    if (wall === undefined) {
      plane.position.set(middle.x, middle.y, ground + before);
    } else {
      plane.position.set(middle.x, wall - before, middle.z);
      plane.rotation.set(Math.PI / 2, 0, 0);
    }
    plane.scale.set(size, size, 1);
    plane.updateMatrixWorld();
  };
  laidOn(floor, reach * 20, -0.02);

  // The contact shadow: the piece seen from above in a narrow band over the floor,
  // darker the nearer the floor, blurred, on a plane just over the floor; on a wall
  // seen from the front.
  const contactPixels = 512;
  const contactTarget = kept(
    new WebGLRenderTarget(contactPixels, contactPixels),
  );
  contactTarget.texture.generateMipmaps = false;
  const blurTarget = kept(new WebGLRenderTarget(contactPixels, contactPixels));
  blurTarget.texture.generateMipmaps = false;
  const contactPlane = new Mesh(
    kept(new PlaneGeometry(1, 1)),
    kept(
      new MeshBasicMaterial({
        map: contactTarget.texture,
        transparent: true,
        depthWrite: false,
      }),
    ),
  );
  contactPlane.renderOrder = -1;
  scene.add(contactPlane);
  const darkness = { value: subject.contact };
  const depthMaterial = kept(new MeshDepthMaterial());
  depthMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.darkness = darkness;
    shader.fragmentShader = `uniform float darkness;\n${shader.fragmentShader.replace(
      "gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );",
      "gl_FragColor = vec4( vec3( 0.0 ), clamp( fragCoordZ * darkness, 0.0, 1.0 ) );",
    )}`;
  };
  depthMaterial.depthTest = false;
  depthMaterial.depthWrite = false;
  depthMaterial.transparent = true;
  const across = {
    tDiffuse: { value: contactTarget.texture as Texture },
    h: { value: 0 },
  };
  const down = {
    tDiffuse: { value: blurTarget.texture as Texture },
    v: { value: 0 },
  };
  const horizontal = kept(
    new ShaderMaterial({ ...HorizontalBlurShader, uniforms: across }),
  );
  horizontal.depthTest = false;
  const vertical = kept(
    new ShaderMaterial({ ...VerticalBlurShader, uniforms: down }),
  );
  vertical.depthTest = false;
  const blurPlane = new Mesh(kept(new PlaneGeometry(1, 1)), horizontal);
  const contactCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  if (wall === undefined) {
    contactCamera.up.set(0, 1, 0);
  } else {
    contactCamera.up.set(0, 0, 1);
  }
  const touch = () => {
    const size = radius * 3;
    const band = Math.max(radius * 0.3, subject.band);
    contactCamera.left = -size / 2;
    contactCamera.right = size / 2;
    contactCamera.top = size / 2;
    contactCamera.bottom = -size / 2;
    contactCamera.near = 0;
    contactCamera.far = band;
    if (wall === undefined) {
      contactCamera.position.set(middle.x, middle.y, ground + band);
      contactCamera.lookAt(middle.x, middle.y, ground);
    } else {
      contactCamera.position.set(middle.x, wall - band, middle.z);
      contactCamera.lookAt(middle.x, wall, middle.z);
    }
    contactCamera.updateProjectionMatrix();
    contactCamera.updateMatrixWorld();
    laidOn(contactPlane, size, 0.02);
    laidOn(blurPlane, size, band / 2);
    floor.visible = false;
    contactPlane.visible = false;
    scene.overrideMaterial = depthMaterial;
    renderer.setRenderTarget(contactTarget);
    renderer.clear();
    renderer.render(scene, contactCamera);
    scene.overrideMaterial = null;
    // Blurred twice, the second time less, as a soft shadow fades from its middle.
    for (const amount of [2.6, 1]) {
      blurPlane.material = horizontal;
      across.h.value = amount / contactPixels;
      renderer.setRenderTarget(blurTarget);
      renderer.clear();
      renderer.render(blurPlane, contactCamera);
      blurPlane.material = vertical;
      down.v.value = amount / contactPixels;
      renderer.setRenderTarget(contactTarget);
      renderer.clear();
      renderer.render(blurPlane, contactCamera);
    }
    renderer.setRenderTarget(null);
    floor.visible = true;
    contactPlane.visible = true;
  };

  /**
   * The key light above, a little to the left of the camera and in front of the piece,
   * so that its shadow falls softly behind and to the right; more from the front for
   * what hangs, so that the shadow stays by it.
   */
  const aimLamp = (eye: Vector3) => {
    const up = new Vector3(0, 0, 1);
    const left = new Vector3().crossVectors(eye, up).normalize();
    // Lower where the camera looks up at the piece, so that its underside isn't dark.
    const lift = eye.z < 0 ? 1.35 + 2.7 * eye.z : 1.35;
    const way =
      wall === undefined
        ? eye
            .clone()
            .multiplyScalar(subject.backlit ? -0.42 : 0.55)
            .addScaledVector(up, lift)
            .addScaledVector(left, subject.backlit ? -0.16 : 0.75)
            .normalize()
        : new Vector3(-0.62, -1, 0.95).normalize();
    lamp.target.position.copy(middle);
    lamp.position.copy(middle).addScaledVector(way, reach * 2);
    lamp.target.updateMatrixWorld();
    lamp.updateMatrixWorld();
    const shadow = lamp.shadow.camera;
    shadow.left = -reach;
    shadow.right = reach;
    shadow.top = reach;
    shadow.bottom = -reach;
    shadow.near = 0.1;
    shadow.far = reach * 4;
    shadow.updateProjectionMatrix();
    lamp.shadow.bias = -0.0004;
    lamp.shadow.normalBias = (reach * 2) / shadowPixels;
    lamp.shadow.needsUpdate = true;
  };
  const camera = new PerspectiveCamera(FOV, aspect, 1, 1000);
  camera.up.set(0, 0, 1);
  const shoot: Studio["shoot"] = (frame, shot, taken) => {
    const eye = aimed(
      camera,
      aspect,
      shot,
      frame,
      subject.upright ?? false,
      radius * 4,
    );
    scene.environmentRotation.copy(lightRotation(light, frame.yaw));
    aimLamp(eye);
    subject.seen?.(eye);
    if (subject.mirrored) {
      // Upside down below the table, as the table mirrors it.
      floor.visible = false;
      contactPlane.visible = false;
      group.scale.z = -1;
      group.position.z = 2 * ground;
      group.updateMatrixWorld(true);
      renderer.render(scene, camera);
      group.scale.z = 1;
      group.position.z = 0;
      group.updateMatrixWorld(true);
      floor.visible = true;
      contactPlane.visible = true;
      lamp.shadow.needsUpdate = true;
      taken("mirror");
    }
    renderer.render(scene, camera);
    taken("picture");
    if (subject.glows) {
      camera.layers.set(GLOW);
      renderer.render(scene, camera);
      camera.layers.set(0);
      taken("glow");
    }
  };
  return { touch, shoot };
}

/** The light grey of the background, lighter at the top, and the glow behind the piece. */
const GREY_TOP = "#f5f5f4";
const GREY_BOTTOM = "#d9d9d7";

/** Paints a background over the whole of a picture; nothing for a clear one. */
export function paintBackground(
  context: CanvasRenderingContext2D,
  background: ProductBackground,
  width: number,
  height: number,
): void {
  const all = (fill: string | CanvasGradient) => {
    context.fillStyle = fill;
    context.fillRect(0, 0, width, height);
  };
  /** A round light at a place, as shares of the picture, that fades to nothing. */
  const glow = (x: number, y: number, reach: number, light: string) => {
    const spot = context.createRadialGradient(
      width * x,
      height * y,
      0,
      width * x,
      height * y,
      Math.max(width, height) * reach,
    );
    spot.addColorStop(0, light);
    spot.addColorStop(1, light.replace(/[\d.]+\)$/, "0)"));
    all(spot);
  };
  const fall = (top: string, bottom: string) => {
    const gradient = context.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, top);
    gradient.addColorStop(1, bottom);
    all(gradient);
  };
  if (background === "white") {
    all("#ffffff");
  } else if (background === "grey") {
    fall(GREY_TOP, GREY_BOTTOM);
    glow(0.5, 0.46, 0.62, "rgba(255, 255, 255, 0.5)");
  } else if (background === "wall") {
    // A plain wall, lit from above and the left.
    fall("#eceae6", "#dcd9d3");
    glow(0.34, 0.26, 0.85, "rgba(255, 255, 255, 0.55)");
  } else if (background === "dark") {
    fall("#14161a", "#090a0c");
    glow(0.5, 0.44, 0.6, "rgba(62, 70, 84, 0.55)");
  }
}
