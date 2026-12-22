import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strFromU8, unzipSync } from "fflate";
import {
  createDocument,
  type Document,
  DocumentError,
  type Picture,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  depthMapOf,
  hasPasses,
  onO1Plate,
  passDocument,
  passesOf,
  passPicture,
  platePasses,
} from "../src/shared/document/plate-passes.ts";
import {
  ACRYLIC_CHOKE,
  inkedPass,
  MAX_PASSES,
  maskProblem,
  mirrored,
  movedPass,
  newPass,
  PASS_PRESETS,
  type PrintPass,
  passesStep,
  passProblem,
  presetPasses,
  printPassesProblem,
  tidyPass,
  withoutPass,
  withPass,
} from "../src/shared/document/print-passes.ts";
import { documentXs } from "../src/shared/document/xs.ts";
import { inkKey, inkValues } from "../src/shared/document/xs-inks.ts";

const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

function picture(id: string, more: Partial<Picture> = {}): Picture {
  return {
    id,
    kind: "image",
    name: id,
    transform: [1, 0, 0, 1, 20, 30],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
    width: 40,
    height: 20,
    src: PNG,
    ...more,
  };
}

/** A drawing of the O1's large board that prints, with a picture, a shape and more. */
function onO1(objects: readonly Picture[]): Document {
  const start = createDocument({ width: 330, height: 420, machine: "o1" });
  return applyAll(start, [
    {
      type: "update-layer",
      id: "layer-1",
      patch: { process: "print-and-cut" },
    },
    ...objects.map((object, index) => ({
      type: "add-object" as const,
      layer: "layer-1",
      index,
      object,
    })),
    {
      type: "add-object",
      layer: "layer-1",
      index: objects.length,
      object: {
        id: "box",
        kind: "rect",
        name: "Box",
        transform: [1, 0, 0, 1, 5, 5],
        style: { fill: "#ff0000", stroke: null, strokeWidth: 0.1 },
        process: null,
        width: 10,
        height: 10,
        cornerRadius: 0,
      },
    },
  ]).document;
}

