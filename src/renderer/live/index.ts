/**
 * The worker of the live video, as live-player.ts and the page ask it: the units of the
 * video come from the main process straight on their own port, WebCodecs decodes them,
 * and it draws the newest picture on the layer of the canvas, straight on the bed by
 * WebGL with the mesh of its place, and into the picture of the sheet, the close
 * camera's turned a quarter, as its photos are. Both are OffscreenCanvases that the
 * page handed over, so no picture passes the page: a picture draws nothing of the
 * drawing. esbuild bundles it apart from the page, as dist/renderer/live.js.
 */
import type { BedCamera } from "../../shared/document/bed.ts";
import type { LivePlace, LiveUnit } from "../../shared/live.ts";
import { affineOf, PICTURE, pictureBox, pictureFit } from "../live-frame.ts";
import {
  type Frame,
  type LiveAnswer,
  type LiveMessage,
  LivePlayer,
  type LiveShows,
  type Mesh,
  meshOf,
  PHONE_STILL,
  phoneStillBox,
  STILL,
  targetsOf,
} from "../live-player.ts";

type VideoPicture = Frame & CanvasImageSource;

const scope = globalThis as unknown as {
  readonly origin: string;
  onmessage:
    | ((event: { readonly data: LiveMessage; readonly origin: string }) => void)
    | null;
  postMessage(message: LiveAnswer): void;
  requestAnimationFrame?: (run: () => void) => number;
  setInterval(run: () => void, ms: number): number;
};

const VERTEX = `
attribute vec2 position;
attribute vec2 uv;
varying vec2 at;
void main() {
  at = uv;
  gl_Position = vec4(position, 0.0, 1.0);
}`;
const FRAGMENT = `
precision mediump float;
varying vec2 at;
uniform sampler2D picture;
void main() {
  if (at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0) {
    discard;
  }
  gl_FragColor = texture2D(picture, at);
}`;

/** What the layer keeps of WebGL: its buffers of the corners, of where they take their colour, and of the triangles. */
interface Gl {
  readonly gl: WebGLRenderingContext;
  readonly positions: WebGLBuffer;
  readonly uv: WebGLBuffer;
}

/** The program of WebGL that lays the picture by its mesh, with its buffers; null where it can't. */
function glOf(canvas: OffscreenCanvas): Gl | null {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    preserveDrawingBuffer: true,
  });
  if (!gl) {
    return null;
  }
  const shader = (type: number, source: string) => {
    const made = gl.createShader(type) as WebGLShader;
    gl.shaderSource(made, source);
    gl.compileShader(made);
    return made;
  };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    return null;
  }
  gl.useProgram(program);
  const buffer = (name: string) => {
    const made = gl.createBuffer();
    const at = gl.getAttribLocation(program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, made);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    return made;
  };
  const positions = buffer("position");
  const uv = buffer("uv");
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return { gl, positions, uv };
}

/** The layer of the canvas: the picture straight on the bed, by WebGL where it can. */
class Bed {
  readonly #canvas: OffscreenCanvas;
  readonly #gl: Gl | null;
  #mesh: Mesh | null = null;
  #place: LivePlace | null = null;

  constructor(canvas: OffscreenCanvas) {
    this.#canvas = canvas;
    this.#gl = glOf(canvas);
  }

  get place(): LivePlace | null {
    return this.#place;
  }

  /** Lays the next pictures at a place, clearing the last. */
  set(place: LivePlace | null): void {
    this.#place = place;
    const mesh = place ? meshOf(place) : null;
    this.#mesh = mesh;
    if (mesh) {
      this.#canvas.width = mesh.width;
      this.#canvas.height = mesh.height;
    }
    const gl = this.#gl;
    if (gl && mesh) {
      gl.gl.bindBuffer(gl.gl.ARRAY_BUFFER, gl.positions);
      gl.gl.bufferData(gl.gl.ARRAY_BUFFER, mesh.positions, gl.gl.STATIC_DRAW);
      gl.gl.bindBuffer(gl.gl.ARRAY_BUFFER, gl.uv);
      gl.gl.bufferData(gl.gl.ARRAY_BUFFER, mesh.uv, gl.gl.STATIC_DRAW);
      gl.gl.bufferData(
        gl.gl.ELEMENT_ARRAY_BUFFER,
        mesh.indices,
        gl.gl.STATIC_DRAW,
      );
      gl.gl.viewport(0, 0, mesh.width, mesh.height);
    }
    this.clear();
  }

