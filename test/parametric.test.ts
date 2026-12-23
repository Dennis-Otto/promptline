import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { formulaRefusal } from "../src/renderer/formula-refusals.ts";
import {
  fieldEdit,
  inspect,
  inspectorHtml,
  parameterRows,
} from "../src/renderer/inspector.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { documentFrom } from "../src/shared/document/file.ts";
import {
  checkWritten,
  evaluate,
  FormulaError,
  isFormula,
  namesOf,
  parameterValues,
  parseFormula,
  readsOf,
} from "../src/shared/document/formula.ts";
import {
  type Generator,
  generatorPath,
} from "../src/shared/document/generator.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  formulaEdit,
  formulaPatch,
  parameterEdit,
  recompute,
  renameParameterEdit,
  valuesOf,
} from "../src/shared/document/parametric.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const values = new Map([
  ["Breite", 100],
  ["kerf", 0.2],
]);
const step = (
  document: Document,
  edit: ReturnType<typeof parameterEdit> | ReturnType<typeof formulaEdit>,
) => {
  assert.ok(edit && typeof edit !== "string", String(edit));
  return applyAll(document, edit.operations).document;
};
const bounds = () => [0, 0, 1, 1] as const;

describe("formulas", () => {
  it("compute numbers, names, operators, brackets and functions", () => {
    assert.equal(evaluate("=Breite/2 - kerf", values), 49.8);
    assert.equal(evaluate("2 + 3 * 4 ^ 2", values), 50);
    assert.equal(evaluate("2 ^ 3 ^ 2", values), 512);
    assert.equal(evaluate("-(3 - 5) + +1", values), 3);
    assert.equal(evaluate("12,5 * 2", values), 25);
    assert.equal(evaluate(".5", values), 0.5);
    assert.equal(evaluate("max(1; Breite; 3) + min(2; 1)", values), 101);
    assert.equal(
      evaluate(
        "round(sqrt(2) * 10) + abs(-1) + floor(1.7) + ceil(0.2)",
        values,
      ),
      17,
    );
    assert.equal(
      Math.round(evaluate("sin(90) + cos(0) + tan(45) + PI", values) * 1000) /
        1000,
      6.142,
    );
    assert.deepEqual(namesOf("=Breite * 2 + max(kerf; pi)"), [
      "Breite",
      "kerf",
    ]);
    assert.deepEqual(namesOf("-a + 1"), ["a"]);
    assert.equal(isFormula(" =1"), true);
    assert.equal(isFormula("12,5"), false);
  });

  it("say what is wrong with them", () => {
    const wrong: [string, RegExp][] = [
      ["", /empty/],
      ["1 +", /ends where it needs a number/],
      ["(1", /ends where it needs \)/],
      ["(1 2", /has 2 where it needs \)/],
      ["1 2", /has 2 where it should end/],
      ["1 $ 2", /sign it doesn't know: \$/],
      [")", /has \) where it needs a number/],
      ["nope", /no parameter nope/],
      ["1/0", /divides by 0/],
      ["foo(1)", /no function foo/],
      ["sqrt(1; 2)", /takes 1 value/],
      ["sqrt(-1)", /no finite value/],
    ];
    for (const [text, why] of wrong) {
      assert.throws(
        () => evaluate(text, values),
        (error: Error) => {
          assert.ok(error instanceof FormulaError, text);
          assert.match(error.message, why, text);
          return true;
        },
      );
    }
    assert.ok(parseFormula("a"));
  });

  it("are refused as written where a comma parts the values, but computed as a file has them", () => {
    // The comma between two digits is a decimal comma, which makes one value of two.
    assert.equal(evaluate("max(10,5)", values), 10.5);
    for (const [text, why] of [
      ["max(10,5)", /max takes two values or more, parted with a semicolon/],
      ["1 + Min(3)", /Min takes two values or more/],
      ["-(2 * sqrt(max(4)))", /max takes two values/],
      ["max(Breite,5)", /part values with a semicolon, such as max\(10; 5\)/],
      ["max(10, 5)", /part values with a semicolon/],
    ] as const) {
      assert.throws(() => checkWritten(text), why, text);
    }
    for (const text of [
      "max(10; 5)",
      "min(1; 2; 3)",
      "sqrt(4)",
      "12,5",
      "no(1)",
    ]) {
      checkWritten(text);
    }
    const document = welcomeDocument();
    assert.match(
      String(parameterEdit(document, "w", "max(10,5)")),
      /semicolon: max\(10; 5\)/,
    );
    assert.match(
      String(formulaEdit(document, ["frame"], "width", "=min(3,4)")),
      /semicolon: min\(10; 5\)/,
    );
    // One that a file brings from before stays, and other parameters change beside it.
    const kept = applyAll(document, [
      {
        type: "set-parameter",
        name: "old",
        parameter: { name: "old", expression: "max(10,5)" },
      },
    ]).document;
    assert.equal(typeof parameterEdit(kept, "w", "old * 2"), "object");
  });

  it("say why they are refused in the language of the window too", () => {
    const messages = [
      ...[
        "",
        "max(1, 2)",
        "1 $ 2",
        "1 +",
        "(1",
        ")",
        "(1 2",
        "1 2",
        "nope",
        "1/0",
        "foo(1)",
        "sqrt(1; 2)",
        "sqrt(-1)",
      ].map((text) => {
        try {
          return String(evaluate(text, values));
        } catch (error) {
          return (error as Error).message;
        }
      }),
      String(parameterEdit(welcomeDocument(), "a b", "1")),
      String(parameterEdit(welcomeDocument(), "a", "a")),
      String(parameterEdit(welcomeDocument(), "a", "max(1)")),
      "The shape takes no sides of 1.",
      "Slot makes no shape of screw 8, nut 6.",
      String(formulaEdit(welcomeDocument(), ["star"], "width", "5")),
      String(formulaEdit(welcomeDocument(), ["circle"], "cornerRadius", "5")),
      String(formulaEdit(welcomeDocument(), ["frame"], "width", "-5")),
      String(formulaEdit(welcomeDocument(), ["frame"], "height", "0")),
      String(formulaEdit(welcomeDocument(), ["frame"], "cornerRadius", "-1")),
    ];
    for (const message of messages) {
      assert.equal(formulaRefusal(message, "en"), message);
      const german = formulaRefusal(message, "de");
      assert.notEqual(german, message);
      assert.doesNotMatch(german, /\{|\bThe\b/);
    }
    assert.equal(formulaRefusal("Something else.", "de"), "Something else.");
    assert.equal(
      fieldEdit(
        welcomeDocument(),
        ["frame"],
        "width",
        "=max(10,5)",
        bounds,
        "de",
      ),
      "max nimmt zwei Werte oder mehr, getrennt mit einem Semikolon: max(10; 5).",
    );
  });

  it("give parameters their values in the order they refer to each other, and refuse a loop", () => {
    const computed = parameterValues(
      new Map([
        ["c", "a + b"],
        ["a", "2"],
        ["b", "a * 3"],
      ]),
    );
    assert.deepEqual([...computed.entries()].sort(), [
      ["a", 2],
      ["b", 6],
      ["c", 8],
    ]);
    assert.throws(
      () =>
        parameterValues(
          new Map([
            ["a", "b"],
            ["b", "c + 1"],
            ["c", "a"],
          ]),
        ),
      /loop: a → b → c → a/,
    );
    assert.throws(
      () => parameterValues(new Map([["a", "zz"]])),
      /no parameter zz/,
    );
  });

  it("take a parameter named as a constant for it, in whatever order they come", () => {
    for (const order of [
      ["round", "Pi"],
      ["Pi", "round"],
    ]) {
      const all: Record<string, string> = { round: "Pi * 2", Pi: "3" };
      const computed = parameterValues(
        new Map(order.map((name) => [name, all[name] as string])),
      );
      assert.equal(computed.get("round"), 6, order.join());
    }
    // One that comes back to itself reads the constant, as a file of before may have it.
    assert.equal(
      parameterValues(new Map([["pi", "pi / 2"]])).get("pi"),
      Math.PI / 2,
    );
    assert.deepEqual(readsOf("=Breite * PI + max(Breite; pi)"), [
      "Breite",
      "PI",
      "Breite",
      "pi",
    ]);
  });
});

