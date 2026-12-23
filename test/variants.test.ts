import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import {
  variantPickAt,
  variantPicksHtml,
} from "../src/renderer/variant-picks.ts";
import { checkDocument } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  withoutHelpers,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  pickVariantEdit,
  putInVariantEdit,
  startVariantsEdit,
  VARIANT_GAP,
  variantShift,
  variantsOf,
  variantsWidth,
} from "../src/shared/document/variants.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/**
 * The welcome drawing with relations: the star on the frame, the title on the centre
 * of the circle, the frame as far in as the parameter Rand, and the frame and the
 * circle a group that measures them.
 */
function design(): Document {
  return applyAll(welcomeDocument(), [
    {
      type: "set-parameter",
      name: "Rand",
      parameter: { name: "Rand", expression: "20" },
    },
    {
      type: "update-object",
      id: "frame",
      patch: { formulas: { x: "Rand", width: "260" } },
    },
    {
      type: "update-object",
      id: "star",
      patch: { follows: { id: "frame", side: 0, at: 0.5 } },
    },
    {
      type: "update-object",
      id: "title",
      patch: { centres: { id: "circle" } },
    },
    {
      type: "add-group",
      group: { id: "pair", name: "Paar", measures: ["frame", "circle"] },
    },
    { type: "update-object", id: "frame", patch: { group: "pair" } },
    { type: "update-object", id: "circle", patch: { group: "pair" } },
  ]).document;
}

/** The step that starts variants, which the test expects to be one. */
function started(document: Document, ids: string[], count: 2 | 3) {
  const made = startVariantsEdit(document, ids, count);
  assert.ok(typeof made !== "string", made as string);
  return made;
}

/** Each object as its id, name, variant, x, group and the ids it relates to. */
function rows(document: Document): string[] {
  return Object.values(document.objects).map((object) =>
    [
      object.id,
      object.name,
      object.variant ?? "-",
      object.transform[4],
      object.group ?? "-",
      object.follows?.id ?? object.centres?.id ?? "-",
    ].join(" "),
  );
}

