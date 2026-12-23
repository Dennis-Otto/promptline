import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { newProblems, reviewPrompt } from "../src/main/review.ts";
import { inlineWork, type Work } from "../src/main/work/jobs.ts";
import {
  checkListHtml,
  nextPlace,
  PLACE_VIEW,
  placeBox,
} from "../src/renderer/check-list.ts";
import { chatEventHtml } from "../src/renderer/page.ts";
import {
  acceptedCount,
  acknowledgeEdit,
  keysOf,
  restoreEdit,
  withSource,
} from "../src/shared/document/acknowledge.ts";
import {
  boxOf,
  checkDocument,
  checkReport,
  type Finding,
  findingKey,
  reservedOutlines,
  sourceKeys,
  standsAmong,
} from "../src/shared/document/check.ts";
import {
  approaches,
  narrowSpots,
  type PartLine,
} from "../src/shared/document/fabrication.ts";
import { documentFrom } from "../src/shared/document/file.ts";
import { History } from "../src/shared/document/history.ts";
import {
  checkMarksProblem,
  createDocument,
  DEFAULT_STYLE,
  type Document,
  DocumentError,
  type DrawObject,
  isReserved,
  MAX_CHECK_MARKS,
} from "../src/shared/document/model.ts";
import {
  apply,
  applyAll,
  type Operation,
} from "../src/shared/document/operations.ts";
import { textOf } from "../src/shared/i18n.ts";

const rect = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  extra: Partial<DrawObject> = {},
) =>
  ({
    id,
    name: id,
    kind: "rect",
    transform: [1, 0, 0, 1, x, y],
    style: DEFAULT_STYLE,
    process: null,
    width,
    height,
    cornerRadius: 0,
    ...extra,
  }) as DrawObject;

const path = (id: string, d: string, extra: Partial<DrawObject> = {}) =>
  ({
    id,
    name: id,
    kind: "path",
    transform: [1, 0, 0, 1, 0, 0],
    style: DEFAULT_STYLE,
    process: null,
    d,
    ...extra,
  }) as DrawObject;

/**
 * A document of 200 × 200 mm with a layer that cuts, one that engraves and one that
 * scores, the objects on the layers that their keys name, and the groups given.
 */
function design(
  layers: { cut?: DrawObject[]; engrave?: DrawObject[]; score?: DrawObject[] },
  groups: string[] = [],
): Document {
  const operations: Operation[] = [
    { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
    {
      type: "add-layer",
      layer: {
        id: "engrave",
        name: "Engrave",
        visible: true,
        locked: false,
        process: "engrave-vector",
        objects: [],
      },
      index: 1,
    },
    {
      type: "add-layer",
      layer: {
        id: "score",
        name: "Score",
        visible: true,
        locked: false,
        process: "score",
        objects: [],
      },
      index: 2,
    },
    ...groups.map(
      (id): Operation => ({ type: "add-group", group: { id, name: id } }),
    ),
  ];
  for (const [layer, objects] of [
    ["layer-1", layers.cut ?? []],
    ["engrave", layers.engrave ?? []],
    ["score", layers.score ?? []],
  ] as const) {
    objects.forEach((object, index) => {
      operations.push({ type: "add-object", layer, index, object });
    });
  }
  return applyAll(createDocument({ width: 200, height: 200 }), operations)
    .document;
}

const placesOf = (document: Document, options = {}) =>
  checkDocument(document, [], options).map((finding) => [
    finding.kind,
    finding.places.map(({ key, x, y }) => [key, x, y]),
  ]);

/** A workspace of the tools on a document, and a call of a tool by its name. */
function workspace(document: Document, more: Partial<Workspace> = {}) {
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: () => {},
    ...more,
  };
  const call = (name: string, args: Record<string, unknown> = {}) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return tool.run(space, args as never) as Record<string, unknown>;
  };
  return { space, call };
}

describe("the check of many groups and findings", () => {
  /** So many stickers in rows, each a group of a print and its contour to cut. */
  function sheet(count: number): Document {
    const objects = Array.from({ length: count }, (_, at) => {
      const [x, y] = [(at % 50) * 12, Math.floor(at / 50) * 12];
      const group = `g${at}`;
      return [
        rect(`cut${at}`, x, y, 10, 10, { group, process: "cut" }),
        rect(`print${at}`, x + 1, y + 1, 8, 8, {
          group,
          process: "engrave-vector",
        }),
      ];
    }).flat();
    return applyAll(createDocument({ width: 600, height: 1200 }), [
      ...Array.from(
        { length: count },
        (_, at): Operation => ({
          type: "add-group",
          group: { id: `g${at}`, name: `Sticker ${at}` },
        }),
      ),
      ...objects.map(
        (object, index): Operation => ({
          type: "add-object",
          layer: "layer-1",
          index,
          object,
        }),
      ),
    ]).document;
  }

  it("finds the groups that lie on each other, in their order, among many apart", () => {
    // Three of them go onto the first, one beside the other from the right, whose own
    // print keeps to its corner.
    const onto = (
      id: string,
      x: number,
      y: number,
      size: number,
    ): Operation => ({
      type: "update-object",
      id,
      patch: { width: size, height: size, transform: [1, 0, 0, 1, x, y] },
    });
    const moved = applyAll(sheet(300), [
      onto("print0", 0.5, 0.5, 0.6),
      ...[200, 20, 70].flatMap((at, step) => [
        onto(`cut${at}`, 7 - 2.5 * step, 4, 1.5),
        onto(`print${at}`, 7.2 - 2.5 * step, 4.2, 1),
      ]),
    ]).document;
    const overlaps = checkDocument(moved).filter(
      (finding) => finding.kind === "overlap",
    );
    assert.deepEqual(
      overlaps.flatMap((finding) => finding.places.map((place) => place.key)),
      ["overlap:g0+g20", "overlap:g0+g70", "overlap:g0+g200"],
    );
    assert.deepEqual(
      checkDocument(sheet(300)).filter((each) => each.kind === "overlap"),
      [],
    );
  });

  it("lets thousands of findings stand, and shows them again, at once", () => {
    const loose = applyAll(createDocument({ width: 600, height: 400 }), [
      { type: "update-layer", id: "layer-1", patch: { process: "none" } },
      ...Array.from(
        { length: MAX_CHECK_MARKS },
        (_, at): Operation => ({
          type: "add-object",
          layer: "layer-1",
          index: at,
          object: rect(
            `r${at}`,
            (at % 100) * 5,
            Math.floor(at / 100) * 5,
            3,
            3,
          ),
        }),
      ),
    ]).document;
    const { findings } = checkReport(loose);
    const keys = keysOf(findings);
    assert.equal(keys.length, MAX_CHECK_MARKS);
    const stands = applyAll(
      loose,
      acknowledgeEdit(loose, keys, findings)?.operations ?? [],
    ).document;
    const { findings: open, accepted } = checkReport(stands);
    assert.deepEqual(open, []);
    const shown = restoreEdit(stands, keys.slice(1), accepted);
    const after = applyAll(stands, shown?.operations ?? []).document;
    assert.deepEqual(after.check?.accepted, keys.slice(0, 1));
    assert.equal(after.check?.places?.length, 1);
  });

  it("keeps a finding across the devices standing once the design moves", () => {
    const design = applyAll(
      createDocument({ width: 330, height: 420, machine: "o1" }),
      [
        rect("print", 20, 20, 50, 50, { process: "print-and-cut" }),
        rect("cut", 20, 20, 60, 60, { process: "cut" }),
      ].map(
        (object, index): Operation => ({
          type: "add-object",
          layer: "layer-1",
          index,
          object,
        }),
      ),
    ).document;
    const thick: Document = {
      ...design,
      workflow: { cutters: ["c1"] },
      assembly: { parts: {}, thickness: 5 },
    };
    const found = checkDocument(thick);
    assert.deepEqual(keysOf(found), ["too-thick:0:c1"]);
    const stands = applyAll(
      thick,
      acknowledgeEdit(thick, keysOf(found), found)?.operations ?? [],
    ).document;
    const moved = applyAll(
      stands,
      ["print", "cut"].map((id) => ({
        type: "update-object",
        id,
        patch: { transform: [1, 0, 0, 1, 80, 90] },
      })),
    ).document;
    assert.deepEqual(checkDocument(moved), []);
    // The step of a plate that the drawing hasn't is of no use.
    const none = acknowledgeEdit(thick, ["too-thick:4:c1"]);
    assert.deepEqual(none?.operations, [{ type: "set-check", check: null }]);
  });

  it("calls no straight cut a part too small", () => {
    const cut = (object: DrawObject) =>
      checkDocument(
        applyAll(createDocument({ width: 100, height: 100 }), [
          {
            type: "update-layer",
            id: "layer-1",
            patch: { process: "cut", cutMode: "kiss" },
          },
          { type: "add-object", layer: "layer-1", index: 0, object },
        ]).document,
      ).map((finding) => finding.kind);
    assert.deepEqual(cut(path("base", "M20 20 H40")), []);
    assert.ok(cut(path("speck", "M20 20 h0.2 v0.2 h-0.2 Z")).includes("tiny"));
  });
});

