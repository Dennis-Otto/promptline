import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Canvas, Kit } from "../src/renderer/canvas/kit.ts";
import {
  drawPassOverlay,
  forgetPassOverlay,
} from "../src/renderer/canvas/pass-overlay.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import {
  PASS_UI,
  type PassAction,
  type PassStack,
  passAct,
  passField,
  passStackHtml,
  passStackOf,
  pickEdit,
  strokeEdit,
  tintOf,
  toolOver,
} from "../src/renderer/pass-stack.ts";
import {
  createDocument,
  type Document,
  type Picture,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  MAX_PASSES,
  MAX_PICKS,
  MAX_STROKES,
  newPass,
  type PrintPasses,
  presetPasses,
} from "../src/shared/document/print-passes.ts";

const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

function picture(passes?: PrintPasses): Picture {
  return {
    id: "photo",
    kind: "image",
    name: "Photo",
    transform: [1, 0, 0, 1, 10, 20],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
    width: 40,
    height: 20,
    src: PNG,
    ...(passes ? { passes } : {}),
  };
}

function onMachine(machine: string, passes?: PrintPasses): Document {
  return applyAll(createDocument({ width: 330, height: 420, machine }), [
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: picture(passes),
    },
  ]).document;
}

/** The passes that an action gives the picture, or its state. */
function passesOf(action: PassAction | null) {
  assert.ok(action?.kind === "edit");
  const operation = action.edit.operations[0] as {
    patch: { passes?: PrintPasses };
  };
  return operation.patch.passes;
}

describe("the stack of prints in the inspector", () => {
  it("shows on a plate of the O1 only, with presets where the picture has none", () => {
    const document = onMachine("o1");
    const stack = passStackOf(document, document.objects.photo as Picture);
    assert.deepEqual(stack, { passes: null, scan: false, ui: PASS_UI });
    assert.equal(passStackOf(onMachine("x1"), picture()), null);
    const html = passStackHtml(stack as PassStack, "de");
    assert.match(html, /Drucke auf dem O1/);
    assert.match(html, /Experimentell/);
    assert.match(html, /data-act="pass:preset:acrylic"/);
    assert.match(html, /Acryl von hinten \(Nachtlicht\)/);
    assert.match(html, /data-act="pass:add"/);
    // The inspector of the picture has it, below its fields.
    const inspection = inspect(document, ["photo"], () => [0, 0, 1, 1]);
    assert.ok(inspection?.passes);
    assert.match(inspectorHtml(inspection), /class="passes"/);
  });

  it("lists each print with its eye, order, ink and button, and the mask of the one edited", () => {
    const passes: PrintPasses = {
      mirror: true,
      passes: [
        { ...newPass("varnish"), name: "Gloss & co" },
        { ...newPass("raised-white"), hidden: true, choke: 0.2 },
        newPass("raised-varnish"),
      ],
    };
    const html = passStackHtml(
      {
        passes,
        scan: true,
        ui: {
          ...PASS_UI,
          active: 1,
          tool: "brush",
          look: "white",
          note: "Done <ok>",
        },
      },
      "en",
    );
    assert.match(html, /Gloss &amp; co/);
    assert.match(html, /data-act="pass:eye:1" aria-pressed="false"/);
    assert.match(
      html,
      /data-act="pass:up:0" aria-pressed|data-act="pass:up:0"[^>]* disabled/,
    );
    assert.match(html, /data-act="pass:down:2"[^>]* disabled/);
    assert.match(html, /data-pass-at="1" aria-current="true"/);
    // Varnish takes gold, raised varnish not.
    assert.match(html, /<option value="gold">Gold foil/);
    assert.equal(html.match(/<option value="gold"/g)?.length, 1);
    assert.match(html, /data-pass-field="choke" value="0.2"/);
    assert.match(html, /data-pass-field="thickness" value="0.5"/);
    assert.match(html, /Where Print 2 prints/);
    assert.match(html, /data-act="pass:tool:brush" aria-pressed="true"/);
    assert.match(html, /Paint over the picture/);
    assert.match(html, /data-act="pass:look:white" aria-pressed="true"/);
    assert.match(html, /data-act="pass:mirror" aria-pressed="true"/);
    assert.match(html, /Done &lt;ok&gt;/);
    // Inks without their numbers show the defaults or nothing; connected unticked.
    const bare = passStackHtml({
      passes: {
        passes: [
          { ink: "varnish", mask: { start: "all" } },
          newPass("white"),
          { ink: "raised-white", mask: { start: "all" } },
        ],
      },
      scan: false,
      ui: { ...PASS_UI, connected: false },
    });
    assert.match(bare, /<option value="matte" selected>/);
    assert.match(bare, /data-pass-field="choke" value="0"/);
    assert.match(bare, /data-pass-field="thickness" value=""/);
    assert.doesNotMatch(bare, /data-pass-field="connected" checked/);
    // A scan of the board lets aligning work.
    const scanned = {
      ...onMachine("o1"),
      bed: {
        photo: {
          src: PNG,
          x: 0,
          y: 0,
          width: 330,
          height: 420,
          taken: "2026-12-15T10:00:00.000Z",
          camera: "board" as const,
          thickness: 0,
        },
      },
    } as Document;
    assert.equal(
      passStackOf(scanned, scanned.objects.photo as Picture)?.scan,
      true,
    );
    assert.equal(
      passStackOf(
        { ...scanned, bed: {} } as Document,
        scanned.objects.photo as Picture,
      )?.scan,
      false,
    );
    // Without a scan, aligning waits for one, and the look shows on grey; a full stack
    // takes no more.
    const full = passStackHtml({
      passes: { passes: Array(MAX_PASSES).fill(newPass("color")) },
      scan: false,
      ui: { ...PASS_UI, active: 99 },
    });
    assert.match(full, /data-act="pass:align" disabled/);
    assert.doesNotMatch(full, /data-act="pass:look:white"[^>]* disabled/);
    assert.match(full, /data-act="pass:add" disabled/);
    assert.match(full, /data-pass-at="7" aria-current="true"/);
    assert.doesNotMatch(full, /pass-note/);
    assert.doesNotMatch(full, /Click a colour/);
    assert.match(
      passStackHtml({
        passes: { passes: [newPass("white")] },
        scan: false,
        ui: { ...PASS_UI, tool: "pick-keep" },
      }),
      /Click a colour of the picture/,
    );
  });
});

