import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MACHINES } from "../src/shared/document/machines.ts";
import type { Document } from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { SEAM_JOINTS } from "../src/shared/document/seam.ts";
import { SINGLE_LINE_FAMILIES } from "../src/shared/document/single-line.ts";
import {
  materialOf,
  type SplitPlan,
  seamsToGlue,
  splitPlan,
  usualJoint,
} from "../src/shared/document/split-part.ts";
import {
  apart,
  ask,
  circle,
  drawing,
  FILLED,
  SMALL_LASER,
  sizeOf,
} from "./split-shapes.ts";

/** How far the pieces laid together may lie from the part, in mm, and by how much their areas may differ, in mm². */
const NEAR = 0.005;
const SAME_AREA = 0.05;

/** Where the seams of a plan lie, from the left or the top edge of the part. */
const places = ({ seams, box }: SplitPlan) =>
  seams.map(({ axis, at }) => [
    axis,
    Math.round((at - (axis === "x" ? box.x : box.y)) * 10) / 10,
  ]);

/** Makes sure that the pieces are the part, that each fits the bed and holds the next. */
function whole(plan: SplitPlan, name: string) {
  const area = materialOf(plan.loops);
  const pieces = plan.pieces.reduce(
    (sum, { loops }) => sum + materialOf(loops),
    0,
  );
  assert.ok(
    Math.abs(pieces - area) < SAME_AREA,
    `${name}: the pieces have ${pieces} mm² of ${area}`,
  );
  const off = apart(plan);
  assert.ok(
    off.outline < NEAR && off.edges < NEAR,
    `${name}: the pieces lie ${off.outline} and ${off.edges} mm off`,
  );
  for (const { loops, turned, number } of plan.pieces) {
    const [width, height] = sizeOf(loops);
    const [across, down] = turned ? [height, width] : [width, height];
    assert.ok(
      across <= plan.most.width + 1e-6 && down <= plan.most.height + 1e-6,
      `${name}: piece ${number} is ${width} × ${height} mm`,
    );
  }
}

const sheet = (width: number, height: number) =>
  drawing({
    cut: [{ id: "part", kind: "rect", width, height, cornerRadius: 0 }],
  });

