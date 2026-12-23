// An assembly guide kept beside its PDF, which the phone shows step by step and which
// the window and the chat edit: what it is made of, its pictures by their names, the
// editor of the window, and the guide on the phone.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { ChatPictures } from "../src/main/chat-pictures.ts";
import {
  chatGuidePictures,
  type GuideDraft,
  type GuidePictureRef,
  guideDraftFrom,
  guidePictureFile,
  savedGuide,
  stillOf,
} from "../src/main/guide-edit.ts";
import {
  GUIDE_PICTURES,
  GUIDE_SOURCE,
  type GuideElectron,
  guidePage,
  guidePictureName,
  guidePictureUrl,
  keptGuide,
  type ReadGuide,
  readKeptGuide,
} from "../src/main/guide-pdf.ts";
import { chatGuideFile } from "../src/main/phone/server.ts";
import {
  changedGuide,
  coverHtml,
  designUrl,
  draftOf,
  editorOf,
  editorRefusals,
  editRefusalText,
  movedStep,
  ordered,
  picked,
  pickerHtml,
  pictureKey,
  pictureUrlOf,
  stepDropPlace,
  stepsHtml,
  typed,
  unpictured,
  withNewStep,
  withoutStep,
} from "../src/renderer/guide-editor.ts";
import { chatEventHtml } from "../src/renderer/page.ts";
import {
  needHtml,
  progressFrom,
  progressHtml,
  progressKey,
  stepHtml,
  steppedTo,
  thumbsHtml,
  tickedHere,
} from "../src/renderer/phone/guide.ts";
import { downloadCardHtml } from "../src/renderer/phone/view.ts";
import { swipeDirection } from "../src/renderer/phone/zoom.ts";
import {
  chaptersOf,
  editedSteps,
  editRefusals,
  GUIDE_LIMITS,
  type GuideSource,
  type GuideStepSource,
  guideOf,
  guidePictureNames,
  guideRefusals,
  guideSourceFrom,
  isGuidePicture,
} from "../src/shared/assembly-guide.ts";
import { type ChatLog, entryFrom } from "../src/shared/chat-log.ts";
import { textOf } from "../src/shared/i18n.ts";
import {
  guideAddress,
  guidePartAddress,
  guidePictureAddress,
  linkKey,
  phoneGuide,
  phoneMedia,
} from "../src/shared/phone.ts";
import { tempFolder } from "./temp.ts";

const en = textOf("en");
const de = textOf("de");

/** A PNG of 60 × 40 as far as a guide reads it, with `more` bytes to tell it from others. */
function png(more = ""): Uint8Array {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  new DataView(bytes.buffer).setUint32(16, 60);
  new DataView(bytes.buffer).setUint32(20, 40);
  return new Uint8Array(Buffer.concat([bytes, Buffer.from(more)]));
}

const ONE = `${"a".repeat(24)}.png`;
const TWO = `${"b".repeat(24)}.jpg`;
const THREE = `${"c".repeat(24)}.png`;
const FOUR = `${"d".repeat(24)}.png`;

const OUTLINE = '<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>';

/** A guide as Promptline keeps it, with two parts and three steps. */
const SOURCE: GuideSource = {
  title: "Box",
  subtitle: "For pens",
  intro: "A box.",
  language: "de",
  time: "30 min",
  difficulty: "easy",
  tools: ["Leim"],
  cover: ONE,
  design: "<svg></svg>",
  parts: [
    {
      letter: "A",
      name: "Base",
      count: 1,
      picture: OUTLINE,
      width: 120,
      height: 80,
    },
    {
      letter: "B",
      name: "Peg <small>",
      count: 4,
      picture: OUTLINE,
      width: 5.25,
      height: 8,
    },
  ],
  steps: [
    { text: "Leg A hin.", parts: ["A"], pictures: [ONE], tip: "Gerade." },
    {
      text: "Steck B ein.\nFest.\n\nDann warte.",
      parts: ["B", "Q"],
      pictures: [TWO, THREE],
      warning: "Nicht <zu> fest.",
    },
    { text: "Fertig.", parts: [], pictures: [FOUR, THREE] },
  ],
  finish: "Viel Spaß.",
};