describe("the buttons of the stack", () => {
  const stacked = picture(presetPasses("color-white-color"));

  it("give a preset or a pass, the last one edited", () => {
    const acrylic = passAct(picture(), "pass:preset:acrylic", {
      ...PASS_UI,
      tool: "pick",
    });
    assert.deepEqual(passesOf(acrylic), presetPasses("acrylic"));
    assert.equal(acrylic?.kind === "edit" && acrylic.ui.active, 1);
    assert.equal(acrylic?.kind === "edit" && acrylic.ui.tool, null);
    assert.deepEqual(passesOf(passAct(picture(), "pass:add", PASS_UI)), {
      passes: [newPass("color-white")],
    });
    assert.equal(
      passesOf(passAct(stacked, "pass:add", PASS_UI))?.passes[3]?.ink,
      "white",
    );
  });

  it("open, align, look and choose tools without a step", () => {
    assert.deepEqual(passAct(stacked, "pass:open-all", PASS_UI), {
      kind: "open",
    });
    assert.deepEqual(passAct(stacked, "pass:open:2", PASS_UI), {
      kind: "open",
      pass: 2,
    });
    assert.deepEqual(passAct(stacked, "pass:align", PASS_UI), {
      kind: "align",
    });
    const look = passAct(stacked, "pass:look:bare", PASS_UI);
    assert.equal(look?.kind === "ui" && look.ui.look, "bare");
    assert.equal(
      (() => {
        const again = passAct(stacked, "pass:look:bare", {
          ...PASS_UI,
          look: "bare",
        });
        return again?.kind === "ui" && again.ui.look;
      })(),
      null,
    );
    const tool = passAct(stacked, "pass:tool:pick", PASS_UI);
    assert.equal(tool?.kind === "ui" && tool.ui.tool, "pick");
    const off = passAct(stacked, "pass:tool:pick", {
      ...PASS_UI,
      tool: "pick",
    });
    assert.equal(off?.kind === "ui" && off.ui.tool, null);
    const chosen = passAct(stacked, "pass:select:2", PASS_UI);
    assert.equal(chosen?.kind === "ui" && chosen.ui.active, 2);
    // A picture without passes has no rows to act on.
    assert.equal(passAct(picture(), "pass:select:0", PASS_UI), null);
    assert.equal(passAct(stacked, "pass:unknown", PASS_UI), null);
  });

  it("hide, move, remove and mirror passes, and invert and reset a mask", () => {
    const hidden = passesOf(passAct(stacked, "pass:eye:1", PASS_UI));
    assert.equal(hidden?.passes[1]?.hidden, true);
    const shown = passesOf(passAct(picture(hidden), "pass:eye:1", PASS_UI));
    assert.equal(shown?.passes[1]?.hidden, undefined);
    const up = passAct(stacked, "pass:up:1", PASS_UI);
    assert.deepEqual(
      passesOf(up)?.passes.map((pass) => pass.ink),
      ["white", "color", "color"],
    );
    assert.equal(up?.kind === "edit" && up.ui.active, 0);
    const down = passAct(stacked, "pass:down:0", PASS_UI);
    assert.equal(down?.kind === "edit" && down.ui.active, 1);
    const removed = passAct(stacked, "pass:remove:2", {
      ...PASS_UI,
      active: 2,
      tool: "brush",
    });
    assert.equal(passesOf(removed)?.passes.length, 2);
    assert.equal(removed?.kind === "edit" && removed.ui.active, 1);
    assert.equal(removed?.kind === "edit" && removed.ui.tool, "brush");
    // The pass being edited stays it where one before it goes, or one after it.
    for (const [gone, active] of [
      [0, 0],
      [2, 1],
    ] as const) {
      const others = passAct(stacked, `pass:remove:${gone}`, {
        ...PASS_UI,
        active: 1,
      });
      assert.equal(others?.kind === "edit" && others.ui.active, active);
      assert.equal(
        passesOf(others)?.passes[active]?.ink,
        stacked.passes?.passes[1]?.ink,
      );
    }
    const last = passAct(
      picture({ passes: [newPass("white")] }),
      "pass:remove:0",
      {
        ...PASS_UI,
        tool: "pick",
      },
    );
    assert.equal(passesOf(last), undefined);
    assert.equal(last?.kind === "edit" && last.ui.tool, null);
    assert.equal(
      passesOf(passAct(stacked, "pass:mirror", PASS_UI))?.mirror,
      undefined,
    );
    assert.equal(
      passesOf(
        passAct(
          picture({ passes: [newPass("white")] }),
          "pass:mirror",
          PASS_UI,
        ),
      )?.mirror,
      true,
    );
    const inverted = passesOf(
      passAct(stacked, "pass:invert", { ...PASS_UI, active: 1 }),
    );
    assert.equal(inverted?.passes[1]?.mask.invert, true);
    assert.equal(
      passesOf(
        passAct(picture(inverted), "pass:invert", { ...PASS_UI, active: 1 }),
      )?.passes[1]?.mask.invert,
      undefined,
    );
    const busy = picture({
      passes: [
        {
          ...newPass("white"),
          mask: { start: "none", grow: 1, invert: true },
        },
      ],
    });
    assert.deepEqual(
      passesOf(passAct(busy, "pass:clear-mask", PASS_UI))?.passes[0]?.mask,
      { start: "printed" },
    );
  });
});