describe("the pieces of a part larger than the machine", () => {
  it("are the part again, fit the bed and are as few as can be, whatever its shape and their joint", () => {
    const parts: Record<string, readonly [Document, number]> = {
      "a plain sheet": [sheet(600, 200), 2],
      "one with holes": [
        drawing({
          cut: [
            { id: "part", d: "M0 0 H600 V200 H0 Z" },
            {
              id: "hole",
              kind: "ellipse",
              radiusX: 20,
              radiusY: 20,
              transform: [1, 0, 0, 1, 300, 100],
            },
            { id: "slot", d: "M320 30 h60 v12 h-60 Z M100 30 h20 v20 h-20 Z" },
          ],
        }),
        2,
      ],
      "a ring": [
        drawing({
          cut: [
            {
              id: "part",
              d: `${circle(300, 300, 300)} ${circle(300, 300, 250)}`,
            },
          ],
        }),
        4,
      ],
      "a round table": [
        drawing({
          cut: [
            {
              id: "part",
              kind: "ellipse",
              radiusX: 300,
              radiusY: 300,
              transform: [1, 0, 0, 1, 300, 300],
            },
          ],
        }),
        4,
      ],
      "a curved outline": [
        drawing({
          cut: [
            {
              id: "part",
              d: "M0 60 C100 -40 200 160 300 60 S500 -40 640 60 L640 200 C540 300 440 100 340 200 S140 300 0 200 Z",
            },
          ],
        }),
        2,
      ],
      "two beds long": [sheet(840, 80), 2],
      "three beds long": [sheet(1200, 80), 3],
      "too large both ways": [sheet(800, 700), 4],
      "as high as the bed is wide": [sheet(700, 420), 2],
    };
    for (const [name, [document, count]] of Object.entries(parts)) {
      for (const joint of SEAM_JOINTS) {
        const plan = splitPlan(document, "part", ask({ joint }));
        // A knob takes a little of the length that two beds have together.
        assert.equal(
          plan.pieces.length,
          name === "two beds long" && joint !== "straight" ? 2 : count,
          `${name} with ${joint}`,
        );
        whole(plan, `${name} with ${joint}`);
        assert.deepEqual(
          plan.pieces.map(({ number }) => number),
          plan.pieces.map((_, at) => at + 1),
        );
      }
    }
  });

  it("sit as tight as the kerf that the laser takes: each edge half of it beyond the seam", () => {
    const [kerf, joint] = [0.2, "puzzle"] as const;
    const plain = splitPlan(sheet(600, 200), "part", ask({ joint }));
    const plan = splitPlan(sheet(600, 200), "part", ask({ joint, kerf }));
    assert.equal(plan.kerf, kerf);
    const area = (each: SplitPlan) =>
      each.pieces.reduce((sum, { loops }) => sum + materialOf(loops), 0);
    // The length of the seam with its knobs, which are drawn as in the plan without a kerf.
    const [seam] = plan.seams;
    const more = area(plan) - area(plain);
    assert.ok(more > kerf * 200 && more < kerf * 200 * 2, `${more} mm² more`);
    const { edges } = apart(plan);
    assert.ok(Math.abs(edges - kerf) < 0.05, `${edges} mm into each other`);
    assert.equal(seam?.tabs.length, plain.seams[0]?.tabs.length);
    // Where the export makes up for the kerf of the layer, the outlines don't as well.
    const layered = applyAll(sheet(600, 200), [
      { type: "update-layer", id: "cut", patch: { kerf: 0.15 } },
    ]).document;
    assert.equal(splitPlan(layered, "part", ask({ kerf })).kerf, 0);
  });

  it("are cut beside letters, holes and slits where a line there does as well", () => {
    const letters = (gap: number) =>
      Array.from({ length: 6 }, (_, at) => ({
        id: `letter-${at}`,
        style: FILLED,
        d: `M${40 + at * (60 + gap)} 60 h60 v80 h-60 Z`,
      }));
    const sign = drawing({
      cut: [
        { id: "part", d: "M0 0 H600 V200 H0 Z" },
        { id: "hole", d: circle(306, 30, 12) },
        // A slit that doesn't close, across where the seam would lie else.
        { id: "slit", d: "M285 170 H345" },
      ],
      "engrave-vector": letters(35),
    });
    const [seam] = places(splitPlan(sign, "part", ask()));
    const at = seam?.[1] as number;
    const inside = letters(35).some(
      (_, index) => at > 40 + index * 95 && at < 100 + index * 95,
    );
    assert.ok(!inside && !(at > 294 && at < 318), `the seam lies at ${at}`);
    assert.ok(!(at > 285 && at < 345), `the seam lies at ${at} in the slit`);
  });

  it("have their tabs beside what is drawn along the seam, and fewer of them where that holds", () => {
    // Three lines of words across the seam at 300 mm, with 20 mm between them.
    const lines = [30, 100, 170].map((y, at) => ({
      id: `line-${at}`,
      style: FILLED,
      d: `M302 ${y} h40 v50 h-40 Z`,
    }));
    const frame = { id: "frame", d: "M10 5 H590 V245 H10 Z" };
    const sign = drawing({
      cut: [{ id: "part", d: "M0 0 H600 V250 H0 Z" }],
      "engrave-vector": [...lines, frame],
    });
    const moved = { moved: { 1: 300 } };
    const [seam] = splitPlan(sign, "part", ask(moved)).seams;
    assert.ok(seam);
    const through = seam.tabs.filter(({ at, half }) =>
      [30, 100, 170].some((y) => at + half > y && at - half < y + 50),
    );
    assert.deepEqual([seam.tabs.length >= 2, through], [true, []]);
    // Where every tab goes through something, all of them stay.
    const covered = drawing({
      cut: [{ id: "part", d: "M0 0 H600 V250 H0 Z" }],
      "engrave-vector": [
        { id: "ground", style: FILLED, d: "M250 5 h100 v240 h-100 Z" },
      ],
    });
    const plain = splitPlan(covered, "part", ask(moved)).seams[0]?.tabs.length;
    assert.ok((plain ?? 0) > 2);
  });

  it("have their seam where the user puts it, within what the bed takes", () => {
    const document = sheet(1200, 80);
    const plan = splitPlan(document, "part", ask());
    assert.deepEqual(
      plan.seams.map(({ id, before, after }) => [id, before, after]),
      [
        ["1", [1], [2]],
        ["2", [2], [3]],
      ],
    );
    const moved = splitPlan(document, "part", ask({ moved: { 1: 390.5 } }));
    assert.deepEqual(places(moved)[0], ["x", 390.5]);
    whole(moved, "a moved seam");
    assert.throws(
      () => splitPlan(document, "part", ask({ moved: { 2: 600 } })),
      /Seam 2 has to lie between 776 and 8\d\d(\.\d)? mm/,
    );
    // A range that says where the next seam lets it.
    const [first, second] = plan.seams;
    assert.ok(first && second && first.to < second.at && first.from < first.at);
  });

  it("cuts an L across its arms, and a part at an angle straight across", () => {
    const angle = 0.6;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const slanted = drawing({
      cut: [
        {
          id: "part",
          kind: "rect",
          width: 700,
          height: 100,
          cornerRadius: 0,
          transform: [cos, sin, -sin, cos, 100, 20],
        },
      ],
    });
    const plan = splitPlan(slanted, "part", ask());
    assert.equal(plan.pieces.length, 2);
    assert.ok(Math.abs(plan.box.width - 700) < 1e-3);
    whole(plan, "a slanted part");
    const angled = drawing({
      cut: [{ id: "part", d: "M0 0 H100 V500 H500 V600 H0 Z" }],
    });
    whole(splitPlan(angled, "part", ask()), "an L");
  });

  it("say which seams need glue: those without a tab, and where they pass a strip too narrow for one", () => {
    // A frame whose upper bar is too narrow for a tab.
    const frame = drawing({
      cut: [{ id: "part", d: "M0 0 H600 V200 H0 Z M10 9 H590 V150 H10 Z" }],
    });
    assert.deepEqual(seamsToGlue(splitPlan(frame, "part", ask())), {
      plain: [],
      gaps: ["1"],
    });
    // Slits all along leave no place for a tab, however long the seam is, nor do short
    // ones beside every seam that there may be.
    const slits = [...Array(30).keys()].flatMap((at) => [
      { id: `slit-${at}`, d: `M20 ${at * 11 + 6} H580` },
      ...[...Array(30).keys()].map((next) => ({
        id: `short-${at}-${next}`,
        d: `M${150 + next * 9} ${at * 11 + 11.5} v1`,
      })),
    ]);
    const slitted = drawing({
      cut: [{ id: "part", d: "M0 0 H600 V336 H0 Z" }, ...slits],
    });
    assert.deepEqual(seamsToGlue(splitPlan(slitted, "part", ask())), {
      plain: ["1"],
      gaps: [],
    });
    const thin = splitPlan(sheet(600, 9), "part", ask());
    assert.deepEqual(seamsToGlue(thin), { plain: ["1"], gaps: [] });
    assert.deepEqual(
      seamsToGlue(splitPlan(sheet(600, 9), "part", ask({ joint: "straight" }))),
      { plain: [], gaps: [] },
    );
  });
});

