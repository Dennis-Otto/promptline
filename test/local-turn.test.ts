import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type LocalRequest,
  localAnswer,
  localInput,
  localRequestOf,
  namedTemplate,
  nameRequestOf,
  sentName,
  sentPlace,
  untilStopped,
} from "../src/main/local-turn.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { textOf } from "../src/shared/i18n.ts";
import { encodePng } from "../src/shared/png.ts";
import { signDocument } from "./lettering-fixtures.ts";

/** A drawing with pictures of these names, and a square. */
function drawing(names: readonly string[], crystal = false): Document {
  const made = applyAll(createDocument({ width: 100, height: 100 }), [
    ...names.map((name, at) => ({
      type: "add-object",
      layer: "layer-1",
      index: at,
      object: {
        id: `picture-${at}`,
        kind: "image",
        name,
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: 10,
        height: 10,
        src: "data:image/png;base64,AAAA",
      },
    })),
    {
      type: "add-object",
      layer: "layer-1",
      index: names.length,
      object: {
        id: "square",
        kind: "rect",
        name: "Square",
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        width: 5,
        height: 5,
        cornerRadius: 0,
      },
    },
  ] as never).document;
  return crystal
    ? {
        ...made,
        artboard: {
          ...made.artboard,
          crystal: { block: "rectangle-50x80" } as never,
        },
      }
    : made;
}