describe("the fields of the stack", () => {
  const stacked = picture({
    passes: [newPass("varnish"), newPass("white"), newPass("raised-white")],
  });

  it("keep the tolerance, the brush and connected for the canvas", () => {
    const tolerance = passField(stacked, "tolerance", "20,5", null, PASS_UI);
    assert.equal(tolerance?.kind === "ui" && tolerance.ui.tolerance, 20.5);
    assert.equal(passField(stacked, "tolerance", "120", null, PASS_UI), null);
    assert.equal(passField(stacked, "tolerance", " ", null, PASS_UI), null);
    const brush = passField(stacked, "brush", "5", null, PASS_UI);
    assert.equal(brush?.kind === "ui" && brush.ui.brush, 5);
    assert.equal(passField(stacked, "brush", "0", null, PASS_UI), null);
    const connected = passField(stacked, "connected", "false", null, PASS_UI);
    assert.equal(connected?.kind === "ui" && connected.ui.connected, false);
  });

  it("change a pass's ink, finish, choke and height, in its row", () => {
    assert.equal(
      passesOf(passField(stacked, "ink", "relief", 1, PASS_UI))?.passes[1]?.ink,
      "relief",
    );
    assert.equal(passField(stacked, "ink", "gold", 1, PASS_UI), null);
    assert.equal(
      passesOf(passField(stacked, "finish", "gold", 0, PASS_UI))?.passes[0]
        ?.finish,
      "gold",
    );
    assert.equal(passField(stacked, "finish", "gold", 1, PASS_UI), null);
    assert.equal(passField(stacked, "finish", "satin", 0, PASS_UI), null);
    assert.equal(
      passesOf(passField(stacked, "choke", "0,3", 1, PASS_UI))?.passes[1]
        ?.choke,
      0.3,
    );
    assert.equal(
      passesOf(passField(stacked, "choke", "0", 1, PASS_UI))?.passes[1]?.choke,
      undefined,
    );
    assert.equal(passField(stacked, "choke", "5", 1, PASS_UI), null);
    assert.equal(
      passesOf(passField(stacked, "thickness", "1.5", 2, PASS_UI))?.passes[2]
        ?.thickness,
      1.5,
    );
    assert.equal(passField(stacked, "thickness", "9", 2, PASS_UI), null);
    assert.equal(passField(stacked, "name", "x", 2, PASS_UI), null);
    // A picture without passes has no fields of passes.
    assert.equal(passField(picture(), "ink", "white", 0, PASS_UI), null);
  });

  it("change the mask of the pass being edited", () => {
    const ui = { ...PASS_UI, active: 1 };
    assert.equal(
      passesOf(passField(stacked, "start", "none", null, ui))?.passes[1]?.mask
        .start,
      "none",
    );
    assert.equal(passField(stacked, "start", "half", null, ui), null);
    assert.equal(
      passesOf(passField(stacked, "fillHoles", "3", null, ui))?.passes[1]?.mask
        .fillHoles,
      3,
    );
    assert.equal(
      passesOf(passField(stacked, "specks", "0", null, ui))?.passes[1]?.mask
        .specks,
      undefined,
    );
    assert.equal(
      passesOf(passField(stacked, "grow", "-0,2", null, ui))?.passes[1]?.mask
        .grow,
      -0.2,
    );
    assert.equal(passField(stacked, "grow", "-30", null, ui), null);
    assert.equal(
      passesOf(passField(stacked, "smooth", "0.5", null, ui))?.passes[1]?.mask
        .smooth,
      0.5,
    );
    assert.equal(passField(stacked, "smooth", "9", null, ui), null);
  });
});

