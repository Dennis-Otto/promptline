import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { strFromU8, unzipSync } from "fflate";
import { Project } from "../src/main/project.ts";
import {
  launchDetached,
  openInXtool,
  xtoolProgram,
} from "../src/main/xtool.ts";
import { markGroups } from "../src/shared/document/align-marks.ts";
import { History } from "../src/shared/document/history.ts";
import {
  DEFAULT_MODULES,
  MATERIALS,
} from "../src/shared/document/materials.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  type Layer,
  type Matrix,
  type Process,
  type Style,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { movedBy, plateLeft, plateTop } from "../src/shared/document/plates.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { documentXs } from "../src/shared/document/xs.ts";
import { textOf } from "../src/shared/i18n.ts";
import { decodePng, encodePng } from "../src/shared/png.ts";
import { stickerDocument } from "./marks-scene.ts";
import { tempFolder } from "./temp.ts";

/** The files of a project of xTool Studio, each read as JSON but the format. */
function unpack(bytes: Uint8Array): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(unzipSync(bytes)).map(([name, data]) => [
      name,
      name === ".format"
        ? strFromU8(data)
        : name.endsWith(".json")
          ? JSON.parse(strFromU8(data))
          : data,
    ]),
  );
}

let counter = 0;
const ids = () => {
  counter += 1;
  return `id-${counter}`;
};

/** The welcome document on the artboard of the X1, with a picture and an empty path. */
function onX1() {
  return applyAll(welcomeDocument(), [
    { type: "set-artboard", artboard: { width: 615, height: 320 } },
    {
      type: "add-object",
      layer: "engrave",
      index: 0,
      object: {
        id: "photo",
        kind: "image",
        name: "Photo",
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: 10,
        height: 5,
        src: "data:image/png;base64,AAAAAA==",
      },
    },
    {
      type: "add-object",
      layer: "engrave",
      index: 0,
      object: {
        id: "dot",
        kind: "path",
        name: "Dot",
        transform: [1, 0, 0, 1, 0, 0],
        d: "M5 5",
        style: DEFAULT_STYLE,
        process: null,
      },
    },
  ] as never).document;
}

/** A picture of one pixel, as PNG and as JPEG. */
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const JPEG = `data:image/jpeg;base64,${Buffer.from([
  0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x02, 0x00, 0x04, 0x03, 0x01,
  0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01, 0xff, 0xd9,
]).toString("base64")}`;

