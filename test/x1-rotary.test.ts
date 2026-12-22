import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strToU8, unzipSync, zipSync } from "fflate";
import { boxOf, checkDocument } from "../src/shared/document/check.ts";
import { cupArtboard, X1_ROTARY } from "../src/shared/document/cup.ts";
import {
  DEFAULT_MODULES,
  type LaserModule,
} from "../src/shared/document/materials.ts";
import {
  type Artboard,
  type Cup,
  createDocument,
  type Document,
  type Process,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  modulesOn,
  onRollers,
  readRotary,
} from "../src/shared/document/x1-rotary.ts";
import { documentXs, xsMachineFrom } from "../src/shared/document/xs.ts";
import { readXs } from "../src/shared/document/xs-import.ts";

/** A picture of one pixel as PNG. */
const PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";

const MUG: Cup = { top: 80, bottom: 80, handle: 0 };

/** The artboard round a cup on the X1, the design 100 mm long along it. */
const round = (cup: Partial<Cup> = {}, length = 100): Artboard =>
  cupArtboard({ ...MUG, ...cup }, length, X1_ROTARY);

/** A layer of each process with a rectangle of 20 × 10 mm at 5, 6 on it, and what else changes on the layers. */
function drawing(
  artboard: Artboard,
  layers: readonly {
    process: Process;
    module?: LaserModule;
    visible?: boolean;
    empty?: true;
  }[] = [
    { process: "engrave-vector" },
    { process: "score" },
    { process: "cut" },
  ],
): Document {
  return applyAll(createDocument(artboard), [
    ...layers.flatMap(({ empty, visible = true, ...each }, at): Operation[] => [
      {
        type: "add-layer",
        layer: {
          id: `l${at}`,
          name: `L${at}`,
          visible,
          locked: false,
          objects: [],
          ...each,
        },
        index: at + 1,
      },
      ...(empty
        ? []
        : [
            {
              type: "add-object" as const,
              layer: `l${at}`,
              index: 0,
              object: {
                id: `o${at}`,
                kind: "rect" as const,
                name: each.process,
                transform: [1, 0, 0, 1, 5, 6] as const,
                style: { fill: "#000000", stroke: null, strokeWidth: 0 },
                process: null,
                width: 20,
                height: 10,
                cornerRadius: 0,
              },
            },
          ]),
    ]),
  ]).document;
}

/** The project of xTool Studio of a document: its device's mode with its data, its displays and its profiles. */
function exported(document: Document, modules = DEFAULT_MODULES) {
  let count = 0;
  const { bytes } = documentXs(
    document,
    "Mug",
    1000,
    () => `id-${++count}`,
    modules,
  );
  const files = Object.fromEntries(
    Object.entries(unzipSync(bytes))
      .filter(([name]) => name.endsWith(".json"))
      .map(([name, value]) => [
        name,
        JSON.parse(new TextDecoder().decode(value)),
      ]),
  );
  const project = files["project.json"];
  const device = files[`devices/device-${project.activeDeviceId}.json`];
  const canvas = device.processing[project.activeCanvasId];
  const mode = canvas.modes[canvas.activeMode];
  const displays: {
    id: string;
    name: string;
    x: number;
    y: number;
    width: number;
    height: number;
    angle: number;
    dPath?: string;
    customData: { processingType?: string };
  }[] = files[`canvases/${project.activeCanvasId}/displays-0.json`].displays;
  return {
    bytes,
    device,
    modes: Object.keys(canvas.modes),
    mode: canvas.activeMode as string,
    bound: mode.bindings.map((each: { mode: string }) => each.mode),
    data: mode.data as Record<string, unknown>,
    ignored: displays
      .filter((each) => mode.ignoredDisplayIds.includes(each.id))
      .map((each) => each.name),
    displays,
    profiles: Object.values(files["profiles.json"].profiles) as {
      processingType: string;
      values: Record<string, unknown>;
    }[],
  };
}

const near = (actual: number | undefined, expected: number) =>
  assert.ok(
    Math.abs((actual as number) - expected) < 0.01,
    `${actual} is not ${expected}`,
  );

