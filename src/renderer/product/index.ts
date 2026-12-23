/**
 * The product pictures and animations of render_product, drawn in the page with
 * three.js as the pictures of a guide are (model3d/index.ts), but as a maker
 * photographs what they sell: the piece in the colour and the grain of its material,
 * its engravings burnt in and its prints in their colours, in the soft light of a
 * studio (RoomEnvironment through PMREMGenerator) with a key light whose soft shadow
 * falls on an unseen floor, sharp where the piece touches it and softer the farther it
 * falls, and a gentle contact shadow where the piece stands on it. The studio stands
 * still round the camera, as the piece turns on its table, so that each side is lit
 * alike, and lights it so that a side toward the light shows the colours of the design;
 * on white, on light grey with a soft gradient, or clear. No edges drawn, no arrows,
 * no colour of new parts. Each frame is drawn one after another: a picture becomes a
 * JPEG or a PNG, each frame of a GIF goes to the main process as its pixels, and each
 * frame of a video goes to the encoder of the page with its time, whose frames
 * src/shared/solid/video.ts makes into a WebM or an MP4. What it computes comes
 * from src/shared/solid/product.ts, which the tests take; this file only ties it to
 * the page, as the e2e test covers it.
 */
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DirectionalLight,
  DoubleSide,
  Euler,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  OrthographicCamera,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  ShadowMaterial,
  SRGBColorSpace,
  type Texture,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { HorizontalBlurShader } from "three/examples/jsm/shaders/HorizontalBlurShader.js";
import { VerticalBlurShader } from "three/examples/jsm/shaders/VerticalBlurShader.js";
import type { Text } from "../../shared/i18n.ts";
import { eyeOf as aimEye } from "../../shared/solid/aim.ts";
import type { FaceLayer, ModelPart } from "../../shared/solid/model.ts";
import {
  CLEAR_EDGE,
  CLEAR_SHEET,
  formatKind,
  GRAIN_MM,
  GRAIN_PIXELS,
  grainOffset,
  grainTile,
  HERO_TURN,
  type ProductFinish,
  type ProductRequest,
  VIDEO_FPS,
  withOpacity,
} from "../../shared/solid/product.ts";
import {
  type EncodedFrame,
  KEY_EVERY,
  mp4Of,
  VIDEO_CODECS,
  webmOf,
} from "../../shared/solid/video.ts";
import { burntPicture } from "../burnt-picture.ts";
import { canvasFile } from "../canvas-file/index.ts";
import {
  facePixels,
  type PictureLayer,
  pictureOnFace,
  sizedSvg,
  svgUrl,
} from "../model3d/controls.ts";
import { partMesh } from "../model3d/mesh.ts";
import { poseMatrices } from "../model3d/motion.ts";

/** What the product pictures need of the page. */
export interface ProductOptions {
  readonly text: Text;
  /** The longest side of the picture of a face, in pixels. */
  readonly most: number;
  /** Where the data of a picture on a face loads from; null for one that is gone. */
  readonly pictureSource: (layer: PictureLayer) => string | null;
  /** Takes the pixels of a frame of a GIF as RGBA, as it is drawn. */
  readonly frame: (at: number, pixels: Uint8Array) => void;
  /** Says how many frames are drawn of how many, so that the main process waits on and the chat shows it. */
  readonly progress: (done: number, of: number) => void;
}

/** The file of a picture or a video, null for a GIF whose frames went one by one, and a JPEG of it to look at. */
export interface ProductDrawn {
  readonly bytes: Uint8Array | null;
  readonly preview: Uint8Array;
}

/** The angle of view from top to bottom, in degrees: a long lens, as for product photos, so that the piece keeps its shape. */
const FOV = 24;

/** How much of the picture the piece fills, at most, along its width and its height: room round it, as a shop shows a product. */
const FILL = 0.78;

/** The longer side of the preview for the agent, in pixels. */
const PREVIEW_PIXELS = 768;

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

