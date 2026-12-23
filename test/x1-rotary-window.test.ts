import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { newProblems, reviewPrompt } from "../src/main/review.ts";
import { type LaserIpc, laserHandlers } from "../src/main/x1/ipc.ts";
import type { Laser } from "../src/main/x1/laser.ts";
import {
  actionEdit,
  cupEdit,
  fieldEdit,
  inspect,
  inspectorHtml,
  machineName,
} from "../src/renderer/inspector.ts";
import {
  type DeviceStatuses,
  deviceButtonText,
  deviceEdit,
  laserProblemText,
  laserSheetHtml,
  laserSheetState,
  machineDevice,
} from "../src/renderer/laser-sheet.ts";
import { layerRows } from "../src/renderer/layers.ts";
import { nextSheetDevice } from "../src/renderer/step-bar.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import type { PathBounds } from "../src/renderer/tools/select.ts";
import type { Edit } from "../src/renderer/tools/shapes.ts";
import type { Bed } from "../src/shared/document/bed.ts";
import { cupArtboard, X1_ROTARY } from "../src/shared/document/cup.ts";
import { History } from "../src/shared/document/history.ts";
import { MACHINES } from "../src/shared/document/machines.ts";
import { DEFAULT_MODULES } from "../src/shared/document/materials.ts";
import {
  type Artboard,
  type Cup,
  createDocument,
  type Document,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { twoSidedProblem } from "../src/shared/document/plate-sides.ts";
import { startDocument } from "../src/shared/document/start.ts";
import { deviceName } from "../src/shared/document/steps.ts";
import { textOf } from "../src/shared/i18n.ts";

const bounds: PathBounds = () => [0, 0, 10, 10];

const TUMBLER: Cup = {
  top: 86.9,
  bottom: 67.1,
  handle: 0,
  grip: "outside",
  motorEnd: "top",
};

const round = (cup: Partial<Cup> = {}): Artboard =>
  cupArtboard({ ...TUMBLER, ...cup }, 140, X1_ROTARY);

const BED: Bed = {
  shown: true,
  kept: false,
  photo: {
    src: "data:image/png;base64,AAAA",
    x: 0,
    y: 0,
    width: 615,
    height: 320,
    taken: "2026-12-22T10:00:00.000Z",
    camera: "far",
    thickness: 3,
  },
};

/** What the steps of an edit make of a document. */
const after = (document: Document, edit: Edit | string | null) =>
  applyAll(document, (edit as Edit).operations).document;

const onBed = (artboard: Artboard) =>
  applyAll(createDocument(artboard), [{ type: "set-bed", bed: BED }]).document;

/** A mark of 20 × 10 mm on a layer that engraves, on the module of the layer where one is given. */
const marked = (artboard: Artboard, module?: "55@co2"): Document =>
  applyAll(createDocument(artboard), [
    {
      type: "update-layer",
      id: "layer-1",
      patch: { process: "engrave-vector", ...(module ? { module } : {}) },
    },
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "mark",
        kind: "rect",
        name: "Mark",
        transform: [1, 0, 0, 1, 5, 5],
        style: { fill: "#000000", stroke: null, strokeWidth: 0 },
        process: null,
        width: 20,
        height: 10,
        cornerRadius: 0,
      },
    },
  ] satisfies Operation[]).document;

