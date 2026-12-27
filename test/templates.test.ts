import assert from "node:assert/strict";
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { TemplateLibrary } from "../src/main/templates.ts";
import {
  asksForFields,
  svgSource,
  templateFieldsHtml,
  templateGridHtml,
  templateSheetHtml,
  templateValues,
} from "../src/renderer/template-sheet.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type Layer,
  type Path,
  type Text as TextObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  insertTemplateEdit,
  MAX_TEMPLATE_NAME,
  templateFields,
  templateName,
  templateOf,
  templatePreview,
  templateView,
} from "../src/shared/document/templates.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { signDocument } from "./lettering-fixtures.ts";
import { tempFolder } from "./temp.ts";

/**
 * The welcome drawing as a sign: the frame as wide as the parameter Breite and as far
 * in as Rand, a tenth of it; the title saying {Name}; the star on the frame; the frame
 * and the circle a group that measures them; and a parameter that nothing names.
 */
function sign(): Document {
  return applyAll(welcomeDocument(), [
    {
      type: "set-parameter",
      name: "Breite",
      parameter: { name: "Breite", expression: "80" },
    },
    {
      type: "set-parameter",
      name: "Rand",
      parameter: { name: "Rand", expression: "Breite / 10" },
    },
    {
      type: "set-parameter",
      name: "Frei",
      parameter: { name: "Frei", expression: "5" },
    },
    {
      type: "update-object",
      id: "frame",
      patch: { width: 80, formulas: { x: "Rand", width: "Breite" } },
    },
    { type: "update-object", id: "title", patch: { text: "{Name}" } },
    {
      type: "update-object",
      id: "star",
      patch: { follows: { id: "frame", side: 0, at: 0.5 } },
    },
    {
      type: "add-group",
      group: { id: "pair", name: "Paar", measures: ["frame", "circle"] },
    },
    { type: "update-object", id: "frame", patch: { group: "pair" } },
    { type: "update-object", id: "circle", patch: { group: "pair" } },
  ]).document;
}

/** The welcome drawing whose title says {Name} aus {Ort}. */
function plate(): Document {
  return applyAll(welcomeDocument(), [
    { type: "update-object", id: "title", patch: { text: "{Name} aus {Ort}" } },
  ]).document;
}

const outline = (object: TextObject, words: string) =>
  `M0 0 L${words.length} ${object.fontSize}`;

/** The step that puts a template in, which the test expects to be one. */
function inserted(
  target: Document,
  document: Document,
  values: Record<string, string> = {},
  at?: { x?: number; y?: number },
  name = "Muster",
) {
  const made = insertTemplateEdit(
    target,
    { name, document },
    values,
    outline,
    at,
  );
  assert.ok(typeof made !== "string", made as string);
  return made;
}

const FONT = { family: "Probe Sans", src: "data:font/ttf;base64,AAAA" };