describe("the places of the check", () => {
  it("finds parts of different layers that lie on each other, each with its place", () => {
    // A cut square and an engraved square of a group of their own that crosses it.
    const document = design(
      {
        cut: [rect("plate", 10, 10, 40, 40)],
        engrave: [rect("logo", 40, 20, 20, 10, { group: "group-1" })],
      },
      ["group-1"],
    );
    assert.deepEqual(placesOf(document), [
      ["overlap", [["overlap:group-1+plate", 50, 20]]],
    ]);
    const [overlap] = checkDocument(document);
    assert.deepEqual(overlap?.ids, ["logo", "plate"]);
    assert.equal(overlap?.severity, "warning");
    // An engraving of no group lies on whatever it lies on, as the lines of a dial do.
    const loose = design({
      cut: [rect("plate", 10, 10, 40, 40)],
      engrave: [rect("logo", 40, 20, 20, 10)],
    });
    assert.deepEqual(placesOf(loose), []);
  });

  it("finds parts to cut nearer than the gap, but not holes in a part", () => {
    const document = design({
      cut: [
        rect("left", 10, 10, 20, 20),
        rect("right", 30.5, 10, 20, 20),
        rect("hole", 15, 15, 5, 5),
        rect("far", 100, 100, 20, 20),
        // Two squares that share an edge share a line, which the check says apart.
        rect("next", 120, 100, 20, 20),
      ],
    });
    assert.deepEqual(placesOf(document), [
      ["too-close", [["too-close:left+right", 30.3, 10]]],
      ["double-line", [["double-line:far+next", 120, 110]]],
    ]);
    // With a gap of its own, nearer ones only.
    assert.deepEqual(placesOf(document, { gap: 0.4 }), [
      ["double-line", [["double-line:far+next", 120, 110]]],
    ]);
    assert.equal(checkDocument(document)[0]?.size, 1);
  });

  it("finds a group that lies wholly on another, but not in a hole of it", () => {
    const frame = path("frame", "M0 0 H60 V60 H0 Z M10 10 H50 V50 H10 Z", {
      group: "group-1",
    });
    const document = design(
      {
        cut: [
          frame,
          rect("on", 2, 2, 4, 4, { group: "group-2" }),
          rect("in", 20, 20, 10, 10, { group: "group-3" }),
          rect("under", 100, 100, 50, 50, { group: "group-4" }),
          rect("over", 110, 110, 10, 10, { group: "group-5" }),
          rect("beside", 160, 100, 10, 10, { group: "group-6" }),
        ],
      },
      ["group-1", "group-2", "group-3", "group-4", "group-5", "group-6"],
    );
    assert.deepEqual(placesOf(document), [
      [
        "overlap",
        [
          ["overlap:group-1+group-2", 2, 2],
          ["overlap:group-4+group-5", 110, 110],
        ],
      ],
    ]);
    // The other way round in the list, the inner one still comes first.
    const turned = design(
      {
        cut: [
          rect("over", 110, 110, 10, 10, { group: "group-5" }),
          rect("under", 100, 100, 50, 50, { group: "group-4" }),
        ],
      },
      ["group-5", "group-4"],
    );
    assert.deepEqual(checkDocument(turned)[0]?.ids, ["over", "under"]);
    // Groups whose outlines to cut cross are a crossing already.
    const crossing = design(
      {
        cut: [
          rect("one", 10, 10, 20, 20, { group: "group-1" }),
          rect("two", 20, 20, 20, 20, { group: "group-2" }),
        ],
      },
      ["group-1", "group-2"],
    );
    assert.deepEqual(placesOf(crossing), [
      ["crossing", [["crossing:one+two", 30, 20]]],
    ]);
  });

  it("gives the place of each kind of finding where it lies", () => {
    const document = design({
      cut: [
        rect("out", 190, 10, 20, 20),
        path("open", "M10 10 L30 10 L30 30"),
        rect("twin", 50, 50, 10, 10),
        rect("twin-2", 50, 50, 10, 10),
        rect("tiny", 100, 100, 0.2, 0.2),
        // Two bars with a slit between them narrower than the kerf.
        path("comb", "M120 120 H140 V140 H120 Z M120 140.05 H140 V160 H120 Z"),
      ],
    });
    assert.deepEqual(placesOf(document), [
      ["outside", [["outside:out", 200, 20]]],
      ["open-cut", [["open-cut:open", 30, 30]]],
      ["duplicate", [["duplicate:twin+twin-2", 55, 55]]],
      ["too-fine", [["too-fine:comb", 140, 140]]],
      ["tiny", [["tiny:tiny", 100.1, 100.1]]],
    ]);
    // A text without the outlines of its letters has no box, and so no place.
    const words = applyAll(createDocument(), [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "words",
          name: "words",
          kind: "text",
          transform: [1, 0, 0, 1, 30, 26],
          style: DEFAULT_STYLE,
          process: null,
          text: "Probe",
          fontFamily: "Inter",
          fontSize: 12,
        },
      },
    ]).document;
    assert.deepEqual(checkDocument(words)[0]?.places, [
      { key: "no-process:words", ids: ["words"] },
    ]);
  });
});

