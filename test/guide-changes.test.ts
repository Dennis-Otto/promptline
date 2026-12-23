// An assembly guide that stays right: every guide that is made can be read again, a step
// that moves lies in its chapter, a note of what to hold waits for a later step, and the
// user hears what the design has otherwise since the guide was made.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { outdatedText } from "../src/renderer/guide-editor.ts";
import {
  changedParts,
  changesText,
  chaptersOf,
  GUIDE_LIMITS,
  type GuideSource,
  type GuideStepSource,
  guideChanges,
  guideHtml,
  guideOverflow,
  guideParts,
  guidePlates,
  guideSourceFrom,
  heldSteps,
  holdGroups,
  holdNote,
  keptChapters,
  movedSteps,
  partsPicture,
} from "../src/shared/assembly-guide.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { textOf } from "../src/shared/i18n.ts";
import { solidParts } from "../src/shared/solid/parts.ts";

const en = textOf("en");
const de = textOf("de");

const PHOTO = `${"a".repeat(24)}.png`;
const OTHER = `${"b".repeat(24)}.png`;
const THIRD = `${"c".repeat(24)}.png`;

const rect = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  more: Record<string, unknown> = {},
) =>
  ({
    id,
    kind: "rect",
    name: `Part ${id}`,
    transform: [1, 0, 0, 1, x, y],
    style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
    process: null,
    width,
    height,
    cornerRadius: 0,
    ...more,
  }) as unknown as DrawObject;

/** A drawing whose objects are all cut, but the pictures, which are engraved. */
function drawing(
  objects: readonly DrawObject[],
  more: Record<string, unknown> = {},
): Document {
  const base = createDocument({ width: 300, height: 200 });
  const ids = (image: boolean) =>
    objects
      .filter((object) => (object.kind === "image") === image)
      .map((object) => object.id);
  return {
    ...base,
    layers: [
      {
        ...base.layers[0],
        id: "engrave",
        process: "engrave-raster",
        objects: ids(true),
      },
      { ...base.layers[0], id: "cut", process: "cut", objects: ids(false) },
    ],
    objects: Object.fromEntries(objects.map((object) => [object.id, object])),
    ...more,
  } as unknown as Document;
}

const step = (
  text: string,
  more: Partial<GuideStepSource> = {},
): GuideStepSource => ({ text, parts: [], pictures: [PHOTO], ...more });

/** A guide as it is kept, of the parts of a drawing. */
const source = (
  document: Document,
  steps: readonly GuideStepSource[] = [step("Glue.")],
): GuideSource => {
  const parts = guideParts(document);
  return {
    title: "Box",
    language: "en",
    tools: [],
    cover: null,
    design: null,
    parts,
    plates: guidePlates(document, parts),
    steps,
  };
};

describe("a guide that was made", () => {
  it("is read again where the agent gave fields empty, as fields that it hasn't", () => {
    const plain = source(drawing([rect("a", 10, 10, 50, 40)]));
    const { subtitle, intro, time, finish, steps } = guideSourceFrom({
      ...plain,
      subtitle: "",
      intro: "",
      time: "",
      finish: "",
      steps: [
        { ...step("Glue."), tip: "", warning: "", hold: "", chapter: "" },
      ],
    }) as GuideSource;
    assert.deepEqual(
      { subtitle, intro, time, finish },
      {
        subtitle: undefined,
        intro: undefined,
        time: undefined,
        finish: undefined,
      },
    );
    assert.deepEqual(steps, [step("Glue.")]);
  });

  it("is read again whatever the names of its parts are, cut where they are too long", () => {
    const long = `${"x".repeat(78)}🏠🏠`;
    const made = source(
      drawing([
        rect("a", 10, 10, 50, 40, { name: " " }),
        rect("b", 80, 10, 50, 40, { name: long }),
      ]),
    );
    const names = [`A`, `${"x".repeat(78)}…`];
    assert.deepEqual(
      made.parts.map((part) => part.name),
      names,
    );
    assert.deepEqual(guideSourceFrom(made)?.parts, made.parts);
    // One made before with such names is read as well.
    const before = {
      ...made,
      parts: made.parts.map((part, at) => ({
        ...part,
        name: ["", long][at],
      })),
    };
    assert.deepEqual(
      guideSourceFrom(before)?.parts.map((part) => part.name),
      names,
    );
  });

  it("isn't made of more than its file holds, and says why", () => {
    const letters = Array.from({ length: 27 }, (_, at) => `A${at}`);
    assert.deepEqual(
      guideOverflow(GUIDE_LIMITS.parts, [letters.slice(1), []], 58),
      [],
    );
    assert.deepEqual(guideOverflow(703, [[], letters, letters], 58), [
      "The guide has 703 parts, and the letters A to ZZ name 702: name the parts of the piece in parts, copies as one part.",
      "Step 2, 3 takes parts of more than 26 letters: put them on in several steps.",
      "A guide has at most 60 steps, and this one 61 with the 58 that turn a plate of two sides over: join steps that put on alike parts.",
    ]);
  });
});