describe("a template of a drawing", () => {
  it("keeps the objects named in their layers, with their groups and the parameters they need", () => {
    const template = templateOf(sign(), ["frame", "star"]);
    assert.deepEqual(Object.keys(template.objects), ["frame", "star"]);
    assert.deepEqual(template.objects.star?.follows, {
      id: "frame",
      side: 0,
      at: 0.5,
    });
    assert.deepEqual(
      template.layers.map((layer) => [layer.id, layer.objects]),
      [
        ["layer-1", ["frame"]],
        ["engrave", ["star"]],
      ],
    );
    // The group measures only what the template keeps.
    assert.deepEqual(template.groups, {
      pair: { id: "pair", name: "Paar", measures: ["frame"] },
    });
    // Rand, which the frame names, and Breite, which Rand names; not Frei.
    assert.deepEqual(Object.keys(template.parameters ?? {}), [
      "Rand",
      "Breite",
    ]);
    assert.equal("fonts" in template, false);
    assert.deepEqual(template.artboard, sign().artboard);
    // And one named as a constant, whose value counts for it.
    const own = applyAll(sign(), [
      {
        type: "set-parameter",
        name: "Pi",
        parameter: { name: "Pi", expression: "3" },
      },
      {
        type: "set-parameter",
        name: "Rand",
        parameter: { name: "Rand", expression: "Pi * 2" },
      },
    ]).document;
    assert.ok("Pi" in (templateOf(own, ["frame"]).parameters ?? {}));
  });

  it("lets go of a relation to an object left out, and keeps all objects where none are named", () => {
    const star = templateOf(sign(), ["star"]);
    assert.equal(star.objects.star?.follows, undefined);
    assert.equal("groups" in star, false);
    assert.equal("parameters" in star, false);
    assert.deepEqual(Object.keys(templateOf(sign(), []).objects), [
      "frame",
      "star",
      "circle",
      "title",
    ]);
  });

  it("keeps a group that measures nothing as it is, and the fonts of its texts that the drawing keeps", () => {
    const document = applyAll(sign(), [
      { type: "set-font", family: "Probe Sans", font: FONT },
      { type: "add-group", group: { id: "solo", name: "Solo" } },
      {
        type: "update-object",
        id: "title",
        patch: { fontFamily: "Probe Sans", group: "solo" },
      },
    ]).document;
    const template = templateOf(document, ["title", "star"]);
    assert.deepEqual(template.groups, { solo: { id: "solo", name: "Solo" } });
    assert.deepEqual(template.fonts, { "Probe Sans": FONT });
    // A text in a font of this computer brings none.
    assert.equal("fonts" in templateOf(sign(), ["title"]), false);
  });

  it("refuses a drawing without objects and an object the drawing doesn't have", () => {
    assert.throws(
      () => templateOf(createDocument(), []),
      /A template needs at least one object\./,
    );
    assert.throws(
      () => templateOf(sign(), ["frame", "nope"]),
      /The document has no object nope\./,
    );
  });

  it("tidies its name, which is 1 to 60 characters long", () => {
    assert.equal(templateName("  Tür \n schild "), "Tür schild");
    assert.equal(
      templateName("x".repeat(MAX_TEMPLATE_NAME)),
      "x".repeat(MAX_TEMPLATE_NAME),
    );
    for (const wrong of ["", "   ", "x".repeat(MAX_TEMPLATE_NAME + 1)]) {
      assert.throws(
        () => templateName(wrong),
        /A template has a name of 1 to 60 characters\./,
      );
    }
  });

  it("has the placeholders of its texts and its parameters that are numbers as fields", () => {
    assert.deepEqual(templateFields(templateOf(sign(), [])), {
      texts: ["Name"],
      names: [],
      parameters: [{ name: "Breite", value: "80" }],
    });
    assert.deepEqual(templateFields(templateOf(welcomeDocument(), [])), {
      texts: [],
      names: [],
      parameters: [],
    });
  });

  it("are the names within its outlines too, which come in as they are and are drawn anew", () => {
    // The sign twice, with a text beside it that says its name as well.
    const signs = applyAll(signDocument(), [
      {
        type: "add-object",
        layer: signDocument().layers[0]?.id as string,
        index: 1,
        object: { ...(signDocument().objects.sign as Path), id: "second" },
      },
      {
        type: "add-object",
        layer: signDocument().layers[0]?.id as string,
        index: 2,
        object: {
          ...(plate().objects.title as TextObject),
          id: "words",
          group: null,
        },
      },
    ]).document;
    assert.deepEqual(templateFields(signs), {
      texts: ["Ort"],
      names: [
        { name: "Name", value: "Muster", id: "sign" },
        { name: "Name 2", value: "Muster", id: "second" },
      ],
      parameters: [],
    });
    const target = createDocument({ width: 400, height: 300 });
    const same = inserted(target, signs, { Name: "Muster", "Name 2": " " });
    assert.deepEqual(same.names, []);
    const { names, operations } = inserted(target, signs, {
      Name: " Sommer ",
      Ort: "Probe",
    });
    const document = applyAll(target, operations).document;
    assert.equal(names.length, 1);
    assert.equal(names[0]?.text, "Sommer");
    // The outline still has the name of the template, for the picture model to change.
    const path = document.objects[names[0]?.id as string] as Path;
    assert.equal(path.lettering?.text, "Muster");
    assert.ok(
      Object.values(document.objects).some(
        (object) =>
          object.kind === "text" && object.text === "Sommer aus Probe",
      ),
    );
    assert.equal(
      insertTemplateEdit(
        target,
        { name: "Schild", document: signs },
        { "Name 2": "M".repeat(61) },
        outline,
      ),
      "Name 2: a name has at most 60 characters.",
    );
  });

  it("draws a picture of its objects that fills it, each line a pixel wide", () => {
    const preview = templatePreview(templateOf(sign(), ["frame"]));
    // The frame is 80 by 160 mm at 20, 20, with a margin of a 25th of its height.
    assert.equal(
      preview.match(/<svg[^>]*>/)?.[0],
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="13.6 13.6 92.8 172.8">',
    );
    assert.ok(
      preview.includes(
        "<style>*{vector-effect:non-scaling-stroke}[stroke]{stroke-width:1px}</style>",
      ),
    );
    assert.ok(preview.includes('id="frame"'));
    // Without objects, a square of a mm.
    assert.match(
      templatePreview(createDocument()),
      /viewBox="-0\.04 -0\.04 1\.08 1\.08"/,
    );
    const view = templateView({
      id: "t1",
      name: "Muster",
      document: templateOf(sign(), ["title"]),
    });
    assert.deepEqual(view.fields, {
      texts: ["Name"],
      names: [],
      parameters: [],
    });
    assert.match(view.preview, /^<\?xml/);
    assert.equal(view.name, "Muster");
  });
});

