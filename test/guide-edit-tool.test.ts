// The chat tools of assembly guides that keep what they are made of: make_assembly_guide
// hands it to the chat beside the page, and edit_assembly_guide changes a guide of the
// chat without making it anew, by the same rules.
import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { attachedFiles } from "../src/main/attached.ts";
import { guidePictureName, type KeptGuide } from "../src/main/guide-pdf.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";

const rect = (id: string, x: number, width: number) => ({
  id,
  kind: "rect" as const,
  name: `Part ${id}`,
  transform: [1, 0, 0, 1, x, 10] as const,
  style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
  process: null,
  width,
  height: 20,
  cornerRadius: 0,
});

const base = createDocument({ width: 300, height: 200 });
/** A base and a peg to cut. */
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
  ],
  objects: { a: rect("a", 10, 100), b: rect("b", 150, 10) },
} as unknown as Document;

const make = TOOLS.find((tool) => tool.name === "make_assembly_guide");
const edit = TOOLS.find((tool) => tool.name === "edit_assembly_guide");

/** A PNG as far as the tools read it, each file a picture of its own. */
function png(file: string): Uint8Array {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  new DataView(bytes.buffer).setUint32(16, 60);
  new DataView(bytes.buffer).setUint32(20, 40);
  return new Uint8Array(Buffer.concat([bytes, Buffer.from(file)]));
}

const photo = (n: number) => `/chat/5/Schritt-${n}.png`;
/** The name of a picture of the chat in a guide, by the bytes that the chat reads of it. */
const nameOf = (n: number) =>
  guidePictureName(png(path.resolve(photo(n))), "png");

/**
 * A chat with pictures 1 to 9, which keeps each guide offered under a folder of its
 * own and reads it back, its pictures as the guide keeps them while `lost` holds none.
 */
function chat(document: Document = design) {
  const attached = attachedFiles((file) => png(file));
  for (let n = 1; n <= 9; n += 1) {
    attached.add(photo(n));
  }
  const offered: {
    file: string;
    name: string;
    html: string;
    kept: KeptGuide;
  }[] = [];
  const lost = new Set<string>();
  const workspace: Workspace = {
    history: new History(document),
    client: "Claude Code",
    changed: () => {},
    attachment: attached.read,
    offerGuide: async (html, name, kept) => {
      assert.ok(kept);
      const file = `/chat/guides/${offered.length + 1}/${name}`;
      offered.push({ file, name, html, kept });
      return file;
    },
    guides: {
      list: () => offered.map(({ file, name }) => ({ file, name })),
      read: (file) => {
        const found = offered.find((each) => each.file === file);
        return found
          ? {
              source: found.kept.source,
              picture: (name) =>
                lost.has(name) ? null : (found.kept.pictures.get(name) ?? null),
            }
          : null;
      },
    },
  };
  return { workspace, offered, lost };
}

/** A guide of three steps made in the chat, its first picture on the cover. */
async function guided(document: Document = design) {
  assert.ok(make);
  const made = chat(document);
  await make.run(made.workspace, {
    title: "Box",
    subtitle: "For pens",
    intro: "A box.",
    time: "1 h",
    tools: ["Leim"],
    finish: "Done.",
    picture: photo(1),
    steps: [
      { text: "Lay A.", parts: ["A"], pictures: [photo(1)], tip: "Flat." },
      { text: "Put B in.", parts: ["B"], pictures: [photo(2)] },
      { text: "Wait.", pictures: [photo(3), photo(6)], warning: "Hot." },
    ],
  } as never);
  return made;
}