describe("the passes of a picture", () => {
  it("are checked: inks, masks, names and what each ink takes", () => {
    const good = presetPasses("acrylic");
    assert.equal(printPassesProblem(good), null);
    const bad = (passes: unknown) => printPassesProblem(passes);
    assert.match(bad({}) as string, /1 to 8 passes/);
    assert.match(bad({ passes: [] }) as string, /1 to 8/);
    assert.match(
      bad({ passes: Array(MAX_PASSES + 1).fill(newPass("color")) }) as string,
      /1 to 8/,
    );
    assert.match(
      bad({ passes: [newPass("color")], mirror: false }) as string,
      /mirrored/,
    );
    const one = (pass: object) => passProblem({ ...newPass("white"), ...pass });
    assert.match(passProblem(null) as string, /its ink is/);
    assert.match(printPassesProblem(null) as string, /1 to 8/);
    assert.match(
      bad({ passes: [{ ...newPass("white"), ink: "gold" }] }) as string,
      /^pass 1: its ink/,
    );
    assert.match(one({ mask: { start: "half" } }) as string, /starts from/);
    assert.match(
      one({ mask: { start: "all", threshold: 300 } }) as string,
      /threshold/,
    );
    assert.match(one({ name: " " }) as string, /name/);
    assert.match(one({ name: 3 }) as string, /name/);
    assert.match(one({ hidden: false }) as string, /hidden/);
    assert.match(one({ finish: "gloss" }) as string, /only varnish/);
    assert.match(
      passProblem({ ...newPass("varnish"), finish: "satin" }) as string,
      /only varnish/,
    );
    assert.match(
      passProblem({ ...newPass("raised-varnish"), finish: "gold" }) as string,
      /gold stamping/,
    );
    assert.match(
      passProblem({ ...newPass("color"), choke: 0.2 }) as string,
      /choke/,
    );
    assert.match(one({ choke: 3 }) as string, /choke/);
    assert.match(one({ thickness: 1 }) as string, /thickness/);
    assert.match(
      passProblem({ ...newPass("raised-white"), thickness: 9 }) as string,
      /thickness/,
    );
    assert.equal(
      passProblem({
        ...newPass("raised-white"),
        name: "Raised",
        hidden: true,
        choke: 0.1,
        thickness: 1,
        covers: { share: 0.4, key: "measured-once" },
      }),
      null,
    );
    // What the app measured of its mask: a share and a key, nothing else.
    for (const covers of [
      null,
      { share: 2, key: "k" },
      { share: 0.5, key: "" },
      { share: 0.5, key: "k".repeat(65) },
      { share: 0.5 },
    ]) {
      assert.match(
        passProblem({ ...newPass("white"), covers }) as string,
        /what its mask covers/,
      );
    }
  });

  it("checks the picks, the strokes and the numbers of a mask", () => {
    const pick = {
      x: 0.5,
      y: 0.5,
      color: "#102030",
      tolerance: 10,
      connected: true,
      keep: false,
    };
    const stroke = { points: [[0.1, 0.2]], width: 2, keep: true };
    assert.equal(
      maskProblem({
        start: "printed",
        threshold: 10,
        picks: [pick],
        strokes: [stroke],
        invert: true,
        fillHoles: 3,
        specks: 1,
        grow: -0.2,
        smooth: 0.3,
      }),
      null,
    );
    assert.match(maskProblem(undefined) as string, /starts from/);
    assert.match(
      maskProblem({ start: "all", picks: "sea" }) as string,
      /at most 64 picks/,
    );
    assert.match(
      maskProblem({
        start: "all",
        picks: [{ ...pick, color: "blue" }],
      }) as string,
      /a pick has/,
    );
    assert.match(
      maskProblem({ start: "all", picks: [null] }) as string,
      /a pick has/,
    );
    assert.match(
      maskProblem({
        start: "all",
        strokes: [{ ...stroke, points: [] }],
      }) as string,
      /a stroke has/,
    );
    assert.match(
      maskProblem({ start: "all", strokes: [null] }) as string,
      /a stroke has/,
    );
    assert.match(
      maskProblem({
        start: "all",
        strokes: [{ ...stroke, points: [[0.1, 5]] }],
      }) as string,
      /a stroke has/,
    );
    assert.match(
      maskProblem({
        start: "all",
        strokes: [{ ...stroke, points: [3] }],
      }) as string,
      /a stroke has/,
    );
    assert.match(
      maskProblem({ start: "all", invert: 1 }) as string,
      /inverted/,
    );
    assert.match(maskProblem({ start: "all", grow: 30 }) as string, /grow/);
    assert.match(
      maskProblem({ start: "all", smooth: Number.NaN }) as string,
      /smooth/,
    );
  });

  it("start each ink as it prints, and come as presets", () => {
    assert.deepEqual(newPass("color"), {
      ink: "color",
      mask: { start: "all" },
    });
    assert.deepEqual(newPass("white"), {
      ink: "white",
      mask: { start: "printed" },
    });
    assert.deepEqual(newPass("raised-varnish"), {
      ink: "raised-varnish",
      mask: { start: "printed" },
      finish: "matte",
      thickness: 0.5,
    });
    assert.deepEqual(newPass("relief"), {
      ink: "relief",
      mask: { start: "all" },
      thickness: 2,
    });
    for (const preset of PASS_PRESETS) {
      assert.equal(printPassesProblem(presetPasses(preset)), null);
    }
    const acrylic = presetPasses("acrylic");
    assert.equal(acrylic.mirror, true);
    assert.deepEqual(
      acrylic.passes.map((pass) => pass.ink),
      ["color", "white"],
    );
    assert.equal(acrylic.passes[1]?.choke, ACRYLIC_CHOKE);
    assert.deepEqual(
      presetPasses("color-white-color").passes.map((pass) => pass.ink),
      ["color", "white", "color"],
    );
    assert.equal(presetPasses("transfer").passes[1]?.finish, "gloss");
    assert.deepEqual(presetPasses("transfer-gold").passes[1], {
      ink: "varnish",
      mask: { start: "none" },
      finish: "gold",
    });
  });

  it("change one by one: ink, place, mirror, removal", () => {
    const passes = presetPasses("color-white-color");
    const named = withPass(passes, 1, (pass) => ({ ...pass, name: "Back" }));
    assert.equal(named.passes[1]?.name, "Back");
    assert.equal(named.passes[0]?.name, undefined);
    const white = named.passes[1] as PrintPass;
    // To raised varnish: the name and the mask stay, the choke goes.
    assert.deepEqual(inkedPass(white, "raised-varnish"), {
      ink: "raised-varnish",
      mask: white.mask,
      name: "Back",
      finish: "matte",
      thickness: 0.5,
    });
    assert.deepEqual(
      inkedPass({ ...newPass("varnish"), finish: "gold" }, "raised-varnish")
        .finish,
      "matte",
    );
    assert.equal(
      inkedPass({ ...newPass("varnish"), finish: "gloss" }, "varnish").finish,
      "gloss",
    );
    assert.equal(
      inkedPass({ ...newPass("raised-white"), thickness: 3 }, "relief")
        .thickness,
      3,
    );
    assert.equal(inkedPass(white, "white").choke, ACRYLIC_CHOKE);
    // The mask stays, and what it covers with it.
    assert.deepEqual(
      inkedPass({ ...white, covers: { share: 0.3, key: "k" } }, "varnish")
        .covers,
      { share: 0.3, key: "k" },
    );
    assert.deepEqual(
      tidyPass({ ink: "color", mask: { start: "all" }, name: undefined }),
      {
        ink: "color",
        mask: { start: "all" },
      },
    );
    assert.deepEqual(
      movedPass(passes, 2, 0).passes.map((pass) => pass.ink),
      ["color", "color", "white"],
    );
    assert.deepEqual(
      withoutPass(passes, 1)?.passes.map((pass) => pass.ink),
      ["color", "color"],
    );
    assert.equal(withoutPass({ passes: [newPass("color")] }, 0), undefined);
    assert.equal(mirrored(passes, false).mirror, undefined);
    assert.equal(mirrored({ passes: passes.passes }, true).mirror, true);
    assert.deepEqual(passesStep(picture("p"), passes), {
      type: "update-object",
      id: "p",
      patch: { passes },
    });
  });

  it("bleed over the edge by up to 100 mm, and never by nothing", () => {
    const document = onO1([picture("photo")]);
    const bleeding = (bleed: number) =>
      applyAll(document, [
        { type: "update-object", id: "photo", patch: { bleed } },
      ]).document.objects.photo as Picture;
    assert.equal(bleeding(100).bleed, 100);
    for (const wrong of [0, -1, 100.5, Number.NaN]) {
      assert.throws(
        () => bleeding(wrong),
        /The bleed of the object photo is above 0 and at most 100 mm\./,
      );
    }
  });

  it("go with a picture of the document, and wrong ones are refused", () => {
    const document = onO1([picture("photo")]);
    const passes = presetPasses("acrylic");
    const given = applyAll(document, [
      passesStep(document.objects.photo as Picture, passes),
    ]).document;
    assert.deepEqual(passesOf(given.objects.photo), passes);
    assert.equal(passesOf(given.objects.box), undefined);
    assert.equal(passesOf(undefined), undefined);
    assert.throws(
      () =>
        applyAll(document, [
          {
            type: "update-object",
            id: "photo",
            patch: { passes: { passes: [] } },
          },
        ]),
      /The print passes of the object photo are wrong: a picture has 1 to 8 passes/,
    );
    assert.throws(
      () =>
        applyAll(document, [
          { type: "update-object", id: "box", patch: { passes } },
        ]),
      /has no passes/,
    );
    // Taken away again.
    const none = applyAll(given, [
      passesStep(given.objects.photo as Picture, undefined),
    ]).document;
    assert.equal(
      JSON.parse(JSON.stringify(none)).objects.photo.passes,
      undefined,
    );
  });
});