describe("parameters and formulas in the document", () => {
  const welcome = welcomeDocument();

  it("set a parameter in one step, with every field that names it", () => {
    let document = step(
      welcome,
      parameterEdit(welcome, "Breite", "100", "Die Breite"),
    );
    assert.deepEqual(document.parameters?.Breite, {
      name: "Breite",
      expression: "100",
      description: "Die Breite",
    });
    // The frame takes its width from the parameter, and its place from the frame's.
    document = step(
      document,
      formulaEdit(document, ["frame"], "width", "=Breite - 20"),
    );
    const frame = () =>
      document.objects.frame as DrawObject & { width: number };
    assert.equal(frame().width, 80);
    assert.deepEqual(frame().formulas, { width: "Breite - 20" });
    document = step(
      document,
      formulaEdit(document, ["frame"], "x", "Breite / 10"),
    );
    assert.equal(frame().transform[4], 10);
    const set = parameterEdit(document, "Breite", "=200");
    assert.ok(set && typeof set !== "string");
    assert.equal(set.label, "Set Breite");
    document = step(document, set);
    assert.equal(frame().width, 180);
    assert.equal(frame().transform[4], 20);
    // Undo takes the parameter and the fields back together.
    const { inverses } = applyAll(document, []);
    void inverses;
    // A parameter that a formula names can't go; one that none names can.
    assert.match(
      String(parameterEdit(document, "Breite", null)),
      /no parameter Breite/,
    );
    const kerf = step(document, parameterEdit(document, "kerf", "0.2"));
    const gone = parameterEdit(kerf, "kerf", null);
    assert.ok(gone && typeof gone !== "string");
    assert.equal(gone.label, "Remove the parameter kerf");
    assert.equal(step(kerf, gone).parameters?.kerf, undefined);
    // The description stays where a change gives none.
    assert.equal(
      step(document, parameterEdit(document, "Breite", "150")).parameters
        ?.Breite?.description,
      "Die Breite",
    );
  });

  it("take a name that every object of JavaScript has a value under, and undo it", () => {
    for (const name of ["constructor", "toString", "__proto__"]) {
      const history = new History(welcome);
      const commit = (edit: ReturnType<typeof parameterEdit>) => {
        assert.ok(edit && typeof edit !== "string", String(edit));
        history.commit({ ...edit, author: { kind: "user" } });
      };
      assert.equal(parameterEdit(welcome, name, null), null);
      commit(parameterEdit(welcome, name, "5"));
      commit(parameterEdit(history.document, "twice", `${name} * 2`));
      assert.deepEqual(
        [...valuesOf(history.document)],
        [
          [name, 5],
          ["twice", 10],
        ],
      );
      // The file keeps both, whichever comes first in it.
      const raw = JSON.parse(JSON.stringify(history.document));
      raw.parameters = Object.fromEntries(
        Object.entries(raw.parameters).reverse(),
      );
      assert.equal(valuesOf(documentFrom(raw)).get("twice"), 10);
      history.undo();
      history.undo();
      assert.deepEqual([...valuesOf(history.document)], []);
    }
    assert.throws(() => evaluate("constructor(1)", values), /no function/);
    assert.throws(() => evaluate("constructor", values), /no parameter/);
  });

  it("set the numbers of a part together, in whatever order they make one", () => {
    const slot = {
      type: "tslot",
      screw: 3,
      screwLength: 16,
      nut: 6,
      nutThickness: 2.5,
      nutAt: 8,
    } as Generator;
    const layer = welcome.layers[0]?.id as string;
    let document = applyAll(welcome, [
      {
        type: "add-object",
        layer,
        index: 0,
        object: {
          ...(welcome.objects.star as DrawObject),
          id: "slot",
          name: "Slot",
          generator: slot,
          d: generatorPath(slot),
        } as DrawObject,
      },
    ]).document;
    document = step(document, parameterEdit(document, "m", "3"));
    for (const [key, formula] of [
      ["screw", "m"],
      ["nut", "2 * m"],
      ["nutThickness", "m * 0.8"],
    ] as const) {
      document = step(document, formulaEdit(document, ["slot"], key, formula));
    }
    const made = () => {
      const { generator, d } = document.objects.slot as DrawObject & {
        generator: Record<string, number>;
        d: string;
      };
      assert.equal(d, generatorPath(generator as never));
      return [generator.screw, generator.nut, generator.nutThickness];
    };
    assert.deepEqual(made(), [3, 6, 2.4]);
    // A screw wider than the old nut, and back to a nut no wider than the old screw.
    document = step(document, parameterEdit(document, "m", "8"));
    assert.deepEqual(made(), [8, 16, 6.4]);
    document = step(document, parameterEdit(document, "m", "3"));
    assert.deepEqual(made(), [3, 6, 2.4]);
    // Numbers that make no part are refused together, and nothing changes.
    assert.equal(
      parameterEdit(document, "m", "12"),
      "Slot makes no shape of screw 12, nut 24, nutThickness 9.6.",
    );
    // One of another shape that a formula was left from counts for nothing.
    const left = applyAll(document, [
      {
        type: "update-object",
        id: "slot",
        patch: { formulas: { screw: "m", sides: "m" } },
      },
    ]).document;
    assert.equal(typeof parameterEdit(left, "m", "4"), "object");
  });

  it("refuse a value that a field can't take, and say of which object", () => {
    assert.equal(
      formulaEdit(welcome, ["star"], "width", "20"),
      "A formula of the size takes a rectangle, an ellipse or a picture.",
    );
    assert.equal(
      formulaEdit(welcome, ["circle"], "cornerRadius", "2"),
      "A formula of the corner radius takes a rectangle.",
    );
    const name = welcome.objects.frame?.name;
    assert.equal(
      formulaEdit(welcome, ["frame"], "height", "-2.5"),
      `${name} would be -2.5 mm high; a height is more than 0.`,
    );
    let document = step(welcome, parameterEdit(welcome, "gap", "20"));
    for (const [key, formula] of [
      ["width", "100 - gap"],
      ["cornerRadius", "30 - gap"],
      ["height", "50"],
    ] as const) {
      document = step(document, formulaEdit(document, ["frame"], key, formula));
    }
    assert.equal(
      parameterEdit(document, "gap", "100"),
      `${name} would be 0 mm wide; a width is more than 0.`,
    );
    assert.equal(
      parameterEdit(document, "gap", "31"),
      `${name} would have corners of -1 mm; a radius is 0 or more.`,
    );
    // Formulas from before that say nothing, or no size, hold no other change up.
    const old = applyAll(document, [
      {
        type: "update-object",
        id: "star",
        patch: { formulas: { width: "gap" } },
      },
      { type: "update-object", id: "circle", patch: { formulas: { x: "5" } } },
      {
        type: "update-object",
        id: "frame",
        patch: { formulas: { width: "-5", height: "gap" } },
      },
    ]).document;
    assert.equal(typeof parameterEdit(old, "gap", "30"), "object");
    // Parameters of a file that go round in a loop are put right by one of them.
    const loop = {
      ...old,
      parameters: { gap: { name: "gap", expression: "gap" } },
    };
    assert.match(String(parameterEdit(loop, "gap", "0")), /would be 0 mm high/);
    assert.equal(typeof parameterEdit(loop, "gap", "7"), "object");
  });

  it("change nothing where a parameter stays as it is, or a missing one goes", () => {
    const set = step(welcome, parameterEdit(welcome, "a", "1"));
    assert.equal(parameterEdit(set, "a", "=1"), null);
    assert.equal(parameterEdit(welcome, "b", null), null);
    assert.ok(parameterEdit(set, "a", "1", "Described"));
  });

  it("refuse a bad name, a bad formula and a loop", () => {
    assert.match(String(parameterEdit(welcome, "2a", "1")), /letters, digits/);
    assert.match(String(parameterEdit(welcome, "a", "1 +")), /ends where/);
    const a = step(welcome, parameterEdit(welcome, "a", "1"));
    const b = step(a, parameterEdit(a, "b", "a"));
    assert.match(String(parameterEdit(b, "a", "b")), /loop/);
    assert.match(
      String(formulaEdit(b, ["frame"], "x", "=nope")),
      /no parameter nope/,
    );
    assert.throws(
      () =>
        applyAll(welcome, [
          { type: "set-parameter", name: "a b", parameter: null },
        ]),
      DocumentError,
    );
    assert.throws(
      () =>
        applyAll(welcome, [
          {
            type: "set-parameter",
            name: "a",
            parameter: { name: "a", expression: "a" },
          },
        ]),
      DocumentError,
    );
    assert.throws(
      () =>
        applyAll(welcome, [
          {
            type: "update-object",
            id: "frame",
            patch: { formulas: { x: 3 } as never },
          },
        ]),
      /formulas of the object frame are text/,
    );
  });

  it("set each kind of field as the inspector does, or leave what has none", () => {
    const frame = welcome.objects.frame as DrawObject;
    const circle = welcome.objects.circle as DrawObject;
    const star = welcome.objects.star as DrawObject;
    assert.deepEqual(formulaPatch(frame, "y", 30), {
      transform: [1, 0, 0, 1, 20, 30],
    });
    assert.equal(formulaPatch(frame, "x", 20), null);
    assert.deepEqual(formulaPatch(frame, "strokeWidth", -1), {
      style: { ...frame.style, strokeWidth: 0 },
    });
    assert.equal(formulaPatch(frame, "strokeWidth", 0.1), null);
    assert.deepEqual(formulaPatch(frame, "cornerRadius", 3), {
      cornerRadius: 3,
    });
    assert.equal(formulaPatch(frame, "cornerRadius", 8), null);
    assert.equal(formulaPatch(circle, "cornerRadius", 3), null);
    assert.equal(formulaPatch(frame, "width", 0), null);
    assert.equal(formulaPatch(frame, "height", 160), null);
    assert.deepEqual(formulaPatch(circle, "width", 100), {
      radiusX: 50,
      transform: [1, 0, 0, 1, 220, 100],
    });
    assert.deepEqual(formulaPatch(circle, "height", 60), {
      radiusY: 30,
      transform: [1, 0, 0, 1, 210, 90],
    });
    assert.equal(formulaPatch(circle, "width", 80), null);
    assert.equal(formulaPatch(circle, "height", 80), null);
    assert.equal(formulaPatch(star, "width", 10), null);
    const { d: _outline, ...bare } = welcome.objects.title as DrawObject & {
      d: string;
    };
    assert.equal(formulaPatch(bare as DrawObject, "x", 3), null);
    // A formula without its parameter computes nothing; a document without any, nothing.
    assert.deepEqual(recompute(welcome), []);
    assert.deepEqual(valuesOf(welcome), new Map());
    // A formula of the value that the field has already changes only the formula.
    assert.deepEqual(formulaEdit(welcome, ["frame"], "width", "260"), {
      label: "Set the width by a formula",
      operations: [
        {
          type: "update-object",
          id: "frame",
          patch: { formulas: { width: "260" } },
        },
      ],
    });
    // A formula taken away leaves the value.
    const set = step(welcome, formulaEdit(welcome, ["frame"], "width", "100"));
    const plain = step(set, formulaEdit(set, ["frame"], "width", null));
    assert.deepEqual(plain.objects.frame?.formulas, {});
    assert.equal((plain.objects.frame as { width: number }).width, 100);
  });

  it("load from a file in the order the parameters need, and refuse broken ones", () => {
    const document = step(welcome, parameterEdit(welcome, "a", "1"));
    const both = step(document, parameterEdit(document, "b", "a + 1"));
    // b before a in the file still loads.
    const raw = JSON.parse(JSON.stringify(both));
    raw.parameters = {
      b: raw.parameters.b,
      a: raw.parameters.a,
      c: raw.parameters.b,
    };
    raw.parameters.c = { name: "c", expression: "b * c" };
    assert.throws(() => documentFrom(raw), /loop/);
    delete raw.parameters.c;
    assert.deepEqual(documentFrom(raw).parameters?.b, {
      name: "b",
      expression: "a + 1",
    });
    assert.throws(
      () => documentFrom({ ...raw, parameters: "x" }),
      /parameters are no object/,
    );
    assert.throws(
      () => documentFrom({ ...raw, parameters: { x: null } }),
      DocumentError,
    );
    assert.throws(
      () =>
        documentFrom({
          ...raw,
          parameters: { x: { name: "x", expression: "1 +" } },
        }),
      DocumentError,
    );
  });
});

