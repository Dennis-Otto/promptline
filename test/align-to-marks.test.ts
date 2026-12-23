import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type AlignAsked,
  alignedText,
  alignMarksHandlers,
  alignToMarks,
  cutOffset,
  cutterOf,
  MAX_SPREAD,
  type MarksAligned,
  type MarksAligner,
  marksDeviceOf,
  marksNoteText,
  PHOTO_LABEL,
  SCAN_LABEL,
  selectedMarks,
} from "../src/main/align-to-marks.ts";
import { marksRefusal } from "../src/main/mcp/camera-tools.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  type HeadMove,
  MARK_SCALE,
  MARK_WINDOW,
  type MarkShot,
} from "../src/main/x1/laser.ts";
import {
  laserSheetHtml,
  laserSheetState,
} from "../src/renderer/laser-sheet.ts";
import type { Point, Rgba } from "../src/shared/camera/lens.ts";
import {
  ALIGN_LABEL,
  markGroups,
  marksEdit,
} from "../src/shared/document/align-marks.ts";
import type { BedPhoto } from "../src/shared/document/bed.ts";
import { History } from "../src/shared/document/history.ts";
import {
  type Document,
  type Matrix,
  plateLeft,
  plateTop,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { stepDocument } from "../src/shared/document/step-job.ts";
import {
  cutterEdit,
  type DeviceStep,
  projectSteps,
  type WorkflowEdit,
} from "../src/shared/document/steps.ts";
import type { NestLook } from "../src/shared/nest-look.ts";
import {
  type Frame,
  marksPhoto,
  moved,
  stickerDocument,
  turnedBy,
} from "./marks-scene.ts";

/** The sticker for the O1 with its marks, then on the artboard of a machine that cuts. */
function markedOn(machine: "x1" | "c1" | "o1" = "x1"): Document {
  const sticker = stickerDocument();
  const placed = marksEdit(sticker, 0) as { operations: Operation[] };
  const marked = applyAll(sticker, placed.operations).document;
  const sizes = { x1: [615, 320], c1: [304.8, 304.8], o1: [330, 420] };
  const [width, height] = sizes[machine] as [number, number];
  return applyAll(marked, [
    { type: "set-artboard", artboard: { width, height, machine } },
  ]).document;
}

const DESIGN = markGroups(markedOn())[0]?.centres as readonly Point[];
const TRUTH: Matrix = turnedBy(7, [130, 100], [40, 25]);
const PRINTED = DESIGN.map((point) => moved(TRUTH, point));

/** The overview photo of the X1, 4 px/mm, and the scan of the C1, 8 px/mm. */
const FAR: Frame = { x: 0, y: 0, width: 260, height: 200, scale: 4 };
const SCAN: Frame = { x: 100, y: 70, width: 120, height: 110, scale: 8 };

const photos = new Map<string, Rgba>();
/** A photo of marks as a data URL that the fake codec reads, drawn once. */
function photoOf(
  name: string,
  frame: Frame,
  marks: readonly Point[] = PRINTED,
): BedPhoto {
  const src = `data:image/png;base64,${Buffer.from(name).toString("base64")}`;
  if (!photos.has(src)) {
    photos.set(src, marksPhoto(frame, marks));
  }
  return {
    src,
    x: frame.x,
    y: frame.y,
    width: frame.width,
    height: frame.height,
    taken: "2026-12-15T08:00:00.000Z",
    camera: name.startsWith("scan") ? "scan" : "far",
    thickness: 3,
  };
}

/** A close photo of the X1 around a point of the bed, of marks printed there. */
function closeShot(
  at: Point,
  marks: readonly Point[] = PRINTED,
  smear: Point = [0, 0],
): MarkShot {
  const corner: Point = [at[0] - MARK_WINDOW / 2, at[1] - MARK_WINDOW / 2];
  return {
    at,
    image: marksPhoto(
      {
        x: corner[0],
        y: corner[1],
        width: MARK_WINDOW,
        height: MARK_WINDOW,
        scale: MARK_SCALE,
      },
      marks,
      [205, 170, 120],
      smear,
    ),
    scale: MARK_SCALE,
    corner,
  };
}

interface Scene {
  readonly history: History;
  readonly aligner: MarksAligner;
  readonly looks: (NestLook | null)[];
  readonly asked: string[];
  readonly labels: () => string[];
}

/** An aligner on a document, with a laser and a C1 as fakes. */
function scene(
  document: Document,
  options: {
    readonly laser?: boolean;
    readonly cutter?: boolean;
    readonly photo?: BedPhoto;
    readonly scan?: BedPhoto;
    readonly yes?: boolean;
    readonly near?: (points: readonly Point[]) => (MarkShot | null)[];
    readonly close?: boolean;
    readonly plate?: number;
    readonly window?: boolean;
  } = {},
): Scene {
  const history = new History(document);
  const looks: (NestLook | null)[] = [];
  const asked: string[] = [];
  const {
    laser = true,
    cutter = true,
    yes = true,
    close = true,
    photo = photoOf("far", FAR),
    scan = photoOf("scan", SCAN),
  } = options;
  const near =
    options.near ??
    ((points: readonly Point[]) => points.map((at) => closeShot(at)));
  const aligner: MarksAligner = {
    history,
    commit: (label, operations) =>
      history.commit({ label, author: { kind: "user" }, operations }),
    picture: (src) => photos.get(src) ?? null,
    plate: options.plate ?? 0,
    laser: {
      status: () => ({ paired: laser }),
      capture: async (camera, thickness, height) => {
        asked.push(`capture ${camera} ${thickness} ${height ?? "-"}`);
        return { photo, zone: [], pieces: [] };
      },
      ...(close
        ? {
            captureMarks: async (points, thickness, ask, progress) => {
              const allowed = await ask({
                kind: "marks",
                stops: points.length,
                seconds: 20,
              });
              asked.push(`marks ${points.length} ${thickness} ${allowed}`);
              if (!allowed) {
                return { result: "declined" as const };
              }
              progress?.(1, points.length);
              return { result: "taken" as const, shots: near(points) };
            },
          }
        : {}),
    },
    cutter: {
      status: () => ({ paired: cutter }),
      lastScan: async () => ({ photo: scan, zone: [], pieces: [] }),
    },
    confirm: async () => yes,
    look: (look) => looks.push(look),
    ...(options.window ? { window: true } : {}),
  };
  return {
    history,
    aligner,
    looks,
    asked,
    labels: () => history.steps.map((step) => step.label),
  };
}

const ASKED: AlignAsked = { thickness: 3 };

/** How far the contour lies from where the print puts it, in mm. */
function contourOff(document: Document, truth: Matrix = TRUTH): number {
  const [, , , , e, f] = (document.objects.contour as { transform: Matrix })
    .transform;
  const [x, y] = moved(truth, [98, 78]);
  return Math.hypot(e - x, f - y);
}

describe("aligning to marks", () => {
  it("lays the cut onto the print on the X1: a new overview photo, then the close camera once the user lets the head move", async () => {
    const { aligner, history, looks, asked, labels } = scene(markedOn(), {
      window: true,
    });
    const aligned = await alignToMarks(aligner, ASKED);
    assert.equal(aligned.result, "aligned");
    assert.ok(aligned.result === "aligned");
    assert.equal(aligned.device, "x1");
    assert.equal(aligned.precision, "near");
    assert.equal(aligned.fetched, true);
    assert.equal(aligned.declined, false);
    assert.equal(aligned.moved, 8);
    assert.ok(Math.abs(aligned.angle - 7) < 0.05);
    assert.ok(aligned.error < 0.1);
    assert.ok(Math.abs(aligned.scale - 1) < 0.002);
    assert.ok(contourOff(history.document) < 0.05);
    assert.deepEqual(labels(), [PHOTO_LABEL, ALIGN_LABEL]);
    assert.deepEqual(asked, ["capture far 3 -", "marks 3 3 true"]);
    // The canvas showed the photo, the search with the marks found ringed, the close
    // camera, and nothing after.
    const stages = looks.map((look) =>
      look?.kind === "marks" ? `${look.stage} ${look.done}/${look.of}` : null,
    );
    assert.deepEqual(stages, [
      "photo 0/0",
      "finding 0/0",
      "finding 0/0",
      "close 1/3",
      null,
    ]);
    const ringed = looks[2] as Extract<NestLook, { kind: "marks" }>;
    assert.equal(ringed.window, true);
    assert.equal(
      Object.values(ringed.document.objects).filter((each) => each.helper)
        .length,
      3,
    );
    // The middle of the design moved as the print lies.
    const [x, y] = moved(TRUTH, [130, 100]);
    assert.ok(Math.abs(aligned.shift[0] - (x - 130)) < 0.5);
    assert.ok(Math.abs(aligned.shift[1] - (y - 100)) < 0.5);
  });

  it("lays the cut onto the print where the user moved the design while the camera looked, and nothing where its marks went", async () => {
    /** The scene in which the drawing changes as the close camera takes its photos. */
    const meanwhile = (operations: (document: Document) => Operation[]) => {
      const made: Scene = scene(markedOn(), {
        near: (points) => {
          const { history } = made;
          history.commit({
            label: "Meanwhile",
            author: { kind: "user" },
            operations: operations(history.document),
          });
          return points.map((at) => closeShot(at));
        },
      });
      return made;
    };
    const [group] = markGroups(markedOn());
    const all = [...(group?.objects ?? []), ...(group?.frames ?? [])];
    // The design and its marks 12 mm to the right: the cut still lands on the print.
    const dragged = meanwhile((document) =>
      all.map((id) => {
        const [a, b, c, d, e, f] = (
          document.objects[id] as { transform: Matrix }
        ).transform;
        return {
          type: "update-object",
          id,
          patch: { transform: [a, b, c, d, e + 12, f] },
        };
      }),
    );
    const aligned = await alignToMarks(dragged.aligner, ASKED);
    assert.equal(aligned.result, "aligned");
    assert.ok(contourOff(dragged.history.document) < 0.05);
    const gone = meanwhile(() =>
      (group?.objects ?? []).map((id) => ({ type: "remove-object", id })),
    );
    assert.deepEqual(await alignToMarks(gone.aligner, ASKED), {
      result: "no-marks",
    });
    assert.deepEqual(gone.labels(), [PHOTO_LABEL, "Meanwhile"]);
  });

  it("takes the overview photo alone where the user doesn't let the head move, or where it is told to", async () => {
    const declined = scene(markedOn(), { yes: false });
    const far = await alignToMarks(declined.aligner, ASKED);
    assert.equal(far.result === "aligned" && far.precision, "far");
    assert.equal(far.result === "aligned" && far.declined, true);
    assert.ok(contourOff(declined.history.document) < 0.3);
    const told = scene(markedOn());
    const farOnly = await alignToMarks(told.aligner, {
      ...ASKED,
      near: false,
    });
    assert.equal(farOnly.result === "aligned" && farOnly.precision, "far");
    assert.deepEqual(told.asked, ["capture far 3 -"]);
    // A laser that takes no close photos, as an older client's.
    const without = scene(markedOn(), { close: false });
    const plain = await alignToMarks(without.aligner, ASKED);
    assert.equal(plain.result === "aligned" && plain.precision, "far");
  });

  it("counts a mark by the overview photo where the close camera saw it badly or not at all", async () => {
    const missing = scene(markedOn(), {
      near: (points) =>
        points.map((at, index) => (index === 0 ? null : closeShot(at))),
    });
    const mixed = await alignToMarks(missing.aligner, ASKED);
    assert.equal(mixed.result === "aligned" && mixed.precision, "mixed");
    // A dot smeared off the middle of its ring is too uncertain to count.
    const smeared = scene(markedOn(), {
      near: (points) =>
        points.map((at, index) =>
          index === 1 ? closeShot(at, PRINTED, [0.8, 0]) : closeShot(at),
        ),
    });
    const blurred = await alignToMarks(smeared.aligner, ASKED);
    assert.equal(blurred.result === "aligned" && blurred.precision, "mixed");
    assert.ok(MAX_SPREAD < 0.4);
    // None seen at all: the overview photo alone.
    const none = scene(markedOn(), {
      near: (points) => points.map(() => null),
    });
    const far = await alignToMarks(none.aligner, ASKED);
    assert.equal(far.result === "aligned" && far.precision, "far");
  });

  it("takes the photo under the drawing where told to, or where the X1 isn't paired", async () => {
    const lying = applyAll(markedOn(), [
      {
        type: "set-bed",
        bed: {
          shown: true,
          kept: false,
          photo: photoOf("far", FAR),
          heights: [{ x: 50, y: 50, height: 2.5 }],
        },
      },
    ]).document;
    const under = scene(lying);
    const used = await alignToMarks(under.aligner, { ...ASKED, under: true });
    assert.equal(used.result === "aligned" && used.fetched, false);
    assert.deepEqual(under.labels(), [ALIGN_LABEL]);
    assert.deepEqual(under.asked, ["marks 3 3 true"]);
    // A new photo at the height measured.
    const measured = scene(lying);
    await alignToMarks(measured.aligner, ASKED);
    assert.equal(measured.asked[0], "capture far 3 2.5");
    const unpaired = scene(lying, { laser: false });
    const alone = await alignToMarks(unpaired.aligner, ASKED);
    assert.equal(alone.result === "aligned" && alone.precision, "far");
    assert.deepEqual(unpaired.asked, []);
  });

  it("says why it moves nothing: no device, no photo, a photo it can't read", async () => {
    assert.deepEqual(
      await alignToMarks(scene(markedOn(), { laser: false }).aligner, ASKED),
      { result: "no-device", device: "x1" },
    );
    assert.deepEqual(
      await alignToMarks(scene(markedOn()).aligner, { ...ASKED, under: true }),
      { result: "no-photo", device: "x1" },
    );
    const unreadable = scene(markedOn(), {
      photo: { ...photoOf("far", FAR), src: "data:image/png;base64,eA==" },
    });
    assert.deepEqual(await alignToMarks(unreadable.aligner, ASKED), {
      result: "no-photo",
      device: "x1",
    });
    // The photo stays under the drawing all the same, as one step.
    assert.deepEqual(unreadable.labels(), [PHOTO_LABEL]);
    // A photo of the other device under the drawing doesn't count.
    const scanned = applyAll(markedOn(), [
      {
        type: "set-bed",
        bed: { shown: true, kept: false, photo: photoOf("scan", SCAN) },
      },
    ]).document;
    assert.deepEqual(
      await alignToMarks(scene(scanned, { laser: false }).aligner, ASKED),
      { result: "no-device", device: "x1" },
    );
  });

  it("needs marks, and the plate of the X1 or the C1", async () => {
    const { aligner } = scene(stickerDocument());
    assert.deepEqual(await alignToMarks(aligner, ASKED), {
      result: "no-marks",
    });
    assert.deepEqual(
      await alignToMarks(scene(markedOn()).aligner, {
        ...ASKED,
        group: "other",
      }),
      { result: "no-marks" },
    );
    const odd = applyAll(markedOn(), [
      { type: "set-artboard", artboard: { width: 500, height: 500 } },
    ]).document;
    assert.deepEqual(await alignToMarks(scene(odd).aligner, ASKED), {
      result: "not-cutter",
      machine: null,
    });
    assert.equal(cutterOf(markedOn("c1"), 0), "c1");
  });

  it("refuses where a mark is missing, the triangle is of another size, or the marks don't lie as drawn", async () => {
    const two = scene(markedOn(), {
      photo: photoOf("far-two", FAR, PRINTED.slice(0, 2)),
    });
    const missing = await alignToMarks(two.aligner, ASKED);
    assert.equal(missing.result, "missing");
    assert.equal(missing.result === "missing" && missing.found, 2);
    assert.ok(missing.result === "missing" && missing.candidates >= 2);
    assert.deepEqual(two.labels(), [PHOTO_LABEL]);
    // Larger by 3 %: the print or the thickness doesn't match.
    const larger = DESIGN.map(([x, y]) =>
      moved(TRUTH, [130 + (x - 130) * 1.03, 100 + (y - 100) * 1.03]),
    );
    const scaled = scene(markedOn(), {
      photo: photoOf("far-larger", FAR, larger),
      near: (points) => points.map((at) => closeShot(at, larger)),
    });
    const scale = await alignToMarks(scaled.aligner, ASKED);
    assert.equal(scale.result, "scale");
    assert.ok(scale.result === "scale" && Math.abs(scale.scale - 1.03) < 0.005);
    // One mark 1.2 mm off: close enough for the overview photo's search, not for the
    // close camera.
    const off = PRINTED.map(
      ([x, y], at): Point => (at === 2 ? [x + 1.2, y] : [x, y]),
    );
    const skewed = scene(markedOn(), {
      photo: photoOf("far-off", FAR, off),
      near: (points) => points.map((at) => closeShot(at, off)),
    });
    const residual = await alignToMarks(skewed.aligner, ASKED);
    assert.equal(residual.result, "residual");
    assert.ok(residual.result === "residual" && residual.error > 0.5);
    assert.equal(residual.result === "residual" && residual.limit, 0.5);
    assert.equal(skewed.history.document.objects.contour?.transform[4], 98);
  });

  it("asks which design the print is where the marks of several match, and aligns the one asked for", async () => {
    const document = markedOn();
    const [group] = markGroups(document);
    // A second print of the sticker, 90 mm lower, with marks of its own.
    const copy: Operation[] = [
      {
        type: "add-group",
        group: {
          id: "second",
          name: "Second",
          marks: { frames: ["contour-2"] },
        },
      },
      {
        type: "add-object",
        layer: "layer-cut",
        index: 1,
        object: {
          ...(document.objects.contour as Document["objects"][string]),
          id: "contour-2",
          transform: [1, 0, 0, 1, 98, 168],
        },
      },
      ...(group?.objects ?? []).map((id, index): Operation => {
        const object = document.objects[id] as Document["objects"][string];
        const [a, b, c, d, e, f] = object.transform;
        return {
          type: "add-object",
          layer: document.layers.at(-1)?.id as string,
          index: 6 + index,
          object: {
            ...object,
            id: `${id}-2`,
            group: "second",
            transform: [a, b, c, d, e, f + 90],
          },
        };
      }),
    ];
    const both = applyAll(document, copy).document;
    // The photo shows one print, which either design could be.
    const several = await alignToMarks(scene(both).aligner, ASKED);
    assert.deepEqual(several, {
      result: "several",
      groups: [group?.id, "second"],
    });
    const chosen = scene(both);
    const one = await alignToMarks(chosen.aligner, {
      ...ASKED,
      group: "second",
    });
    assert.equal(one.result === "aligned" && one.group, "second");
    const [, , , , e, f] = (
      chosen.history.document.objects["contour-2"] as { transform: Matrix }
    ).transform;
    const [x, y] = moved(TRUTH, [98, 78]);
    assert.ok(Math.hypot(e - x, f - y) < 0.05);
    assert.equal(chosen.history.document.objects.contour?.transform[4], 98);
  });

  it("lays the cut onto the print on the C1 by the scan of its mat, fetched or under the drawing", async () => {
    const { aligner, history, labels } = scene(markedOn("c1"));
    const aligned = await alignToMarks(aligner, ASKED);
    assert.equal(aligned.result === "aligned" && aligned.device, "c1");
    assert.equal(aligned.result === "aligned" && aligned.precision, "scan");
    assert.ok(contourOff(history.document) < 0.1);
    assert.deepEqual(labels(), [SCAN_LABEL, ALIGN_LABEL]);
    assert.equal(history.document.bed?.photo?.camera, "scan");
    const lying = applyAll(markedOn("c1"), [
      {
        type: "set-bed",
        bed: { shown: true, kept: false, photo: photoOf("scan", SCAN) },
      },
    ]).document;
    const unpaired = scene(lying, { cutter: false });
    const used = await alignToMarks(unpaired.aligner, ASKED);
    assert.equal(used.result === "aligned" && used.fetched, false);
    assert.deepEqual(
      await alignToMarks(
        scene(markedOn("c1"), { cutter: false }).aligner,
        ASKED,
      ),
      { result: "no-device", device: "c1" },
    );
  });

  it("on the O1's plate, aligns for the device that cuts its print, short of the print by the offset that its step adds back", async () => {
    const o1 = markedOn("o1");
    assert.equal(marksDeviceOf(o1, 0), "x1");
    const kept = { "o1>x1": { x: 0.5, y: -0.25 } };
    const { aligner, history } = scene(o1);
    const aligned = await alignToMarks(
      { ...aligner, offsets: () => kept },
      ASKED,
    );
    assert.ok(aligned.result === "aligned");
    assert.equal(aligned.device, "x1");
    assert.deepEqual(aligned.offset, [0.5, -0.25]);
    const less: Matrix = [
      TRUTH[0],
      TRUTH[1],
      TRUTH[2],
      TRUTH[3],
      TRUTH[4] - 0.5,
      TRUTH[5] + 0.25,
    ];
    assert.ok(contourOff(history.document, less) < 0.05);
    // The X1's step moves the cut by the offset, onto the print.
    const step = projectSteps(history.document).find(
      (each) => each.device === "x1",
    ) as DeviceStep;
    assert.ok(contourOff(stepDocument(history.document, step, kept)) < 0.05);
    assert.match(alignedText(aligned, "en"), /0\.5 mm across and -0\.25 mm/);
    // The C1, where the steps name it, by its scan; it has no offset kept.
    const c1 = applyAll(
      o1,
      (cutterEdit(o1, 0, "c1") as WorkflowEdit).operations,
    ).document;
    assert.equal(marksDeviceOf(c1, 0), "c1");
    const scanned = scene(c1);
    const onC1 = await alignToMarks(
      { ...scanned.aligner, offsets: () => kept },
      ASKED,
    );
    assert.ok(onC1.result === "aligned");
    assert.equal(onC1.device, "c1");
    assert.equal(onC1.offset, undefined);
    assert.ok(contourOff(scanned.history.document) < 0.1);
    // An offset of nothing moves nothing.
    assert.equal(cutOffset(o1, 0, "x1", { "o1>x1": { x: 0, y: 0 } }), null);
    assert.equal(cutOffset(o1, 0, "c1", kept), null);
  });

  it("moves the design of the O1's plate onto the X1's plate shown, where the photo lies", async () => {
    const sticker = stickerDocument();
    const placed = marksEdit(sticker, 0) as { operations: Operation[] };
    const plates = applyAll(sticker, [
      ...placed.operations,
      { type: "set-plates", plates: 2, machines: ["", "x1"] },
    ]).document;
    const document = plates;
    const left = plateLeft(document, 1);
    const top = plateTop(document, 1);
    assert.ok(left > 300);
    // The print lies on the X1's bed as on the O1's board, turned and moved.
    const { aligner, history } = scene(document, { plate: 1 });
    const aligned = await alignToMarks(aligner, ASKED);
    assert.equal(aligned.result, "aligned");
    const onPlate: Matrix = [
      TRUTH[0],
      TRUTH[1],
      TRUTH[2],
      TRUTH[3],
      TRUTH[4] + left,
      TRUTH[5] + top,
    ];
    assert.ok(contourOff(history.document, onPlate) < 0.05);
    assert.equal(history.document.bed?.plate, 1);
  });
});

describe("aligning to marks, as the window says it", () => {
  const outcomes: MarksAligned[] = [
    {
      result: "aligned",
      device: "x1",
      group: "g",
      moved: 8,
      angle: 7.25,
      shift: [40.5, -2],
      error: 0.12,
      residuals: [0.1, 0.12, 0.05],
      scale: 1.001,
      precision: "near",
      declined: false,
      fetched: true,
    },
    { result: "no-marks" },
    { result: "not-cutter", machine: "o1" },
    { result: "no-device", device: "c1" },
    { result: "no-photo", device: "x1" },
    { result: "missing", device: "x1", found: 2, candidates: 5 },
    { result: "several", groups: ["a", "b"] },
    { result: "scale", device: "c1", scale: 1.034 },
    { result: "residual", device: "x1", error: 0.75, limit: 0.5 },
  ];

  it("says each outcome in English and in German, with decimal commas", () => {
    const english = outcomes.map((outcome) => alignedText(outcome, "en"));
    assert.match(
      english[0] as string,
      /turned 7\.25°, moved 40\.5 mm across and -2 mm down; the marks are 0\.12 mm off at most, found by the close camera/,
    );
    assert.match(english[1] as string, /Cut around print/);
    assert.match(english[2] as string, /X1 or the C1/);
    assert.match(english[3] as string, /Pair the xTool C1/);
    assert.match(english[4] as string, /xTool X1/);
    assert.match(
      english[5] as string,
      /Only 2 of the 3 marks were found, and 5 place/,
    );
    assert.match(english[6] as string, /of 2 designs/);
    assert.match(english[7] as string, /3\.4 %/);
    assert.match(english[8] as string, /0\.75 mm off, more than 0\.5 mm/);
    const german = outcomes.map((outcome) => alignedText(outcome, "de"));
    assert.match(german[0] as string, /um 7,25° gedreht, 40,5 mm quer/);
    assert.match(german[7] as string, /3,4 %/);
    assert.match(german[1] as string, /Druck ausschneiden/);
    const declined = alignedText(
      {
        ...(outcomes[0] as Extract<MarksAligned, { result: "aligned" }>),
        precision: "far",
        declined: true,
      },
      "en",
    );
    assert.match(declined, /overview photo only.*The head didn't move/);
    assert.match(
      alignedText(
        {
          ...(outcomes[0] as Extract<MarksAligned, { result: "aligned" }>),
          device: "c1",
          offset: [1.25, 0],
        },
        "de",
      ),
      /um 1,25 mm quer .* zwischen dem O1 und dem xTool C1/,
    );
    for (const precision of ["mixed", "scan"] as const) {
      assert.match(
        alignedText(
          {
            ...(outcomes[0] as Extract<MarksAligned, { result: "aligned" }>),
            precision,
          },
          "en",
        ),
        precision === "scan" ? /scan of the C1/ : /partly/,
      );
    }
  });

  it("says what the O1's file got", () => {
    assert.match(
      marksNoteText({ result: "placed", again: false }, "en"),
      /^Alignment marks added/,
    );
    assert.match(
      marksNoteText({ result: "placed", again: true }, "de"),
      /mit dem Motiv gewandert/,
    );
    assert.match(
      marksNoteText({ result: "no-room", by: 2.5 }, "de"),
      /2,5 mm weiter nach innen/,
    );
  });

  it("takes the marks of what is selected", () => {
    const document = markedOn();
    const [group] = markGroups(document);
    assert.equal(selectedMarks(document, ["contour"]), group?.id);
    assert.equal(
      selectedMarks(document, [group?.objects[0] as string]),
      group?.id,
    );
    assert.equal(selectedMarks(document, ["other"]), undefined);
  });

  it("answers the window's call: the line of what came of it, or a refusal where nothing moved", async () => {
    const handlers = new Map<string, (...args: unknown[]) => unknown>();
    const ipc = {
      handle: (
        channel: string,
        run: (event: never, ...args: unknown[]) => unknown,
      ) => {
        handlers.set(channel, (...args) => run({} as never, ...args));
      },
    };
    const { aligner, history } = scene(markedOn());
    const { plate: _, ...rest } = aligner;
    alignMarksHandlers(
      ipc,
      rest,
      () => 0,
      () => "de",
    );
    const call = handlers.get("laser-align-marks") as (
      ...args: unknown[]
    ) => Promise<unknown>;
    const done = (await call(3, ["contour", 7])) as {
      ok: true;
      value: MarksAligned & { message: string };
    };
    assert.equal(done.ok, true);
    assert.equal(done.value.result, "aligned");
    assert.match(done.value.message, /Die Schnittlinien liegen auf dem Druck/);
    assert.ok(contourOff(history.document) < 0.05);
    // Nothing for the selection to name, and no marks: a refusal in German.
    const bare = scene(stickerDocument());
    const { plate: __, ...plain } = bare.aligner;
    alignMarksHandlers(
      ipc,
      plain,
      () => 0,
      () => "de",
    );
    const refused = (await (
      handlers.get("laser-align-marks") as (
        ...args: unknown[]
      ) => Promise<unknown>
    )(3, "none")) as { ok: false; problem: string; message: string };
    assert.equal(refused.problem, "input");
    assert.match(refused.message, /keine Ausrichtmarken/);
    const wrong = (await (
      handlers.get("laser-align-marks") as (
        ...args: unknown[]
      ) => Promise<unknown>
    )(-1)) as { ok: false; problem: string };
    assert.equal(wrong.problem, "input");
  });
});

describe("the chat's tools for alignment marks", () => {
  /** A tool's answer, as the chat reads it. */
  const call = async (
    workspace: Workspace,
    name: string,
    args: Record<string, unknown> = {},
  ) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return (await tool.run(workspace, args as never)) as Record<string, string>;
  };

  /** A workspace on a document, with the fakes of the scene as its devices. */
  function workspaceOf(
    document: Document,
    options: Parameters<typeof scene>[1] & { readonly ask?: boolean } = {},
  ): Workspace & {
    readonly shown: number[];
    readonly looks: unknown[];
    readonly asked: string[];
  } {
    const { aligner, history, asked } = scene(document, options);
    const shown: number[] = [];
    const looks: unknown[] = [];
    return {
      history,
      client: "Test agent",
      changed: () => {},
      shown,
      looks,
      asked,
      showPlate: (at) => shown.push(at),
      laser: aligner.laser as never,
      cutter: {
        ...(aligner.cutter as object),
        picture: aligner.picture,
      } as never,
      ...(options.ask === false
        ? {}
        : { confirmMove: (move: HeadMove) => aligner.confirm(move) }),
      progress: (look) => looks.push(look),
    };
  }

  it("adds the marks to the O1's plate, keeps them, places them again, and takes them away", async () => {
    const workspace = workspaceOf(stickerDocument());
    const added = await call(workspace, "add_alignment_marks");
    assert.equal((added.marks as unknown as Point[]).length, 3);
    assert.equal(added.frames, 2);
    assert.equal(added.note, undefined);
    assert.equal(added.hint, undefined);
    const kept = await call(workspace, "add_alignment_marks", { plate: 1 });
    assert.match(String(kept.note), /lay where they belong/);
    workspace.history.commit({
      label: "Move",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "contour",
          patch: { transform: [1, 0, 0, 1, 90, 78] },
        },
      ],
    });
    const again = await call(workspace, "add_alignment_marks");
    assert.match(String(again.note), /The marks before went/);
    assert.deepEqual(
      await call(workspace, "add_alignment_marks", { remove: true, plate: 1 }),
      {
        removed: 1,
      },
    );
    await assert.rejects(
      call(workspace, "add_alignment_marks", { remove: true, plate: 1 }),
      /no alignment marks on plate 1 to remove/,
    );
    await assert.rejects(
      call(workspace, "add_alignment_marks", { remove: true }),
      /no alignment marks to remove/,
    );
    await call(workspace, "add_alignment_marks");
    assert.deepEqual(
      await call(workspace, "add_alignment_marks", { remove: true }),
      {
        removed: 1,
      },
    );
  });

  it("says where marks can't go, and where the plate isn't the O1's", async () => {
    const x1 = await call(workspaceOf(markedOn()), "add_alignment_marks");
    assert.match(String(x1.hint), /not the O1's/);
    const plain = applyAll(stickerDocument(), [
      { type: "set-artboard", artboard: { width: 500, height: 500 } },
    ]).document;
    assert.match(
      String((await call(workspaceOf(plain), "add_alignment_marks")).hint),
      /not the O1's/,
    );
    const sticker = stickerDocument();
    await assert.rejects(
      call(
        workspaceOf({ ...sticker, layers: sticker.layers.slice(1) }),
        "add_alignment_marks",
      ),
      /Plate 1 has no design for alignment marks/,
    );
    const edge = applyAll(sticker, [
      {
        type: "update-object",
        id: "contour",
        patch: { transform: [1, 0, 0, 1, 0, 1] },
      },
    ]).document;
    await assert.rejects(
      call(workspaceOf(edge), "add_alignment_marks"),
      /move the design \d+(\.\d)? mm further in, or cut around the print with cut_scan/,
    );
  });

  it("lays the cut onto the print from the chat, at the thickness of the material, and says how", async () => {
    const workspace = workspaceOf(markedOn());
    const aligned = await call(workspace, "align_to_marks", { plate: 1 });
    assert.equal(aligned.result, "aligned");
    assert.equal(aligned.precision, "near");
    assert.equal(
      aligned.note,
      "The marks and the 2 object(s) that they frame lie on the print now. Leave the material where it lies, then open the cut in xTool Studio: open_step_in_xtool its step where the project goes step by step (list_steps), else open_in_xtool the plate.",
    );
    assert.deepEqual(workspace.shown, [0]);
    assert.equal(workspace.asked[0], "capture far 3 -");
    assert.ok(workspace.looks.length > 2);
    assert.equal(workspace.looks.at(-1), null);
    assert.ok(contourOff(workspace.history.document) < 0.05);
    // On the O1's plate, for the X1 that cuts its print after it: short of the print by
    // the offset kept, which its step adds back.
    const o1 = {
      ...workspaceOf(markedOn("o1")),
      deviceOffsets: {
        get: () => ({ "o1>x1": { x: 0.4, y: 0 } }),
        set: () => {},
      },
    };
    const short = await call(o1, "align_to_marks");
    assert.equal(short.device, "x1");
    assert.deepEqual(short.offset, [0.4, 0]);
    assert.match(
      String(short.note),
      /0\.4 mm across and 0 mm down short of the print .* the X1, which the step of the X1 adds back/,
    );
    // Without a window to ask, the head never moves.
    const alone = workspaceOf(markedOn(), { ask: false });
    const far = await call(alone, "align_to_marks", { material: "poplar-6" });
    assert.equal(alone.asked[0], "capture far 6 -");
    assert.equal(far.declined, true);
    assert.match(String(far.note), /The user didn't let the head move/);
    const thin = workspaceOf(markedOn());
    const told = await call(thin, "align_to_marks", {
      near: false,
      thickness: 2,
    });
    assert.equal(thin.asked[0], "capture far 2 -");
    assert.match(
      String(told.note),
      /^The marks.*now\. The overview photo alone counted/,
    );
    // The thickness of the drawing's material.
    const poplar = workspaceOf(
      applyAll(markedOn(), [
        { type: "set-material", material: { id: "poplar-4", name: "Poplar" } },
      ]).document,
    );
    await call(poplar, "align_to_marks");
    assert.equal(poplar.asked[0], "capture far 4 -");
  });

  it("says what open_in_xtool added, or why it added nothing", async () => {
    const notes: unknown[] = [];
    for (const marks of [
      { result: "placed", again: false },
      { result: "placed", again: true },
      { result: "no-room", by: 4.5 },
    ] as const) {
      // A plate of one device opens whole; the C1's prints and cuts by itself.
      const workspace = {
        ...workspaceOf(markedOn("c1")),
        openInXtool: async () => ({ tab: "Sticker", marks }),
      };
      notes.push((await call(workspace, "open_in_xtool")).marks);
    }
    assert.match(String(notes[0]), /^Alignment marks were added/);
    assert.match(
      String(notes[1]),
      /^The alignment marks moved with the design/,
    );
    assert.match(String(notes[2]), /Move the design 4\.5 mm further in/);
    // The O1's step of a plate that the X1 cuts after it, as the bar of the steps opens it.
    const keys: string[] = [];
    const stepped = await call(
      {
        ...workspaceOf(stickerDocument()),
        openStep: async (key: string) => {
          keys.push(key);
          return {
            tab: "Sticker – 1 · O1 prints",
            marks: { result: "placed" as const, again: false },
          };
        },
      },
      "open_step_in_xtool",
      { step: 1 },
    );
    assert.deepEqual(keys, ["0:o1"]);
    assert.match(String(stepped.marks), /^Alignment marks were added/);
    assert.match(String(stepped.marks), /open_step_in_xtool|align_to_marks/);
  });

  it("finds no picture to align to without a C1 to read it", async () => {
    const workspace = { ...workspaceOf(markedOn()), cutter: undefined };
    await assert.rejects(
      call(workspace, "align_to_marks"),
      /No photo or scan of the X1 lies under plate 1: take one with capture_bed/,
    );
  });

  it("refuses with the reason where nothing moved", async () => {
    await assert.rejects(
      call(workspaceOf(stickerDocument()), "align_to_marks"),
      /no alignment marks, so nothing moved: cut_scan cuts around/,
    );
    const texts = [
      marksRefusal({ result: "not-cutter", machine: "o1" }, 0),
      marksRefusal({ result: "not-cutter", machine: null }, 1),
      marksRefusal({ result: "no-device", device: "c1" }, 0),
      marksRefusal({ result: "no-photo", device: "x1" }, 0),
      marksRefusal({ result: "no-photo", device: "c1" }, 0),
      marksRefusal(
        { result: "missing", device: "x1", found: 1, candidates: 4 },
        0,
      ),
      marksRefusal(
        { result: "missing", device: "c1", found: 2, candidates: 2 },
        0,
      ),
      marksRefusal({ result: "several", groups: ["a", "b"] }, 0),
      marksRefusal({ result: "scale", device: "x1", scale: 0.97 }, 0),
      marksRefusal(
        { result: "residual", device: "c1", error: 0.8, limit: 0.5 },
        0,
      ),
    ];
    assert.match(texts[0] as string, /Plate 1 is for the o1/);
    assert.match(texts[1] as string, /machine of its artboard/);
    assert.match(texts[2] as string, /The C1 isn't paired/);
    assert.match(texts[3] as string, /capture_bed/);
    assert.match(texts[4] as string, /fetch_c1_scan/);
    assert.match(
      texts[5] as string,
      /Only 1 of the 3 marks were found on the photo/,
    );
    assert.match(texts[6] as string, /on the scan/);
    assert.match(texts[7] as string, /groups a, b/);
    assert.match(texts[8] as string, /3 % farther apart/);
    assert.match(texts[9] as string, /0\.8 mm off, more than 0\.5 mm/);
  });
});

describe("the window's button that aligns to marks", () => {
  const paired = {
    paired: true,
    ip: "192.0.2.30",
    name: null,
    serial: null,
    busy: false,
  };
  const unpaired = { ...paired, paired: false, ip: null };

  it("shows on the X1 after its detail photo and on the C1 after its cut around the print, only where the drawing has marks", () => {
    const sheet = (device: "x1" | "c1", marks: boolean) =>
      laserSheetHtml(
        laserSheetState({ x1: paired, c1: paired, o1: unpaired }, null, device),
        undefined,
        "de",
        device,
        undefined,
        undefined,
        undefined,
        undefined,
        marks,
      );
    for (const device of ["x1", "c1"] as const) {
      assert.doesNotMatch(sheet(device, false), /data-laser="align-marks"/);
      assert.match(
        sheet(device, true),
        /data-laser="align-marks" class="laser-action-button"[^>]*>[\s\S]*?An Marken ausrichten/,
      );
    }
    assert.match(
      sheet("x1", true),
      /data-laser="capture-mosaic"[\s\S]*?data-laser="align-marks"/,
    );
    assert.match(
      sheet("c1", true),
      /data-laser="cut-scan"[\s\S]*?data-laser="align-marks"/,
    );
  });
});
