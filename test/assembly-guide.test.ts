import assert from "node:assert/strict";
import {
  existsSync,
  readdirSync,
  readFileSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { attachedFiles } from "../src/main/attached.ts";
import {
  downloadChatFile,
  downloadOf,
  fileMade,
  openChatFile,
} from "../src/main/chat-download.ts";
import {
  GUIDE_FOOTER,
  type GuideElectron,
  guidePdf,
  keptGuide,
} from "../src/main/guide-pdf.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  chatEventHtml,
  fileLine,
  fileSizeText,
  madeText,
  slideshowHtml,
} from "../src/renderer/page.ts";
import {
  type Guide,
  guideDesign,
  guideFileName,
  guideHtml,
  guideParts,
  guidePlates,
  holdNote,
  partLetter,
  partLettersOf,
  partsPicture,
} from "../src/shared/assembly-guide.ts";
import { datedDownloads, entryFrom } from "../src/shared/chat-log.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  plateLeft,
} from "../src/shared/document/model.ts";
import { textOf } from "../src/shared/i18n.ts";
import { cpuTime } from "./cpu-time.ts";
import { tempFolder } from "./temp.ts";

const rect = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  group?: string,
) => ({
  id,
  kind: "rect" as const,
  name: `Part ${id}`,
  transform: [1, 0, 0, 1, x, y] as const,
  style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
  process: null,
  width,
  height,
  cornerRadius: 0,
  ...(group ? { group } : {}),
});

const base = createDocument({ width: 300, height: 200 });
/** A base and a small peg to cut, a name to engrave, and a part on a hidden layer. */
const design = {
  ...base,
  layers: [
    {
      ...base.layers[0],
      id: "cut",
      name: "Cut",
      process: "cut",
      objects: ["a", "b"],
    },
    {
      id: "engrave",
      name: "Engrave",
      visible: true,
      locked: false,
      process: "engrave",
      objects: ["c"],
    },
    {
      id: "hidden",
      name: "Hidden",
      visible: false,
      locked: false,
      process: "cut",
      objects: ["d"],
    },
  ],
  objects: {
    a: rect("a", 10, 10, 120, 80),
    b: rect("b", 150, 10, 5.25, 8),
    c: rect("c", 20, 20, 30, 10),
    d: rect("d", 0, 0, 10, 10),
  },
} as unknown as Document;
/** The same with the base and its name as one group, and an empty group. */
const grouped = {
  ...design,
  groups: {
    empty: { id: "empty", name: "Empty" },
    base: { id: "base", name: "Base" },
  },
  objects: {
    ...design.objects,
    a: rect("a", 10, 10, 120, 80, "base"),
    c: rect("c", 20, 20, 30, 10, "base"),
  },
} as unknown as Document;

const de = textOf("de");
const en = textOf("en");

