import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inlineWork, type Work } from "../src/main/work/jobs.ts";
import { fitsHtml, fitsPart } from "../src/renderer/fits-view.ts";
import { inspectorHtml } from "../src/renderer/inspector.ts";
import { inZone } from "../src/shared/document/bed.ts";
import { boxOf } from "../src/shared/document/check.ts";
import {
  countFits,
  type Fits,
  type FitsLaid,
  fitSteps,
  fitsAt,
  layFits,
  MAX_FITS,
} from "../src/shared/document/fits.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Matrix,
  plateLeft,
  plateTop,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { plateOf } from "../src/shared/document/plate-objects.ts";
import type { NestLook } from "../src/shared/nest-look.ts";

const STYLE = { fill: null, stroke: "#000000", strokeWidth: 0.1 };

/** A square of a size in mm at x, y, to cut. */
function square(id: string, size: number, x: number, y: number): DrawObject {
  return {
    id,
    name: id === "sq" ? "Square" : id,
    kind: "rect",
    width: size,
    height: size,
    cornerRadius: 0,
    transform: [1, 0, 0, 1, x, y],
    style: STYLE,
    process: null,
  };
}

/** An artboard of 300 × 200 mm with objects on its one layer. */
function board(
  objects: readonly DrawObject[],
  more: readonly Operation[] = [],
  groups: readonly string[] = [],
): Document {
  const document = {
    ...createDocument(),
    artboard: { width: 300, height: 200 },
  };
  const layer = document.layers[0]?.id as string;
  return applyAll(document, [
    ...groups.map(
      (id): Operation => ({
        type: "add-group",
        group: { id, name: id === "g" ? "Sign" : id },
      }),
    ),
    ...objects.map(
      (object, index): Operation => ({
        type: "add-object",
        layer,
        index,
        object,
      }),
    ),
    ...more,
  ]).document;
}

/** The boxes of the objects that a count adds, on the artboard. */
function boxesOf(document: Document, fits: Fits) {
  const after = applyAll(document, fits.operations).document;
  return fits.ids.map(
    (id) =>
      boxOf(after.objects[id] as DrawObject) as NonNullable<
        ReturnType<typeof boxOf>
      >,
  );
}