describe("putting a template in", () => {
  it("puts it in as one group named after it, onto the open layers of its processes, its texts filled in", () => {
    const target = welcomeDocument();
    const made = inserted(target, templateOf(plate(), ["frame", "title"]), {
      Name: "Probe",
    });
    assert.equal(made.label, "Insert Muster");
    assert.deepEqual(made.ids, ["rect-1", "text-1"]);
    const [group, frame, title, ...rest] = made.operations as {
      layer?: string;
      index?: number;
      object: TextObject;
    }[];
    assert.deepEqual(rest, []);
    assert.deepEqual(group, {
      type: "add-group",
      group: { id: "group-1", name: "Muster" },
    });
    assert.deepEqual(
      [frame, title].map((each) => [
        each?.layer,
        each?.index,
        each?.object.id,
        each?.object.group,
      ]),
      [
        ["layer-1", 1, "rect-1", "group-1"],
        ["engrave", 3, "text-1", "group-1"],
      ],
    );
    assert.equal(title?.object.text, "Probe aus {Ort}");
    assert.equal(title?.object.d, "M0 0 L15 12");
    const after = applyAll(target, made.operations).document;
    assert.equal(Object.keys(after.objects).length, 6);
    assert.deepEqual(after.groups?.["group-1"], {
      id: "group-1",
      name: "Muster",
    });
    // Without values, the texts stay as they are, outlines and all.
    const plain = inserted(target, templateOf(plate(), ["title"]));
    const kept = plain.operations[1] as { object: TextObject };
    assert.equal(kept.object.text, "{Name} aus {Ort}");
    assert.equal(kept.object.d, (plate().objects.title as TextObject).d);
  });

  it("makes layers like its own after those of the drawing where it has no open one of their process", () => {
    const target = applyAll(welcomeDocument(), [
      { type: "update-layer", id: "engrave", patch: { locked: true } },
      { type: "update-layer", id: "layer-1", patch: { visible: false } },
    ]).document;
    const made = inserted(target, templateOf(plate(), ["frame", "title"]));
    const layers = made.operations.filter(
      (operation) => operation.type === "add-layer",
    );
    assert.deepEqual(
      layers.map((operation) => [
        operation.index,
        operation.layer.id,
        operation.layer.name,
        operation.layer.process,
        operation.layer.objects,
      ]),
      [
        [2, "layer-2", "Cut", "cut", []],
        [3, "layer-3", "Engrave", "engrave-vector", []],
      ],
    );
    const after = applyAll(target, made.operations).document;
    assert.deepEqual(
      after.layers.map((layer) => layer.objects),
      [["frame"], ["star", "circle", "title"], ["rect-1"], ["text-1"]],
    );
  });

  it("goes onto no layer that would cut it deeper, unmirrored or with another tool", () => {
    const jobs: readonly Partial<Layer>[] = [
      {},
      { cutMode: "kiss" },
      { cutMode: "through" },
      { cutMode: "kiss", ironOn: "vinyl" },
      { c1: { tool: "deep-cut", passes: 2 } },
      { module: "20@blue" },
    ];
    /** A drawing with a layer that cuts for each job, and a rectangle on each. */
    const drawing = (made: readonly Partial<Layer>[]) =>
      applyAll(
        createDocument({ width: 304.8, height: 304.8, machine: "c1" }),
        made.flatMap((job, index): Operation[] => [
          {
            type: "add-layer",
            index,
            layer: {
              id: `cut-${index}`,
              name: `Cut ${index}`,
              visible: true,
              locked: false,
              process: "cut",
              objects: [],
              ...job,
            },
          },
          {
            type: "add-object",
            layer: `cut-${index}`,
            index: 0,
            object: {
              id: `rect-${index + 1}`,
              name: "Sticker",
              kind: "rect",
              transform: [1, 0, 0, 1, 10, 10],
              style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
              process: null,
              width: 20,
              height: 20,
              cornerRadius: 0,
            },
          },
        ]),
      ).document;
    /** How each object is cut, in the order of the layers. */
    const cuts = (document: Document) =>
      document.layers.flatMap(({ cutMode, ironOn, c1, module, objects }) =>
        objects.map((id) => [id, cutMode, ironOn, c1?.tool, module]),
      );
    // Into a drawing whose one layer cuts without a word of how, as a new one on the C1.
    const target = drawing(jobs.slice(0, 1));
    const made = inserted(target, templateOf(drawing(jobs), []));
    const after = applyAll(target, made.operations).document;
    assert.deepEqual(cuts(after), [
      ["rect-1", undefined, undefined, undefined, undefined],
      ["rect-2", undefined, undefined, undefined, undefined],
      ["rect-3", "kiss", undefined, undefined, undefined],
      ["rect-4", "through", undefined, undefined, undefined],
      ["rect-5", "kiss", "vinyl", undefined, undefined],
      ["rect-6", undefined, undefined, "deep-cut", undefined],
      ["rect-7", undefined, undefined, undefined, "20@blue"],
    ]);
    // A second time, each goes onto the layer that cuts as it does.
    const twice = inserted(after, templateOf(drawing(jobs), []));
    assert.equal(
      twice.operations.some((operation) => operation.type === "add-layer"),
      false,
    );
  });

  it("keeps its own groups, with what they measure, rather than one of its name", () => {
    const document = applyAll(sign(), [
      { type: "add-group", group: { id: "solo", name: "Solo" } },
      { type: "update-object", id: "title", patch: { group: "solo" } },
    ]).document;
    const made = inserted(
      welcomeDocument(),
      templateOf(document, ["frame", "circle", "star", "title"]),
    );
    assert.deepEqual(
      made.operations
        .filter((operation) => operation.type === "add-group")
        .map((operation) => operation.group),
      [
        {
          id: "group-1",
          name: "Paar",
          measures: ["rect-1", "ellipse-1"],
        },
        { id: "group-2", name: "Solo" },
      ],
    );
    const after = applyAll(welcomeDocument(), made.operations).document;
    assert.equal(after.objects["rect-1"]?.group, "group-1");
    assert.equal(after.objects["text-1"]?.group, "group-2");
    // The star, in no group, stays in none, and follows the new frame.
    assert.equal(after.objects["path-1"]?.group, undefined);
    assert.deepEqual(after.objects["path-1"]?.follows, {
      id: "rect-1",
      side: 0,
      at: 0.5,
    });
  });

  it("brings its parameters, each after those it names, and computes the fields from their values", () => {
    const made = inserted(welcomeDocument(), templateOf(sign(), ["frame"]), {
      Breite: " =120 ",
    });
    assert.deepEqual(
      made.operations
        .filter((operation) => operation.type === "set-parameter")
        .map((operation) => [operation.name, operation.parameter?.expression]),
      [
        ["Breite", "120"],
        ["Rand", "Breite / 10"],
      ],
    );
    const after = applyAll(welcomeDocument(), made.operations).document;
    assert.equal((after.objects["rect-1"] as { width: number }).width, 120);
    assert.equal(after.objects["rect-1"]?.transform[4], 12);
  });

  it("gives a parameter that the drawing has already a name with a number, in its formulas too", () => {
    const target = applyAll(welcomeDocument(), [
      {
        type: "set-parameter",
        name: "Breite",
        parameter: { name: "Breite", expression: "50" },
      },
      {
        type: "set-parameter",
        name: "Breite_2",
        parameter: { name: "Breite_2", expression: "60" },
      },
    ]).document;
    const document = applyAll(sign(), [
      {
        type: "update-object",
        id: "frame",
        patch: {
          formulas: {
            x: "Rand",
            width: "Breite",
            height: "max(Breite; 2) * 2",
          },
        },
      },
    ]).document;
    const made = inserted(target, templateOf(document, ["frame"]));
    assert.deepEqual(
      made.operations
        .filter((operation) => operation.type === "set-parameter")
        .map((operation) => [operation.name, operation.parameter?.expression]),
      [
        ["Breite_3", "80"],
        ["Rand", "Breite_3 / 10"],
      ],
    );
    const after = applyAll(target, made.operations).document;
    assert.deepEqual(after.objects["rect-1"]?.formulas, {
      x: "Rand",
      width: "Breite_3",
      height: "max(Breite_3; 2) * 2",
    });
    assert.equal(after.parameters?.Breite?.expression, "50");
    assert.equal((after.objects["rect-1"] as { height: number }).height, 160);
  });

  it("puts its top left corner at x, y, and lets go of the formulas that would put it back", () => {
    const moved = inserted(
      welcomeDocument(),
      templateOf(sign(), ["frame"]),
      {},
      { x: 100, y: 50 },
    );
    const after = applyAll(welcomeDocument(), moved.operations).document;
    assert.deepEqual(after.objects["rect-1"]?.transform, [1, 0, 0, 1, 100, 50]);
    assert.deepEqual(after.objects["rect-1"]?.formulas, { width: "Breite" });
    // Where it was, it keeps them.
    const still = inserted(
      welcomeDocument(),
      templateOf(sign(), ["frame"]),
      {},
      { x: 20, y: 20 },
    );
    assert.deepEqual(
      applyAll(welcomeDocument(), still.operations).document.objects["rect-1"]
        ?.formulas,
      { x: "Rand", width: "Breite" },
    );
    // y alone moves its top edge, and leaves it where it was across.
    const down = inserted(
      welcomeDocument(),
      templateOf(plate(), ["frame"]),
      {},
      { y: 100 },
    );
    assert.deepEqual(
      applyAll(welcomeDocument(), down.operations).document.objects["rect-1"]
        ?.transform,
      [1, 0, 0, 1, 20, 100],
    );
  });

  it("keeps the outline of a text whose font isn't read, and brings the fonts the drawing lacks", () => {
    const document = applyAll(plate(), [
      { type: "set-font", family: "Probe Sans", font: FONT },
      {
        type: "update-object",
        id: "title",
        patch: { fontFamily: "Probe Sans" },
      },
    ]).document;
    const template = templateOf(document, ["title"]);
    const made = insertTemplateEdit(
      welcomeDocument(),
      { name: "Muster", document: template },
      { Name: "Probe" },
      () => null,
    );
    assert.ok(typeof made !== "string");
    assert.deepEqual(made.operations[0], {
      type: "set-font",
      family: "Probe Sans",
      font: FONT,
    });
    const text = made.operations.at(-1) as { object: TextObject };
    assert.equal(text.object.text, "Probe aus {Ort}");
    assert.equal(text.object.d, (plate().objects.title as TextObject).d);
    // A drawing with the font keeps its own.
    const again = inserted(document, template);
    assert.equal(
      again.operations.some((operation) => operation.type === "set-font"),
      false,
    );
  });

  it("says why where a value isn't one, or the values go round in a circle", () => {
    const template = templateOf(sign(), ["frame"]);
    const refused = (values: Record<string, string>) =>
      insertTemplateEdit(
        welcomeDocument(),
        { name: "Muster", document: template },
        values,
        outline,
      );
    assert.equal(
      refused({ Breite: "1+" }),
      "Breite: The formula ends where it needs a number or a name.",
    );
    assert.equal(
      refused({ Breite: "Höhe" }),
      "The document has no parameter Höhe.",
    );
    assert.match(refused({ Breite: "Rand * 2" }) as string, /Rand|Breite/);
  });
});

