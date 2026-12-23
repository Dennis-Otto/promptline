import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mainFont } from "../src/main/font.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { parsePath, pointsEdit } from "../src/renderer/tools/points.ts";
import { transformEdit } from "../src/renderer/tools/transform.ts";
import {
  code128Modules,
  ean13Modules,
} from "../src/shared/document/barcodes.ts";
import { boxOf } from "../src/shared/document/check.ts";
import {
  CODE_TYPES,
  type Code,
  codePayload,
  codeProblem,
  codeSummary,
  DEFAULT_QUIET,
  DEFAULT_SIZE,
  MAX_CODE_TEXT,
  MAX_QUIET,
  scaledCode,
} from "../src/shared/document/code-spec.ts";
import {
  CODE_REFUSALS,
  type CodeDrawing,
  codeDrawing,
  codeEdit,
  refusalText,
} from "../src/shared/document/codes.ts";
import { dataMatrixModules } from "../src/shared/document/datamatrix.ts";
import { History } from "../src/shared/document/history.ts";
import {
  checkObject,
  DocumentError,
  type DrawObject,
  type Path,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { qrModules } from "../src/shared/document/qr.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import {
  filledModules,
  outlinesOf,
  readQr,
  runsOf,
  winding,
} from "./code-raster.ts";

const font = mainFont();

const code = (more: Partial<Code> = {}): Code => ({
  type: "qr",
  content: { kind: "text", text: "https://example.com/Probe" },
  quiet: 4,
  width: 30,
  height: 30,
  ...more,
});

const drawn = (made: ReturnType<typeof codeDrawing>): CodeDrawing => {
  assert.ok(!("why" in made), JSON.stringify(made));
  return made;
};

const box = (d: string) =>
  boxOf({
    id: "a",
    kind: "path",
    name: "",
    transform: [1, 0, 0, 1, 0, 0],
    style: { fill: "#000000", stroke: null, strokeWidth: 0 },
    process: null,
    d,
  }) as { x: number; y: number; width: number; height: number };

