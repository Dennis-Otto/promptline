import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import {
  FONT_FILE,
  knownFont,
  learnFont,
  mainFont,
  mainLayout,
} from "../src/main/font.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import {
  alongEdit,
  alongOperations,
  alongSlides,
  curveOf,
  radiusOf,
  shareAt,
  takenArc,
} from "../src/shared/document/along.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import {
  type Along,
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";

const font = mainFont();
const base = { style: DEFAULT_STYLE, process: null };

/** A ring of 40 mm round 100, 100, a line of 200 mm at y 300, and a text far off. */
function board(
  words = "HELLO",
  layout: Record<string, unknown> = {},
): Document {
  return applyAll(createDocument(), [
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "ring",
        kind: "ellipse",
        name: "Ring",
        transform: [1, 0, 0, 1, 100, 100],
        radiusX: 40,
        radiusY: 40,
        ...base,
      } as never,
    },
    {
      type: "add-object",
      layer: "layer-1",
      index: 1,
      object: {
        id: "line",
        kind: "path",
        name: "Line",
        transform: [1, 0, 0, 1, 0, 300],
        d: "M0 0 L200 0",
        ...base,
      } as never,
    },
    {
      type: "add-object",
      layer: "layer-1",
      index: 2,
      object: {
        id: "label",
        kind: "text",
        name: "Label",
        transform: [1, 0, 0, 1, 400, 400],
        text: words,
        fontFamily: "Inter",
        fontSize: 8,
        d: "M0 0 L1 1",
        ...layout,
        ...base,
      } as never,
    },
  ]).document;
}

/** The document without its ring, as after the ring was removed. */
function withoutRing(document: Document): Document {
  return applyAll(document, [{ type: "remove-object", id: "ring" }]).document;
}

const boxIn = (document: Document, id = "label") => {
  const box = boxOf(document.objects[id] as DrawObject);
  assert.ok(box);
  return box;
};

/** The document with the text along a curve, as one step makes it. */
function along(document: Document, how: Along): Document {
  const made = alongEdit(document, "label", how, font);
  assert.ok(typeof made !== "string", String(made));
  return applyAll(document, made.operations).document;
}