describe("the parts of an assembly guide", () => {
  it("are lettered A to Z, then AA to AZ, BA to ZZ and so on, as a spreadsheet's columns", () => {
    assert.deepEqual([0, 1, 25, 26, 51, 52, 701, 702].map(partLetter), [
      "A",
      "B",
      "Z",
      "AA",
      "AZ",
      "BA",
      "ZZ",
      "AAA",
    ]);
  });

  it("are each object cut, or each group, or as asked, each with its picture and size", () => {
    const cut = guideParts(design);
    assert.deepEqual(
      cut.map(({ letter, name, count, width, height }) => ({
        letter,
        name,
        count,
        width,
        height,
      })),
      [
        { letter: "A", name: "Part a", count: 1, width: 120, height: 80 },
        { letter: "B", name: "Part b", count: 1, width: 5.25, height: 8 },
      ],
    );
    // The picture of a part: its outline in grey, fitted to what it draws.
    assert.match(
      cut[0]?.picture ?? "",
      /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="5\.2 5\.2 129\.6 89\.6" fill-rule="evenodd"[^>]*><rect[^>]* fill="#ffffff" stroke="none"[^>]*\/><rect[^>]* fill="none" stroke="#4a4a52" stroke-width="0\.75"/,
    );
    // A comb to try the fit is cut beside the piece, by itself, as a group or as a test.
    const comb = {
      ...(design.objects.c as DrawObject),
      kind: "path",
      d: "M20 20H50V30H20Z",
      transform: [1, 0, 0, 1, 0, 0],
      generator: { type: "comb" },
    };
    assert.deepEqual(
      guideParts({
        ...design,
        objects: { ...design.objects, b: { ...comb, id: "b" } },
      } as unknown as Document).map((part) => part.name),
      ["Part a"],
    );
    assert.deepEqual(
      guideParts({
        ...grouped,
        groups: {
          ...grouped.groups,
          tries: { id: "tries", name: "Test comb" },
          test: { id: "test", name: "Test", test: { material: "plywood-3" } },
        },
        objects: {
          ...grouped.objects,
          b: { ...comb, id: "b", group: "tries" },
        },
      } as unknown as Document).map((part) => part.name),
      ["Base"],
    );
    // A group is a part; an empty one draws nothing and is none, and takes no letter.
    assert.deepEqual(
      guideParts(grouped).map((part) => [part.letter, part.name]),
      [["A", "Base"]],
    );
    const asked = guideParts(grouped, [
      { name: "Base", ids: ["base"], count: 1 },
      { name: "Peg", ids: ["b"], count: 4 },
    ]);
    assert.deepEqual(
      asked.map((part) => [part.letter, part.name, part.count]),
      [
        ["A", "Base", 1],
        ["B", "Peg", 4],
      ],
    );
    // A layer stands for its objects, by its id or its name.
    assert.deepEqual(
      guideParts(design, [{ name: "All", ids: ["Cut"], count: 1 }]).map(
        ({ objects, width }) => [objects, width],
      ),
      [[["a", "b"], 145.25]],
    );
    // What a step takes shows filled in the accent.
    const taken = partsPicture(design, ["b"], true)?.svg ?? "";
    assert.match(taken, /fill="#d6e6ff" stroke="none"/);
    assert.match(taken, /fill="none" stroke="#0a64d8"/);
    assert.equal(partsPicture(design, []), null);
  });

  it("are found on the plates by their letters, as the laser cuts them, without holes and what the piece leaves out", () => {
    // A hole in the base, a part on a second plate of its own name, and a test cut.
    const second = plateLeft(design, 1);
    const plated = {
      ...design,
      plates: 2,
      plateNames: ["", "Rest"],
      layers: design.layers.map((layer) =>
        layer.id === "cut"
          ? { ...layer, objects: ["a", "b", "hole", "e", "test"] }
          : layer,
      ),
      objects: {
        ...design.objects,
        hole: rect("hole", 100, 60, 10, 10),
        e: rect("e", second + 20, 30, 40, 20),
        test: rect("test", second + 100, 30, 10, 10),
      },
      assembly: { parts: {}, left: { test: "a test cut" } },
    } as unknown as Document;
    const parts = guideParts(plated);
    assert.deepEqual(
      parts.map(({ letter, name, objects }) => [letter, name, objects]),
      [
        ["A", "Part a", ["a"]],
        ["B", "Part b", ["b"]],
        ["C", "Part e", ["e"]],
      ],
    );
    assert.deepEqual(
      [...partLettersOf(plated, parts)],
      [
        ["a", "A"],
        ["b", "B"],
        ["e", "C"],
      ],
    );
    // A guide kept before its parts knew their objects letters none.
    assert.equal(
      partLettersOf(
        plated,
        parts.map(({ objects: _, ...part }) => part),
      ).size,
      0,
    );
    const plates = guidePlates(plated, parts);
    assert.deepEqual(
      plates.map(({ number, name, svg }) => [
        number,
        name,
        [...svg.matchAll(/>(\w+)<\/text>/g)].map((match) => match[1]),
      ]),
      [
        [1, "", ["A", "B"]],
        [2, "Rest", ["C"]],
      ],
    );
    // Each part says its plate, as the design has two; one of a single plate says none.
    assert.deepEqual(
      parts.map((part) => part.plates),
      [[1], [1], [2]],
    );
    assert.equal(guideParts(design)[0]?.plates, undefined);
    // One whose pieces lie on both, in their order.
    assert.deepEqual(
      guideParts(plated, [{ name: "Pins", ids: ["e", "b"] }])[0]?.plates,
      [1, 2],
    );
    // Each plate as large as the laser's, its parts with their holes, each letter on its
    // part where that has the most room, beside its hole, as large as the room allows.
    const [first, other] = plates;
    assert.match(
      first?.svg ?? "",
      /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="-3 -3 306 206" preserveAspectRatio="xMidYMid meet"><style>\.plate-parts \*\{fill:inherit;stroke:inherit;stroke-width:inherit;fill-rule:inherit\}<\/style><defs><g id="plate-parts-1" class="plate-parts"><rect id="a" [^>]*\/><rect id="hole" [^>]*\/><rect id="b" [^>]*\/><\/g><\/defs><rect x="0" y="0" width="300" height="200" rx="2" fill="#f4f5f7" stroke="#c9cad0" stroke-width="0\.75"\/><use href="#plate-parts-1" fill="#ffffff" stroke="none" fill-rule="evenodd"\/><use href="#plate-parts-1" fill="none" stroke="#8a8a92" stroke-width="0\.4286"\/>/,
    );
    assert.match(
      first?.svg ?? "",
      /<text x="50\.0313" y="50\.0313" font-size="7\.5" stroke-width="1\.5">A<\/text><text x="152\.625" y="14" font-size="5\.4124" stroke-width="1\.0825">B<\/text>/,
    );
    assert.match(
      other?.svg ?? "",
      new RegExp(`viewBox="${second - 3} -3 306 206".*id="plate-parts-2"`),
    );
    // Only the plates of the parts of the guide.
    assert.deepEqual(
      guidePlates(plated, parts.slice(0, 1)).map((plate) => plate.number),
      [1],
    );
  });

  it("carry their letters on their own material, never on a part that lies in their bay", () => {
    // A frame open to one side, and a plate in its bay, as they lie on a plate.
    const frame = {
      ...rect("a", 10, 10, 60, 60),
      kind: "path" as const,
      d: "M0 0H60V60H50V10H10V60H0Z",
    };
    const nested = {
      ...design,
      objects: { ...design.objects, a: frame, b: rect("b", 25, 25, 30, 30) },
    } as unknown as Document;
    const [plate] = guidePlates(nested, guideParts(nested));
    const places = [
      ...(plate?.svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>(\w)</g) ??
        []),
    ].map(([, x, y, letter]) => [letter, Number(x), Number(y)] as const);
    const [[a, ax, ay], [b, bx, by]] = places as [
      (typeof places)[number],
      (typeof places)[number],
    ];
    assert.deepEqual([a, b], ["A", "B"]);
    // On the frame, 10 mm wide, outside of its bay; the plate's in its middle.
    assert.ok(ax < 20 || ax > 60 || ay < 20, `${ax} ${ay}`);
    assert.deepEqual([bx, by], [40, 40]);
  });

  it("are drawn as they lie for a cover, each with what lies on it, without holders, test cuts and notes", () => {
    const beside = {
      ...design,
      layers: [
        ...design.layers.map((layer) =>
          layer.id === "cut"
            ? { ...layer, objects: ["a", "b", "test"] }
            : layer.id === "engrave"
              ? { ...layer, objects: ["c", "holder"] }
              : layer,
        ),
        {
          id: "notes",
          name: "Notes",
          visible: true,
          locked: false,
          process: "none",
          objects: ["note"],
        },
      ],
      objects: {
        ...design.objects,
        test: rect("test", 200, 100, 40, 40),
        holder: rect("holder", 250, 10, 10, 60),
        note: rect("note", 30, 30, 5, 5),
      },
      assembly: { parts: {}, left: { test: "a test cut" } },
    } as unknown as Document;
    const ids = (svg: string | null) => [
      ...new Set([...(svg ?? "").matchAll(/ id="(\w+)"/g)].map(([, id]) => id)),
    ];
    assert.deepEqual(ids(guideDesign(beside, guideParts(beside))), [
      "a",
      "b",
      "c",
    ]);
    // Of a design whose parts the laser cuts none of, all that a device makes.
    assert.deepEqual(ids(guideDesign(beside, [])), [
      "a",
      "b",
      "test",
      "c",
      "holder",
    ]);
    assert.deepEqual(
      ids(
        guideDesign(
          beside,
          guideParts(beside).map(({ objects: _, ...part }) => part),
        ),
      ),
      ["a", "b", "test", "c", "holder"],
    );
    assert.equal(guideDesign(createDocument(), []), null);
  });

  it("say what to hold until a later part holds it, one or many, in the user's language", () => {
    assert.equal(
      holdNote(
        [
          { letters: ["J"], pieces: 1, by: "K" },
          { letters: ["V", "W"], pieces: 2, by: "Y" },
          { letters: ["P"], pieces: 4, by: "Q" },
        ],
        de,
        "de",
      ),
      "Teil J hält erst, wenn Teil K sitzt: halte es bis dahin fest. Die 2 Teile V und W halten erst, wenn Teil Y sitzt: halte sie bis dahin fest. Die 4 Teile P halten erst, wenn Teil Q sitzt: halte sie bis dahin fest.",
    );
    assert.equal(
      holdNote([{ letters: ["V", "W", "X"], pieces: 3, by: "Y" }], en, "en"),
      "The 3 parts V, W, and X hold only once part Y is on: hold them until then.",
    );
  });

  it("draw one of copies of one outline at its own size, with how many, and the holes of each part", () => {
    // Three discs, one a hair larger and one turned, each with a hole of its own and
    // two with a mark; two plates that differ.
    const copies = {
      ...base,
      layers: [
        {
          ...base.layers[0],
          id: "cut",
          name: "Cut",
          process: "cut",
          objects: [
            "disc1",
            "disc2",
            "disc3",
            "hole1",
            "hole2",
            "hole3",
            "plate",
            "wider",
          ],
        },
        {
          id: "engrave",
          name: "Engrave",
          visible: true,
          locked: false,
          process: "engrave",
          objects: ["mark1", "mark2", "empty"],
        },
      ],
      objects: {
        disc1: rect("disc1", 10, 10, 30, 20),
        disc2: rect("disc2", 100, 10, 30.1, 20),
        disc3: rect("disc3", 150, 10, 20, 30),
        hole1: rect("hole1", 20, 15, 4, 4),
        hole2: rect("hole2", 110, 15, 4, 4),
        hole3: rect("hole3", 155, 20, 4, 4),
        mark1: rect("mark1", 12, 12, 5, 5),
        mark2: rect("mark2", 102, 12, 5, 5),
        empty: { ...rect("empty", 0, 0, 1, 1), kind: "path", d: "" },
        plate: rect("plate", 10, 60, 60, 40),
        wider: rect("wider", 100, 60, 63, 40),
      },
    } as unknown as Document;
    const all = [
      "disc1",
      "disc2",
      "disc3",
      "hole1",
      "hole2",
      "hole3",
      "mark1",
      "mark2",
      "empty",
    ];
    const ids = (svg: string) => [
      ...new Set([...svg.matchAll(/id="(\w+)"/g)].map((match) => match[1])),
    ];
    const [disc, counted, plates, alone] = guideParts(copies, [
      { name: "Disc", ids: all },
      { name: "Disc", ids: all, count: 4 },
      { name: "Plates", ids: ["plate", "wider"] },
      { name: "Alone", ids: ["disc2"] },
    ]);
    assert.deepEqual(
      [disc?.count, disc?.width, disc?.height, ids(disc?.picture ?? "")],
      [3, 30, 20, ["disc1", "hole1", "mark1"]],
    );
    assert.equal(counted?.count, 4);
    // Parts that differ show all, once.
    assert.deepEqual(
      [plates?.count, plates?.width, ids(plates?.picture ?? "")],
      [1, 153, ["plate", "wider"]],
    );
    // A part named by its outline alone shows its hole, an object of its own.
    assert.deepEqual(ids(alone?.picture ?? ""), ["disc2", "hole2"]);
  });

  it("draw their objects in the order of the layers, each as often as a layer holds it", () => {
    const twice = {
      ...design,
      layers: [
        { ...design.layers[0], objects: ["b", "a"] },
        { ...design.layers[1], objects: ["c", "b"] },
      ],
    } as unknown as Document;
    const drawn = (ids: readonly string[]) =>
      [
        ...(partsPicture(twice, ids)?.svg ?? "").matchAll(/<rect id="(\w+)"/g),
      ].map((match) => match[1]);
    // b, a on the first layer, then c and b again on the second; d on none: their
    // fills, then their lines over them.
    assert.deepEqual(drawn(["c", "a", "b", "d", "a"]), [
      ...["b", "a", "c", "b"],
      ...["b", "a", "c", "b"],
    ]);
    assert.deepEqual(drawn(["a"]), ["a", "a"]);
  });

  it("take time to their number, not its square", () => {
    // A design of many parts cut, each part's picture of its own: before, each went
    // through every object of the design.
    const many = (count: number) =>
      ({
        ...base,
        layers: [
          {
            ...base.layers[0],
            id: "cut",
            process: "cut",
            objects: Array.from({ length: count }, (_, at) => `p${at}`),
          },
        ],
        objects: Object.fromEntries(
          Array.from({ length: count }, (_, at) => [
            `p${at}`,
            rect(`p${at}`, (at % 50) * 6, Math.floor(at / 50) * 6, 5, 5),
          ]),
        ),
      }) as unknown as Document;
    // Eight designs of an eighth against one of all, each run on a design of its own.
    const small = Array.from({ length: 16 }, () => many(1000));
    const large = [many(8000), many(8000)];
    const eighths = cpuTime(() => {
      for (const design of small.splice(0, 8)) {
        guideParts(design);
      }
    });
    const all = cpuTime(() => {
      guideParts(large.pop() as Document);
    });
    assert.equal(guideParts(many(8000)).length, 8000);
    assert.ok(
      all < eighths * 2 + 100,
      `The parts of 8000 objects took ${Math.round(all)} ms, of eight times 1000 ${Math.round(eighths)} ms.`,
    );
  });
});

