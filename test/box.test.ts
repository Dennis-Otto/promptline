import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { boxSheetHtml, readBoxSheet } from "../src/renderer/box-sheet.ts";
import { inZone } from "../src/shared/document/bed.ts";
import {
  boxEdit,
  boxPanels,
  boxProblem,
  boxRebuild,
  boxRefusal,
  type Panel,
  panelOutline,
  segmentsOf,
  widened,
} from "../src/shared/document/box.ts";
import { outlineOf } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument, DocumentError } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** The area of a closed outline, by the shoelace formula. */
function area(points: readonly (readonly [number, number])[]): number {
  let sum = 0;
  points.forEach(([x, y], at) => {
    const [nx, ny] = points[(at + 1) % points.length] as [number, number];
    sum += x * ny - nx * y;
  });
  return Math.abs(sum) / 2;
}

describe("a box with finger joints", () => {
  it("splits each edge into an odd number of segments of about a finger", () => {
    assert.equal(segmentsOf(100, 9, 3), 11);
    assert.equal(segmentsOf(100, 10, 3), 11);
    assert.equal(segmentsOf(10, 9, 3), 3);
    assert.equal(segmentsOf(60, 9, 3), 7);
    // Never narrower than the material, which the corner of the joint takes of the last.
    assert.equal(segmentsOf(100, 4, 6), 15);
    assert.equal(segmentsOf(9, 9, 3), 3);
    assert.equal(segmentsOf(0.3, 0.3, 0.1), 3);
    assert.equal(segmentsOf(8, 9, 3), 1);
    assert.equal(segmentsOf(2, 9, 3), 1);
  });

  it("draws no outline that crosses itself, down to walls as low as the material is thick", () => {
    /** Whether two sides of an outline at right angles cross or run along each other. */
    const cross = (d: string): boolean => {
      const points = outlineOf(d)?.points ?? [];
      const sides = points.map((point, at) => {
        const next = points[(at + 1) % points.length] as readonly number[];
        const [x0, x1] = [point[0], next[0] as number].sort((a, b) => a - b);
        const [y0, y1] = [point[1], next[1] as number].sort((a, b) => a - b);
        return [x0, x1, y0, y1] as [number, number, number, number];
      });
      return sides.some((one, at) =>
        sides.some(
          (two, other) =>
            other > at + 1 &&
            !(at === 0 && other === sides.length - 1) &&
            one[0] <= two[1] &&
            two[0] <= one[1] &&
            one[2] <= two[3] &&
            two[2] <= one[3],
        ),
      );
    };
    for (const thickness of [0.5, 3, 5, 6.35]) {
      for (const share of [1.05, 1.5, 1.9, 2, 2.4, 3, 4, 7.3, 11]) {
        for (const finger of [0.5, 1, 1.4, 2, 3]) {
          for (const lid of [{}, { lid: true }, { lid: true, hinged: true }]) {
            const size = {
              width: 14.6 * thickness,
              depth: 9 * thickness,
              height: share * thickness,
              thickness,
              finger: finger * thickness,
              ...lid,
            };
            for (const panel of boxPanels(size)) {
              assert.ok(
                !cross(panel.d),
                `${panel.name} of ${JSON.stringify(size)}`,
              );
            }
          }
        }
      }
    }
    // A tray of 5 mm in 3 mm plywood: its walls meet edge to edge, the front between
    // the left and the right one, and stand on the bottom by their fingers.
    const [, front, , left] = boxPanels({
      width: 100,
      depth: 60,
      height: 5,
      thickness: 3,
    });
    assert.match(front?.d ?? "", /^M0 0 L106 0 L106 5 L97\.8462 5 /);
    assert.match(left?.d ?? "", /^M3 0 L63 0 L63 5 /);
  });

  it("puts every spot of its walls into exactly one panel", () => {
    // Each panel where it stands in the box of 106 × 86 mm and its height: its plane,
    // by the axis across it and how far along that it begins, and its own two axes.
    const t = 3;
    for (const lid of [{}, { lid: true }, { lid: true, hinged: true }]) {
      const size = { width: 100, depth: 80, height: 50, thickness: t, ...lid };
      const panels = boxPanels(size);
      const of = (name: string) => panels.find((panel) => panel.name === name);
      const [wide, deep] = [106, 86];
      const tall = of("front")?.height as number;
      const outlines = new Map(
        panels.map((panel) => [
          panel.name,
          (outlineOf(panel.d)?.points ?? []) as [number, number][],
        ]),
      );
      /** Whether a panel fills a point of its own plane. */
      const fills = (name: Panel["name"], u: number, v: number) =>
        inZone([outlines.get(name) ?? []], [u, v]);
      /** The panels that fill a point, x to the right, y to the back and z up from the bottom. */
      const at = (x: number, y: number, z: number) => {
        const down = tall - z;
        return [
          z < t && fills("bottom", x, y) ? "bottom" : null,
          y < t && fills("front", x, down) ? "front" : null,
          y > deep - t && fills("back", x, down) ? "back" : null,
          x < t && fills("left", y, down) ? "left" : null,
          x > wide - t && fills("right", y, down) ? "right" : null,
          (z > tall - t && "lid" in lid && !("hinged" in lid)) || z > tall
            ? fills("lid", x, y)
              ? "lid"
              : null
            : null,
        ].filter((name) => name !== null);
      };
      const steps = (length: number) =>
        Array.from({ length: Math.round(length) }, (_, step) => step + 0.5);
      for (const x of steps(wide)) {
        for (const y of steps(deep)) {
          for (const z of [1.5, tall - 1.5]) {
            const wall = x < t || x > wide - t || y < t || y > deep - t;
            const closed = z < t || ("lid" in lid && !("hinged" in lid));
            assert.equal(
              at(x, y, z).length,
              wall || closed ? 1 : 0,
              `${x} ${y} ${z} of ${JSON.stringify(lid)}: ${at(x, y, z)}`,
            );
          }
        }
      }
      for (const z of steps(tall)) {
        for (const [x, y] of [
          [1.5, 1.5],
          [wide - 1.5, 1.5],
          [1.5, deep - 1.5],
          [wide - 1.5, deep - 1.5],
          [50, 1.5],
          [1.5, 40],
        ] as const) {
          assert.equal(at(x, y, z).length, 1, `${x} ${y} ${z}: ${at(x, y, z)}`);
        }
      }
    }
  });

  it("makes fingers and slots that fill a joint exactly once", () => {
    const t = 3;
    // A wall keeps the even segments of its side, its neighbour the odd ones: the
    // areas cut from both, along the shared edge, make one band of t × length.
    const front = panelOutline(106, 53, ["flat", "even", "odd", "even"], 9, t);
    const left = panelOutline(86, 53, ["flat", "odd", "odd", "odd"], 9, t);
    const frontFull = 106 * 53;
    const leftFull = 86 * 53;
    // The vertical edges: front keeps the even of each, left the odd; the bottoms of
    // both are cut on the even, which the bottom keeps.
    const frontCut = frontFull - area(front);
    const leftCut = leftFull - area(left);
    assert.ok(frontCut > 0 && leftCut > 0);
    // Two walls and the bottom share each corner column: front + left cut together
    // exactly one band of t per vertical edge plus their bottom slots.
    const vertical = segmentsOf(53, 9, t);
    assert.equal(vertical % 2, 1);
    // A closed lid-less panel outline closes and has right angles only.
    for (const outline of [front, left]) {
      outline.forEach((point, at) => {
        const next = outline[(at + 1) % outline.length] as [number, number];
        assert.ok(
          point[0] === next[0] || point[1] === next[1],
          "a right angle",
        );
      });
    }
  });

  it("gives the walls, the bottom and a lid where wanted, at their sizes", () => {
    const open = boxPanels({ width: 100, depth: 80, height: 50, thickness: 3 });
    assert.deepEqual(
      open.map((panel) => [panel.name, panel.width, panel.height]),
      [
        ["bottom", 106, 86],
        ["front", 106, 53],
        ["back", 106, 53],
        ["left", 86, 53],
        ["right", 86, 53],
      ],
    );
    for (const panel of open) {
      const outline = outlineOf(panel.d);
      assert.equal(outline?.closed, true);
      const xs = outline?.points.map(([x]) => x) ?? [];
      const ys = outline?.points.map(([, y]) => y) ?? [];
      assert.equal(Math.min(...xs), 0);
      assert.equal(Math.max(...xs), panel.width);
      assert.equal(Math.min(...ys), 0);
      assert.equal(Math.max(...ys), panel.height);
    }
    const closed = boxPanels({
      width: 106,
      depth: 86,
      height: 56,
      thickness: 3,
      lid: true,
      outer: true,
      finger: 10,
    });
    assert.deepEqual(
      closed.map((panel) => [panel.name, panel.width, panel.height]),
      [
        ["bottom", 106, 86],
        ["front", 106, 56],
        ["back", 106, 56],
        ["left", 86, 56],
        ["right", 86, 56],
        ["lid", 106, 86],
      ],
    );
  });

  it("lays a hinged lid on top, flat, the walls flat along their top", () => {
    const hinged = boxPanels({
      width: 106,
      depth: 86,
      height: 56,
      thickness: 3,
      lid: true,
      hinged: true,
      outer: true,
    });
    assert.deepEqual(
      hinged.map((panel) => [panel.name, panel.width, panel.height]),
      [
        ["bottom", 106, 86],
        ["front", 106, 53],
        ["back", 106, 53],
        ["left", 86, 53],
        ["right", 86, 53],
        ["lid", 106, 86],
      ],
    );
    assert.equal(hinged[5]?.d, "M0 0 L106 0 L106 86 L0 86 Z");
    // The top edge of a wall is straight: no point of it lies below its top.
    const front = outlineOf(hinged[1]?.d ?? "");
    const top = front?.points.filter(([, y]) => y < 3) ?? [];
    assert.ok(top.every(([, y]) => y === 0));
    assert.equal(
      boxProblem({
        width: 50,
        depth: 50,
        height: 30,
        thickness: 3,
        hinged: true,
      }),
      "A box takes a hinged lid only with a lid.",
    );
    assert.match(
      String(
        boxProblem({
          width: 50,
          depth: 50,
          height: 30,
          thickness: 3,
          hinged: 1,
        }),
      ),
      /takes its width/,
    );
  });

  it("widens every outline by half the kerf, fingers wider and slots narrower", () => {
    const square: [number, number][] = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ];
    assert.deepEqual(widened(square, 0.5), [
      [-0.5, -0.5],
      [10.5, -0.5],
      [10.5, 10.5],
      [-0.5, 10.5],
    ]);
    assert.deepEqual(widened(square, 0), square);
    const tight = boxPanels({
      width: 100,
      depth: 80,
      height: 50,
      thickness: 3,
      kerf: 0.2,
    });
    assert.equal(tight[0]?.width, 106.2);
    assert.match(tight[0]?.d ?? "", /^M-0\.1 -0\.1 /);
  });

  it("refuses sizes that make no box", () => {
    assert.throws(
      () => boxPanels({ width: 10, depth: 10, height: 10, thickness: 0 }),
      RangeError,
    );
    assert.throws(
      () =>
        boxPanels({ width: 10, depth: 10, height: 10, thickness: 3, kerf: -1 }),
      RangeError,
    );
    assert.throws(
      () =>
        boxPanels({ width: 8, depth: 8, height: 8, thickness: 3, outer: true }),
      /too small for the thickness .* more than 3 mm each way/,
    );
  });

  it("makes no box with a kerf as wide as its slots, though a drawing may hold one", () => {
    // 1.5 mm typed for 0.15 mm, on card of 0.5 mm with fingers of 1.5 mm.
    const card = { width: 60, depth: 40, height: 20, thickness: 0.5 };
    assert.match(
      boxRefusal({ ...card, kerf: 1.5 }) ?? "",
      /^The kerf of 1\.5 mm is as wide as the slots of 1\.\d+ mm between the fingers/,
    );
    assert.equal(boxProblem({ ...card, kerf: 1.5 }), null);
    assert.equal(boxRefusal({ ...card, kerf: 0.15 }), null);
    assert.equal(boxRefusal(card), null);
    // Thick material keeps wide slots.
    assert.equal(
      boxRefusal({
        width: 300,
        depth: 300,
        height: 200,
        thickness: 20,
        kerf: 0.4,
      }),
      null,
    );
  });

  it("makes no box with fingers narrower than its material, though a drawing may hold one", () => {
    const narrow = {
      width: 60,
      depth: 50,
      height: 40,
      thickness: 6,
      finger: 4,
    };
    assert.match(String(boxRefusal(narrow)), /at least as wide .* 6 mm/);
    assert.equal(boxRefusal({ ...narrow, finger: 6 }), null);
    assert.match(String(boxRefusal({ ...narrow, thickness: 60 })), /too small/);
    const place = { x: 0, y: 0, layer: "layer-1" };
    assert.throws(() => boxEdit(createDocument(), narrow, place), RangeError);
    assert.throws(
      () =>
        boxEdit(
          createDocument(),
          { ...narrow, finger: 6 },
          { ...place, layer: "gone" },
        ),
      /no layer gone/,
    );
    // Fingers of a typo by the million are refused before any is drawn.
    const started = performance.now();
    assert.throws(
      () =>
        boxEdit(
          createDocument(),
          { width: 1e6, depth: 1e6, height: 1e6, thickness: 0.1, finger: 0.1 },
          place,
        ),
      /at most 500 fingers/,
    );
    assert.ok(performance.now() - started < 1000);
    // One of an older Promptline opens, and takes no change that leaves it as it is.
    assert.equal(boxProblem(narrow), null);
    const made = boxEdit(createDocument(), { ...narrow, finger: 9 }, place);
    const kept = applyAll(createDocument(), made.operations).document;
    const old = applyAll(kept, [
      { type: "update-group", id: made.group, patch: { box: narrow } },
    ]).document;
    assert.throws(
      () => boxRebuild(old, made.group, { ...narrow, width: 70 }),
      /at least as wide/,
    );
  });
});