describe("a cup on the X1's rotary attachment in the inspector", () => {
  it("chooses the X1 round a cup, with a mug of 80 mm, and takes the photo of the bed away", () => {
    const flat = onBed({ width: 615, height: 320, machine: "x1" });
    const mug = after(flat, actionEdit(flat, "machine:x1-rotary", bounds));
    assert.deepEqual(mug.artboard, {
      width: 251.33,
      height: 150,
      machine: X1_ROTARY,
    });
    assert.equal(mug.bed, undefined);
    assert.equal(actionEdit(mug, "machine:x1-rotary", bounds), null);
    const shown = inspect(mug, [], bounds, "de");
    assert.equal(shown.detail, "251,33 × 150 mm · xTool X1 · Drehaufsatz");
    assert.deepEqual(
      shown.fields.map((each) => [each.key, each.value]),
      [
        ["cupTop", "80"],
        ["cupBottom", "80"],
        ["cupHandle", "0"],
        ["artboardHeight", "150"],
      ],
    );
    assert.deepEqual(
      shown.rotary?.rows.map((row) =>
        row.map((each) => [each.act, each.label, each.pressed]),
      ),
      [
        [
          ["cup-grip:outside", "Backen außen", true],
          ["cup-grip:inside", "Backen innen", false],
          ["cup-grip:rollers", "Rollen", false],
        ],
        [
          ["cup-motor:top", "Oben am Motor", true],
          ["cup-motor:bottom", "Unten am Motor", false],
        ],
      ],
    );
    const html = inspectorHtml(shown, "de");
    assert.match(
      html,
      /Drehaufsatz RA3 <span class="experimental" title="Noch hat kein X1[^"]+">Experimentell<\/span>/,
    );
    assert.match(
      html,
      /data-act="cup-grip:rollers" title="Das Objekt liegt auf den Rollen[^"]+" aria-pressed="false">Rollen<\/button>/,
    );
    // The user's own test of a cup takes the mark away, or says that it failed.
    const tested = (state: "works" | "fails") =>
      inspectorHtml(shown, "en", null, false, new Set(), {
        "x1-rotary": {
          state,
          at: "2026-12-22T10:00:00.000Z",
          note: "Mirrored",
        },
      });
    assert.doesNotMatch(tested("works"), /class="experimental/);
    assert.match(
      tested("fails"),
      /class="experimental failed" title="[^"]*Mirrored">/,
    );
    // The O1's attachment holds a cup its own way.
    const printed = createDocument(cupArtboard(TUMBLER, 140));
    assert.equal(inspect(printed, [], bounds).rotary, undefined);
    assert.equal(
      machineName(
        MACHINES.find((each) => each.id === X1_ROTARY) as never,
        textOf("en"),
      ),
      "xTool X1 · rotary",
    );
  });

  it("holds the cup another way by its buttons, and keeps how it is held as its numbers change", () => {
    const document = createDocument(round());
    const act = (what: string, from = document) =>
      actionEdit(from, what, bounds);
    assert.equal(act("cup-grip:outside"), null);
    assert.equal(act("cup-motor:top"), null);
    const rolled = after(document, act("cup-grip:rollers"));
    assert.deepEqual(rolled.artboard, round({ grip: "rollers" }));
    // In the chuck, xTool Studio makes up for its taper, on the rollers nothing does.
    assert.match(
      inspect(document, [], bounds, "de").detail,
      /23 % schmaler, was die Bildkorrektur von xTool Studio ausgleicht$/,
    );
    assert.match(inspect(rolled, [], bounds, "de").detail, /23 % schmaler$/);
    assert.match(
      inspect(rolled, [], bounds, "de").hint ?? "",
      /Links und rechts treffen sich hinten/,
    );
    const turned = after(rolled, act("cup-motor:bottom", rolled));
    assert.deepEqual(turned.artboard.cup, {
      ...TUMBLER,
      grip: "rollers",
      motorEnd: "bottom",
    });
    assert.equal(
      stepLabel((act("cup-grip:rollers") as Edit).label, "de"),
      "Becher anders spannen",
    );
    const typed = (key: "cupTop" | "cupBottom", value: string) =>
      fieldEdit(turned, [], key, value, bounds, "de");
    assert.deepEqual(after(turned, typed("cupBottom", "70")).artboard.cup, {
      ...TUMBLER,
      bottom: 70,
      grip: "rollers",
      motorEnd: "bottom",
    });
    // A pen of 5 mm is the thinnest, and 200 mm all that xTool Studio's canvas has room for.
    assert.equal(after(turned, typed("cupTop", "5")).artboard.cup?.top, 5);
    assert.match(String(typed("cupTop", "201")), /5 bis 200 mm/);
    // A cup laid on a flat bed goes to the O1, and the photo under it away.
    const flat = onBed({ width: 100, height: 60 });
    const laid = after(flat, cupEdit(flat, TUMBLER));
    assert.equal(laid.artboard.machine, "o1-rotary");
    assert.equal(laid.bed, undefined);
  });

  it("takes the same cup from the O1 to the X1 and back, unless it is too large for the X1", () => {
    const printed = createDocument(cupArtboard(TUMBLER, 140));
    const edit = actionEdit(printed, "machine:x1-rotary", bounds) as Edit;
    assert.equal(edit.label, "Set the artboard to 273 × 140 mm");
    const moved = after(printed, edit);
    assert.deepEqual(moved.artboard, round());
    assert.deepEqual(
      after(moved, actionEdit(moved, "machine:o1-rotary", bounds)).artboard,
      printed.artboard,
    );
    const pot = createDocument(
      cupArtboard({ top: 250, bottom: 250, handle: 0 }, 140),
    );
    assert.equal(
      after(pot, actionEdit(pot, "machine:x1-rotary", bounds)).artboard.cup,
      undefined,
    );
  });

  it("starts a drawing with a layer to engrave, as nothing is cut round a cup", () => {
    const machine = MACHINES.find((each) => each.id === X1_ROTARY);
    const document = startDocument("de", machine);
    assert.equal(document.artboard.machine, X1_ROTARY);
    assert.deepEqual(
      document.layers.map((layer) => [layer.name, layer.process]),
      [["Gravur", "engrave-vector"]],
    );
  });

  it("has no back to engrave", () => {
    assert.match(
      twoSidedProblem(createDocument(round()), 0, "jig") ?? "",
      /engraved round a cup, which has no back/,
    );
  });
});