/**
 * How bright the room round the piece and the key light are: so that a side toward the
 * light shows a colour of the design, such as that of the wood or of a print, as it is,
 * not washed out, and a side turned away a shade darker.
 */
const ROOM_LIGHT = 0.6;
const KEY_LIGHT = 1.3;

/** The view that the room is set up for, whose heading is that of the first picture unless asked. */
const ROOM_TURN = (HERO_TURN * Math.PI) / 180;

/** How the room stands round the piece for a camera of a heading: upright, turned along with the camera. */
function roomRotation(yaw: number): Euler {
  return new Euler().setFromQuaternion(
    new Quaternion()
      .setFromAxisAngle(new Vector3(0, 0, 1), -(yaw + ROOM_TURN))
      .multiply(
        new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2),
      ),
  );
}

/**
 * The shadow of the key light on the floor, as wide as a lamp of a studio throws it: its
 * edge grows with the way from what casts it. How far that is comes from the map of the
 * shadow, which says only whether something lies nearer to the light than a depth: asked
 * at a few depths, and then across a disc as wide as the lamp makes it from there. The
 * map covers four times the reach in depth and twice in width (productDrawn), so that a
 * step of its depth is twice as far as one of its width.
 */
const SOFT_SHADOW = `
const float LAMP = 0.42;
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

/**
 * The unseen floor, which shows only the soft shadow of the key light on it: `fine` as a
 * picture takes it, and with half the looks at the map for each frame of an animation,
 * which a computer without a graphics card draws sooner.
 */
function softFloor(fine: boolean): ShadowMaterial {
  const floor = new ShadowMaterial({ color: "#000000", opacity: 0.2 });
  floor.defines = {
    ...floor.defines,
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

/** The light grey of the background, lighter at the top, and the glow behind the piece. */
const GREY_TOP = "#f5f5f4";
const GREY_BOTTOM = "#d9d9d7";

/** A picture loaded and decoded, at most at a size; null where it doesn't load. */
async function loaded(
  source: string,
  size: readonly [number, number] | null,
): Promise<ImageBitmap | HTMLImageElement | null> {
  const image = new Image();
  image.decoding = "async";
  image.src = source;
  try {
    await image.decode();
    return size
      ? await createImageBitmap(image, {
          resizeWidth: Math.min(size[0], image.naturalWidth),
          resizeHeight: Math.min(size[1], image.naturalHeight),
          resizeQuality: "high",
        })
      : image;
  } catch {
    return null;
  }
}

/** A canvas as the bytes of a JPEG or a PNG. */
async function encoded(
  canvas: HTMLCanvasElement,
  type: "image/jpeg" | "image/png",
): Promise<Uint8Array> {
  // In a worker: on the page, it would wait until the page rests.
  const bytes = await canvasFile(canvas, type, 0.93);
  if (!bytes) {
    throw new Error("The page made no file of the picture.");
  }
  return bytes;
}

/** A canvas made smaller, its longer side at most so many pixels, on white. */
function smaller(canvas: HTMLCanvasElement, most: number): HTMLCanvasElement {
  const scale = Math.min(1, most / Math.max(canvas.width, canvas.height));
  const small = document.createElement("canvas");
  small.width = Math.max(1, Math.round(canvas.width * scale));
  small.height = Math.max(1, Math.round(canvas.height * scale));
  const context = small.getContext("2d") as CanvasRenderingContext2D;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, small.width, small.height);
  context.imageSmoothingQuality = "high";
  context.drawImage(canvas, 0, 0, small.width, small.height);
  return small;
}

/** Makes a video of the frames of a canvas, one after another, and gives its file. */
interface VideoMaker {
  /** Encodes the canvas as the frame of a place, at its time in the video. */
  readonly add: (canvas: HTMLCanvasElement, at: number) => Promise<void>;
  /** The file of the video of so many frames, once each is encoded. */
  readonly done: (frames: number) => Promise<Uint8Array>;
  /** Lets the encoder go, where the video stopped half way. */
  readonly close: () => void;
}

/** How many frames may wait for the encoder, so that a long video doesn't fill the memory. */
const ENCODE_QUEUE = 4;

/**
 * The maker of a video in a format, by the first of its codecs that the encoder of this
 * page takes (WebCodecs); null for none. Each frame carries its time, so that the video
 * comes out the same however fast the page draws, and whether anybody sees the window:
 * a MediaRecorder, which takes the frames as they play, got none while nobody was at
 * the computer, as Windows then hands the page no frames to show.
 */
async function videoMaker(
  format: "webm" | "mp4",
  width: number,
  height: number,
): Promise<VideoMaker | null> {
  if (typeof VideoEncoder === "undefined") {
    return null;
  }
  for (const codec of VIDEO_CODECS[format]) {
    const config: VideoEncoderConfig = {
      codec,
      width,
      height,
      bitrate: Math.min(
        40_000_000,
        Math.round(width * height * VIDEO_FPS * 0.15),
      ),
      framerate: VIDEO_FPS,
      ...(format === "mp4" ? { avc: { format: "avc" as const } } : {}),
    };
    const { supported } = await VideoEncoder.isConfigSupported(config).catch(
      () => ({ supported: false }),
    );
    if (!supported) {
      continue;
    }
    const frames: EncodedFrame[] = [];
    // The parameter sets of H.264, which an MP4 keeps apart from the frames.
    let description: Uint8Array | null = null;
    // Why the encoder stopped, which its next call says only as its state.
    let stopped: DOMException | null = null;
    const encoder = new VideoEncoder({
      output: (chunk, metadata) => {
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        frames.push({
          data,
          timestamp: chunk.timestamp,
          key: chunk.type === "key",
        });
        const made = metadata?.decoderConfig?.description;
        if (made) {
          description = ArrayBuffer.isView(made)
            ? new Uint8Array(
                made.buffer,
                made.byteOffset,
                made.byteLength,
              ).slice()
            : new Uint8Array(made).slice();
        }
      },
      error: (error) => {
        stopped = error;
      },
    });
    encoder.configure(config);
    const close = () => {
      if (encoder.state !== "closed") {
        encoder.close();
      }
    };
    return {
      add: async (canvas, at) => {
        while (encoder.encodeQueueSize > ENCODE_QUEUE) {
          await new Promise((resolve) =>
            encoder.addEventListener("dequeue", resolve, { once: true }),
          );
        }
        if (stopped) {
          throw stopped;
        }
        const frame = new VideoFrame(canvas, {
          timestamp: Math.round((at * 1e6) / VIDEO_FPS),
          duration: Math.round(1e6 / VIDEO_FPS),
        });
        encoder.encode(frame, { keyFrame: at % KEY_EVERY === 0 });
        frame.close();
      },
      done: async (count) => {
        await encoder.flush().catch((error: unknown) => {
          throw stopped ?? error;
        });
        close();
        const track = {
          width,
          height,
          duration: Math.round((count * 1e6) / VIDEO_FPS),
        };
        if (frames.length !== count) {
          throw new Error(
            `the encoder made ${frames.length} of the ${count} frames of the video`,
          );
        }
        if (format === "webm") {
          return webmOf(
            frames,
            codec.startsWith("vp09") ? "vp9" : "vp8",
            track,
          );
        }
        if (!description) {
          throw new Error("the encoder gave no parameter sets of the MP4");
        }
        return mp4Of(frames, description, track);
      },
      close,
    };
  }
  return null;
}

/** The tile of the grain of wood as a canvas, to multiply the wood with. */
function grainCanvas(wood: string, grain: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = GRAIN_PIXELS;
  canvas.height = GRAIN_PIXELS;
  const context = canvas.getContext("2d") as CanvasRenderingContext2D;
  context.putImageData(
    new ImageData(
      grainTile(wood, grain, GRAIN_PIXELS) as Uint8ClampedArray<ArrayBuffer>,
      GRAIN_PIXELS,
    ),
    0,
    0,
  );
  return canvas;
}

/**
 * The camera of a frame, close enough that the piece fills the picture as FILL says:
 * from the direction of the frame, at the distance where the sphere round it fits,
 * then nearer until its corners fill the picture; moved so that they lie in its middle
 * where `centre` says, else round the middle given, as a turn round the piece keeps it.
 */
function fitted(
  corners: readonly Vector3[],
  yaw: number,
  pitch: number,
  aspect: number,
  middle: Vector3,
  radius: number,
  centre: boolean,
): { readonly target: Vector3; readonly distance: number } {
  const camera = new PerspectiveCamera(FOV, aspect, 1, 1000);
  camera.up.set(0, 0, 1);
  const eye = new Vector3(...aimEye(yaw, pitch));
  const half = (FOV * Math.PI) / 360;
  const across = Math.atan(Math.tan(half) * aspect);
  const round = Math.max(radius, 1);
  let distance = round / Math.sin(Math.min(half, across));
  const target = middle.clone();
  const place = () => {
    camera.position.copy(target).addScaledVector(eye, distance);
    camera.lookAt(target);
    camera.near = Math.max(0.1, distance - round * 4);
    camera.far = distance + round * 4;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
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

/** A part as the product shows it: its mesh and the corners of its box at rest. */
interface ShownPart {
  readonly mesh: Mesh;
  readonly corners: readonly Vector3[];
}

/**
 * A product picture or an animation of the model, as its plan says: a JPEG or a PNG of
 * a picture, the frames of a GIF one by one through `frame`, or a WebM or an MP4 of a
 * video; with a JPEG of its first frame, of an assembly its last, to look at. What it
 * took of the graphics card and the encoder goes with it, also where it fails half way.
 */
export async function renderProduct(
  request: ProductRequest,
  options: ProductOptions,
): Promise<ProductDrawn> {
  const { format, width, height } = request;
  const video =
    format === "webm" || format === "mp4"
      ? await videoMaker(format, width, height)
      : null;
  if ((format === "webm" || format === "mp4") && !video) {
    throw new Error(
      `this window records no ${format.toUpperCase()}: take ${format === "mp4" ? "webm" : "mp4"} or gif`,
    );
  }
  const taken: (() => void)[] = [];
  try {
    return await productDrawn(request, options, video, taken);
  } finally {
    video?.close();
    // The last first: the drawing context after all that lies in it.
    for (const free of taken.reverse()) {
      free();
    }
  }
}

/** The product as renderProduct draws it, which gives back what it says in `taken`. */
async function productDrawn(
  request: ProductRequest,
  options: ProductOptions,
  video: VideoMaker | null,
  taken: (() => void)[],
): Promise<ProductDrawn> {
  const { model, plan, look, background, format, width, height } = request;
  const kind = formatKind(format);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const attributes: WebGLContextAttributes = {
    antialias: true,
    alpha: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
  };
  const context = canvas.getContext("webgl2", attributes);
  if (!context) {
    throw new Error(options.text("model3d.noWebgl"));
  }
  const renderer = new WebGLRenderer({ canvas, context, ...attributes });
  taken.push(() => {
    renderer.dispose();
    renderer.forceContextLoss();
  });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  const kept = <T extends { dispose(): void }>(made: T): T => {
    taken.push(() => made.dispose());
    return made;
  };
  const scene = new Scene();
  // The soft light of a studio all round, its ceiling above the piece: z is up here.
  const pmrem = kept(new PMREMGenerator(renderer));
  const room = new RoomEnvironment();
  scene.environment = kept(pmrem.fromScene(room, 0.04)).texture;
  room.dispose();
  scene.environmentIntensity = ROOM_LIGHT;
  // A key light above and to the left of the camera, whose soft shadow falls behind.
  const lamp = new DirectionalLight("#fffaf2", KEY_LIGHT);
  lamp.castShadow = true;
  const shadowPixels = plan.frames.length > 1 ? 2048 : 4096;
  lamp.shadow.mapSize.set(shadowPixels, shadowPixels);
  lamp.shadow.radius = 7;
  kept(lamp.shadow);
  scene.add(lamp, lamp.target);
  const floor = new Mesh(
    kept(new PlaneGeometry(1, 1)),
    kept(softFloor(plan.frames.length === 1)),
  );
  floor.receiveShadow = true;
  scene.add(floor);

  // The contact shadow: the piece seen from above in a narrow band over the floor,
  // darker the nearer the floor, blurred, on a plane just over the floor.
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
  contactPlane.renderOrder = 1;
  scene.add(contactPlane);
  // Light goes through a clear sheet onto the floor below it.
  const darkness = { value: look.clear ? 0.12 : 0.62 };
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
  contactCamera.up.set(0, 1, 0);

  const finish = FINISHES[look.finish];
  const anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const grain = look.grain ? grainCanvas(look.wood, look.grain) : null;
  const grainTexture = grain ? kept(new CanvasTexture(grain)) : null;
  if (grainTexture) {
    grainTexture.colorSpace = SRGBColorSpace;
    grainTexture.wrapS = RepeatWrapping;
    grainTexture.wrapT = RepeatWrapping;
    grainTexture.anisotropy = anisotropy;
  }
  const burnt = new Set(look.burnt);
  /**
   * The picture of a face: the wood, its marks from the bottom up, an engraved picture
   * burnt in (its light the wood, its dark the burn), a printed one in its colours, and
   * the grain over all of it, as the grain shows through an engraving; null for a face
   * without marks, which takes the tile of the grain itself. A mark that doesn't load
   * fails the picture: a piece without its engraving isn't what the user makes.
   */
  const faceTexture = async (
    layers: readonly FaceLayer[] | null,
    part: ModelPart,
  ): Promise<FaceTextures> => {
    if (!layers?.length) {
      return { map: null, rough: null };
    }
    const pixels = facePixels(part.width, part.height, options.most);
    const face = document.createElement("canvas");
    [face.width, face.height] = pixels;
    const drawing = face.getContext("2d") as CanvasRenderingContext2D;
    // On a clear sheet, the marks lie frosted on what shows through it.
    drawing.fillStyle = look.clear
      ? withOpacity(look.wood, CLEAR_SHEET)
      : look.wood;
    drawing.fillRect(0, 0, pixels[0], pixels[1]);
    // The marks alone first, whose shapes say where a shining sheet is matt.
    const alone = document.createElement("canvas");
    [alone.width, alone.height] = pixels;
    const marked = alone.getContext("2d") as CanvasRenderingContext2D;
    marked.imageSmoothingQuality = "high";
    const marks = await Promise.all(
      layers.map(async (layer) => {
        if (layer.kind === "svg") {
          return {
            layer,
            image: await loaded(
              svgUrl(sizedSvg(layer.svg, pixels[0], pixels[1])),
              null,
            ),
            placed: null,
          };
        }
        const placed = pictureOnFace(layer, part.width, part.height, pixels);
        const source = options.pictureSource(layer);
        return {
          layer,
          image: source ? await loaded(source, placed.pixels) : null,
          placed,
        };
      }),
    );
    for (const { layer, image, placed } of marks) {
      if (!image) {
        throw new Error(
          `${layer.kind === "picture" ? `the picture ${layer.id}` : "a drawing"} on ${part.name} didn't load`,
        );
      }
      if (!placed) {
        marked.drawImage(image, 0, 0, pixels[0], pixels[1]);
        continue;
      }
      marked.save();
      marked.setTransform(...placed.matrix);
      marked.drawImage(
        layer.kind === "picture" && burnt.has(layer.id)
          ? burntPicture(image, look.burn)
          : image,
        0,
        0,
        layer.width,
        layer.height,
      );
      marked.restore();
      if (image instanceof ImageBitmap) {
        image.close();
      }
    }
    drawing.drawImage(alone, 0, 0);
    // What is engraved into a shining sheet is matt, whatever lies round it shines on.
    let rough: Texture | null = null;
    if (look.finish === "gloss") {
      marked.globalCompositeOperation = "source-in";
      marked.fillStyle = roughnessColour(ENGRAVED_ROUGHNESS);
      marked.fillRect(0, 0, pixels[0], pixels[1]);
      marked.globalCompositeOperation = "destination-over";
      marked.fillStyle = roughnessColour(finish.roughness);
      marked.fillRect(0, 0, pixels[0], pixels[1]);
      rough = kept(new CanvasTexture(marked.canvas));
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
    const map = kept(new CanvasTexture(face));
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = anisotropy;
    return { map, rough };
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
  const shownAnywhere = new Set(plan.frames.flatMap((frame) => frame.shown));
  const parts = new Map<string, ShownPart>();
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
        scene.add(mesh);
        const { min, max } = triangles;
        const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(
          (bits) =>
            new Vector3(
              bits & 1 ? max[0] : min[0],
              bits & 2 ? max[1] : min[1],
              bits & 4 ? max[2] : min[2],
            ),
        );
        parts.set(part.id, { mesh, corners });
      }),
  );

  const matrices = poseMatrices(model, plan.pose);
  /** Lays out the parts of a frame, and gives the corners of what shows. */
  const laid = (at: number): Vector3[] => {
    const frame = plan.frames[at] as (typeof plan.frames)[number];
    const shown = new Set(frame.shown);
    const corners: Vector3[] = [];
    for (const [id, part] of parts) {
      part.mesh.visible = shown.has(id);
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
  };
  const aspect = width / height;
  const boxOf = (corners: readonly Vector3[]) => {
    const low = new Vector3(Infinity, Infinity, Infinity);
    const high = new Vector3(-Infinity, -Infinity, -Infinity);
    for (const corner of corners) {
      low.min(corner);
      high.max(corner);
    }
    return {
      middle: low.clone().add(high).multiplyScalar(0.5),
      radius: Math.max(1, low.distanceTo(high) / 2),
    };
  };
  // The camera of each frame: a turn keeps one distance round the middle of the
  // piece, an assembly frames the piece whole, as it stands at its end.
  const last = laid(plan.frames.length - 1);
  const whole = boxOf(last);
  const cameras = plan.frames.map((frame) => ({
    yaw: frame.yaw,
    pitch: frame.pitch,
  }));
  let shots: { target: Vector3; distance: number }[];
  if (plan.turning) {
    const each = cameras.map((camera) =>
      fitted(
        last,
        camera.yaw,
        camera.pitch,
        aspect,
        whole.middle,
        whole.radius,
        false,
      ),
    );
    const distance = Math.max(...each.map((shot) => shot.distance));
    shots = each.map(() => ({ target: whole.middle.clone(), distance }));
  } else {
    const shot = fitted(
      last,
      (cameras[0] as { yaw: number }).yaw,
      (cameras[0] as { pitch: number }).pitch,
      aspect,
      whole.middle,
      whole.radius,
      true,
    );
    shots = cameras.map(() => shot);
  }
  const camera = new PerspectiveCamera(FOV, aspect, 1, 1000);
  camera.up.set(0, 0, 1);
  const reach = whole.radius * 2.2;

  /** The contact shadow of the parts as they lie now. */
  const contact = (middle: Vector3) => {
    const size = whole.radius * 3;
    const band = Math.max(whole.radius * 0.3, model.thickness * 4);
    contactCamera.left = -size / 2;
    contactCamera.right = size / 2;
    contactCamera.top = size / 2;
    contactCamera.bottom = -size / 2;
    contactCamera.near = 0;
    contactCamera.far = band;
    contactCamera.position.set(middle.x, middle.y, plan.floor + band);
    contactCamera.lookAt(middle.x, middle.y, plan.floor);
    contactCamera.updateProjectionMatrix();
    contactCamera.updateMatrixWorld();
    contactPlane.position.set(middle.x, middle.y, plan.floor + 0.02);
    contactPlane.scale.set(size, size, 1);
    contactPlane.updateMatrixWorld();
    blurPlane.position.set(middle.x, middle.y, plan.floor + band / 2);
    blurPlane.scale.set(size, size, 1);
    blurPlane.updateMatrixWorld();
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

  // The picture as the file has it, on its background.
  const out = document.createElement("canvas");
  out.width = width;
  out.height = height;
  const outContext = out.getContext("2d", {
    alpha: background === "transparent",
    willReadFrequently: format === "gif",
  }) as CanvasRenderingContext2D;
  const composed = () => {
    outContext.clearRect(0, 0, width, height);
    if (background === "white") {
      outContext.fillStyle = "#ffffff";
      outContext.fillRect(0, 0, width, height);
    } else if (background === "grey") {
      const fall = outContext.createLinearGradient(0, 0, 0, height);
      fall.addColorStop(0, GREY_TOP);
      fall.addColorStop(1, GREY_BOTTOM);
      outContext.fillStyle = fall;
      outContext.fillRect(0, 0, width, height);
      const glow = outContext.createRadialGradient(
        width / 2,
        height * 0.46,
        0,
        width / 2,
        height * 0.46,
        Math.max(width, height) * 0.62,
      );
      glow.addColorStop(0, "rgba(255, 255, 255, 0.5)");
      glow.addColorStop(1, "rgba(255, 255, 255, 0)");
      outContext.fillStyle = glow;
      outContext.fillRect(0, 0, width, height);
    }
    outContext.drawImage(canvas, 0, 0);
  };

  const of = plan.frames.length;
  let bytes: Uint8Array | null = null;
  let preview: Uint8Array | null = null;
  // The preview of an assembly is the piece whole, at its end; of the others the first frame.
  const previewAt = plan.turning || of === 1 ? 0 : of - 1;
  let contactKey = "";
  for (let at = 0; at < of; at += 1) {
    laid(at);
    const frame = plan.frames[at] as (typeof plan.frames)[number];
    const shot = shots[at] as { target: Vector3; distance: number };
    // Anew only where the parts moved since the last frame.
    const key = JSON.stringify([frame.shown, frame.moves]);
    if (key !== contactKey) {
      contact(whole.middle);
      contactKey = key;
    }
    const eye = new Vector3(...aimEye(frame.yaw, frame.pitch));
    camera.position.copy(shot.target).addScaledVector(eye, shot.distance);
    camera.lookAt(shot.target);
    camera.near = Math.max(0.1, shot.distance - whole.radius * 4);
    camera.far = shot.distance + whole.radius * 4;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    scene.environmentRotation.copy(roomRotation(frame.yaw));
    // The key light above, a little to the left of the camera and in front of the
    // piece, so that its shadow falls softly behind and to the right.
    const up = new Vector3(0, 0, 1);
    const left = new Vector3().crossVectors(eye, up).normalize();
    // Lower where the camera looks up at the piece, so that its underside isn't dark.
    const lift = eye.z < 0 ? 1.35 + 2.7 * eye.z : 1.35;
    const way = eye
      .clone()
      .multiplyScalar(0.55)
      .addScaledVector(up, lift)
      .addScaledVector(left, 0.75)
      .normalize();
    lamp.target.position.copy(whole.middle);
    lamp.position.copy(whole.middle).addScaledVector(way, reach * 2);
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
    floor.position.set(whole.middle.x, whole.middle.y, plan.floor - 0.02);
    floor.scale.set(reach * 20, reach * 20, 1);
    floor.updateMatrixWorld();
    renderer.render(scene, camera);
    composed();
    if (at === previewAt) {
      preview = await encoded(smaller(out, PREVIEW_PIXELS), "image/jpeg");
    }
    if (kind === "picture") {
      bytes = await encoded(out, format === "png" ? "image/png" : "image/jpeg");
    } else if (kind === "gif") {
      const pixels = outContext.getImageData(0, 0, width, height).data;
      options.frame(at, new Uint8Array(pixels.buffer));
    } else {
      await (video as VideoMaker).add(out, at);
    }
    options.progress(at + 1, of);
  }
  if (video) {
    bytes = await video.done(of);
  }
  return { bytes, preview: preview as Uint8Array };
}