describe("the library of templates", () => {
  it("keeps each template in a file of its own, by its name, which another of the name replaces", () => {
    const folder = path.join(tempFolder("promptline-templates-"), "templates");
    let count = 0;
    const library = new TemplateLibrary(folder, () => `t${++count}`);
    assert.deepEqual(library.list(), []);
    const star = library.save(" Stern ", templateOf(sign(), ["star"]));
    assert.deepEqual([star.id, star.name], ["t1", "Stern"]);
    library.save("Alles", templateOf(sign(), []));
    assert.deepEqual(
      library.list().map((each) => [each.id, each.name]),
      [
        ["t2", "Alles"],
        ["t1", "Stern"],
      ],
    );
    const file = path.join(folder, "t1.json");
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), {
      format: "promptline-template",
      name: "Stern",
      document: JSON.parse(JSON.stringify(templateOf(sign(), ["star"]))),
    });
    if (process.platform !== "win32") {
      assert.equal(statSync(file).mode & 0o777, 0o600);
    }
    // The same name, in any case, replaces the template.
    const again = library.save("stern", templateOf(sign(), ["frame"]));
    assert.equal(again.id, "t1");
    assert.deepEqual(
      Object.keys(library.find("STERN")?.document.objects ?? {}),
      ["frame"],
    );
    assert.equal(library.find("Mond"), undefined);
    assert.equal(readdirSync(folder).length, 2);
  });

  it("keeps the template before where the new one of its name can't be written whole", () => {
    const folder = path.join(tempFolder("promptline-templates-"), "templates");
    const library = new TemplateLibrary(folder, () => "t1");
    library.save("Sign", sign());
    const before = readFileSync(path.join(folder, "t1.json"), "utf8");
    // Nothing can be written beside it, as on a full disk.
    mkdirSync(path.join(folder, "t1.json.part"));
    assert.throws(() => library.save("Sign", welcomeDocument()));
    assert.equal(readFileSync(path.join(folder, "t1.json"), "utf8"), before);
    assert.deepEqual(
      library.list().map((each) => each.name),
      ["Sign"],
    );
  });

  it("renames a template to a name that no other has, and deletes it", () => {
    const folder = tempFolder("promptline-templates-");
    let count = 0;
    const library = new TemplateLibrary(folder, () => `t${++count}`);
    library.save("Stern", templateOf(sign(), ["star"]));
    library.save("Kreis", templateOf(sign(), ["circle"]));
    assert.equal(library.rename("t1", "  Großer Stern ").name, "Großer Stern");
    assert.equal(library.rename("t1", "großer stern").name, "großer stern");
    assert.throws(
      () => library.rename("t1", "KREIS"),
      /The library has a template KREIS already\./,
    );
    assert.throws(
      () => library.rename("t9", "Mond"),
      /The library has no such template\./,
    );
    assert.throws(() => library.rename("t1", " "), /1 to 60 characters/);
    library.remove("t2");
    // An id that would name another file deletes nothing.
    library.remove("../t1");
    assert.deepEqual(
      library.list().map((each) => each.name),
      ["großer stern"],
    );
  });

  it("passes over files that are broken, of another kind or not of JSON", () => {
    const folder = tempFolder("promptline-templates-");
    const good = templateOf(sign(), ["star"]);
    const write = (name: string, data: unknown) =>
      writeFileSync(
        path.join(folder, name),
        typeof data === "string" ? data : JSON.stringify(data),
      );
    write("good.json", {
      format: "promptline-template",
      name: "Gut",
      document: good,
    });
    write("broken.json", "{");
    write("other.json", {
      format: "promptline",
      name: "Fremd",
      document: good,
    });
    write("nameless.json", {
      format: "promptline-template",
      name: "",
      document: good,
    });
    write("wrong.json", {
      format: "promptline-template",
      name: "Falsch",
      document: { layers: 3 },
    });
    write("notes.txt", "Probe");
    mkdirSync(path.join(folder, "folder.json"));
    assert.deepEqual(
      new TemplateLibrary(folder).list().map((each) => [each.id, each.name]),
      [["good", "Gut"]],
    );
    // A folder that can't be read holds none.
    assert.deepEqual(
      new TemplateLibrary(path.join(folder, "notes.txt")).list(),
      [],
    );
  });

  it("says that it changed without reading its files, also where one changed outside", () => {
    const folder = path.join(tempFolder("promptline-templates-"), "templates");
    const library = new TemplateLibrary(folder);
    // No folder yet.
    assert.equal(library.state(), "");
    const memory = new TemplateLibrary(null);
    for (const kept of [library, memory]) {
      const states = [kept.state()];
      const { id } = kept.save("Sign", sign());
      states.push(kept.state());
      assert.equal(kept.state(), states.at(-1));
      kept.list();
      assert.equal(kept.state(), states.at(-1));
      kept.save("Lid", sign());
      states.push(kept.state());
      kept.remove(id);
      states.push(kept.state());
      assert.equal(new Set(states).size, 4);
    }
    const before = library.state();
    const [file] = readdirSync(folder);
    writeFileSync(path.join(folder, file as string), "{}");
    assert.notEqual(library.state(), before);
  });

  it("keeps the templates in memory without a folder", () => {
    const library = new TemplateLibrary(null);
    const star = library.save("Stern", templateOf(sign(), ["star"]));
    assert.match(star.id, /^[\da-f-]{36}$/);
    assert.equal(library.rename(star.id, "Mond").name, "Mond");
    assert.deepEqual(
      library.list().map((each) => each.name),
      ["Mond"],
    );
    library.remove(star.id);
    assert.deepEqual(library.list(), []);
  });
});