describe("a project of xTool Studio", () => {
  it("dates its entries by the time given, so that the same export gives the same bytes", () => {
    const at = new Date(2025, 11, 6, 13, 21, 40);
    const { bytes } = documentXs(welcomeDocument(), "Card", at.getTime(), ids);
    // The time and the date of DOS of the first entry, in its header: 2 s a step.
    const dos =
      ((at.getFullYear() - 1980) << 25) |
      ((at.getMonth() + 1) << 21) |
      (at.getDate() << 16) |
      (at.getHours() << 11) |
      (at.getMinutes() << 5) |
      (at.getSeconds() >> 1);
    assert.equal(
      new DataView(bytes.buffer, bytes.byteOffset).getUint32(10, true),
      dos,
    );
  });
  it("engraves an outline as a line, and has its pictures, engraved as Promptline engraves them", () => {
    const picture = (id: string, layer: string, extra: object) => ({
      type: "add-object",
      layer,
      index: 0,
      object: {
        id,
        kind: "image",
        name: id,
        transform: [1, 0, 0, 1, 20, 30],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: 40,
        height: 40,
        src: PNG,
        ...extra,
      },
    });
    const document = applyAll(
      { ...welcomeDocument(), artboard: { width: 615, height: 320 } },
      [
        {
          type: "update-object",
          id: "star",
          patch: { style: { ...DEFAULT_STYLE, fill: null } },
        },
        picture("Tree", "engrave", {}),
        picture("Dotted", "engrave", {
          raster: { mode: "floyd-steinberg" },
          original: PNG,
        }),
        picture("Grey", "engrave", { raster: { mode: "grey" }, original: PNG }),
        picture("Turned", "engrave", {
          transform: [0, 1, -1, 0, 100, 10],
          src: JPEG,
          process: "none",
        }),
        {
          type: "update-layer",
          id: "engrave",
          patch: { laser: { power: 30, speed: 200, passes: 1 } },
        },
      ] as never,
    ).document;
    const { bytes, skipped } = documentXs(document, "Card", 1, ids);
    assert.deepEqual(skipped, []);
    const files = unpack(bytes);
    const project = files["project.json"] as { activeCanvasId: string };
    const { displays } = files[
      `canvases/${project.activeCanvasId}/displays-0.json`
    ] as {
      displays: {
        id: string;
        name: string;
        type: string;
        angle: number;
        transform: number[];
        width: number;
        height: number;
        resourcePath?: string;
        originWidth?: number;
        customData: { processingType?: string };
      }[];
    };
    const named = (name: string) =>
      displays.find((each) => each.name === name) as (typeof displays)[0];
    // The star without its fill is engraved as a line, not filled.
    assert.equal(named("Star").customData.processingType, "VECTOR_ENGRAVING");
    // The pictures, each a bitmap with its file among the resources.
    const tree = named("Tree");
    assert.equal(tree.type, "BITMAP");
    assert.equal(tree.customData.processingType, "BITMAP_ENGRAVING");
    // On xTool Studio's canvas of the X1, from the corner of its camera's frame.
    assert.deepEqual(tree.transform, [40, 0, 0, 40, 20 + 92, 30 + 13]);
    assert.deepEqual([tree.width, tree.height, tree.originWidth], [40, 40, 1]);
    assert.ok(files[tree.resourcePath as string] instanceof Uint8Array);
    assert.deepEqual(
      (files[`${tree.resourcePath}.meta.json`] as { ref: string }).ref,
      tree.resourcePath,
    );
    const turned = named("Turned");
    assert.equal(turned.angle, 90);
    assert.match(turned.resourcePath as string, /\.jpg$/);
    assert.deepEqual(turned.customData, {});
    // Each way a picture is engraved has a profile of its own: as it came in xTool
    // Studio's dots, dot by dot as Promptline engraved it, or in greys.
    const profiles = Object.values(
      (
        files["profiles.json"] as {
          profiles: Record<
            string,
            { processingType: string; values: Record<string, unknown> }
          >;
        }
      ).profiles,
    ).filter((profile) => profile.processingType === "BITMAP_ENGRAVING");
    assert.deepEqual(
      profiles.map((profile) => profile.values.bitmapMode).sort(),
      ["Jarvis", "grayscale", "passthrough"],
    );
    assert.ok(profiles.every((profile) => profile.values.power === 30));
  });

  it("places mirrored, turned and skewed pictures as xTool Studio makes them again, from their place, turn, scale and skew alone", () => {
    // xTool Studio opens a display from x, y, its turn in degrees, its scale and its
    // skew in radians, as Pixi's setTransform composes them, never from its transform.
    const asStudioOpens = (display: {
      x: number;
      y: number;
      angle: number;
      scale: { x: number; y: number };
      skew: { x: number; y: number };
      pivot: { x: number; y: number };
    }) => {
      const turn = (display.angle * Math.PI) / 180;
      const { scale, skew, pivot } = display;
      const a = Math.cos(turn + skew.y) * scale.x;
      const b = Math.sin(turn + skew.y) * scale.x;
      const c = -Math.sin(turn - skew.x) * scale.y;
      const d = Math.cos(turn - skew.x) * scale.y;
      return [
        a,
        b,
        c,
        d,
        display.x - (pivot.x * a + pivot.y * c),
        display.y - (pivot.x * b + pivot.y * d),
      ];
    };
    // Mirrored sideways, as the back of a plate that is turned over sideways has its
    // pictures; on its head; mirrored and turned by 90°, both ways; mirrored and
    // skewed; and turned only.
    const ways: Record<
      string,
      [number, number, number, number, number, number]
    > = {
      Sideways: [-1, 0, 0, 1, 120, 30],
      Head: [1, 0, 0, -1, 20, 130],
      Across: [0, 1, 1, 0, 60, 60],
      Back: [0, -1, -1, 0, 160, 160],
      Skewed: [-1, 0, 1, 1, 220, 20],
      Turned: [0, 1, -1, 0, 260, 20],
    };
    const document = applyAll(
      welcomeDocument(),
      Object.entries(ways).map(([name, transform]) => ({
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: {
          id: name,
          kind: "image",
          name,
          transform,
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 40,
          height: 20,
          src: PNG,
        },
      })) as never,
    ).document;
    const files = unpack(documentXs(document, "Back", 1, ids).bytes);
    const project = files["project.json"] as { activeCanvasId: string };
    const { displays } = files[
      `canvases/${project.activeCanvasId}/displays-0.json`
    ] as {
      displays: (Parameters<typeof asStudioOpens>[0] & {
        name: string;
        transform: number[];
      })[];
    };
    for (const [name, [a, b, c, d, e, f]] of Object.entries(ways)) {
      const display = displays.find((each) => each.name === name);
      assert.ok(display, name);
      // The picture of one pixel is 40 by 20 mm.
      const wanted = [a * 40, b * 40, c * 20, d * 20, e, f];
      // Without a minus before a 0, as xTool Studio's own files have none.
      assert.deepEqual(
        display.transform,
        wanted.map((each) => each + 0),
      );
      const opened = asStudioOpens(display);
      for (const [at, value] of wanted.entries()) {
        assert.ok(
          Math.abs((opened[at] as number) - value) < 1e-3,
          `${name}: ${opened.join(", ")} is not ${wanted.join(", ")}`,
        );
      }
    }
  });

  it("lays a picture of many pixels out as large as it is drawn, as xTool Studio makes it again from its scale", () => {
    const sizes: readonly [number, number][] = [
      [330, 7000],
      [120, 2835],
      [300, 5906],
      [100, 4000],
    ];
    for (const [width, pixels] of sizes) {
      const src = `data:image/png;base64,${Buffer.from(
        encodePng({
          width: pixels,
          height: 1,
          rgba: new Uint8Array(pixels * 4),
        }),
      ).toString("base64")}`;
      const document = applyAll(createDocument(), [
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: {
            id: "photo",
            kind: "image",
            name: "Photo",
            transform: [0, 1, -1, 0, 60, 20],
            style: { fill: null, stroke: null, strokeWidth: 0 },
            process: null,
            width,
            height: 10,
            src,
          },
        },
      ]).document;
      const files = unpack(documentXs(document, "Photo", 1, ids).bytes);
      const displays = Object.entries(files).find(([name]) =>
        name.endsWith("/displays-0.json"),
      )?.[1] as {
        displays: { scale: { x: number; y: number }; transform: number[] }[];
      };
      const [display] = displays.displays;
      assert.ok(display);
      assert.ok(Math.abs(display.scale.x * pixels - width) < 1e-3);
      assert.ok(
        Math.abs((display.transform[1] as number) * pixels - width) < 1e-3,
      );
      assert.equal(display.scale.y, 10);
    }
  });

  it("has the canvas of the outlines in mm, the X1 as its machine, and says what it left out", () => {
    const tabbed = applyAll(onX1(), [
      {
        type: "update-object",
        id: "frame",
        patch: { tabs: { count: 2, width: 2 } },
      },
    ]).document;
    const { bytes, skipped } = documentXs(tabbed, "Plate", 1000, ids);
    assert.deepEqual(skipped.sort(), ["Dot", "Photo"]);
    const files = unpack(bytes);
    assert.equal(files[".format"], "v2");
    const project = files["project.json"] as {
      projectName: string;
      activeCanvasId: string;
      activeDeviceId: string;
      modules: { canvases: string[]; devices: string[] };
    };
    assert.equal(project.projectName, "Plate");
    assert.equal(project.activeDeviceId, "JS001-1");
    assert.deepEqual(project.modules.devices, ["JS001-1"]);
    const canvas = project.activeCanvasId;
    const device = files["devices/device-JS001-1.json"] as {
      extId: string;
      processing: Record<string, unknown>;
    };
    assert.equal(device.extId, "X1");
    assert.ok(device.processing[canvas]);
    const { displays } = files[`canvases/${canvas}/displays-0.json`] as {
      displays: {
        name: string;
        type: string;
        x: number;
        y: number;
        dPath: string;
        isFill: boolean;
        isCompoundPath: boolean;
        customData: { processingType?: string };
        layerColor: string;
      }[];
    };
    const named = (name: string) =>
      displays.find((each) => each.name === name) as (typeof displays)[0];
    // Every display a path from the top left corner of its box, which is on the artboard.
    for (const each of displays) {
      assert.equal(each.type, "PATH");
      // No point left of or above the box, which starts at x and y.
      assert.doesNotMatch(each.dPath, /-\d/);
      assert.ok(each.x >= 0 && each.y >= 0);
    }
    // The frame is cut, with gaps for its tabs; the circle and the star engraved.
    assert.equal(named("Frame").customData.processingType, "VECTOR_CUTTING");
    assert.equal(named("Frame").isCompoundPath, true);
    const star = named("Star");
    assert.equal(star.customData.processingType, "FILL_VECTOR_ENGRAVING");
    assert.equal(star.isFill, true);
    const colors = Object.keys(
      (files[`canvases/${canvas}.json`] as { layerData: object }).layerData,
    );
    assert.deepEqual(colors, [
      ...new Set(displays.map((each) => each.layerColor)),
    ]);
  });

  it("has the cutter C1 on its artboard, processing as it can", () => {
    const on = (width: number, height: number, machine?: string) => {
      const files = unpack(
        documentXs(
          applyAll(welcomeDocument(), [
            {
              type: "set-artboard",
              artboard: { width, height, ...(machine ? { machine } : {}) },
            },
          ]).document,
          "Plate",
          1000,
          ids,
        ).bytes,
      );
      const project = files["project.json"] as {
        activeCanvasId: string;
        activeDeviceId: string;
      };
      const device = files[`devices/device-${project.activeDeviceId}.json`] as {
        extId: string;
        processing: Record<string, { activeMode: string }>;
      };
      const displays = (
        files[`canvases/${project.activeCanvasId}/displays-0.json`] as {
          displays: { name: string; customData: { processingType?: string } }[];
        }
      ).displays;
      return {
        extId: device.extId,
        mode: device.processing[project.activeCanvasId]?.activeMode,
        types: Object.fromEntries(
          displays.map((each) => [
            each.name,
            each.customData.processingType ?? "none",
          ]),
        ),
      };
    };
    // Each processing type has a profile, which a binding gives its objects, so
    // that the overview of xTool Studio lists their settings.
    const files = unpack(
      documentXs(
        applyAll(welcomeDocument(), [
          { type: "set-artboard", artboard: { width: 615, height: 320 } },
        ]).document,
        "Plate",
        1000,
        ids,
      ).bytes,
    );
    const profiles = (
      files["profiles.json"] as {
        profiles: Record<
          string,
          { processingType: string; values: Record<string, unknown> }
        >;
      }
    ).profiles;
    const byType = Object.fromEntries(
      Object.entries(profiles).map(([key, profile]) => [
        profile.processingType,
        { key, values: profile.values },
      ]),
    );
    assert.deepEqual(Object.keys(byType).sort(), [
      "FILL_VECTOR_ENGRAVING",
      "VECTOR_CUTTING",
    ]);
    // The X1 cuts with its CO2, as the settings choose unless told.
    assert.deepEqual(byType.VECTOR_CUTTING?.values, {
      power: 1,
      speed: 20,
      repeat: 1,
      processHead: "LASER",
      laser: "55@co2",
    });
    const project = files["project.json"] as { activeCanvasId: string };
    const mode = (
      files["devices/device-JS001-1.json"] as {
        processing: Record<
          string,
          {
            modes: Record<
              string,
              {
                profileRefs: string[];
                bindings: { baseProfileId: string; displayIds: string[] }[];
              }
            >;
          }
        >;
      }
    ).processing[project.activeCanvasId]?.modes.LASER_PLANE;
    assert.deepEqual(mode?.profileRefs.sort(), Object.keys(profiles).sort());
    const cut = mode?.bindings.find(
      (binding) => binding.baseProfileId === byType.VECTOR_CUTTING?.key,
    );
    assert.equal(cut?.displayIds.length, 1);
    // The frame is cut, the star and the circle are engraved.
    assert.deepEqual(on(304.8, 304.8), {
      extId: "DQ003",
      mode: "MULTI_MATERIAL",
      types: {
        Frame: "DQ_FINE_CUT",
        Star: "INK_PRINT",
        Circle: "INK_PRINT",
        Title: "INK_PRINT",
      },
    });
    // A turned artboard that names its machine.
    assert.equal(on(320, 615, "x1").extId, "X1");
  });

  it("prints an outline without a fill on the O1 in ink as well, which has no process of its own for a line", () => {
    const document = applyAll(welcomeDocument(), [
      {
        type: "set-artboard",
        artboard: { width: 330, height: 420, machine: "o1" },
      },
      {
        type: "update-layer",
        id: "engrave",
        patch: { process: "print-and-cut" },
      },
      {
        type: "update-object",
        id: "star",
        patch: { style: { fill: null, stroke: "#ff0000", strokeWidth: 1 } },
      },
    ]).document;
    const files = unpack(documentXs(document, "Line", 1000, ids).bytes);
    const { activeCanvasId } = files["project.json"] as {
      activeCanvasId: string;
    };
    const { displays } = files[
      `canvases/${activeCanvasId}/displays-0.json`
    ] as {
      displays: {
        name: string;
        isFill?: boolean;
        layerColor: string;
        customData: { processingType?: string };
      }[];
    };
    const star = displays.find((each) => each.name === "Star");
    assert.equal(star?.customData.processingType, "VECTOR_PRINT");
    assert.equal(star?.isFill, false);
    assert.equal(star?.layerColor, "#ff0000");
  });

  it("has the O1 on its board or round a cup, printing what it can, as xTool's own projects of the O1 do", () => {
    const on = (artboard: {
      width: number;
      height: number;
      machine?: string;
      cup?: { top: number; bottom: number; handle: number };
    }) => {
      const document = applyAll(welcomeDocument(), [
        { type: "set-artboard", artboard },
        // A shape of the layer that prints, and a picture.
        {
          type: "update-layer",
          id: "engrave",
          patch: { process: "print-and-cut" },
        },
        {
          type: "add-object",
          layer: "engrave",
          index: 0,
          object: {
            id: "photo",
            kind: "image",
            name: "Photo",
            transform: [1, 0, 0, 1, 0, 0],
            style: { fill: null, stroke: null, strokeWidth: 0 },
            process: null,
            width: 10,
            height: 5,
            src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
          },
        },
      ]).document;
      const files = unpack(documentXs(document, "Cup", 1000, ids).bytes);
      const project = files["project.json"] as {
        activeCanvasId: string;
        activeDeviceId: string;
      };
      const device = files[`devices/device-${project.activeDeviceId}.json`] as
        | undefined
        | {
            extId: string;
            extName: string;
            power: number[];
            processing: Record<
              string,
              {
                activeMode: string;
                modes: Record<
                  string,
                  { data: Record<string, unknown>; ignoredDisplayIds: string[] }
                >;
              }
            >;
          };
      const canvas = device?.processing[project.activeCanvasId];
      const mode = canvas?.modes[canvas.activeMode];
      const displays = (
        files[`canvases/${project.activeCanvasId}/displays-0.json`] as {
          displays: {
            id: string;
            name: string;
            isFill?: boolean;
            customData: { processingType?: string };
          }[];
        }
      ).displays;
      const profiles = (
        files["profiles.json"] as {
          profiles: Record<
            string,
            { processingType: string; values: Record<string, unknown> }
          >;
        }
      ).profiles;
      return {
        device: [project.activeDeviceId, device?.extId, device?.extName],
        power: device?.power,
        mode: canvas?.activeMode,
        data: mode?.data ?? {},
        types: Object.fromEntries(
          displays.map((each) => [
            each.name,
            each.customData.processingType ?? "none",
          ]),
        ),
        filled: displays
          .filter((each) => each.isFill)
          .map((each) => each.name)
          .sort(),
        ignored: displays
          .filter((each) => mode?.ignoredDisplayIds.includes(each.id))
          .map((each) => each.name),
        profiles: Object.values(profiles),
      };
    };
    const large = on({ width: 330, height: 420 });
    assert.deepEqual(large.device, ["DT002-1", "DT002", "O1 omni printer"]);
    assert.deepEqual(large.power, [0]);
    assert.equal(large.mode, "UV_PRINT");
    // The shapes print filled where they have a fill; the frame, which the O1 can't
    // cut, shows but stays out of the job.
    assert.deepEqual(large.types, {
      Frame: "none",
      Photo: "BITMAP_PRINT",
      Star: "VECTOR_PRINT",
      Circle: "VECTOR_PRINT",
      Title: "VECTOR_PRINT",
    });
    assert.deepEqual(large.ignored, ["Frame"]);
    assert.ok(large.filled.includes("Star"));
    assert.deepEqual(
      [large.data.meshSize, large.data.frameWidth, large.data.frameHeight],
      [1, 330, 420],
    );
    assert.equal(large.data.dpiAndPassNum, "720_720");
    // White under the colour, as xTool's projects of the O1 start.
    assert.deepEqual(large.profiles.map((each) => each.processingType).sort(), [
      "BITMAP_PRINT",
      "VECTOR_PRINT",
    ]);
    for (const profile of large.profiles) {
      assert.equal(profile.values.inkMode, "WC");
      assert.equal(profile.values["inkLayer-1"], 1);
    }
    const small = on({ width: 330, height: 122 });
    assert.deepEqual(
      [small.data.meshSize, small.data.frameWidth, small.data.frameHeight],
      [2, 330, 122],
    );
    // Round a cup: the frame is the cup unrolled, as the artboard has it.
    const cup = on({ width: 251.33, height: 95, machine: "o1-rotary" });
    assert.equal(cup.mode, "ROTATE_ATTACHMENT");
    assert.deepEqual(
      [cup.data.frameWidth, cup.data.frameHeight, cup.data.meshSize],
      [251.33, 95, undefined],
    );
    assert.equal(cup.data.fullWrapLayout, false);
    // Straight, xTool Studio leaves its image correction off; round a cup that
    // tapers, it widens each object towards the narrow end.
    for (const profile of cup.profiles) {
      assert.equal(profile.values.imageCorrection, false);
    }
    const tapered = on({
      width: 272.97,
      height: 135.66,
      machine: "o1-rotary",
      cup: { top: 86.89, bottom: 67.1, handle: 0 },
    });
    assert.deepEqual(
      [tapered.data.frameWidth, tapered.data.frameHeight],
      [272.97, 135.66],
    );
    for (const profile of tapered.profiles) {
      assert.equal(profile.values.imageCorrection, true);
    }
    // A cup kept on an artboard of another machine says nothing.
    assert.equal(
      on({
        width: 330,
        height: 420,
        machine: "o1",
        cup: { top: 86.89, bottom: 67.1, handle: 0 },
      }).profiles[0]?.values.imageCorrection,
      false,
    );
    // An artboard of the size that xTool Studio starts a cup with names no machine.
    assert.equal(on({ width: 314, height: 150 }).mode, undefined);
  });

  it("places what lies on the X1's bed where xTool Studio shows the same spot of its photo", () => {
    const square = applyAll(
      { ...createDocument({ width: 615, height: 320 }), layers: [] },
      [
        {
          type: "add-layer",
          layer: {
            id: "cut",
            name: "Cut",
            visible: true,
            locked: false,
            process: "cut",
            objects: [],
          },
          index: 0,
        },
        {
          type: "add-object",
          layer: "cut",
          index: 0,
          object: {
            id: "square",
            kind: "rect",
            name: "Square",
            transform: [1, 0, 0, 1, 100, 50],
            style: DEFAULT_STYLE,
            process: null,
            width: 20,
            height: 10,
            cornerRadius: 0,
          },
        },
      ] as never,
    ).document;
    const photo = (camera: string, x: number, y: number) => ({
      ...square,
      bed: {
        photo: {
          src: JPEG,
          x,
          y,
          width: 782,
          height: 360,
          taken: "2026-12-06T18:00:00.000Z",
          camera,
          thickness: 3,
        },
        shown: true,
        kept: false,
      },
    });
    const at = (document: unknown) => {
      const files = unpack(documentXs(document as never, "Bed", 1, ids).bytes);
      const project = files["project.json"] as { activeCanvasId: string };
      const { displays } = files[
        `canvases/${project.activeCanvasId}/displays-0.json`
      ] as { displays: { x: number; y: number; dPath: string }[] };
      const [square] = displays;
      return [square?.x, square?.y];
    };
    // The laser's origin lies at xTool Studio's co2Origin of the X1.
    assert.deepEqual(at(square), [192, 63]);
    // On a photo of the overview camera, by where its corner lies: the material under
    // the square in Promptline lies under it in xTool Studio, which shows the frame
    // from its corner, also on a photo of an earlier Promptline.
    assert.deepEqual(at(photo("far", -92, -13)), [192, 63]);
    assert.deepEqual(at(photo("far", -67, -33)), [167, 83]);
    // The close camera's photo lies where the laser head was: the origin again.
    assert.deepEqual(at(photo("near", 200, 100)), [192, 63]);
    // Another machine's canvas begins at its origin.
    assert.deepEqual(
      at({ ...photo("far", -92, -13), artboard: { width: 330, height: 420 } }),
      [100, 50],
    );
  });

  it("has no machine on another artboard, scores, and leaves out what isn't processed", () => {
    const document = applyAll(welcomeDocument(), [
      {
        type: "update-object",
        id: "circle",
        patch: { process: "score", style: { ...DEFAULT_STYLE, stroke: null } },
      },
      { type: "update-object", id: "star", patch: { process: "none" } },
    ] as never).document;
    const files = unpack(documentXs(document, "Free", 1000, ids).bytes);
    const project = files["project.json"] as {
      activeDeviceId: string;
      activeCanvasId: string;
      modules: { devices: string[] };
    };
    assert.equal(project.activeDeviceId, "");
    assert.deepEqual(project.modules.devices, []);
    const { displays } = files[
      `canvases/${project.activeCanvasId}/displays-0.json`
    ] as {
      displays: {
        name: string;
        customData: { processingType?: string };
        layerColor: string;
      }[];
    };
    const circle = displays.find((each) => each.name === "Circle");
    assert.equal(circle?.customData.processingType, "VECTOR_ENGRAVING");
    assert.equal(circle?.layerColor, DEFAULT_STYLE.fill ?? "#000000");
    assert.deepEqual(
      displays.find((each) => each.name === "Star")?.customData,
      {},
    );
    // An empty document has a canvas without displays.
    const empty = unpack(documentXs(createDocument(), "Empty", 1, ids).bytes);
    assert.ok(empty["project.json"]);
  });
});