describe("how many more fit", () => {
  it("finds no room where the margin given takes all of the artboard", () => {
    const document = board([square("sq", 5, 3, 3)]);
    const count = (margin?: number) =>
      countFits(document, ["sq"], boxOf, { margin })?.count;
    // The artboard is 200 mm high: 96 mm leave 8, 100 mm and more leave none.
    assert.ok((count(96) as number) > 0);
    assert.equal(count(100), 0);
    assert.equal(count(150), 0);
    // The usual margin leaves all of an artboard too small for it.
    const small = {
      ...board([square("sq", 2, 3, 1)]),
      artboard: { width: 300, height: 6 },
    };
    assert.ok((countFits(small, ["sq"], boxOf, {})?.count as number) > 0);
  });

  it("counts the copies that fit onto the artboard less its margin, beside the part", () => {
    const document = board([square("sq", 50, 3, 3)]);
    const fits = countFits(document, ["sq"], boxOf);
    assert.ok(fits);
    // Five across and three down, less the part itself.
    assert.equal(fits.count, 14);
    assert.equal(fits.capped, false);
    assert.equal(fits.label, "Place 14 more of Square");
    const boxes = boxesOf(document, fits);
    const all = [{ x: 3, y: 3, width: 50, height: 50 }, ...boxes];
    for (const one of all) {
      assert.ok(one.x >= 3 - 1e-9 && one.y >= 3 - 1e-9);
      assert.ok(one.x + one.width <= 297 + 1e-9);
      assert.ok(one.y + one.height <= 197 + 1e-9);
      // Each keeps the gap of the nesting from every other.
      for (const other of all) {
        if (other !== one) {
          const apart = Math.max(
            other.x - (one.x + one.width),
            one.x - (other.x + other.width),
            other.y - (one.y + one.height),
            one.y - (other.y + other.height),
          );
          assert.ok(apart >= 2 - 1e-6, `${apart} mm apart`);
        }
      }
    }
    // The copies are numbered after the part, each named on its own.
    const after = applyAll(document, fits.operations).document;
    assert.deepEqual(
      fits.ids.map((id) => after.objects[id]?.name),
      Array.from({ length: 14 }, (_, at) => `Square ${at + 2}`),
    );
    // Placed, no more fit.
    assert.equal(countFits(after, ["sq"], boxOf)?.count, 0);
  });

  it("lays them on the plate that the part lies on, beside what lies there", () => {
    const plates: Operation[] = [{ type: "set-plates", plates: 2 }];
    const empty = board([], plates);
    const [left, top] = [plateLeft(empty, 1), plateTop(empty, 1)];
    const here = board([square("sq", 50, 3, 3)]);
    const there = board(
      [square("sq", 50, left + 3, top + 3), square("full", 194, 3, 3)],
      plates,
    );
    const fits = countFits(there, ["sq"], boxOf);
    assert.ok(fits);
    // As many and in the same places as on the first plate alone.
    assert.equal(fits.count, 14);
    // Both parts lie 3 mm from the corner of their plate, so each copy moves as far.
    assert.deepEqual(fits.matrices, countFits(here, ["sq"], boxOf)?.matrices);
    const after = applyAll(there, fits.operations).document;
    assert.ok(fits.ids.every((id) => plateOf(after, id) === 1));
    // The zone of the material counts for the plate that the photo of the bed lies under.
    const zoned = {
      ...there,
      bed: {
        shown: false,
        kept: false,
        zone: [
          [
            [0, 0],
            [110, 0],
            [110, 60],
            [0, 60],
          ],
        ] as [number, number][][],
      },
    };
    assert.equal(countFits(zoned, ["sq"], boxOf)?.count, 14);
    assert.equal(
      countFits({ ...zoned, bed: { ...zoned.bed, plate: 1 } }, ["sq"], boxOf)
        ?.count,
      1,
    );
  });

  it("leaves the room of what lies on the artboard and of helpers, but not of hidden layers", () => {
    const blocked = board([
      square("sq", 50, 3, 3),
      square("big", 100, 100, 50),
    ]);
    const fewer = countFits(blocked, ["sq"], boxOf)?.count ?? 0;
    assert.ok(fewer < 14 && fewer > 0, `${fewer} fit`);
    const helped = board([
      square("sq", 50, 3, 3),
      { ...square("big", 100, 100, 50), helper: true },
    ]);
    // A helper keeps the place it covers free, as a reserved area does.
    assert.equal(countFits(helped, ["sq"], boxOf)?.count, fewer);
    const hidden = applyAll(board([square("sq", 50, 3, 3)]), [
      {
        type: "add-layer",
        index: 0,
        layer: {
          id: "off",
          name: "Off",
          visible: false,
          locked: false,
          process: "cut",
          objects: [],
        },
      },
      {
        type: "add-object",
        layer: "off",
        index: 0,
        object: square("big", 100, 100, 50),
      },
    ]).document;
    assert.equal(countFits(hidden, ["sq"], boxOf)?.count, 14);
  });

  it("keeps the copies in the zone of the material that the camera found", () => {
    const zone = [
      [
        [10, 10],
        [130, 10],
        [130, 70],
        [10, 70],
      ],
    ] as [number, number][][];
    const document = board(
      [square("sq", 20, 200, 150)],
      [{ type: "set-bed", bed: { shown: false, kept: false, zone } }],
    );
    const fits = countFits(document, ["sq"], boxOf);
    assert.ok(fits);
    // Five across and two down in 120 × 60 mm.
    assert.equal(fits.count, 10);
    for (const box of boxesOf(document, fits)) {
      for (const corner of [
        [box.x, box.y],
        [box.x + box.width, box.y + box.height],
      ] as [number, number][]) {
        assert.ok(inZone(zone, corner), `${corner} lies outside the zone`);
      }
    }
    // Without the zone, the whole artboard.
    assert.ok(
      (countFits(document, ["sq"], boxOf, { zone: null, margin: 0 })?.count ??
        0) > 10,
    );
  });

  it("turns the copies where asked, and stops at its most", () => {
    const document = board([square("sq", 50, 3, 3)]);
    assert.equal(countFits(document, ["sq"], boxOf, { turn: true })?.count, 14);
    const tiny = board([square("sq", 2, 3, 3)]);
    const capped = countFits(tiny, ["sq"], boxOf, { limit: 5 });
    assert.deepEqual([capped?.count, capped?.capped], [5, true]);
    assert.equal(MAX_FITS, 200);
  });

  it("comes copy by copy, so that the window can show the count as it grows", () => {
    const document = board([square("sq", 90, 3, 3)]);
    const steps = fitSteps(document, ["sq"], boxOf);
    const counts: number[] = [];
    let next = steps.next();
    while (!next.done) {
      counts.push(next.value.count);
      next = steps.next();
    }
    // A 0 after the square keeps its room and after each of the two ways it lies,
    // then each copy.
    assert.deepEqual(counts, [0, 0, 0, 1, 2, 3, 4, 5]);
    assert.equal(next.value?.count, 5);
  });

  it("counts again from the silhouettes it made, and makes them anew at another size of cell", () => {
    // A point alone, without a box, keeps no room.
    const document = board([
      square("sq", 90, 3, 3),
      square("other", 20, 200, 150),
      { ...square("dot", 5, 100, 100), kind: "path", d: "M5 5" } as DrawObject,
    ]);
    const measured = (object: DrawObject) =>
      object.id === "dot" ? null : boxOf(object);
    const first = countFits(document, ["sq"], measured);
    assert.deepEqual(countFits(document, ["sq"], measured), first);
    // Turned, the cells are coarser.
    const turned = countFits(document, ["sq"], measured, { turn: true });
    assert.ok((turned?.count ?? 0) >= (first?.count ?? 0));
  });

  it("turns in all its ways, each a step of the setting up", () => {
    const document = board([square("sq", 90, 3, 3)]);
    const steps = fitSteps(document, ["sq"], boxOf, { turn: true });
    let zeros = 0;
    for (let next = steps.next(); !next.done; next = steps.next()) {
      zeros += next.value.count === 0 ? 1 : 0;
    }
    assert.ok(zeros > 3);
  });

  it("copies a group as a group of its own, numbered after the copies there are", () => {
    const grouped = board(
      [
        { ...square("a", 30, 3, 3), name: "Tag", group: "g" },
        { ...square("b", 10, 13, 13), name: "Hole", group: "g" },
        { ...square("c", 5, 280, 180), name: "Tag 7" },
      ],
      [],
      ["g"],
    );
    const fits = countFits(grouped, ["a", "b"], boxOf, { limit: 2 });
    assert.ok(fits);
    const after = applyAll(grouped, fits.operations).document;
    const copies = fits.ids.map((id) => after.objects[id] as DrawObject);
    assert.deepEqual(
      copies.map((copy) => copy.name),
      ["Tag 8", "Hole 8", "Tag 9", "Hole 9"],
    );
    const groups = new Set(copies.map((copy) => copy.group));
    assert.equal(groups.size, 2);
    assert.ok(!groups.has("g"));
    assert.deepEqual(
      [...groups].map((group) => after.groups?.[group as string]?.name),
      ["Sign 8", "Sign 9"],
    );
  });

  it("makes the same step again from where the copies lie, as a count off the page gives them", () => {
    const grouped = board(
      [
        { ...square("a", 30, 3, 3), name: "Tag", group: "g" },
        { ...square("b", 10, 13, 13), name: "Hole", group: "g" },
        { ...square("c", 5, 280, 180), name: "Tag 7" },
      ],
      [],
      ["g"],
    );
    const fits = countFits(grouped, ["a", "b"], boxOf, {
      limit: 3,
    }) as Fits;
    assert.equal(fits.matrices.length, 3);
    // An object gone since is no member.
    const again = fitsAt(grouped, ["a", "b", "gone"], fits.matrices, true);
    assert.deepEqual(again, { ...fits, capped: true });
    const single = board([square("sq", 50, 3, 3)]);
    const one = countFits(single, ["sq"], boxOf) as Fits;
    assert.deepEqual(fitsAt(single, ["sq"], one.matrices, one.capped), one);
  });

  it("counts nothing for a part without a size", () => {
    const document = board([
      {
        id: "t",
        name: "Words",
        kind: "text",
        text: "Probe",
        fontFamily: "Inter",
        fontSize: 10,
        transform: [1, 0, 0, 1, 0, 0],
        style: STYLE,
        process: null,
      },
    ]);
    assert.equal(countFits(document, ["t", "gone"], boxOf), null);
  });
});

