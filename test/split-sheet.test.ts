import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { reviewPrompt } from "../src/main/review.ts";
import { inspect } from "../src/renderer/inspector.ts";
import { contextMenu } from "../src/renderer/menu.ts";
import { quickActions } from "../src/renderer/quick-actions.ts";
import {
  heldWithin,
  readSplitSheet,
  seamMoved,
  seamPlace,
  splitNotes,
  splitPreviewSvg,
  splitSheetHtml,
  splitSummary,
} from "../src/renderer/split-sheet.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { checkDocument } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import { MACHINES, type Machine } from "../src/shared/document/machines.ts";
import {
  DEFAULT_MODULES,
  MATERIALS,
} from "../src/shared/document/materials.ts";
import type { Document } from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { largeParts, splitStart } from "../src/shared/document/split-ask.ts";
import { splitPlan } from "../src/shared/document/split-part.ts";
import type { GeometryRequest } from "../src/shared/geometry-request.ts";
import { ask, drawing, FILLED, SMALL_LASER } from "./split-shapes.ts";

const sign = { id: "sign", name: "Sign", d: "M0 0 H600 V200 H0 Z" };
const X1 = { width: 615, height: 320, machine: "x1" };

describe("the sheet that splits a part", () => {
  const document = drawing({
    cut: [{ ...sign, name: "<Sign>" }],
    "engrave-vector": [
      {
        id: "mark",
        style: { ...FILLED, stroke: "#000000" },
        d: "M20 20 H580 V60 H20 Z",
      },
      { id: "line", d: "M20 100 H580" },
    ],
  });
  const plan = splitPlan(document, "sign", ask({ kerf: 0.15 }));

  it("starts with what the drawing says, in the language", () => {
    const html = splitSheetHtml(plan, "de");
    assert.match(html, /&lt;Sign&gt; ist 600 × 200 mm groß/);
    assert.match(html, /<option value="puzzle" selected>Runde Nasen/);
    for (const [name, value] of [
      ["width", "424"],
      ["height", "384"],
      ["kerf", "0,15"],
    ]) {
      assert.match(html, new RegExp(`name="${name}" value="${value}"`));
    }
    assert.match(html, /title="Was auf das Bett passt \(Laser 430\)/);
    const sheet = splitPlan(
      drawing(
        { cut: [{ ...sign, d: "M0 0 H900 V200 H0 Z" }] },
        { width: 700, height: 300 },
      ),
      "sign",
      ask(),
    );
    assert.match(splitSheetHtml(sheet), /What the bed of the artboard takes/);
  });

  it("draws the part with its numbered pieces and a slider for each seam", () => {
    const svg = splitPreviewSvg(plan);
    assert.equal(svg.match(/class="split-piece/g)?.length, 2);
    // The line round a fill isn't drawn twice.
    assert.equal(svg.match(/split-mark filled/g)?.length, 2);
    assert.equal(svg.match(/split-mark lined/g)?.length, 2);
    assert.match(
      svg,
      /data-seam="1" role="slider" tabindex="0" aria-orientation="horizontal" aria-label="Seam 1, 300 mm from the left" aria-valuemin="176(\.\d)?" aria-valuemax="40\d(\.\d)?" aria-valuenow="300"/,
    );
    const both = splitPlan(
      drawing({ cut: [{ ...sign, d: "M0 0 H600 V500 H0 Z" }] }),
      "sign",
      ask(),
    );
    const lines = splitPreviewSvg(both, "de");
    assert.match(lines, /class="split-seam across"/);
    assert.match(lines, /mm von oben/);
    assert.match(lines, /aria-orientation="vertical"/);
  });

  it("moves a seam by the arrows, ten times as far with Shift, and to the ends of its range", () => {
    const place = { at: 300, from: 176, to: 403.9 };
    assert.deepEqual(
      [
        seamMoved(place, "ArrowLeft"),
        seamMoved(place, "ArrowDown"),
        seamMoved(place, "ArrowRight", true),
        seamMoved(place, "PageUp"),
        seamMoved(place, "PageDown", true),
        seamMoved(place, "Home"),
        seamMoved(place, "End"),
        seamMoved(place, "Tab"),
      ],
      [299, 301, 310, 290, 400, 176, 403.9, null],
    );
    assert.equal(heldWithin(place, 500), 403.9);
    // From the edge of the part, whichever way the seam runs.
    const [seam] = plan.seams;
    assert.ok(seam);
    assert.equal(seamPlace({ box: { ...plan.box, x: 100 } }, seam).at, 200);
    assert.equal(
      seamPlace({ box: { ...plan.box, y: 50 } }, { ...seam, axis: "y" }).at,
      250,
    );
  });

  it("reads its fields, or says what is wrong with them", () => {
    assert.deepEqual(
      readSplitSheet(
        { joint: "dovetail", width: "400", height: "300,5", kerf: "0,1" },
        "de",
      ),
      { joint: "dovetail", width: 400, height: 300.5, kerf: 0.1 },
    );
    const wrong = { joint: "strange", width: "400", height: "300", kerf: "0" };
    assert.deepEqual(readSplitSheet(wrong), {
      joint: "puzzle",
      width: 400,
      height: 300,
      kerf: 0,
    });
    for (const more of [
      { width: "" },
      { height: "x" },
      { kerf: "" },
      { kerf: "3" },
      { kerf: "-1" },
    ]) {
      assert.match(
        readSplitSheet({ ...wrong, ...more }) as string,
        /are numbers of mm, the kerf 2 at most/,
      );
    }
    assert.match(readSplitSheet({}) as string, /are numbers of mm/);
    assert.deepEqual(
      readSplitSheet({ joint: "fingers", width: "400", height: "300" }),
      { joint: "fingers", width: 400, height: 300, kerf: 0 },
    );
  });

  it("says what it makes, and where glue is needed", () => {
    assert.match(
      splitSummary(plan, "de"),
      /^2 Stücke von höchstens \d+(,\d)? × 200 mm, 1 Naht\.$/,
    );
    assert.equal(splitNotes(plan, [], "Cut"), "");
    const thin = splitPlan(
      applyAll(drawing({ cut: [{ ...sign, d: "M0 0 H1200 V9 H0 Z" }] }), [
        { type: "update-layer", id: "cut", patch: { kerf: 0.1 } },
      ]).document,
      "sign",
      ask({ kerf: 0.2 }),
    );
    const notes = splitNotes(thin, ["Gear"], "Cut");
    assert.match(notes, /^Seams 1, 2 have no room for a tab/);
    assert.match(notes, /Gear keeps its shape but not its numbers/);
    assert.match(notes, /The layer Cut has a kerf/);
    // No field for a kerf that the seams don't make up for.
    assert.doesNotMatch(splitSheetHtml(thin), /name="kerf"/);
    const mat = splitPlan(
      drawing({ cut: [sign] }, { width: 304.8, height: 304.8, machine: "c1" }),
      "sign",
      ask(),
    );
    assert.doesNotMatch(splitSheetHtml(mat), /name="kerf"/);
    assert.equal(splitNotes(mat, [], "Cut"), "");
  });
});

describe("a part larger than the machine", () => {
  const document = drawing(
    {
      cut: [
        { ...sign, d: "M0 0 H900 V200 H0 Z" },
        { id: "kit", d: "M0 220 H20 V240 H0 Z M880 220 H900 V240 H880 Z" },
        { id: "guide", helper: true, d: "M0 0 H900 V400 H0 Z" },
        { id: "small", d: "M0 250 h20 v20 h-20 Z" },
        { id: "dot", d: "M700 800" },
      ],
      "engrave-vector": [{ id: "bar", d: "M0 0 H900 V200 H0 Z" }],
    },
    X1,
  );

  it("is found among what is selected: what cuts out one part that no place on the bed takes", () => {
    const all = Object.keys(document.objects);
    assert.deepEqual(largeParts(document, [...all, "gone"]), ["sign"]);
    // Larger than the machine, though the artboard would take it, or than the artboard alone.
    const wide = applyAll(document, [
      {
        type: "set-artboard",
        artboard: { width: 1000, height: 500, machine: "x1" },
      },
    ]).document;
    assert.deepEqual(largeParts(wide, all), ["sign"]);
    const paper = applyAll(document, [
      { type: "set-artboard", artboard: { width: 1000, height: 500 } },
    ]).document;
    assert.deepEqual(largeParts(paper, all), []);
    const round = drawing(
      { cut: [sign] },
      { width: 700, height: 300, machine: "x1-rotary" },
    );
    assert.deepEqual(largeParts(round, ["sign"]), []);
  });

  it("is named to the agent, by the inspector and by the first of the quick actions, and splits from the menu", () => {
    const [finding] = checkDocument(document);
    assert.ok(finding);
    assert.equal(finding.kind, "too-large");
    assert.match(
      reviewPrompt([finding], document),
      /Sign \(sign\) is a part larger than the xTool X1 takes: split_part cuts it/,
    );
    const { machine: _, ...plain } = finding;
    assert.match(
      reviewPrompt([plain], document),
      /larger than the artboard takes/,
    );
    const box = () => [0, 0, 1, 1] as const;
    const inspected = (id: string) =>
      inspect(document, [id], box, "en")?.warning as
        | { act?: string; label?: string }
        | undefined;
    assert.equal(inspected("sign")?.act, "menu:split");
    assert.equal(inspected("sign")?.label, "Split into Pieces…");
    assert.equal(inspected("small"), undefined);
    const quick = (selection: string[]) =>
      quickActions(document, selection, "en").map(({ id }) => id);
    assert.equal(quick([])[0], "split");
    assert.equal(quick(["sign"])[0], "split");
    assert.equal(quick(["small"])[0], "round");
    const menu = (large: boolean) =>
      contextMenu({
        selected: 1,
        canPaste: false,
        canPasteStyle: false,
        gridShown: false,
        snapping: false,
        guides: false,
        large,
      } as never).some(
        (item) => item !== null && "id" in item && item.id === "split",
      );
    assert.deepEqual([menu(true), menu(false)], [true, false]);
    assert.equal(
      stepLabel("Split Sign into 3 pieces", "de"),
      "Sign in 3 Stücke teilen",
    );
  });

  it("starts with the thickness and the kerf of its material, on the module that cuts its layer", () => {
    const of = (material: string | null) =>
      splitStart(
        applyAll(document, [
          {
            type: "set-material",
            material: material ? { id: material, name: material } : null,
          },
        ]).document,
        MATERIALS,
        DEFAULT_MODULES,
        [],
        MACHINES[0] as Machine,
      );
    const [layer] = document.layers;
    assert.ok(layer);
    const wood = of("plywood-3");
    assert.deepEqual(
      [wood.thickness, wood.joint, wood.kerf(layer)],
      [3, "puzzle", 0.15],
    );
    const none = of(null);
    assert.deepEqual([none.thickness, none.kerf(layer)], [3, 0]);
    const unknown = MATERIALS.find(
      (each) => each.kerf === undefined && !each.kerfs && !each.kerfMeasured,
    );
    if (unknown) {
      assert.equal(of(unknown.id).kerf(layer), 0);
    }
  });
});

describe("the tool split_part", () => {
  const tool = TOOLS.find((each) => each.name === "split_part");
  assert.ok(tool);

  function space(document: Document, more: Partial<Workspace> = {}) {
    const workspace: Workspace = {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
      ...more,
    };
    const call = (args: Record<string, unknown>) =>
      tool?.run(workspace, args as never) as Promise<Record<string, unknown>>;
    return { workspace, call };
  }
  const board = drawing({ cut: [{ ...sign, d: "M0 0 H900 V200 H0 Z" }] }, X1);

  it("plans without changing anything, then splits as one step and says what it made and where the seams are", async () => {
    const shown: number[] = [];
    const { workspace, call } = space(board, {
      window: { show: (at: number) => shown.push(at) },
    } as unknown as Partial<Workspace>);
    const planned = await call({ part: "Sign", plan: true });
    assert.equal(planned.planned, true);
    assert.equal(workspace.history.document, board);
    assert.deepEqual(planned.part, { name: "Sign", width: 900, height: 200 });
    assert.equal(planned.machine, "xTool X1");
    assert.deepEqual(planned.largest, { width: 609, height: 314 });
    assert.deepEqual(planned.notes, []);
    const made = await call({
      part: "Sign",
      joint: "dovetail",
      seams: [{ seam: "1", at: 400 }],
      kerf: 0.1,
    });
    assert.deepEqual(made.seams, [
      {
        seam: "1",
        runs: "up and down",
        at: 400,
        from: 291.1,
        to: 588.9,
        tabs: 2,
        joins: [[1], [2]],
      },
    ]);
    const pieces = made.pieces as Record<string, unknown>[];
    assert.deepEqual(
      pieces.map(({ number, name, plate, x, y, width }) => [
        number,
        name,
        plate,
        x,
        y,
        width,
      ]),
      [
        [1, "Sign 1/2", 1, 3, 3, 420.05],
        [2, "Sign 2/2", 2, 678, 3, 500.05],
      ],
    );
    assert.deepEqual(
      workspace.history.steps.map(({ label }) => label),
      ["Split Sign into 2 pieces"],
    );
    const after = workspace.history.document;
    assert.ok(
      pieces.every(({ group }) => after.groups?.[group as string]?.piece),
    );
    assert.ok(pieces.every(({ id }) => after.objects[id as string]));
  });

  it("says what to pass on: glue, seams without a tab, numbers that are gone, pieces turned on the bed", async () => {
    const narrow = drawing({
      cut: [
        {
          ...sign,
          d: "M0 0 H1200 V9 H0 Z",
          generator: { type: "slot", slotLength: 1200, slotWidth: 9 },
        },
      ],
    });
    const more = { machines: () => [SMALL_LASER] };
    const layered = applyAll(board, [
      { type: "update-layer", id: "cut", patch: { kerf: 0.1 } },
    ]).document;
    const exported = await space(layered).call({ part: "sign", plan: true });
    assert.deepEqual(
      [exported.kerf, exported.kerfBy, exported.notes],
      [0, "export", []],
    );
    const thin = await space(narrow, more).call({ part: "sign", plan: true });
    assert.match(
      (thin.notes as string[]).join(" "),
      /Seam 1, 2 has no room for a tab .* Sign keeps its shape but not the numbers/,
    );
    const frame = drawing({
      cut: [{ ...sign, d: "M0 0 H600 V200 H0 Z M10 9 H590 V150 H10 Z" }],
    });
    assert.match(
      (
        (await space(frame, more).call({ part: "sign", plan: true }))
          .notes as string[]
      ).join(),
      /Seam 1 passes a place too narrow/,
    );
    const turned = await space(
      drawing({ cut: [{ ...sign, d: "M0 0 H700 V420 H0 Z" }] }),
      more,
    ).call({ part: "sign", joint: "fingers", plan: true });
    assert.match((turned.notes as string[]).join(), /the user glues them/);
    assert.ok(
      (turned.pieces as { turned?: boolean }[]).every((each) => each.turned),
    );
    // One wider than high has its seam across.
    const tall = await space(
      drawing({ cut: [{ ...sign, d: "M0 0 H300 V700 H0 Z" }] }),
      more,
    ).call({ part: "sign", plan: true, width: 300, height: 380 });
    assert.equal((tall.seams as { runs: string }[])[0]?.runs, "across");
    assert.equal(
      (
        await space(
          applyAll(board, [
            { type: "set-artboard", artboard: { width: 700, height: 300 } },
          ]).document,
        ).call({ part: "sign", plan: true })
      ).machine,
      undefined,
    );
  });

  it("refuses a seam that there isn't, and says why a part can't be split", async () => {
    const { call } = space(board);
    await assert.rejects(
      call({ part: "Sign", seams: [{ seam: "4", at: 100 }] }),
      /There is no seam 4: the part takes 1/,
    );
    await assert.rejects(
      call({ part: "Sign", seams: [{ seam: "1", at: 100 }] }),
      /Seam 1 has to lie between 291(\.\d)? and 58\d(\.\d)? mm/,
    );
    await assert.rejects(call({ part: "Nope" }), /no object or group/);
  });

  it("has the window cut the pictures along the seams, in the same step", async () => {
    const pictured = applyAll(board, [
      {
        type: "add-object",
        layer: "cut",
        index: 1,
        object: {
          id: "photo",
          kind: "image",
          name: "Photo",
          transform: [1, 0, 0, 1, 100, 50],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: "engrave-raster",
          width: 700,
          height: 100,
          src: "data:image/png;base64,AAAA",
        },
      } as Operation,
    ]).document;
    const asked: GeometryRequest[] = [];
    const cutting = (
      answer: (request: GeometryRequest) => unknown,
    ): Partial<Workspace> => ({
      geometry: (async (request: GeometryRequest) => {
        asked.push(request);
        return answer(request);
      }) as never,
    });
    const step = (request: GeometryRequest) => ({
      label: request.kind,
      operations: [
        {
          type: "update-object",
          id: request.ids[0],
          patch: { name: `Photo ${request.kind}` },
        },
      ],
    });
    const { workspace, call } = space(pictured, cutting(step));
    await call({ part: "Sign" });
    assert.deepEqual(
      asked.map(({ kind }) => kind),
      ["crop", "clip", "crop", "clip"],
    );
    assert.equal(workspace.history.steps.length, 1);
    assert.equal(
      Object.values(workspace.history.document.objects).filter(
        ({ name }) => name === "Photo clip",
      ).length,
      2,
    );
    await assert.rejects(
      space(pictured).call({ part: "Sign" }),
      /this takes the window/,
    );
    await assert.rejects(
      space(
        pictured,
        cutting(() => ({ unavailable: "the window is closed" })),
      ).call({ part: "Sign" }),
      /A picture on the part couldn't be cut: the window is closed/,
    );
    // Drawn on meanwhile, nothing is split.
    const busy = space(pictured);
    Object.assign(
      busy.workspace,
      cutting((request) => {
        if (busy.workspace.history.steps.length === 0) {
          busy.workspace.history.commit({
            label: "By hand",
            author: { kind: "user" },
            operations: [
              { type: "update-object", id: "photo", patch: { name: "Mine" } },
            ],
          });
        }
        return step(request);
      }),
    );
    await assert.rejects(
      busy.call({ part: "Sign" }),
      /The drawing changed while the pictures were cut/,
    );
  });
});