describe("what the machine makes of each object", () => {
  /** A display of the file with its place, how it is processed and by which values, and whether it stays out of the job. */
  interface Made {
    readonly name: string;
    readonly type: string;
    readonly process: string | undefined;
    readonly values: Record<string, unknown>;
    readonly ignored: boolean;
    readonly display: {
      readonly x: number;
      readonly y: number;
      readonly offsetX: number;
      readonly offsetY: number;
      readonly graphicX?: number;
      readonly transform: readonly number[];
      readonly width: number;
      readonly height: number;
      readonly dPath: string;
      readonly isFill: boolean;
      readonly fillRule?: string;
      readonly fill: { readonly visible: boolean; readonly color: number };
      readonly stroke: { readonly color: number; readonly width: number };
      readonly resourcePath?: string;
    };
    readonly file: Uint8Array | undefined;
  }

  /** What the file of a drawing has of each object, from the bottom up, and what it left out. */
  function made(document: Document): { all: Made[]; skipped: string[] } {
    const { bytes, skipped } = documentXs(document, "Probe", 1, ids);
    const files = unpack(bytes);
    const named = <Value>(ending: RegExp) =>
      Object.entries(files).find(([name]) => ending.test(name))?.[1] as Value;
    const { displays } = named<{
      displays: (Made["display"] & {
        id: string;
        name: string;
        type: string;
        customData: { processingType?: string };
      })[];
    }>(/displays-0\.json$/);
    const { processing } = named<{
      processing: Record<string, { activeMode: string; modes: object }>;
    }>(/^devices/);
    const [canvas] = Object.values(processing);
    const mode = Object.values(canvas?.modes ?? {})[0] as {
      ignoredDisplayIds: string[];
      bindings: { baseProfileId: string; displayIds: string[] }[];
    };
    const { profiles } = named<{
      profiles: Record<
        string,
        { processingType: string; values: Record<string, unknown> }
      >;
    }>(/^profiles/);
    return {
      skipped,
      all: displays.map((display) => {
        const bound = mode.bindings.filter((each) =>
          each.displayIds.includes(display.id),
        );
        // Each that is processed has one profile, of its own type.
        assert.equal(bound.length, display.customData.processingType ? 1 : 0);
        const profile = profiles[bound[0]?.baseProfileId ?? ""];
        assert.equal(
          profile?.processingType,
          display.customData.processingType,
        );
        return {
          name: display.name,
          type: display.type,
          process: display.customData.processingType,
          values: profile?.values ?? {},
          ignored: mode.ignoredDisplayIds.includes(display.id),
          display,
          file: files[display.resourcePath ?? ""] as Uint8Array | undefined,
        };
      }),
    };
  }

  const SIZES = {
    x1: { width: 615, height: 320 },
    c1: { width: 304.8, height: 304.8 },
    o1: { width: 330, height: 420 },
  };
  /** A drawing on a machine of one layer of a process with the objects. */
  const drawing = (
    machine: keyof typeof SIZES,
    process: Process,
    objects: readonly DrawObject[],
    layer: Partial<Layer> = {},
  ): Document =>
    applyAll(createDocument({ ...SIZES[machine], machine }), [
      { type: "update-layer", id: "layer-1", patch: { process, ...layer } },
      ...objects.map((object, index) => ({
        type: "add-object" as const,
        layer: "layer-1",
        index,
        object,
      })),
    ]).document;
  const rect = (
    name: string,
    style: Partial<Style>,
    transform: Matrix = [1, 0, 0, 1, 20, 30],
    more: Partial<DrawObject> = {},
  ): DrawObject =>
    ({
      id: name,
      name,
      kind: "rect",
      process: null,
      transform,
      style: { fill: null, stroke: null, strokeWidth: 0, ...style },
      width: 30,
      height: 20,
      cornerRadius: 0,
      ...more,
    }) as DrawObject;
  const photo = (name: string, more: Partial<DrawObject> = {}): DrawObject =>
    rect(name, {}, [1, 0, 0, 1, 20, 30], {
      kind: "image",
      src: PNG,
      ...more,
    } as never);
  /** The colour of the pixel in the middle of a picture, and the pixels of it. */
  const pixels = (each: Made | undefined) => {
    const read = decodePng(each?.file as Uint8Array);
    assert.ok(read);
    const middle =
      (Math.floor(read.height / 2) * read.width + Math.floor(read.width / 2)) *
      4;
    return { ...read, middle: [...read.rgba.subarray(middle, middle + 4)] };
  };
  const GRADIENT = {
    kind: "linear",
    angle: 0,
    stops: [
      { offset: 0, color: "#ff0000" },
      { offset: 1, color: "#0000ff" },
    ],
  } as const;

  it("has a shape turned, mirrored and made larger where it lies, its holes open, in mm on the canvas of the X1", () => {
    // A frame of 10 × 6 mm with a hole that runs the other way round.
    const frame = rect(
      "Rahmen",
      { fill: "#000000" },
      // Mirrored sideways, turned by 90° and twice as large, its corner at 100, 50.
      [0, -2, -2, 0, 100, 50],
      { kind: "path", d: "M0 0H10V6H0Z M2 1V5H8V1Z" } as never,
    );
    const [one] = made(drawing("x1", "engrave-vector", [frame])).all;
    const display = one?.display as Made["display"];
    // From 88, 30 to 100, 50 on the bed, and the canvas begins 92 and 13 mm before it.
    const [x, y] = [88 + 92, 30 + 13];
    assert.deepEqual(
      [display.x, display.y, display.width, display.height],
      [x, y, 12, 20],
    );
    assert.deepEqual(display.transform, [1, 0, 0, 1, x, y]);
    assert.deepEqual(
      [display.offsetX, display.offsetY, display.graphicX],
      [x, y, x],
    );
    assert.equal(
      display.dPath,
      "M12 20 L12 0 L0 0 L0 20 Z M10 16 L2 16 L2 4 L10 4 Z",
    );
    assert.equal(display.fillRule, "nonzero");
    assert.equal(display.isFill, true);
    assert.equal(one?.process, "FILL_VECTOR_ENGRAVING");
  });

  it("switches off what the machine makes nothing of, rather than leave it to what xTool Studio does with a new object", () => {
    const shape = rect("Form", { fill: "#000000", stroke: "#000000" });
    const states = (machine: keyof typeof SIZES, process: Process) =>
      made(drawing(machine, process, [shape, photo("Foto")])).all.map(
        ({ name, process: type, ignored }) => [name, type, ignored],
      );
    // The X1 prints nothing, and no machine cuts or scores a picture.
    assert.deepEqual(states("x1", "print-and-cut"), [
      ["Form", undefined, true],
      ["Foto", undefined, true],
    ]);
    assert.deepEqual(states("x1", "cut"), [
      ["Form", "VECTOR_CUTTING", false],
      ["Foto", undefined, true],
    ]);
    assert.deepEqual(states("c1", "score"), [
      ["Form", "DQ_PRESS_LINE", false],
      ["Foto", undefined, true],
    ]);
    assert.deepEqual(states("o1", "cut"), [
      ["Form", undefined, true],
      ["Foto", undefined, true],
    ]);
    assert.deepEqual(states("x1", "none"), [
      ["Form", undefined, true],
      ["Foto", undefined, true],
    ]);
  });

  it("engraves the shapes of a layer in raster as a picture, each colour as dark as it is drawn, by the values of the layer", () => {
    const { all, skipped } = made(
      drawing(
        "x1",
        "engrave-raster",
        [
          rect("Tag", { fill: "#cccccc" }),
          rect("Nacht", { fill: "#404040" }, [1, 0, 0, 1, 30, 35]),
          photo("Foto"),
          rect("Verlauf", { fill: "#ff0000", gradient: GRADIENT }),
          rect("Gelocht", { fill: "#000000" }, [0, 1, -1, 0, 200, 100], {
            process: "engrave-vector",
          }),
          rect("Wort", { fill: "#000000" }, undefined, {
            kind: "text",
            text: "Probe",
            fontFamily: "Inter",
            fontSize: 5,
          } as never),
        ],
        { laser: { power: 40, speed: 300, passes: 2, lines: 120 } },
      ),
    );
    assert.deepEqual(
      all.map(({ name, type, process }) => [name, type, process]),
      [
        // The two that overlap are one picture; the photo lies between them and the next.
        ["Tag +1", "BITMAP", "BITMAP_ENGRAVING"],
        ["Foto", "BITMAP", "BITMAP_ENGRAVING"],
        ["Verlauf", "BITMAP", "BITMAP_ENGRAVING"],
        ["Gelocht", "PATH", "FILL_VECTOR_ENGRAVING"],
      ],
    );
    assert.deepEqual(skipped, ["Wort"]);
    const [both, , shaded] = all;
    assert.deepEqual(both?.values, {
      power: 40,
      speed: 300,
      repeat: 2,
      processHead: "LASER",
      bitmapMode: "Jarvis",
      laser: "55@co2",
      density: 120,
    });
    // From 20, 30 to 60, 55 on the bed.
    const { display } = both as Made;
    assert.deepEqual(
      [display.x, display.y, display.width, display.height],
      [20 + 92, 30 + 13, 40, 25],
    );
    assert.deepEqual(pixels(both).middle, [0x40, 0x40, 0x40, 255]);
    const { rgba, width } = pixels(both);
    assert.deepEqual([...rgba.subarray(0, 4)], [0xcc, 0xcc, 0xcc, 255]);
    // Clear where neither lies.
    assert.equal(rgba[(width - 1) * 4 + 3], 0);
    const [red, , blue] = pixels(shaded).middle as [number, number, number];
    assert.ok(Math.abs(red - 128) < 4 && Math.abs(blue - 128) < 4);
  });

  it("fills on every machine what it prints, a print in raster and one that is cut too", () => {
    const form = rect("Form", { fill: "#ff0000" });
    for (const [machine, type] of [
      ["c1", "INK_PRINT"],
      ["o1", "VECTOR_PRINT"],
    ] as const) {
      for (const process of [
        "engrave-vector",
        "engrave-raster",
        "print-and-cut",
      ] as const) {
        const [one, ...more] = made(drawing(machine, process, [form])).all;
        assert.deepEqual(more, []);
        assert.equal(one?.type, "PATH");
        assert.equal(one?.process, type, `${machine} ${process}`);
        assert.equal(one?.display.isFill, true, `${machine} ${process}`);
        assert.deepEqual(one?.display.fill, {
          ...one?.display.fill,
          visible: true,
          color: 0xff0000,
        });
      }
    }
  });

  it("prints a line in its own colour over the fill, as wide as it is drawn, and none where there is none", () => {
    const twice: Matrix = [2, 0, 0, 2, 20, 30];
    const prints = (style: Partial<Style>, machine: "c1" | "o1" = "o1") =>
      made(
        drawing(machine, "print-and-cut", [rect("Form", style, twice)]),
      ).all.map(({ process, display }) => [
        process,
        display.isFill,
        display.isFill ? display.fill.color : display.stroke.color,
        display.stroke.width,
      ]);
    const both = { fill: "#ff0000", stroke: "#00ff00", strokeWidth: 0.5 };
    assert.deepEqual(prints(both), [
      ["VECTOR_PRINT", true, 0xff0000, 0],
      ["VECTOR_PRINT", false, 0x00ff00, 1],
    ]);
    assert.deepEqual(prints(both, "c1"), [
      ["INK_PRINT", true, 0xff0000, 0],
      ["INK_PRINT", false, 0x00ff00, 1],
    ]);
    // In one colour one object does, and a line of no width is none.
    assert.deepEqual(prints({ ...both, stroke: "#ff0000" }), [
      ["VECTOR_PRINT", true, 0xff0000, 1],
    ]);
    assert.deepEqual(prints({ ...both, strokeWidth: 0 }), [
      ["VECTOR_PRINT", true, 0xff0000, 0],
    ]);
    assert.deepEqual(prints({ ...both, stroke: null }), [
      ["VECTOR_PRINT", true, 0xff0000, 0],
    ]);
    assert.deepEqual(prints({ ...both, fill: null }), [
      ["VECTOR_PRINT", false, 0x00ff00, 1],
    ]);
    // A laser engraves the area once, whatever the colours are.
    assert.deepEqual(
      made(drawing("x1", "engrave-vector", [rect("Form", both)])).all.map(
        ({ process, display }) => [process, display.isFill],
      ),
      [["FILL_VECTOR_ENGRAVING", true]],
    );
  });

  it("prints a gradient as a picture of it, and has a laser engrave its shape as an area", () => {
    const form = rect("Form", { gradient: GRADIENT });
    for (const [machine, type] of [
      ["c1", "INK_PRINT"],
      ["o1", "BITMAP_PRINT"],
    ] as const) {
      const [one] = made(drawing(machine, "engrave-vector", [form])).all;
      assert.deepEqual([one?.type, one?.process], ["BITMAP", type]);
      assert.deepEqual([one?.display.width, one?.display.height], [30, 20]);
      const { rgba, width } = pixels(one);
      assert.deepEqual([...rgba.subarray(0, 4)], [255, 0, 0, 255]);
      assert.deepEqual(
        [...rgba.subarray((width - 1) * 4, width * 4)],
        [0, 0, 255, 255],
      );
    }
    const [area] = made(drawing("x1", "engrave-vector", [form])).all;
    assert.deepEqual(
      [area?.type, area?.process, area?.display.isFill],
      ["PATH", "FILL_VECTOR_ENGRAVING", true],
    );
    assert.equal(area?.display.fill.color, 0xff0000);
    // Two that overlap but are printed by different processes stay two pictures.
    const [below, above] = made(
      drawing("o1", "engrave-vector", [
        form,
        { ...form, id: "Zwei", name: "Zwei", process: "print-and-cut" },
      ]),
    ).all;
    assert.deepEqual([below?.name, above?.name], ["Form", "Zwei"]);
  });

  it("turns a picture of shapes with the cup that the X1 holds lying", () => {
    const document = applyAll(
      drawing("x1", "engrave-raster", [rect("Form", { fill: "#000000" })]),
      [
        {
          type: "set-artboard",
          artboard: {
            width: 251.33,
            height: 150,
            machine: "x1-rotary",
            cup: { top: 80, bottom: 80, handle: 0 },
          },
        },
      ],
    ).document;
    const [one] = made(document).all;
    // 30 × 20 mm at 20, 30 on the cup standing: along the cup from its top, after the
    // jaws at 140.5 mm, and round it from its middle to the left.
    assert.deepEqual([one?.display.width, one?.display.height], [20, 30]);
    assert.equal(one?.display.x, 140.5 + 30);
    const round = Math.PI * 80;
    assert.ok(
      Math.abs(
        (one?.display.y as number) - (round / 2 + 251.33 / 2 - 20 - 30),
      ) < 1e-3,
    );
  });
});