describe("the passes of the pictures of a document", () => {
  it("know the O1 by its plates", () => {
    const document = onO1([picture("photo")]);
    assert.equal(onO1Plate(document, document.objects.photo as Picture), true);
    const onX1 = {
      ...document,
      artboard: { width: 615, height: 320, machine: "x1" },
    };
    assert.equal(onO1Plate(onX1, document.objects.photo as Picture), false);
  });

  it("find the picture of a call: itself, or the one picture of a group", () => {
    const document = applyAll(
      createDocument({ width: 330, height: 420, machine: "o1" }),
      [
        { type: "add-group", group: { id: "g", name: "G" } },
        { type: "add-group", group: { id: "two", name: "Two" } },
        ...[
          picture("photo", { group: "g" }),
          picture("a", { group: "two" }),
          picture("b", { group: "two" }),
          {
            id: "box",
            kind: "rect" as const,
            name: "Box",
            transform: [1, 0, 0, 1, 0, 0] as const,
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: null,
            width: 5,
            height: 5,
            cornerRadius: 0,
          },
        ].map((object, index) => ({
          type: "add-object" as const,
          layer: "layer-1",
          index,
          object,
        })),
      ],
    ).document;
    assert.equal(passPicture(document, "photo").id, "photo");
    assert.equal(passPicture(document, "g").id, "photo");
    assert.throws(() => passPicture(document, "box"), /Box is no picture/);
    assert.throws(
      () => passPicture(document, "two"),
      (error) =>
        error instanceof DocumentError &&
        /holds 2 pictures/.test(error.message),
    );
  });

  it("find the depth map that a relief prints from, the newest", () => {
    const document = onO1([
      picture("photo"),
      picture("depth-1", { depth: { from: "photo", method: "local" } }),
      picture("depth-2", { depth: { from: "photo", method: "local" } }),
    ]);
    assert.equal(
      depthMapOf(document, document.objects.photo as Picture)?.id,
      "depth-2",
    );
    assert.equal(
      depthMapOf(document, document.objects["depth-1"] as Picture),
      undefined,
    );
  });

  it("make the prints of a plate one after the other, each with the pass of that number", () => {
    const plain = onO1([picture("photo")]);
    assert.deepEqual(platePasses(plain), [{ at: 0, pictures: [] }]);
    assert.equal(hasPasses(plain), false);
    const document = applyAll(
      onO1([
        picture("photo", {
          passes: {
            mirror: true,
            passes: [
              newPass("color"),
              { ...newPass("white"), hidden: true },
              newPass("varnish"),
            ],
          },
        }),
        picture("other", { passes: { passes: [newPass("relief")] } }),
        picture("depth", { depth: { from: "other", method: "local" } }),
        // A relief without a depth map leaves no depth map out.
        picture("bare", { passes: { passes: [newPass("relief")] } }),
        picture("plain"),
      ]),
      [],
    ).document;
    assert.equal(hasPasses(document), true);
    const prints = platePasses(document);
    // The hidden white of Print 2 prints in none, so Print 2 isn't made.
    assert.deepEqual(
      prints.map((print) => [
        print.at,
        print.pictures.map((each) => `${each.id}:${each.pass.ink}`),
      ]),
      [
        [0, ["photo:color", "other:relief", "bare:relief"]],
        [2, ["photo:varnish"]],
      ],
    );
    const made = new Map([["photo", "data:image/png;base64,AAAA"]]);
    const first = passDocument(document, prints[0] as never, made);
    assert.deepEqual([...(first.layers[0]?.objects ?? [])].sort(), [
      "bare",
      "box",
      "other",
      "photo",
      "plain",
    ]);
    assert.equal(
      (first.objects.photo as Picture).src,
      "data:image/png;base64,AAAA",
    );
    assert.equal((first.objects.photo as Picture).passes, undefined);
    // A picture that wasn't made keeps its own.
    assert.equal((first.objects.other as Picture).src, PNG);
    const third = passDocument(document, prints[1] as never, made);
    assert.deepEqual(third.layers[0]?.objects, ["photo"]);
    // A hidden layer's pictures print in none.
    const hidden = applyAll(document, [
      { type: "update-layer", id: "layer-1", patch: { visible: false } },
    ]).document;
    assert.deepEqual(platePasses(hidden), [{ at: 0, pictures: [] }]);
  });
});

