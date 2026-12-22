/**
 * The blanks found exactly as the bed keeps them, the step that traces them on the scan
 * under the drawing, the refusal of outlines drawn by hand there, the look of the search
 * on the canvas, and traceBlanks as the window and the chat run it.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { traceBlanks } from "../src/main/blank-trace.ts";
import type { Blank, BlanksFound } from "../src/shared/camera/blank.ts";
import {
  BED_TOLERANCE,
  blanksOnBed,
  factsOf,
  maskOf,
} from "../src/shared/camera/blank-bed.ts";
import type { Rgba } from "../src/shared/camera/lens.ts";
import type { Bed, BedPhoto, Point } from "../src/shared/document/bed.ts";
import {
  handDrawnOnScan,
  handDrawnRefusal,
  scanCorner,
  TRACED_STROKE,
  tracedEdit,
  tracedScan,
} from "../src/shared/document/blank-trace.ts";
import { scanUnderBoardPlate } from "../src/shared/document/board-plate.ts";
import {
  type Document,
  DocumentError,
  plateCornerOf,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import type { NestLook } from "../src/shared/nest-look.ts";
import {
  TRACE_LOOK_LAYER,
  TRACE_LOOK_STROKES,
  traceLook,
} from "../src/shared/trace-look.ts";
import { drawing, pathOf, rectangle, scanOf } from "./o1-series-fixtures.ts";

/** A blank found as a rectangle, with a square hole where asked. */
function blankOf(
  x: number,
  y: number,
  width: number,
  height: number,
  hole = false,
): Blank {
  const outline = rectangle(x, y, width, height);
  const inner: Point[] = [
    [x + 2, y + 2],
    [x + 2, y + 4],
    [x + 4, y + 4],
    [x + 4, y + 2],
  ];
  const loops = hole ? [outline, inner] : [outline];
  return {
    loops,
    d: loops
      .map((loop) => `M${loop.map(([px, py]) => `${px} ${py}`).join(" L")} Z`)
      .join(" "),
    parts: [
      outline.map((from, at) => ({
        kind: "line" as const,
        from,
        to: outline[(at + 1) % outline.length] as Point,
      })),
      ...(hole
        ? [
            [
              {
                kind: "arc" as const,
                from: inner[0] as Point,
                to: inner[0] as Point,
                centre: [x + 3, y + 3] as Point,
                radius: 1,
                clockwise: true,
                sweep: 360,
              },
              {
                kind: "curve" as const,
                from: inner[0] as Point,
                to: inner[0] as Point,
                cubics: [],
              },
            ],
          ]
        : []),
    ],
    rms: 0.0234,
    max: 0.004,
    area: width * height - (hole ? 4 : 0),
    box: { x, y, width, height },
    grey: 120,
    clear: hole,
    sure: !hole,
  };
}

/** What a search gives for some blanks. */
const foundOf = (blanks: Blank[]): BlanksFound => ({
  blanks,
  times: { rough: 10, rim: 20, fit: 30, total: 60.4 },
});

/** A drawing with a scan of the O1's board under it that found some shapes. */
function scanned(shapes: Point[][][] = [], objects = drawing()): Document {
  return scanUnderBoardPlate(objects, scanOf(shapes), 0).document;
}