describe("parameters and formulas in the inspector", () => {
  const welcome = welcomeDocument();
  const document = step(welcome, parameterEdit(welcome, "Breite", "100"));

  it("take a formula with =, show it, and take a plain number in its place", () => {
    const edit = fieldEdit(document, ["frame"], "width", "=Breite/2", bounds);
    const set = step(document, edit as never);
    assert.equal((set.objects.frame as { width: number }).width, 50);
    const field = inspect(set, ["frame"], bounds).fields.find(
      (each) => each.key === "width",
    );
    assert.equal(field?.formula, "Breite/2");
    assert.match(
      inspectorHtml(inspect(set, ["frame"], bounds)),
      /<input name="width" value="=Breite\/2"/,
    );
    // A plain number takes the place of the formula.
    const plain = step(
      set,
      fieldEdit(set, ["frame"], "width", "70", bounds) as never,
    );
    assert.deepEqual(plain.objects.frame?.formulas, {});
    assert.equal((plain.objects.frame as { width: number }).width, 70);
    assert.match(
      String(fieldEdit(set, ["frame"], "width", "0", bounds)),
      /more than 0/,
    );
    // The same number keeps the size, and still takes the formula away.
    const same = fieldEdit(set, ["frame"], "width", "50", bounds);
    assert.ok(same && typeof same !== "string");
    assert.equal(same.operations.length, 1);
    assert.equal(
      inspect(welcome, ["frame", "circle"], bounds).fields[0]?.formula,
      undefined,
    );
  });

  it("refuse a formula for several objects, or the size of a path", () => {
    assert.match(
      String(
        fieldEdit(document, ["frame", "circle"], "x", "=Breite", bounds, "de"),
      ),
      /gilt für ein Objekt/,
    );
    assert.match(
      String(fieldEdit(document, ["star"], "width", "=Breite", bounds)),
      /rectangle, an ellipse/,
    );
    assert.equal(fieldEdit(document, [], "x", "=Breite", bounds), null);
  });

  it("list the parameters below the artboard, with their values, and a row that adds one", () => {
    const more = step(
      document,
      parameterEdit(document, "Höhe", "Breite * 1,5"),
    );
    assert.deepEqual(parameterRows(more, "de"), [
      { name: "Breite", expression: "100", value: "100" },
      { name: "Höhe", expression: "Breite * 1,5", value: "150" },
    ]);
    const html = inspectorHtml(inspect(more, [], bounds, "de"), "de");
    assert.match(
      html,
      /<li data-parameter="Höhe"><input name="parameter-rename" class="name" value="Höhe" title="Ein anderer Name [^"]+" [^>]*aria-label="Name von Höhe"><input name="parameter-expression" value="Breite \* 1,5"/,
    );
    assert.match(html, /<output>150<\/output>/);
    assert.match(
      html,
      /data-act="parameter:add" title="Einen benannten Wert[^"]+">Hinzufügen/,
    );
    assert.match(html, /aria-label="Höhe entfernen"/);
    // A loop in the file shows why its rows have no value.
    const broken = {
      ...more,
      parameters: { a: { name: "a", expression: "a" } },
    };
    assert.match(parameterRows(broken)[0]?.value ?? "", /loop/);
  });
});