describe("what the check keeps from one check to the next", () => {
  /** Two squares that share a side, a strip finer than the kerf and two that cross. */
  const drawing = (x: number) =>
    design({
      cut: [
        rect("left", 10, 10, 20, 20),
        rect("right", x, 10, 20, 20),
        path("strip", "M100 10 H130 V10.05 H100 Z"),
        rect("one", 10, 100, 20, 20),
        rect("two", 20, 110, 20, 20),
      ],
    });

  it("finds the same in a copy, as a worker gets it, though the last answer was changed", () => {
    const first = placesOf(drawing(30));
    assert.deepEqual(
      first.map(([kind]) => kind),
      ["double-line", "crossing", "too-fine", "tiny"],
    );
    // What a check gives is its own: changing it changes nothing that the next finds.
    for (const finding of checkReport(drawing(30)).findings) {
      for (const place of finding.places) {
        (place as { x: number }).x = -1;
      }
      (finding.ids as string[]).push("changed");
    }
    assert.deepEqual(placesOf(structuredClone(drawing(30))), first);
  });

  it("gives a copy of an object the box of the object, and a moved one its own, each a box of its own", () => {
    const plate = rect("plate", 10, 10, 40, 30);
    const box = boxOf(plate);
    assert.deepEqual(box, { x: 10, y: 10, width: 40, height: 30 });
    // Each gets a box of its own, which it may change.
    (box as { x: number }).x = -1;
    assert.deepEqual(boxOf(structuredClone(plate)), {
      x: 10,
      y: 10,
      width: 40,
      height: 30,
    });
    assert.deepEqual(boxOf({ ...plate, transform: [1, 0, 0, 1, 15, 10] }), {
      x: 15,
      y: 10,
      width: 40,
      height: 30,
    });
  });

  it("finds anew where the drawing changed, and again after other drawings", () => {
    const first = placesOf(drawing(30));
    // The right square moved away: its side is no longer shared.
    const apart = placesOf(drawing(60));
    assert.deepEqual(
      apart.map(([kind]) => kind),
      ["crossing", "too-fine", "tiny"],
    );
    // More drawings than the check keeps the answers of, then the first again.
    for (const x of [61, 62, 63, 64, 65]) {
      placesOf(drawing(x));
    }
    assert.deepEqual(placesOf(drawing(30)), first);
  });
});

describe("the areas kept free", () => {
  const area = rect("clamp", 0, 0, 30, 30, { helper: true, reserved: true });

  it("are helpers that keep what they cover free, on any layer, shown or hidden", () => {
    assert.ok(isReserved(area));
    assert.ok(!isReserved({ ...area, helper: false }));
    assert.ok(!isReserved(rect("plain", 0, 0, 1, 1, { helper: true })));
    assert.throws(
      () => design({ cut: [{ ...area, helper: false }] }),
      /An area that the object clamp keeps free is never made: it is a helper as well\./,
    );
    assert.throws(
      () => design({ cut: [{ ...area, reserved: "yes" as never }] }),
      DocumentError,
    );
    const document = design({
      engrave: [area],
      cut: [
        // Before the area by its id, so that the pair names it second.
        rect("a-edge", 0, 30.5, 10, 10),
        rect("on", 20, 20, 20, 20),
        rect("near", 30.5, 0, 10, 10),
        rect("inside", 10, 10, 5, 5),
        rect("free", 100, 100, 10, 10),
      ],
    });
    const hidden = applyAll(document, [
      { type: "update-layer", id: "engrave", patch: { visible: false } },
    ]).document;
    for (const each of [document, hidden]) {
      assert.deepEqual(
        placesOf(each).filter(([kind]) => kind === "reserved"),
        [
          [
            "reserved",
            [
              ["reserved:a-edge+clamp", 0, 30.3],
              ["reserved:clamp+on", 30, 20],
              ["reserved:clamp+near", 30.3, 0],
              ["reserved:clamp+inside", 10, 10],
            ],
          ],
        ],
      );
    }
    assert.equal(checkDocument(document)[0]?.severity, "error");
    assert.deepEqual(
      reservedOutlines(document).map((line) => [line.id, line.part]),
      [["clamp", "clamp"]],
    );
    // A text kept free without the outlines of its letters keeps nothing free yet.
    assert.deepEqual(
      reservedOutlines({
        ...document,
        objects: {
          words: {
            id: "words",
            name: "words",
            kind: "text",
            transform: [1, 0, 0, 1, 0, 0],
            style: DEFAULT_STYLE,
            process: null,
            helper: true,
            reserved: true,
            text: "Probe",
            fontFamily: "Inter",
            fontSize: 12,
          },
        },
      }),
      [],
    );
  });

  it("find a part that lies around them, and take a picture by its frame", () => {
    const picture = {
      id: "photo",
      name: "photo",
      kind: "image",
      transform: [1, 0, 0, 1, 50, 50],
      style: DEFAULT_STYLE,
      process: null,
      width: 10,
      height: 10,
      src: "data:image/png;base64,AAAA",
      helper: true,
      reserved: true,
    } as DrawObject;
    const document = design({
      engrave: [
        picture,
        rect("other", 150, 150, 10, 10, { helper: true, reserved: true }),
      ],
      cut: [
        rect("around", 40, 40, 30, 30),
        // An L whose box meets the area kept free, but not the area.
        path("corner", "M140 140 H149 V170 H170 V179 H140 Z"),
      ],
    });
    assert.deepEqual(placesOf(document), [
      ["reserved", [["reserved:around+photo", 50, 50]]],
    ]);
    // Two areas kept free that lie on each other are no problem.
    const twice = design({
      engrave: [area, { ...area, id: "vice", name: "vice" }],
    });
    assert.deepEqual(placesOf(twice), []);
  });
});

