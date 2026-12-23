import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { addMenu } from "../src/renderer/menu.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { History } from "../src/shared/document/history.ts";
import {
  type Document,
  type DrawObject,
  type Ellipse,
  plateLeft,
} from "../src/shared/document/model.ts";
import type { Operation } from "../src/shared/document/operations.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { plateOf } from "../src/shared/document/plate-objects.ts";
import {
  DEFAULT_REGISTRATION,
  plateSheet,
  registrationEdit,
  stickerEdit,
} from "../src/shared/document/print-cut.ts";
import { membersOf } from "../src/shared/document/refs.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** The contour step of the window: a ring around the circle, right above it. */
const contour = (
  id = "circle-contour",
): { label: string; operations: Operation[] } => ({
  label: "Contour",
  operations: [
    {
      type: "add-object",
      layer: "engrave",
      index: 1,
      object: {
        id,
        kind: "ellipse",
        name: "Contour of the circle",
        transform: [1, 0, 0, 1, 210, 100],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        radiusX: 42,
        radiusY: 42,
      } as DrawObject,
    },
  ],
});

describe("registration marks", () => {
  it("lie at three corners, the bottom right free, printed and grouped", () => {
    const welcome = welcomeDocument();
    const made = registrationEdit(welcome);
    assert.equal(made.label, "Add 3 registration marks");
    assert.equal(stepLabel(made.label, "de"), "3 Passermarken hinzufügen");
    const done = applyAll(welcome, made.operations).document;
    const layer = done.layers[0];
    assert.equal(layer?.name, "Registration marks");
    assert.equal(layer?.process, "print-and-cut");
    const marks = (layer?.objects ?? []).map(
      (id) => done.objects[id] as Ellipse,
    );
    assert.deepEqual(
      marks.map((mark) => [mark.transform[4], mark.transform[5]]),
      [
        [7.5, 7.5],
        [292.5, 7.5],
        [7.5, 192.5],
      ],
    );
    assert.ok(
      marks.every(
        (mark) =>
          mark.radiusX === 2.5 &&
          mark.style.fill === "#000000" &&
          mark.group === made.group,
      ),
    );
    // Four, on the same layer, in German, after those there are.
    const four = registrationEdit(
      done,
      { count: 4, size: 6, margin: 0 },
      "Passermarken",
    );
    const again = applyAll(done, four.operations).document;
    assert.equal(again.layers.length, done.layers.length);
    assert.equal(again.layers[0]?.objects.length, 7);
    const last = again.objects[again.layers[0]?.objects[6] as string];
    assert.deepEqual(last?.transform.slice(4), [297, 197]);
  });

  it("are refused where they don't fit", () => {
    const welcome = welcomeDocument();
    for (const marks of [
      { ...DEFAULT_REGISTRATION, size: 0 },
      { ...DEFAULT_REGISTRATION, margin: -1 },
      { ...DEFAULT_REGISTRATION, margin: 100 },
    ]) {
      assert.throws(
        () => registrationEdit(welcome, marks),
        /larger than 0 mm and fit the artboard/,
      );
    }
  });

  it("come from the + menu and the chat", () => {
    assert.ok(
      addMenu("de").some(
        (item) => "id" in item && item.label === "Passermarken",
      ),
    );
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "add_registration_marks");
    assert.ok(tool);
    const made = tool.run(space, {} as never) as { group: string };
    assert.ok(space.history.document.groups?.[made.group]);
    tool.run(space, { count: 4, size: 4, margin: 3 } as never);
    assert.equal(space.history.document.layers[0]?.objects.length, 7);
  });

  it("lie on the plate that the window shows, or on the one named", () => {
    const space: Workspace = {
      history: new History(
        applyAll(welcomeDocument(), [
          {
            type: "set-plates",
            plates: 3,
            names: ["", "", "Prints"],
            machines: ["", "", "c1"],
          },
        ]).document,
      ),
      client: "Test agent",
      changed: () => {},
      shownPlate: () => 1,
    };
    const tool = TOOLS.find((each) => each.name === "add_registration_marks");
    assert.ok(tool);
    const platesOfMarks = (args: object) => {
      const { group } = tool.run(space, args as never) as { group: string };
      const { document } = space.history;
      return [
        ...new Set(
          membersOf(document, group).map((id) => plateOf(document, id)),
        ),
      ];
    };
    assert.deepEqual(platesOfMarks({}), [1]);
    assert.deepEqual(platesOfMarks({ plate: "Prints" }), [2]);
    assert.deepEqual(platesOfMarks({ plate: 1 }), [0]);
    // At the corners of that plate's own machine.
    const { document } = space.history;
    assert.deepEqual(plateSheet(document, 2), {
      x: plateLeft(document, 2),
      y: 0,
      width: 304.8,
      height: 304.8,
    });
  });
});