describe("what lies on a part that is split", () => {
  const photo = {
    id: "photo",
    kind: "image",
    width: 200,
    height: 50,
    src: "data:image/png;base64,AAAA",
    transform: [1, 0, 0, 1, 200, 100],
  };

  it("is what lies on its material, whatever plate its middle would be on, and nothing else", () => {
    const document = applyAll(
      drawing({
        cut: [
          { id: "part", d: "M0 0 H900 V200 H0 Z M400 20 H500 V60 H400 Z" },
          // Another part, in the hole of this one, and one beside it.
          { id: "in-hole", d: "M410 30 H490 V50 H410 Z" },
          { id: "beside", d: "M0 250 H50 V300 H0 Z" },
        ],
        "engrave-vector": [
          { id: "on-it", style: FILLED, d: "M700 80 h40 v40 h-40 Z" },
          { id: "on-the-other", style: FILLED, d: "M10 260 h20 v20 h-20 Z" },
          // A background that reaches over the edge all round.
          { id: "ground", style: FILLED, d: "M-5 -5 H905 V205 H-5 Z" },
          { id: "sheet", style: FILLED, d: "M-50 -50 H950 V600 H-50 Z" },
          // A dot, which goes nowhere.
          { id: "dot", d: "M600 100" },
        ],
        score: [{ id: "line", d: "M10 190 H890" }],
      }),
      [{ type: "set-plates", plates: 3 }],
    ).document;
    const plan = splitPlan(document, "part", ask());
    assert.deepEqual(
      plan.items.map(({ id }) => id),
      ["on-it", "ground", "dot", "line"],
    );
    whole(plan, "a part over three plates");
  });

  it("goes on across the seam: fills as areas, lines as lines, a fill with a line round it as both, a picture by what shows of it", () => {
    const document = drawing({
      cut: [{ id: "part", d: "M0 0 H600 V200 H0 Z M20 190 H580" }],
      "engrave-vector": [
        {
          id: "both",
          style: { ...FILLED, stroke: "#000000" },
          d: "M20 20 H580 V60 H20 Z",
        },
        { id: "outline", d: "M20 70 H580 V90 H20 Z" },
      ],
      score: [{ id: "scored", style: FILLED, d: "M20 160 H580 V170 H20 Z" }],
      "engrave-raster": [
        { ...photo, width: 560, transform: [1, 0, 0, 1, 20, 100] },
      ],
    });
    const plan = splitPlan(document, "part", ask({ joint: "straight" }));
    const [seam] = plan.seams;
    const at = seam?.at as number;
    assert.deepEqual(
      plan.pieces[0]?.items.map(({ item, drafts }) => [
        item.id,
        item.as,
        item.look,
        item.kind,
        drafts.map(({ closed }) => closed),
        ...sizeOf(drafts).map((side) => Math.round(side * 10) / 10),
      ]),
      [
        ["part", "lines", "all", "slit", [false], at - 20, 0],
        ["both", "fill", "fill", "mark", [true], at - 20, 40],
        ["both", "lines", "stroke", "mark", [false], at - 20, 40],
        ["outline", "lines", "all", "mark", [false], at - 20, 20],
        ["scored", "lines", "all", "mark", [false], at - 20, 10],
        ["photo", "fill", "all", "picture", [true], at - 20, 50],
      ].map((row) =>
        row.map((each) =>
          typeof each === "number" ? Math.round(each * 10) / 10 : each,
        ),
      ),
    );
  });

  it("closes the letters of a font as it fills them, but not the strokes of one to engrave", () => {
    const words = (id: string, fontFamily: string, y: number) => ({
      id,
      kind: "text",
      text: "I",
      fontFamily,
      fontSize: 20,
      style: FILLED,
      transform: [1, 0, 0, 1, 20, y],
      d: "M0 0 H560 V30 H0",
    });
    const plan = splitPlan(
      drawing({
        cut: [{ id: "part", d: "M0 0 H600 V200 H0 Z" }],
        "engrave-vector": [
          words("letters", "Inter", 20),
          {
            ...words("strokes", SINGLE_LINE_FAMILIES[0] as string, 80),
            style: { ...FILLED, fill: null, stroke: "#000000" },
          },
        ],
      }),
      "part",
      ask(),
    );
    assert.deepEqual(
      plan.items.map(({ id, drafts }) => [id, drafts[0]?.closed]),
      [
        ["letters", true],
        ["strokes", false],
      ],
    );
  });

  it("goes with the piece that it lies in, or nearest to, where a seam leaves several", () => {
    // The middle strip of a frame falls into its upper and its lower bar.
    const frame = drawing({
      cut: [{ id: "part", d: "M0 0 H1200 V300 H0 Z M60 60 H1140 V240 H60 Z" }],
      "engrave-vector": [
        { id: "above", style: FILLED, d: "M590 20 h20 v20 h-20 Z" },
        { id: "below", style: FILLED, d: "M590 260 h20 v20 h-20 Z" },
        // Three of its four corners on the lower bar, its first over the edge.
        { id: "over", style: FILLED, d: "M640 236 L660 250 V290 H640 Z" },
      ],
      "engrave-raster": [
        { ...photo, width: 1200, height: 300, transform: [1, 0, 0, 1, 0, 0] },
      ],
    });
    const plan = splitPlan(frame, "part", ask({ joint: "straight" }));
    whole(plan, "a frame");
    const holding = (id: string) =>
      plan.pieces.flatMap(({ items, number }) =>
        items.some(({ item }) => item.id === id) ? [number] : [],
      );
    assert.equal(plan.pieces.length, 4);
    const [above] = holding("above");
    const [below] = holding("below");
    assert.ok(above && below && above !== below);
    assert.deepEqual(holding("over"), [below]);
    assert.deepEqual(holding("photo"), [1, 2, 3, 4]);
    // Of the picture, a bar has what its own outline holds.
    const shown = plan.pieces[above - 1]?.items.find(
      ({ item }) => item.id === "photo",
    );
    assert.equal(sizeOf(shown?.drafts ?? [])[1], 60);
  });
});