describe("the tools of the mask on the canvas", () => {
  const stacked = picture(presetPasses("acrylic"));
  const ui = { ...PASS_UI, active: 1, tool: "pick" as const };

  it("pick a colour off or onto the mask of the pass being edited", () => {
    const off = passesOf(pickEdit(stacked, ui, [0.123456, 0.5], "#102030"));
    assert.deepEqual(off?.passes[1]?.mask.picks, [
      {
        x: 0.1235,
        y: 0.5,
        color: "#102030",
        tolerance: PASS_UI.tolerance,
        connected: true,
        keep: false,
      },
    ]);
    const on = passesOf(
      pickEdit(stacked, { ...ui, tool: "pick-keep" }, [0.5, 0.5], "#ffffff"),
    );
    assert.equal(on?.passes[1]?.mask.picks?.[0]?.keep, true);
    const full = picture({
      passes: [
        {
          ...newPass("white"),
          mask: {
            start: "all",
            picks: Array(MAX_PICKS).fill({
              x: 0,
              y: 0,
              color: "#000000",
              tolerance: 1,
              connected: true,
              keep: false,
            }),
          },
        },
      ],
    });
    assert.equal(pickEdit(full, PASS_UI, [0, 0], "#000000"), null);
    assert.equal(pickEdit(picture(), PASS_UI, [0, 0], "#000000"), null);
  });

  it("lay a stroke of the brush, at most so many points, within the picture", () => {
    const points = Array.from({ length: 4001 }, (_, at): [number, number] => [
      at / 4000 - 0.1,
      1.2,
    ]);
    const stroke = passesOf(
      strokeEdit(stacked, { ...ui, tool: "brush", brush: 2 }, points),
    )?.passes[1]?.mask.strokes?.[0];
    assert.equal(stroke?.width, 2);
    assert.equal(stroke?.keep, true);
    assert.ok((stroke?.points.length ?? 0) <= 2000);
    assert.deepEqual(stroke?.points[0], [0, 1]);
    assert.equal(
      passesOf(strokeEdit(stacked, { ...ui, tool: "brush-off" }, [[0.5, 0.5]]))
        ?.passes[1]?.mask.strokes?.[0]?.keep,
      false,
    );
    assert.equal(strokeEdit(stacked, ui, []), null);
    assert.equal(strokeEdit(picture(), ui, [[0, 0]]), null);
    const full = picture({
      passes: [
        {
          ...newPass("white"),
          mask: {
            start: "all",
            strokes: Array(MAX_STROKES).fill({
              points: [[0, 0]],
              width: 1,
              keep: true,
            }),
          },
        },
      ],
    });
    assert.equal(strokeEdit(full, PASS_UI, [[0, 0]]), null);
  });

  it("tint each ink's mask in a colour of its own", () => {
    assert.deepEqual(tintOf(newPass("white")), [255, 0, 170]);
    assert.deepEqual(tintOf(newPass("raised-varnish")), [255, 190, 30]);
    assert.deepEqual(tintOf(newPass("color")), [0, 150, 255]);
  });
});