  clear(): void {
    const gl = this.#gl?.gl;
    if (gl) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    } else {
      this.#canvas
        .getContext("2d")
        ?.clearRect(0, 0, this.#canvas.width, this.#canvas.height);
    }
  }

  draw(frame: VideoPicture): void {
    const gl = this.#gl?.gl;
    const place = this.#place;
    const mesh = this.#mesh;
    if (!place || !mesh) {
      return;
    }
    if (gl) {
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        frame as unknown as TexImageSource,
      );
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
      return;
    }
    this.#drawFlat(frame, place, mesh);
  }

  /** Without WebGL: the picture laid by a coarse grid of triangles, each moved by itself. */
  #drawFlat(frame: VideoPicture, place: LivePlace, mesh: Mesh): void {
    const context = this.#canvas.getContext("2d");
    if (!context) {
      return;
    }
    context.clearRect(0, 0, mesh.width, mesh.height);
    const step = 4;
    const columns = place.columns + 1;
    const corner = (column: number, row: number) => {
      const at = row * columns + column;
      return {
        to: [
          ((place.points[at * 2] as number) / place.width) * mesh.width,
          ((place.points[at * 2 + 1] as number) / place.height) * mesh.height,
        ] as const,
        from: [
          (place.uv[at * 2] as number) * frame.displayWidth,
          (place.uv[at * 2 + 1] as number) * frame.displayHeight,
        ] as const,
      };
    };
    for (let row = 0; row < place.rows; row += step) {
      for (let column = 0; column < place.columns; column += step) {
        const right = Math.min(column + step, place.columns);
        const bottom = Math.min(row + step, place.rows);
        const a = corner(column, row);
        const b = corner(right, row);
        const c = corner(column, bottom);
        const d = corner(right, bottom);
        for (const triangle of [
          [a, b, c],
          [b, d, c],
        ] as const) {
          const [first, second, third] = triangle;
          context.save();
          context.beginPath();
          context.moveTo(...first.to);
          context.lineTo(...second.to);
          context.lineTo(...third.to);
          context.closePath();
          context.clip();
          context.setTransform(
            ...affineOf(
              triangle.map((each) => each.from),
              triangle.map((each) => each.to),
            ),
          );
          context.drawImage(frame, 0, 0);
          context.restore();
        }
      }
    }
  }
}

/** The picture of the sheet: the camera's whole view, the close camera's turned a quarter. */
function drawPicture(
  canvas: OffscreenCanvas,
  frame: VideoPicture,
  camera: BedCamera,
  box: { readonly width: number; readonly height: number } = PICTURE,
): void {
  const context = canvas.getContext("2d");
  if (!context) {
    return;
  }
  if (canvas.width !== box.width || canvas.height !== box.height) {
    canvas.width = box.width;
    canvas.height = box.height;
  }
  context.clearRect(0, 0, box.width, box.height);
  const turned = camera === "near";
  const fit = pictureFit(frame.displayWidth, frame.displayHeight, turned, box);
  if (turned) {
    // Turned left, as turnedLeft turns the close camera's photos: its right edge on top.
    context.translate(fit.x, fit.y + fit.height);
    context.rotate(-Math.PI / 2);
    context.drawImage(frame, 0, 0, fit.height, fit.width);
    context.setTransform(1, 0, 0, 1, 0, 0);
  } else {
    context.drawImage(frame, fit.x, fit.y, fit.width, fit.height);
  }
}

let bed: Bed | null = null;
let picture: OffscreenCanvas | null = null;
let shows: LiveShows = { bed: false, picture: null };
let drawn: BedCamera | null = null;
// Zoomed or over the whole screen, the sheet's picture is drawn as large as the camera's.
let sharp = false;