describe("the findings that stand", () => {
  const document = design({
    cut: [rect("out", 190, 10, 20, 20), rect("over", 195, 50, 20, 20)],
  });

  it("are let stand by their keys, apart from the others, and shown again", () => {
    const [outside] = checkDocument(document);
    assert.deepEqual(keysOf([outside as Finding]), [
      "outside:out",
      "outside:over",
    ]);
    const edit = acknowledgeEdit(document, ["outside:out"]);
    assert.equal(edit?.label, "Leave a finding as it is");
    const after = applyAll(document, edit?.operations ?? []).document;
    assert.deepEqual(after.check, { accepted: ["outside:out"] });
    const report = checkReport(after);
    assert.deepEqual(
      report.findings.map((finding) => finding.ids),
      [["over"]],
    );
    assert.deepEqual(
      report.accepted.map((finding) => finding.ids),
      [["out"]],
    );
    assert.equal(acceptedCount(after), 1);
    assert.equal(acknowledgeEdit(after, ["outside:out"]), null);
    assert.equal(
      acknowledgeEdit(after, ["outside:out", "outside:over", "outside:gone"])
        ?.label,
      "Leave findings as they are",
    );
    // Keys of objects that went are of no use any more.
    const both = applyAll(
      after,
      acknowledgeEdit(after, ["outside:over", "outside:gone"])?.operations ??
        [],
    ).document;
    assert.deepEqual(both.check, {
      accepted: ["outside:out", "outside:over"],
    });
    assert.equal(restoreEdit(document), null);
    assert.equal(restoreEdit(both, ["outside:gone"]), null);
    const one = restoreEdit(both, ["outside:over"]);
    assert.equal(one?.label, "Show findings again");
    assert.deepEqual(applyAll(both, one?.operations ?? []).document.check, {
      accepted: ["outside:out"],
    });
    // All of them again, which leaves no marks.
    const all = applyAll(both, restoreEdit(both)?.operations ?? []).document;
    assert.equal(all.check, undefined);
    assert.ok(!("check" in all));
  });

  it("stand by their places too, where their objects are drawn anew", () => {
    const [outside] = checkDocument(document);
    const edit = acknowledgeEdit(
      document,
      ["outside:out"],
      [outside as Finding],
    );
    const after = applyAll(document, edit?.operations ?? []).document;
    assert.deepEqual(after.check, {
      accepted: ["outside:out"],
      places: [{ kind: "outside", x: 200, y: 20 }],
    });
    // A tool draws the line anew, with another id, in the same place or a little off.
    const redrawn = (by: number) =>
      applyAll(after, [
        { type: "remove-object", id: "out" },
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: rect("again", 190 + by, 10, 20, 20),
        },
      ]).document;
    assert.deepEqual(
      checkReport(redrawn(1.5)).accepted.map((finding) => finding.ids),
      [["again"]],
    );
    assert.deepEqual(
      checkReport(redrawn(1.5)).findings.map((finding) => finding.ids),
      [["over"]],
    );
    // Moved farther than the tolerance, or a finding of another kind there, it shows.
    assert.deepEqual(
      checkReport(redrawn(3)).findings.map((finding) => finding.ids),
      [["again", "over"]],
    );
    // A place that stands already is kept once; another key at the same place adds none.
    const twice = acknowledgeEdit(
      after,
      ["outside:over"],
      [
        ...checkReport(after).findings,
        {
          ...(outside as Finding),
          places: [{ key: "outside:over", ids: ["over"], x: 200.5, y: 20 }],
        },
      ],
    );
    assert.deepEqual(
      applyAll(after, twice?.operations ?? []).document.check?.places,
      [
        { kind: "outside", x: 200, y: 20 },
        { kind: "outside", x: 205, y: 60 },
      ],
    );
    // A place of no point, as of an object on a hidden layer, can't stand by it.
    assert.deepEqual(
      applyAll(
        document,
        acknowledgeEdit(
          document,
          ["hidden:out"],
          [
            {
              kind: "hidden",
              severity: "info",
              ids: ["out"],
              places: [{ key: "hidden:out", ids: ["out"] }],
            },
          ],
        )?.operations ?? [],
      ).document.check,
      { accepted: ["hidden:out"] },
    );
    // The key of an object that went stays out, but its place stands.
    assert.deepEqual(
      applyAll(
        document,
        acknowledgeEdit(
          document,
          ["outside:gone"],
          [
            {
              kind: "outside",
              severity: "error",
              ids: ["gone"],
              places: [{ key: "outside:gone", ids: ["gone"], x: 5, y: 6 }],
            },
          ],
        )?.operations ?? [],
      ).document.check,
      { places: [{ kind: "outside", x: 5, y: 6 }] },
    );
    // Shown again by its key, its place goes too, and the object drawn anew shows.
    const report = checkReport(redrawn(1));
    const shown = restoreEdit(redrawn(1), ["outside:again"], report.accepted);
    const back = applyAll(redrawn(1), shown?.operations ?? []).document;
    // The key of the object that went stays until the next finding is let stand.
    assert.deepEqual(back.check, { accepted: ["outside:out"] });
    assert.deepEqual(
      checkReport(back).findings.map((finding) => finding.ids),
      [["again", "over"]],
    );
    // Without the findings, a key alone takes no place away; all of them take all.
    assert.equal(restoreEdit(redrawn(1), ["outside:again"]), null);
    assert.equal(
      applyAll(redrawn(1), restoreEdit(redrawn(1))?.operations ?? []).document
        .check,
      undefined,
    );
    // The key of a finding gone, with its place left, keeps the place.
    const kept = applyAll(
      after,
      restoreEdit(after, ["outside:out"])?.operations ?? [],
    ).document;
    assert.deepEqual(kept.check, {
      places: [{ kind: "outside", x: 200, y: 20 }],
    });
  });

  it("come with a file as it is put in, and stay in its project file", () => {
    const empty = createDocument({ width: 200, height: 200 });
    const cutting = applyAll(empty, [
      { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
    ]).document;
    const operations: Operation[] = [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: path("open", "M10 10 L30 10 L30 30"),
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 1,
        object: rect("out", 190, 10, 20, 20),
      },
    ];
    const marked = withSource(cutting, operations);
    assert.equal(marked.length, 3);
    const after = applyAll(cutting, marked).document;
    assert.deepEqual(after.check, { source: ["open-cut:open"] });
    // What lies beyond the artboard is the agent's to move, whoever put it there.
    const found = checkDocument(after);
    assert.deepEqual(
      found.map((finding) => [finding.kind, finding.source]),
      [
        ["outside", undefined],
        ["open-cut", true],
      ],
    );
    // What brings no finding of its own brings no marks.
    const square: Operation[] = [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: rect("square", 10, 10, 20, 20),
      },
    ];
    assert.deepEqual(withSource(cutting, square), square);
    assert.deepEqual(withSource(cutting, []), []);
    assert.deepEqual(sourceKeys(after, []), []);
    // On a layer that scores, a file brings what it would where the user has it cut.
    const scoring = applyAll(empty, [
      { type: "update-layer", id: "layer-1", patch: { process: "score" } },
    ]).document;
    assert.deepEqual(
      applyAll(scoring, withSource(scoring, operations)).document.check,
      { source: ["open-cut:open"] },
    );
    // The same kind as the file's, but the agent's own, is a finding apart.
    const more = applyAll(after, [
      {
        type: "add-object",
        layer: "layer-1",
        index: 2,
        object: path("line", "M10 50 L30 50 L30 70"),
      },
    ]).document;
    assert.deepEqual(
      checkDocument(more)
        .filter((finding) => finding.kind === "open-cut")
        .map((finding) => [finding.ids, finding.source]),
      [
        [["open"], true],
        [["line"], undefined],
      ],
    );
    const opened = documentFrom(JSON.parse(JSON.stringify(after)));
    assert.deepEqual(opened.check, after.check);
    // A second file adds its marks to those there are, and leaves those let stand.
    const stood = applyAll(
      after,
      acknowledgeEdit(after, ["outside:out"])?.operations ?? [],
    ).document;
    const second = applyAll(
      stood,
      withSource(stood, [
        {
          type: "add-object",
          layer: "layer-1",
          index: 2,
          object: path("hook", "M60 60 L80 60 L80 80"),
        },
      ]),
    ).document;
    assert.deepEqual(second.check, {
      accepted: ["outside:out"],
      source: ["open-cut:open", "open-cut:hook"],
    });
  });

  it("come with a file on a layer of its own that has no process yet", () => {
    const empty = createDocument({ width: 200, height: 200 });
    const operations: Operation[] = [
      {
        type: "add-layer",
        layer: {
          id: "drawing",
          name: "Muster",
          visible: true,
          locked: false,
          process: "none",
          objects: [],
        },
        index: 1,
      },
      {
        type: "add-object",
        layer: "drawing",
        index: 0,
        object: rect("one", 10, 10, 30, 30),
      },
      {
        type: "add-object",
        layer: "drawing",
        index: 1,
        object: rect("two", 30, 30, 30, 20),
      },
    ];
    const after = applyAll(empty, withSource(empty, operations)).document;
    assert.deepEqual(after.check, { source: ["crossing:one+two"] });
    // Parts of the file nearer to each other than the gap, as gears that mesh are, are
    // the file's as well; the parts already there are not.
    const near: Operation[] = [
      {
        type: "add-object",
        layer: "drawing",
        index: 2,
        object: rect("three", 100, 10, 30, 30),
      },
      {
        type: "add-object",
        layer: "drawing",
        index: 3,
        object: rect("four", 130.5, 10, 30, 30),
      },
    ];
    const both = applyAll(after, withSource(after, near)).document;
    assert.deepEqual(both.check, {
      source: ["crossing:one+two", "too-close:four+three"],
    });
    const placed = applyAll(after, [
      {
        type: "add-object",
        layer: "drawing",
        index: 2,
        object: rect("three", 100, 10, 30, 30),
      },
    ]).document;
    assert.deepEqual(
      withSource(placed, [near[1] as Operation]).filter(
        (operation) => operation.type === "set-check",
      ),
      [],
    );
    // Once the user has the layer cut, the crossing it brought is the file's.
    const cut = applyAll(after, [
      { type: "update-layer", id: "drawing", patch: { process: "cut" } },
    ]).document;
    assert.deepEqual(
      checkDocument(cut)
        .filter((finding) => finding.kind === "crossing")
        .map((finding) => [finding.ids, finding.source]),
      [[["one", "two"], true]],
    );
  });

  it("are lists of keys that a file can't spoil", () => {
    assert.equal(checkMarksProblem({}), null);
    assert.equal(checkMarksProblem({ accepted: ["a:b"], source: [] }), null);
    assert.equal(
      checkMarksProblem({ places: [{ kind: "off-material", x: 1, y: -2 }] }),
      null,
    );
    for (const wrong of [
      null,
      "keys",
      { accepted: "a:b" },
      { source: [""] },
      { source: [7] },
      { accepted: ["x".repeat(401)] },
      { accepted: Array.from({ length: MAX_CHECK_MARKS + 1 }, () => "a:b") },
      { places: "here" },
      { places: [null] },
      { places: [{ kind: "", x: 1, y: 2 }] },
      { places: [{ kind: "x".repeat(41), x: 1, y: 2 }] },
      { places: [{ kind: "outside", x: Number.NaN, y: 2 }] },
      { places: [{ kind: "outside", x: 1 }] },
      {
        places: Array.from({ length: MAX_CHECK_MARKS + 1 }, () => ({
          kind: "outside",
          x: 1,
          y: 2,
        })),
      },
    ]) {
      assert.match(checkMarksProblem(wrong) as string, /lists of at most/);
    }
    assert.throws(
      () =>
        apply(createDocument(), {
          type: "set-check",
          check: { accepted: [""] },
        }),
      /The marks of the check are wrong/,
    );
    // An undo takes the marks back as they were.
    const marked = apply(createDocument(), {
      type: "set-check",
      check: { accepted: ["a:b"] },
    });
    assert.deepEqual(marked.inverse, { type: "set-check", check: null });
    assert.deepEqual(
      apply(marked.document, { type: "set-check", check: null }).inverse,
      { type: "set-check", check: { accepted: ["a:b"] } },
    );
  });
});