describe("a cup on the rotary attachment of the X1", () => {
  it("goes to xTool Studio in its mode of the chuck, with how round it is, for the RA3 to measure", () => {
    const made = exported(drawing(round()));
    assert.deepEqual(
      [made.device.deviceCode, made.device.extId, made.device.extName],
      ["JS001", "X1", "X1"],
    );
    assert.deepEqual(made.device.power, [55, 20, 30, 5, 60]);
    // The mode of a project of xTool Studio 1.11 names the chuck itself.
    assert.equal(made.mode, "LASER_CYLINDER_CATCH");
    assert.deepEqual(made.modes, ["LASER_CYLINDER_CATCH"]);
    assert.deepEqual(new Set(made.bound), new Set(["LASER_CYLINDER_CATCH"]));
    assert.deepEqual(made.data, {
      rotaryAttachmentModel: "ra3",
      rotaryAttachmentGripMode: "external",
      diameter: 80,
      perimeter: 251.3,
    });
    assert.deepEqual(exported(drawing(round({ grip: "inside" }))).data, {
      rotaryAttachmentModel: "ra3",
      rotaryAttachmentGripMode: "internal",
      diameter: 80,
      perimeter: 251.3,
    });
    // On the rollers, a mode of its own, and no jaws.
    const rolled = exported(drawing(round({ grip: "rollers", bottom: 60 })));
    assert.equal(rolled.mode, "LASER_CYLINDER_ROLLER");
    assert.deepEqual(rolled.data, {
      rotaryAttachmentModel: "ra3",
      diameter: 80,
      perimeter: 251.3,
    });
  });

  it("engraves and scores there, and leaves a cut out of the job, which xTool Studio doesn't offer round a cup", () => {
    const made = exported(drawing(round()));
    assert.deepEqual(
      made.displays.map((each) => [
        each.name,
        each.customData.processingType ?? "none",
      ]),
      [
        ["engrave-vector", "FILL_VECTOR_ENGRAVING"],
        ["score", "VECTOR_ENGRAVING"],
        ["cut", "none"],
      ],
    );
    assert.deepEqual(made.ignored, ["cut"]);
    // On the module of the settings, the CO2 unless told.
    assert.deepEqual(
      made.profiles.map((each) => each.values.laser),
      ["55@co2", "55@co2"],
    );
  });

  it("turns the design as the X1 holds the cup, its top at the motor, and keeps the sides that meet below", () => {
    // 251.33 mm round, the rectangle from 5 to 25 mm round it and 6 to 16 mm along it:
    // from the left edge of the canvas 125.5 mm to the attachment's jaws and 15 mm of jaws,
    // and round the cup against the way of the artboard.
    const [frame] = exported(drawing(round())).displays;
    near(frame?.x, 140.5 + 6);
    near(frame?.y, 251.33 - 25);
    near(frame?.width, 10);
    near(frame?.height, 20);
    // Its bottom at the motor, the design lies the other way: its end first.
    const [turned] = exported(drawing(round({ motorEnd: "bottom" }))).displays;
    near(turned?.x, 140.5 + 100 - 16);
    near(turned?.y, 5);
    // Where no jaws reach over it, the design begins at the end of the attachment.
    for (const grip of ["inside", "rollers"] as const) {
      near(exported(drawing(round({ grip }))).displays[0]?.x, 125.5 + 6);
    }
    // A handle takes its part on both sides of the way round, the design between them.
    const [mug] = exported(drawing(round({ handle: 90 }))).displays;
    near(mug?.y, 251.33 / 2 + 188.5 / 2 - 25);
  });

  it("turns a picture with the design, as xTool Studio places one by its angle", () => {
    const pictured = applyAll(drawing(round(), []), [
      {
        type: "update-layer",
        id: "layer-1",
        patch: { process: "engrave-raster" },
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "photo",
          kind: "image",
          name: "Photo",
          transform: [1, 0, 0, 1, 5, 6],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 20,
          height: 10,
          src: PIXEL,
        },
      },
    ]).document;
    const made = exported(pictured);
    const [photo] = made.displays;
    assert.equal(photo?.customData.processingType, "BITMAP_ENGRAVING");
    // Its corner at the top left lies at the bottom left, its width going up from there.
    assert.equal(photo?.angle, -90);
    near(photo?.x, 146.5);
    near(photo?.y, 251.33 - 5);
    // And comes back upright where it was.
    const [back] = Object.values(readXs(made.bytes).document.objects);
    const box = boxOf(back as NonNullable<typeof back>);
    near(box?.x, 5);
    near(box?.y, 6);
    near(box?.width, 20);
  });

  it("has xTool Studio's image correction widen areas and pictures of a cup that tapers in the chuck, no lines", () => {
    const corrected = (cup: Partial<Cup>) =>
      Object.fromEntries(
        exported(drawing(round(cup))).profiles.map((each) => [
          each.processingType,
          each.values.imageCorrection,
        ]),
      );
    assert.deepEqual(corrected({ bottom: 60 }), {
      FILL_VECTOR_ENGRAVING: true,
      VECTOR_ENGRAVING: undefined,
    });
    assert.deepEqual(corrected({}), {
      FILL_VECTOR_ENGRAVING: undefined,
      VECTOR_ENGRAVING: undefined,
    });
    assert.deepEqual(corrected({ bottom: 60, grip: "rollers" }), {
      FILL_VECTOR_ENGRAVING: undefined,
      VECTOR_ENGRAVING: undefined,
    });
  });

  it("runs on the rollers by the diode where a layer names no module, as the CO2 doesn't work there", () => {
    assert.equal(onRollers(round({ grip: "rollers" })), true);
    assert.equal(onRollers(round()), false);
    assert.equal(onRollers({ width: 615, height: 320, machine: "x1" }), false);
    const settings = {
      cut: "55@co2",
      score: "5@uv",
      engrave: "55@co2",
    } as const;
    assert.deepEqual(modulesOn(round({ grip: "rollers" }), settings), {
      cut: "20@blue",
      score: "5@uv",
      engrave: "20@blue",
    });
    assert.equal(modulesOn(round(), settings), settings);
    assert.equal(modulesOn(undefined, settings), settings);
    const made = exported(
      drawing(round({ grip: "rollers" }), [
        { process: "engrave-vector" },
        // One that names the CO2 keeps it, which the check and xTool Studio say.
        { process: "engrave-vector", module: "55@co2" },
      ]),
    );
    assert.deepEqual(
      made.profiles.map((each) => each.values.laser),
      ["20@blue", "55@co2"],
    );
  });

  it("comes back from a project of xTool Studio as the cup that it measured, upright", () => {
    const { bytes } = exported(
      drawing(round({ grip: "inside" }), [{ process: "engrave-vector" }]),
    );
    const { document } = readXs(bytes);
    assert.deepEqual(document.artboard, {
      width: 251.33,
      height: 150,
      machine: X1_ROTARY,
      cup: {
        top: 80,
        bottom: 80,
        handle: 0,
        grip: "inside",
        motorEnd: "top",
      },
    });
    const box = boxOf(
      Object.values(document.objects)[0] as Parameters<typeof boxOf>[0],
    );
    near(box?.x, 5);
    near(box?.y, 6);
    near(box?.width, 20);
    near(box?.height, 10);
    // A design longer than the machine starts with takes the length that it reaches.
    const long = applyAll(
      drawing(round({}, 190), [{ process: "engrave-vector" }]),
      [
        {
          type: "update-object",
          id: "o0",
          patch: { transform: [1, 0, 0, 1, 5, 170.5] },
        },
      ],
    ).document;
    assert.equal(readXs(exported(long).bytes).document.artboard.height, 181);
  });

  it("reads the cup of every mode of xTool Studio round one, and starts with a mug where it was never measured", () => {
    const across = (
      mode: string,
      data: Record<string, unknown>,
    ): [number, string] | null => {
      const cup = readRotary(mode, data);
      return cup ? [cup.top, cup.grip as string] : null;
    };
    assert.deepEqual(across("LASER_CYLINDER_CATCH", { diameter: 73.456 }), [
      73.46,
      "outside",
    ]);
    // By the way round alone, as a user may have typed it.
    assert.deepEqual(across("LASER_CYLINDER_ROLLER", { perimeter: 200 }), [
      63.66,
      "rollers",
    ]);
    // An older project names one mode, and in its data which of the two.
    assert.deepEqual(
      across("LASER_CYLINDER", {
        diameter: 50,
        rotaryAttachmentType: "catch",
      }),
      [50, "outside"],
    );
    assert.deepEqual(across("LASER_CYLINDER", { diameter: 50 }), [
      50,
      "rollers",
    ]);
    for (const data of [{}, { diameter: null }, { diameter: 500 }]) {
      assert.equal(readRotary("LASER_CYLINDER_CATCH", data), null);
    }
    const opened = readXs(
      zipSync({
        "project.json": strToU8(JSON.stringify({ activeCanvasId: "c1" })),
        "canvases/c1.json": strToU8(JSON.stringify({ id: "c1" })),
        "canvases/c1/displays-0.json": strToU8(
          JSON.stringify({
            displays: [
              { id: "a", type: "TEXT", text: "Hi" },
              {
                id: "b",
                type: "PATH",
                transform: [1, 0, 0, 1, 150, 100],
                dPath: "M0 0 L10 0 L10 5 Z",
              },
            ],
          }),
        ),
        "devices/device-JS001-1.json": strToU8(
          JSON.stringify({
            extId: "X1",
            processing: { c1: { activeMode: "LASER_CYLINDER_CATCH" } },
          }),
        ),
      }),
    );
    assert.deepEqual(
      [opened.document.artboard.width, opened.document.artboard.cup?.top],
      [251.33, 80],
    );
    // The flat bed stays the X1's own.
    const x1 = { extId: "X1" };
    assert.equal(xsMachineFrom(x1, "LASER_PLANE", {})?.machine, "x1");
    assert.equal(xsMachineFrom(x1, "LASER_CYLINDER", {})?.machine, X1_ROTARY);
    assert.equal(xsMachineFrom(x1, "RELIEF_PROCESS", {})?.machine, "x1");
  });

  it("is checked for what the attachment holds and what works round it", () => {
    const found = (
      cup: Partial<Cup>,
      layers: Parameters<typeof drawing>[1] = [],
    ) =>
      checkDocument(drawing(round(cup), layers))
        .filter((each) => each.kind.startsWith("rotary-"))
        .map((each) => [each.kind, each.severity, each.size ?? each.ids]);
    assert.deepEqual(found({}), []);
    // The jaws grip the end at the motor, to 130 mm with their extensions; from inside,
    // nobody knows how wide it is there.
    assert.deepEqual(found({ top: 140 }), [["rotary-size", "warning", 140]]);
    assert.deepEqual(found({ top: 140, motorEnd: "bottom" }), []);
    assert.deepEqual(found({ top: 140, grip: "inside" }), []);
    // The rollers carry both ends, and straight cups only.
    assert.deepEqual(found({ bottom: 101, grip: "rollers" }), [
      ["rotary-size", "warning", 101],
      ["rotary-taper", "warning", []],
    ]);
    const rolled = [
      { process: "engrave-vector", module: "55@co2" },
      { process: "score" },
      { process: "cut", module: "55@co2" },
      { process: "score", visible: false },
      { process: "engrave-vector", module: "55@co2", empty: true },
    ] as const;
    assert.deepEqual(found({ grip: "rollers" }, rolled), [
      ["rotary-co2", "error", ["o0"]],
      ["rotary-line", "warning", ["o1"]],
    ]);
    assert.deepEqual(found({}, rolled), []);
    // On a flat bed, nothing of it.
    assert.deepEqual(
      checkDocument(
        drawing({ width: 615, height: 320, machine: "x1" }, [
          { process: "score" },
        ]),
      ),
      [],
    );
    // A cut round a cup is none that the machine offers.
    assert.deepEqual(
      checkDocument(drawing(round(), [{ process: "cut" }])).map((each) => [
        each.kind,
        each.machine,
      ]),
      [["not-offered", "xTool X1 · rotary"]],
    );
  });

  it("holds a design to the surface of the cup, however large the cup is", () => {
    const wide = (artboard: Artboard, width: number) =>
      checkDocument(
        applyAll(drawing(artboard, [{ process: "engrave-vector" }]), [
          { type: "update-object", id: "o0", patch: { width } },
        ]).document,
      ).map((each) => each.kind);
    // A cup of 120 mm is 377 mm round: wider than the mug that the machine starts with.
    assert.deepEqual(wide(round({ top: 120, bottom: 120 }), 365), []);
    assert.deepEqual(wide(round({ top: 120, bottom: 120 }), 380), ["outside"]);
    assert.deepEqual(
      wide(cupArtboard({ top: 120, bottom: 120, handle: 0 }, 170), 365),
      [],
    );
    // As inside a crystal larger than the one that it starts with.
    assert.deepEqual(
      wide({ width: 200, height: 140, machine: "x1-crystal" }, 180),
      [],
    );
  });
});