describe("the count in the inspector", () => {
  const document = board(
    [
      square("sq", 50, 3, 3),
      { ...square("a", 30, 100, 3), group: "g" },
      { ...square("b", 10, 110, 13), group: "g" },
      { ...square("h", 10, 200, 100), helper: true },
    ],
    [],
    ["g"],
  );

  it("counts one object, or one group as a whole, not a selection of more", () => {
    assert.deepEqual(fitsPart(document, ["sq"]), ["sq"]);
    assert.deepEqual(fitsPart(document, ["a", "b"]), ["a", "b"]);
    assert.deepEqual(fitsPart(document, ["a"]), ["a"]);
    assert.equal(fitsPart(document, ["sq", "a", "b"]), null);
    assert.equal(fitsPart(document, ["sq", "h"]), null);
    assert.equal(fitsPart(document, ["h"]), null);
    assert.equal(fitsPart(document, []), null);
    assert.equal(fitsPart(document, ["gone"]), null);
    const hidden = applyAll(document, [
      {
        type: "update-layer",
        id: document.layers[0]?.id as string,
        patch: { visible: false },
      },
    ]).document;
    assert.equal(fitsPart(hidden, ["sq"]), null);
  });

  it("looks once at each object of a hidden layer, however many are selected", () => {
    const ids = Array.from({ length: 400 }, (_, at) => `part-${at}`);
    let looks = 0;
    const hidden = new Proxy(
      ids.map((id) => `hidden ${id}`),
      {
        get(target, key, receiver) {
          looks += typeof key === "string" && /^\d+$/.test(key) ? 1 : 0;
          return Reflect.get(target, key, receiver);
        },
      },
    );
    const base = document.layers[0] as (typeof document.layers)[number];
    const large = {
      ...document,
      objects: Object.fromEntries(
        ids.map((id) => [id, { ...square(id, 1, 0, 0), group: "g" }]),
      ),
      layers: [
        { ...base, id: "away", visible: false, objects: hidden },
        { ...base, objects: ids },
      ],
    };
    assert.deepEqual(fitsPart(large, ids), ids);
    assert.equal(looks <= ids.length, true, `${looks} looks`);
    // Some objects of a group are no part.
    assert.equal(fitsPart(large, ids.slice(0, 2)), null);
  });

  it("says the count as it grows, and offers to place them once it ends", () => {
    const counting = fitsHtml({ count: 0, done: false, capped: false }, "de");
    assert.match(counting, /Zählt, wie viele noch passen …/);
    assert.match(counting, /data-act="fits:place" disabled/);
    assert.match(
      fitsHtml({ count: 3, done: false, capped: false }, "de"),
      /Passt noch 3× …/,
    );
    const done = fitsHtml({ count: 7, done: true, capped: false }, "de");
    assert.match(done, />Passt noch 7×</);
    assert.match(done, /data-act="fits:place">Platzieren</);
    assert.match(
      fitsHtml({ count: 200, done: true, capped: true }),
      />200× or more fit</,
    );
    const none = fitsHtml({ count: 0, done: true, capped: false });
    assert.match(none, />No more fit</);
    assert.match(none, /disabled/);
  });

  it("shows the row below the actions of the selection", () => {
    const html = inspectorHtml(
      {
        title: "Square",
        detail: "Rectangle",
        fields: [],
        fits: { count: 7, done: true, capped: false },
      },
      "en",
    );
    assert.match(html, /<div class="fits" data-fits/);
    assert.match(html, />7× more fit</);
  });
});