describe("the check of an agent's work", () => {
  const before = design({ cut: [rect("far", 300, 10, 20, 10)] });

  it("tells the agent what the laser makes otherwise than the canvas shows it, and what helps", () => {
    const drawn = (
      id: string,
      process: "engrave-vector" | "score",
      more: Record<string, unknown>,
      x: number,
    ) => ({
      type: "add-object" as const,
      layer: "layer-1",
      index: 1,
      object: {
        ...rect(id, x, 100, 5, 5),
        process,
        ...more,
      } as unknown as DrawObject,
    });
    const after = applyAll(before, [
      drawn(
        "frame",
        "engrave-vector",
        { style: { fill: null, stroke: "#000000", strokeWidth: 2 } },
        10,
      ),
      drawn(
        "ground",
        "engrave-vector",
        { style: { fill: "#ffffff", stroke: null, strokeWidth: 0 } },
        30,
      ),
      drawn(
        "photo",
        "score",
        { kind: "image", src: "data:image/png;base64,AAAA" },
        50,
      ),
    ]).document;
    const said = reviewPrompt(newProblems(before, after), after);
    assert.match(
      said,
      /frame \(frame\) is a line to engrave drawn 1 mm wide or wider.*outline_stroke.*\[wide-line:frame\]/,
    );
    assert.match(
      said,
      /ground \(ground\) is a white or light area to engrave.*combine_shapes.*\[light-area:ground\]/,
    );
    assert.match(
      said,
      /photo \(photo\) is a picture to be cut or scored.*\[picture-line:photo\]/,
    );
  });

  it("finds only the new problems that spoil a part, each with its new places", () => {
    assert.deepEqual(newProblems(before, before), []);
    // The part beyond the artboard was there before; a hidden layer is a note.
    const after = applyAll(before, [
      {
        type: "add-object",
        layer: "layer-1",
        index: 1,
        object: rect("over", 190, 10, 20, 10),
      },
      { type: "update-layer", id: "score", patch: { visible: false } },
    ]).document;
    const found = newProblems(before, after);
    assert.deepEqual(
      found.map((each) => [each.kind, each.ids, each.places.length]),
      [["outside", ["over"], 1]],
    );
    assert.equal(
      reviewPrompt(found, after),
      "Promptline checked the drawing for the machine after your changes and found new problems:\n- over (over) lies beyond the artboard at 200, 15 mm [outside:over]\nWhere one is a slip, fix it with the tools of Promptline and look at its place with render_preview and a region around it. Where it is meant so, such as what the user asked for, a test shape that reaches beyond the artboard, or what their own file already had, leave it as it is: call acknowledge_findings with its key and say so in one sentence. Don't change anything else.",
    );
    // What the agent heard of once, or let stand, never comes back.
    assert.deepEqual(
      newProblems(before, after, [], new Set(["outside:over"])),
      [],
    );
    const stood = applyAll(
      after,
      acknowledgeEdit(after, ["outside:over"])?.operations ?? [],
    ).document;
    assert.deepEqual(newProblems(before, stood), []);
    assert.deepEqual(newProblems(after, stood), []);
    // Nor what came with a file.
    const imported = applyAll(
      before,
      withSource(before, [
        {
          type: "add-object",
          layer: "layer-1",
          index: 1,
          object: path("open", "M10 10 L30 10 L30 30"),
        },
      ]),
    ).document;
    assert.deepEqual(newProblems(before, imported), []);
  });

  it("names each kind of problem and its places, the first of many", () => {
    const said = (problem: Partial<Finding>) =>
      reviewPrompt(
        [
          {
            severity: "warning",
            ids: ["gone", "other"],
            places: [{ key: "k", ids: ["gone"] }],
            ...problem,
          } as Finding,
        ],
        before,
      ).split("\n")[1];
    assert.deepEqual(
      [
        said({ kind: "open-cut" }),
        said({ kind: "duplicate" }),
        said({ kind: "beyond-machine", machine: "xTool X1" }),
        said({
          kind: "not-offered",
          machine: "xTool X1",
          process: "print-and-cut",
        }),
        said({ kind: "double-line" }),
        said({
          kind: "double-line",
          places: [{ key: "k", ids: ["far", "gone"] }],
        }),
        said({ kind: "crossing" }),
        said({
          kind: "crossing",
          places: [{ key: "k", ids: ["far", "gone"] }],
        }),
        said({ kind: "unsafe-material", material: "PVC 3 mm" }),
        said({ kind: "too-fine", size: 0.1 }),
        said({ kind: "tiny" }),
        said({ kind: "off-blank" }),
        said({
          kind: "reserved",
          size: 1,
          places: [{ key: "k", ids: ["far", "gone"] }],
        }),
        said({ kind: "overlap" }),
        said({
          kind: "too-close",
          size: 1,
          places: [{ key: "k", ids: ["far", "gone"], x: 1, y: 2 }],
        }),
        said({
          kind: "mark-covered",
          size: 40,
          places: [{ key: "k", ids: ["far", "gone", "other"] }],
        }),
        said({
          kind: "mark-upside-down",
          size: 180,
          places: [{ key: "k", ids: ["far", "gone"] }],
        }),
      ],
      [
        "- gone is an open line on a layer that cuts [k]",
        "- gone lie exactly on each other and would be cut or engraved twice [k]",
        "- gone reaches beyond the working area of the xTool X1 [k]",
        "- gone has the process print-and-cut, which the xTool X1 doesn't offer [k]",
        "- gone has lines on each other, which the machine would follow twice: normalize_paths takes them away [k]",
        "- far (far) and gone share a line, which the machine would follow twice [k]",
        "- gone has outlines to cut that cross each other, so that it comes out in pieces: join the letters of a text with weld_letters, unite the parts of a path [k]",
        "- far (far) and gone cross each other as parts to cut, so that both come out in pieces [k]",
        "- The drawing is made of PVC 3 mm, which no laser may burn: it gives off toxic gas, eats the machine or catches fire. Tell the user, and propose another material or the C1 [k]",
        "- gone has a detail or a gap narrower than 0.1 mm, which the laser burns away [k]",
        "- gone is a part smaller than 0.5 mm, which the laser doesn't cut cleanly [k]",
        "- gone lies off the blank of a plate of two sides, so that it lands beside the part once the blank is turned over [k]",
        "- far (far) lies on the area kept free gone, or nearer to it than 1 mm [k]",
        "- gone lie on each other: the parts overlap [k]",
        "- far (far) and gone lie nearer than 1 mm to each other, too close to cut apart at 1, 2 mm [k]",
        "- far (far) on gone is 40 % covered by other once the piece is assembled: move the mark to a free place of its face, or move that part [k]",
        "- far (far) stands on its head on gone, a wall of the assembled piece: turn it half round (transform_objects rotate: 180), or turn the part with place_parts [k]",
      ],
    );
    const many = reviewPrompt(
      [
        {
          kind: "outside",
          severity: "error",
          ids: [],
          places: Array.from({ length: 11 }, (_, index) => ({
            key: `outside:p${index}`,
            ids: [`p${index}`],
          })),
        },
      ],
      before,
    ).split("\n");
    assert.equal(many.length, 11);
    assert.equal(many[9], "- and 3 more of the kind outside");
    assert.equal(
      chatEventHtml({ type: "review", count: 2 }, textOf("de")),
      '<li class="message note">Die Prüfung von Promptline fand 2 neue Probleme; der Assistent behebt sie oder lässt, was so gewollt ist.</li>',
    );
  });
});