describe("the layers of a cup on the X1", () => {
  it("choose their module, on the rollers another than the CO2", () => {
    const rows = (artboard: Artboard, module?: "55@co2") =>
      layerRows(marked(artboard, module), textOf("de"));
    assert.match(
      rows(round()),
      /<option value="55@co2" selected>CO₂ 55 W<\/option>/,
    );
    const rolled = round({ grip: "rollers" });
    assert.match(
      rows(rolled),
      /<option value="55@co2" disabled>CO₂ 55 W \(nicht auf den Rollen\)<\/option><option value="20@blue" selected>/,
    );
    // One that names the CO2 shows it, with why it doesn't work.
    assert.match(
      rows(rolled, "55@co2"),
      /<option value="55@co2" disabled selected>CO₂ 55 W \(nicht auf den Rollen\)<\/option>/,
    );
  });

  it("tell the agent of the CO2 on the rollers after its turn", () => {
    const rolled = round({ grip: "rollers" });
    const document = marked(rolled, "55@co2");
    const problems = newProblems(marked(rolled), document);
    assert.deepEqual(
      problems.map((each) => each.kind),
      ["rotary-co2"],
    );
    assert.match(
      reviewPrompt(problems, document),
      /- Mark \(mark\) is engraved by the CO2 module round a cup on the rollers/,
    );
  });
});