describe("the blanks on the bed", () => {
  it("tells how exactly each blank was found", () => {
    assert.deepEqual(factsOf(blankOf(0, 0, 10, 10, true)), {
      rms: 0.02,
      max: 0.01,
      sure: false,
      clear: true,
      lines: 4,
      arcs: 1,
      curves: 1,
    });
  });

  it("fills the inside of loops even and odd", () => {
    const mask = maskOf([rectangle(1, 1, 8, 8), rectangle(3, 3, 4, 4)], {
      width: 10,
      height: 10,
    });
    const at = (x: number, y: number) =>
      mask.cells[Math.floor(y * 2) * mask.width + Math.floor(x * 2)];
    assert.equal(at(2, 2), 1);
    assert.equal(at(5, 5), 0);
    assert.equal(at(0.2, 0.2), 0);
    assert.equal(maskOf([], { width: 0, height: 0 }).cells.length, 1);
  });

  it("lays the blanks on the bed in the order a reader goes", () => {
    const blanks = [blankOf(60, 10, 40, 30), blankOf(10, 10, 40, 30, true)];
    const bed = blanksOnBed(
      foundOf(blanks),
      { width: 120, height: 80 },
      [5, 7],
    );
    assert.equal(bed.blanks[0], blanks[1]);
    assert.equal(bed.blanks[1], blanks[0]);
    assert.equal(bed.pieces.length, 2);
    assert.deepEqual(bed.outlines.pieces[0]?.[0]?.[0], [15, 17]);
    assert.equal(bed.outlines.pieces[0]?.length, 2);
    assert.equal(bed.zone.length, 2);
    assert.deepEqual(bed.holders, []);
    assert.equal(BED_TOLERANCE, 0.01);
  });
});

describe("tracing a blank on the scan", () => {
  it("wants a scan of a board or a mat under the drawing", () => {
    assert.throws(() => tracedScan(drawing()), DocumentError);
    const scan = scanned();
    assert.equal(tracedScan(scan).camera, "board");
    const [by, down] = plateCornerOf(scan, 1);
    assert.deepEqual(scanCorner(scan), [by, down]);
  });

  it("adds the outline as a traced helper and makes it a piece of the bed", () => {
    const before = scanned([
      [rectangle(20, 20, 30, 30)],
      [rectangle(200, 200, 30, 30)],
    ]);
    const edit = tracedEdit(before, [blankOf(18, 18, 34, 34, true)]);
    assert.equal(edit.label, "Trace a blank");
    const after = applyAll(before, edit.operations).document;
    const outline = after.objects[edit.ids[0] as string];
    assert.ok(outline?.kind === "path");
    assert.equal(outline.traced, true);
    assert.equal(outline.helper, true);
    assert.equal(outline.name, "Blank 1");
    assert.equal(outline.style.stroke, TRACED_STROKE);
    assert.deepEqual(outline.transform.slice(4), scanCorner(before));
    // The piece the scan found there gives way, the other stays.
    const pieces = after.bed?.pieces ?? [];
    assert.equal(pieces.length, 2);
    assert.deepEqual(pieces[0]?.[0]?.[0], [200, 200]);
    assert.equal(pieces[1]?.length, 2);
    assert.ok((after.bed?.zone?.length ?? 0) >= 2);
    // A second step numbers on, onto the layer named.
    const two = tracedEdit(
      after,
      [blankOf(100, 100, 10, 10), blankOf(120, 100, 10, 10)],
      { blank: "Rohling" },
      "engrave",
    );
    assert.equal(two.label, "Trace the blanks");
    const again = applyAll(after, two.operations).document;
    assert.equal(again.objects[two.ids[1] as string]?.name, "Rohling 3");
    assert.ok(
      again.layers
        .find((layer) => layer.id === "engrave")
        ?.objects.includes(two.ids[0] as string),
    );
  });

  it("keeps the bed bare of pieces and zone where nothing is traced on it", () => {
    const edit = tracedEdit(scanned(), []);
    const bed = (
      edit.operations.at(-1) as Extract<Operation, { type: "set-bed" }>
    ).bed;
    assert.equal(bed?.pieces, undefined);
    assert.equal(bed?.zone, undefined);
  });

  it("tells outlines drawn by hand on the scan from traced ones", () => {
    const hand = { ...pathOf("hand", [rectangle(0, 0, 5, 5)]), helper: true };
    const traced = { ...hand, id: "traced", traced: true };
    const reserved = { ...hand, id: "reserved", reserved: true };
    const plain = pathOf("plain", [rectangle(0, 0, 5, 5)]);
    const document = scanned([], drawing([hand, traced, reserved, plain]));
    assert.equal(handDrawnOnScan(document, "hand"), true);
    assert.equal(handDrawnOnScan(document, "traced"), false);
    assert.equal(handDrawnOnScan(document, "reserved"), false);
    assert.equal(handDrawnOnScan(document, "plain"), false);
    assert.equal(handDrawnOnScan(document, "gone"), false);
    assert.equal(handDrawnOnScan(drawing([hand]), "hand"), false);
    const refusal = handDrawnRefusal("Arch");
    assert.ok(refusal instanceof DocumentError);
    assert.match(
      refusal.message,
      /^Arch is an outline drawn by hand.*trace_blank/,
    );
  });
});