describe("a text along a curve", () => {
  it("stands on the top of a circle at three quarters of its way round, and on a line", () => {
    const top = along(board(), { id: "ring", at: 0.75 });
    const box = boxIn(top);
    assert.ok(Math.abs(box.x + box.width / 2 - 100) < 2, JSON.stringify(box));
    // Its letters stand outward, above the top of the ring at y 60.
    assert.ok(box.y + box.height <= 64 && box.y < 56, JSON.stringify(box));
    assert.deepEqual(top.objects.label?.transform, [1, 0, 0, 1, 0, 0]);
    // On a line, above it; 5 mm higher with a distance; below it the other way round.
    const line = boxIn(along(board(), { id: "line" }));
    assert.ok(line.y + line.height <= 300.5 && line.y < 295);
    const lifted = boxIn(along(board(), { id: "line", offset: 5 }));
    assert.ok(
      Math.abs(lifted.y + lifted.height - (line.y + line.height) + 5) < 0.01,
    );
    const flipped = boxIn(along(board(), { id: "line", flip: true }));
    assert.ok(flipped.y >= 299.5 && flipped.y + flipped.height > 305);
    // At the start of an open line it is held to the line; round a circle it goes on.
    // Its middle at the start of an open line, the text goes on straight before it.
    const start = boxIn(along(board(), { id: "line", at: 0 }));
    assert.ok(start.x < -5 && start.width > 20, JSON.stringify(start));
    const end = boxIn(along(board(), { id: "line", at: 1 }));
    assert.ok(end.x + end.width > 205, JSON.stringify(end));
    const round = boxIn(along(board(), { id: "ring", at: 0 }));
    assert.ok(round.x > 130);
  });

  it("reads from the left along the bottom of a circle where flipped, at the same place", () => {
    const bottom = boxIn(along(board(), { id: "ring", at: 0.25, flip: true }));
    // On the bottom of the ring at y 140, its letters standing inward, above it.
    assert.ok(
      Math.abs(bottom.x + bottom.width / 2 - 100) < 2,
      JSON.stringify(bottom),
    );
    assert.ok(
      bottom.y > 125 && bottom.y + bottom.height < 144,
      JSON.stringify(bottom),
    );
    // The share of the curve where it was clicked, for the middle of the text.
    assert.equal(shareAt(board(), { id: "ring" }, [100, 55]), 0.75);
    assert.equal(shareAt(board(), { id: "gone" }, [0, 0]), null);
  });

  it("lays further lines below the first, on their side", () => {
    for (const align of ["left", "center", "right"]) {
      const lines = boxIn(
        along(board("AB\nC", { align, letterSpacing: 0.5, lineHeight: 1.5 }), {
          id: "line",
        }),
      );
      assert.ok(lines.y + lines.height > 301, align);
    }
    // Along the longest part of a path of several, past a point that makes no way.
    const parts = applyAll(board(), [
      {
        type: "update-object",
        id: "line",
        patch: { d: "M0 0 L10 0 M0 50 L100 50 L100 50 L200 50 M0 90 L5 90" },
      },
    ]).document;
    const longest = boxIn(along(parts, { id: "line" }));
    assert.ok(
      Math.abs(longest.y + longest.height - 350) < 1,
      JSON.stringify(longest),
    );
  });

  it("follows its curve in the same step, and a drag slides it along", () => {
    const history = new History(board());
    history.layout = mainLayout;
    const made = alongEdit(
      history.document,
      "label",
      { id: "ring", at: 0.75 },
      font,
    );
    assert.ok(typeof made !== "string");
    history.commit({ ...made, author: { kind: "user" } });
    const before = boxIn(history.document);
    history.commit({
      label: "Bigger",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "ring",
          patch: { radiusX: 60, radiusY: 60 },
        },
      ],
    });
    assert.ok(boxIn(history.document).y < before.y - 15);
    assert.equal(history.steps.at(-1)?.operations.length, 2);
    history.undo();
    assert.deepEqual(boxIn(history.document), before);
    // Dragged to the right of the ring, it slides there, and stands on it again.
    history.commit({
      label: "Drag",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "label",
          patch: { transform: [1, 0, 0, 1, 45, 45] },
        },
      ],
    });
    const text = history.document.objects.label;
    assert.ok(text?.kind === "text");
    assert.ok((text.along?.at ?? 0) < 0.75 && (text.along?.at ?? 0) > 0.85 - 1);
    assert.deepEqual(text.transform, [1, 0, 0, 1, 0, 0]);
  });

  it("stays where it is on a curve that moves with it, and goes as far as it is dragged", () => {
    const wave = "M0 0 C 40 -80 80 -80 120 0 C 160 80 200 80 240 0";
    const history = new History(
      applyAll(board("HELLO WORLD OF LASERS", { fontSize: 6 }), [
        { type: "update-object", id: "line", patch: { d: wave } },
      ]).document,
    );
    history.layout = mainLayout;
    const commit = (operations: readonly Operation[]) =>
      history.commit({ label: "Step", author: { kind: "user" }, operations });
    const made = alongEdit(
      history.document,
      "label",
      { id: "line", at: 0.2 },
      font,
    );
    assert.ok(typeof made !== "string");
    commit(made.operations);
    const at = () => {
      const text = history.document.objects.label;
      return text?.kind === "text" ? text.along?.at : undefined;
    };
    const move = (id: string, dx: number, dy = 0): Operation => {
      const [a, b, c, d, e, f] = (history.document.objects[id] as DrawObject)
        .transform;
      return {
        type: "update-object",
        id,
        patch: { transform: [a, b, c, d, e + dx, f + dy] },
      };
    };
    for (let drag = 0; drag < 5; drag += 1) {
      commit([move("line", 10), move("label", 10)]);
      assert.equal(at(), 0.2);
    }
    // Dragged by next to nothing, it stays too, though its middle lies off its place.
    commit([move("label", 0.1)]);
    assert.equal(at(), 0.2);
    // Dragged far beyond an end, it stops there.
    commit([move("label", 900, 100)]);
    assert.ok((at() ?? 0) > 0.95, String(at()));
    commit([move("label", -1900, 100)]);
    assert.ok((at() ?? 1) < 0.05, String(at()));
  });

  it("runs round the edge of a plaque, not round the small hole in it", () => {
    const hole = "M45 30 A5 5 0 0 1 55 30 A5 5 0 0 1 45 30 Z";
    const plaque = applyAll(board(), [
      {
        type: "update-object",
        id: "line",
        patch: { d: `M0 0 H100 V60 H0 Z ${hole}` },
      },
    ]).document;
    assert.equal(curveOf(plaque, { id: "line" })?.total, 320);
    // An open line has no side that closes it, and the radius is that of the hole.
    const open = applyAll(plaque, [
      { type: "update-object", id: "line", patch: { d: `M0 0 H31 ${hole}` } },
    ]).document;
    const taken = curveOf(open, { id: "line" })?.total ?? 0;
    assert.ok(taken > 31.3 && taken < 31.5, String(taken));
    assert.ok(Math.abs((radiusOf(plaque, "line") ?? 0) - 5) < 0.01);
  });

  it("asks for a text, another curve with a length, and a letter that draws", () => {
    const document = board();
    assert.match(
      alongEdit(document, "ring", { id: "line" }, font) as string,
      /one text/,
    );
    assert.match(
      alongEdit(document, "label", { id: "label" }, font) as string,
      /no other path/,
    );
    assert.match(
      alongEdit(document, "label", { id: "gone" }, font) as string,
      /no other path/,
    );
    const dot = applyAll(document, [
      { type: "update-object", id: "line", patch: { d: "M5 5 L5 5" } },
    ]).document;
    assert.equal(curveOf(dot, { id: "line" }), null);
    assert.match(
      alongEdit(board("   "), "label", { id: "line" }, font) as string,
      /no letter that draws/,
    );
    for (const [wrong, message] of [
      [{ id: "label" }, /runs along is wrong/],
      [{ id: "ring", at: 2 }, /share of its length from 0 to 1/],
      [{ id: "ring", offset: 2000 }, /at most 1000 mm/],
      [{ id: "ring", flip: "yes" }, /the other way round/],
      [null, /runs along is wrong/],
    ] as const) {
      assert.throws(
        () =>
          applyAll(document, [
            {
              type: "update-object",
              id: "label",
              patch: { along: wrong } as never,
            },
          ]),
        message,
      );
    }
  });

  it("changes nothing where it is placed, its curve is gone, or its font unknown", () => {
    const placed = along(board(), { id: "ring" });
    assert.deepEqual(
      alongOperations(placed, () => font),
      [],
    );
    assert.deepEqual(
      alongOperations(placed, () => null),
      [],
    );
    const gone = withoutRing(placed);
    assert.deepEqual(
      alongOperations(gone, () => font),
      [],
    );
    // A move that says where it runs, one of a text along none, or to the same place.
    const moved = (patch: Record<string, unknown>): Operation[] => [
      { type: "update-object", id: "label", patch: patch as never },
    ];
    assert.deepEqual(
      alongSlides(
        placed,
        moved({ transform: [1, 0, 0, 1, 0, 0], along: { id: "ring" } }),
      ),
      [],
    );
    assert.deepEqual(
      alongSlides(board(), moved({ transform: [1, 0, 0, 1, 0, 0] })),
      [],
    );
    assert.deepEqual(
      alongSlides(gone, moved({ transform: [1, 0, 0, 1, 0, 0] })),
      [],
    );
    assert.deepEqual(
      alongSlides(placed, moved({ transform: [1, 0, 0, 1, 0, 0] })),
      [],
    );
    // One whose letters have no outline yet has no middle to go by.
    const bare = applyAll(placed, [
      { type: "update-object", id: "label", patch: { d: undefined } as never },
    ]).document;
    assert.deepEqual(
      alongSlides(bare, moved({ transform: [1, 0, 0, 1, 9, 9] })),
      [],
    );
  });

  it("knows Inter, the fonts of the document, and those of the computer it read", () => {
    const document = board();
    assert.equal(knownFont(document, "Inter"), mainFont());
    assert.equal(knownFont(document, "Mine"), null);
    const bytes = readFileSync(
      createRequire(import.meta.url).resolve(FONT_FILE),
    );
    const kept = {
      ...document,
      fonts: {
        Kept: {
          family: "Kept",
          src: `data:font/woff;base64,${bytes.toString("base64")}`,
        },
      },
    } as Document;
    assert.ok(knownFont(kept, "Kept"));
    learnFont("Mine", null);
    learnFont("Broken", new Uint8Array([1, 2, 3]));
    assert.equal(knownFont(document, "Broken"), null);
    learnFont("Mine", new Uint8Array(bytes));
    assert.ok(knownFont(document, "Mine"));
    // The layout of the main process puts a text in a font it knows onto its curve.
    const moved = applyAll(along(board(), { id: "ring" }), [
      {
        type: "update-object",
        id: "ring",
        patch: { radiusX: 50, radiusY: 50 },
      },
    ]).document;
    assert.equal(mainLayout(moved).length, 1);
  });

  it("is a tool of the chat, which also lets it go", async () => {
    const space: Workspace = {
      history: new History(board()),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "text_along");
    assert.ok(tool);
    const run = async (args: Record<string, unknown>) =>
      tool.run(space, args as never);
    await run({ id: "Label", curve: "Ring", at: 0.25, offset: 2, flip: true });
    assert.deepEqual(
      space.history.document.objects.label?.kind === "text" &&
        space.history.document.objects.label.along,
      {
        id: "ring",
        at: 0.25,
        offset: 2,
        flip: true,
      },
    );
    await run({ id: "label", curve: "line" });
    const box = boxIn(space.history.document);
    await run({ id: "label" });
    const free = space.history.document.objects.label;
    assert.ok(free?.kind === "text");
    assert.equal(free.along, undefined);
    assert.ok(Math.abs((free.transform[4] as number) - box.x) < 0.01);
    await assert.rejects(run({ id: "ring", curve: "line" }), /That is no text/);
    await assert.rejects(run({ id: "label", curve: "label" }), /no other path/);
  });

  it("says in the inspector which curve it runs along, where, and whether flipped", () => {
    const document = along(board(), {
      id: "ring",
      at: 0.25,
      offset: 1.5,
      flip: true,
    });
    const html = inspectorHtml(
      inspect(document, ["label"], () => null, "de"),
      "de",
    );
    assert.match(
      html,
      /data-act="along:pick" aria-pressed="true"[^>]*>An Kurve<\/button><button type="button" class="bend-option" data-act="arcFrom:pick" aria-pressed="false"[^>]*>Radius übernehmen<\/button><\/div><div class="follow-row"><span>Läuft an Ring entlang<\/span><button type="button" class="remove-constraint" data-act="along:release"/,
    );
    assert.match(html, /<input name="along-at" value="25"/);
    assert.match(html, /<input name="along-offset" value="1,5"/);
    assert.match(html, /data-act="along:flip" aria-pressed="true">Umdrehen/);
    assert.equal(html.includes("bend-angle"), false);
    // A curve that is gone is named by its id.
    const gone = withoutRing(document);
    assert.equal(
      inspect(gone, ["label"], () => null).bend?.along?.label,
      "Runs along ring",
    );
    // Told no place and no distance, it is in the middle of its curve and on it.
    const bare = inspect(along(board(), { id: "ring" }), ["label"], () => null)
      .bend?.along;
    assert.deepEqual([bare?.at, bare?.offset, bare?.flip], ["50", "0", false]);
  });
});