describe("the tool of the mask over the canvas", () => {
  it("is that of the stack only over its own picture with passes", () => {
    const ui = { ...PASS_UI, tool: "brush" as const };
    const passes = presetPasses("acrylic");
    assert.equal(toolOver(ui, "photo", picture(passes)), "brush");
    assert.equal(toolOver(PASS_UI, "photo", picture(passes)), null);
    // Another picture, one without passes, or nothing selected since.
    assert.equal(toolOver(ui, "other", picture(passes)), null);
    assert.equal(toolOver(ui, "photo", picture()), null);
    assert.equal(toolOver(ui, "photo", null), null);
  });
});

describe("the overlay of the passes on the canvas", () => {
  it("draws its pixels into the box of the picture, made once for them", () => {
    const calls: string[] = [];
    let made = 0;
    const kit = {
      ColorType: { RGBA_8888: "rgba" },
      AlphaType: { Unpremul: "unpremul" },
      ColorSpace: { SRGB: "srgb" },
      MakeImage: (info: { width: number }) => {
        if (info.width === 0) {
          return null;
        }
        made += 1;
        return { delete: () => calls.push("image.delete") };
      },
      XYWHRect: (x: number, y: number, w: number, h: number) => [x, y, w, h],
      Paint: class {
        setAntiAlias() {}
        delete() {
          calls.push("paint.delete");
        }
      },
    } as unknown as Kit;
    const canvas = {
      save: () => calls.push("save"),
      restore: () => calls.push("restore"),
      concat: (matrix: number[]) => calls.push(`concat ${matrix.join(",")}`),
      drawImageRect: (_image: unknown, from: number[], to: number[]) =>
        calls.push(`image ${from.join(",")} ${to.join(",")}`),
    } as unknown as Canvas;
    const pixels = { width: 2, height: 1, rgba: new Uint8Array(8) };
    const overlay = {
      transform: [1, 0, 0, 1, 10, 20] as const,
      width: 40,
      height: 20,
      pixels,
    };
    const view = { scale: 2, offsetX: 5, offsetY: 6 };
    drawPassOverlay(kit, canvas, overlay, view);
    drawPassOverlay(kit, canvas, overlay, view);
    assert.equal(made, 1);
    assert.deepEqual(calls.slice(0, 5), [
      "save",
      "concat 2,0,25,0,2,46,0,0,1",
      "image 0,0,2,1 0,0,40,20",
      "restore",
      "paint.delete",
    ]);
    // New pixels free the picture before; none for pixels it can't take.
    drawPassOverlay(
      kit,
      canvas,
      { ...overlay, pixels: { width: 0, height: 0, rgba: new Uint8Array(0) } },
      view,
    );
    assert.equal(calls.includes("image.delete"), true);
    assert.equal(calls.filter((call) => call.startsWith("image ")).length, 2);
    // After CanvasKit was made anew, the picture is made again, the one before not freed.
    drawPassOverlay(kit, canvas, overlay, view);
    calls.length = 0;
    forgetPassOverlay();
    drawPassOverlay(kit, canvas, overlay, view);
    assert.equal(calls.includes("image.delete"), false);
    assert.equal(made, 3);
  });
});