describe("the pictures of a guide", () => {
  const photo = {
    ...rect("photo", 20, 20, 20, 20),
    kind: "image",
    src: "data:image/png;base64,AAAA",
  } as unknown as DrawObject;

  it("show a picture on a part once, over its material and under its lines", () => {
    const document = drawing([rect("a", 10, 10, 50, 40), photo]);
    const { svg } = partsPicture(document, ["a", "photo"]) as { svg: string };
    assert.deepEqual(
      [...svg.matchAll(/<(rect|image) [^>]*?(?:fill="([^"]*)"|href)/g)].map(
        ([, kind, fill]) => `${kind} ${fill}`,
      ),
      ["rect #ffffff", "image none", "rect none"],
    );
    // Engraved, it shows in the greys of the burn; printed, in its colours.
    assert.match(svg, /<g style="filter:grayscale\(1\)"><image /);
    const [engrave, cut] = document.layers;
    const printed = {
      ...document,
      layers: [{ ...engrave, process: "print-and-cut" }, cut],
    } as unknown as Document;
    assert.doesNotMatch(
      partsPicture(printed, ["a", "photo"])?.svg ?? "",
      /grayscale/,
    );
  });

  it("show a part with holding tabs whole on the map of the plates", () => {
    const tabs = { count: 4, width: 1 };
    const disc = {
      ...rect("disc", 60, 60, 0, 0, { tabs }),
      kind: "ellipse",
      radiusX: 40,
      radiusY: 40,
    } as unknown as DrawObject;
    const document = drawing([disc, rect("a", 120, 10, 50, 40, { tabs })]);
    // As its line with the gaps of its tabs, it encloses nothing.
    assert.deepEqual(
      solidParts(document).flatMap((part) =>
        part.elements.map((element) => element.slice(0, 5)),
      ),
      ["<elli", "<rect"],
    );
    const [plate] = guidePlates(document, guideParts(document));
    assert.match(
      plate?.svg ?? "",
      /<g id="plate-parts-1"[^>]*><ellipse [^>]*\/><rect /,
    );
  });

  it("keep the columns of the list of parts even beside a long name", () => {
    const html = guideHtml(
      { ...source(drawing([rect("a", 10, 10, 50, 40)])), cover: null },
      en,
    );
    assert.match(html, /\.parts \{[^}]*repeat\(3, minmax\(0, 1fr\)\)/);
    assert.match(html, /body \{[^}]*overflow-wrap: anywhere/);
  });
});

describe("a step that moves", () => {
  const steps = (...chapters: (string | undefined)[]) =>
    chapters.map((chapter, at) =>
      step(String(at + 1), chapter === undefined ? {} : { chapter }),
    );
  const said = (now: readonly GuideStepSource[]) =>
    now.map(({ text, chapter }) => `${text}${chapter ?? "-"}`).join(" ");

  it("comes into the chapter that it lies in then, and cuts none in two", () => {
    const three = steps("A", "A", "B", "B", "C");
    // Into the middle of another, at its end, and to the front.
    assert.equal(said(movedSteps(three, 0, 2)), "2A 3B 1B 4B 5C");
    assert.equal(said(movedSteps(three, 0, 4)), "2A 3B 4B 5C 1C");
    assert.equal(said(movedSteps(three, 3, 0)), "4A 1A 2A 3B 5C");
    // Within its own, and to its edge, it stays in it.
    assert.equal(said(movedSteps(three, 0, 1)), "2A 1A 3B 4B 5C");
    assert.equal(said(movedSteps(three, 3, 2)), "1A 2A 4B 3B 5C");
  });

  it("takes its chapter along where it is all of it, unless it comes into another", () => {
    const three = steps("A", "A", "B", "B", "C");
    assert.equal(said(movedSteps(three, 4, 2)), "1A 2A 5C 3B 4B");
    assert.equal(said(movedSteps(three, 4, 0)), "5C 1A 2A 3B 4B");
    assert.equal(said(movedSteps(three, 4, 3)), "1A 2A 3B 5B 4B");
    // Out of the chapters, and alone.
    assert.equal(
      said(movedSteps(steps("A", "A", undefined, undefined), 0, 2)),
      "2A 3- 1- 4-",
    );
    assert.equal(said(movedSteps(steps("A"), 0, 0)), "1A");
  });

  it("keeps the picture of a chapter that has another title now, and lets one go that is gone", () => {
    const before = [
      step("1", { chapter: "Wheels", pictures: [PHOTO] }),
      step("2", { chapter: "Lid", pictures: [OTHER] }),
      step("3", { chapter: "Paint", pictures: [THIRD] }),
    ];
    const chapters = ["Wheels", "Lid", "Paint"].map((title, at) => ({
      title,
      picture: `${at}`,
    }));
    const after = [
      step("1", { chapter: "Räder", pictures: [PHOTO] }),
      step("2", { chapter: "Lid", pictures: [OTHER] }),
      step("4", { pictures: [THIRD] }),
    ];
    assert.deepEqual(keptChapters(chapters, before, after), [
      { title: "Räder", picture: "0" },
      { title: "Lid", picture: "1" },
    ]);
    assert.deepEqual(chaptersOf(after).length, 2);
  });
});