describe("a message of the chat answered here", () => {
  const one = drawing(["Hund"]);

  it("runs one clear request about the one picture, in German or English, whatever is round it", () => {
    for (const [prompt, tool] of [
      ["Stell das bitte frei!", "remove_background"],
      ["Hintergrund entfernen", "remove_background"],
      ["entferne den Hintergrund", "remove_background"],
      ["remove the background", "remove_background"],
      ["Mach daraus eine Strichzeichnung", "draw_as_lines"],
      ["draw it as lines", "draw_as_lines"],
      ["turn this photo into lines", "draw_as_lines"],
      ["Tiefenkarte erstellen", "make_depth_map"],
      ["make a depth map", "make_depth_map"],
      ["vektorisieren", "vectorize_picture"],
      ["Lies den Text", "read_text"],
      ["Text erkennen", "read_text"],
      ["Was steht auf dem Bild?", "read_text"],
      ["OCR", "read_text"],
      ["read the text", "read_text"],
      ["What does it say?", "read_text"],
    ] as const) {
      assert.deepEqual(
        localRequestOf(prompt, one, []),
        {
          tool,
          input: {},
          picture: { id: "picture-0", name: "Hund" },
        },
        prompt,
      );
    }
  });

  it("makes a picture a drawing in the words that a user takes, as large and for what they say", () => {
    for (const [prompt, input] of [
      ["Vektorisiere das", {}],
      ["Mach daraus einen Vektor", {}],
      ["Bitte in Vektoren umwandeln", {}],
      ["Bild in Vektor umformen", {}],
      ["Wandle das Bild in eine Vektorgrafik um", {}],
      ["als SVG", {}],
      ["Trace it", {}],
      ["Convert this picture to an SVG", {}],
      ["Mach daraus einen Vektor zum Schneiden", { work: "cut" }],
      ["Vektorisiere den Hund für die Gravur", { work: "engrave" }],
      ["turn it into vectors for cutting", { work: "cut" }],
      ["Vektorisiere das mit 290 mm Durchmesser", { diameter: 290 }],
      ["Mach daraus einen Vektor, 12,5 cm breit", { width: 125 }],
      ["Vektorisiere das, Höhe 80mm", { height: 80 }],
      ["vectorize it at 100 mm", { width: 100 }],
      [
        "Mach daraus einen Vektor zum Schneiden, 29 cm Durchmesser",
        { diameter: 290, work: "cut" },
      ],
    ] as const) {
      assert.deepEqual(
        localRequestOf(prompt, one, []),
        {
          tool: "vectorize_picture",
          input,
          picture: { id: "picture-0", name: "Hund" },
        },
        prompt,
      );
    }
    for (const prompt of [
      // Two sizes, two kinds of work, or a size of what takes none.
      "Vektorisiere das, 100 mm breit und 50 mm hoch",
      "Vektorisiere das zum Schneiden, zum Gravieren",
      "Hintergrund entfernen, 100 mm breit",
      "Hintergrund entfernen zum Schneiden",
      "zum Schneiden",
    ]) {
      assert.equal(localRequestOf(prompt, one, []), null, prompt);
    }
  });

  it("takes the picture that came with the message, whatever lies on the drawing", () => {
    for (const document of [drawing([]), one, drawing(["Hund", "Katze"])]) {
      assert.deepEqual(
        localRequestOf("Mach daraus einen Vektor", document, [], "Schild"),
        { tool: "vectorize_picture", input: {}, picture: { name: "Schild" } },
      );
    }
    assert.equal(
      localRequestOf("Stell das frei", one, [], "Schild")?.tool,
      "remove_background",
    );
    // One of the drawing beside it, the text of it, which the agent sees, or xTool.
    assert.equal(
      localRequestOf("Vektorisiere den Hund", one, [], "Schild"),
      null,
    );
    assert.equal(
      localRequestOf(
        "Vektorisiere das",
        one,
        [{ id: "picture-0", name: "Hund", kind: "image" }],
        "Schild",
      ),
      null,
    );
    assert.equal(localRequestOf("Lies den Text", one, [], "Schild"), null);
    assert.equal(
      localRequestOf("In xTool Studio öffnen", one, [], "Schild"),
      null,
    );
  });

  it("opens the drawing in xTool Studio, or what the user points to of it", () => {
    for (const prompt of [
      "In xTool Studio öffnen",
      "Kannst du das bitte in xTool Studio öffnen?",
      "öffne es in xTool",
      "Open it in xTool Studio",
      "Öffne das in xTool-Studio",
    ]) {
      assert.deepEqual(
        localRequestOf(prompt, drawing([]), []),
        { tool: "open_in_xtool", input: {}, picture: null },
        prompt,
      );
    }
    assert.deepEqual(
      localRequestOf("In xTool Studio öffnen", one, [
        { id: "square", name: "Square", kind: "rect" },
      ])?.input,
      { ids: ["square"] },
    );
    assert.equal(
      localRequestOf("Öffne Platte 2 in xTool Studio", one, []),
      null,
    );
  });

  it("names the picture for its tool", () => {
    const picture = { name: "Hund" };
    assert.deepEqual(
      localInput(
        { tool: "vectorize_picture", input: { work: "cut" }, picture },
        "image-3",
      ),
      { id: "image-3", work: "cut" },
    );
    assert.deepEqual(
      localInput(
        { tool: "add_3d_model", input: { method: "local" }, picture },
        "image-3",
      ),
      { picture: "image-3", method: "local" },
    );
    assert.deepEqual(
      localInput({ tool: "open_in_xtool", input: {}, picture: null }),
      {},
    );
  });

  it("takes the picture that it names, or points to, among several", () => {
    const two = drawing(["Hund", "Kleine Katze"]);
    assert.equal(
      localRequestOf("Stell die kleine Katze frei", two, [])?.picture?.id,
      "picture-1",
    );
    assert.equal(
      localRequestOf("Stell sie frei", two, [
        { id: "picture-0", name: "Hund", kind: "image" },
      ])?.picture?.id,
      "picture-0",
    );
    // Several, and none named or pointed to; or two pointed to.
    assert.equal(localRequestOf("Stell sie frei", two, []), null);
    assert.equal(
      localRequestOf("Stell sie frei", two, [
        { id: "picture-0", name: "Hund", kind: "image" },
        { id: "picture-1", name: "Kleine Katze", kind: "image" },
      ]),
      null,
    );
    // A name only as part of a word names nothing.
    assert.equal(localRequestOf("Stell Hundehütte frei", one, []), null);
  });

  it("leaves to the agent what asks for more, for something else, or for no picture", () => {
    for (const prompt of [
      "",
      "Stell den Hund frei und mach ihn größer",
      "Zeichne einen Kreis",
      // Lines beside the picture, not the picture as lines.
      "draw lines",
      "Stell den Text frei",
      "Kannst du mir bitte den Hintergrund von diesem schönen alten Foto entfernen",
      "3D",
    ]) {
      assert.equal(localRequestOf(prompt, one, []), null, prompt);
    }
    assert.equal(localRequestOf("Stell frei", drawing([]), []), null);
  });

  it("makes a model of 3D here only in a crystal", () => {
    assert.deepEqual(
      localRequestOf("Mach daraus ein 3D-Modell", drawing(["Hund"], true), []),
      {
        tool: "add_3d_model",
        input: { method: "local" },
        picture: { id: "picture-0", name: "Hund" },
      },
    );
    assert.equal(localRequestOf("make it 3D", drawing(["Hund"]), []), null);
  });
});