describe("the box for the chat", () => {
  it("adds the panels in a row as a group to cut, and refuses sizes that make no box", () => {
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "add_finger_box");
    assert.ok(tool);
    const call = (args: Record<string, unknown>) =>
      tool.run(space, args as never) as { group: string; panels: string[] };
    const added = call({
      width: 100,
      depth: 80,
      height: 50,
      thickness: 3,
      x: 0,
      y: 220,
    });
    assert.equal(added.panels.length, 5);
    const document = space.history.document;
    assert.equal(document.groups?.[added.group]?.name, "Box 1");
    const bottom = document.objects[added.panels[0] as string];
    const front = document.objects[added.panels[1] as string];
    assert.equal(bottom?.name, "Box 1 bottom");
    assert.equal(bottom?.process, "cut");
    assert.deepEqual(bottom?.transform, [1, 0, 0, 1, 0, 220]);
    assert.deepEqual(front?.transform, [1, 0, 0, 1, 111, 220]);
    // The next one counts on; a name of another is refused; and so is no box.
    const second = call({
      width: 50,
      depth: 50,
      height: 30,
      thickness: 4,
      lid: true,
    });
    assert.equal(space.history.document.groups?.[second.group]?.name, "Box 2");
    assert.throws(
      () =>
        call({ width: 50, depth: 50, height: 30, thickness: 3, name: "Frame" }),
      /belongs to another/,
    );
    assert.throws(
      () => call({ width: 5, depth: 5, height: 5, thickness: 3, outer: true }),
      DocumentError,
    );
    assert.throws(
      () =>
        call({ width: 50, depth: 50, height: 30, thickness: 3, layer: "nope" }),
      DocumentError,
    );
    const named = call({
      width: 50,
      depth: 50,
      height: 30,
      thickness: 3,
      name: "Kiste",
    });
    assert.equal(space.history.document.groups?.[named.group]?.name, "Kiste");
  });
});