describe("a guide kept beside its PDF", () => {
  it("names its pictures by what they show, 24 hex digits and their kind", () => {
    assert.equal(isGuidePicture(ONE), true);
    assert.equal(isGuidePicture(TWO), true);
    for (const wrong of [
      `${"a".repeat(23)}.png`,
      `${"A".repeat(24)}.png`,
      `${"a".repeat(24)}.gif`,
      `../${ONE}`,
      3,
      null,
    ]) {
      assert.equal(isGuidePicture(wrong), false, String(wrong));
    }
  });

  it("is read back as it was kept, and only as a guide", () => {
    const kept = JSON.parse(JSON.stringify(SOURCE));
    assert.deepEqual(guideSourceFrom(kept), SOURCE);
    // The least that a guide has.
    const least = {
      title: "Peg",
      language: "en",
      tools: [],
      cover: null,
      design: null,
      parts: [],
      steps: [{ text: "Sand it.", parts: [], pictures: [] }],
    };
    assert.deepEqual(guideSourceFrom(least), least);
    // A guide of parts that carry their letters says so.
    assert.deepEqual(guideSourceFrom({ ...kept, lettered: true }), {
      ...SOURCE,
      lettered: true,
    });
    const step = SOURCE.steps[0];
    const part = SOURCE.parts[0];
    for (const wrong of [
      null,
      "guide",
      { ...SOURCE, title: "" },
      { ...SOURCE, title: "x".repeat(GUIDE_LIMITS.title + 1) },
      { ...SOURCE, language: "fr" },
      { ...SOURCE, subtitle: 3 },
      { ...SOURCE, time: "x".repeat(41) },
      { ...SOURCE, finish: null },
      { ...SOURCE, difficulty: "tough" },
      { ...SOURCE, lettered: "yes" },
      { ...SOURCE, cover: "photo.png" },
      { ...SOURCE, design: 3 },
      { ...SOURCE, tools: "Leim" },
      { ...SOURCE, tools: [""] },
      { ...SOURCE, tools: Array(GUIDE_LIMITS.tools + 1).fill("Leim") },
      { ...SOURCE, parts: [{ ...part, letter: "ABC" }] },
      { ...SOURCE, parts: [{ ...part, name: 3 }] },
      { ...SOURCE, parts: [{ ...part, count: 0 }] },
      { ...SOURCE, parts: [{ ...part, count: 1.5 }] },
      { ...SOURCE, parts: [{ ...part, picture: null }] },
      { ...SOURCE, parts: [{ ...part, width: "1" }] },
      { ...SOURCE, parts: [{ ...part, height: Number.NaN }] },
      { ...SOURCE, parts: [null] },
      { ...SOURCE, steps: [] },
      { ...SOURCE, steps: [null] },
      { ...SOURCE, steps: [{ ...step, text: "" }] },
      { ...SOURCE, steps: [{ ...step, parts: ["ABC"] }] },
      { ...SOURCE, steps: [{ ...step, parts: "A" }] },
      { ...SOURCE, steps: [{ ...step, pictures: ["/chat/a.png"] }] },
      { ...SOURCE, steps: [{ ...step, pictures: Array(5).fill(ONE) }] },
      { ...SOURCE, steps: [{ ...step, warning: 3 }] },
    ]) {
      assert.equal(guideSourceFrom(wrong), null, JSON.stringify(wrong));
    }
  });

  it("takes chapters through changes of its steps: in the middle, at the front, moved, begun and taken away", () => {
    const step = (text: string, chapter?: string): GuideStepSource => ({
      text,
      parts: [],
      pictures: [ONE],
      ...(chapter === undefined ? {} : { chapter }),
    });
    const steps = [step("a", "Frame"), step("b", "Frame"), step("c", "Lid")];
    const said = (now: readonly GuideStepSource[]) =>
      now.map(({ text, chapter }) => `${text}:${chapter ?? "-"}`).join(" ");
    const add = (after: number, chapter?: string) =>
      said(
        editedSteps(steps, [
          { op: "add", after, text: "n", pictures: [ONE], chapter },
        ]),
      );
    // A new step lies in the chapter of the one before it, or of the first.
    assert.equal(add(1), "a:Frame n:Frame b:Frame c:Lid");
    assert.equal(add(0), "n:Frame a:Frame b:Frame c:Lid");
    assert.equal(add(3, "Paint"), "a:Frame b:Frame c:Lid n:Paint");
    const change = (step: number, chapter: string) =>
      said(editedSteps(steps, [{ op: "change", step, chapter }]));
    // A chapter begun takes the steps after it that were in the same one.
    assert.equal(change(1, "Body"), "a:Body b:Body c:Lid");
    assert.equal(change(2, "Floor"), "a:Frame b:Floor c:Lid");
    assert.equal(change(3, ""), "a:Frame b:Frame c:-");
    assert.equal(
      said(editedSteps(steps, [{ op: "change", step: 1, text: "x" }])),
      "x:Frame b:Frame c:Lid",
    );
    assert.deepEqual(chaptersOf([...steps, step("d"), step("e", "Lid")]), [
      { title: "Frame", from: 0, to: 1 },
      { title: "Lid", from: 2, to: 2 },
      { title: "Lid", from: 4, to: 4 },
    ]);
  });

  it("keeps what each step counts and holds, the objects of its parts and its plates", () => {
    const full: GuideSource = {
      ...SOURCE,
      piece: TWO,
      parts: SOURCE.parts.map((part, at) => ({
        ...part,
        objects: [`o${at}`],
        plates: [1, 2],
        sheets: [3, 5],
      })),
      plates: [{ number: 2, name: "", svg: "<svg></svg>" }],
      chapters: [{ title: "Frame", picture: TWO }],
      steps: [
        {
          ...(SOURCE.steps[0] as GuideStepSource),
          chapter: "Frame",
          counts: { A: 1 },
        },
        {
          ...(SOURCE.steps[1] as GuideStepSource),
          counts: { B: GUIDE_LIMITS.count },
          hold: "Halte B.",
        },
        SOURCE.steps[2] as GuideStepSource,
      ],
    };
    const kept = JSON.parse(JSON.stringify(full));
    assert.deepEqual(guideSourceFrom(kept), full);
    const guide = guideOf(full, (name) => name);
    assert.deepEqual(guide.plates, full.plates);
    assert.deepEqual(guideOf(full, (name) => `u:${name}`).chapters, [
      { title: "Frame", picture: `u:${TWO}` },
    ]);
    assert.equal(guide.steps[0]?.chapter, "Frame");
    // Its own picture on the cover, else the finished piece in 3D.
    assert.deepEqual(guide.cover, { url: ONE });
    assert.deepEqual(guideOf({ ...full, cover: null }, (name) => name).cover, {
      url: TWO,
    });
    assert.deepEqual(guidePictureNames(full), [ONE, TWO, THREE, FOUR]);
    assert.deepEqual(phoneGuide(full).parts[0]?.plates, [1, 2]);
    assert.deepEqual(phoneGuide(full).parts[0]?.sheets, [3, 5]);
    assert.deepEqual(
      guide.steps.map(({ counts, hold }) => ({ counts, hold })),
      [
        { counts: { A: 1 }, hold: undefined },
        { counts: { B: GUIDE_LIMITS.count }, hold: "Halte B." },
        { counts: undefined, hold: undefined },
      ],
    );
    const part = full.parts[0];
    const step = full.steps[1];
    const plate = full.plates?.[0];
    for (const wrong of [
      { ...full, parts: [{ ...part, objects: "o0" }] },
      { ...full, parts: [{ ...part, objects: [3] }] },
      {
        ...full,
        parts: [
          { ...part, objects: Array(GUIDE_LIMITS.objects + 1).fill("o") },
        ],
      },
      { ...full, parts: [{ ...part, plates: 1 }] },
      { ...full, parts: [{ ...part, plates: [0] }] },
      { ...full, parts: [{ ...part, plates: ["1"] }] },
      { ...full, parts: [{ ...part, sheets: 3 }] },
      { ...full, parts: [{ ...part, sheets: ["3"] }] },
      { ...full, piece: "piece.png" },
      { ...full, chapters: "Frame" },
      { ...full, chapters: [null] },
      { ...full, chapters: [{ title: "", picture: TWO }] },
      { ...full, chapters: [{ title: "Frame", picture: "a.png" }] },
      { ...full, steps: [{ ...step, chapter: "x".repeat(61) }] },
      { ...full, plates: {} },
      { ...full, plates: [null] },
      { ...full, plates: [{ ...plate, number: 0 }] },
      { ...full, plates: [{ ...plate, number: 1.5 }] },
      { ...full, plates: [{ ...plate, name: 3 }] },
      { ...full, plates: [{ ...plate, svg: null }] },
      { ...full, steps: [{ ...step, counts: [1] }] },
      { ...full, steps: [{ ...step, counts: null }] },
      { ...full, steps: [{ ...step, counts: "B" }] },
      { ...full, steps: [{ ...step, counts: { A: 1 } }] },
      { ...full, steps: [{ ...step, counts: { B: 0 } }] },
      { ...full, steps: [{ ...step, counts: { B: 1.5 } }] },
      { ...full, steps: [{ ...step, counts: { B: GUIDE_LIMITS.count + 1 } }] },
      {
        ...full,
        steps: [{ ...step, hold: "x".repeat(GUIDE_LIMITS.hold + 1) }],
      },
    ]) {
      assert.equal(guideSourceFrom(wrong), null, JSON.stringify(wrong));
    }
  });

  it("is a guide to show, its pictures by the address of their names, the cover the design without one", () => {
    const url = (name: string) => `u:${name}`;
    const guide = guideOf(SOURCE, url);
    assert.deepEqual(guide.cover, { url: `u:${ONE}` });
    assert.deepEqual(guide.steps[1]?.pictures, [`u:${TWO}`, `u:${THREE}`]);
    assert.equal(guide.steps[1]?.warning, "Nicht <zu> fest.");
    assert.equal(guide.finish, "Viel Spaß.");
    assert.deepEqual(guideOf({ ...SOURCE, cover: null }, url).cover, {
      svg: "<svg></svg>",
    });
    assert.equal(
      guideOf({ ...SOURCE, cover: null, design: null }, url).cover,
      null,
    );
    assert.equal(guide.lettered, undefined);
    assert.equal(guideOf({ ...SOURCE, lettered: true }, url).lettered, true);
  });

  it("names a picture by its bytes, and shows it as a data URL of its kind", () => {
    const name = guidePictureName(png(), "png");
    assert.match(name, /^[0-9a-f]{24}\.png$/);
    assert.equal(guidePictureName(png(), "png"), name);
    assert.notEqual(guidePictureName(png("x"), "png"), name);
    assert.match(guidePictureName(png(), "jpeg"), /^[0-9a-f]{24}\.jpg$/);
    assert.equal(
      guidePictureUrl(name, new Uint8Array([1, 2])),
      "data:image/png;base64,AQI=",
    );
    assert.equal(
      guidePictureUrl(TWO, new Uint8Array([1, 2])),
      "data:image/jpeg;base64,AQI=",
    );
  });

  it("is a page in its language, each picture in it; one that is missing empty", () => {
    const html = guidePage({
      source: SOURCE,
      pictures: new Map([[ONE, new Uint8Array([1, 2])]]),
    });
    assert.match(html, /<div class="progress">Schritt 1 von /);
    assert.match(html, /<img src="data:image\/png;base64,AQI=" alt="">/);
    assert.match(html, /<img src="data:image\/jpeg;base64," alt="">/);
  });

  /** Electron as far as printing needs it. */
  const electron = {
    BrowserWindow: class {
      async loadFile() {}
      webContents = { printToPDF: async () => Buffer.from("%PDF") };
      destroy() {}
    },
  } as unknown as GuideElectron;

  it("keeps what it is made of and its pictures beside the PDF, which read back by the files of the chat", async () => {
    const folder = tempFolder("promptline-kept-test-");
    const pictures = new Map([
      [ONE, png("1")],
      [TWO, new Uint8Array([0xff, 0xd8, 2])],
      [THREE, png("3")],
    ]);
    const made = await keptGuide(electron, "<p>Box</p>", "Box.pdf", folder, {
      source: SOURCE,
      pictures,
    });
    const own = path.dirname(made.file);
    assert.deepEqual(made.files, [
      path.join(own, GUIDE_SOURCE),
      path.join(own, GUIDE_PICTURES, ONE),
      path.join(own, GUIDE_PICTURES, TWO),
      path.join(own, GUIDE_PICTURES, THREE),
    ]);
    assert.deepEqual(readdirSync(own).sort(), [
      "Box.pdf",
      GUIDE_SOURCE,
      GUIDE_PICTURES,
    ]);
    assert.deepEqual(
      JSON.parse(readFileSync(path.join(own, GUIDE_SOURCE), "utf8")),
      SOURCE,
    );
    // Read only as the chat may read its files.
    const allowed = new Set(made.files);
    const read = (file: string) => {
      if (!allowed.has(file)) {
        throw new Error("Not a file of the chat.");
      }
      return new Uint8Array(readFileSync(file));
    };
    const again = readKeptGuide(made.file, read);
    assert.deepEqual(again?.source, SOURCE);
    assert.deepEqual(again?.picture(ONE), png("1"));
    // A name that the guide doesn't use, or a file that went, is none.
    assert.equal(again?.picture("guide.json"), null);
    assert.equal(again?.picture(`${"e".repeat(24)}.png`), null);
    allowed.delete(path.join(own, GUIDE_PICTURES, THREE));
    assert.equal(again?.picture(THREE), null);
    // Without what it is made of, or with a wrong one, it is no guide to read.
    allowed.delete(path.join(own, GUIDE_SOURCE));
    assert.equal(readKeptGuide(made.file, read), null);
    const wrong = path.join(folder, "wrong");
    writeFileSync(path.join(folder, GUIDE_SOURCE), '{"title":3}');
    assert.equal(
      readKeptGuide(
        path.join(folder, "Box.pdf"),
        (file) => new Uint8Array(readFileSync(file)),
      ),
      null,
    );
    assert.equal(existsSync(wrong), false);
    // A guide without its source keeps the PDF alone.
    const plain = await keptGuide(electron, "<p>Box</p>", "Box.pdf", folder);
    assert.deepEqual(plain.files, []);
    assert.deepEqual(readdirSync(path.dirname(plain.file)), ["Box.pdf"]);
  });

  it("is refused for letters it hasn't, steps without a picture and steps with only borrowed ones, in that order", () => {
    assert.deepEqual(
      guideRefusals(
        [
          { parts: ["A", "Q"], pictures: [ONE, ONE] },
          { parts: ["Q", "R"], pictures: [] },
          { parts: [], pictures: [ONE, TWO] },
          { parts: [], pictures: [TWO] },
        ],
        ["A"],
      ),
      [
        { kind: "letters", letters: ["Q", "R"], known: ["A"] },
        { kind: "bare", steps: [2] },
        { kind: "borrowed", steps: [1, 3, 4] },
      ],
    );
    assert.deepEqual(
      guideRefusals([{ parts: ["A"], pictures: [ONE] }], ["A"]),
      [],
    );
    assert.deepEqual(
      editRefusals(
        " ",
        [
          { text: "Go.", parts: [], pictures: [ONE] },
          { text: " \n", parts: [], pictures: [] },
        ],
        [],
      ),
      [
        { kind: "title" },
        { kind: "text", steps: [2] },
        { kind: "bare", steps: [2] },
      ],
    );
    assert.deepEqual(
      editRefusals("Box", [{ text: "Go.", parts: [], pictures: [ONE] }], []),
      [],
    );
  });
});