describe("a note of what to hold", () => {
  const groups = [
    { letters: ["J"], pieces: 1, by: "K" },
    { letters: ["V", "W", "AX"], pieces: 5, by: "Y" },
  ];

  it("is read back from its words in either language, and from no others", () => {
    assert.deepEqual(holdGroups(holdNote(groups, en, "en"), en), groups);
    assert.deepEqual(holdGroups(holdNote(groups, de, "de"), de), groups);
    const two = [...groups].reverse();
    assert.deepEqual(holdGroups(holdNote(two, de, "de"), de), two);
    assert.deepEqual(holdGroups("Hold J with a clamp.", en), []);
    assert.deepEqual(holdGroups(holdNote(groups, de, "de"), en), []);
  });

  it("goes for a part that is on already or never comes, and speaks the language of the guide", () => {
    const hold = holdNote(groups, en, "en");
    const holding = step("1", { hold, counts: { J: 1 } });
    const k = step("2", { parts: ["K"], counts: { K: 1 } });
    // Y is named by a step without counts; K only as lying there where one counts others.
    const y = step("3", { parts: ["Y"] });
    const steps = [holding, k, y];
    assert.deepEqual(heldSteps(steps, "en"), steps);
    assert.equal(heldSteps(steps, "en")[0], holding);
    const notes = (now: readonly GuideStepSource[]) =>
      now.map((each) => each.hold);
    assert.deepEqual(notes(heldSteps([k, holding, y], "en")), [
      undefined,
      holdNote(groups.slice(1), en, "en"),
      undefined,
    ]);
    assert.deepEqual(notes(heldSteps([k, y, holding], "en")), [
      undefined,
      undefined,
      undefined,
    ]);
    const beside = step("2", { parts: ["K", "Y"], counts: { Y: 1 } });
    assert.deepEqual(notes(heldSteps([holding, beside], "en")), [
      holdNote(groups.slice(1), en, "en"),
      undefined,
    ]);
    assert.equal(
      heldSteps(steps, "en", "de")[0]?.hold,
      holdNote(groups, de, "de"),
    );
    const own = step("1", { hold: "Hold it well." });
    assert.deepEqual(heldSteps([own, k], "en", "de"), [own, k]);
  });
});