describe("a picture that came with the message, placed first", () => {
  // 200 × 100 pixels, as large at 96 ppi as the drawing takes of it, and more.
  const bytes = encodePng({
    width: 200,
    height: 100,
    rgba: new Uint8Array(200 * 100 * 4),
  });
  const asked = (input: object, name = "Schild"): LocalRequest => ({
    tool: "vectorize_picture",
    input: input as Record<string, unknown>,
    picture: { name },
  });

  it("lies in the middle of the artboard, as large as the message says", () => {
    const document = drawing(["Hund"]);
    const near = (input: object) => {
      const { x, y, width } = sentPlace(
        document,
        "C:/chat/schild.png",
        bytes,
        asked(input),
      ) as { x: number; y: number; width: number };
      return [x, y, width].map((each) => Math.round(each * 10) / 10);
    };
    // Its own size, at most three fifths of the artboard.
    assert.deepEqual(near({}), [23.5, 36.8, 52.9]);
    assert.deepEqual(near({ width: 80 }), [10, 30, 80]);
    assert.deepEqual(near({ diameter: 40 }), [30, 40, 40]);
    assert.deepEqual(near({ height: 30 }), [20, 35, 60]);
  });

  it("takes its own name, or with a number where that is taken", () => {
    const named = (document: Document, name: string) =>
      sentPlace(document, "a.png", bytes, asked({}, name)).name;
    const one = drawing(["Hund"]);
    assert.equal(named(one, "Schild"), "Schild");
    assert.equal(named(one, "Hund"), "Hund 1");
    assert.equal(
      named(
        { ...one, groups: { "group-1": { id: "group-1", name: "Box" } } },
        "Box",
      ),
      "Box 1",
    );
    assert.equal(sentName("C:\\Bilder\\Mein Schild.v2.png"), "Mein Schild.v2");
    assert.equal(sentName("schild.webp"), "schild");
    assert.equal(sentName(".png"), ".png");
  });

  it("says where the file is no picture", () => {
    assert.throws(
      () =>
        sentPlace(
          drawing([]),
          "a.gif",
          new TextEncoder().encode("GIF89a"),
          asked({}),
        ),
      /no picture that Promptline reads/,
    );
  });
});