describe("a part that isn't split", () => {
  const refuses = (
    document: Document,
    why: RegExp,
    ref = "part",
    more: Parameters<typeof ask>[0] = {},
  ) => assert.throws(() => splitPlan(document, ref, ask(more)), why);
  const large = { id: "part", d: "M0 0 H600 V200 H0 Z" };

  it("says why: it fits, or would once turned; it isn't cut, or doesn't close; it is locked", () => {
    refuses(sheet(400, 100), /part is 400 × 100 mm and fits in one piece/);
    refuses(sheet(100, 400), /fits in one piece of 424 × 384 mm/);
    const turned = drawing({
      cut: [
        {
          id: "part",
          kind: "rect",
          width: 420,
          height: 200,
          cornerRadius: 0,
          transform: [
            Math.SQRT1_2,
            Math.SQRT1_2,
            -Math.SQRT1_2,
            Math.SQRT1_2,
            200,
            0,
          ],
        },
      ],
    });
    refuses(turned, /fits in one piece once it is turned by 45°/);
    const [cos, sin] = [Math.cos(Math.PI / 9), Math.sin(Math.PI / 9)];
    const slanted = drawing({
      cut: [
        {
          id: "part",
          kind: "rect",
          width: 423,
          height: 300,
          cornerRadius: 0,
          transform: [cos, sin, -sin, cos, 150, 0],
        },
      ],
    });
    refuses(slanted, /fits in one piece once it is turned by 20°/);
    refuses(drawing({ score: [large] }), /part has nothing to cut/);
    refuses(
      drawing({ cut: [{ id: "part", d: "M0 0 H600 V200" }] }),
      /The outline of part isn't closed/,
    );
    refuses(
      sheet(600, 200),
      /The document has no object or group .* nope/,
      "nope",
    );
    const locked = applyAll(
      drawing({ cut: [large], score: [{ id: "line", d: "M10 10 H500" }] }),
      [{ type: "update-object", id: "line", patch: { locked: true } }],
    ).document;
    refuses(locked, /line is locked/);
    refuses(
      applyAll(sheet(600, 200), [
        { type: "update-layer", id: "cut", patch: { locked: true } },
      ]).document,
      /part is locked/,
    );
  });

  it("says why: variants, a back, a text without its font, a machine that cuts nothing", () => {
    const with_ = (...operations: Operation[]) =>
      applyAll(sheet(600, 200), operations).document;
    refuses(
      with_({ type: "update-object", id: "part", patch: { variant: "A" } }),
      /several variants: pick one/,
    );
    refuses(
      with_({
        type: "set-plates",
        plates: 2,
        backs: [{ plate: 1, flip: "sideways", align: "frame", margin: 5 }],
      } as Operation),
      /part is engraved on both sides/,
    );
    refuses(
      drawing({
        cut: [large],
        "engrave-vector": [
          {
            id: "words",
            kind: "text",
            text: "Hi",
            fontFamily: "Gone",
            fontSize: 20,
            transform: [1, 0, 0, 1, 50, 100],
          },
        ],
      }),
      /The text words on the part has no outline/,
    );
    refuses(
      drawing(
        { cut: [large] },
        { width: 251.33, height: 150, machine: "x1-rotary" },
      ),
      /The xTool X1 · rotary cuts nothing/,
    );
  });

  it("says why: fingers in thin material, a bed too small, too many pieces, nothing that holds", () => {
    refuses(
      sheet(600, 200),
      /Fingers hold in material of 3 mm and more/,
      "part",
      {
        joint: "fingers",
        thickness: 2,
      },
    );
    refuses(sheet(600, 200), /A piece is at least 40 mm each way/, "part", {
      width: 30,
    });
    refuses(sheet(4000, 1000), /more than 40 pieces/, "part", {
      width: 100,
      height: 100,
    });
    // Two plates held by a bar of 3 mm all along where a seam may lie.
    refuses(
      drawing({
        cut: [
          {
            id: "part",
            d: "M0 0 H150 V98 H450 V0 H600 V200 H450 V101 H150 V200 H0 Z",
          },
        ],
      }),
      /the widest strip of material there is only 3 mm/,
      "part",
    );
  });

  it("says why where the part reaches over another plate, whose parts would pass for its holes", () => {
    const over = (more: readonly { id: string; d: string }[]) =>
      applyAll(
        drawing({ cut: [{ id: "part", d: "M0 0 H900 V200 H0 Z" }, ...more] }),
        [{ type: "set-plates", plates: 2 }],
      ).document;
    const under = { id: "under", d: "M500 50 h40 v40 h-40 Z" };
    const beside = { id: "beside", d: "M500 250 h40 v40 h-40 Z" };
    refuses(
      over([under, beside]),
      /part reaches over plate 2, where other parts lie, some of them under it/,
    );
    // A hole of its own there is one, and so is a part of its own beside it.
    assert.equal(splitPlan(over([under]), "part", ask()).holes.size, 1);
    assert.equal(splitPlan(over([beside]), "part", ask()).holes.size, 0);
  });

  it("says that an outline that crosses itself makes no pieces, before anything is cut", () => {
    // Teeth whose tips lie on each of the places that a seam at 300 mm is tried at.
    const teeth = [0, 3e-5, -4e-5, 7e-5, -9e-5, 1.3e-4, -1.7e-4, 2.3e-4]
      .map((off, at) => `L${300 + off} ${40 + 10 * at} L200 ${45 + 10 * at}`)
      .join(" ");
    refuses(
      drawing({
        cut: [
          { id: "part", d: `M0 0 H600 V30 H200 ${teeth} V150 H600 V200 H0 Z` },
        ],
      }),
      /The outline crosses itself/,
      "part",
      { joint: "straight", moved: { 1: 300 } },
    );
    refuses(
      drawing({
        cut: [{ id: "part", d: "M0 0 H200 L600 200 V0 L200 200 H0 Z" }],
      }),
      /The outline crosses itself/,
    );
  });
});