describe("the list of the check", () => {
  it("shows the place of a finding, where it came from, and what stands", () => {
    const text = textOf("de");
    const document = design({ cut: [rect("out", 190, 10, 20, 20)] });
    const findings: Finding[] = [
      {
        kind: "outside",
        severity: "error",
        ids: ["a", "b"],
        places: [
          { key: "outside:a", ids: ["a"], x: 1, y: 2 },
          { key: "outside:b", ids: ["b"] },
        ],
      },
      {
        kind: "open-cut",
        severity: "warning",
        ids: ["c"],
        places: [{ key: "open-cut:c", ids: ["c"] }],
        source: true,
      },
      {
        kind: "hidden",
        severity: "info",
        ids: ["d"],
        layer: "layer-1",
        places: [{ key: "hidden:d", ids: ["d"] }],
      },
    ];
    const html = checkListHtml(findings, document, text, "de", {
      accepted: 3,
      shown: { finding: 0, place: 1 },
    });
    assert.match(html, /<span class="place">Stelle 2 von 2<\/span>/);
    assert.match(
      html,
      /<span class="source" title="War schon so in der Datei oder Vorlage, die eingefügt wurde">In der Vorlage<\/span>/,
    );
    // Two findings may stand; a note of a layer stays until the layer changes.
    assert.equal(html.match(/data-accept=/g)?.length, 2);
    assert.match(
      html,
      /<p class="accepted">3 Befunde als in Ordnung markiert\. <button type="button" class="restore" data-restore>Wieder zeigen<\/button><\/p>$/,
    );
    // A place alone isn't counted, nor that of another finding.
    assert.doesNotMatch(
      checkListHtml(findings, document, text, "de", {
        shown: { finding: 1, place: 0 },
      }),
      /class="place"/,
    );
    assert.match(
      checkListHtml([], document, text, "de", { accepted: 1 }),
      /^<p class="ready">Bereit für xTool Studio: nichts zu beheben\.<\/p><p class="accepted">1 Befund/,
    );
    assert.equal(
      checkListHtml([], document, text),
      '<p class="ready">Bereit für xTool Studio: nichts zu beheben.</p>',
    );
    // An object on two areas kept free is one object, without the areas.
    assert.match(
      checkListHtml(
        [
          {
            kind: "reserved",
            severity: "error",
            ids: ["part", "clamp", "screw"],
            size: 1,
            places: [
              { key: "reserved:clamp+part", ids: ["part", "clamp"] },
              { key: "reserved:part+screw", ids: ["part", "screw"] },
            ],
          },
        ],
        document,
        text,
        "de",
      ),
      /1 Objekt liegt auf einer freigehaltenen Fläche oder näher als 1 mm daran: Schieb es weg\./,
    );
  });
});