describe("the chat tool make_assembly_guide, which keeps what it is made of", () => {
  it("hands the chat the guide beside its page, its pictures by what they show", async () => {
    const { offered } = await guided();
    const [first] = offered;
    assert.ok(first);
    assert.equal(first.name, "Box.pdf");
    assert.deepEqual(
      {
        ...first.kept.source,
        parts: first.kept.source.parts.map((part) => part.letter),
        plates: first.kept.source.plates?.map((plate) => plate.number),
        design: typeof first.kept.source.design,
      },
      {
        title: "Box",
        subtitle: "For pens",
        intro: "A box.",
        language: "en",
        time: "1 h",
        difficulty: undefined,
        tools: ["Leim"],
        cover: nameOf(1),
        design: "string",
        parts: ["A", "B"],
        // The plate that the parts are cut from, with their letters, to find them.
        plates: [1],
        steps: [
          {
            text: "Lay A.",
            parts: ["A"],
            pictures: [nameOf(1)],
            tip: "Flat.",
          },
          { text: "Put B in.", parts: ["B"], pictures: [nameOf(2)] },
          {
            text: "Wait.",
            parts: [],
            pictures: [nameOf(3), nameOf(6)],
            warning: "Hot.",
          },
        ],
        finish: "Done.",
      },
    );
    assert.deepEqual(
      [
        ...(first.kept.source.plates?.[0]?.svg.matchAll(/>(\w+)<\/text>/g) ??
          []),
      ]
        .map((match) => match[1])
        .sort(),
      ["A", "B"],
    );
    assert.match(first.html, /<h2>Where the parts lie<\/h2>/);
    assert.deepEqual(
      [...first.kept.pictures.keys()],
      [nameOf(1), nameOf(2), nameOf(3), nameOf(6)],
    );
    assert.deepEqual(
      first.kept.pictures.get(nameOf(2)),
      png(path.resolve(photo(2))),
    );
    // The cover of an empty design without a picture is none.
    assert.ok(make);
    const empty = chat(createDocument());
    await make.run(empty.workspace, {
      title: "Nothing",
      steps: [{ text: "Wait.", pictures: [photo(1)] }],
    } as never);
    assert.equal(empty.offered[0]?.kept.source.design, null);
    assert.equal(empty.offered[0]?.kept.source.cover, null);
  });
});

describe("a guide of more than its file holds", () => {
  it("isn't made, as it could be neither edited nor shown on the phone", async () => {
    assert.ok(make);
    const { workspace, offered } = chat();
    const crowd = Array.from({ length: 27 }, (_, at) => rect(`p${at}`, 0, 5));
    const crowded = {
      ...design,
      plates: 2,
      plateBacks: [{ plate: 1, flip: "sideways" }],
      layers: [{ ...design.layers[0], objects: crowd.map(({ id }) => id) }],
      objects: Object.fromEntries(
        crowd.map((part, at) => [
          part.id,
          { ...part, transform: [1, 0, 0, 1, 10 * at, 10] },
        ]),
      ),
    } as unknown as Document;
    const letters = Array.from({ length: 27 }, (_, at) =>
      at < 26 ? String.fromCharCode(65 + at) : "AA",
    );
    await assert.rejects(
      async () =>
        make.run({ ...workspace, history: new History(crowded) }, {
          title: "Box",
          steps: Array.from({ length: 60 }, (_, at) => ({
            text: "Glue.",
            parts: at === 0 ? letters : [],
            pictures: [photo(1)],
          })),
        } as never),
      /Step 1 takes parts of more than 26 letters: put them on in several steps..*A guide has at most 60 steps, and this one 61 with the 1 that turn/,
    );
    assert.equal(offered.length, 0);
  });
});