const PICTURE = "data:image/png;base64,iVBORw0KGgo=";

describe("the page of an assembly guide", () => {
  const parts = guideParts(design, [
    { name: "Base", ids: ["a"] },
    { name: "Peg <small>", ids: ["b"], count: 4 },
  ]);
  const full: Guide = {
    title: 'Box "Mia" & lid',
    subtitle: "For the desk",
    intro: "A box for pens.\n\nIt holds ten.",
    time: "30 min",
    difficulty: "hard",
    tools: ["Holzleim", "Schleifpapier 240"],
    cover: { url: PICTURE },
    parts,
    steps: [
      {
        text: "Stecke die Stifte B in die Löcher von A.\nDrücke fest.",
        parts: ["A", "B", "X"],
        pictures: [PICTURE, PICTURE],
        tip: "Ein Tropfen Leim genügt.",
        warning: "Nicht <zu> fest drücken.",
      },
      { text: "Lass es trocknen.", parts: [], pictures: [] },
    ],
    finish: "Fertig zum Gebrauch.",
  };

  it("has a cover, what the user needs and the steps, in the user's language, all of it escaped", () => {
    const html = guideHtml(full, de);
    assert.match(
      html,
      /^<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Box &quot;Mia&quot; &amp; lid<\/title><style>/,
    );
    assert.match(html, /@page \{ size: A4;/);
    assert.match(
      html,
      /<section class="cover"><div class="kind">Montageanleitung<\/div><h1>Box &quot;Mia&quot; &amp; lid<\/h1><div class="subtitle">For the desk<\/div><div class="picture"><img src="data:image\/png;base64,iVBORw0KGgo=" alt=""><\/div>/,
    );
    // Its facts: the time, how hard, how many parts in all and how many steps.
    assert.match(
      html,
      /<div class="fact"><b>Dauer<\/b>30 min<\/div><div class="fact"><b>Schwierigkeit<\/b>anspruchsvoll<\/div><div class="fact"><b>Teile<\/b>5<\/div><div class="fact"><b>Schritte<\/b>2<\/div>/,
    );
    assert.match(
      html,
      /<div class="intro"><p>A box for pens\.<\/p><p>It holds ten\.<\/p><\/div>/,
    );
    assert.match(html, /Erstellt mit Promptline/);
    assert.match(
      html,
      /<h2>Was du brauchst<\/h2><h3 class="sub">Werkzeug und Material<\/h3><ul class="tools"><li>Holzleim<\/li><li>Schleifpapier 240<\/li><\/ul><h3 class="sub">Teile<\/h3>/,
    );
    // Each part with its letter, its count, its outline, its name and its size.
    assert.match(
      html,
      /<div class="part"><div class="head"><span class="letter">B<\/span><span class="count">4×<\/span><\/div><div class="shape"><svg[\s\S]*?<\/svg><\/div><div class="name">Peg &lt;small&gt;<\/div><div class="size">5,3 × 8 mm<\/div><\/div>/,
    );
    assert.match(html, /<div class="size">120 × 80 mm<\/div>/);
    // A step: its number, its words with their lines, its parts known, its pictures
    // side by side, its tip and its caution.
    assert.match(
      html,
      /<div class="step"><div class="number">1<\/div><div><div class="progress">Schritt 1 von 2<\/div><div class="do"><p>Stecke die Stifte B in die Löcher von A\.<br>Drücke fest\.<\/p><\/div><div class="uses"><div class="use"><span class="letter">A<\/span>/,
    );
    assert.match(html, /<span>Peg &lt;small&gt; \(4×\)<\/span>/);
    assert.doesNotMatch(html, /class="letter">X</);
    assert.match(
      html,
      /<div class="pictures"><div class="picture"><img src="data:image\/png;base64,iVBORw0KGgo=" alt=""><\/div><div class="picture"><img src="data:image\/png;base64,iVBORw0KGgo=" alt=""><\/div><\/div><div class="note tip"><b>Tipp<\/b><span>Ein Tropfen Leim genügt\.<\/span><\/div><div class="note warning"><b>Achtung<\/b><span>Nicht &lt;zu&gt; fest drücken\.<\/span><\/div>/,
    );
    assert.match(
      html,
      /<div class="step"><div class="number">2<\/div><div><div class="progress">Schritt 2 von 2<\/div><div class="do"><p>Lass es trocknen\.<\/p><\/div><\/div><\/div><div class="finish"><h2>Fertig<\/h2><p>Fertig zum Gebrauch\.<\/p><\/div><\/section><\/body><\/html>$/,
    );
  });

  it("counts what each step puts on, shows what lies there already, says what to hold, and maps the plates", () => {
    const html = guideHtml(
      {
        ...full,
        // The pins lie on two plates, which a step says of the parts that it puts on.
        parts: full.parts.map((part, at) => ({
          ...part,
          plates: at === 0 ? [1] : [1, 2],
        })),
        plates: [
          { number: 1, name: "", svg: "<svg>1</svg>" },
          { number: 2, name: "Rest <b>", svg: "<svg>2</svg>" },
        ],
        steps: [
          { text: "Lege A hin.", parts: ["A"], counts: { A: 1 }, pictures: [] },
          {
            text: "Stecke zwei Stifte B in A.",
            parts: ["B", "A"],
            counts: { B: 2 },
            pictures: [],
            hold: "Teil B hält erst, wenn Teil C sitzt: halte es bis dahin fest.",
            tip: "Gerade.",
          },
        ],
      },
      de,
    );
    // How many of each part the step puts on, and the parts that lie there from before.
    assert.match(
      html,
      /<div class="use"><span class="letter">A<\/span><div class="shape">[\s\S]*?<\/div><span>Base<\/span><span class="many">1×<\/span><span class="from">Platte 1<\/span><\/div><\/div>/,
    );
    assert.match(
      html,
      /<div class="use"><span class="letter">B<\/span><div class="shape">[\s\S]*?<\/div><span>Peg &lt;small&gt;<\/span><span class="many">2×<\/span><span class="from">Platten 1 \+ 2<\/span><\/div><div class="use before"><span class="letter">A<\/span><div class="shape">[\s\S]*?<\/div><span>Base<\/span><\/div>/,
    );
    assert.match(html, /<div class="size">120 × 80 mm · Platte 1<\/div>/);
    // A tenth below 10 mm, with the comma of the language.
    assert.match(html, /<div class="size">5,3 × 8 mm · Platten 1 \+ 2<\/div>/);
    // What to hold before the tip, and the plates after what the user needs.
    assert.match(
      html,
      /<div class="note hold"><b>Festhalten<\/b><span>Teil B hält erst, wenn Teil C sitzt: halte es bis dahin fest\.<\/span><\/div><div class="note tip"><b>Tipp<\/b>/,
    );
    assert.match(
      html,
      /<\/section><section class="plates"><h2>Wo die Teile liegen<\/h2><p class="hint">Finde jedes Teil an seinem Buchstaben auf den Platten, so wie der Laser sie schneidet\.<\/p><figure class="plate"><figcaption>Platte 1<\/figcaption><svg>1<\/svg><\/figure><figure class="plate"><figcaption>Platte 2 · Rest &lt;b&gt;<\/figcaption><svg>2<\/svg><\/figure><\/section><section class="steps">/,
    );
    assert.doesNotMatch(
      guideHtml({ ...full, plates: [] }, de),
      /class="plates"/,
    );
  });

  it("shows its chapters on the cover, each with the piece as its steps leave it, and before their steps", () => {
    const step = (text: string, chapter?: string) => ({
      text,
      parts: [],
      pictures: [],
      chapter,
    });
    const chaptered: Guide = {
      ...full,
      chapters: [{ title: "Rahmen <1>", picture: PICTURE }],
      steps: [
        step("Eins."),
        step("Zwei.", "Rahmen <1>"),
        step("Drei.", "Rahmen <1>"),
        step("Vier.", "Deckel"),
      ],
    };
    const html = guideHtml(chaptered, de);
    assert.match(
      html,
      /<section class="cover chaptered">.*<ol class="chapters"><li><img src="data:image\/png;base64,iVBORw0KGgo=" alt=""><b>Rahmen &lt;1&gt;<\/b><small>Schritte 2 bis 3<\/small><\/li><li><b>Deckel<\/b><small>Schritt 4<\/small><\/li><\/ol><div class="made">/,
    );
    assert.equal(html.match(/<h2 class="chapter">/g)?.length, 2);
    assert.match(
      html,
      /<h2 class="chapter">Rahmen &lt;1&gt; <span>Schritte 2 bis 3<\/span><\/h2><div class="step"><div class="number">2<\/div>/,
    );
    // One chapter alone needs no overview.
    assert.doesNotMatch(
      guideHtml({ ...chaptered, steps: chaptered.steps.slice(0, 3) }, de),
      /class="chapters"/,
    );
  });

  it("leaves out what the guide hasn't", () => {
    const plain: Guide = {
      title: "Peg",
      tools: [],
      cover: { svg: "<svg></svg>" },
      parts: parts.slice(0, 1),
      steps: [{ text: "Sand it.", parts: [], pictures: [] }],
    };
    const html = guideHtml(plain, en);
    assert.match(
      html,
      /<h1>Peg<\/h1><div class="picture"><svg><\/svg><\/div><div class="facts"><div class="fact"><b>Parts<\/b>1<\/div><div class="fact"><b>Steps<\/b>1<\/div><\/div><div class="made">Made with Promptline<\/div>/,
    );
    assert.match(html, /<h2>What you need<\/h2><h3 class="sub">Parts<\/h3>/);
    assert.doesNotMatch(html, /class="(subtitle|intro|tools|finish)"/);
    assert.match(
      guideHtml({ ...plain, cover: null, difficulty: "easy" }, en),
      /<h1>Peg<\/h1><div class="facts"><div class="fact"><b>Difficulty<\/b>easy<\/div>/,
    );
  });

  it("is saved under its title, without the characters a file name can't hold", () => {
    assert.equal(guideFileName('Box: "Mia" / 2'), "Box- -Mia- - 2.pdf");
    assert.equal(guideFileName(" ?* "), "--.pdf");
    assert.equal(guideFileName("   "), "Guide.pdf");
    // None that Windows takes for a device, nor half of an emoji at its end.
    assert.equal(guideFileName("aux"), "aux-.pdf");
    assert.equal(guideFileName("COM1"), "COM1-.pdf");
    assert.equal(guideFileName("Auxiliary"), "Auxiliary.pdf");
    assert.equal(guideFileName(`${"x".repeat(99)}🏠`), `${"x".repeat(99)}.pdf`);
  });
});

describe("the chat tool make_assembly_guide", () => {
  const tool = TOOLS.find((each) => each.name === "make_assembly_guide");
  const png = new Uint8Array(24);
  png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  new DataView(png.buffer).setUint32(16, 60);
  new DataView(png.buffer).setUint32(20, 40);
  const photo = "/chat/5/Schritt.png";
  const other = "/chat/5/Schritt-2.png";
  const third = "/chat/5/Schritt-3.png";
  const space = (document: Document) => {
    const pages: { html: string; name: string }[] = [];
    // Each file a picture of its own.
    const attached = attachedFiles(
      (file) => new Uint8Array(Buffer.concat([png, Buffer.from(file)])),
    );
    attached.add(photo);
    attached.add(other);
    attached.add(third);
    const workspace: Workspace = {
      history: new History(document),
      client: "Claude Code",
      changed: () => {},
      attachment: attached.read,
      offerGuide: async (html, name) => {
        pages.push({ html, name });
        return `/chat/guides/${name}`;
      },
    };
    return { workspace, pages };
  };

  it("makes the page of the guide, which the chat offers, changing nothing", async () => {
    assert.ok(tool);
    assert.equal(tool.readOnly, true);
    const { workspace, pages } = space(design);
    const before = workspace.history.document;
    const made = await tool.run(workspace, {
      title: "Box",
      language: "de",
      picture: photo,
      steps: [
        { text: "Leg A hin.", parts: ["A"], pictures: [photo], tip: "Gerade." },
        { text: "Steck B ein.", parts: ["B"], pictures: [other, third] },
      ],
    } as never);
    assert.deepEqual(made, {
      file: "/chat/guides/Box.pdf",
      parts: 2,
      steps: 2,
    });
    assert.equal(workspace.history.document, before);
    assert.equal(pages[0]?.name, "Box.pdf");
    assert.match(pages[0]?.html ?? "", /<div class="progress">Schritt 1 von /);
    assert.equal(
      pages[0]?.html.match(/<img src="data:image\/png;base64,/g)?.length,
      4,
    );
  });

  it("refuses a step without a picture, as the user wants one or more in each", async () => {
    assert.ok(tool);
    const { workspace, pages } = space(design);
    await assert.rejects(
      async () =>
        await tool.run(workspace, {
          title: "Box",
          steps: [
            { text: "Leg A hin.", pictures: [photo] },
            { text: "Steck B ein.", pictures: [] },
            { text: "Fertig." },
          ],
        } as never),
      {
        name: "DocumentError",
        message:
          "Step 2, 3 has no picture, and the user wants one or more in every step: give it a view, the 3D picture of the parts so far that the guide draws, with the new parts of the step as focus, or a photo or a generated picture of the chat.",
      },
    );
    assert.deepEqual(pages, []);
    // A picture that can't be read for another cause than the user's stops the guide as it is.
    await assert.rejects(
      async () =>
        await tool.run(
          {
            ...workspace,
            attachment: () => {
              throw new RangeError("disk gone");
            },
          },
          {
            title: "Box",
            steps: [{ text: "Leg A hin.", pictures: [photo] }],
          } as never,
        ),
      RangeError,
    );
  });

  it("refuses a step that shows only pictures of other steps, as the user wants a picture of each step", async () => {
    assert.ok(tool);
    const { workspace, pages } = space(design);
    const copy = "/chat/5/../5/Schritt.png";
    await assert.rejects(
      async () =>
        await tool.run(workspace, {
          title: "Box",
          picture: photo,
          steps: [
            { text: "Leg A hin.", pictures: [photo, photo] },
            { text: "Steck B ein.", pictures: [other, photo] },
            { text: "Fertig.", pictures: [copy] },
          ],
        } as never),
      {
        name: "DocumentError",
        message:
          "Step 1, 3 shows only pictures that other steps show too, and the user wants a picture of each step itself: give it a view of the model as it stands at the step, with the new parts of the step as focus, or a photo of the chat that shows the step; two steps with the same view show the same picture.",
      },
    );
    assert.deepEqual(pages, []);
  });

  it("takes of the new pictures of a slideshow only those that the user chose or named", async () => {
    assert.ok(tool);
    const { workspace, pages } = space(design);
    const unchosen: Workspace = {
      ...workspace,
      // The second and the third are drafts of a slideshow that the user didn't choose.
      chosen: (file) => (file === photo ? null : false),
      said: (words) => "nimm die beiden entwürfe".includes(words.toLowerCase()),
    };
    const args = {
      title: "Box",
      picture: other,
      steps: [
        { text: "Leg A hin.", parts: ["A"], pictures: [photo] },
        { text: "Steck B ein.", parts: ["B"], pictures: [other, third] },
        { text: "Fertig.", pictures: [] },
      ],
    };
    // With the other reasons, at once.
    await assert.rejects(async () => tool.run(unchosen, args as never), {
      name: "DocumentError",
      message:
        /^The guide waits for 2 things, .*\(2\) The user hasn't chosen these pictures \(\/chat\/5\/Schritt-2\.png, \/chat\/5\/Schritt-3\.png\): /,
    });
    const named = {
      ...args,
      steps: args.steps.slice(0, 2),
      said: "die beiden Entwürfe",
    };
    await tool.run(unchosen, named as never);
    assert.equal(pages.length, 1);
    await assert.rejects(
      async () =>
        tool.run(unchosen, { ...named, said: "the best ones" } as never),
      /The user didn't write "the best ones" in the chat\. Give the user's own words that name these pictures/,
    );
  });

  it("shows the whole design on the cover without a picture, and none for an empty one", async () => {
    assert.ok(tool);
    const { workspace, pages } = space(design);
    await tool.run(workspace, {
      title: "Box",
      steps: [{ text: "Sand it.", pictures: [photo] }],
    } as never);
    assert.match(pages[0]?.html ?? "", /<div class="picture"><svg /);
    assert.match(pages[0]?.html ?? "", /<div class="progress">Step 1 of /);
    const empty = space(createDocument());
    await tool.run(empty.workspace, {
      title: "Nothing",
      steps: [{ text: "Wait.", pictures: [photo] }],
    } as never);
    assert.doesNotMatch(
      empty.pages[0]?.html ?? "",
      /<\/h1><div class="picture">/,
    );
  });

  it("refuses letters that the guide hasn't, and a client that saves no PDF", async () => {
    assert.ok(tool);
    await assert.rejects(
      async () =>
        tool.run(space(design).workspace, {
          title: "Box",
          steps: [{ text: "Glue.", parts: ["A", "Q", "Q"] }],
        } as never),
      /The steps name parts that the guide hasn't: Q; its parts are A, B\./,
    );
    await assert.rejects(
      async () =>
        tool.run(space(grouped).workspace, {
          title: "Box",
          parts: [
            { name: "Base", ids: ["base"] },
            { name: "Ghost", ids: ["empty"] },
          ],
          steps: [{ text: "Glue." }],
        } as never),
      /These parts draw nothing: Ghost\./,
    );
    await assert.rejects(
      async () =>
        tool.run(space(createDocument()).workspace, {
          title: "Box",
          steps: [{ text: "Glue.", parts: ["A"] }],
        } as never),
      /its parts are none\./,
    );
    const { workspace } = space(design);
    await assert.rejects(
      async () =>
        tool.run({ ...workspace, offerGuide: undefined }, {
          title: "Box",
          steps: [{ text: "Glue." }],
        } as never),
      /This client makes no PDF/,
    );
  });
});

describe("the PDF of an assembly guide", () => {
  /** Electron as far as the guide needs it, which records what it was asked. */
  const fake = (fail = false) => {
    const seen = {
      windows: [] as unknown[],
      loaded: [] as string[],
      printed: [] as unknown[],
      destroyed: 0,
    };
    class BrowserWindow {
      constructor(settings: unknown) {
        seen.windows.push(settings);
      }
      async loadFile(file: string) {
        seen.loaded.push(readFileSync(file, "utf8"));
      }
      webContents = {
        printToPDF: async (settings: unknown) => {
          seen.printed.push(settings);
          if (fail) {
            throw new Error("The printer broke.");
          }
          return Buffer.from("%PDF-1.7 guide");
        },
      };
      destroy() {
        seen.destroyed += 1;
      }
    }
    const folder = tempFolder("promptline-guide-test-");
    return {
      electron: { BrowserWindow } as unknown as GuideElectron,
      seen,
      folder,
    };
  };

  it("is printed on A4 by a hidden window without scripts, from a file that goes again", async () => {
    const { electron, seen, folder } = fake();
    const bytes = await guidePdf(electron, "<p>Guide</p>", folder);
    assert.equal(Buffer.from(bytes).toString(), "%PDF-1.7 guide");
    assert.deepEqual(seen.windows, [
      {
        show: false,
        webPreferences: {
          javascript: false,
          sandbox: true,
          contextIsolation: true,
          offscreen: false,
        },
      },
    ]);
    assert.deepEqual(seen.loaded, ["<p>Guide</p>"]);
    assert.deepEqual(seen.printed, [
      {
        pageSize: "A4",
        printBackground: true,
        preferCSSPageSize: true,
        displayHeaderFooter: true,
        headerTemplate: "<span></span>",
        footerTemplate: GUIDE_FOOTER,
      },
    ]);
    assert.equal(seen.destroyed, 1);
    assert.deepEqual(readdirSync(folder), []);
  });

  it("closes its window and its file where printing fails", async () => {
    const { electron, seen, folder } = fake(true);
    await assert.rejects(
      guidePdf(electron, "<p>Guide</p>", folder),
      /The printer broke/,
    );
    assert.equal(seen.destroyed, 1);
    assert.deepEqual(readdirSync(folder), []);
  });

  it("is kept under its name in a folder of its own, for the chat to offer", async () => {
    const { electron, folder } = fake();
    const kept = await keptGuide(electron, "<p>Guide</p>", "Box.pdf", folder);
    assert.equal(path.basename(kept.file), "Box.pdf");
    assert.match(path.basename(path.dirname(kept.file)), /^promptline-guide-/);
    assert.equal(kept.size, 14);
    assert.equal(readFileSync(kept.file, "utf8"), "%PDF-1.7 guide");
  });
});

describe("a file of the chat to download", () => {
  const folder = tempFolder("promptline-download-test-");
  const guide = path.join(folder, "Box.pdf");
  writeFileSync(guide, "%PDF-1.7 guide");
  const picture = path.join(folder, "picture-1.png");
  writeFileSync(picture, "png");
  const attached = attachedFiles();
  attached.add(guide);
  attached.add(picture);
  const PDF_URL = `data:application/pdf;base64,${Buffer.from("%PDF").toString("base64")}`;

  it("is a file of the chat by its path, else a picture or a PDF by its data URL", () => {
    const found = (asked: unknown) => {
      const one = downloadOf(asked, attached.read);
      return one && { name: one.name, text: Buffer.from(one.bytes).toString() };
    };
    assert.deepEqual(found({ file: guide }), {
      name: "Box.pdf",
      text: "%PDF-1.7 guide",
    });
    // Its name as the chat gives it, with the extension of its file.
    assert.deepEqual(
      found({ file: picture, name: "Fuchs" })?.name,
      "Fuchs.png",
    );
    assert.deepEqual(
      found({ file: picture, name: "a/b:c.PNG" })?.name,
      "b-c.PNG",
    );
    assert.deepEqual(
      found({ file: picture, name: "Fuchs.jpeg" })?.name,
      "Fuchs.jpeg.png",
    );
    // A file that the chat doesn't hold, by its data URL where it has one.
    assert.deepEqual(
      found({ file: "/elsewhere/key.png", url: PICTURE, name: "Fuchs.jpeg" }),
      {
        name: "Fuchs.jpeg.png",
        text: Buffer.from("iVBORw0KGgo=", "base64").toString(),
      },
    );
    assert.deepEqual(
      found({ url: "data:image/jpeg;base64,/9j/", name: "Fuchs.jpeg" })?.name,
      "Fuchs.jpeg",
    );
    assert.deepEqual(found({ url: PDF_URL })?.name, "download.pdf");
    assert.equal(found({ file: "/elsewhere/key.png" }), null);
    assert.equal(found({ url: "data:text/html;base64,PGI+" }), null);
    assert.equal(found({ url: 3 }), null);
    assert.equal(found(null), null);
    // A file without an extension keeps its name.
    const plain = path.join(folder, "notes");
    writeFileSync(plain, "n");
    attached.add(plain);
    assert.equal(found({ file: plain })?.name, "notes.bin");
  });

  it("is saved where the user chooses, or not where they cancel or it is gone", async () => {
    const asked: unknown[] = [];
    let answer: { canceled: boolean; filePath?: string } = { canceled: true };
    const electron = {
      dialog: {
        showSaveDialog: async (settings: unknown) => {
          asked.push(settings);
          return answer;
        },
      },
    } as never;
    const why: string[][] = [];
    const failed = async (file: string, reason: string) => {
      why.push([file, reason]);
    };
    const target = path.join(folder, "saved.pdf");
    assert.equal(
      await downloadChatFile(electron, { file: guide }, attached.read, failed),
      "cancelled",
    );
    answer = { canceled: false, filePath: "" };
    assert.equal(
      await downloadChatFile(electron, { file: guide }, attached.read, failed),
      "cancelled",
    );
    answer = { canceled: false, filePath: target };
    assert.equal(
      await downloadChatFile(electron, { file: guide }, attached.read, failed),
      "saved",
    );
    assert.equal(readFileSync(target, "utf8"), "%PDF-1.7 guide");
    assert.deepEqual(asked[0], {
      defaultPath: "Box.pdf",
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    assert.equal(
      await downloadChatFile(
        electron,
        { file: "/elsewhere/a.pdf" },
        attached.read,
        failed,
      ),
      "gone",
    );
    assert.equal(asked.length, 3);
    assert.equal(existsSync(path.join(folder, "a.pdf")), false);
    // Where it can't be written, as over a file that another program has open, the
    // user hears why, and the call doesn't fail: here a folder has the name.
    answer = { canceled: false, filePath: folder };
    assert.equal(
      await downloadChatFile(electron, { file: guide }, attached.read, failed),
      "failed",
    );
    assert.equal(why.length, 1);
    assert.equal(why[0]?.[0], path.basename(folder));
    assert.ok((why[0]?.[1] ?? "").length > 0);
  });

  it("opens where it is a PDF of the chat", async () => {
    const opened: string[] = [];
    const electron = (answer: string) =>
      ({
        shell: {
          openPath: async (file: string) => {
            opened.push(file);
            return answer;
          },
        },
      }) as never;
    assert.equal(await openChatFile(electron(""), guide, attached.read), true);
    assert.equal(
      await openChatFile(electron("No program"), guide, attached.read),
      false,
    );
    assert.deepEqual(opened, [guide, guide]);
    assert.equal(
      await openChatFile(electron(""), picture, attached.read),
      false,
    );
    assert.equal(await openChatFile(electron(""), 3, attached.read), false);
    assert.equal(
      await openChatFile(electron(""), "/elsewhere/a.pdf", attached.read),
      false,
    );
    assert.equal(opened.length, 2);
  });
});

describe("a file that the chat offers to download", () => {
  const offered = {
    type: "download",
    file: "/chat/guide/Box.pdf",
    name: 'Box "Mia".pdf',
    size: 1_572_864,
  } as const;

  it("is a card with its name and size, to open where it is a PDF, and to download", () => {
    const html = chatEventHtml(offered, de) ?? "";
    assert.match(
      html,
      /^<li class="message download" data-size="1572864"><div class="download-card"><span class="download-kind" aria-hidden="true"><svg [^>]*width="20" height="20"[^>]*>[\s\S]*?<\/svg><\/span><div class="download-text"><b class="download-name">Box &quot;Mia&quot;\.pdf<\/b><small class="download-size">PDF · 1,5 MB<\/small><\/div><div class="download-actions"><button type="button" class="download-open" data-file="\/chat\/guide\/Box\.pdf">Öffnen<\/button><button type="button" class="primary download-save" data-file="\/chat\/guide\/Box\.pdf" data-name="Box &quot;Mia&quot;\.pdf"><svg [^>]*width="14" height="14"[^>]*>[\s\S]*?<\/svg>Herunterladen<\/button><\/div><\/div><\/li>$/,
    );
    const picture =
      chatEventHtml({ ...offered, name: "Fox.png", size: 2048 }) ?? "";
    assert.match(picture, /<small class="download-size">2 KB<\/small>/);
    assert.doesNotMatch(picture, /download-open/);
    assert.match(picture, />Download<\/button>/);
  });

  it("tells when it was made, as a date and a time where the user is, as the language writes it", () => {
    const made = new Date(2026, 11, 13, 9, 46).getTime();
    const html = chatEventHtml({ ...offered, made }, de) ?? "";
    assert.match(
      html,
      new RegExp(
        `^<li class="message download" data-size="1572864" data-made="${made}">`,
      ),
    );
    assert.match(
      html,
      /<small class="download-size">PDF · 1,5 MB · 13\.12\.2026, 09:46<\/small>/,
    );
    assert.equal(madeText(made, en), "13/12/2026, 09:46");
    assert.equal(
      madeText(new Date(2027, 0, 5, 18, 2).getTime(), de),
      "05.01.2027, 18:02",
    );
    assert.equal(
      fileLine({ name: "Plan.svg", size: 2048, made }, en),
      "2 KB · 13/12/2026, 09:46",
    );
    assert.equal(fileLine({ name: "Box.PDF", size: 2048 }, de), "PDF · 2 KB");
    // The chat of the project keeps it; a wrong time is left out, the file kept.
    assert.deepEqual(entryFrom({ ...offered, made }), { ...offered, made });
    for (const wrong of [-1, 1.5, "7", null]) {
      assert.deepEqual(entryFrom({ ...offered, made: wrong }), offered);
    }
  });

  it("takes the time of its file in a chat of before, where the file is there", () => {
    const folder = tempFolder("promptline-made-test-");
    const kept = path.join(folder, "Box.pdf");
    writeFileSync(kept, "%PDF");
    const when = new Date(2026, 11, 12, 18, 2, 30);
    utimesSync(kept, when, when);
    assert.equal(fileMade(kept), when.getTime());
    // A folder or a file that is gone has none.
    assert.equal(fileMade(folder), null);
    assert.equal(fileMade(path.join(folder, "gone.pdf")), null);
    const log = {
      session: "s",
      entries: [
        { type: "text", text: "Here it is." },
        { ...offered, file: kept },
        { ...offered, file: path.join(folder, "gone.pdf") },
        { ...offered, file: kept, made: 5 },
      ],
    } as const;
    assert.deepEqual(datedDownloads(log, fileMade), {
      session: "s",
      entries: [
        log.entries[0],
        { ...offered, file: kept, made: when.getTime() },
        log.entries[2],
        log.entries[3],
      ],
    });
  });

  it("tells its size in KB below a MB, else in MB with a tenth, as the language writes it", () => {
    assert.equal(fileSizeText(100, en), "1 KB");
    assert.equal(fileSizeText(200 * 1024, de), "200 KB");
    assert.equal(fileSizeText(1_006_633, en), "1.0 MB");
    assert.equal(fileSizeText(12_000_000, de), "11,4 MB");
  });

  it("stays in the chat of the project, and only as a file of the chat", () => {
    assert.deepEqual(entryFrom(offered), offered);
    for (const wrong of [
      { ...offered, file: 3 },
      { ...offered, file: "x".repeat(4097) },
      { ...offered, name: null },
      { ...offered, name: "x".repeat(201) },
      { ...offered, size: -1 },
      { ...offered, size: 1.5 },
      { ...offered, size: "1" },
    ]) {
      assert.equal(entryFrom(wrong), null, JSON.stringify(wrong).slice(0, 80));
    }
  });

  it("is a picture of the chat too, from its slideshow or once chosen", () => {
    assert.match(
      slideshowHtml([{ path: "/codex/a.png", thumb: PICTURE }], de),
      /data-pick="keep">Im Chat behalten<\/button><button type="button" class="slide-quiet slide-download" data-pick="download"><svg [^>]*>[\s\S]*?<\/svg>Herunterladen<\/button><\/div>/,
    );
    assert.match(
      chatEventHtml({ type: "picture", src: PICTURE }, de) ?? "",
      /<img src="data:image\/png;base64,iVBORw0KGgo=" alt="Das gewählte Bild"><button type="button" class="picture-download" aria-label="Herunterladen" title="Herunterladen"><svg /,
    );
  });
});
