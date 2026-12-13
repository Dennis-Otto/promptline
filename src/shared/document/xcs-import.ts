/**
 * A project of xTool Creative Space, the older app of xTool, a file .xcs, read into a
 * document of Promptline as a project of xTool Studio is. xTool Creative Space writes
 * one file of JSON: every canvas with its displays, and the settings of the device for
 * each display. They become the files of a project of xTool Studio first, as xTool
 * Studio itself makes them when it opens such a file: the pictures as files of their
 * own, the settings as a profile for each display, the colours of the layers and the
 * groups as xTool Studio takes them over. Plain functions, for the main process and
 * the tests.
 */
import { strFromU8, strToU8 } from "fflate";
import { DocumentError } from "./model.ts";
import {
  readXs,
  readXsFiles,
  XS_NAMES,
  type XsNames,
  type XsRead,
} from "./xs-import.ts";

/** A project of xTool Studio, .xs, or of xTool Creative Space, .xcs, by the ending of its file. */
export const XTOOL_PROJECT = /\.xc?s$/i;

/** A project of xTool Creative Space, by the ending of its file. */
const XCS_FILE = /\.xcs$/i;

type Json = Readonly<Record<string, unknown>>;

/** Whether a value is an object of JSON. */
function isRecord(value: unknown): value is Json {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** A value as an object of JSON; an empty one for anything else. */
function record(value: unknown): Json {
  return isRecord(value) ? value : {};
}

/** A value as a list; an empty one for anything else. */
function list(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

/**
 * A Map of JavaScript as an object: xTool Creative Space writes one as
 * { dataType: "Map", value: [[key, value], …] }. Any other object as it is.
 */
function entries(value: unknown): Json {
  const map = record(value);
  return map.dataType === "Map"
    ? Object.fromEntries(
        list(map.value)
          .map(list)
          .filter((pair) => pair.length === 2)
          .map(([key, each]) => [String(key), each]),
      )
    : map;
}

/** Whether a version such as 2.13.130 comes after another, part by part. */
function after(version: string, than: string): boolean {
  const [one, two] = [version, than].map((each) =>
    each.split(".").map((part) => Number(part) || 0),
  ) as [number[], number[]];
  for (let at = 0; at < Math.max(one.length, two.length); at += 1) {
    const difference = (one[at] ?? 0) - (two[at] ?? 0);
    if (difference !== 0) {
      return difference > 0;
    }
  }
  return false;
}

/** The layers that xTool Creative Space gave a display by the colour of its line, before it had layers. */
const LINE_LAYERS: Readonly<Record<string, string>> = {
  16421416: "#2366ff",
  10036991: "#fe0002",
  2597107: "#fe0002",
};

/**
 * The colour of the layer of a display, as xTool Studio takes it over: its own, black
 * for the grey of the old black layer, and by the colour of its line where it has none,
 * blue for a picture.
 */
function layerColorOf(display: Json): unknown {
  if (display.layerTag !== undefined && display.layerColor !== undefined) {
    return display.layerTag === "#444444" ? "#000000" : display.layerColor;
  }
  return display.type === "BITMAP"
    ? "#2366ff"
    : (LINE_LAYERS[String(display.lineColor)] ?? "#000000");
}

/** The bytes of a picture of a data URL in base64; null for anything else. */
function pictureBytes(url: unknown): Uint8Array | null {
  const data = /^data:image\/[^;,]+;base64,(.*)$/s.exec(String(url))?.[1];
  if (data === undefined) {
    return null;
  }
  try {
    return Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
  } catch {
    return null;
  }
}

/**
 * The values of the laser that a display of xTool Creative Space is processed with:
 * those of its processing type, of the material of xTool where it is "official", its
 * own otherwise, as xTool Studio picks them.
 */
function valuesOf(display: Json, type: string): Json {
  const data = record(display.data);
  const chosen = record(data[type]);
  const parameter = chosen.parameter;
  if (!isRecord(parameter)) {
    // An older project keeps the values themselves.
    return data;
  }
  const material = chosen.materialType;
  // A number, or a string of one, names the user's own scheme of values.
  const official =
    typeof material === "string" &&
    material !== "customize" &&
    (material.trim() === "" || !Number.isFinite(Number(material)));
  return (
    [official ? "official" : "customize", "customize", "official"]
      .map((key) => parameter[key])
      .find(isRecord) ?? {}
  );
}

/**
 * The settings of a canvas as the device of a project of xTool Studio keeps them: its
 * mode with its data, and a profile and a binding for each display.
 */
function processingOf(setting: Json): Json {
  const mode = String(setting.mode ?? "LASER_PLANE");
  const profiles: Record<string, Json> = {};
  const bindings: Json[] = [];
  const ignored: string[] = [];
  for (const [id, each] of Object.entries(entries(setting.displays))) {
    const display = record(each);
    const type =
      typeof display.processingType === "string"
        ? display.processingType
        : "VECTOR_CUTTING";
    profiles[id] = { processingType: type, values: valuesOf(display, type) };
    bindings.push({ baseProfileId: id, displayIds: [id] });
    if (display.processIgnore === true) {
      ignored.push(id);
    }
  }
  return {
    activeMode: mode,
    modes: {
      [mode]: {
        data: record(entries(setting.data)[mode]),
        profiles,
        bindings,
        ignoredDisplayIds: ignored,
      },
    },
  };
}

/**
 * The displays of a canvas as xTool Studio takes them over: in the colour of their
 * layer, each picture in a file of its own; in a project of the older canvas, a group
 * of one display is none.
 */
function displaysOf(
  canvas: Json,
  pictures: (bytes: Uint8Array) => string,
): Json[] {
  const info = record(canvas.extendInfo);
  const version = typeof info.version === "string" ? info.version : "";
  const classic = !(
    version &&
    (info.type === "3d" || after(version, "2.13.129"))
  );
  const displays = list(canvas.displays).map(record);
  const counts = new Map<unknown, number>();
  for (const display of displays) {
    counts.set(display.groupTag, (counts.get(display.groupTag) ?? 0) + 1);
  }
  return displays.map((display) => {
    const tag = display.groupTag;
    const alone =
      classic &&
      typeof tag === "string" &&
      tag.startsWith("g-") &&
      counts.get(tag) === 1;
    const bytes =
      display.type === "BITMAP" ? pictureBytes(display.base64) : null;
    return {
      ...display,
      layerColor: layerColorOf(display),
      ...(alone ? { groupTag: tag.slice(2) } : {}),
      // The picture goes into its file, and only there.
      ...(bytes ? { resourcePath: pictures(bytes), base64: undefined } : {}),
    };
  });
}

/**
 * The groups of a canvas as xTool Studio takes them over: those that the tags of its
 * displays name, which begin with g-, by the names that the canvas gives them.
 */
function groupsOf(canvas: Json, displays: readonly Json[]): Json {
  const named = record(canvas.groupData);
  const groups: Record<string, Json> = {};
  for (const display of displays) {
    const tags =
      display.groupTags === undefined || display.groupTags === null
        ? [display.groupTag]
        : list(display.groupTags);
    for (const tag of tags) {
      if (typeof tag === "string" && tag.startsWith("g-")) {
        groups[tag] = record(named[tag]);
      }
    }
  }
  return groups;
}

/** The files of a project of xTool Studio that a project of xTool Creative Space becomes. */
function xcsFiles(project: Json): Record<string, Uint8Array> {
  const files: Record<string, Uint8Array> = {};
  const write = (name: string, value: unknown) => {
    files[name] = strToU8(JSON.stringify(value));
  };
  const settings = entries(record(project.device).data);
  const processing: Record<string, Json> = {};
  let count = 0;
  const pictures = (bytes: Uint8Array) => {
    count += 1;
    const name = `resources/picture-${count}`;
    files[name] = bytes;
    return name;
  };
  for (const canvas of list(project.canvas).map(record)) {
    const id = String(canvas.id);
    const displays = displaysOf(canvas, pictures);
    write(`canvases/${id}.json`, {
      ...canvas,
      displays: undefined,
      groupData: groupsOf(canvas, displays),
    });
    write(`canvases/${id}/displays-0.json`, { displays });
    processing[id] = processingOf(record(settings[id]));
  }
  write("project.json", {
    activeCanvasId: project.canvasId,
    activeDeviceId: "xcs",
  });
  write("devices/device-xcs.json", { extId: project.extId, processing });
  return files;
}

/**
 * Reads a project of xTool Creative Space, its active canvas, into a document of
 * Promptline; a DocumentError for a file that is none.
 */
export function readXcs(bytes: Uint8Array, names: XsNames = XS_NAMES): XsRead {
  let project: unknown;
  try {
    project = JSON.parse(strFromU8(bytes).replace(/^﻿/, ""));
  } catch {
    throw new DocumentError(
      "This is no project of xTool Creative Space: a file .xcs is JSON, and this one isn't.",
    );
  }
  if (list(record(project).canvas).length === 0) {
    throw new DocumentError(
      "This is no project of xTool Creative Space that Promptline reads: it has no canvas.",
    );
  }
  return readXsFiles(xcsFiles(record(project)), names);
}

/**
 * Reads a project of xTool Studio, or of xTool Creative Space where the name of its
 * file ends in .xcs; a DocumentError for a file that is none.
 */
export function readXtool(
  name: string,
  bytes: Uint8Array,
  names: XsNames = XS_NAMES,
): XsRead {
  return XCS_FILE.test(name) ? readXcs(bytes, names) : readXs(bytes, names);
}