describe("a text that takes the radius of another object", () => {
  /** The board with a few more shapes to take a radius from. */
  function shapes(): Document {
    const extra = [
      ["arc", "M0 0 Q50 -50 100 0"],
      ["round", "M0 0 C0 -55 100 -55 100 0 C100 55 0 55 0 0 Z"],
      ["level", "M0 0 Q50 0 100 0"],
      ["flat", "M0 0 L50 0 L100 0"],
      ["square", "M0 0 L100 0 L100 100 L0 100 Z"],
      ["short", "M0 0 L100 0"],
    ] as const;
    return applyAll(board(), [
      ...extra.map(([id, d], index) => ({
        type: "add-object" as const,
        layer: "layer-1",
        index: 3 + index,
        object: {
          id,
          kind: "path",
          name: id,
          transform: [1, 0, 0, 1, 0, 0],
          d,
          ...base,
        } as never,
      })),
      {
        type: "add-object",
        layer: "layer-1",
        index: 7,
        object: {
          id: "egg",
          kind: "ellipse",
          name: "Egg",
          transform: [2, 0, 0, 2, 0, 0],
          radiusX: 30,
          radiusY: 50,
          ...base,
        } as never,
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 8,
        object: {
          id: "box",
          kind: "rect",
          name: "Box",
          transform: [1, 0, 0, 1, 0, 0],
          width: 10,
          height: 10,
          cornerRadius: 0,
          ...base,
        } as never,
      },
    ]).document;
  }

  it("measures the radius of a circle, an ellipse, and a path by three of its points", () => {
    const document = shapes();
    assert.equal(radiusOf(document, "ring"), 40);
    assert.equal(radiusOf(document, "egg"), 80);
    // A curve by the circle through its start, its middle and its end, open or closed.
    assert.ok(Math.abs((radiusOf(document, "arc") as number) - 62.5) < 0.5);
    const round = radiusOf(document, "round") as number;
    assert.ok(round > 40 && round < 55, String(round));
    // Straight sides bend nothing, as a polygon or a star.
    for (const none of [
      "flat",
      "level",
      "short",
      "square",
      "box",
      "label",
      "gone",
    ]) {
      assert.equal(radiusOf(document, none), null, none);
    }
    // With a distance, and down; none where the distance leaves no radius.
    assert.equal(takenArc(document, { id: "ring", offset: 3 }), 43);
    assert.equal(takenArc(document, { id: "ring", down: true }), -40);
    assert.equal(takenArc(document, { id: "ring", offset: -40 }), null);
    assert.equal(takenArc(document, { id: "box" }), null);
  });

  it("follows the radius in the same step, where it stands", async () => {
    const { space, run } = (() => {
      const space: Workspace = {
        history: new History(shapes()),
        client: "Test agent",
        changed: () => {},
      };
      space.history.layout = mainLayout;
      const tool = TOOLS.find((each) => each.name === "text_radius_from");
      assert.ok(tool);
      return {
        space,
        run: async (args: Record<string, unknown>) =>
          tool.run(space, args as never),
      };
    })();
    const text = () => {
      const object = space.history.document.objects.label;
      assert.ok(object?.kind === "text");
      return object;
    };
    assert.deepEqual(await run({ id: "Label", from: "Ring", offset: 3 }), {
      id: "label",
      arc: 43,
    });
    assert.deepEqual(text().transform, [1, 0, 0, 1, 400, 400]);
    space.history.commit({
      label: "Bigger",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "ring",
          patch: { radiusX: 60, radiusY: 60 },
        },
      ],
    });
    assert.equal(text().arc, 63);
    assert.equal(space.history.steps.at(-1)?.operations.length, 2);
    // Down, then letting go: the text keeps the radius it has, on its own.
    await run({ id: "label", from: "ring", down: true });
    assert.equal(text().arc, -60);
    assert.deepEqual(await run({ id: "label" }), { id: "label", arc: -60 });
    assert.equal(text().arcFrom, undefined);
    await run({ id: "label" });
    // From a text along a curve: where it stands, not along it any more.
    await TOOLS.find((each) => each.name === "text_along")?.run(space, {
      id: "label",
      curve: "line",
    } as never);
    const before = boxIn(space.history.document);
    await run({ id: "label", from: "arc" });
    assert.equal(text().along, undefined);
    assert.deepEqual(text().transform, [1, 0, 0, 1, before.x, before.y]);
    // Along a curve again, it lets go of the radius.
    await TOOLS.find((each) => each.name === "text_along")?.run(space, {
      id: "label",
      curve: "line",
    } as never);
    assert.equal(text().arcFrom, undefined);
    await assert.rejects(run({ id: "ring", from: "arc" }), /That is no text/);
    // A text that never bent keeps a radius of none.
    space.history.commit({
      label: "Straight",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "label",
          patch: { arc: undefined } as never,
        },
      ],
    });
    assert.deepEqual(await run({ id: "label" }), { id: "label", arc: 0 });
    await assert.rejects(run({ id: "label", from: "box" }), /no other circle/);
    await assert.rejects(
      run({ id: "label", from: "label" }),
      /no other circle/,
    );
  });

  it("changes nothing where the radius is there, gone, or the font unknown", () => {
    const taken = applyAll(shapes(), [
      {
        type: "update-object",
        id: "label",
        patch: { arcFrom: { id: "ring" }, arc: 40 },
      },
    ]).document;
    assert.deepEqual(
      alongOperations(taken, () => font),
      [],
    );
    const bigger = applyAll(taken, [
      {
        type: "update-object",
        id: "ring",
        patch: { radiusX: 50, radiusY: 50 },
      },
    ]).document;
    assert.deepEqual(
      alongOperations(bigger, () => null),
      [],
    );
    assert.equal(alongOperations(bigger, () => font).length, 1);
    assert.deepEqual(
      alongOperations(withoutRing(taken), () => font),
      [],
    );
    // A text without its outline yet has no curve to run along.
    const bare = applyAll(shapes(), [
      { type: "update-object", id: "label", patch: { d: undefined } as never },
    ]).document;
    assert.equal(curveOf(bare, { id: "label" }), null);
    for (const [wrong, message] of [
      [{ id: "label" }, /whose radius the object label takes is wrong/],
      [{ id: "ring", offset: 2000 }, /at most 1000 mm/],
      [{ id: "ring", down: "yes" }, /bends down/],
      [null, /whose radius the object label takes is wrong/],
    ] as const) {
      assert.throws(
        () =>
          applyAll(shapes(), [
            {
              type: "update-object",
              id: "label",
              patch: { arcFrom: wrong } as never,
            },
          ]),
        message,
      );
    }
    assert.throws(
      () =>
        applyAll(shapes(), [
          {
            type: "update-object",
            id: "label",
            patch: { arcFrom: { id: "ring" }, along: { id: "line" } },
          },
        ]),
      /runs along a curve or takes a radius, not both/,
    );
  });

  it("says in the inspector whose radius it takes, with its distance", () => {
    const taken = applyAll(shapes(), [
      {
        type: "update-object",
        id: "label",
        patch: { arcFrom: { id: "ring", offset: 2.5 }, arc: 42.5 },
      },
    ]).document;
    const html = inspectorHtml(
      inspect(taken, ["label"], () => null, "de"),
      "de",
    );
    assert.match(
      html,
      /data-act="arcFrom:pick" aria-pressed="true"[^>]*>Radius übernehmen<\/button><\/div><div class="follow-row"><span>Radius von Ring<\/span><button type="button" class="remove-constraint" data-act="arcFrom:release"/,
    );
    assert.match(html, /<input name="arcFrom-offset" value="2,5"/);
    assert.match(
      html,
      /data-act="arcFrom:flip" aria-pressed="false">Nach unten/,
    );
    assert.equal(
      inspect(withoutRing(taken), ["label"], () => null).bend?.arcFrom?.label,
      "Radius of ring",
    );
    // Told no distance, its radius is that of the ring.
    const same = applyAll(taken, [
      {
        type: "update-object",
        id: "label",
        patch: { arcFrom: { id: "ring" }, arc: 40 },
      },
    ]).document;
    assert.equal(
      inspect(same, ["label"], () => null).bend?.arcFrom?.offset,
      "0",
    );
  });
});
