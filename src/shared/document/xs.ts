/**
 * A project of xTool Studio, the file with the extension .xs that it opens in a tab of
 * its own when it gets its path: a zip of JSON, as xTool Studio 1.11 writes it, with one
 * canvas of the vector outlines of the document in mm and, where the artboard is that
 * of a machine that Promptline knows, that machine. xTool doesn't document the format;
 * what is here is what xTool Studio writes and opened in a test.
 */
import { strToU8, zipSync } from "fflate";
import { X1_ORIGIN } from "./bed.ts";
import { polylines } from "./dxf.ts";
import { pictureSize } from "./image.ts";
import {
  DEFAULT_MODULE,
  DEFAULT_MODULES,
  LASER_MODULES,
  type Laser,
  type LaserModule,
  laserKey,
  moduleKind,
  moduleOf,
  type ProcessModules,
} from "./materials.ts";
import type {
  Document,
  DrawObject,
  Matrix,
  Picture,
  Process,
} from "./model.ts";
import type { Point } from "./path-data.ts";
import { tabbedPolylines } from "./tabs.ts";

/**
 * What the X1 engraves by besides the power and the speed, as xTool Studio names it:
 * the lines per cm (`density`), the dots of a picture (`dpi`, `dotDuration`) and the
 * beam of the galvo (`galvoLightMode`, `fourAxis` where it swings), which the CO2 has
 * none of. xTool Studio shows of them what the module and the processing take.
 */
function engravingValues(
  laser: Laser,
  head: LaserModule,
): Record<string, unknown> {
  return {
    ...(laser.lines === undefined ? {} : { density: laser.lines }),
    ...(laser.dpi === undefined ? {} : { dpi: laser.dpi }),
    ...(laser.dot === undefined ? {} : { dotDuration: laser.dot }),
    ...(laser.beam === undefined || head === DEFAULT_MODULE
      ? {}
      : {
          galvoLightMode: laser.beam === "vertical" ? "vertical" : "fourAxis",
        }),
  };
}

/** How xTool Studio processes an object of each process of Promptline; none for the others. */
export const XS_PROCESSING: Partial<Record<Process, string>> = {
  cut: "VECTOR_CUTTING",
  score: "VECTOR_ENGRAVING",
  "engrave-vector": "FILL_VECTOR_ENGRAVING",
  "engrave-raster": "BITMAP_ENGRAVING",
};

/** How the processing type of an engraving of the laser is where it has no fill: a line. */
const OUTLINED: Readonly<Record<string, string>> = {
  FILL_VECTOR_ENGRAVING: "VECTOR_ENGRAVING",
};

/** How xTool Studio processes a picture where a machine processes it by what Promptline engraves. */
const PICTURE_PROCESSING: Readonly<Record<string, string>> = {
  FILL_VECTOR_ENGRAVING: "BITMAP_ENGRAVING",
  BITMAP_ENGRAVING: "BITMAP_ENGRAVING",
  INK_PRINT: "INK_PRINT",
};

/**
 * The machines of xTool whose working area the artboard presets have, as xTool Studio
 * names them: the laser X1 and the cutter C1 on its mat, each with the mode of its
 * canvas and how it processes each process of Promptline. The C1 cuts with its knife,
 * presses a line where Promptline scores, and prints with ink what Promptline engraves.
 */
/**
 * The values that a profile of xTool Studio starts with, by its processing type: for
 * the laser those that xTool Studio gives a new object, 1 % of the power at 20 mm/s
 * once, which the user sets for the material before the machine runs; for the ink of
 * the C1 those of its profile; xTool Studio's own for the others.
 */
const LASER_START = {
  power: 1,
  speed: 20,
  repeat: 1,
  processHead: "LASER",
} as const;
export const XS_VALUES: Readonly<Record<string, Record<string, unknown>>> = {
  VECTOR_CUTTING: LASER_START,
  VECTOR_ENGRAVING: LASER_START,
  FILL_VECTOR_ENGRAVING: LASER_START,
  // A picture as xTool Studio engraves one: in its own dots, Jarvis's, unless the
  // picture says otherwise.
  BITMAP_ENGRAVING: { ...LASER_START, bitmapMode: "Jarvis" },
  INK_PRINT: {
    dpi: 1200,
    speed: 300,
    bitmapMode: "grayscale",
    colorDensity: 100,
    processHead: "PRINTER",
  },
};