describe("what a code keeps", () => {
  it("is right for each kind, with what it says and its size", () => {
    assert.equal(codeProblem(code()), null);
    assert.equal(
      codeProblem(
        code({
          content: {
            kind: "wifi",
            ssid: "Muster",
            password: "probe-123",
            security: "WPA",
            hidden: true,
          },
          level: "H",
          invert: true,
        }),
      ),
      null,
    );
    assert.equal(
      codeProblem(
        code({
          content: { kind: "contact", name: "Erika Muster", phone: "0123" },
        }),
      ),
      null,
    );
    assert.equal(
      codeProblem(
        code({ type: "code128", width: 50, height: 15, label: false }),
      ),
      null,
    );
  });

  it("is wrong in each of its parts, which the sentence names", () => {
    const wrong = (raw: unknown, words: RegExp) =>
      assert.match(String(codeProblem(raw)), words);
    wrong(undefined, /its type is qr, datamatrix, code128, ean13/);
    wrong({ type: "qr" }, /it says a text, wifi, contact/);
    wrong(code({ content: { kind: "text", text: " " } }), /its text has 1/);
    wrong(
      code({ content: { kind: "text", text: "x".repeat(MAX_CODE_TEXT + 1) } }),
      /its text has 1/,
    );
    const wifi = { kind: "wifi", ssid: "Muster", security: "WPA" } as const;
    wrong(code({ type: "datamatrix", width: 30, content: wifi }), /Wi-Fi/);
    wrong(code({ content: { ...wifi, ssid: "" } }), /Wi-Fi/);
    wrong(code({ content: { ...wifi, password: "x".repeat(64) } }), /Wi-Fi/);
    wrong(code({ content: { ...wifi, security: "WPA4" as "WPA" } }), /Wi-Fi/);
    wrong(code({ content: { ...wifi, hidden: "yes" as never } }), /Wi-Fi/);
    const contact = { kind: "contact", name: "Erika Muster" } as const;
    wrong(code({ type: "ean13", content: contact }), /contact/);
    wrong(code({ content: { ...contact, name: " " } }), /contact/);
    wrong(code({ content: { ...contact, email: "x".repeat(201) } }), /contact/);
    wrong(code({ width: 30, height: 20 }), /the same for a square code/);
    wrong(code({ width: 0, height: 0 }), /above 0/);
    wrong(code({ width: 1001, height: 1001 }), /above 0/);
    wrong(code({ type: "code128", height: "1" as never }), /above 0/);
    wrong(code({ quiet: 1.5 }), /its quiet zone is 0 to 20/);
    wrong(code({ quiet: -1 }), /its quiet zone/);
    wrong(code({ quiet: MAX_QUIET + 1 }), /its quiet zone/);
    wrong(code({ type: "code128", level: "M" }), /for a QR code alone/);
    wrong(code({ level: "X" as "M" }), /for a QR code alone/);
    wrong(code({ invert: 1 as never }), /inverted/);
    wrong(code({ label: "on" as never }), /has a label/);
  });

  it("scales with its path: a barcode both ways, a square code only the same both ways", () => {
    const bars = code({ type: "code128", width: 50, height: 15 });
    assert.deepEqual(scaledCode(bars, 2, 0.5), {
      ...bars,
      width: 100,
      height: 7.5,
    });
    assert.deepEqual(scaledCode(code(), 1 / 3, 1 / 3), {
      ...code(),
      width: 10,
      height: 10,
    });
    assert.equal(scaledCode(code(), 2, 1), undefined);
  });

  it("says a Wi-Fi network as phones join it, its signs escaped", () => {
    assert.equal(
      codePayload({
        kind: "wifi",
        ssid: 'Muster;Netz"1',
        password: "a:b,c\\",
        security: "WPA",
        hidden: true,
      }),
      'WIFI:T:WPA;S:Muster\\;Netz\\"1;P:a\\:b\\,c\\\\;H:true;;',
    );
    // An open network has no password, even where one is given.
    assert.equal(
      codePayload({
        kind: "wifi",
        ssid: "Probe",
        password: "x",
        security: "nopass",
      }),
      "WIFI:T:nopass;S:Probe;;",
    );
    assert.equal(
      codePayload({ kind: "wifi", ssid: "Probe", security: "WEP" }),
      "WIFI:T:WEP;S:Probe;;",
    );
  });

  it("says a contact as a vCard, the last word of the name its family name", () => {
    assert.equal(
      codePayload({
        kind: "contact",
        name: "Erika Maria Muster",
        organization: "Muster, Probe & Co",
        phone: "+49 123 456",
        email: "erika@example.com",
        url: "https://example.com",
        address: "Probeweg 1\n12345 Musterstadt",
      }),
      [
        "BEGIN:VCARD",
        "VERSION:3.0",
        "N:Muster;Erika Maria;;;",
        "FN:Erika Maria Muster",
        "ORG:Muster\\, Probe & Co",
        "TEL;TYPE=CELL:+49 123 456",
        "EMAIL:erika@example.com",
        "URL:https://example.com",
        "ADR:;;Probeweg 1 12345 Musterstadt;;;;",
        "END:VCARD",
      ].join("\r\n"),
    );
    assert.equal(
      codePayload({ kind: "contact", name: "Probe", phone: " " }),
      "BEGIN:VCARD\r\nVERSION:3.0\r\nN:Probe;;;;\r\nFN:Probe\r\nEND:VCARD",
    );
  });

  it("names what it says in a few words", () => {
    assert.equal(
      codeSummary({ kind: "text", text: "Probe\nMuster" }),
      "Probe Muster",
    );
    assert.equal(
      codeSummary({ kind: "text", text: "x".repeat(50) }),
      `${"x".repeat(39)}…`,
    );
    assert.equal(
      codeSummary({ kind: "wifi", ssid: "Muster", security: "WPA" }),
      "Muster",
    );
    assert.equal(
      codeSummary({ kind: "contact", name: "Erika Muster" }),
      "Erika Muster",
    );
  });
});