describe("stickers", () => {
  it("cut their contour on the layer that cuts, and print the objects", () => {
    const welcome = welcomeDocument();
    const made = stickerEdit(welcome, ["circle"], contour());
    assert.ok(made);
    assert.equal(made.label, "Make a sticker");
    assert.equal(stepLabel(made.label, "de"), "Sticker erstellen");
    const done = applyAll(welcome, made.operations).document;
    const cut = done.layers.find((layer) => layer.process === "cut");
    assert.ok(cut?.objects.includes("circle-contour"));
    const ring = done.objects["circle-contour"] as DrawObject;
    assert.deepEqual(ring.style, {
      fill: null,
      stroke: "#e03131",
      strokeWidth: 0.1,
    });
    assert.equal(done.objects.circle?.process, "print-and-cut");
    // As many stickers as contours: two of two shapes, or one round both.
    const label = (...ids: string[]) =>
      stepLabel(
        stickerEdit(welcome, ["circle", "star"], {
          operations: ids.flatMap((id) => contour(id).operations),
        })?.label ?? "",
        "de",
      );
    assert.equal(
      label("circle-contour", "star-contour"),
      "2 Sticker erstellen",
    );
    assert.equal(label("circle-contour"), "Sticker erstellen");
  });

  it("add a layer that cuts where there is none, and need a contour", () => {
    const engraved: Document = applyAll(welcomeDocument(), [
      { type: "update-layer", id: "layer-1", patch: { process: "score" } },
    ]).document;
    const made = stickerEdit(engraved, ["circle"], contour(), "Schnitt");
    const done = applyAll(engraved, made?.operations ?? []).document;
    assert.equal(done.layers.at(-1)?.name, "Schnitt");
    assert.deepEqual(done.layers.at(-1)?.objects, ["circle-contour"]);
    assert.equal(stickerEdit(engraved, ["circle"], null), null);
    assert.equal(stickerEdit(engraved, ["circle"], { operations: [] }), null);
    // A step that adds no contour makes no sticker.
    assert.equal(
      stickerEdit(engraved, ["circle"], {
        operations: [
          { type: "update-object", id: "circle", patch: { name: "Kreis" } },
        ],
      }),
      null,
    );
  });

  it("are offered with the contour in the inspector", () => {
    const bounds = () => [0, 0, 1, 1] as const;
    const html = inspectorHtml(
      inspect(welcomeDocument(), ["circle"], bounds, "de"),
      "de",
    );
    assert.match(
      html,
      /data-act="sticker" title="Druckt die Auswahl[^"]*">Sticker<\/button>/,
    );
  });

  it("come from the chat, with the contour of the window", async () => {
    const asked: unknown[] = [];
    const answers: unknown[] = [contour(), { unavailable: "no page" }, null];
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
      geometry: async (request) => {
        asked.push(request);
        return answers.shift() as never;
      },
    };
    const tool = TOOLS.find((each) => each.name === "make_sticker");
    assert.ok(tool);
    const call = (args: object) =>
      tool.run(space, args as never) as Promise<{ contours: string[] }>;
    assert.deepEqual(await call({ ids: ["circle"] }), {
      contours: ["circle-contour"],
    });
    assert.deepEqual(asked, [
      { kind: "contour", stickers: true, ids: ["circle"], distance: 2 },
    ]);
    // Around its holes too, where asked.
    answers.unshift(contour("circle-holes"));
    await call({ ids: ["circle"], holes: true });
    assert.deepEqual(asked.at(-1), {
      kind: "contour",
      stickers: true,
      ids: ["circle"],
      distance: 2,
      holes: true,
    });
    await assert.rejects(
      call({ ids: ["circle"], distance: 3 }),
      /The geometry can't be computed: no page/,
    );
    await assert.rejects(
      call({ ids: ["circle"] }),
      /None of them has an outline to cut around/,
    );
    const alone: Workspace = { ...space, geometry: undefined };
    await assert.rejects(
      tool.run(alone, { ids: ["circle"] } as never) as Promise<unknown>,
      /This takes the window of Promptline/,
    );
  });
});