export const XS_MACHINES: readonly {
  /** The id of the machine in Promptline, as an artboard names it. */
  readonly machine: string;
  readonly width: number;
  readonly height: number;
  readonly code: string;
  readonly extId: string;
  readonly mode: string;
  readonly processing: Partial<Record<Process, string>>;
}[] = [
  {
    machine: "x1",
    width: 615,
    height: 320,
    code: "JS001",
    extId: "X1",
    mode: "LASER_PLANE",
    processing: XS_PROCESSING,
  },
  {
    machine: "c1",
    width: 304.8,
    height: 304.8,
    code: "DQ003",
    extId: "DQ003",
    mode: "MULTI_MATERIAL",
    processing: {
      cut: "DQ_FINE_CUT",
      score: "DQ_PRESS_LINE",
      "engrave-vector": "INK_PRINT",
      "engrave-raster": "INK_PRINT",
      "print-and-cut": "INK_PRINT",
    },
  },
];

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

const toInt = (color: string) => Number.parseInt(color.slice(1), 16);

function apply(matrix: Matrix, [x, y]: Point): Point {
  const [a, b, c, d, e, f] = matrix;
  return [a * x + c * y + e, b * x + d * y + f];
}

/** The bytes of a data URL of base64, and the ending of its type. */
function bytesOf(url: string): { bytes: Uint8Array; ending: string } {
  const ending = url.startsWith("data:image/jpeg") ? "jpg" : "png";
  const base64 = url.slice(url.indexOf(",") + 1);
  return {
    bytes: Uint8Array.from(atob(base64), (character) =>
      character.charCodeAt(0),
    ),
    ending,
  };
}

/**
 * A picture as a bitmap of xTool Studio, its file in the resources of the project:
 * where Promptline engraves it, its engraving dot by dot, which xTool Studio passes
 * through as it is, or in greys, which it engraves in greys; as it came otherwise,
 * which xTool Studio engraves in its own dots. Null for a picture it can't read.
 */
function pictureDisplay(
  object: Picture,
  process: Process,
  zOrder: number,
  id: string,
  processing: Partial<Record<Process, string>>,
): {
  display: Record<string, unknown>;
  file: string;
  bytes: Uint8Array;
  bitmapMode: string | undefined;
} | null {
  const { bytes, ending } = bytesOf(object.src);
  const size = pictureSize(bytes);
  if (!size) {
    return null;
  }
  const [a, b, c, d, e, f] = object.transform;
  // From the pixels of the picture to mm on the artboard.
  const [sx, sy] = [object.width / size.width, object.height / size.height];
  const scale = {
    x: tidy(Math.hypot(a, b) * sx),
    y: tidy(Math.hypot(c, d) * sy),
  };
  const typed = process === "none" ? undefined : processing[process];
  const processingType = typed ? PICTURE_PROCESSING[typed] : undefined;
  const bitmapMode = object.raster
    ? object.raster.mode === "grey"
      ? "grayscale"
      : "passthrough"
    : undefined;
  const file = `${id}.${ending}`;
  const [x, y] = [tidy(e), tidy(f)];
  return {
    file,
    bytes,
    bitmapMode,
    display: {
      id,
      name: object.name,
      type: "BITMAP",
      x,
      y,
      angle: tidy((Math.atan2(b, a) * 180) / Math.PI),
      scale,
      skew: { x: 0, y: 0 },
      pivot: { x: 0, y: 0 },
      localSkew: { x: 0, y: 0 },
      offsetX: x,
      offsetY: y,
      lockRatio: true,
      isClosePath: false,
      zOrder,
      groupTags: [],
      groupTag: "",
      layerTag: "#000000",
      layerColor: "#000000",
      visible: true,
      originColor: "#000000",
      enableTransform: true,
      visibleState: true,
      lockState: false,
      resourceOrigin: "",
      customData: processingType ? { processingType } : {},
      rootComponentId: "",
      minCanvasVersion: "0.0.0",
      alpha: 1,
      fill: { paintType: "color", visible: false, color: 0, alpha: 1 },
      stroke: {
        paintType: "color",
        visible: false,
        color: 0,
        alpha: 1,
        width: 1,
        cap: "butt",
        join: "miter",
        miterLimit: 4,
        alignment: 0.5,
      },
      effects: [],
      transform: [tidy(a * sx), tidy(b * sx), tidy(c * sy), tidy(d * sy), x, y],
      width: tidy(object.width * Math.hypot(a, b)),
      height: tidy(object.height * Math.hypot(c, d)),
      isFill: true,
      filterList: [],
      grayValue: [0, 255],
      sharpness: 50,
      brightness: 0,
      contrast: 0,
      colorInverted: false,
      originWidth: size.width,
      originHeight: size.height,
      dpi: { dpiX: tidy(25.4 / scale.x), dpiY: tidy(25.4 / scale.y) },
      isGray: false,
      format: ending,
      resourcePath: `resources/${file}`,
      opacity: 1,
    },
  };
}