describe("the tools of templates", () => {
  /** A workspace on the sign with a library in memory. */
  function workspace(templates = new TemplateLibrary(null)): Workspace {
    return {
      history: new History(sign()),
      client: "Claude Code",
      changed: () => {},
      templates,
    };
  }
  const run = async (space: Workspace, name: string, input: unknown) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool);
    return tool.run(space, input as never);
  };

  it("saves objects named by their names as a template, lists it and puts it in with its fields, as one step of the agent", async () => {
    const space = workspace();
    assert.deepEqual(await run(space, "list_templates", {}), { templates: [] });
    assert.deepEqual(
      await run(space, "save_template", {
        name: "Türschild",
        ids: ["Frame", "title"],
      }),
      {
        name: "Türschild",
        texts: ["Name"],
        parameters: [{ name: "Breite", value: "80" }],
      },
    );
    assert.deepEqual(await run(space, "list_templates", {}), {
      templates: [
        {
          name: "Türschild",
          objects: 2,
          texts: ["Name"],
          parameters: [{ name: "Breite", value: "80" }],
        },
      ],
    });
    const before = space.history.steps.length;
    const { ids } = (await run(space, "insert_template", {
      name: "türschild",
      values: { Name: "Probe", Breite: 100 },
      x: 300,
    })) as { ids: string[] };
    assert.deepEqual(ids, ["rect-1", "text-1"]);
    assert.equal(space.history.steps.length, before + 1);
    assert.equal(space.history.steps.at(-1)?.label, "Insert Türschild");
    assert.deepEqual(space.history.steps.at(-1)?.author, {
      kind: "agent",
      client: "Claude Code",
    });
    const document = space.history.document;
    const text = document.objects["text-1"] as TextObject;
    assert.equal(text.text, "Probe");
    assert.notEqual(text.d, (sign().objects.title as TextObject).d);
    assert.equal(document.parameters?.Breite_2?.expression, "100");
    assert.equal((document.objects["rect-1"] as { width: number }).width, 100);
    // x alone moves its left edge there, and leaves its top where it was.
    assert.equal(document.objects["rect-1"]?.transform[4], 300);
    assert.equal(document.objects["rect-1"]?.transform[5], 20);
  });

  it("keeps the whole drawing where it names no objects, and puts it in where it was, by its formulas", async () => {
    const space = workspace();
    assert.deepEqual(await run(space, "save_template", { name: "Alles" }), {
      name: "Alles",
      texts: ["Name"],
      parameters: [{ name: "Breite", value: "80" }],
    });
    const { ids } = (await run(space, "insert_template", {
      name: "Alles",
    })) as { ids: string[] };
    assert.equal(ids.length, 4);
    // The frame is as far in as Rand says, as its formula of x has it.
    assert.deepEqual(
      space.history.document.objects["rect-1"]?.transform,
      [1, 0, 0, 1, 8, 20],
    );
    assert.deepEqual(
      space.history.document.objects["ellipse-1"]?.transform,
      sign().objects.circle?.transform,
    );
  });

  it("says which templates there are where it has none of the name, and why a value isn't one", async () => {
    const space = workspace();
    await assert.rejects(
      async () => run(space, "insert_template", { name: "Mond" }),
      /The library has no templates yet; save_template keeps one\./,
    );
    await run(space, "save_template", { name: "Stern", ids: ["star"] });
    await run(space, "save_template", { name: "Rahmen", ids: ["frame"] });
    await assert.rejects(
      async () => run(space, "insert_template", { name: "Mond" }),
      /The library has no template Mond; it has Rahmen, Stern\./,
    );
    await assert.rejects(
      async () =>
        run(space, "insert_template", {
          name: "Rahmen",
          values: { Breite: "1+" },
        }),
      /Breite: The formula ends/,
    );
    await assert.rejects(
      async () => run(space, "save_template", { name: "Mond", ids: ["nope"] }),
      /nope/,
    );
  });

  it("gives a template another name, which no other has, or deletes it", async () => {
    const space = workspace();
    await run(space, "save_template", { name: "Stern", ids: ["star"] });
    await run(space, "save_template", { name: "Rahmen", ids: ["frame"] });
    const steps = space.history.steps.length;
    assert.deepEqual(
      await run(space, "rename_template", {
        template: "stern",
        name: " Mond ",
      }),
      { renamed: "Stern", name: "Mond" },
    );
    await assert.rejects(
      async () =>
        run(space, "rename_template", { template: "Mond", name: "rahmen" }),
      /The library has a template rahmen already\./,
    );
    await assert.rejects(
      async () => run(space, "rename_template", { template: "Mond" }),
      /Give the new name, or remove: true\./,
    );
    await assert.rejects(
      async () =>
        run(space, "rename_template", { template: "Stern", name: "x" }),
      /The library has no template Stern; it has Mond, Rahmen\./,
    );
    assert.deepEqual(
      await run(space, "rename_template", { template: "Mond", remove: true }),
      { removed: "Mond" },
    );
    assert.deepEqual(
      space.templates?.list().map((each) => each.name),
      ["Rahmen"],
    );
    // The library is no part of the drawing: no step.
    assert.equal(space.history.steps.length, steps);
  });

  it("has no library in a client other than Promptline", async () => {
    const space = { ...workspace(), templates: undefined };
    for (const [name, input] of [
      ["list_templates", {}],
      ["insert_template", { name: "Stern" }],
      ["save_template", { name: "Stern" }],
      ["rename_template", { template: "Stern", remove: true }],
    ] as const) {
      await assert.rejects(
        async () => run(space, name, input),
        /This client has no library of templates: only Promptline keeps one\./,
      );
    }
  });
});