describe("the changes of the steps of a guide", () => {
  const steps = SOURCE.steps;

  it("change a step's words, parts, pictures, tip and caution; an empty note goes", () => {
    const changed = editedSteps(steps, [
      {
        op: "change",
        step: 2,
        text: "Steck B fest ein.",
        parts: ["B"],
        pictures: [THREE],
        tip: "Mit Gefühl.",
        warning: "",
      },
      { op: "change", step: 1, tip: "" },
      { op: "change", step: 3 },
    ]);
    assert.deepEqual(changed, [
      { text: "Leg A hin.", parts: ["A"], pictures: [ONE] },
      {
        text: "Steck B fest ein.",
        parts: ["B"],
        pictures: [THREE],
        tip: "Mit Gefühl.",
      },
      steps[2],
    ]);
  });

  it("move, add and remove steps, each as the guide stands when it comes", () => {
    const names = (list: readonly { text: string }[]) =>
      list.map((step) => step.text.slice(0, 4));
    assert.deepEqual(
      names(editedSteps(steps, [{ op: "move", step: 1, to: 3 }])),
      ["Stec", "Fert", "Leg "],
    );
    assert.deepEqual(
      names(editedSteps(steps, [{ op: "move", step: 3, to: 1 }])),
      ["Fert", "Leg ", "Stec"],
    );
    const added = editedSteps(steps, [
      { op: "add", after: 0, text: "Erst.", pictures: [TWO], warning: "Heiß." },
      { op: "add", after: 4, text: "Zuletzt.", parts: ["A"] },
      { op: "remove", step: 2 },
    ]);
    assert.deepEqual(names(added), ["Erst", "Stec", "Fert", "Zule"]);
    assert.deepEqual(added[0], {
      text: "Erst.",
      parts: [],
      pictures: [TWO],
      warning: "Heiß.",
    });
    assert.deepEqual(added[3], {
      text: "Zuletzt.",
      parts: ["A"],
      pictures: [],
    });
  });

  it("refuse a step that isn't there, a new step without words and a step left without them", () => {
    const refused = (
      edits: Parameters<typeof editedSteps>[1],
      message: RegExp,
    ) =>
      assert.throws(() => editedSteps(steps, edits), {
        name: "DocumentError",
        message,
      });
    refused(
      [{ op: "change", step: 4, text: "x" }],
      /^Change 1 \(change\) needs step from 1 to 3, the steps of the guide at that point; it got 4\.$/,
    );
    refused(
      [{ op: "remove", step: 1 }, { op: "remove" }],
      /^Change 2 \(remove\) needs step from 1 to 2, .* it got none\.$/,
    );
    refused(
      [{ op: "move", step: 1, to: 0 }],
      /^Change 1 \(move\) needs to from 1 to 3, .* it got 0\.$/,
    );
    refused(
      [{ op: "move", step: 1.5, to: 1 }],
      /needs step from 1 to 3, .* it got 1\.5\.$/,
    );
    refused(
      [{ op: "add", after: -1, text: "x" }],
      /^Change 1 \(add\) needs after from 0 to 3, .* it got -1\.$/,
    );
    refused(
      [{ op: "add", after: 1 }],
      /^Change 1 \(add\) needs the text of the new step\.$/,
    );
    refused(
      [{ op: "change", step: 2, text: "" }],
      /^Change 1 \(change\) can't leave step 2 without words\.$/,
    );
  });
});