describe("the sheet of the X1 with a cup on its rotary attachment", () => {
  const PAIRED = {
    paired: true,
    ip: "192.168.1.20",
    name: "X1",
    serial: "S",
    busy: false,
  };
  const NONE = {
    paired: false,
    ip: null,
    name: null,
    serial: null,
    busy: false,
  };
  const statuses: DeviceStatuses = { x1: PAIRED, c1: NONE, o1: NONE };

  it("is the X1's, whose cup stays as it is, with the live video alone", () => {
    assert.equal(machineDevice(X1_ROTARY), "x1");
    assert.equal(deviceButtonText(X1_ROTARY), "xTool X1");
    assert.equal(deviceName(X1_ROTARY), "X1");
    const cup = createDocument(round());
    assert.equal(deviceEdit(cup, "x1"), null);
    assert.equal(after(cup, deviceEdit(cup, "c1")).artboard.machine, "c1");
    const html = (machine: string) =>
      laserSheetHtml(laserSheetState(statuses, null), BED, "de", machine);
    const actions = (machine: string) =>
      [...html(machine).matchAll(/laser-action-button[\s\S]*?<\/button>/g)]
        .length;
    assert.equal(actions(X1_ROTARY), 1);
    assert.match(
      html(X1_ROTARY),
      /darunter passt kein Foto des Betts[\s\S]*data-laser="live"/,
    );
    assert.doesNotMatch(html(X1_ROTARY), /data-laser="capture/);
    assert.ok(actions("x1") > 5);
  });

  it("is the next device of a project that engraves a cup and prints a plate", () => {
    const both = applyAll(marked(round()), [
      { type: "set-plates", plates: 2, machines: ["", "o1"] },
      {
        type: "add-object",
        layer: "layer-1",
        index: 1,
        object: {
          id: "print",
          kind: "rect",
          name: "Print",
          transform: [1, 0, 0, 1, 380, 20],
          style: { fill: "#ff0000", stroke: null, strokeWidth: 0 },
          process: "print-and-cut",
          width: 20,
          height: 10,
          cornerRadius: 0,
        },
      },
    ]).document;
    assert.equal(nextSheetDevice(both), "x1");
  });

  it("takes no photo and measures no height of the bed, and moves nothing for it", async () => {
    const handlers = new Map<string, (...args: unknown[]) => unknown>();
    const ipc: LaserIpc = {
      handle: (channel, run) => {
        handlers.set(channel, run as never);
      },
    };
    // An X1 that no call may reach.
    const phone = laserHandlers(
      ipc,
      {} as Laser,
      new History(createDocument(round())),
      () => assert.fail("nothing changes"),
      async () => assert.fail("nobody is asked"),
    );
    const refused = {
      ok: false,
      problem: "round-cup",
      message: "The artboard is the surface of a cup, not the bed of the X1.",
    } as const;
    for (const [channel, ...args] of [
      ["laser-capture", "far", 3],
      ["laser-capture-measured", 3, null],
      ["laser-capture-mosaic", 3, null],
      ["laser-measure", [[100, 100]]],
    ] as const) {
      assert.deepEqual(
        await handlers.get(channel)?.({}, ...args),
        refused,
        channel,
      );
    }
    assert.deepEqual(await phone.photograph(), refused);
    assert.match(laserProblemText(refused, "de"), /kein Foto des Betts/);
  });
});

describe("the chat's tools for a cup on the X1", () => {
  function workspace(document: Document = createDocument()) {
    const space: Workspace = {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
    };
    const call = (name: string, args: Record<string, unknown> = {}) => {
      const tool = TOOLS.find((each) => each.name === name);
      assert.ok(tool, name);
      return tool.run(space, args as never) as Record<string, unknown>;
    };
    return { space, call };
  }

  it("lay the artboard round it by set_cup, on the X1 where the drawing is the X1's or the call says how it is held", () => {
    const { space, call } = workspace(
      onBed({ width: 615, height: 320, machine: "x1" }),
    );
    assert.deepEqual(call("set_cup", { top: 80, length: 90 }), {
      artboard: {
        width: 251.33,
        height: 90,
        machine: X1_ROTARY,
        cup: {
          top: 80,
          bottom: 80,
          handle: 0,
          grip: "outside",
          motorEnd: "top",
        },
      },
      narrower: 0,
    });
    assert.equal(space.history.document.bed, undefined);
    const blank = workspace();
    const cupOn = (args: Record<string, unknown>) =>
      (
        blank.call("set_cup", { top: 60, length: 90, ...args }) as {
          artboard: Artboard;
        }
      ).artboard;
    assert.equal(cupOn({}).machine, "o1-rotary");
    assert.deepEqual(cupOn({ grip: "rollers" }).cup?.grip, "rollers");
    assert.equal(cupOn({ machine: "o1-rotary" }).machine, "o1-rotary");
    assert.equal(cupOn({ motorEnd: "bottom" }).cup?.motorEnd, "bottom");
    // From the X1 on, the next cup stays there.
    assert.equal(cupOn({}).machine, X1_ROTARY);
    assert.throws(
      () => cupOn({ machine: "o1-rotary", grip: "inside" }),
      /grip and motorEnd are of the X1's rotary attachment/,
    );
    assert.throws(
      () => cupOn({ top: 220 }),
      /The cup is wrong: its top diameter is 5 to 200 mm[.]/,
    );
  });

  it("take the cup along by set_artboard, and the photo of the bed away", () => {
    const { space, call } = workspace(onBed(cupArtboard(TUMBLER, 140)));
    assert.deepEqual(call("set_artboard", { machine: X1_ROTARY }), {
      artboard: round(),
    });
    assert.equal(space.history.document.bed, undefined);
    assert.deepEqual(
      call("set_artboard", { machine: X1_ROTARY, width: 200, height: 80 }),
      { artboard: { width: 200, height: 80, machine: X1_ROTARY } },
    );
  });

  it("choose the values of the diode for the rollers", () => {
    const { space, call } = workspace(marked(round({ grip: "rollers" })));
    Object.assign(space, {
      modules: { get: () => DEFAULT_MODULES, set: () => DEFAULT_MODULES },
    });
    call("set_material", { material: "plywood-3" });
    assert.equal(space.history.document.layers[0]?.laser?.power, 55);
    // The CO2 chosen for all drawings doesn't come onto the rollers of this one.
    call("set_laser_modules", { engrave: "55@co2" });
    assert.equal(space.history.document.layers[0]?.laser?.power, 55);
  });

  it("let what is found of the cup stand, and photograph no bed under it", async () => {
    const { space, call } = workspace(
      createDocument(round({ top: 140, bottom: 140 })),
    );
    const checked = (await call("check_document")) as {
      findings: { kind: string; size: number; places: { key: string }[] }[];
    };
    assert.deepEqual(
      checked.findings.map((each) => [each.kind, each.size, each.places]),
      [["rotary-size", 140, [{ key: "rotary-size:cup-140-140", ids: [] }]]],
    );
    await call("acknowledge_findings", { keys: ["rotary-size:cup-140-140"] });
    const again = (await call("check_document")) as typeof checked;
    assert.deepEqual(again.findings, []);
    // Another cup that is too wide is another finding.
    call("set_cup", { top: 150, length: 100 });
    const other = (await call("check_document")) as typeof checked;
    assert.deepEqual(
      other.findings.map((each) => each.size),
      [150],
    );
    assert.throws(
      () => call("acknowledge_findings", { keys: ["overlap:"] }),
      /no key of a finding/,
    );
    for (const name of [
      "capture_bed",
      "capture_detail_photo",
      "measure_height",
    ]) {
      await assert.rejects(
        async () => call(name, { points: [[10, 10]] }),
        /surface of a cup unrolled, so no photo and no height/,
        name,
      );
    }
    assert.equal(space.history.document.bed, undefined);
  });
});