describe("what the chat says of a request that ran here", () => {
  const picture = { id: "picture-0", name: "Schild" };

  it("says what became of a picture made into a drawing", () => {
    const said = (result: object) =>
      localAnswer(
        "de",
        { tool: "vectorize_picture", input: {}, picture },
        result,
      );
    const box = { x: 0, y: 0, width: 276.47, height: 290 };
    assert.equal(
      said({ id: "path-1", shapes: 29, points: 1332, box }),
      "Schild ist jetzt eine Vektorzeichnung, hier auf dem Computer gemacht, ohne Agent und ohne Kontingent.\n\n29 Formen, 1332 Punkte. 276,5 × 290 mm.",
    );
    const exact = {
      circles: [{ diameter: 251.46 }, { diameter: 276.44 }],
      lines: 4,
      ring: 12.49,
    };
    assert.match(
      said({ shapes: 1, points: 9, box, exact }),
      /\n\nKreise und Geraden sind exakt: Der Ring hat 276,4 mm Durchmesser und ist 12,5 mm breit\./,
    );
    assert.match(
      said({ shapes: 1, points: 9, box, exact: { circles: [], lines: 4 } }),
      /\n\nKreise und Geraden sind exakt\. Alles Freie/,
    );
    assert.match(
      said({ shapes: 5000, points: 90000, box }),
      /\n\nDas ist viel für den Laser, wie bei einem Foto/,
    );
  });

  it("says what opened in xTool Studio, and what the check finds before the start", () => {
    const said = (result: object) =>
      localAnswer(
        "en",
        { tool: "open_in_xtool", input: {}, picture: null },
        result,
      );
    assert.equal(
      said({ opened: true, tab: "Box (2)" }),
      "Open in xTool Studio, in the tab “Box (2)”, without the agent and its quota.",
    );
    assert.equal(
      said({
        opened: true,
        tab: "Box",
        marks: "three",
        beforeStart: {
          errors: [
            { kind: "bed", objects: "Ring" },
            { kind: "power", objects: "Ring" },
          ],
        },
      }),
      "Open in xTool Studio, in the tab “Box”, without the agent and its quota.\n\nThe plate got three alignment marks for the laser or the cutter that comes after the print.\n\nBefore you start the machine: the check finds 2 errors, on Ring. The panel Check shows where.",
    );
    assert.equal(
      said({ opened: false }),
      "Nothing was opened in xTool Studio.",
    );
  });

  it("says that another name is drawn now, or that a picture of it is in the design", () => {
    const named = { tool: "change_name", input: {}, picture: null } as const;
    assert.equal(
      localAnswer("en", named, {
        id: "sign",
        name: "Sommer",
        job: "pictures-1",
        drafts: 2,
      }),
      "The picture model draws the name “Sommer” in your design, 2 times, without the chat's agent. The best picture takes its place on its own; the others stay in the slideshow below.",
    );
    assert.match(
      localAnswer(
        "de",
        { ...named, tool: "insert_template" },
        { ids: ["a"], names: [{ name: "Sommer", drafts: 1 }] },
      ),
      /^Das Bildmodell zeichnet den Namen „Sommer“ in dein Motiv, 1 Mal/,
    );
    assert.equal(
      localAnswer("de", named, { id: "sign", text: "Sommer", pieces: 1 }),
      "Der Name „Sommer“ steht im Motiv, der Rest ist geblieben, wie er war. Bitte lies ihn vor dem Schneiden einmal Buchstabe für Buchstabe.",
    );
    assert.match(
      localAnswer("en", named, { id: "sign", text: "Sommer", pieces: 3 }),
      /\n\nThe design now falls into 3 pieces/,
    );
  });

  it("shows the text that Tesseract read, or that it found none", () => {
    const read = { tool: "read_text", input: {}, picture } as const;
    assert.equal(
      localAnswer("de", read, { text: "EINGANG\nTür 2" }),
      "Text von Schild, hier auf dem Computer gelesen, ohne Agent und ohne Kontingent:\n\nEINGANG\nTür 2",
    );
    for (const result of [{ text: "  " }, { text: 3 }, null]) {
      assert.equal(
        localAnswer("en", read, result),
        "Tesseract found no text in Schild, here on the computer. For anything more, write what you want.",
      );
    }
    assert.equal(
      textOf("de")("local.read_text", { name: "Schild" }),
      "Text von Schild gelesen",
    );
  });

  it("says what was made, for the other tools", () => {
    assert.equal(
      localAnswer(
        "en",
        { tool: "make_depth_map", input: {}, picture },
        { id: "picture-0" },
      ),
      "Depth map of Schild made, here on the computer, without the agent and its quota. For anything more, write what you want.",
    );
  });
});

describe("a tool that runs here", () => {
  it("gives its answer, or ends as soon as it is stopped, however long it would take", async () => {
    const stop = new AbortController();
    assert.equal(await untilStopped(Promise.resolve(7), stop.signal), 7);
    const never = untilStopped(new Promise(() => {}), stop.signal);
    stop.abort(new Error("stopped"));
    await assert.rejects(never, /stopped/);
    await assert.rejects(
      untilStopped(new Promise(() => {}), stop.signal),
      /stopped/,
    );
  });
});