describe("the look of the search", () => {
  const stage = {
    stage: "rim" as const,
    loops: [[rectangle(10, 10, 5, 5)], [rectangle(30, 10, 5, 5)]],
    done: 1,
    of: 2,
  };

  it("draws the outlines so far over the scan under the drawing", () => {
    const document = scanned();
    const photo = document.bed?.photo as BedPhoto;
    const look = traceLook(document, photo, stage, 1);
    assert.equal(look.kind, "trace");
    assert.ok(look.kind === "trace");
    assert.equal(look.stage, "rim");
    assert.equal(look.window, undefined);
    const layer = look.document.layers.at(-1);
    assert.equal(layer?.id, TRACE_LOOK_LAYER);
    assert.equal(layer?.locked, true);
    const path = look.document.objects[`${TRACE_LOOK_LAYER}-0`];
    assert.ok(path?.kind === "path");
    assert.equal(path.style.stroke, TRACE_LOOK_STROKES.rim);
    const [x0, y0] = scanCorner(document);
    assert.ok(path.d.startsWith(`M${x0 + 10} ${y0 + 10} L`));
    assert.equal(look.document.bed, document.bed);
  });

  it("lays the scan under the drawing where it isn't yet", () => {
    const photo = scanOf([]).photo;
    const look = traceLook(drawing(), photo, stage, 1, true);
    assert.ok(look.kind === "trace");
    assert.equal(look.window, true);
    assert.equal(look.document.bed?.photo, photo);
  });
});