describe("the inks of a pass for xTool Studio", () => {
  it("print each ink as xTool Studio names it", () => {
    assert.deepEqual(inkValues(newPass("color")), { inkMode: "C" });
    assert.deepEqual(inkValues({ ...newPass("color-white"), choke: 0.2 }), {
      inkMode: "WC",
      whiteEdgeReduction: 0.2,
    });
    assert.deepEqual(inkValues(newPass("white")), { inkMode: "W" });
    assert.deepEqual(inkValues({ ...newPass("varnish"), finish: "gloss" }), {
      inkMode: "V",
      glossType: "mirrorSurface",
    });
    assert.deepEqual(inkValues({ ink: "varnish", mask: { start: "all" } }), {
      inkMode: "V",
      glossType: "sandBlasting",
    });
    assert.deepEqual(inkValues({ ...newPass("varnish"), finish: "gold" }), {
      inkMode: "V",
      glossType: "goldStamping",
      isDilateGoldStampingEdge: true,
    });
    assert.deepEqual(inkValues({ ...newPass("raised-white"), choke: 0.1 }), {
      inkMode: "W",
      isRaised: true,
      printThickness: 0.5,
      whiteEdgeReduction: 0.1,
    });
    assert.deepEqual(
      inkValues({ ink: "raised-white", mask: { start: "all" } }).printThickness,
      0.5,
    );
    assert.deepEqual(
      inkValues({ ...newPass("raised-varnish"), thickness: 1 }),
      {
        inkMode: "V",
        isRaised: true,
        printThickness: 1,
        glossType: "sandBlasting",
      },
    );
    assert.deepEqual(inkValues(newPass("relief"), true), {
      inkMode: "WC",
      printThickness: 2,
      smoothness: 1,
      inverted: true,
    });
    assert.equal(
      inkValues({ ink: "relief", mask: { start: "all" } }).printThickness,
      2,
    );
    assert.equal(inkKey(undefined), "");
    assert.notEqual(inkKey(newPass("color")), inkKey(newPass("white")));
  });

  it("write each print's inks into the profiles of its project, a relief with its depth map", () => {
    const document = onO1([
      picture("photo"),
      picture("again"),
      picture("raised"),
      picture("relief"),
    ]);
    const passes = new Map<string, PrintPass>([
      ["photo", { ...newPass("white"), choke: 0.2 }],
      ["again", { ...newPass("white"), choke: 0.2 }],
      ["raised", newPass("raised-varnish")],
      ["relief", newPass("relief")],
    ]);
    const depths = new Map([["relief", { src: PNG, inverted: true }]]);
    let n = 0;
    const files = unzipSync(
      documentXs(document, "Night", 1, () => `id-${++n}`, undefined, {
        passes,
        depths,
      }).bytes,
    );
    const json = (name: string) =>
      JSON.parse(strFromU8(files[name] as Uint8Array));
    const project = json("project.json");
    const { displays } = json(
      `canvases/${project.activeCanvasId}/displays-0.json`,
    ) as {
      displays: {
        name: string;
        customData: { processingType?: string };
        depthImg?: string;
      }[];
    };
    const byName = Object.fromEntries(
      displays.map((each) => [each.name, each]),
    );
    assert.equal(
      byName.relief?.customData.processingType,
      "BITMAP_RELIEF_PRINT",
    );
    assert.equal(byName.relief?.depthImg, PNG);
    assert.equal(byName.photo?.customData.processingType, "BITMAP_PRINT");
    assert.equal(byName.photo?.depthImg, undefined);
    const profiles = Object.values(json("profiles.json").profiles) as {
      processingType: string;
      values: Record<string, unknown>;
    }[];
    const modes = profiles
      .map((profile) => [
        profile.processingType,
        profile.values.inkMode,
        profile.values.isRaised,
        profile.values.whiteEdgeReduction ?? null,
        profile.values.inverted ?? null,
      ])
      .sort((a, b) => String(a).localeCompare(String(b)));
    // The two whites share a profile; the box prints as before, white under colour.
    assert.deepEqual(modes, [
      ["BITMAP_PRINT", "V", true, null, null],
      ["BITMAP_PRINT", "W", false, 0.2, null],
      ["BITMAP_RELIEF_PRINT", "WC", false, null, true],
      ["VECTOR_PRINT", "WC", false, null, null],
    ]);
    // On another machine the passes don't count, and a picture that prints nothing
    // takes no ink.
    const onX1 = applyAll(document, [
      {
        type: "set-artboard",
        artboard: { width: 615, height: 320, machine: "x1" },
      },
      { type: "update-object", id: "photo", patch: { process: "none" } },
    ]).document;
    const x1 = unzipSync(
      documentXs(onX1, "Night", 1, () => `id-${++n}`, undefined, {
        passes,
        depths,
      }).bytes,
    );
    assert.doesNotMatch(
      strFromU8(x1["profiles.json"] as Uint8Array),
      /inkMode/,
    );
    const unprinted = applyAll(document, [
      { type: "update-object", id: "photo", patch: { process: "none" } },
    ]).document;
    const files2 = unzipSync(
      documentXs(unprinted, "Night", 1, () => `id-${++n}`, undefined, {
        passes: new Map([["photo", newPass("white")]]),
        depths: new Map(),
      }).bytes,
    );
    assert.doesNotMatch(
      strFromU8(files2["profiles.json"] as Uint8Array),
      /"inkMode": "W"/,
    );
  });
});