/** One object of the canvas of xTool Studio: a path in mm, from the top left corner of its box. */
function display(
  object: DrawObject,
  process: Process,
  zOrder: number,
  id: string,
  processing: Partial<Record<Process, string>>,
): Record<string, unknown> | null {
  const outlines = object.tabs
    ? tabbedPolylines(object, object.tabs)
    : polylines(object);
  if (!outlines || object.kind === "image") {
    return null;
  }
  const lines = outlines
    .map((outline) => ({
      points: outline.points.map((point) => apply(object.transform, point)),
      closed: outline.closed,
    }))
    .filter((line) => line.points.length > 1);
  const all = lines.flatMap((line) => line.points);
  if (all.length === 0) {
    return null;
  }
  const xs = all.map(([x]) => x);
  const ys = all.map(([, y]) => y);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [width, height] = [Math.max(...xs) - left, Math.max(...ys) - top];
  const dPath = lines
    .map(
      (line) =>
        line.points
          .map(
            ([x, y], at) =>
              `${at === 0 ? "M" : "L"}${tidy(x - left)} ${tidy(y - top)}`,
          )
          .join(" ") + (line.closed ? " Z" : ""),
    )
    .join(" ");
  // A filled engraving has the colour of its fill, which xTool Studio fills with the
  // colour of its line; any other the colour of its stroke.
  const filled = process === "engrave-vector" && object.style.fill !== null;
  const color =
    (filled ? object.style.fill : object.style.stroke) ??
    object.style.fill ??
    "#000000";
  const [x, y] = [tidy(left), tidy(top)];
  // An engraving without a fill is a line, as xTool Studio engraves its outline.
  const typed = processing[process];
  const processingType =
    typed && !filled && process === "engrave-vector"
      ? (OUTLINED[typed] ?? typed)
      : typed;
  return {
    id,
    name: object.name,
    type: "PATH",
    x,
    y,
    angle: 0,
    scale: { x: 1, y: 1 },
    skew: { x: 0, y: 0 },
    pivot: { x: 0, y: 0 },
    localSkew: { x: 0, y: 0 },
    offsetX: x,
    offsetY: y,
    lockRatio: true,
    isClosePath: lines.every((line) => line.closed),
    zOrder,
    groupTags: [],
    groupTag: "",
    layerTag: color,
    layerColor: color,
    visible: true,
    originColor: "#000000",
    enableTransform: true,
    enableDash: false,
    visibleState: true,
    lockState: false,
    resourceOrigin: "",
    customData: processingType ? { processingType } : {},
    rootComponentId: "",
    minCanvasVersion: "0.0.0",
    alpha: 1,
    fill: {
      paintType: "color",
      visible: filled,
      color: toInt(object.style.fill ?? color),
      alpha: 1,
    },
    stroke: {
      paintType: "color",
      visible: true,
      color: toInt(color),
      alpha: 1,
      width: object.style.strokeWidth,
      cap: "butt",
      join: "miter",
      miterLimit: 4,
      alignment: 0.5,
      dashOffset: 0,
    },
    effects: [],
    transform: [1, 0, 0, 1, x, y],
    width: tidy(width),
    height: tidy(height),
    isFill: filled,
    lineColor: toInt(color),
    fillColor: toInt(object.style.fill ?? color),
    dPath,
    fillRule: "nonzero",
    graphicX: x,
    graphicY: y,
    isCompoundPath: lines.length > 1,
    sourceId: "",
  };
}

/**
 * The document as a project of xTool Studio, zipped, with the names of the objects
 * that it left out, such as pictures; `id` gives each id it needs, `now` the time, and
 * `modules` the module of the X1 for each kind of work where a layer names none.
 */