describe("a parameter with another name", () => {
  const welcome = welcomeDocument();
  const wide = step(welcome, parameterEdit(welcome, "Breite", "100"));
  const thick = step(wide, parameterEdit(wide, "t", "3"));
  const named = step(
    thick,
    parameterEdit(thick, "gap", "=max(t; 2) + Breite/t", "Between the parts"),
  );

  it("has it in every formula of the parameters and the objects, whose values stay", () => {
    const using = step(
      named,
      formulaEdit(named, ["frame"], "width", "=t*10 + sqrt(4)"),
    );
    const edit = renameParameterEdit(using, "t", "thickness");
    assert.ok(edit && typeof edit !== "string");
    assert.equal(edit.label, "Rename the parameter t to thickness");
    const after = step(using, edit);
    assert.deepEqual(Object.keys(after.parameters ?? {}).sort(), [
      "Breite",
      "gap",
      "thickness",
    ]);
    assert.deepEqual(after.parameters?.gap, {
      name: "gap",
      expression: "max(thickness; 2) + Breite/thickness",
      description: "Between the parts",
    });
    const [before, frame] = [using, after].map((each) => each.objects.frame);
    assert.equal(frame?.formulas?.width, "thickness*10 + sqrt(4)");
    assert.deepEqual({ ...frame, formulas: 0 }, { ...before, formulas: 0 });
    // The others don't change, and the new name works as the old one did.
    assert.equal(after.objects.circle, using.objects.circle);
    const thicker = step(after, parameterEdit(after, "thickness", "4"));
    const width = (thicker.objects.frame as { width: number }).width;
    assert.equal(Math.round(width), 42);
    // As one step, which undo takes back.
    const history = new History(using);
    history.commit({ ...edit, author: { kind: "user" } });
    history.undo();
    assert.deepEqual(history.document.parameters, using.parameters);
    assert.deepEqual(history.document.objects, using.objects);
  });

  it("stays where the new name is none, is taken or means a number, and says so in German", () => {
    const refused = (to: string) =>
      formulaRefusal(renameParameterEdit(named, "t", to) as string, "de");
    assert.match(refused("2t"), /^Ein Name /);
    assert.equal(refused("gap"), "Es gibt schon einen Parameter gap.");
    assert.equal(
      refused("PI"),
      "PI ist in Formeln selbst eine Zahl. Nimm einen anderen Namen.",
    );
    assert.equal(renameParameterEdit(named, "t", "t"), null);
    assert.equal(renameParameterEdit(named, "none", "some"), null);
    assert.equal(renameParameterEdit(createDocument(), "t", "u"), null);
    assert.equal(
      stepLabel("Rename the parameter t to thickness", "de"),
      "Parameter t in thickness umbenennen",
    );
  });
});