describe("variants side by side", () => {
  it("place each variant to the right of the artboard, as far further as it is wide and a gap", () => {
    const document = welcomeDocument();
    assert.equal(VARIANT_GAP, 20);
    assert.deepEqual(
      (["A", "B", "C"] as const).map((name) => variantShift(document, name)),
      [0, 320, 640],
    );
    assert.deepEqual(variantsOf(document), []);
  });

  it("are as wide together as the last that has objects, which the view fits", () => {
    const document = design();
    const { width } = document.artboard;
    const drafts = (count: 2 | 3) =>
      applyAll(document, started(document, [], count).operations).document;
    assert.equal(variantsWidth(document), width);
    assert.equal(variantsWidth(drafts(2)), 2 * width + VARIANT_GAP);
    const three = drafts(3);
    assert.equal(variantsWidth(three), 3 * width + 2 * VARIANT_GAP);
    // C alone, once A and B are removed, is still in its place.
    const last = applyAll(
      three,
      variantsOf(three)
        .slice(0, 2)
        .flatMap(({ ids }) =>
          ids.map((id): Operation => ({ type: "remove-object", id })),
        ),
    ).document;
    assert.equal(variantsWidth(last), 3 * width + 2 * VARIANT_GAP);
  });

  it("start as the design, which is A, and a copy of it each, with their groups and relations among them their own", () => {
    const made = started(design(), [], 3);
    assert.equal(made.label, "Start 3 variants");
    assert.deepEqual(made.variants, [
      { name: "A", x: 0, ids: ["frame", "star", "circle", "title"] },
      { name: "B", x: 320, ids: ["rect-1", "path-1", "ellipse-1", "text-1"] },
      { name: "C", x: 640, ids: ["rect-2", "path-2", "ellipse-2", "text-2"] },
    ]);
    const after = applyAll(design(), made.operations).document;
    assert.deepEqual(rows(after), [
      "frame Frame A 20 pair -",
      "star Star A 40 - frame",
      "circle Circle A 210 pair -",
      "title Title A 30 - circle",
      "rect-1 Frame B B 340 group-1 -",
      "path-1 Star B B 360 - rect-1",
      "ellipse-1 Circle B B 530 group-1 -",
      "text-1 Title B B 350 - ellipse-1",
      "rect-2 Frame C C 660 group-2 -",
      "path-2 Star C C 680 - rect-2",
      "ellipse-2 Circle C C 850 group-2 -",
      "text-2 Title C C 670 - ellipse-2",
    ]);
    assert.deepEqual(after.groups?.["group-1"], {
      id: "group-1",
      name: "Paar B",
      measures: ["rect-1", "ellipse-1"],
    });
    // A copy moved across lets go of its formula of x, which would put it back.
    assert.deepEqual(after.objects["rect-1"]?.formulas, { width: "260" });
    assert.deepEqual(after.objects.frame?.formulas, {
      x: "Rand",
      width: "260",
    });
    assert.deepEqual(
      variantsOf(after).map((each) => [each.name, each.ids.length]),
      [
        ["A", 4],
        ["B", 4],
        ["C", 4],
      ],
    );
    // Found once for each document, as the canvas asks several times at each step, and
    // kept as it was found.
    assert.equal(variantsOf(after), variantsOf(after));
    assert.ok(Object.isFrozen(variantsOf(after)[0]?.ids));
  });

  it("start from the objects named, letting go of a relation to one left out, and a group that measures nothing as it is", () => {
    const document = applyAll(design(), [
      { type: "add-group", group: { id: "solo", name: "Solo" } },
      { type: "update-object", id: "star", patch: { group: "solo" } },
    ]).document;
    const made = started(document, ["star", "title", "frame"], 2);
    const after = applyAll(document, made.operations).document;
    assert.deepEqual(rows(after).slice(4), [
      "rect-1 Frame B B 340 group-1 -",
      "path-1 Star B B 360 group-2 rect-1",
      "text-1 Title B B 350 - -",
    ]);
    // The copy of the group measures the copy of the frame alone.
    assert.deepEqual(after.groups?.["group-1"], {
      id: "group-1",
      name: "Paar B",
      measures: ["rect-1"],
    });
    assert.deepEqual(after.groups?.["group-2"], {
      id: "group-2",
      name: "Solo B",
    });
    assert.equal(after.objects.circle?.variant, undefined);
  });

  it("start empty in a drawing without objects, and not again while there are variants", () => {
    const empty = started(createDocument(), [], 2);
    assert.deepEqual(empty.operations, []);
    assert.deepEqual(empty.variants, [
      { name: "A", x: 0, ids: [] },
      { name: "B", x: 230, ids: [] },
    ]);
    const after = applyAll(design(), started(design(), [], 2).operations);
    assert.equal(
      startVariantsEdit(after.document, [], 3),
      "The drawing has variants already: pick_variant keeps one of them first.",
    );
  });

  it("put objects into a variant, across by as far as its place lies from theirs", () => {
    const document = applyAll(
      design(),
      started(design(), [], 3).operations,
    ).document;
    const made = putInVariantEdit(document, ["circle", "rect-2"], "B");
    assert.equal(made.label, "Put into variant B");
    const after = applyAll(document, made.operations).document;
    assert.equal(after.objects.circle?.variant, "B");
    assert.equal(after.objects.circle?.transform[4], 530);
    assert.equal(after.objects["rect-2"]?.transform[4], 340);
    // An object drawn on the artboard goes into the place of the variant.
    const drawn = putInVariantEdit(design(), ["frame"], "C");
    const moved = applyAll(design(), drawn.operations).document;
    assert.equal(moved.objects.frame?.transform[4], 660);
    assert.deepEqual(moved.objects.frame?.formulas, { width: "260" });
    // Into the variant it is in, it stays where it is.
    const still = putInVariantEdit(document, ["frame"], "A");
    assert.deepEqual(still.operations, [
      { type: "update-object", id: "frame", patch: { variant: "A" } },
    ]);
  });

  it("keep the one picked on the artboard with its names, and remove the others with their groups, in one step", () => {
    const document = applyAll(
      design(),
      started(design(), [], 3).operations,
    ).document;
    const made = pickVariantEdit(document, "B");
    assert.ok(typeof made !== "string");
    assert.equal(made.label, "Take variant B");
    assert.deepEqual(made.ids, ["rect-1", "path-1", "ellipse-1", "text-1"]);
    const after = applyAll(document, made.operations).document;
    assert.deepEqual(rows(after), [
      "rect-1 Frame - 20 group-1 -",
      "path-1 Star - 40 - rect-1",
      "ellipse-1 Circle - 210 group-1 -",
      "text-1 Title - 30 - ellipse-1",
    ]);
    assert.deepEqual(Object.keys(after.groups ?? {}), ["group-1"]);
    assert.equal(after.groups?.["group-1"]?.name, "Paar");
    assert.deepEqual(variantsOf(after), []);
  });

  it("keep the one picked with one look through the objects for all their groups", () => {
    const ids = Array.from({ length: 300 }, (_, at) => `rect-${at + 1}`);
    const grouped = applyAll(createDocument(), [
      ...ids.map(
        (id): Operation => ({
          type: "add-group",
          group: { id: `set-${id}`, name: id },
        }),
      ),
      ...ids.map(
        (id, index): Operation => ({
          type: "add-object",
          layer: "layer-1",
          index,
          object: {
            id,
            kind: "rect",
            name: id,
            transform: [1, 0, 0, 1, index, 0],
            style: DEFAULT_STYLE,
            process: null,
            group: `set-${id}`,
            width: 1,
            height: 1,
            cornerRadius: 0,
          },
        }),
      ),
    ]).document;
    const document = applyAll(
      grouped,
      started(grouped, [], 2).operations,
    ).document;
    let reads = 0;
    const objects = Object.fromEntries(
      Object.entries(document.objects).map(([id, object]) => [
        id,
        Object.defineProperty({ ...object }, "group", {
          get: () => {
            reads += 1;
            return object.group;
          },
        }),
      ]),
    ) as Document["objects"];
    const made = pickVariantEdit({ ...document, objects }, "B");
    assert.ok(typeof made !== "string");
    assert.equal(
      made.operations.filter((each) => each.type === "remove-group").length,
      300,
    );
    assert.ok(reads <= 5 * 600, `${reads} reads of 600 objects`);
  });

  it("keep A with the names it had, and let go of a relation to an object that goes", () => {
    const document = applyAll(design(), [
      ...started(design(), [], 2).operations,
      { type: "update-object", id: "frame", patch: { name: "Plan B" } },
      {
        type: "update-object",
        id: "star",
        patch: { follows: { id: "rect-1", side: 0, at: 0.5 } },
      },
    ]).document;
    const made = pickVariantEdit(document, "A");
    assert.ok(typeof made !== "string");
    const after = applyAll(document, made.operations).document;
    assert.deepEqual(rows(after), [
      "frame Plan B - 20 pair -",
      "star Star - 40 - -",
      "circle Circle - 210 pair -",
      "title Title - 30 - circle",
    ]);
    assert.equal(after.groups?.pair?.name, "Paar");
  });

  it("keep one of a drawing without groups", () => {
    const document = applyAll(
      welcomeDocument(),
      started(welcomeDocument(), [], 2).operations,
    ).document;
    const made = pickVariantEdit(document, "B");
    assert.ok(typeof made !== "string");
    assert.deepEqual(
      Object.keys(applyAll(document, made.operations).document.objects),
      ["rect-1", "path-1", "ellipse-1", "text-1"],
    );
  });

  it("say which variants there are where the one named isn't", () => {
    assert.equal(
      pickVariantEdit(design(), "B"),
      "The drawing has no variants: start_variants lays them out.",
    );
    const document = applyAll(
      design(),
      started(design(), [], 2).operations,
    ).document;
    assert.equal(
      pickVariantEdit(document, "C"),
      "The drawing has no variant C; it has A, B.",
    );
  });

  it("leave the variants beside the artboard out of the export and the check, and take a letter only", () => {
    const document = applyAll(
      design(),
      started(design(), [], 3).operations,
    ).document;
    assert.deepEqual(Object.keys(withoutHelpers(document).objects), [
      "frame",
      "star",
      "circle",
      "title",
    ]);
    assert.deepEqual(
      checkDocument(document).filter((finding) => finding.kind === "outside"),
      [],
    );
    // Moved off the artboard by hand, the frame of A is beyond it.
    const off = applyAll(document, [
      {
        type: "update-object",
        id: "frame",
        patch: { transform: [1, 0, 0, 1, 400, 20] },
      },
    ]).document;
    assert.deepEqual(
      checkDocument(off)
        .filter((finding) => finding.kind === "outside")
        .flatMap((finding) => finding.ids),
      ["frame"],
    );
    assert.throws(
      () =>
        applyAll(document, [
          {
            type: "update-object",
            id: "frame",
            patch: { variant: "D" } as never,
          },
        ]),
      /The variant of the object frame is A, B or C\./,
    );
  });

  it("name their steps in German", () => {
    assert.equal(stepLabel("Start 2 variants", "de"), "2 Varianten beginnen");
    assert.equal(stepLabel("Put into variant C", "de"), "In Variante C legen");
    assert.equal(stepLabel("Take variant A", "de"), "Variante A nehmen");
  });
});