export function documentXs(
  document: Document,
  name: string,
  now: number,
  id: () => string,
  modules: ProcessModules = DEFAULT_MODULES,
): { bytes: Uint8Array; skipped: string[] } {
  const canvasId = id();
  // The machine that the artboard names, or whose working area it is; otherwise the
  // X1 where a layer has the values of a laser, as xTool Studio takes the values of the
  // objects only with a machine.
  const { artboard } = document;
  const machine =
    (artboard.machine === undefined
      ? XS_MACHINES.find(
          (each) =>
            each.width === artboard.width && each.height === artboard.height,
        )
      : XS_MACHINES.find((each) => each.machine === artboard.machine)) ??
    (document.layers.some((layer) => layer.visible && layer.laser)
      ? XS_MACHINES[0]
      : undefined);
  // xTool Studio's canvas of the X1 is the frame of its overview camera: the objects
  // move by where the laser's origin lies in it, by the corner of the overview photo
  // where they lie on one, so that they lie on the same material in xTool Studio.
  const photo = document.bed?.photo;
  const [ox, oy] =
    machine?.machine !== "x1"
      ? [0, 0]
      : photo?.camera === "far"
        ? [-photo.x, -photo.y]
        : X1_ORIGIN;
  const displays: Record<string, unknown>[] = [];
  // What the laser does on the layer of each object, by the id of its display, and how
  // it engraves each picture.
  const lasers = new Map<string, Laser>();
  // The module of the X1 that runs each object, as xTool Studio names it, such as
  // 20@blue; and the objects that no laser runs, which xTool Studio leaves out of the
  // job, as its switch of the processing of an object does.
  const heads = new Map<string, LaserModule>();
  const ignored: string[] = [];
  const modes = new Map<string, string>();
  // How the knife of the C1 cuts each object, by its layer: a kiss cut is xTool
  // Studio's half cut, through the backing its full cut.
  const cuts = new Map<string, string>();
  const resources: Record<string, Uint8Array> = {};
  const skipped: string[] = [];
  for (const layer of document.layers.filter((each) => each.visible)) {
    for (const objectId of layer.objects) {
      const drawn = document.objects[objectId] as DrawObject;
      const [a, b, c, d, e, f] = drawn.transform;
      const object: DrawObject = {
        ...drawn,
        transform: [a, b, c, d, e + ox, f + oy],
      };
      const process = object.process ?? layer.process;
      const processing = machine?.processing ?? XS_PROCESSING;
      const picture =
        object.kind === "image"
          ? pictureDisplay(
              object,
              process,
              displays.length + 1,
              id(),
              processing,
            )
          : null;
      if (picture) {
        resources[`resources/${picture.file}`] = picture.bytes;
        resources[`resources/${picture.file}.meta.json`] = strToU8(
          JSON.stringify(
            {
              ref: `resources/${picture.file}`,
              metadata: {
                kind: "image",
                source: { type: "workspace", value: picture.file },
              },
            },
            null,
            2,
          ),
        );
        if (picture.bitmapMode) {
          modes.set(picture.display.id as string, picture.bitmapMode);
        }
      }
      const made =
        picture?.display ??
        display(object, process, displays.length + 1, id(), processing);
      if (made) {
        displays.push(made);
        if (layer.laser) {
          lasers.set(made.id as string, layer.laser);
        }
        if (machine?.machine === "x1" && moduleKind(process)) {
          heads.set(
            made.id as string,
            moduleOf({ process, module: layer.module }, modules),
          );
        }
        if (process === "none") {
          ignored.push(made.id as string);
        }
        if (
          layer.cutMode &&
          (made.customData as { processingType?: string }).processingType ===
            "DQ_FINE_CUT"
        ) {
          cuts.set(
            made.id as string,
            layer.cutMode === "kiss" ? "halfCut" : "fullCut",
          );
        }
      } else {
        skipped.push(object.name);
      }
    }
  }
  // Each colour a layer of its own, in the order they come.
  const colors = [
    ...new Set(displays.map((each) => each.layerColor as string)),
  ];
  const deviceId = machine ? `${machine.code}-1` : "";
  // A profile of each processing type that the objects have, and a binding of the
  // objects to it, which the overview of the settings of xTool Studio lists.
  const byType = new Map<
    string,
    {
      type: string;
      laser: Laser | undefined;
      head: LaserModule | undefined;
      mode: string | undefined;
      cut: string | undefined;
      ids: string[];
    }
  >();
  for (const each of displays) {
    const type = (each.customData as { processingType?: string })
      .processingType;
    if (type) {
      const laser = lasers.get(each.id as string);
      const head = heads.get(each.id as string);
      const mode = modes.get(each.id as string);
      const cut = cuts.get(each.id as string);
      const key = `${type} ${laserKey(laser)} ${head ?? ""} ${mode ?? ""} ${cut ?? ""}`;
      const known = byType.get(key) ?? {
        type,
        laser,
        head,
        mode,
        cut,
        ids: [],
      };
      known.ids.push(each.id as string);
      byType.set(key, known);
    }
  }
  const profiles = [...byType.values()].map(
    ({ type, laser, head, mode, cut, ids }) => ({
      id: `profile:${id()}`,
      binding: `binding:${id()}`,
      type,
      laser,
      head,
      mode,
      cut,
      ids,
    }),
  );
  const json = (value: unknown) => strToU8(JSON.stringify(value, null, 2));
  const files: Record<string, Uint8Array> = {
    ".format": strToU8("v2"),
    "project.json": json({
      __v2__: true,
      version: "2.0.0",
      schemaMeta: { schemaVersion: "2.1.0", format: "directory" },
      projectId: id(),
      projectTraceID: id(),
      projectName: name,
      activeCanvasId: canvasId,
      activeDeviceId: deviceId,
      versionInfo: {
        source: "pc",
        appVersion: "1.11.9",
        savedAt: now,
        ua: "Promptline",
        minRequiredVersion: "2.6.0",
        appMinRequiredVersion: "",
        webMinRequiredVersion: "",
      },
      created: now,
      modify: now,
      modules: { canvases: [canvasId], devices: machine ? [deviceId] : [] },
      customProjectData: {},
    }),
    "meta/persistence-meta.json": json({
      schemaVersion: "2.0.0",
      protocol: "xcs-workspace-v2",
    }),
    "profiles.json": json({
      profiles: Object.fromEntries(
        profiles.map((profile) => [
          profile.id,
          {
            id: profile.id,
            processingType: profile.type,
            values: {
              ...(XS_VALUES[profile.type] ?? {}),
              // The values of the layer, as the material set them.
              ...(profile.laser
                ? {
                    power: profile.laser.power,
                    speed: profile.laser.speed,
                    repeat: profile.laser.passes,
                  }
                : {}),
              // The module of the X1 that runs them, and what it engraves by.
              ...(profile.head ? { laser: profile.head } : {}),
              ...(profile.laser && profile.head
                ? engravingValues(profile.laser, profile.head)
                : {}),
              // How a picture is engraved, where Promptline engraves it already.
              ...(profile.mode ? { bitmapMode: profile.mode } : {}),
              // How deep the knife of the C1 cuts, where the layer says it.
              ...(profile.cut ? { cutMode: profile.cut } : {}),
            },
          },
        ]),
      ),
    }),
    [`canvases/${canvasId}.json`]: json({
      id: canvasId,
      title: "{panel}1",
      hidden: false,
      layerData: Object.fromEntries(
        colors.map((color, at) => [
          color,
          { name: color, order: at + 1, visible: true },
        ]),
      ),
      groupData: {},
      batchData: { entryType: "BATCH_TEMPLATE", bindings: [] },
      extendInfo: {
        version: "2.16.7",
        minCanvasVersion: "0.0.0",
        displayProcessConfigMap: {},
        rulerPluginData: { rulerGuide: [] },
        type: "2d",
      },
      chunkLayout: {
        displayCount: displays.length,
        chunkCount: 1,
        chunkIndexes: [0],
      },
    }),
    [`canvases/${canvasId}/displays-0.json`]: json({
      canvasId,
      chunkIndex: 0,
      displays,
    }),
  };
  if (machine) {
    files[`devices/device-${deviceId}.json`] = json({
      id: deviceId,
      deviceCode: machine.code,
      extId: machine.extId,
      extName: machine.extId,
      // The X1 names the watts of its modules, as xTool Studio's own projects do.
      power:
        machine.machine === "x1"
          ? LASER_MODULES.map((module) => Number.parseInt(module, 10))
          : [],
      processing: {
        [canvasId]: {
          id: canvasId,
          activeMode: machine.mode,
          modes: {
            [machine.mode]: {
              ignoredDisplayIds: ignored,
              data: {},
              profileRefs: profiles.map((profile) => profile.id),
              patches: {},
              bindings: profiles.map((profile) => ({
                bindingId: profile.binding,
                canvasId,
                mode: machine.mode,
                baseProfileId: profile.id,
                displayIds: profile.ids,
                patchIds: [],
              })),
            },
          },
        },
      },
    });
  }
  return { bytes: zipSync({ ...files, ...resources }), skipped };
}