describe("a guide whose design changed", () => {
  const a = rect("a", 10, 10, 50, 40);
  const b = rect("b", 80, 10, 30, 20);
  const c = rect("c", 150, 10, 30, 20);
  const hole = (width: number) => rect("hole", 20, 20, width, 4);
  const before = drawing([a, b, c, hole(4)]);
  const guide = source(before);
  const told = (
    document: Document,
    of: Pick<GuideSource, "parts" | "plates" | "steps"> = guide,
  ) =>
    guideChanges(document, of).map(
      ({ letter, name, change }) => `${letter ?? name} ${change}`,
    );

  it("is as it was while the design is, also read again from its file", () => {
    assert.deepEqual(told(before), []);
    const kept = guideSourceFrom(JSON.parse(JSON.stringify(guide)));
    assert.deepEqual(told(before, kept as GuideSource), []);
    // One made before its parts knew their objects tells nothing.
    const old = guide.parts.map(({ objects: _, ...part }) => part);
    assert.deepEqual(told(drawing([a]), { ...guide, parts: old }), []);
  });

  it("names the parts that are gone, of another size or shape, or elsewhere on their plate", () => {
    assert.deepEqual(told(drawing([a, hole(4), c])), ["B gone"]);
    assert.deepEqual(
      told(
        drawing([
          a,
          hole(9),
          rect("b", 80, 10, 31, 20),
          rect("c", 150, 30, 30, 20),
        ]),
      ),
      ["A shape", "B size", "C moved"],
    );
    // One that draws nothing any more is gone, and the parts after it keep their letters.
    const empty = { ...b, kind: "path", d: "" } as unknown as DrawObject;
    assert.deepEqual(told(drawing([a, hole(4), empty, c])), ["B gone"]);
    // One that no layer cuts out any more has no material of its own.
    const scored = drawing([a, hole(4), b, c]);
    const [engrave, cut] = scored.layers;
    assert.deepEqual(
      told({
        ...scored,
        layers: [engrave, { ...cut, process: "score" }],
      } as unknown as Document),
      ["A shape", "B shape", "C shape"],
    );
    // A picture that says no place, as of a guide changed by hand, lies elsewhere.
    const placeless = guide.parts.map((part) => ({
      ...part,
      picture: "<svg></svg>",
    }));
    assert.deepEqual(told(before, { ...guide, parts: placeless }), [
      "A moved",
      "B moved",
      "C moved",
    ]);
    // A guide of a file without the map or the material of a part tells what it can.
    const plain = {
      ...guide,
      plates: undefined,
      parts: guide.parts.map(({ area: _, ...part }) => part),
    };
    assert.deepEqual(
      told(drawing([a, hole(9), b, rect("c", 150, 30, 30, 20)]), plain),
      [],
    );
  });

  it("doesn't take a plate that lies elsewhere on the canvas for parts that moved", () => {
    // The first plate as it lay further right, with its part.
    const right = (svg: string) =>
      svg.replace(
        /viewBox="(\S+)/,
        (_, x: string) => `viewBox="${Number(x) + 320}`,
      );
    const elsewhere = {
      ...guide,
      parts: guide.parts.map((part) => ({
        ...part,
        picture: right(part.picture),
      })),
      plates: guide.plates?.map((plate) => ({
        ...plate,
        svg: right(plate.svg),
      })),
    };
    assert.deepEqual(told(before, elsewhere), []);
    assert.deepEqual(told(before, { ...elsewhere, plates: guide.plates }), [
      "A moved",
      "B moved",
      "C moved",
    ]);
  });

  it("names the parts that came to the piece where its views put on every part", () => {
    const place = { at: [0, 0, 0], facing: "up", turn: 0 };
    const more = drawing([a, hole(4), b, c, rect("d", 200, 10, 30, 20)], {
      assembly: { parts: { a: place, d: place, gone: place } },
    });
    const viewed = { ...guide, steps: [step("1", { counts: { A: 1 } })] };
    assert.deepEqual(told(more, viewed), ["Part d new"]);
    assert.deepEqual(told(more), []);
    assert.deepEqual(
      told({ ...more, assembly: undefined } as unknown as Document, viewed),
      [],
    );
  });

  it("tells the agent and the user, a dozen parts by their names", () => {
    assert.equal(changesText([]), undefined);
    assert.equal(outdatedText([], en), null);
    const all = guideChanges(
      drawing([a, hole(9), rect("b", 80, 10, 31, 20)]),
      guide,
    );
    // The editor calls a part of the guide by its letter, a new one has only its name.
    assert.deepEqual(
      changedParts([...all, { name: "Peg", change: "new" }]).slice(-2),
      [all.at(-1)?.letter, "Peg"],
    );
    assert.equal(
      changesText([...all, { name: "Peg", change: "new" }]),
      "The design changed since this guide was made: Part a A has another shape, Part b B has another size, Part c C is gone, Peg is new and has no letter. The list of its parts, its map of the plates and its pictures still show it as it was: tell the user, and make it anew with make_assembly_guide where they build the design of now.",
    );
    const many = Array.from({ length: 14 }, (_, at) => ({
      letter: String.fromCharCode(65 + at),
      name: "Peg",
      change: "moved" as const,
    }));
    assert.match(
      changesText(many) ?? "",
      /Peg L lies elsewhere on the plates and 2 more\. The list/,
    );
    assert.match(
      outdatedText(["A", "Peg"], en) ?? "",
      /^The design changed since this guide was made \(parts A, Peg\): /,
    );
    assert.match(
      outdatedText(
        many.map((change) => change.letter),
        de,
      ) ?? "",
      /\(Teile A, B, C, D, E, F, G, H, I, J, K, L, …\)/,
    );
  });
});