// The still of each camera, which follows its video now and then, for the sheet to show
// while the other camera is live.
const stills = new Map<BedCamera, { canvas: OffscreenCanvas; at: number }>();
const keepStill = (frame: VideoPicture, camera: BedCamera) => {
  const now = performance.now();
  const still = stills.get(camera) ?? {
    canvas: new OffscreenCanvas(STILL.width, STILL.height),
    at: Number.NEGATIVE_INFINITY,
  };
  stills.set(camera, still);
  if (now - still.at < STILL.every) {
    return;
  }
  still.at = now;
  drawPicture(still.canvas, frame, camera, STILL);
  void still.canvas
    .convertToBlob({ type: "image/jpeg", quality: 0.8 })
    .then((blob) =>
      scope.postMessage({
        kind: "still",
        camera,
        src: new (
          globalThis as unknown as {
            FileReaderSync: new () => { readAsDataURL(blob: Blob): string };
          }
        ).FileReaderSync().readAsDataURL(blob),
      }),
    );
};

// The still pictures for a phone that plays no video, which go back to the main process
// on the port of the units, about ten a second, one at a time.
let units: MessagePort | null = null;
let framesOn = false;
let framing = false;
let framedAt = Number.NEGATIVE_INFINITY;
const phoneCanvas = new OffscreenCanvas(PHONE_STILL.long, PHONE_STILL.short);
const keepFrame = (frame: VideoPicture, camera: BedCamera) => {
  const now = performance.now();
  if (!framesOn || !units || framing || now - framedAt < PHONE_STILL.every) {
    return;
  }
  framedAt = now;
  framing = true;
  drawPicture(phoneCanvas, frame, camera, phoneStillBox(camera));
  const port = units;
  void phoneCanvas
    .convertToBlob({ type: "image/jpeg", quality: PHONE_STILL.quality })
    .then((blob) => blob.arrayBuffer())
    // Copied, as the main process's end of the port takes no buffer handed over.
    .then((jpeg) => port.postMessage({ kind: "jpeg", jpeg }))
    .catch((error: unknown) => console.warn("No still picture:", error))
    .finally(() => {
      framing = false;
    });
};

const tellDrawn = (camera: BedCamera | null) => {
  if (camera !== drawn) {
    drawn = camera;
    scope.postMessage({ kind: "drawn", camera });
  }
};

const player = new LivePlayer<VideoPicture>({
  decoder: (output, error) =>
    new VideoDecoder({
      output: (frame) => output(frame as unknown as VideoPicture),
      error,
    }),
  chunk: (init) => new EncodedVideoChunk(init),
  supported: (codec) =>
    VideoDecoder.isConfigSupported({ codec, optimizeForLatency: true }).then(
      (answer) => answer.supported === true,
      () => false,
    ),
  // At the frames of the screen; at once while a phone wants still pictures, as a
  // hidden window draws no frames.
  schedule: (run) =>
    scope.requestAnimationFrame && !framesOn
      ? scope.requestAnimationFrame(run)
      : setTimeout(run, 0),
  show: (frame, camera) => {
    const to = targetsOf(camera, shows, bed?.place ?? null);
    if (to.bed && bed) {
      bed.draw(frame);
      tellDrawn(camera);
    }
    if (to.picture && picture) {
      drawPicture(
        picture,
        frame,
        camera,
        pictureBox(
          frame.displayWidth,
          frame.displayHeight,
          camera === "near",
          sharp,
        ),
      );
    }
    keepStill(frame, camera);
    keepFrame(frame, camera);
  },
  now: () => performance.now(),
  tell: (report) => scope.postMessage({ kind: "report", ...report }),
});
// The pictures a second fall to nothing once they stop coming.
scope.setInterval(() => player.tick(), 500);

scope.onmessage = (event) => {
  // Only the page that started the worker reaches it: through the worker's own port,
  // without an origin, or from the page's origin, which is the worker's too.
  if (event.origin !== "" && event.origin !== scope.origin) {
    return;
  }
  const message = event.data;
  switch (message.kind) {
    case "port": {
      const port = message.port as MessagePort;
      port.onmessage = (unit: MessageEvent<LiveUnit>) => player.unit(unit.data);
      port.start();
      units = port;
      break;
    }
    case "frames":
      framesOn = message.on;
      break;
    case "sharp":
      sharp = message.on;
      break;
    case "bed":
      bed = new Bed(message.canvas as OffscreenCanvas);
      break;
    case "picture":
      picture = message.canvas as OffscreenCanvas;
      break;
    case "place":
      bed?.set(message.place);
      tellDrawn(null);
      break;
    case "shows":
      shows = message.shows;
      if (!shows.bed) {
        bed?.clear();
        tellDrawn(null);
      }
      break;
    default:
      player.reset();
      bed?.clear();
      tellDrawn(null);
  }
};