describe("the drawing of a code", () => {
  it("fills the dark modules of a QR code, which a camera reads back", () => {
    for (const content of [
      { kind: "text", text: "https://example.com/Probe" },
      { kind: "wifi", ssid: "Muster", password: "probe-123", security: "WPA" },
      { kind: "contact", name: "Erika Muster", email: "erika@example.com" },
    ] as const) {
      const made = drawn(codeDrawing(code({ content, level: "Q" }), null));
      const step = 30 / made.modules;
      const filled = filledModules(made.d, made.modules, made.modules, step);
      assert.deepEqual(filled, qrModules(made.payload, "Q"));
      assert.equal(readQr(filled), codePayload(content));
    }
  });

  it("fills the light modules and the quiet zone of an inverted code instead", () => {
    const made = drawn(codeDrawing(code({ invert: true, quiet: 2 }), null));
    const modules = qrModules(made.payload) as boolean[][];
    const step = 30 / made.modules;
    // One module more round the quiet zone of two, which stays empty.
    const filled = filledModules(made.d, made.modules, made.modules, step, 3);
    const last = made.modules + 4;
    filled.forEach((row, y) => {
      row.forEach((dark, x) => {
        const module = modules[y - 3]?.[x - 3];
        const quiet = x >= 1 && y >= 1 && x <= last && y <= last;
        assert.equal(dark, module === undefined ? quiet : !module, `${x} ${y}`);
      });
    });
  });

  it("fills the modules of a DataMatrix", () => {
    const made = drawn(
      codeDrawing(
        code({
          type: "datamatrix",
          content: { kind: "text", text: "Probe 42" },
          width: 12,
          height: 12,
          quiet: 2,
        }),
        null,
      ),
    );
    assert.equal(made.modules, 14);
    assert.deepEqual(
      filledModules(made.d, 14, 14, 12 / 14),
      dataMatrixModules("Probe 42"),
    );
  });

  it("draws each bar of a barcode as one rectangle, and its text beneath", () => {
    const bars = code({
      type: "code128",
      content: { kind: "text", text: "Probe-42" },
      width: 40,
      height: 10,
      quiet: 10,
      label: true,
    });
    const made = drawn(codeDrawing(bars, font));
    const modules = code128Modules("Probe-42") as boolean[];
    assert.equal(made.modules, modules.length);
    const step = 40 / modules.length;
    const row = filledModules(made.d, modules.length, 1, step)[0];
    assert.deepEqual(row, modules);
    assert.equal(
      outlinesOf(made.d).length,
      runsOf(modules).filter((_, at) => at % 2 === 0).length,
    );
    const all = box(made.d);
    assert.equal(all.x, 0);
    assert.equal(Math.round(all.width * 1000) / 1000, 40);
    // The text stands beneath the bars, no wider than they are.
    assert.ok(
      all.y + all.height > 10.5 && all.y + all.height < 14,
      String(all.height),
    );
    const plain = drawn(codeDrawing({ ...bars, label: false }, null));
    assert.equal(box(plain.d).height, 10);
  });

  it("fits a long text under a barcode to the width of its bars", () => {
    const long = drawn(
      codeDrawing(
        code({
          type: "code128",
          content: { kind: "text", text: "0123456789".repeat(4) },
          width: 30,
          height: 30,
          quiet: 10,
          label: true,
        }),
        font,
      ),
    );
    const all = box(long.d);
    assert.ok(
      all.x >= -0.01 && all.x + all.width <= 30.01,
      JSON.stringify(all),
    );
  });

  it("draws an EAN-13 with its longer guards and its digits, the first left of the bars", () => {
    const ean = code({
      type: "ean13",
      content: { kind: "text", text: "400638133393" },
      ...DEFAULT_SIZE.ean13,
      quiet: DEFAULT_QUIET.ean13,
      label: true,
    });
    const made = drawn(codeDrawing(ean, font));
    assert.equal(made.modules, 95);
    assert.equal(made.payload, "400638133393");
    const step = DEFAULT_SIZE.ean13.width / 95;
    const bars = ean13Modules("4006381333931");
    assert.deepEqual(filledModules(made.d, 95, 1, step)[0], bars);
    // Below the other bars, only the guards reach on.
    const outlines = outlinesOf(made.d);
    const below = DEFAULT_SIZE.ean13.height + 2 * step;
    const low = bars.map(
      (_, x) => winding(outlines, (x + 0.5) * step, below) !== 0,
    );
    assert.deepEqual(
      low.flatMap((dark, x) => (dark ? [x] : [])),
      [0, 2, 46, 48, 92, 94],
    );
    const all = box(made.d);
    assert.ok(all.x < -4 * step, String(all.x));
    // Without its digits, no guard reaches below the bars.
    const plain = drawn(codeDrawing({ ...ean, label: false }, null));
    assert.equal(box(plain.d).height, DEFAULT_SIZE.ean13.height);
  });

  it("fills the spaces of an inverted barcode, with its quiet zones and a margin above and below", () => {
    const bars = code({
      type: "ean13",
      content: { kind: "text", text: "4006381333931" },
      width: 19,
      height: 10,
      quiet: 11,
      label: true,
      invert: true,
    });
    const made = drawn(codeDrawing(bars, font));
    const step = 0.2;
    const row = filledModules(made.d, 95, 1, step, 11)[11] as boolean[];
    const modules = ean13Modules("4006381333931");
    assert.deepEqual(row, [
      ...new Array(11).fill(true),
      ...modules.map((dark) => !dark),
      ...new Array(11).fill(true),
    ]);
    const all = box(made.d);
    assert.equal(all.x, -2.2);
    assert.equal(Math.round(all.y * 1000) / 1000, -0.4);
    // The margin under the bars is filled right across, no guard in it, and the digits stand beneath.
    const outlines = outlinesOf(made.d);
    assert.ok(
      modules.every((_, x) => winding(outlines, (x + 0.5) * step, 10.3) !== 0),
    );
    assert.ok(all.y + all.height > 10.4 + step, String(all.height));
  });

  it("says why it can't be drawn", () => {
    const refused = (more: Partial<Code>, aFont = font) =>
      codeDrawing(code(more), aFont);
    assert.deepEqual(
      refused({
        content: { kind: "text", text: "ü".repeat(2000) },
        level: "H",
      }),
      { why: "tooLong" },
    );
    assert.deepEqual(
      refused({
        type: "datamatrix",
        content: { kind: "text", text: "1".repeat(2700) },
      }),
      { why: "tooLong" },
    );
    assert.deepEqual(
      refused({ type: "datamatrix", content: { kind: "text", text: "5 €" } }),
      { why: "latin1" },
    );
    assert.deepEqual(
      refused({ type: "code128", content: { kind: "text", text: "Grüße" } }),
      { why: "ascii" },
    );
    assert.deepEqual(
      refused({ type: "ean13", content: { kind: "text", text: "123" } }),
      { why: "digits" },
    );
    assert.deepEqual(
      refused({
        type: "ean13",
        content: { kind: "text", text: "4006381333932" },
      }),
      { why: "check", check: 1 },
    );
    assert.deepEqual(refused({ type: "code128", label: true }, null as never), {
      why: "font",
    });
    for (const why of CODE_REFUSALS) {
      assert.match(refusalText(why, 7), /\.$/);
    }
    assert.match(refusalText("check", 7), /which is 7\./);
  });
});