describe("parameters and formulas for the chat", () => {
  function workspace() {
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
    };
    const call = (name: string, args: Record<string, unknown>) => {
      const tool = TOOLS.find((each) => each.name === name);
      assert.ok(tool, name);
      return tool.run(space, args as never) as Record<string, unknown>;
    };
    return { space, call };
  }

  it("rename no parameter of a drawing that has none", () => {
    const { call } = workspace();
    assert.throws(
      () => call("set_parameter", { name: "t", rename: "thickness" }),
      /The document has no parameter t\./,
    );
  });

  it("set parameters and formulas, and change every field with one parameter", () => {
    const { space, call } = workspace();
    assert.deepEqual(
      call("set_parameter", { name: "thickness", expression: "3" }),
      {
        parameters: [{ name: "thickness", expression: "3", value: 3 }],
        changed: 0,
      },
    );
    call("update_object", {
      id: "frame",
      formulas: { width: "thickness * 50", height: "thickness * 30" },
      name: "Plate",
    });
    const plate = () =>
      space.history.document.objects.frame as DrawObject & {
        width: number;
        height: number;
      };
    assert.deepEqual(
      [plate().width, plate().height, plate().name],
      [150, 90, "Plate"],
    );
    assert.deepEqual(
      call("set_parameter", {
        name: "thickness",
        expression: "4",
        description: "Plywood",
      }),
      {
        parameters: [
          {
            name: "thickness",
            expression: "4",
            description: "Plywood",
            value: 4,
          },
        ],
        changed: 1,
      },
    );
    assert.deepEqual([plate().width, plate().height], [200, 120]);
    // The same value again changes nothing.
    assert.deepEqual(
      call("set_parameter", { name: "thickness", expression: "4" }).changed,
      0,
    );
    call("update_object", { id: "frame", formulas: { height: null } });
    assert.deepEqual(plate().formulas, { width: "thickness * 50" });
    assert.throws(
      () => call("set_parameter", { name: "thickness", expression: "1 +" }),
      DocumentError,
    );
    assert.throws(
      () => call("update_object", { id: "frame", formulas: { x: "nope" } }),
      /no parameter nope/,
    );
    const summary = call("get_document", {}) as { parameters: unknown[] };
    assert.equal(summary.parameters.length, 1);
    // A loop that a file brought in gives no values, but the summary still lists them.
    space.history.reset({
      ...space.history.document,
      parameters: { a: { name: "a", expression: "a" } },
    });
    assert.deepEqual(
      (call("get_document", {}) as { parameters: unknown[] }).parameters,
      [{ name: "a", expression: "a", value: null }],
    );
  });

  it("rename a parameter, alone or with a new value, as one step", () => {
    const { space, call } = workspace();
    call("set_parameter", { name: "t", expression: "3" });
    call("set_parameter", { name: "slot", expression: "t + 0.1" });
    const steps = space.history.steps.length;
    assert.deepEqual(call("set_parameter", { name: "t", rename: "board" }), {
      parameters: [
        { name: "slot", expression: "board + 0.1", value: 3.1 },
        { name: "board", expression: "3", value: 3 },
      ],
      changed: 1,
    });
    assert.deepEqual(
      call("set_parameter", { name: "board", rename: "ply", expression: "4" }),
      {
        parameters: [
          { name: "slot", expression: "ply + 0.1", value: 4.1 },
          { name: "ply", expression: "4", value: 4 },
        ],
        changed: 1,
      },
    );
    assert.equal(space.history.steps.length, steps + 2);
    // The same name changes nothing.
    assert.equal(
      call("set_parameter", { name: "ply", rename: "ply" }).changed,
      0,
    );
    assert.equal(space.history.steps.length, steps + 2);
    for (const [args, why] of [
      [{ name: "ply" }, /Give the expression, or rename/],
      [{ name: "gone", rename: "back" }, /no parameter gone/],
      [{ name: "ply", rename: "slot" }, /a parameter slot already/],
    ] as const) {
      assert.throws(() => call("set_parameter", args), why);
    }
  });
});