describe("the buttons that keep a variant", () => {
  it("stand above the middle of the place of each, and say which they keep", () => {
    assert.deepEqual(variantPickAt(welcomeDocument(), "B"), [470, 0]);
    assert.equal(
      variantPicksHtml(["A", "B"], "de"),
      '<button type="button" class="variant-pick" data-variant="A" title="Behält diese Variante auf der Arbeitsfläche; die anderen verschwinden.">Variante A nehmen</button>' +
        '<button type="button" class="variant-pick" data-variant="B" title="Behält diese Variante auf der Arbeitsfläche; die anderen verschwinden.">Variante B nehmen</button>',
    );
    assert.equal(variantPicksHtml([], "en"), "");
    assert.match(variantPicksHtml(["C"], "en"), />Take Variant C</);
  });
});

describe("the tools of variants", () => {
  function workspace(document = design()): Workspace {
    return {
      history: new History(document),
      client: "Claude Code",
      changed: () => {},
    };
  }
  const run = async (space: Workspace, name: string, input: unknown) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool);
    return tool.run(space, input as never);
  };

  it("start variants of the objects named, put one in, and keep the one the user names, each as one step of the agent", async () => {
    const space = workspace();
    const { variants } = (await run(space, "start_variants", {
      count: 2,
      ids: ["Frame", "circle"],
    })) as { variants: { name: string; ids: string[] }[] };
    assert.deepEqual(
      variants.map((each) => [each.name, each.ids]),
      [
        ["A", ["frame", "circle"]],
        ["B", ["rect-1", "ellipse-1"]],
      ],
    );
    assert.deepEqual(
      await run(space, "put_in_variant", { variant: "B", ids: ["Title"] }),
      { ids: ["title"] },
    );
    assert.deepEqual(await run(space, "pick_variant", { variant: "B" }), {
      kept: ["rect-1", "title", "ellipse-1"],
    });
    assert.deepEqual(
      space.history.steps.slice(-3).map((each) => each.label),
      ["Start 2 variants", "Put into variant B", "Take variant B"],
    );
    assert.deepEqual(space.history.steps.at(-1)?.author, {
      kind: "agent",
      client: "Claude Code",
    });
    assert.deepEqual(variantsOf(space.history.document), []);
  });

  it("start empty in an empty drawing without a step, and refuse what doesn't fit", async () => {
    const space = workspace(createDocument());
    const steps = space.history.steps.length;
    assert.deepEqual(await run(space, "start_variants", { count: 3 }), {
      variants: [
        { name: "A", x: 0, ids: [] },
        { name: "B", x: 230, ids: [] },
        { name: "C", x: 460, ids: [] },
      ],
    });
    assert.equal(space.history.steps.length, steps);
    await assert.rejects(
      async () => run(space, "pick_variant", { variant: "A" }),
      /The drawing has no variants/,
    );
    const busy = workspace();
    await run(busy, "start_variants", { count: 2 });
    await assert.rejects(
      async () => run(busy, "start_variants", { count: 2 }),
      /has variants already/,
    );
  });
});