describe("the step of a code", () => {
  it("adds it black and filled at the top of its layer, keeping the code", () => {
    const document = welcomeDocument();
    const layer = document.layers[0]?.id as string;
    const qr = code();
    const made = codeEdit(document, qr, drawn(codeDrawing(qr, null)), {
      layer,
      x: 10,
      y: 20,
      name: "QR-Code",
    });
    assert.equal(made.label, "Add the QR code of https://example.com/Probe");
    const after = applyAll(document, made.operations).document;
    const path = after.objects[made.ids[0] as string] as Path;
    checkObject(path);
    assert.equal(path.name, "QR-Code");
    assert.deepEqual(path.transform, [1, 0, 0, 1, 10, 20]);
    assert.deepEqual(path.style, {
      fill: "#000000",
      stroke: null,
      strokeWidth: 0,
    });
    assert.deepEqual(path.code, qr);
    assert.equal(after.layers[0]?.objects.at(-1), path.id);
    for (const type of CODE_TYPES.slice(1)) {
      const other = code({
        type,
        content: { kind: "text", text: "123456789012" },
        width: 20,
        height: 20,
        label: false,
      });
      assert.match(
        codeEdit(document, other, drawn(codeDrawing(other, null)), {
          layer,
          x: 0,
          y: 0,
          name: "x",
        }).label,
        type === "datamatrix"
          ? /^Add the DataMatrix of/
          : /^Add the barcode of/,
      );
    }
    const changed = codeEdit(
      after,
      { ...qr, level: "H" },
      drawn(codeDrawing({ ...qr, level: "H" }, null)),
      { id: path.id },
    );
    assert.equal(changed.label, "Change the code of https://example.com/Probe");
    const again = applyAll(after, changed.operations).document.objects[
      path.id
    ] as Path;
    assert.equal(again.code?.level, "H");
    assert.notEqual(again.d, path.d);
  });

  it("is refused by the check of a document where it is wrong", () => {
    const document = welcomeDocument();
    const layer = document.layers[0]?.id as string;
    const made = codeEdit(document, code(), drawn(codeDrawing(code(), null)), {
      layer,
      x: 0,
      y: 0,
      name: "x",
    });
    const path = applyAll(document, made.operations).document.objects[
      made.ids[0] as string
    ] as Path;
    assert.throws(
      () => checkObject({ ...path, code: { ...code(), quiet: 99 } }),
      /The code of .* is wrong: its quiet zone is 0 to 20 modules\./,
    );
  });

  it("offers its sheet in the inspector", () => {
    const document = welcomeDocument();
    const layer = document.layers[0]?.id as string;
    const made = codeEdit(document, code(), drawn(codeDrawing(code(), null)), {
      layer,
      x: 0,
      y: 0,
      name: "x",
    });
    const after = applyAll(document, made.operations).document;
    const inspection = inspect(after, made.ids, () => null, "de");
    assert.ok(inspection.actions?.some((each) => each.act === "code"));
    assert.match(
      inspectorHtml(inspection, "de"),
      /data-act="code"[^>]*>Code bearbeiten …</,
    );
    const frame = inspect(after, ["frame"], () => null);
    assert.ok(!frame.actions?.some((each) => each.act === "code"));
  });

  it("scales with its path, and is a plain path once its points move by hand", () => {
    const document = welcomeDocument();
    const layer = document.layers[0]?.id as string;
    const bars = code({
      type: "code128",
      width: 50,
      height: 15,
      quiet: 10,
      label: false,
    });
    const made = codeEdit(document, bars, drawn(codeDrawing(bars, null)), {
      layer,
      x: 0,
      y: 0,
      name: "x",
    });
    const after = applyAll(document, made.operations).document;
    const id = made.ids[0] as string;
    const scaled = transformEdit(
      after,
      [id],
      [2, 0, 0, 1, 0, 0],
      "Scale",
      (d) => `${d} `,
    );
    assert.ok(scaled);
    const wider = applyAll(after, scaled.operations).document.objects[
      id
    ] as Path;
    assert.equal(wider.code?.width, 100);
    assert.equal(wider.code?.height, 15);
    const moved = pointsEdit(
      after,
      id,
      parsePath("M0 0 H1 V1 Z") ?? [],
      "Move a point",
    );
    assert.ok(moved);
    const plain = applyAll(after, moved.operations).document.objects[
      id
    ] as DrawObject;
    assert.equal("code" in plain && plain.code, undefined);
  });
});