describe("a message that asks for another name in a design", () => {
  const one = signDocument();
  const templates = () => [
    { name: "Türschild", field: "Name" },
    { name: "Box", field: null },
  ];
  const asked = (
    prompt: string,
    document = one,
    references: Parameters<typeof nameRequestOf>[2] = [],
  ) => nameRequestOf(prompt, document, references, templates);

  it("runs here where it says the name and nothing more, in German or English", () => {
    for (const [prompt, name] of [
      ["Ändere den Namen in Sommer", "Sommer"],
      ["ändere bitte den Familiennamen in „Sommer“ um.", "Sommer"],
      [
        "Bitte tausche den Namen gegen Müller-Lüdenscheidt aus!",
        "Müller-Lüdenscheidt",
      ],
      ["Ersetze den Nachnamen durch Familie Sommer", "Familie Sommer"],
      ["mach mal", null],
      ["Jetzt mit dem Namen Jäger bitte", "Jäger"],
      ["Mit Namen O'Brien", "O'Brien"],
      ["change the family name to Summer, please", null],
      ["Please change the family name to Summer", "Summer"],
      ["swap the name for Anna & Ben", "Anna & Ben"],
    ] as const) {
      assert.deepEqual(
        asked(prompt),
        name && {
          tool: "change_name",
          input: { id: "sign", name },
          picture: null,
        },
        prompt,
      );
    }
  });

  it("goes to the agent with more than a name, or where the design isn't clear", () => {
    for (const prompt of [
      "Ändere den Namen in Sommer und mach das Schild größer",
      "Ändere den Namen in etwas mit mehr Schwung bitte",
      "Ändere den Namen in 12",
      `Ändere den Namen in ${"M".repeat(61)}`,
      "Ändere die Farbe in Rot",
      "Wie heißt der Name?",
    ]) {
      assert.equal(asked(prompt), null, prompt);
    }
    assert.equal(asked("Ändere den Namen in Sommer", signDocument(null)), null);
    const pointed = (id: string) =>
      asked("Ändere den Namen in Sommer", one, [
        { id, name: "Schild", kind: "path" },
      ]);
    assert.equal(pointed("other"), null);
    // What a message says of the name that is there is no other one.
    for (const prompt of [
      "Ändere den Namen in Großbuchstaben",
      "Ändere den Namen in Rot",
      "Change the name to uppercase",
    ]) {
      assert.equal(asked(prompt), null, prompt);
    }
    assert.deepEqual(pointed("sign")?.input, { id: "sign", name: "Sommer" });
  });

  it("takes a template of the user's whose name is all that it asks for", () => {
    for (const prompt of [
      "Nimm die Vorlage Türschild mit dem Namen Sommer",
      "nimm bitte meine Vorlage „türschild“ für Familie Sommer",
      "Füge die Vorlage Türschild mit Sommer ein",
      "use my template Türschild with the name Sommer",
    ]) {
      const request = asked(prompt, signDocument(null));
      assert.equal(request?.tool, "insert_template", prompt);
      assert.equal(request?.input.name, "Türschild");
      assert.match(
        JSON.stringify(request?.input.values),
        /^\{"Name":"(?:Familie )?Sommer"\}$/,
      );
    }
    for (const prompt of [
      "Nimm die Vorlage Box mit dem Namen Sommer",
      "Nimm die Vorlage Mond mit dem Namen Sommer",
      "Nimm die Vorlage Türschild mit 3 Löchern und einem Rand",
      "Nimm die Vorlage Türschild mit Loch",
      "use my template Türschild with Frame",
    ]) {
      assert.equal(asked(prompt), null, prompt);
    }
  });

  it("knows the field of a template by its document, where it has no other", () => {
    const template = { id: "t", name: "Schild", document: one };
    assert.deepEqual(namedTemplate(template), {
      name: "Schild",
      field: "Name",
    });
    assert.deepEqual(
      namedTemplate({ ...template, document: signDocument(null) }),
      { name: "Schild", field: null },
    );
  });
});