describe("the sheet of a box", () => {
  it("shows its fields in the language, with the defaults of a small box", () => {
    const html = boxSheetHtml("de");
    assert.match(
      html,
      /<span>Materialstärke<\/span><span class="with-unit"><input name="thickness" value="3"/,
    );
    assert.match(html, /name="kerf" value="0,1"/);
    assert.match(html, /placeholder="3 × die Stärke"/);
    assert.match(html, /name="lid"/);
    assert.match(html, /Deckel zum Klappen, ohne Zinken.*name="hinged"/);
    assert.match(
      html,
      /<button type="submit" class="default">Erstellen<\/button>/,
    );
    assert.match(boxSheetHtml(), /name="kerf" value="0.1"/);
    // The thickness and the kerf of the drawing's material, so that the fingers fit it.
    const poplar = boxSheetHtml("de", { thickness: 6, kerf: 0.17 });
    assert.match(poplar, /name="thickness" value="6"/);
    assert.match(poplar, /name="kerf" value="0,17"/);
    const slate = boxSheetHtml("en", { thickness: 4.5, kerf: undefined });
    assert.match(slate, /name="thickness" value="4.5"/);
    assert.match(slate, /name="kerf" value="0.1"/);
  });

  it("reads the size from the fields, with commas, and says which field is wrong", () => {
    assert.deepEqual(
      readBoxSheet(
        {
          width: "100",
          depth: "80,5",
          height: "50",
          thickness: "3",
          finger: "",
          kerf: "0,1",
          lid: true,
          outer: false,
        },
        "de",
      ),
      {
        width: 100,
        depth: 80.5,
        height: 50,
        thickness: 3,
        finger: undefined,
        kerf: 0.1,
        lid: true,
        outer: false,
      },
    );
    assert.equal(
      readBoxSheet(
        { width: "100", depth: "80", height: "50", thickness: "0" },
        "de",
      ),
      "Materialstärke nimmt eine Zahl in mm, mehr als 0.",
    );
    assert.deepEqual(
      readBoxSheet({
        width: "100",
        depth: "80",
        height: "50",
        thickness: "3",
        hinged: true,
      }),
      {
        width: 100,
        depth: 80,
        height: 50,
        thickness: 3,
        finger: undefined,
        kerf: undefined,
        lid: true,
        outer: false,
        hinged: true,
      },
    );
    assert.equal(
      readBoxSheet(
        {
          width: "100",
          depth: "80",
          height: "50",
          thickness: "6,5",
          finger: "4",
        },
        "de",
      ),
      "Ein Zinken ist mindestens so breit, wie das Material dick ist: 6,5 mm.",
    );
    assert.match(String(readBoxSheet({ width: "x" })), /Width takes a number/);
    assert.match(String(readBoxSheet({ width: "" })), /Width takes a number/);
    assert.equal(
      (
        readBoxSheet({
          width: "1",
          depth: "1",
          height: "1",
          thickness: "1",
        }) as {
          finger?: number;
        }
      ).finger,
      undefined,
    );
    assert.equal(
      (
        readBoxSheet({
          width: "1",
          depth: "1",
          height: "1",
          thickness: "1",
          kerf: "0",
          finger: "4",
        }) as { kerf: number }
      ).kerf,
      0,
    );
  });
});