describe("the sheet of templates", () => {
  const view = (id: string, name: string, document: Document) =>
    templateView({ id, name, document });

  it("saves the selection where there is one, else the drawing", () => {
    const none = templateSheetHtml("en", 0);
    assert.ok(none.includes('data-template-act="save">Save Drawing</button>'));
    assert.ok(none.includes(`maxlength="${MAX_TEMPLATE_NAME}"`));
    assert.ok(
      none.includes(
        'class="default" data-template-act="insert" disabled>Insert</button>',
      ),
    );
    const some = templateSheetHtml("de", 2);
    assert.ok(
      some.includes('data-template-act="save">Auswahl sichern</button>'),
    );
    assert.ok(some.includes('placeholder="Name der Vorlage"'));
  });

  it("shows each template with its picture, the one chosen marked and the one being renamed in a field", () => {
    assert.equal(
      templateGridHtml([], "en", null, null),
      '<p class="template-note">No templates yet. Select a design, give it a name and save it here.</p>',
    );
    const templates = [
      view("t1", "Stern <1>", templateOf(sign(), ["star"])),
      view("t2", "Rahmen", templateOf(sign(), ["frame"])),
    ];
    const html = templateGridHtml(templates, "de", "t1", "t2");
    assert.ok(
      html.includes(
        '<div class="template-tile chosen"><button type="button" aria-pressed="true" data-template="t1" title="Stern &lt;1&gt;">',
      ),
    );
    assert.ok(html.includes("<span>Stern &lt;1&gt;</span>"));
    assert.ok(
      html.includes(
        '<input name="template-rename" value="Rahmen" maxlength="60" autocomplete="off" spellcheck="false" aria-label="„Rahmen“ umbenennen">',
      ),
    );
    assert.ok(
      html.includes('data-template-delete="t2" title="„Rahmen“ löschen"'),
    );
    assert.ok(html.includes(svgSource(templates[0]?.preview as string)));
    assert.equal(
      svgSource('<svg a="1"/>'),
      "data:image/svg+xml;charset=utf-8,%3Csvg%20a%3D%221%22%2F%3E",
    );
  });

  it("asks for the words of its placeholders and the values of its parameters", () => {
    const html = templateFieldsHtml(
      view("t1", "Schild", templateOf(sign(), [])),
      "en",
    );
    assert.ok(html.startsWith("<h3>Schild with</h3>"));
    assert.ok(
      html.includes(
        '<span class="template-field-name">Name</span><input name="field:Name" value="" placeholder="{Name}"',
      ),
    );
    assert.ok(html.includes('name="field:Breite" value="80" placeholder="80"'));
    assert.equal(
      templateFieldsHtml(
        view("t2", "Stern", templateOf(sign(), ["star"])),
        "de",
      ),
      '<p class="template-note">„Stern“ hat keine Felder; sie kommt, wie sie ist.</p>',
    );
    // A name within an outline stands in its field, and what drawing another takes is said.
    const named = view("t3", "Familie", signDocument());
    const asked = templateFieldsHtml(named, "de");
    assert.ok(
      asked.includes('name="field:Name" value="Muster" placeholder="Muster"'),
    );
    assert.match(asked, /class="template-note">Ein anderer Name wird als Bild/);
    // Many names at once go to a sheet of their own, where the design has one name.
    assert.match(asked, /data-template-act="names">Namen aus einer Liste/);
    assert.doesNotMatch(html, /data-template-act="names"/);
    assert.equal(asksForFields(named), true);
    assert.equal(
      asksForFields(view("t2", "Stern", templateOf(sign(), ["star"]))),
      false,
    );
    assert.deepEqual(
      templateValues([
        ["template-name", "Probe"],
        ["field:Name", " Probe "],
        ["field:Breite", "  "],
        ["field:Bild", new File([], "x.png")],
      ]),
      { Name: "Probe" },
    );
  });
});

describe("a template whose text names one of its parameters", () => {
  const document = applyAll(sign(), [
    {
      type: "update-object",
      id: "title",
      patch: { text: "{Name}: {Breite} mm" },
    },
  ]).document;

  it("has one field for both, and the text says the value of the parameter", () => {
    const { texts, parameters } = templateFields(document);
    assert.deepEqual(texts, ["Name"]);
    assert.ok(parameters.some(({ name }) => name === "Breite"));
    const words = (values: Record<string, string>) => {
      const target = createDocument();
      const { operations } = inserted(target, document, values);
      return Object.values(applyAll(target, operations).document.objects)
        .filter((object) => object.kind === "text")
        .map((object) => object.text);
    };
    assert.ok(words({ Name: "Ada" }).includes("Ada: 80 mm"));
    assert.ok(words({ Name: "Ada", Breite: "=95" }).includes("Ada: 95 mm"));
  });
});