describe("the chat tool edit_assembly_guide", () => {
  it("says where the design changed since, keeps the pictures of the chapters and what to hold in the language of now", async () => {
    assert.ok(edit);
    const made = await guided();
    const first = made.offered[0];
    assert.ok(first);
    const hold = "Part A holds only once part B is on: hold it until then.";
    const { source } = first.kept;
    const [one, two, three] = source.steps;
    assert.ok(one && two && three);
    // The guide as a view would have counted it, with chapters of its own.
    const counted: KeptGuide = {
      ...first.kept,
      source: {
        ...source,
        chapters: [
          { title: "Frame", picture: nameOf(1) },
          { title: "Lid", picture: nameOf(2) },
        ],
        steps: [
          { ...one, chapter: "Frame", counts: { A: 1 }, hold },
          { ...two, chapter: "Lid", counts: { B: 1 } },
          { ...three, chapter: "Lid" },
        ],
      },
    };
    made.offered[0] = { ...first, kept: counted };
    const wider = {
      ...design,
      objects: { ...design.objects, b: rect("b", 150, 12) },
    } as unknown as Document;
    const workspace = { ...made.workspace, history: new History(wider) };
    const result = (await edit.run(workspace, {
      language: "de",
      steps: [{ op: "change", step: 1, chapter: "Rahmen" }],
    } as never)) as { outdated?: string };
    assert.match(
      result.outdated ?? "",
      /^The design changed since this guide was made: Part b B has another size./,
    );
    const now = made.offered[1]?.kept.source;
    assert.deepEqual(now?.chapters, [
      { title: "Rahmen", picture: nameOf(1) },
      { title: "Lid", picture: nameOf(2) },
    ]);
    assert.equal(
      now?.steps[0]?.hold,
      "Teil A hält erst, wenn Teil B sitzt: halte es bis dahin fest.",
    );
    // B goes on before A now, so that nothing waits any more.
    const moved = await edit.run(made.workspace, {
      steps: [{ op: "move", step: 1, to: 3 }],
    } as never);
    assert.equal("outdated" in (moved as object), false);
    assert.equal(made.offered[2]?.kept.source.steps[2]?.hold, undefined);
  });

  it("refuses a step with more letters than one holds", async () => {
    assert.ok(edit);
    const made = await guided();
    await assert.rejects(
      async () =>
        edit.run(made.workspace, {
          steps: [{ op: "change", step: 1, parts: Array(27).fill("A") }],
        } as never),
      /Step 1 takes parts of more than 26 letters/,
    );
  });

  it("changes the texts and the steps of the newest guide, one change after another, as a new version", async () => {
    assert.ok(edit);
    assert.equal(edit.readOnly, true);
    const made = await guided();
    const result = await edit.run(made.workspace, {
      subtitle: "",
      intro: "A box for pens.",
      language: "de",
      difficulty: "easy",
      finish: "",
      steps: [
        { op: "change", step: 1, text: "Lay A flat.", tip: "" },
        { op: "move", step: 3, to: 1 },
        {
          op: "add",
          after: 3,
          text: "Glue.",
          parts: ["A", "B"],
          pictures: [photo(4)],
          warning: "Sticky.",
        },
        { op: "remove", step: 2 },
      ],
    } as never);
    assert.deepEqual(result, {
      file: "/chat/guides/2/Box.pdf",
      from: "/chat/guides/1/Box.pdf",
      steps: 3,
    });
    const now = made.offered[1];
    assert.ok(now);
    const source = now.kept.source;
    assert.equal(source.title, "Box");
    assert.equal(source.subtitle, undefined);
    assert.equal(source.intro, "A box for pens.");
    assert.equal(source.language, "de");
    assert.equal(source.time, "1 h");
    assert.equal(source.difficulty, "easy");
    assert.equal(source.finish, undefined);
    assert.equal(source.cover, nameOf(1));
    assert.deepEqual(source.steps, [
      {
        text: "Wait.",
        parts: [],
        pictures: [nameOf(3), nameOf(6)],
        warning: "Hot.",
      },
      { text: "Put B in.", parts: ["B"], pictures: [nameOf(2)] },
      {
        text: "Glue.",
        parts: ["A", "B"],
        pictures: [nameOf(4)],
        warning: "Sticky.",
      },
    ]);
    // The pictures of the guide it came from, and the new one of the chat.
    assert.deepEqual(
      [...now.kept.pictures.keys()].sort(),
      [nameOf(1), nameOf(2), nameOf(3), nameOf(4), nameOf(6)].sort(),
    );
    assert.match(
      now.html,
      /<div class="progress">Schritt 3 von \d+<\/div><div class="do"><p>Glue\.<\/p>/,
    );
  });

  it("takes a guide by its file or its name, a new title, tools and cover; an empty picture the whole design", async () => {
    assert.ok(edit);
    const made = await guided();
    await edit.run(made.workspace, {
      guide: "Box",
      title: "Box 2",
      tools: [],
      picture: photo(5),
    } as never);
    const renamed = made.offered[1]?.kept.source;
    assert.equal(made.offered[1]?.name, "Box 2.pdf");
    assert.equal(renamed?.title, "Box 2");
    assert.deepEqual(renamed?.tools, []);
    assert.equal(renamed?.cover, nameOf(5));
    await edit.run(made.workspace, {
      guide: "/chat/guides/1/Box.pdf",
      picture: "",
    } as never);
    assert.equal(made.offered[2]?.kept.source.cover, null);
    assert.equal(made.offered[2]?.kept.source.title, "Box");
    await edit.run(made.workspace, {
      guide: "Box 2.pdf",
      time: "",
    } as never);
    assert.equal(made.offered[3]?.kept.source.title, "Box 2");
    assert.equal(made.offered[3]?.kept.source.time, undefined);
  });

  it("takes of the new pictures of a slideshow only those that the user chose or named", async () => {
    assert.ok(edit);
    const made = await guided();
    const workspace: Workspace = {
      ...made.workspace,
      chosen: (file) => (file === photo(7) || file === photo(8) ? false : null),
      said: (words) => "nimm den siebten".includes(words.toLowerCase()),
    };
    await assert.rejects(
      async () =>
        edit.run(workspace, {
          picture: photo(7),
          steps: [{ op: "change", step: 2, pictures: [photo(8)] }],
        } as never),
      /The user hasn't chosen these pictures \(\S+7\.png, \S+8\.png\): .* named them or told you/,
    );
    // Words alone change nothing, and a picture that the user sent goes as ever.
    await assert.rejects(
      async () => edit.run(workspace, { said: "nimm den siebten" } as never),
      /Nothing to change: /,
    );
    await edit.run(workspace, {
      picture: photo(7),
      said: "den siebten",
    } as never);
    assert.equal(made.offered[1]?.kept.source.cover, nameOf(7));
    await edit.run(workspace, { picture: photo(9) } as never);
    assert.equal(made.offered[2]?.kept.source.cover, nameOf(9));
  });

  it("refuses where it can't edit, and says why", async () => {
    assert.ok(edit);
    const refused = async (
      workspace: Workspace,
      args: Record<string, unknown>,
      message: RegExp,
    ) =>
      assert.rejects(async () => edit.run(workspace, args as never), {
        name: "DocumentError",
        message,
      });
    const bare = chat();
    await refused(
      { ...bare.workspace, guides: undefined },
      { title: "Box" },
      /^This client edits no guide: only the chat of Promptline does\.$/,
    );
    await refused(
      { ...bare.workspace, offerGuide: undefined },
      { title: "Box" },
      /^This client edits no guide/,
    );
    await refused(
      bare.workspace,
      { title: "Box" },
      /^The chat has no guide to edit: make one with make_assembly_guide\.$/,
    );
    const made = await guided();
    await refused(made.workspace, { guide: "Box" }, /^Nothing to change: /);
    await refused(
      made.workspace,
      { guide: "Lid", title: "Lid" },
      /^The chat has no guide Lid; its guides are Box\.pdf\.$/,
    );
    await refused(
      {
        ...made.workspace,
        guides: {
          list: made.workspace.guides?.list ?? (() => []),
          read: () => null,
        },
      },
      { title: "Lid" },
      /^The guide Box\.pdf is gone with its files, as after Promptline started again: make it anew with make_assembly_guide\.$/,
    );
    await refused(
      made.workspace,
      {
        steps: [
          { op: "remove", step: 1 },
          { op: "remove", step: 1 },
          { op: "remove", step: 1 },
        ],
      },
      /^A guide has 1 to 60 steps; the changes leave 0\.$/,
    );
    await refused(
      made.workspace,
      { steps: [{ op: "change", step: 9, text: "x" }] },
      /^Change 1 \(change\) needs step from 1 to 3/,
    );
    // The rules of make_assembly_guide: parts it has, a picture of each step itself.
    await refused(
      made.workspace,
      {
        steps: [{ op: "change", step: 2, parts: ["Q"], pictures: [photo(1)] }],
      },
      /^The steps name parts that the guide hasn't: Q; its parts are A, B\. Step 1, 2 shows only pictures that other steps show too/,
    );
    // A picture of the guide it came from that is gone with its files.
    made.lost.add(nameOf(2));
    await refused(
      made.workspace,
      { title: "Box again" },
      /^The pictures of the guide are gone with its files, as after Promptline started again: /,
    );
    assert.equal(made.offered.length, 1);
  });
});