describe("the bed that a part is split for", () => {
  const large = { id: "part", d: "M0 0 H900 V200 H0 Z" };

  it("is that of the machine, within an artboard that is larger, less the margin, or as asked", () => {
    const on = (artboard: Document["artboard"], more = {}) => {
      const { bed, most, machine } = splitPlan(
        drawing({ cut: [large] }, artboard),
        "part",
        ask(more),
      );
      return [machine?.id ?? null, bed, most];
    };
    assert.deepEqual(on({ width: 1000, height: 400, machine: "x1" }), [
      "x1",
      { width: 615, height: 320 },
      { width: 609, height: 314 },
    ]);
    assert.deepEqual(
      on({ width: 500, height: 300, machine: "x1" }, { margin: 10 }),
      ["x1", { width: 500, height: 300 }, { width: 480, height: 280 }],
    );
    // A sheet of no machine that holds the part is cut by the machine of the settings.
    assert.deepEqual(
      on({ width: 1000, height: 400 }, { machine: MACHINES[0] }),
      ["x1", { width: 615, height: 320 }, { width: 609, height: 314 }],
    );
    assert.deepEqual(on({ width: 1000, height: 400 }, { width: 500 }), [
      null,
      { width: 1000, height: 400 },
      { width: 500, height: 394 },
    ]);
    // One that doesn't hold it is the bed itself.
    assert.deepEqual(
      on({ width: 700, height: 400 }, { machine: MACHINES[0], width: 5000 }),
      [null, { width: 700, height: 400 }, { width: 700, height: 394 }],
    );
    // What the O1 prints and the X1 cuts goes through both.
    const printed = splitPlan(
      drawing(
        {
          cut: [large],
          "engrave-vector": [
            { id: "print", style: FILLED, d: "M10 10 h80 v80 h-80 Z" },
          ],
        },
        { width: 330, height: 420, machine: "o1" },
      ),
      "part",
      ask(),
    );
    assert.deepEqual(printed.bed, { width: 330, height: 320 });
    assert.equal(printed.machine?.id, "x1");
  });

  it("takes the kerf of a blade as none, and the joint that suits the material", () => {
    const mat = drawing(
      { cut: [large] },
      { width: 304.8, height: 304.8, machine: "c1" },
    );
    assert.equal(splitPlan(mat, "part", ask({ kerf: 0.2 })).kerf, 0);
    assert.equal(usualJoint(0.3), "straight");
    assert.equal(usualJoint(3), "puzzle");
  });

  it("takes the largest part of a group, by the name of the group or of an object with several", () => {
    const document = applyAll(
      drawing({
        cut: [
          { id: "small", d: "M0 300 H50 V350 H0 Z" },
          { ...large, id: "board", name: "Board" },
          { id: "two", d: "M0 400 H20 V420 H0 Z M0 500 H700 V600 H0 Z" },
        ],
      }),
      [
        { type: "add-group", group: { id: "group-1", name: "Shelf" } },
        ...["small", "board"].map(
          (id): Operation => ({
            type: "update-object",
            id,
            patch: { group: "group-1" },
          }),
        ),
      ],
    ).document;
    assert.equal(splitPlan(document, "Shelf", ask()).part.id, "board");
    assert.equal(splitPlan(document, "Board", ask()).part.id, "board");
    assert.equal(splitPlan(document, "two", ask()).part.id, "two:1");
    assert.equal(splitPlan(document, "two:1", ask()).pieces.length, 2);
  });

  it(`fits the bed of ${SMALL_LASER.name} turned by a quarter where that takes fewer pieces`, () => {
    // 384 mm wide at most as it lies: turned, the 420 mm lie along the bed.
    const plan = splitPlan(sheet(700, 420), "part", ask({ joint: "straight" }));
    assert.deepEqual(
      plan.pieces.map(({ turned }) => turned),
      [true, true],
    );
  });
});