describe("the tool add_code", () => {
  const space = (): Workspace => ({
    history: new History(welcomeDocument()),
    client: "Test agent",
    changed: () => {},
  });
  const tool = TOOLS.find((each) => each.name === "add_code");
  const run = (workspace: Workspace, input: Record<string, unknown>) =>
    tool?.run(workspace, input as never) as {
      id: string;
      modules: number;
      box: { x: number; y: number; width: number; height: number };
    };

  it("adds a QR code of a text, as one step of the agent", () => {
    assert.ok(tool);
    const workspace = space();
    const made = run(workspace, {
      text: "https://example.com",
      x: 10,
      y: 20,
      name: "Link",
    });
    const path = workspace.history.document.objects[made.id] as Path;
    assert.equal(path.name, "Link");
    assert.deepEqual(path.transform, [1, 0, 0, 1, 10, 20]);
    assert.deepEqual(path.code, {
      type: "qr",
      content: { kind: "text", text: "https://example.com" },
      quiet: 4,
      width: 30,
      height: 30,
    });
    assert.deepEqual(made.box, { x: 10, y: 20, width: 30, height: 30 });
    const step = 30 / made.modules;
    assert.equal(
      readQr(filledModules(path.d, made.modules, made.modules, step)),
      "https://example.com",
    );
    assert.equal(
      workspace.history.steps.at(-1)?.label,
      "Add the QR code of https://example.com",
    );
  });

  it("adds a Wi-Fi network, a contact, a DataMatrix and barcodes, each named by its kind", () => {
    const workspace = space();
    const wifi = run(workspace, {
      wifi: { ssid: "Muster", password: "probe-123" },
      x: 0,
      y: 0,
      size: 20,
      level: "H",
      invert: true,
    });
    const wifiPath = workspace.history.document.objects[wifi.id] as Path;
    assert.equal(wifiPath.name, "QR code");
    assert.deepEqual(wifiPath.code?.content, {
      kind: "wifi",
      ssid: "Muster",
      password: "probe-123",
      security: "WPA",
    });
    assert.equal(wifiPath.code?.invert, true);
    const open = run(workspace, { wifi: { ssid: "Probe" }, x: 0, y: 0 });
    assert.deepEqual(
      (workspace.history.document.objects[open.id] as Path).code?.content,
      { kind: "wifi", ssid: "Probe", security: "nopass" },
    );
    const contact = run(workspace, {
      contact: { name: "Erika Muster", phone: "0123", email: undefined },
      x: 0,
      y: 0,
    });
    assert.deepEqual(
      (workspace.history.document.objects[contact.id] as Path).code?.content,
      { kind: "contact", name: "Erika Muster", phone: "0123" },
    );
    const matrix = run(workspace, {
      type: "datamatrix",
      text: "Probe",
      x: 0,
      y: 0,
      layer: "engrave",
    });
    assert.equal(
      workspace.history.document.objects[matrix.id]?.name,
      "DataMatrix",
    );
    assert.equal(
      (workspace.history.document.objects[matrix.id] as Path).code?.width,
      20,
    );
    const bars = run(workspace, {
      type: "code128",
      text: "Muster-1",
      x: 0,
      y: 0,
      width: 40,
    });
    const barsPath = workspace.history.document.objects[bars.id] as Path;
    assert.equal(barsPath.name, "Barcode");
    assert.equal(barsPath.code?.label, true);
    assert.equal(barsPath.code?.height, 15);
    assert.ok(bars.box.height > 15);
    const ean = run(workspace, {
      type: "ean13",
      text: "400638133393",
      x: 0,
      y: 0,
      label: false,
    });
    assert.equal(workspace.history.document.objects[ean.id]?.name, "EAN-13");
    assert.equal(ean.box.height, 22.85);
  });

  it("changes a code by its id, keeping what the call leaves out", () => {
    const workspace = space();
    const made = run(workspace, {
      text: "Probe",
      x: 5,
      y: 5,
      size: 25,
      level: "Q",
      quiet: 2,
    });
    run(workspace, { id: made.id, text: "Muster" });
    let path = workspace.history.document.objects[made.id] as Path;
    assert.deepEqual(path.code, {
      type: "qr",
      content: { kind: "text", text: "Muster" },
      level: "Q",
      quiet: 2,
      width: 25,
      height: 25,
    });
    assert.equal(
      workspace.history.steps.at(-1)?.label,
      "Change the code of Muster",
    );
    // Another square keeps the size, but its own quiet zone; a barcode takes its own size.
    run(workspace, { id: made.id, type: "datamatrix" });
    path = workspace.history.document.objects[made.id] as Path;
    assert.deepEqual(path.code, {
      type: "datamatrix",
      content: { kind: "text", text: "Muster" },
      quiet: 2,
      width: 25,
      height: 25,
    });
    run(workspace, { id: made.id, type: "code128", height: 8 });
    path = workspace.history.document.objects[made.id] as Path;
    assert.deepEqual(path.code, {
      type: "code128",
      content: { kind: "text", text: "Muster" },
      quiet: 10,
      label: true,
      width: 50,
      height: 8,
    });
    run(workspace, { id: path.name, invert: true, label: false });
    path = workspace.history.document.objects[made.id] as Path;
    assert.equal(path.code?.invert, true);
    assert.equal(path.code?.label, false);
    assert.equal(path.code?.width, 50);
  });

  it("refuses what makes no code, in sentences for the agent", () => {
    const workspace = space();
    const refused = (input: Record<string, unknown>, words: RegExp) =>
      assert.throws(
        () => run(workspace, input),
        (error: unknown) =>
          error instanceof DocumentError && words.test(error.message),
      );
    refused({ x: 0, y: 0 }, /A code needs what it says/);
    refused(
      { text: "Probe", wifi: { ssid: "Muster" }, x: 0, y: 0 },
      /A code says one thing/,
    );
    refused({ text: "Probe" }, /A new code needs its place, x and y\./);
    refused({ type: "code128", text: "Grüße", x: 0, y: 0 }, /plain ASCII/);
    refused(
      { type: "ean13", wifi: { ssid: "Muster" }, x: 0, y: 0 },
      /That code makes none: a QR code says a Wi-Fi network/,
    );
    refused(
      { id: "frame", text: "Probe" },
      /is no code: add_code without an id makes one\./,
    );
    const made = run(workspace, { text: "Probe", x: 0, y: 0, name: "Probe" });
    refused({ text: "Muster", x: 0, y: 0, name: "Probe" }, /Probe/);
    assert.ok(made.id);
  });
});