describe("the copies laid in one go for a thread", () => {
  it("lie as countFits lays them, and it says every so often where those so far lie", () => {
    // Circles of 20 mm on an artboard of 80 mm: eight more, one by one as in rows.
    const ring: DrawObject = {
      id: "ring",
      name: "Ring",
      kind: "ellipse",
      radiusX: 10,
      radiusY: 10,
      transform: [1, 0, 0, 1, 13, 13],
      style: STYLE,
      process: null,
    };
    const document = {
      ...board([ring]),
      artboard: { width: 80, height: 80 },
    };
    const fits = countFits(document, ["ring"], boxOf);
    const said: number[] = [];
    let clock = 0;
    const laid = layFits(
      document,
      ["ring"],
      boxOf,
      {},
      (matrices) => said.push(matrices.length),
      () => {
        clock += 1;
        return clock;
      },
      1,
    );
    assert.deepEqual(laid, { matrices: fits?.matrices, capped: false });
    assert.equal(fits?.count, 8);
    assert.ok(said.length > 1);
    assert.ok(said.every((count) => count <= (fits?.count ?? 0)));
    // However quick the copies come, once before the search for rows: those one by one.
    const once: number[] = [];
    layFits(
      document,
      ["ring"],
      boxOf,
      {},
      (matrices) => once.push(matrices.length),
      () => 0,
    );
    assert.deepEqual(once, [8]);
    // By the clock of the thread, and without anyone who hears it, the same.
    assert.deepEqual(layFits(document, ["ring"], boxOf, {}), laid);
    assert.equal(layFits(document, ["gone"], boxOf, {}), null);
  });
});