describe("traceBlanks", () => {
  /** A grey picture of a size in pixels. */
  const grey = (width: number, height: number, value = 84): Rgba => ({
    width,
    height,
    data: new Uint8ClampedArray(width * height * 4).fill(value),
  });

  /** The deps of a trace on a drawing, the search giving some blanks, and what it did. */
  function deps(document: Document, blanks: Blank[], image = grey(33, 42)) {
    const committed: { label: string; operations: Operation[] }[] = [];
    const shown: (NestLook | null)[] = [];
    const asked: unknown[] = [];
    return {
      committed,
      shown,
      asked,
      deps: {
        document: () => document,
        pixels: (src: string) => (src.startsWith("data:") ? image : null),
        search: async (
          search: Parameters<Parameters<typeof traceBlanks>[0]["search"]>[0],
          progress?: Parameters<Parameters<typeof traceBlanks>[0]["search"]>[1],
        ) => {
          asked.push(search);
          progress?.({ stage: "rough", loops: [], done: 0, of: 0 });
          return foundOf(blanks);
        },
        commit: (label: string, operations: Operation[]) =>
          committed.push({ label, operations }),
        show: (look: NestLook | null) => shown.push(look),
      },
    };
  }

  it("traces the blank at a point and adds its outline", async () => {
    const document = scanned();
    const [x0, y0] = scanCorner(document);
    const run = deps(document, [blankOf(10, 20, 30, 40)]);
    const traced = await traceBlanks({ ...run.deps, window: true }, [
      x0 + 25,
      y0 + 40,
    ]);
    assert.equal(traced.time, 60);
    assert.deepEqual(traced.blanks[0]?.box, {
      x: Math.round((x0 + 10) * 10) / 10,
      y: Math.round((y0 + 20) * 10) / 10,
      width: 30,
      height: 40,
    });
    assert.equal(traced.blanks[0]?.area, 1200);
    assert.equal(traced.blanks[0]?.lines, 4);
    assert.equal(run.committed[0]?.label, "Trace a blank");
    const search = run.asked[0] as { point: Point; scale: number };
    assert.deepEqual(search.point, [25, 40]);
    assert.equal(search.scale, 0.1);
    assert.equal(run.shown[0]?.kind, "trace");
    assert.equal(run.shown.at(-1), null);
  });

  it("adds the outline to the drawing as it is once the blank is found", async () => {
    let document = scanned([[rectangle(200, 200, 30, 30)]]);
    const run = deps(document, [blankOf(10, 20, 30, 40)]);
    /** Traces while the user goes on with the drawing. */
    const tracing = (meanwhile: () => void) =>
      traceBlanks({
        ...run.deps,
        document: () => document,
        search: async (search, progress) => {
          const found = await run.deps.search(search, progress);
          meanwhile();
          return found;
        },
        commit: (_label, operations) => {
          document = applyAll(document, operations).document;
        },
      });
    // Where the outline would go, the user draws a path of the same id, and keeps the
    // bed with the project.
    const [id] = tracedEdit(document, [blankOf(10, 20, 30, 40)]).ids;
    const drawn = pathOf(id as string, [rectangle(0, 0, 5, 5)]);
    const traced = await tracing(() => {
      document = applyAll(document, [
        {
          type: "add-object",
          layer: document.layers[0]?.id as string,
          index: 0,
          object: drawn,
        },
        { type: "set-bed", bed: { ...document.bed, kept: true } as Bed },
      ]).document;
    });
    assert.notEqual(traced.blanks[0]?.id, id);
    assert.equal(document.objects[id as string], drawn);
    assert.equal(document.bed?.kept, true);
    assert.equal(document.bed?.pieces?.length, 2);
    // Another scan came: its blanks lie elsewhere, and it stays.
    const next = { ...(document.bed?.photo as BedPhoto) };
    await assert.rejects(
      tracing(() => {
        document = {
          ...document,
          bed: { ...document.bed, photo: next } as Bed,
        };
      }),
      /The scan under the drawing changed while the blank was traced/,
    );
    assert.equal(document.bed?.photo, next);
  });

  it("traces every blank without a point, without showing it", async () => {
    const run = deps(scanned(), [blankOf(10, 20, 30, 40)]);
    const traced = await traceBlanks({ ...run.deps, show: undefined });
    assert.equal(traced.blanks.length, 1);
    assert.equal((run.asked[0] as { point?: Point }).point, undefined);
    assert.deepEqual(run.shown, []);
  });

  it("reads the colour of the C1's mat on its scan", async () => {
    const scan = scanned();
    const photo = { ...(scan.bed?.photo as BedPhoto), camera: "scan" as const };
    const document = { ...scan, bed: { ...scan.bed, photo } } as Document;
    const run = deps(document, [blankOf(10, 20, 30, 40)], grey(33, 42, 60));
    await traceBlanks(run.deps);
    assert.deepEqual((run.asked[0] as { board: number[] }).board, [60, 60, 60]);
  });

  it("says why it traced nothing", async () => {
    const document = scanned();
    const [x0, y0] = scanCorner(document);
    await assert.rejects(
      traceBlanks(deps(drawing(), []).deps),
      /No scan of the O1's board/,
    );
    await assert.rejects(
      traceBlanks({ ...deps(document, []).deps, pixels: () => null }),
      /no picture that Promptline reads/,
    );
    await assert.rejects(
      traceBlanks(deps(document, []).deps, [x0 - 1, y0]),
      /lies off the scan under the drawing/,
    );
    await assert.rejects(
      traceBlanks(deps(document, []).deps, [x0, y0 + 421]),
      /lies off the scan/,
    );
    const empty = deps(document, []);
    await assert.rejects(
      traceBlanks(empty.deps, [x0 + 1, y0 + 1]),
      /No blank's rim closes round/,
    );
    assert.equal(empty.shown.at(-1), null);
    await assert.rejects(
      traceBlanks(deps(document, []).deps),
      /The scan shows no blank/,
    );
    const failing = deps(document, []);
    await assert.rejects(
      traceBlanks({
        ...failing.deps,
        search: async () => {
          throw new Error("worker gone");
        },
      }),
      /worker gone/,
    );
    assert.deepEqual(failing.shown, [null]);
  });
});