describe("the places that the list shows", () => {
  it("zoom to the objects of a place, or around the place of large ones", () => {
    const small = { x: 0, y: 0, width: 30, height: 40 };
    assert.deepEqual(placeBox(small, [5, 5]), small);
    assert.deepEqual(placeBox(small, null), small);
    assert.deepEqual(
      placeBox({ x: 0, y: 0, width: 300, height: 20 }, [100, 10]),
      { x: 80, y: -10, width: PLACE_VIEW, height: PLACE_VIEW },
    );
    assert.deepEqual(placeBox(null, [100, 10]), {
      x: 80,
      y: -10,
      width: 40,
      height: 40,
    });
    assert.equal(placeBox(null, null), null);
  });

  it("go from the first place of a finding to the next, and round again", () => {
    assert.deepEqual(nextPlace(undefined, 2, 3), { finding: 2, place: 0 });
    assert.deepEqual(nextPlace({ finding: 2, place: 0 }, 2, 3), {
      finding: 2,
      place: 1,
    });
    assert.deepEqual(nextPlace({ finding: 2, place: 2 }, 2, 3), {
      finding: 2,
      place: 0,
    });
    assert.deepEqual(nextPlace({ finding: 1, place: 2 }, 2, 3), {
      finding: 2,
      place: 0,
    });
  });
});

describe("how near parts come", () => {
  const line = (
    id: string,
    part: string,
    points: [number, number][],
    closed = false,
  ) => ({ id, part, points, closed }) as PartLine;

  it("measures the least distance of each pair of parts, and where they cross", () => {
    const found = approaches(
      [
        line("a", "one", [
          [0, 0],
          [10, 0],
        ]),
        line("b", "two", [
          [0, 0.5],
          [10, 0.5],
        ]),
        line("c", "two", [
          [5, -1],
          [5, 1],
        ]),
        line("d", "one", [
          [0, 0.2],
          [10, 0.2],
        ]),
        line("e", "three", [
          [50, 50],
          [60, 50],
        ]),
      ],
      1,
    );
    assert.deepEqual(
      found
        .map(({ ids, distance, crossing, at }) => [
          ids.join("+"),
          Math.round(distance * 100) / 100,
          crossing,
          at.map((value) => Math.round(value * 100) / 100),
        ])
        .sort(),
      [
        ["a+b", 0.5, false, [0, 0.25]],
        ["a+c", 0, true, [5, 0]],
        ["b+d", 0.3, false, [0, 0.35]],
        ["c+d", 0, true, [5, 0.2]],
      ],
    );
  });

  it("keeps the nearest place of a pair, and its crossing once found", () => {
    const found = approaches(
      [
        line("a", "one", [
          [0, 0],
          [10, 0],
          [20, 0],
          [30, 0],
        ]),
        line("b", "two", [
          [0, 0.8],
          [10, 0.3],
          [20, 0.6],
          [25, -1],
          [26, 0.9],
        ]),
      ],
      1,
    );
    assert.deepEqual(
      found.map(({ distance, crossing }) => [distance, crossing]),
      [[0, true]],
    );
    const apart = approaches(
      [
        line("a", "one", [
          [0, 0],
          [10, 0],
          [20, 0],
        ]),
        line("b", "two", [
          [0, 0.8],
          [10, 0.3],
          [20, 0.9],
        ]),
      ],
      1,
    );
    assert.deepEqual(
      apart.map(({ distance }) => Math.round(distance * 10) / 10),
      [0.3],
    );
  });

  it("names the narrow place of each object and the object across it", () => {
    const spots = narrowSpots(
      [
        line(
          "upper",
          "upper",
          [
            [0, 0],
            [20, 0],
            [20, 10],
            [0, 10],
          ],
          true,
        ),
        line(
          "lower",
          "lower",
          [
            [0, 10.05],
            [20, 10.05],
            [20, 20],
            [0, 20],
          ],
          true,
        ),
      ],
      0.1,
    );
    assert.deepEqual(
      spots.map(({ id, other }) => [id, other]),
      [
        ["upper", "lower"],
        ["lower", "upper"],
      ],
    );
  });
});