describe("the chat tool count_fits", () => {
  const tool = TOOLS.find((each) => each.name === "count_fits");

  /** A thread that says where the first so many copies lie, for each of the numbers, and then the end. */
  const saying = (counts: readonly number[]): Work => ({
    run: async (job, input, progress) => {
      const laid = await inlineWork.run(job, input);
      for (const count of counts) {
        (progress as (matrices: readonly Matrix[]) => void)(
          (laid as FitsLaid).matrices.slice(0, count),
        );
      }
      return laid;
    },
  });

  it("counts, shows the copies to the window as they are laid, and places them where asked", async () => {
    assert.ok(tool);
    const document = applyAll(board([square("sq", 50, 3, 3)]), [
      { type: "add-group", group: { id: "g", name: "Pair" } },
      {
        type: "update-object",
        id: "sq",
        patch: { group: "g" },
      },
    ]).document;
    const looks: (NestLook | null)[] = [];
    const space: Workspace = {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
      progress: (look) => looks.push(look),
      // The thread says at each of its steps where the copies laid so far lie.
      work: saying([0, 1, 6, 14]),
    };
    assert.deepEqual(await tool.run(space, { ids: ["Square"] } as never), {
      count: 14,
      capped: false,
    });
    assert.equal(space.history.document, document);
    assert.equal(looks.at(-1), null);
    // None laid yet shows nothing new.
    assert.deepEqual(
      looks.flatMap((look) =>
        look?.kind === "fitting"
          ? [[look.count, Object.keys(look.document.objects).length]]
          : [],
      ),
      [
        [1, 2],
        [6, 7],
        [14, 15],
      ],
    );
    // The part by the id of its object counts the same.
    assert.equal(
      ((await tool.run(space, { ids: ["sq"] } as never)) as { count: number })
        .count,
      14,
    );
    // A group by its name, placed as one step.
    const placed = (await tool.run(space, {
      ids: ["Pair"],
      place: true,
    } as never)) as { count: number; copies: string[] };
    assert.equal(placed.count, 14);
    assert.equal(placed.copies.length, 14);
    assert.equal(Object.keys(space.history.document.objects).length, 15);
    // Nothing more fits, and nothing is placed then.
    const quiet: Workspace = {
      history: space.history,
      client: "Test agent",
      changed: () => {},
    };
    assert.deepEqual(
      await tool.run(quiet, { ids: ["g"], place: true } as never),
      { count: 0, capped: false, copies: [] },
    );
  });

  it("counts again where the user changes the drawing meanwhile, and gives up where it changes each time", async () => {
    assert.ok(tool);
    /** A chat whose user puts another square on the drawing in each of the first counts. */
    const meanwhile = (changes: number) => {
      const history = new History(board([square("sq", 50, 3, 3)]));
      const looks: (NestLook | null)[] = [];
      let counted = 0;
      const space: Workspace = {
        history,
        client: "Test agent",
        changed: () => {},
        progress: (look) => looks.push(look),
        work: {
          run: async (job, input, progress) => {
            counted += 1;
            if (counted <= changes) {
              history.commit({
                label: "Add a square",
                author: { kind: "user" },
                operations: [
                  {
                    type: "add-object",
                    layer: history.document.layers[0]?.id as string,
                    index: 0,
                    object: square(`by-hand-${counted}`, 50, 60 * counted, 60),
                  },
                ],
              });
            }
            return saying([1]).run(job, input, progress);
          },
        },
      };
      return { space, looks, counts: () => counted };
    };
    const once = meanwhile(1);
    const made = (await tool.run(once.space, {
      ids: ["sq"],
      place: true,
    } as never)) as { count: number };
    // One less than beside the part alone, as the square of the user keeps its room.
    assert.equal(made.count, 13);
    assert.equal(once.counts(), 2);
    assert.equal(
      Object.keys(once.space.history.document.objects).length,
      2 + 13,
    );
    // The count of the drawing as it was before shows nothing in the window.
    assert.equal(once.looks.length, 2);
    const always = meanwhile(9);
    await assert.rejects(
      async () => tool.run(always.space, { ids: ["sq"] } as never),
      /The drawing changed each time while this was counted/,
    );
    assert.equal(always.counts(), 3);
    assert.deepEqual(always.looks, [null]);
  });

  it("refuses a part without a size", async () => {
    assert.ok(tool);
    // A document of an older Promptline, without groups.
    const { groups: _groups, ...older } = board([
      {
        id: "t",
        name: "Words",
        kind: "text",
        text: "Probe",
        fontFamily: "Inter",
        fontSize: 10,
        transform: [1, 0, 0, 1, 0, 0],
        style: STYLE,
        process: null,
      },
    ]);
    const space: Workspace = {
      history: new History(older),
      client: "Test agent",
      changed: () => {},
    };
    await assert.rejects(
      async () => tool.run(space, { ids: ["Words"] } as never),
      /None of the objects has a size to count/,
    );
  });
});
