/**
 * A project of xTool Studio, the file with the extension .xs that it opens in a tab of
 * its own when it gets its path: a zip of JSON, as xTool Studio 1.11 writes it, with one
 * canvas of the vector outlines of the document in mm and, where the artboard is that
 * of a machine that Promptline knows, that machine. xTool doesn't document the format;
 * what is here is what xTool Studio writes and opened in a test.
 */
import { strToU8, zipSync } from "fflate";
import { polylines } from "./dxf.ts";
import type { Laser } from "./materials.ts";
import type { Document, DrawObject, Matrix, Process } from "./model.ts";
import type { Point } from "./path-data.ts";
import { tabbedPolylines } from "./tabs.ts";

/** How xTool Studio processes an object of each process of Promptline; none for the others. */
export const XS_PROCESSING: Partial<Record<Process, string>> = {
  cut: "VECTOR_CUTTING",
  score: "VECTOR_ENGRAVING",
  "engrave-vector": "FILL_VECTOR_ENGRAVING",
};

/**
 * The machines of xTool whose working area the artboard presets have, as xTool Studio
 * names them: the laser X1, the printer O1 on its standard baseplate and the cutter C1
 * on its mat, each with the mode of its canvas and how it processes each process of
 * Promptline. The O1 prints and doesn't cut; the C1 cuts with its knife, presses a
 * line where Promptline scores, and prints with ink what Promptline engraves.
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
  INK_PRINT: {
    dpi: 1200,
    speed: 300,
    bitmapMode: "grayscale",
    colorDensity: 100,
    processHead: "PRINTER",
  },
};

export const XS_MACHINES: readonly {
  readonly width: number;
  readonly height: number;
  readonly code: string;
  readonly extId: string;
  readonly mode: string;
  readonly processing: Partial<Record<Process, string>>;
}[] = [
  {
    width: 615,
    height: 320,
    code: "JS001",
    extId: "X1",
    mode: "LASER_PLANE",
    processing: XS_PROCESSING,
  },
  {
    width: 330,
    height: 420,
    code: "DT002",
    extId: "DT002",
    mode: "UV_PRINT",
    processing: {
      score: "VECTOR_PRINT",
      "engrave-vector": "VECTOR_PRINT",
      "print-and-cut": "VECTOR_PRINT",
    },
  },
  {
    width: 304.8,
    height: 304.8,
    code: "DQ003",
    extId: "DQ003",
    mode: "MULTI_MATERIAL",
    processing: {
      cut: "DQ_FINE_CUT",
      score: "DQ_PRESS_LINE",
      "engrave-vector": "INK_PRINT",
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
  const processingType = processing[process];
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
 * that it left out, such as pictures; `id` gives each id it needs, `now` the time.
 */
export function documentXs(
  document: Document,
  name: string,
  now: number,
  id: () => string,
): { bytes: Uint8Array; skipped: string[] } {
  const canvasId = id();
  // The machine whose working area the artboard is; on an artboard of another size, the
  // X1 where a layer has the values of a laser, as xTool Studio takes the values of the
  // objects only with a machine.
  const machine =
    XS_MACHINES.find(
      (each) =>
        each.width === document.artboard.width &&
        each.height === document.artboard.height,
    ) ??
    (document.layers.some((layer) => layer.visible && layer.laser)
      ? XS_MACHINES[0]
      : undefined);
  const displays: Record<string, unknown>[] = [];
  // What the laser does on the layer of each object, by the id of its display.
  const lasers = new Map<string, Laser>();
  const skipped: string[] = [];
  for (const layer of document.layers.filter((each) => each.visible)) {
    for (const objectId of layer.objects) {
      const object = document.objects[objectId] as DrawObject;
      const made = display(
        object,
        object.process ?? layer.process,
        displays.length + 1,
        id(),
        machine?.processing ?? XS_PROCESSING,
      );
      if (made) {
        displays.push(made);
        if (layer.laser) {
          lasers.set(made.id as string, layer.laser);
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
    { type: string; laser: Laser | undefined; ids: string[] }
  >();
  for (const each of displays) {
    const type = (each.customData as { processingType?: string })
      .processingType;
    if (type) {
      const laser = lasers.get(each.id as string);
      const key = `${type} ${laser ? `${laser.power} ${laser.speed} ${laser.passes}` : ""}`;
      const known = byType.get(key) ?? { type, laser, ids: [] };
      known.ids.push(each.id as string);
      byType.set(key, known);
    }
  }
  const profiles = [...byType.values()].map(({ type, laser, ids }) => ({
    id: `profile:${id()}`,
    binding: `binding:${id()}`,
    type,
    laser,
    ids,
  }));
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
      power: [],
      processing: {
        [canvasId]: {
          id: canvasId,
          activeMode: machine.mode,
          modes: {
            [machine.mode]: {
              ignoredDisplayIds: [],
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
  return { bytes: zipSync(files), skipped };
}