describe("xTool Studio", () => {
  it("is found where its installer puts it, on Windows and macOS", () => {
    const env = {
      LOCALAPPDATA: "C:\\Users\\me\\AppData\\Local",
      ProgramFiles: "C:\\Program Files",
    };
    const user =
      "C:\\Users\\me\\AppData\\Local\\Programs\\xTool Studio\\xTool Studio.exe";
    const all = "C:\\Program Files\\xTool Studio\\xTool Studio.exe";
    assert.equal(
      xtoolProgram("win32", env, (file) => file === user),
      user,
    );
    assert.equal(
      xtoolProgram("win32", env, (file) => file === all),
      all,
    );
    assert.equal(
      xtoolProgram("win32", {}, () => true),
      null,
    );
    assert.equal(
      xtoolProgram("darwin", {}, () => true),
      "/Applications/xTool Studio.app",
    );
    assert.equal(
      xtoolProgram("linux", env, () => true),
      null,
    );
  });

  it("opens a file, by itself on Windows and through open on macOS", async () => {
    const launched: [string, readonly string[]][] = [];
    const launch = async (program: string, args: readonly string[]) => {
      launched.push([program, args]);
      return null;
    };
    const env = { LOCALAPPDATA: "C:\\L" };
    assert.equal(
      await openInXtool("C:\\a.xs", "win32", env, () => true, launch),
      null,
    );
    assert.equal(
      await openInXtool("/a.xs", "darwin", {}, () => true, launch),
      null,
    );
    assert.match(
      String(await openInXtool("/a.xs", "linux", {}, () => true, launch)),
      /isn't installed/,
    );
    assert.deepEqual(launched, [
      ["C:\\L\\Programs\\xTool Studio\\xTool Studio.exe", ["C:\\a.xs"]],
      ["open", ["-a", "/Applications/xTool Studio.app", "/a.xs"]],
    ]);
    // A program on its own, which goes on without Promptline.
    assert.equal(await launchDetached(process.execPath, ["-e", ""]), null);
  });

  it("says why where the system doesn't start it, in the language of the window", async () => {
    const folder = tempFolder("promptline-xtool-refused-");
    // By an event for a program that isn't there, as for one that Windows starts only as
    // an administrator; and by an error at once for a name that no program has.
    const missing = path.join(folder, "xTool Studio.exe");
    assert.match(String(await launchDetached(missing, [])), /ENOENT/);
    assert.match(String(await launchDetached("a\0b", [])), /null bytes/);
    const refused = async () => "spawn EACCES";
    const env = { LOCALAPPDATA: "C:\\L" };
    const said = (locale: "de" | "en") =>
      openInXtool(
        "C:\\Box.xs",
        "win32",
        env,
        () => true,
        refused,
        textOf(locale),
      );
    assert.match(
      String(await said("en")),
      /didn't start xTool Studio \(spawn EACCES\).*C:\\Box\.xs/,
    );
    assert.match(
      String(await said("de")),
      /xTool Studio nicht gestartet \(spawn EACCES\).*C:\\Box\.xs/,
    );
    // The project then says so rather than that it opened.
    const asked: string[] = [];
    const project = new Project(
      new History(onX1()),
      {
        save: async () => path.join(folder, "Box.promptline"),
        failed: async (message: string, detail: string) => {
          asked.push(`${message} ${detail}`);
        },
        withoutValues: async () => true,
        warned: async () => {},
      } as never,
      "0.1.0",
      () => {},
      undefined,
      undefined,
      undefined,
      undefined,
      () => said("en"),
    );
    assert.equal(await project.openInXtool(), null);
    assert.equal(asked.length, 1);
    assert.match(String(asked), /couldn't be opened in xTool Studio.*EACCES/);
  });

  it("gives the file of a test to its stand-in, a line each, and starts no xTool Studio", async () => {
    const launched: string[] = [];
    const standIn = path.join(
      tempFolder("promptline-xtool-stand-in-"),
      "opened.txt",
    );
    const env = {
      LOCALAPPDATA: "C:\\L",
      PROMPTLINE_XTOOL_STAND_IN: standIn,
    };
    for (const file of ["C:\\a.xs", "C:\\a (2).xs"]) {
      assert.equal(
        await openInXtool(
          file,
          "win32",
          env,
          () => true,
          async (program) => {
            launched.push(program);
            return null;
          },
        ),
        null,
      );
    }
    assert.deepEqual(launched, []);
    assert.equal(readFileSync(standIn, "utf8"), "C:\\a.xs\nC:\\a (2).xs\n");
  });
});

describe("the button Open in xTool Studio", () => {
  /** Fake dialogs: what they were asked, and where a save goes, a folder of its own each time. */
  const dialogs = (named = "Box") => {
    const asked: string[] = [];
    const folder = tempFolder("promptline-beside-");
    const fake = {
      save: async (suggested: string, why?: string) => {
        asked.push(`save ${suggested} ${why ?? ""}`);
        return path.join(folder, `${named}.promptline`);
      },
      failed: async (message: string, detail?: string) => {
        asked.push(`failed ${message} ${detail ?? ""}`);
      },
      withoutValues: async () => true,
      warned: async (message: string) => {
        asked.push(`warned ${message}`);
      },
    };
    return { fake: fake as never, asked, folder };
  };
  const opening = (history: History, fake: never, opened: string[]) =>
    new Project(
      history,
      fake,
      "0.1.0",
      () => {},
      undefined,
      undefined,
      undefined,
      undefined,
      (file) => {
        opened.push(file);
        return null;
      },
    );

  it("saves a project without a file first, writes the file beside it and opens it, saying what it left out", async () => {
    const { fake, asked, folder } = dialogs();
    const opened: string[] = [];
    const project = opening(new History(onX1()), fake, opened);
    assert.equal(await project.run("open-in-xtool"), true);
    assert.deepEqual(opened, [path.join(folder, "Box.xs")]);
    assert.ok(existsSync(path.join(folder, "Box.promptline")));
    assert.ok(unpack(readFileSync(opened[0] as string))["project.json"]);
    assert.deepEqual(asked, [
      "save Untitled.promptline Save the project first: the file for xTool Studio goes beside it",
      "warned xTool Studio got all but 2 objects.",
    ]);
    // Saved, it asks no more; the same design opens its file again, of which it said
    // what it lacks already.
    assert.deepEqual(await project.openInXtool(), { tab: "Box" });
    assert.equal(asked.length, 2);
    assert.deepEqual(opened, [
      path.join(folder, "Box.xs"),
      path.join(folder, "Box.xs"),
    ]);
  });

  it("adds the alignment marks to a print of the O1 that is cut after it, once, and says so", async () => {
    const { fake, folder } = dialogs("Sticker");
    Object.assign(fake as object, { folder: async () => folder });
    const opened: string[] = [];
    const history = new History(stickerDocument());
    const project = opening(history, fake, opened);
    assert.deepEqual(await project.openInXtool(), {
      tab: "Sticker",
      marks: { result: "placed", again: false },
    });
    assert.equal(history.steps.at(-1)?.label, "Place the alignment marks");
    assert.equal(markGroups(history.document).length, 1);
    // Where they belong already, they stay; a part alone gets none.
    assert.deepEqual(await project.openInXtool(), { tab: "Sticker" });
    assert.deepEqual(await project.openInXtool(undefined, ["contour"]), {
      tab: "Sticker – Contour",
    });
    // The design moved: they go and new ones take their place.
    const move = (x: number, y: number) =>
      history.commit({
        label: "Move",
        author: { kind: "user" },
        operations: [
          {
            type: "update-object",
            id: "contour",
            patch: { transform: [1, 0, 0, 1, x, y] },
          },
        ],
      });
    move(90, 78);
    assert.deepEqual((await project.openInXtool())?.marks, {
      result: "placed",
      again: true,
    });
    // At the edge of the board: no room.
    move(0, 1);
    assert.deepEqual((await project.openInXtool())?.marks, {
      result: "no-room",
      by: 10,
    });
    // The files of every plate say the same.
    await project.saveXtool();
    assert.deepEqual(project.savedMarks, [{ result: "no-room", by: 10 }]);
    move(98, 78);
    await project.saveXtool();
    assert.deepEqual(project.savedMarks, [{ result: "placed", again: true }]);
    // The X1's plate gets none.
    const x1 = new History(
      applyAll(stickerDocument(), [
        {
          type: "set-artboard",
          artboard: { width: 615, height: 320, machine: "x1" },
        },
      ]).document,
    );
    assert.equal(
      (await opening(x1, dialogs("Cut").fake, []).openInXtool())?.marks,
      undefined,
    );
  });

  it("opens no file where the user doesn't save the project", async () => {
    const { fake, asked } = dialogs();
    Object.assign(fake as object, { save: async () => null });
    const opened: string[] = [];
    const project = opening(new History(onX1()), fake, opened);
    assert.equal(await project.openInXtool(), null);
    assert.deepEqual(opened, []);
    assert.deepEqual(asked, []);
  });

  it("opens a new state in a new file, as xTool Studio only shows the tab of a file that it has open, and keeps the files before", async () => {
    const { fake, folder } = dialogs();
    const opened: string[] = [];
    const history = new History(welcomeDocument());
    const project = opening(history, fake, opened);
    const file = (tab: string) => path.join(folder, `${tab}.xs`);
    const nudge = () =>
      history.commit({
        label: "Move",
        author: { kind: "user" },
        operations: movedBy(
          history.document,
          [Object.keys(history.document.objects)[0] as string],
          1,
          0,
        ),
      });
    assert.deepEqual(await project.openInXtool(), { tab: "Box" });
    // The same design opens its file again, whose tab xTool Studio brings to the front.
    assert.deepEqual(await project.openInXtool(), { tab: "Box" });
    assert.deepEqual(opened, [file("Box"), file("Box")]);
    // xTool Studio saved the file: the same design opens it again, as it was left,
    // rather than a copy each time.
    writeFileSync(file("Box"), "changed in xTool Studio");
    assert.deepEqual(await project.openInXtool(), { tab: "Box" });
    assert.equal(opened.at(-1), file("Box"));
    // A changed design goes into a new file, which xTool Studio opens in a new tab
    // beside the tab of the state before; the file of that tab stays as it is.
    nudge();
    assert.deepEqual(await project.openInXtool(), {
      tab: "Box (2)",
      earlier: "Box",
    });
    assert.equal(opened.at(-1), file("Box (2)"));
    assert.equal(readFileSync(file("Box"), "utf8"), "changed in xTool Studio");
    const second = readFileSync(file("Box (2)"));
    // Changed again, the next number: never in the place of a file that a tab may show.
    nudge();
    assert.deepEqual(await project.openInXtool(), {
      tab: "Box (3)",
      earlier: "Box (2)",
    });
    assert.deepEqual(readFileSync(file("Box (2)")), second);
    // Back to the state before: its file and its tab again, and the next new state
    // names that tab as the one before.
    history.undo();
    assert.deepEqual(await project.openInXtool(), { tab: "Box (2)" });
    history.redo();
    assert.deepEqual(await project.openInXtool(), { tab: "Box (3)" });
    history.undo();
    assert.deepEqual(await project.openInXtool(), { tab: "Box (2)" });
    // A file that is gone: its design goes into a new file, never into its path, which
    // a tab of xTool Studio may still show.
    rmSync(file("Box (2)"));
    assert.deepEqual(await project.openInXtool(), {
      tab: "Box (4)",
      earlier: "Box (2)",
    });
    assert.ok(!existsSync(file("Box (2)")));
    // The list of the files, kept for the next start, knows the design of each: a new
    // project of the same file opens the file of its design again.
    const restarted = opening(history, fake, opened);
    restarted.written = project.written;
    await restarted.saveAs();
    assert.deepEqual(await restarted.openInXtool(), { tab: "Box (4)" });
    // Objects alone go into a file named after the first, and how many more.
    const [first, beside] = Object.keys(history.document.objects) as [
      string,
      string,
    ];
    const name = (id: string) => history.document.objects[id]?.name;
    assert.deepEqual(await project.openInXtool(undefined, [first]), {
      tab: `Box – ${name(first)}`,
    });
    assert.deepEqual(await project.openInXtool(undefined, [first, beside]), {
      tab: `Box – ${name(first)} +1`,
    });
    // A file that Promptline didn't write, such as one there before, stays too.
    const other = dialogs("Other");
    writeFileSync(path.join(other.folder, "Other.xs"), "the user's");
    const theirs: string[] = [];
    const third = opening(new History(welcomeDocument()), other.fake, theirs);
    assert.deepEqual(await third.openInXtool(), { tab: "Other (2)" });
    assert.deepEqual(theirs, [path.join(other.folder, "Other (2).xs")]);
    assert.equal(
      readFileSync(path.join(other.folder, "Other.xs"), "utf8"),
      "the user's",
    );
  });

  it("opens a new file for the same design once the settings run it on another module of the X1", async () => {
    const { fake } = dialogs();
    const opened: string[] = [];
    const project = opening(new History(onX1()), fake, opened);
    const cutting = () => {
      const { profiles } = unpack(readFileSync(opened.at(-1) as string))[
        "profiles.json"
      ] as {
        profiles: Record<
          string,
          { processingType: string; values: { laser: string } }
        >;
      };
      return Object.values(profiles).find(
        ({ processingType }) => processingType === "VECTOR_CUTTING",
      )?.values.laser;
    };
    project.modules = () => DEFAULT_MODULES;
    assert.deepEqual(await project.openInXtool(), { tab: "Box" });
    assert.equal(cutting(), "55@co2");
    // The drawing stays as it is: only the settings change.
    project.modules = () => ({ ...DEFAULT_MODULES, cut: "20@blue" });
    assert.deepEqual(await project.openInXtool(), {
      tab: "Box (2)",
      earlier: "Box",
    });
    assert.equal(cutting(), "20@blue");
    project.modules = () => DEFAULT_MODULES;
    assert.deepEqual(await project.openInXtool(), { tab: "Box" });
  });

  it("opens each new state of a plate in a new tab on every machine, a front and a back too", async () => {
    const { fake, folder } = dialogs();
    const start = welcomeDocument();
    const [front, back, print, cutter] = Object.keys(start.objects) as [
      string,
      string,
      string,
      string,
    ];
    // The X1 engraves both sides of the first plate; the O1 prints the third, the C1
    // cuts the fourth.
    const plated = applyAll(start, [
      {
        type: "set-plates",
        plates: 4,
        machines: ["", "", "o1", "c1"],
        backs: [{ plate: 1, flip: "sideways", align: "frame" }],
      },
    ]).document;
    const drawing = applyAll(plated, [
      ...[back, print, cutter].flatMap((id, at) =>
        movedBy(
          plated,
          [id],
          plateLeft(plated, at + 1),
          plateTop(plated, at + 1),
        ),
      ),
    ]).document;
    const history = new History(drawing);
    const opened: string[] = [];
    const project = opening(history, fake, opened);
    for (const [at, id] of [front, back, print, cutter].entries()) {
      const first = await project.openInXtool(at);
      assert.ok(
        first && !first.earlier,
        `plate ${at + 1} opened ${JSON.stringify(first)}`,
      );
      history.commit({
        label: "Move",
        author: { kind: "user" },
        operations: movedBy(history.document, [id], 0, 1),
      });
      assert.deepEqual(await project.openInXtool(at), {
        tab: `${first.tab} (2)`,
        earlier: first.tab,
      });
      assert.ok(existsSync(path.join(folder, `${first.tab}.xs`)));
    }
    assert.equal(new Set(opened).size, 8);
  });

  it("opens a plate of a drawing of several alone, and saves a file for each that holds something", async () => {
    const { fake, folder } = dialogs();
    let into: string | null = tempFolder("promptline-each-");
    Object.assign(fake as object, { folder: async () => into });
    const start = welcomeDocument();
    const moved = Object.keys(start.objects)[0] as string;
    // Three plates, the second holding one object of the welcome and the third none.
    const drawing = applyAll(start, [
      { type: "set-plates", plates: 3 },
      ...movedBy(start, [moved], plateLeft(start, 1), 0),
    ]).document;
    const opened: string[] = [];
    const project = opening(new History(drawing), fake, opened);
    assert.equal(project.plate, 0);
    assert.deepEqual(await project.openInXtool(1), {
      tab: "Box – plate 2 of 3",
    });
    assert.equal(project.plate, 1);
    assert.equal(opened[0], path.join(folder, "Box – plate 2 of 3.xs"));
    // The menu opens the plate that the window shows.
    assert.equal(await project.run("open-in-xtool"), true);
    assert.equal(opened[1], opened[0]);
    // A plate past the last is the last; one that is no plate, the first.
    project.plate = 7;
    assert.equal(project.plate, 2);
    project.plate = 1.5;
    assert.equal(project.plate, 0);
    project.plate = -1;
    assert.equal(project.plate, 0);
    // The files: one for each plate that holds something, the empty third left out.
    const files = await project.saveXtool();
    assert.deepEqual(
      files?.map((file) => path.basename(file)),
      ["Box – plate 1 of 2.xs", "Box – plate 2 of 2.xs"],
    );
    assert.equal(await project.run("save-xtool"), true);
    // A drawing with nothing on it is one file all the same; a cancelled folder, none.
    const empty = new Project(
      new History(createDocument()),
      fake,
      "0.1.0",
      () => {},
    );
    assert.deepEqual(
      (await empty.saveXtool())?.map((file) => path.basename(file)),
      ["Untitled.xs"],
    );
    into = null;
    assert.equal(await project.run("save-xtool"), false);
  });

  it("engraves on a layer that cuts with the values of the material for that, on the X1 and for its diode", async () => {
    const { fake } = dialogs();
    const opened: string[] = [];
    const start = onX1();
    const layer = start.layers.find((each) => each.id === "engrave");
    assert.ok(layer);
    const history = new History(
      applyAll(start, [
        { type: "set-material", material: { id: "plywood-3", name: "Birch" } },
        {
          type: "update-layer",
          id: layer.id,
          patch: {
            process: "cut",
            laser: { power: 60, speed: 12, passes: 1 },
          },
        },
        { type: "update-object", id: "star", patch: { process: "score" } },
      ]).document,
    );
    const project = opening(history, fake, opened);
    /** The power and the speed of each object that the newest file has for xTool Studio. */
    const values = async () => {
      await project.openInXtool();
      const file = unpack(readFileSync(opened.at(-1) as string));
      return JSON.stringify(file);
    };
    const material = MATERIALS.find((each) => each.id === "plywood-3");
    assert.ok(material);
    const { score } = material.laser;
    assert.match(
      await values(),
      new RegExp(`"power":${score?.power},"speed":${score?.speed}`),
    );
    // Values that the user changed in the library make another job, and a new file.
    const own = { ...score, power: 17, speed: 111, passes: 1 };
    project.library = () => [
      { ...material, laser: { ...material.laser, score: own } },
    ];
    assert.match(await values(), /"power":17,"speed":111/);
    assert.equal(new Set(opened).size, 2);
  });

  it("names the files of the plates after the names of the plates", async () => {
    const { fake, folder } = dialogs();
    const into = tempFolder("promptline-named-");
    Object.assign(fake as object, { folder: async () => into });
    const start = welcomeDocument();
    const moved = Object.keys(start.objects)[0] as string;
    const drawing = applyAll(start, [
      { type: "set-plates", plates: 3, names: ["", "Oak/Ash", "Spare"] },
      ...movedBy(start, [moved], plateLeft(start, 1), 0),
    ]).document;
    const opened: string[] = [];
    const project = opening(new History(drawing), fake, opened);
    assert.deepEqual(await project.openInXtool(1), {
      tab: "Box – plate 2 of 3 – Oak_Ash",
    });
    assert.equal(
      opened[0],
      path.join(folder, "Box – plate 2 of 3 – Oak_Ash.xs"),
    );
    // The third plate is empty, so no file; the first has no name.
    const files = await project.saveXtool();
    assert.deepEqual(
      files?.map((file) => path.basename(file)),
      ["Box – plate 1 of 2.xs", "Box – plate 2 of 2 – Oak_Ash.xs"],
    );
  });

  it("saves the plates of an order, saying what they left out", async () => {
    const { fake, asked } = dialogs();
    const into = tempFolder("promptline-left-");
    Object.assign(fake as object, { folder: async () => into });
    const project = new Project(new History(onX1()), fake, "0.1.0", () => {});
    const files = await project.savePlates([onX1()]);
    assert.equal(files?.length, 1);
    assert.deepEqual(asked, ["warned xTool Studio got all but 2 objects."]);
  });

  it("says why where xTool Studio is missing, the file can't be written, or the kerf fails", async () => {
    const plain = () => new History(welcomeDocument());
    const missing = dialogs();
    assert.equal(
      await new Project(plain(), missing.fake, "0.1.0", () => {}).openInXtool(),
      null,
    );
    assert.match(
      missing.asked[1] as string,
      /^failed The drawing couldn't be opened in xTool Studio\. xTool Studio isn't available here\./,
    );
    // The folder of the project gone since it was saved.
    const unwritable = dialogs();
    const gone = opening(plain(), unwritable.fake, []);
    assert.ok(await gone.saveAs());
    rmSync(unwritable.folder, { recursive: true });
    assert.equal(await gone.openInXtool(), null);
    assert.match(unwritable.asked[1] as string, /^failed The drawing couldn't/);
    // A layer with a kerf, which the window makes up for, or can't.
    const kerfed = () =>
      new History(
        applyAll(welcomeDocument(), [
          { type: "update-layer", id: "layer-1", patch: { kerf: 0.2 } },
        ]).document,
      );
    const noWindow = dialogs();
    assert.equal(
      await new Project(
        kerfed(),
        noWindow.fake,
        "0.1.0",
        () => {},
        undefined,
        undefined,
        undefined,
        async () => ({ unavailable: "no window" }),
        () => null,
      ).openInXtool(),
      null,
    );
    assert.deepEqual(noWindow.asked.slice(1), [
      "failed The drawing couldn't be opened in xTool Studio. no window",
    ]);
    const window = dialogs();
    assert.deepEqual(
      await new Project(
        kerfed(),
        window.fake,
        "0.1.0",
        () => {},
        undefined,
        undefined,
        undefined,
        async (document) => document,
        () => null,
      ).openInXtool(),
      { tab: "Box" },
    );
  });
});