describe("a guide edited in the window, as the main process takes it", () => {
  it("takes the still of an animation for it, else the picture itself", () => {
    assert.equal(
      stillOf(path.join("v", "view.gif")),
      path.join("v", "still.jpg"),
    );
    assert.equal(
      stillOf(path.join("v", "VIEW.GIF")),
      path.join("v", "still.jpg"),
    );
    assert.equal(stillOf("/chat/a.png"), "/chat/a.png");
  });

  it("offers the pictures of the chat, the newest first and each once, while it can show them", () => {
    const log: ChatLog = {
      session: "s",
      entries: [
        {
          type: "pictures",
          pictures: [
            {
              path: "/p/fox.png",
              key: "k1",
              thumb: "data:image/png;base64,AA==",
            },
            { path: "/p/owl.png", key: "k2" },
          ],
        },
        {
          type: "user",
          prompt: "Like this",
          chips: [
            {
              name: "photo.jpg",
              key: "sent",
              thumb: "data:image/png;base64,BB==",
            },
            { name: "gone.jpg", key: "gone" },
            { name: "plan.pdf" },
          ],
        },
        { type: "text", text: "Here." },
        {
          type: "views",
          title: "Box",
          pictures: [
            { path: path.join("/v", "view.gif"), key: "k3" },
            { path: "/p/fox.png", key: "k1" },
            { path: "/p/broken.png", key: "k4" },
          ],
        },
      ],
    };
    const smalls: string[] = [];
    const offered = chatGuidePictures(
      log,
      (key) => (key === "sent" ? "/sent/photo.jpg" : undefined),
      (file) => {
        smalls.push(file);
        return file.includes("broken") ? null : `small:${file}`;
      },
    );
    assert.deepEqual(offered, [
      {
        file: path.join("/v", "still.jpg"),
        url: `small:${path.join("/v", "still.jpg")}`,
      },
      { file: "/p/fox.png", url: "small:/p/fox.png" },
      { file: "/sent/photo.jpg", url: "data:image/png;base64,BB==" },
      { file: "/p/owl.png", url: "small:/p/owl.png" },
    ]);
    assert.deepEqual(smalls, [
      path.join("/v", "still.jpg"),
      "/p/fox.png",
      "/p/broken.png",
      "/p/owl.png",
    ]);
    // An animation that the user sent has no still, so a guide can't take it.
    const chips = [
      { name: "Cat.gif", key: "sent", thumb: "data:image/png;base64,CC==" },
    ];
    assert.deepEqual(
      chatGuidePictures(
        { entries: [{ type: "user", prompt: "This one", chips }] } as never,
        () => "/sent/Cat.gif",
        (file) =>
          guidePictureFile(file, () => {
            throw new Error("ENOENT");
          }) && "small",
      ),
      [],
    );
  });

  const draft: GuideDraft = {
    from: "/chat/guide/Box.pdf",
    title: " Box 2 ",
    cover: { file: "/chat/cover.png" },
    steps: [
      {
        text: " Leg A hin. ",
        parts: ["A"],
        pictures: [{ name: ONE }],
        tip: " Gerade. ",
        warning: " ",
      },
      {
        text: "Steck B ein.",
        parts: ["B"],
        pictures: [{ file: "/chat/step.png" }, { name: TWO }],
        tip: "",
        warning: "Fest.",
      },
    ],
  };

  it("reads what the editor sends, and nothing else", () => {
    assert.deepEqual(guideDraftFrom(JSON.parse(JSON.stringify(draft))), draft);
    assert.deepEqual(guideDraftFrom({ ...draft, cover: null })?.cover, null);
    const step = draft.steps[0];
    for (const wrong of [
      null,
      { ...draft, from: 3 },
      { ...draft, title: 3 },
      { ...draft, title: "x".repeat(GUIDE_LIMITS.title + 1) },
      { ...draft, cover: { name: "a.png" } },
      { ...draft, cover: { file: "x".repeat(4097) } },
      { ...draft, steps: [] },
      { ...draft, steps: Array(GUIDE_LIMITS.steps + 1).fill(step) },
      { ...draft, steps: "steps" },
      { ...draft, steps: [null] },
      { ...draft, steps: [{ ...step, text: 3 }] },
      { ...draft, steps: [{ ...step, tip: null }] },
      { ...draft, steps: [{ ...step, warning: "x".repeat(501) }] },
      { ...draft, steps: [{ ...step, parts: [3] }] },
      { ...draft, steps: [{ ...step, parts: "A" }] },
      { ...draft, steps: [{ ...step, parts: Array(27).fill("A") }] },
      { ...draft, steps: [{ ...step, pictures: [{ path: "/a.png" }] }] },
      {
        ...draft,
        steps: [{ ...step, pictures: Array(5).fill({ name: ONE }) }],
      },
      { ...draft, steps: [{ ...step, pictures: {} }] },
    ]) {
      assert.equal(
        guideDraftFrom(wrong),
        null,
        JSON.stringify(wrong)?.slice(0, 120),
      );
    }
  });

  it("keeps what each step counts and holds, from the guide through the editor to the guide saved", () => {
    const counted: GuideSource = {
      ...SOURCE,
      steps: [
        {
          ...(SOURCE.steps[0] as GuideStepSource),
          chapter: "Frame",
          counts: { A: 1 },
          hold: "Halte A.",
        },
        // Of the pictures that the guide it came from has.
        { text: "Steck B ein.", parts: ["B"], pictures: [TWO] },
      ],
    };
    const editor = editorOf("/chat/guide/Box.pdf", counted);
    assert.deepEqual(
      editor.steps.map(({ counts, hold }) => ({ counts, hold })),
      [
        { counts: { A: 1 }, hold: "Halte A." },
        { counts: undefined, hold: undefined },
      ],
    );
    const sent = draftOf(editor);
    assert.deepEqual(sent.steps[0]?.counts, { A: 1 });
    assert.equal(sent.steps[0]?.hold, "Halte A.");
    assert.deepEqual(guideDraftFrom(JSON.parse(JSON.stringify(sent))), sent);
    const saved = savedGuide({ ...from, source: counted }, sent, chat);
    assert.ok("kept" in saved);
    // The finished piece stays with it, for the cover without another; gone, it says so.
    const pieced = savedGuide(
      { ...from, source: { ...counted, piece: TWO } },
      sent,
      chat,
    );
    assert.ok("kept" in pieced);
    assert.equal(pieced.kept.source.piece, TWO);
    assert.ok(pieced.kept.pictures.has(TWO));
    assert.deepEqual(
      savedGuide({ ...from, source: { ...counted, piece: FOUR } }, sent, chat),
      { refused: [{ kind: "gone" }] },
    );
    // The chapters keep their pictures, show in the editor, and a new step lies in the last.
    const chaptered: GuideSource = {
      ...counted,
      chapters: [{ title: "Frame", picture: TWO }],
      steps: counted.steps.map((each) => ({ ...each, chapter: "Frame" })),
    };
    const open = editorOf("/chat/guide/Box.pdf", chaptered);
    const kept = savedGuide(
      { ...from, source: chaptered },
      draftOf(open),
      chat,
    );
    assert.ok("kept" in kept);
    assert.deepEqual(kept.kept.source.chapters, chaptered.chapters);
    assert.ok(kept.kept.pictures.has(TWO));
    assert.equal(kept.kept.source.steps[1]?.chapter, "Frame");
    // A step moved behind the one that holds its part no longer says to hold it.
    const waits = (order: readonly number[]) => {
      const hold =
        "Teil A hält erst, wenn Teil B sitzt: halte es bis dahin fest.";
      const held: GuideSource = {
        ...counted,
        steps: counted.steps.map((each, at) => (at ? each : { ...each, hold })),
      };
      const edited = editorOf("/chat/guide/Box.pdf", held);
      const made = savedGuide(
        { ...from, source: held },
        draftOf(ordered(edited, order)),
        chat,
      );
      assert.ok("kept" in made);
      return made.kept.source.steps.map((each) => each.hold !== undefined);
    };
    assert.deepEqual(waits([0, 1]), [true, false]);
    assert.deepEqual(waits([1, 0]), [false, false]);
    assert.equal(withNewStep(open).steps.at(-1)?.chapter, "Frame");
    assert.equal(
      stepsHtml(open, () => "", en).match(/guide-edit-chapter">Frame</g)
        ?.length,
      1,
    );
    assert.deepEqual(saved.kept.source.steps[0], counted.steps[0]);
    assert.equal(saved.kept.source.steps[1]?.counts, undefined);
    const step = sent.steps[0];
    for (const wrong of [
      { ...sent, steps: [{ ...step, counts: { B: 1 } }] },
      { ...sent, steps: [{ ...step, counts: { A: 0 } }] },
      { ...sent, steps: [{ ...step, parts: 3, counts: { A: 1 } }] },
      { ...sent, steps: [{ ...step, chapter: 3 }] },
      { ...sent, steps: [{ ...step, hold: 3 }] },
      {
        ...sent,
        steps: [{ ...step, hold: "x".repeat(GUIDE_LIMITS.hold + 1) }],
      },
    ]) {
      assert.equal(guideDraftFrom(wrong), null, JSON.stringify(wrong));
    }
  });

  it("reads a picture of the chat as a PNG or a JPEG, an animation by its still", () => {
    const files: Record<string, Uint8Array> = {
      [path.join("/v", "still.jpg")]: png("still"),
      "/chat/a.png": png("a"),
      "/chat/plan.pdf": new Uint8Array([0x25, 0x50]),
    };
    const read = (file: string) => {
      const bytes = files[file];
      if (!bytes) {
        throw new Error("gone");
      }
      return bytes;
    };
    assert.deepEqual(guidePictureFile(path.join("/v", "view.gif"), read), {
      bytes: png("still"),
      type: "png",
    });
    assert.equal(guidePictureFile("/chat/a.png", read)?.type, "png");
    assert.equal(guidePictureFile("/chat/plan.pdf", read), null);
    assert.equal(guidePictureFile("/chat/gone.png", read), null);
  });

  /** The guide that the editor came from, with its pictures ONE and TWO. */
  const from: ReadGuide = {
    source: SOURCE,
    picture: (name) =>
      name === ONE ? png("1") : name === TWO ? png("2") : null,
  };
  const chat = (file: string) =>
    file === "/chat/gone.png"
      ? null
      : { bytes: png(file), type: "png" as const };

  it("makes the guide anew, its pictures by their names, its words trimmed", () => {
    const saved = savedGuide(from, draft, chat);
    assert.ok("kept" in saved);
    const cover = guidePictureName(png("/chat/cover.png"), "png");
    const step = guidePictureName(png("/chat/step.png"), "png");
    assert.deepEqual(saved.kept.source, {
      ...SOURCE,
      title: "Box 2",
      cover,
      steps: [
        { text: "Leg A hin.", parts: ["A"], pictures: [ONE], tip: "Gerade." },
        {
          text: "Steck B ein.",
          parts: ["B"],
          pictures: [step, TWO],
          warning: "Fest.",
        },
      ],
    });
    assert.deepEqual(
      [...saved.kept.pictures.keys()].sort(),
      [ONE, TWO, cover, step].sort(),
    );
    // Without a cover picture, the whole design.
    const plain = savedGuide(from, { ...draft, cover: null }, chat);
    assert.equal("kept" in plain && plain.kept.source.cover, null);
  });

  it("refuses a picture that is gone, and a guide that breaks the rules", () => {
    const gone = { refused: [{ kind: "gone" }] };
    assert.deepEqual(
      savedGuide(from, { ...draft, cover: { file: "/chat/gone.png" } }, chat),
      gone,
    );
    assert.deepEqual(
      savedGuide(from, { ...draft, cover: { name: THREE } }, chat),
      gone,
    );
    const [first, second] = draft.steps;
    assert.ok(first && second);
    assert.deepEqual(
      savedGuide(
        from,
        {
          ...draft,
          steps: [first, { ...second, pictures: [{ file: "/chat/gone.png" }] }],
        },
        chat,
      ),
      gone,
    );
    assert.deepEqual(
      savedGuide(
        from,
        {
          ...draft,
          title: "",
          steps: [first, { ...second, text: "", pictures: [{ name: ONE }] }],
        },
        chat,
      ),
      {
        refused: [
          { kind: "title" },
          { kind: "text", steps: [2] },
          { kind: "borrowed", steps: [1, 2] },
        ],
      },
    );
  });
});

describe("the editor of a guide in the window", () => {
  const editor = editorOf("/chat/guide/Box.pdf", SOURCE);
  const shown = { [ONE]: "data:one", [TWO]: "data:two" };
  const choices = [
    { file: "/chat/fox.png", url: "data:fox" },
    { file: "/chat/owl.png", url: "data:owl" },
  ];
  const url = (picture: Parameters<typeof pictureKey>[0]) =>
    pictureUrlOf(picture, shown, choices);

  it("holds the guide as its file has it, each step with an id of its own", () => {
    assert.equal(editor.from, "/chat/guide/Box.pdf");
    assert.deepEqual(editor.cover, { name: ONE });
    assert.deepEqual(editor.letters, ["A", "B"]);
    assert.deepEqual(editor.steps[0], {
      id: 0,
      text: "Leg A hin.",
      tip: "Gerade.",
      warning: "",
      parts: ["A"],
      pictures: [{ name: ONE }],
    });
    assert.equal(editor.steps[1]?.tip, "");
    assert.equal(editor.steps[1]?.warning, "Nicht <zu> fest.");
    assert.equal(editorOf("f", { ...SOURCE, cover: null }).cover, null);
  });

  it("shows each picture by what it is, of the guide or of the chat", () => {
    assert.equal(pictureKey({ name: ONE }), `name:${ONE}`);
    assert.equal(pictureKey({ file: "/a.png" }), "file:/a.png");
    assert.equal(url({ name: ONE }), "data:one");
    assert.equal(url({ name: THREE }), "");
    assert.equal(url({ file: "/chat/owl.png" }), "data:owl");
    assert.equal(url({ file: "/chat/gone.png" }), "");
    assert.equal(
      designUrl("<svg a='1'/>"),
      "data:image/svg+xml;charset=utf-8,%3Csvg%20a%3D'1'%2F%3E",
    );
  });

  it("shows the steps, each to drag, to write, with its pictures to swap and remove", () => {
    const html = stepsHtml(editor, url, en);
    assert.match(
      html,
      /^<ol class="guide-edit-steps"><li class="guide-edit-step" data-id="0"><div class="guide-edit-side"><button type="button" class="guide-edit-handle" aria-label="Drag to move step 1, or use the arrow keys"/,
    );
    assert.match(
      html,
      /<textarea class="guide-edit-text" name="text" rows="2" maxlength="1500" aria-label="What to do in step 2">Steck B ein\.\nFest\.\n\nDann warte\.<\/textarea>/,
    );
    assert.match(
      html,
      /<input type="text" class="guide-edit-note" name="warning" maxlength="500" value="Nicht &lt;zu&gt; fest\." placeholder="Caution \(optional\)"/,
    );
    assert.match(
      html,
      /<button type="button" class="guide-edit-swap" data-swap="1" aria-label="Swap picture 2 of step 2" title="Swap picture 2 of step 2"><img class="guide-edit-thumb" src="" alt=""><\/button><button type="button" class="guide-edit-unpicture" data-remove="1"/,
    );
    assert.equal(html.match(/guide-edit-add-picture/g)?.length, 3);
    assert.match(html, /<button type="button" class="guide-edit-add-step">/);
    assert.doesNotMatch(html, / disabled>/);
    // One step can't go; a step with four pictures takes no more, a guide of sixty steps no more steps.
    const one = {
      ...editor,
      steps: [{ ...editor.steps[0], pictures: Array(4).fill({ name: ONE }) }],
    } as typeof editor;
    const single = stepsHtml(one, url, de);
    assert.match(
      single,
      /aria-label="Schritt 1 löschen" title="Schritt 1 löschen" disabled>/,
    );
    assert.doesNotMatch(single, /guide-edit-add-picture/);
    const full = {
      ...editor,
      steps: Array.from({ length: GUIDE_LIMITS.steps }, (_, id) => ({
        ...(editor.steps[0] as (typeof editor.steps)[number]),
        id,
      })),
    };
    assert.doesNotMatch(stepsHtml(full, url, en), /guide-edit-add-step/);
  });

  it("shows the cover, its picture or the whole piece, and the pictures of the chat to choose from", () => {
    assert.match(
      coverHtml(editor, url, en),
      /^<button type="button" class="guide-edit-cover" aria-label="Change the cover picture" title="Change the cover picture"><img class="guide-edit-cover-picture" src="data:one" alt=""><span>Change the cover picture<\/span><\/button>$/,
    );
    const design = { ...editor, cover: null };
    assert.match(
      coverHtml(design, url, en),
      /<img class="guide-edit-cover-picture" src="data:image\/svg\+xml;charset=utf-8,%3Csvg%3E%3C%2Fsvg%3E" alt=""><span>The parts on their plates<\/span>/,
    );
    // A guide that has the finished piece in 3D shows that.
    const piece = { ...design, piece: TWO };
    const seen = (picture: GuidePictureRef) =>
      "name" in picture ? `n:${picture.name}` : "";
    assert.match(
      coverHtml(piece, seen, en),
      new RegExp(`src="n:${TWO}" alt=""><span>The finished piece in 3D</span>`),
    );
    assert.match(
      pickerHtml(choices, { kind: "cover" }, piece, seen, en),
      new RegExp(
        `data-design="true"><img class="guide-pick-picture" src="n:${TWO}" alt=""><span>The finished piece in 3D</span>`,
      ),
    );
    assert.doesNotMatch(
      coverHtml({ ...design, design: null }, url, en),
      /<img/,
    );
    const cover = pickerHtml(choices, { kind: "cover" }, design, url, en);
    assert.match(
      cover,
      /^<h3 class="guide-pick-title">Choose a picture of the chat<\/h3><ul class="guide-pick-grid"><li><button type="button" class="guide-pick" data-design="true"><img class="guide-pick-picture" src="data:image\/svg\+xml;[^"]*" alt=""><span>The parts on their plates<\/span><\/button><\/li><li><button type="button" class="guide-pick" data-pick="0" aria-label="[^"]*"><img class="guide-pick-picture" src="data:fox" alt=""><\/button><\/li>/,
    );
    const step = pickerHtml(choices, { kind: "add", step: 0 }, design, url, en);
    assert.doesNotMatch(step, /data-design/);
    assert.match(
      pickerHtml([], { kind: "cover" }, { ...design, design: null }, url, en),
      /<p class="guide-pick-none">[^<]+<\/p><ul class="guide-pick-grid"><\/ul>$/,
    );
  });

  it("changes as the user types, picks, removes, adds, deletes and moves", () => {
    const words = typed(editor, 1, "text", "Neu.");
    assert.equal(words.steps[1]?.text, "Neu.");
    assert.equal(words.steps[0], editor.steps[0]);
    assert.equal(typed(editor, 0, "tip", "").steps[0]?.tip, "");
    const fox = { file: "/chat/fox.png" };
    assert.deepEqual(picked(editor, { kind: "cover" }, fox).cover, fox);
    assert.equal(picked(editor, { kind: "cover" }, null).cover, null);
    assert.equal(picked(editor, { kind: "add", step: 0 }, null), editor);
    assert.deepEqual(
      picked(editor, { kind: "add", step: 0 }, fox).steps[0]?.pictures,
      [{ name: ONE }, fox],
    );
    const full = picked(
      typed(editor, 0, "text", "x"),
      { kind: "add", step: 0 },
      fox,
    );
    const four = [1, 2, 3].reduce(
      (now) => picked(now, { kind: "add", step: 0 }, fox),
      full,
    );
    assert.equal(four.steps[0]?.pictures.length, 4);
    assert.deepEqual(
      picked(editor, { kind: "swap", step: 1, at: 1 }, fox).steps[1]?.pictures,
      [{ name: TWO }, fox],
    );
    assert.deepEqual(unpictured(editor, 1, 0).steps[1]?.pictures, [
      { name: THREE },
    ]);
    assert.equal(unpictured(editor, 1, 0).steps[0], editor.steps[0]);
    const added = withNewStep(editor);
    assert.deepEqual(added.steps.at(-1), {
      id: 3,
      text: "",
      tip: "",
      warning: "",
      parts: [],
      pictures: [],
    });
    assert.equal(withNewStep({ ...editor, steps: [] }).steps[0]?.id, 0);
    assert.deepEqual(
      withoutStep(editor, 1).steps.map((step) => step.id),
      [0, 2],
    );
    const single = withoutStep(withoutStep(editor, 0), 0);
    assert.equal(withoutStep(single, 0), single);
    assert.deepEqual(
      movedStep(editor, 0, 2).steps.map((step) => step.id),
      [1, 2, 0],
    );
    assert.deepEqual(
      movedStep(editor, 2, -4).steps.map((step) => step.id),
      [2, 0, 1],
    );
    assert.deepEqual(
      movedStep(editor, 1, 9).steps.map((step) => step.id),
      [0, 2, 1],
    );
    assert.equal(movedStep(editor, 5, 0), editor);
    // By the keys and by a drag alike, a step comes into the chapter that it lies in then.
    const chaptered = {
      ...editor,
      steps: ["Frame", "Frame", "Frame", "Lid", "Lid"].map((chapter, id) => ({
        ...(editor.steps[0] as (typeof editor.steps)[number]),
        id,
        chapter,
      })),
    };
    const said = (now: typeof editor) =>
      now.steps.map((step) => `${step.id}${step.chapter}`).join(" ");
    const inLid = "0Frame 2Frame 3Lid 1Lid 4Lid";
    assert.equal(said(movedStep(chaptered, 1, 3)), inLid);
    assert.equal(said(ordered(chaptered, [0, 2, 3, 1, 4])), inLid);
    assert.equal(said(ordered(chaptered, [0, 1, 2, 3, 4])), said(chaptered));
    // Several steps in another order at once, which no drag makes, keep their chapters.
    assert.equal(
      said(ordered(chaptered, [4, 3, 2, 1, 0])),
      "4Lid 3Lid 2Frame 1Frame 0Frame",
    );
    assert.deepEqual(
      ordered(editor, [2, 0]).steps.map((step) => step.id),
      [2, 0, 1],
    );
    // A dragged step goes before the first whose middle lies below it.
    assert.equal(stepDropPlace([10, 30, 50], 5), 0);
    assert.equal(stepDropPlace([10, 30, 50], 31), 2);
    assert.equal(stepDropPlace([10, 30, 50], 60), 3);
  });

  it("says why it can't save, as the main process would, and sends the guide as it is", () => {
    assert.deepEqual(editorRefusals(editor), [
      { kind: "letters", letters: ["Q"], known: ["A", "B"] },
    ]);
    const fixed = {
      ...editor,
      steps: editor.steps.map((step) => ({
        ...step,
        parts: step.parts.filter((letter) => letter !== "Q"),
      })),
    };
    assert.deepEqual(editorRefusals(fixed), []);
    // The same picture of the chat in two steps counts once, as the same of the guide.
    const borrowed = picked(
      picked(
        withNewStep({ ...fixed, title: " " }),
        { kind: "add", step: 3 },
        { name: THREE },
      ),
      { kind: "add", step: 3 },
      { name: THREE },
    );
    assert.deepEqual(editorRefusals(borrowed), [
      { kind: "title" },
      { kind: "text", steps: [4] },
      { kind: "borrowed", steps: [4] },
    ]);
    assert.equal(
      editRefusalText(
        [
          { kind: "title" },
          { kind: "text", steps: [2, 4] },
          { kind: "bare", steps: [3] },
          { kind: "borrowed", steps: [4] },
          { kind: "letters", letters: ["Q", "R"], known: ["A"] },
          { kind: "gone" },
        ],
        en,
      ),
      [
        en("guide.refusedTitle"),
        en("guide.refusedText", { steps: "2, 4" }),
        en("guide.refusedBare", { steps: "3" }),
        en("guide.refusedBorrowed", { steps: "4" }),
        en("guide.refusedLetters", { letters: "Q, R" }),
        en("guide.refusedGone"),
      ].join(" "),
    );
    assert.equal(editRefusalText([], de), de("guide.refusedFailed"));
    // Closing it loses something only where it holds something else than at first.
    assert.equal(changedGuide(editor, fixed), true);
    assert.equal(changedGuide(editor, typed(editor, 0, "tip", "Neu")), true);
    assert.equal(
      changedGuide(editor, movedStep(movedStep(editor, 0, 1), 1, 0)),
      false,
    );
    assert.deepEqual(draftOf(fixed), {
      from: "/chat/guide/Box.pdf",
      title: "Box",
      cover: { name: ONE },
      steps: [
        {
          text: "Leg A hin.",
          parts: ["A"],
          pictures: [{ name: ONE }],
          tip: "Gerade.",
          warning: "",
        },
        {
          text: "Steck B ein.\nFest.\n\nDann warte.",
          parts: ["B"],
          pictures: [{ name: TWO }, { name: THREE }],
          tip: "",
          warning: "Nicht <zu> fest.",
        },
        {
          text: "Fertig.",
          parts: [],
          pictures: [{ name: FOUR }, { name: THREE }],
          tip: "",
          warning: "",
        },
      ],
    });
  });

  it("is opened from the card of a guide that keeps what it is made of", () => {
    const offered = {
      type: "download",
      file: "/chat/guide/Box.pdf",
      name: "Box.pdf",
      size: 2048,
    } as const;
    assert.match(
      chatEventHtml({ ...offered, guide: true }, de) ?? "",
      /<div class="download-actions"><button type="button" class="download-edit" data-file="\/chat\/guide\/Box\.pdf"><svg [^>]*width="14" height="14"[^>]*>[\s\S]*?<\/svg>Bearbeiten<\/button><button type="button" class="download-open"/,
    );
    assert.doesNotMatch(chatEventHtml(offered, de) ?? "", /download-edit/);
    // A file that isn't a PDF has no Open, but a guide is one.
    assert.match(
      chatEventHtml({ ...offered, name: "Box.png", guide: true }, en) ?? "",
      /<div class="download-actions"><button type="button" class="download-edit"[^>]*>[\s\S]*?Edit<\/button><button type="button" class="primary download-save"/,
    );
    // The chat of the project keeps the mark, and nothing else for it.
    assert.deepEqual(entryFrom({ ...offered, guide: true }), {
      ...offered,
      guide: true,
    });
    assert.deepEqual(entryFrom({ ...offered, guide: "yes" }), offered);
  });
});

describe("a guide step by step on the phone", () => {
  const guide = phoneGuide(SOURCE);
  const link = "f".repeat(24);

  it("goes to the phone without the outlines, which it loads as pictures by its key", () => {
    assert.deepEqual(guide, {
      title: "Box",
      language: "de",
      intro: "A box.",
      time: "30 min",
      finish: "Viel Spaß.",
      tools: ["Leim"],
      parts: [
        { letter: "A", name: "Base", count: 1, width: 120, height: 80 },
        { letter: "B", name: "Peg <small>", count: 4, width: 5.25, height: 8 },
      ],
      steps: SOURCE.steps,
    });
    const least = phoneGuide({
      ...SOURCE,
      intro: undefined,
      time: undefined,
      finish: undefined,
    });
    assert.deepEqual(Object.keys(least), [
      "title",
      "language",
      "tools",
      "parts",
      "steps",
    ]);
    assert.equal(linkKey(`/file/${link}/token/Box.pdf`), link);
    assert.equal(linkKey("/file/short/token/Box.pdf"), null);
    assert.equal(linkKey(""), null);
    assert.equal(guideAddress(link), `/api/guide?key=${link}`);
    assert.equal(
      guidePictureAddress("k&", ONE),
      `/api/guide/picture?key=k%26&name=${ONE}`,
    );
    assert.equal(
      guidePartAddress("k", "A B"),
      "/api/guide/part?key=k&letter=A%20B",
    );
  });

  it("is a guide of the chat by the key of its link, the newest of that file that keeps its steps", () => {
    const log: ChatLog = {
      session: "s",
      entries: [
        {
          type: "download",
          file: "/g/Box.pdf",
          name: "Box.pdf",
          size: 1,
          guide: true,
        },
        { type: "download", file: "/g/Plain.pdf", name: "Plain.pdf", size: 1 },
        { type: "text", text: "Done." },
      ],
    };
    const keyOf = keyFor;
    assert.equal(chatGuideFile(log, keyOf("/g/Box.pdf")), "/g/Box.pdf");
    assert.equal(chatGuideFile(log, keyOf("/g/Plain.pdf")), null);
    assert.equal(chatGuideFile(log, "nothing"), null);
    // The phone's card of it has Step by Step; one that keeps no steps hasn't.
    const media = phoneMedia(
      log,
      (file, name) => `/file/${keyFor(file)}/t/${name}`,
    );
    const box = media.files.find((file) => file.name === "Box.pdf");
    const plain = media.files.find((file) => file.name === "Plain.pdf");
    assert.equal(box?.guide, true);
    assert.equal(plain?.guide, undefined);
    assert.ok(box && plain);
    assert.match(
      downloadCardHtml(box, de),
      new RegExp(
        `^<li class="message download"><div class="download-card guide">.*<div class="download-actions"><button type="button" class="download-steps" data-guide="${keyFor("/g/Box.pdf")}"><svg [^>]*>[\\s\\S]*?</svg>Schritt für Schritt</button><a `,
      ),
    );
    assert.doesNotMatch(
      downloadCardHtml(plain, de),
      /download-steps|card guide/,
    );
    // A guide whose link has no key can't be shown step by step.
    assert.doesNotMatch(
      downloadCardHtml({ ...box, link: "" }, de),
      /download-steps/,
    );
  });

  it("keeps where the user is and the ticks, held to the guide", () => {
    assert.equal(progressKey(link), `promptline-guide-${link}`);
    assert.deepEqual(progressFrom(null, 3), { at: 0, ticks: [] });
    assert.deepEqual(progressFrom("{", 3), { at: 0, ticks: [] });
    assert.deepEqual(progressFrom("null", 3), { at: 0, ticks: [] });
    assert.deepEqual(progressFrom('{"at":"2","ticks":"1"}', 3), {
      at: 0,
      ticks: [],
    });
    assert.deepEqual(progressFrom('{"at":2,"ticks":[2,0,0,5,-1,1.5]}', 3), {
      at: 2,
      ticks: [0, 2],
    });
    assert.deepEqual(progressFrom('{"at":9}', 3), { at: 2, ticks: [] });
    assert.deepEqual(progressFrom('{"at":-3}', 3), { at: 0, ticks: [] });
    const here = { at: 1, ticks: [0] };
    assert.deepEqual(steppedTo(here, 1, 3), { at: 2, ticks: [0] });
    assert.deepEqual(steppedTo(here, 5, 3), { at: 2, ticks: [0] });
    assert.deepEqual(steppedTo(here, -5, 3), { at: 0, ticks: [0] });
    assert.deepEqual(tickedHere(here), { at: 1, ticks: [0, 1] });
    assert.deepEqual(tickedHere({ at: 0, ticks: [0, 1] }), {
      at: 0,
      ticks: [1],
    });
  });

  it("shows how far along the user is", () => {
    assert.equal(
      progressHtml({ at: 1, ticks: [0, 1] }, 3, de),
      '<span class="guide-count">Schritt 2 von 3</span><span class="guide-ticks">2 von 3 erledigt</span><div class="guide-marks" aria-hidden="true"><span class="guide-mark ticked"></span><span class="guide-mark ticked here"></span><span class="guide-mark"></span></div>',
    );
  });

  it("shows a step large: its words, its parts with their letters, its tip and caution, the last word at the end", () => {
    const first = stepHtml(guide, link, 0, de);
    assert.equal(
      first,
      `<h3 class="guide-step-title">Schritt 1</h3><div class="guide-words" lang="de"><p class="guide-paragraph">Leg A hin.</p></div><ul class="guide-uses"><li class="guide-part"><span class="guide-letter">A</span><img class="guide-outline" src="/api/guide/part?key=${link}&amp;letter=A" alt="" loading="lazy"><span class="guide-part-name">Base</span></li></ul><p class="guide-note tip"><b>Tipp</b><span>Gerade.</span></p>`,
    );
    const second = stepHtml(guide, link, 1, en);
    assert.match(
      second,
      /<div class="guide-words" lang="de"><p class="guide-paragraph">Steck B ein\.<br>Fest\.<\/p><p class="guide-paragraph">Dann warte\.<\/p><\/div>/,
    );
    assert.match(
      second,
      /<span class="guide-part-name">Peg &lt;small&gt; <b>4×<\/b><\/span><\/li><\/ul><p class="guide-note warning"><b>Caution<\/b><span>Nicht &lt;zu&gt; fest\.<\/span><\/p>$/,
    );
    assert.doesNotMatch(second, /letter=Q/);
    assert.match(
      stepHtml(guide, link, 2, en),
      /^<h3 class="guide-step-title">Step 3<\/h3><div class="guide-words" lang="de"><p class="guide-paragraph">Fertig\.<\/p><\/div><div class="guide-finish"><h3>Done<\/h3><p class="guide-finish-text">Viel Spaß\.<\/p><\/div>$/,
    );
    assert.doesNotMatch(
      stepHtml(phoneGuide({ ...SOURCE, finish: undefined }), link, 2, en),
      /guide-finish/,
    );
    assert.equal(stepHtml(guide, link, 7, en), "");
  });

  it("counts what a step puts on, marks the parts that lie there from before, and says what to hold", () => {
    const counted = phoneGuide({
      ...SOURCE,
      parts: SOURCE.parts.map((part) => ({ ...part, plates: [2] })),
      steps: [
        {
          text: "Steck zwei B in A.",
          parts: ["B", "A"],
          counts: { B: 2 },
          pictures: [],
          hold: "Halte B.",
          tip: "Gerade.",
          chapter: "Räder <4>",
        },
        { text: "Leg A hin.", parts: ["A"], counts: { A: 1 }, pictures: [] },
      ],
    });
    assert.equal(
      stepHtml(counted, link, 0, de).replace(/<img [^>]*>/g, ""),
      '<p class="guide-chapter">Räder &lt;4&gt;</p><h3 class="guide-step-title">Schritt 1</h3><div class="guide-words" lang="de"><p class="guide-paragraph">Steck zwei B in A.</p></div><ul class="guide-uses"><li class="guide-part"><span class="guide-letter">B</span><span class="guide-part-name">Peg &lt;small&gt; <b>2×</b></span><small>Platte 2</small></li><li class="guide-part before"><span class="guide-letter">A</span><span class="guide-part-name">Base</span></li></ul><p class="guide-note hold"><b>Festhalten</b><span>Halte B.</span></p><p class="guide-note tip"><b>Tipp</b><span>Gerade.</span></p>',
    );
    // One piece of a step that counts is counted too.
    assert.match(
      stepHtml(counted, link, 1, de),
      /<li class="guide-part"><span class="guide-letter">A<\/span>.*<span class="guide-part-name">Base <b>1×<\/b><\/span>/,
    );
  });

  it("shows the pictures of a step as small buttons where it has more than one", () => {
    assert.equal(thumbsHtml(guide, link, 0, 0, en), "");
    assert.equal(thumbsHtml(guide, link, 9, 0, en), "");
    assert.equal(
      thumbsHtml(guide, link, 1, 1, de),
      `<button type="button" class="guide-thumb" data-picture="0" aria-pressed="false" aria-label="Bild 1 von 2"><img class="guide-thumb-picture" src="/api/guide/picture?key=${link}&amp;name=${TWO}" alt=""></button><button type="button" class="guide-thumb" data-picture="1" aria-pressed="true" aria-label="Bild 2 von 2"><img class="guide-thumb-picture" src="/api/guide/picture?key=${link}&amp;name=${THREE}" alt=""></button>`,
    );
  });

  it("shows what the user needs as the PDF does: tools, then the parts with outline, count and size", () => {
    const need = needHtml(guide, link, de);
    assert.match(
      need,
      /^<h4 class="guide-need-heading">Werkzeug und Material<\/h4><ul class="guide-tools"><li>Leim<\/li><\/ul><h4 class="guide-need-heading">Teile<\/h4><ul class="guide-need-parts"><li class="guide-need-part">/,
    );
    assert.match(need, /<small>120 × 80 mm<\/small>/);
    assert.match(
      need,
      /<span class="guide-letter">B<\/span><b>4×<\/b><\/div><img class="guide-need-outline" src="\/api\/guide\/part\?key=[0-9a-f]+&amp;letter=B" alt="" loading="lazy"><span class="guide-part-name">Peg &lt;small&gt;<\/span><small>5,3 × 8 mm<\/small>/,
    );
    assert.match(
      needHtml({ ...guide, tools: [] }, link, en),
      /^<h4 class="guide-need-heading">Parts<\/h4><ul/,
    );
    // Where the parts carry their letters, it says so above them.
    const lettered = phoneGuide({ ...SOURCE, lettered: true });
    assert.equal(lettered.lettered, true);
    assert.match(
      needHtml({ ...lettered, tools: [] }, link, de),
      /^<h4 class="guide-need-heading">Teile<\/h4><p class="guide-lettered">Jedes Teil trägt seinen Buchstaben fein geritzt, auf einer Seite, die nach dem Zusammenbau nicht zu sehen ist\.<\/p><ul class="guide-need-parts">/,
    );
  });

  it("turns by a swipe across, not by one too short or too steep", () => {
    const from = { x: 100, y: 100 };
    assert.equal(swipeDirection(from, { x: 40, y: 110 }), 1);
    assert.equal(swipeDirection(from, { x: 160, y: 90 }), -1);
    assert.equal(swipeDirection(from, { x: 130, y: 100 }), 0);
    assert.equal(swipeDirection(from, { x: 40, y: 200 }), 0);
  });
});

describe("the pictures sent with a message", () => {
  it("name their files by their keys while the app has them", () => {
    const pictures = new ChatPictures(
      () => new Uint8Array(),
      () => null,
    );
    pictures.add("k", "/sent/fox.png");
    assert.equal(pictures.file("k"), "/sent/fox.png");
    assert.equal(pictures.file("nothing"), undefined);
  });
});

/** The key of a file of the chat in its link, as the server of the phone makes it. */
function keyFor(file: string): string {
  return createHash("sha256").update(file).digest("hex").slice(0, 24);
}