describe("the tools of the check", () => {
  const document = design(
    {
      cut: [
        rect("out", 190, 10, 20, 20),
        rect("left", 10, 10, 20, 20, { group: "pair" }),
        rect("right", 30.5, 10, 20, 20),
      ],
    },
    ["pair"],
  );

  it("list each finding with its places and the gap, and those let stand on request", async () => {
    const { call } = workspace(document);
    const checked = (await call("check_document")) as {
      gap: number;
      findings: { kind: string; places: unknown[] }[];
      accepted: number;
    };
    assert.equal(checked.gap, 1);
    assert.deepEqual(
      checked.findings.map((finding) => finding.kind),
      ["outside", "too-close"],
    );
    assert.equal(checked.accepted, 0);
    assert.deepEqual(
      (
        (await call("check_document", { gap: 0.2 })) as typeof checked
      ).findings.map((finding) => finding.kind),
      ["outside"],
    );
    call("acknowledge_findings", { keys: ["outside:out"] });
    const listed = (await call("check_document", { accepted: true })) as {
      accepted: { kind: string }[];
    };
    assert.deepEqual(
      listed.accepted.map((finding) => finding.kind),
      ["outside"],
    );
    // Many places of a finding are counted beyond the first.
    const crowd = design({
      cut: Array.from({ length: 35 }, (_, index) =>
        rect(`r${index}`, 195, index * 5, 10, 2),
      ),
    });
    const [many] = (
      (await workspace(crowd).call("check_document")) as {
        findings: {
          ids: unknown[];
          places: unknown[];
          morePlaces: number;
          moreIds: number;
        }[];
      }
    ).findings;
    assert.equal(many?.places.length, 30);
    assert.equal(many?.morePlaces, 5);
    // And many ids too, which acknowledge_findings takes by the kind.
    assert.equal(many?.ids.length, 30);
    assert.equal(many?.moreIds, 5);
  });

  it("let findings stand by key, kind or object, and show them again", () => {
    // With the user's own machines, of which there are none here.
    const { space, call } = workspace(document, { machines: () => [] });
    assert.throws(
      () => call("acknowledge_findings", { keys: ["nothing"] }),
      /nothing is no key of a finding of this document/,
    );
    assert.throws(
      () => call("acknowledge_findings", { keys: ["wrong:out"] }),
      /no key/,
    );
    assert.throws(
      () => call("acknowledge_findings", { keys: ["outside:gone"] }),
      /no key/,
    );
    assert.throws(
      () => call("acknowledge_findings", {}),
      /No finding of the check has these keys/,
    );
    assert.throws(
      () => call("acknowledge_findings", { kind: "tiny" }),
      /No finding/,
    );
    assert.deepEqual(call("acknowledge_findings", { ids: ["left"] }), {
      accepted: 1,
      keys: ["too-close:pair+right"],
    });
    assert.equal(space.history.document.check?.accepted?.length, 1);
    // By its place too, where the pair lies nearest.
    assert.deepEqual(
      space.history.document.check?.places?.map((place) => place.kind),
      ["too-close"],
    );
    // Already let stand, it makes no step.
    const steps = space.history.steps.length;
    call("acknowledge_findings", { keys: ["too-close:pair+right"] });
    assert.equal(space.history.steps.length, steps);
    assert.deepEqual(
      call("acknowledge_findings", { kind: "outside", ids: ["out"] }),
      { accepted: 1, keys: ["outside:out"] },
    );
    assert.deepEqual(
      call("acknowledge_findings", { restore: true, kind: "outside" }),
      { restored: true, keys: ["outside:out"] },
    );
    assert.deepEqual(
      call("acknowledge_findings", { restore: true, ids: ["pair"] }),
      { restored: true, keys: ["too-close:pair+right"] },
    );
    // Its place went with it.
    assert.equal(space.history.document.check?.places, undefined);
    assert.deepEqual(call("acknowledge_findings", { restore: true }), {
      restored: false,
      keys: [],
    });
    call("acknowledge_findings", { kind: "too-close", gap: 1 });
    assert.deepEqual(
      call("acknowledge_findings", {
        restore: true,
        keys: ["too-close:pair+right"],
      }),
      { restored: true, keys: ["too-close:pair+right"] },
    );
    // A group by its name, or an object of it by its name, names its findings.
    space.history.commit({
      label: "Name",
      author: { kind: "user" },
      operations: [
        { type: "update-group", id: "pair", patch: { name: "Paar" } },
      ],
    });
    assert.deepEqual(call("acknowledge_findings", { ids: ["Paar"] }).keys, [
      "too-close:pair+right",
    ]);
    call("acknowledge_findings", { restore: true });
    assert.deepEqual(call("acknowledge_findings", { ids: ["right"] }).keys, [
      "too-close:pair+right",
    ]);
  });

  it("let findings stand off the main process, where the app has a thread for it", async () => {
    const { space, call } = workspace(document);
    const jobs: string[] = [];
    const work: Work = {
      run: (job, input, progress) => {
        jobs.push(job);
        return inlineWork.run(job, input, progress);
      },
    };
    Object.assign(space, { work });
    const asked = call("acknowledge_findings", { kind: "too-close", gap: 1 });
    // What the user changes meanwhile stays.
    space.history.commit({
      label: "By hand",
      author: { kind: "user" },
      operations: [
        { type: "update-object", id: "out", patch: { name: "Out" } },
      ],
    });
    assert.deepEqual(await (asked as unknown as Promise<object>), {
      accepted: 1,
      keys: ["too-close:pair+right"],
    });
    assert.deepEqual(jobs, ["findings"]);
    assert.equal(space.history.document.objects.out?.name, "Out");
    assert.deepEqual(space.history.document.check?.accepted, [
      "too-close:pair+right",
    ]);
    // By the gap of the material, where the call names none.
    const usual = workspace(document);
    Object.assign(usual.space, { work });
    const plain = workspace(document).call("acknowledge_findings", {
      kind: "too-close",
    });
    assert.deepEqual(
      await (usual.call("acknowledge_findings", {
        kind: "too-close",
      }) as unknown as Promise<object>),
      plain,
    );
  });

  it("keep an area free as a rectangle or from objects, and make it plain again", async () => {
    const { space, call } = workspace(document);
    assert.deepEqual(
      call("reserve_area", {
        x: 0,
        y: 100,
        width: 40,
        height: 20,
        name: "Klemme",
      }),
      { ids: ["reserved-1"] },
    );
    const area = space.history.document.objects["reserved-1"];
    assert.equal(area?.name, "Klemme");
    assert.ok(area && isReserved(area));
    // On the top layer that is open, which keeps it, as any other.
    assert.ok(
      space.history.document.layers.some(
        (layer) => layer.objects.at(-1) === "reserved-1",
      ),
    );
    assert.throws(
      () =>
        call("reserve_area", {
          x: 0,
          y: 0,
          width: 1,
          height: 1,
          name: "Klemme",
        }),
      /belongs to another object/,
    );
    assert.throws(
      () => call("reserve_area", { x: 0, y: 0 }),
      /needs x, y, width and height/,
    );
    assert.deepEqual(
      call("reserve_area", {
        x: 50,
        y: 150,
        width: 5,
        height: 5,
        layer: "engrave",
      }),
      { ids: ["reserved-2"] },
    );
    assert.ok(
      space.history.document.layers
        .find((layer) => layer.id === "engrave")
        ?.objects.includes("reserved-2"),
    );
    assert.deepEqual(call("reserve_area", { ids: ["pair"] }), {
      ids: ["left"],
    });
    assert.deepEqual(call("reserve_area", { ids: ["out", "right"] }), {
      ids: ["out", "right"],
    });
    assert.deepEqual(
      ((await call("check_document")) as { findings: { kind: string }[] })
        .findings,
      [],
    );
    // An area kept free is a helper: no helper, or not reserved, it keeps nothing free.
    assert.throws(
      () => call("update_object", { id: "out", reserved: true, helper: false }),
      /can't be reserved and no helper at once/,
    );
    call("update_object", { id: "out", helper: false });
    assert.equal(space.history.document.objects.out?.reserved, undefined);
    assert.equal(space.history.document.objects.out?.helper, false);
    call("update_object", { id: "right", reserved: false });
    assert.equal(space.history.document.objects.right?.reserved, undefined);
    assert.equal(space.history.document.objects.right?.helper, true);
    call("update_object", { id: "right", reserved: false });
    call("update_object", { id: "out", reserved: true });
    assert.ok(isReserved(space.history.document.objects.out as DrawObject));
  });

  it("mark what a file brings as it is as in the template", async () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" viewBox="0 0 20 20"><path d="M0 0 L20 0 L20 20" fill="none" stroke="#000"/></svg>';
    const space: Workspace = {
      history: new History(design({})),
      client: "Test agent",
      changed: () => {},
      attachment: () => new TextEncoder().encode(svg),
      machines: () => [],
    };
    const tool = TOOLS.find((each) => each.name === "import_svg");
    await tool?.run(space, { files: ["/chat/1/Probe.svg"], size: 20 } as never);
    const found = checkDocument(space.history.document);
    assert.deepEqual(
      found.map((finding) => [finding.kind, finding.source]),
      [["open-cut", true]],
    );
    assert.equal(
      space.history.document.check?.source?.[0],
      findingKey("open-cut", [found[0]?.ids[0] as string]),
    );
  });
});

describe("the places where a finding was let stand", () => {
  it("count each on its own, also two of a kind close to each other", () => {
    // Both lie in the same cell of 2 mm, and each reaches where the other doesn't.
    const stands = standsAmong([
      { kind: "outside", x: 0.1, y: 0.1 },
      { kind: "outside", x: 1.9, y: 1.9 },
    ]);
    assert.equal(stands("outside", [-1.5, 0.1]), true);
    assert.equal(stands("outside", [3.5, 1.9]), true);
    assert.equal(stands("outside", [4.5, 1.9]), false);
    assert.equal(stands("hidden", [3.5, 1.9]), false);
  });
});
