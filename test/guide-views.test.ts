// The 3D pictures of an assembly guide, which make_assembly_guide and edit_assembly_guide
// draw for the views of its steps in the same call, by the checks of render_3d.
import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { attachedFiles } from "../src/main/attached.ts";
import { savedGuide } from "../src/main/guide-edit.ts";
import { guidePictureName, type KeptGuide } from "../src/main/guide-pdf.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { ToolImage, Workspace } from "../src/main/mcp/workspace.ts";
import type { StillsRequest } from "../src/main/stills.ts";
import { updatedText } from "../src/renderer/guide-editor.ts";
import {
  type GuideSource,
  type GuideStepSource,
  guideSourceFrom,
} from "../src/shared/assembly-guide.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";
import type { Operation } from "../src/shared/document/operations.ts";
import {
  guideOrder,
  keptView,
  partsNow,
  stepNow,
  viewAgain,
} from "../src/shared/guide-update.ts";
import { textOf } from "../src/shared/i18n.ts";
import type { StillPlan } from "../src/shared/solid/stills.ts";
import { assembledBox, BOX_PARTS } from "./solidcraft-fakes.ts";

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

const photo = (n: number) => `/chat/7/Foto-${n}.png`;
/** The name of a picture of the chat in a guide. */
const nameOf = (n: number) =>
  guidePictureName(png(path.resolve(photo(n))), "png");

/** The JPEG that the window draws of a plan: the same plan, the same picture. */
const jpegOf = (plan: StillPlan) =>
  new Uint8Array([0xff, 0xd8, ...Buffer.from(JSON.stringify(plan))]);
/** The name of the picture of a plan in a guide. */
const drawnName = (plan: StillPlan | undefined) => {
  assert.ok(plan);
  return guidePictureName(jpegOf(plan), "jpeg");
};

/**
 * A chat with pictures 1 to 6 and a window that draws the pictures of the views, or
 * says why not; it keeps each picture as a file and each guide offered, and reads them.
 */
function chat(
  document: Document = assembledBox(),
  more: Partial<Workspace> = {},
  why: string | null = null,
) {
  const attached = attachedFiles((file) => png(file));
  for (let n = 1; n <= 6; n += 1) {
    attached.add(photo(n));
  }
  const asked: StillsRequest[] = [];
  const kept: Uint8Array[] = [];
  const offered: { file: string; html: string; kept: KeptGuide }[] = [];
  const workspace: Workspace = {
    history: new History(document),
    client: "Claude Code",
    changed: () => {},
    attachment: attached.read,
    stills: async (request) => {
      asked.push(request);
      return why === null
        ? { pictures: request.plans.map(jpegOf), sheet: new Uint8Array([9]) }
        : { unavailable: why };
    },
    keep: (bytes, type) => {
      assert.equal(type, "image/jpeg");
      kept.push(bytes);
      return `/chat/tool/still-${kept.length}.jpg`;
    },
    offerGuide: async (html, name, guide) => {
      assert.ok(guide);
      const file = `/chat/guides/${offered.length + 1}/${name}`;
      offered.push({ file, html, kept: guide });
      return file;
    },
    guides: {
      list: () => offered.map(({ file }) => ({ file, name: "Box.pdf" })),
      read: (file) => {
        const found = offered.find((each) => each.file === file);
        return found
          ? {
              source: found.kept.source,
              picture: (name) => found.kept.pictures.get(name) ?? null,
            }
          : null;
      },
    },
    ...more,
  };
  return { workspace, asked, kept, offered };
}

/** A tool's answer with the sheet of the views, and what its text says. */
function sheetOf(answer: unknown) {
  const image = answer as ToolImage;
  assert.equal(image.type, "image/jpeg");
  assert.deepEqual([...image.image], [9]);
  return { files: image.files, text: JSON.parse(image.text) };
}

/** The steps of a box of three parts, as the agent gives them: views, and a photo. */
const BOX_STEPS = [
  { text: "Lay the bottom down.", view: { focus: [1] } },
  {
    text: "Put the front on.",
    view: { focus: [2] },
    pictures: [photo(1)],
  },
  { text: "Put the lid on.", view: { focus: [3] } },
];

describe("the views of the steps of an assembly guide", () => {
  it("are drawn in one call, each picture first among those of its step, the parts so far by the order of place_parts", async () => {
    assert.ok(make);
    const { workspace, asked, kept, offered } = chat();
    const answer = await make.run(workspace, {
      title: "Box",
      steps: [
        ...BOX_STEPS,
        { text: "Sand the edges.", pictures: [photo(2)] },
        { text: "Look at it apart.", view: { apart: true } },
        {
          text: "Check the bottom from the front.",
          view: { parts: 2, focus: [1], look: "front", lift: false },
        },
      ],
    } as never);
    // One call of the window for all five views and the piece for the cover, at the size
    // of a guide.
    assert.equal(asked.length, 1);
    const [request] = asked;
    assert.ok(request);
    assert.deepEqual([request.width, request.height], [1600, 1200]);
    assert.deepEqual(
      request.plans.map((plan) => [plan.shown, plan.focus]),
      [
        [["bottom"], ["bottom"]],
        [["bottom", "front"], ["front"]],
        [["bottom", "front", "lid"], ["lid"]],
        [["bottom", "front", "lid"], []],
        [["bottom", "front"], ["bottom"]],
        [["bottom", "front", "lid"], []],
      ],
    );
    // The new parts lifted with their arrows, unless the view says otherwise.
    assert.deepEqual(Object.keys(request.plans[1]?.moves ?? {}), ["front"]);
    assert.deepEqual(request.plans[4]?.moves, {});
    assert.equal(Object.keys(request.plans[3]?.moves ?? {}).length, 3);
    assert.ok(request.model.parts.some((part) => part.front !== null));
    // Each picture kept as a file of the chat, and in the guide first of its step.
    assert.equal(kept.length, 6);
    const [first] = offered;
    assert.ok(first);
    const plans = request.plans;
    assert.deepEqual(
      first.kept.source.steps.map((step) => step.pictures),
      [
        [drawnName(plans[0])],
        [drawnName(plans[1]), nameOf(1)],
        [drawnName(plans[2])],
        [nameOf(2)],
        [drawnName(plans[3])],
        [drawnName(plans[4])],
      ],
    );
    assert.deepEqual(
      first.kept.pictures.get(drawnName(plans[0])),
      jpegOf(plans[0] as StillPlan),
    );
    assert.equal(
      first.html.match(/<img src="data:image\/jpeg;base64,/g)?.length,
      6,
    );
    // The finished piece in 3D, all closed and in its place, on the cover.
    assert.equal(first.kept.source.cover, null);
    assert.equal(first.kept.source.piece, drawnName(plans[5]));
    assert.deepEqual(request.plans[5]?.moves, {});
    // The agent sees the sheet of the views, and which step each picture is.
    const { files, text } = sheetOf(answer);
    assert.deepEqual(files, [
      "/chat/tool/still-1.jpg",
      "/chat/tool/still-2.jpg",
      "/chat/tool/still-3.jpg",
      "/chat/tool/still-4.jpg",
      "/chat/tool/still-5.jpg",
      "/chat/tool/still-6.jpg",
    ]);
    assert.equal(text.file, "/chat/guides/1/Box.pdf");
    assert.equal(text.steps, 6);
    assert.deepEqual(
      text.pictures.map(
        (picture: { step: number; file: string; parts: number }) => [
          picture.step,
          picture.file,
          picture.parts,
        ],
      ),
      [
        [1, "/chat/tool/still-1.jpg", 1],
        [2, "/chat/tool/still-2.jpg", 2],
        [3, "/chat/tool/still-3.jpg", 3],
        [5, "/chat/tool/still-4.jpg", 3],
        [6, "/chat/tool/still-5.jpg", 2],
        [undefined, "/chat/tool/still-6.jpg", 3],
      ],
    );
    assert.deepEqual(text.pictures[1].new, ["Front"]);
    assert.equal(text.pictures[3].new, undefined);
    assert.equal(text.pictures[5].cover, true);
    assert.match(text.note, /the 6 pictures of the views small, numbered/);
  });

  it("go without the piece on a cover with a picture of its own, and a guide without views draws the piece alone", async () => {
    assert.ok(make);
    const own = chat();
    await make.run(own.workspace, {
      title: "Box",
      picture: photo(3),
      steps: BOX_STEPS,
    } as never);
    assert.equal(own.asked[0]?.plans.length, 3);
    assert.equal(own.offered[0]?.kept.source.piece, undefined);
    assert.equal(own.offered[0]?.kept.source.cover, nameOf(3));
    const steps = [{ text: "Put it together.", pictures: [photo(1)] }];
    const alone = chat();
    await make.run(alone.workspace, { title: "Box", steps } as never);
    assert.deepEqual(
      alone.asked.map((request) => request.plans.length),
      [1],
    );
    assert.equal(
      alone.offered[0]?.kept.source.piece,
      drawnName(alone.asked[0]?.plans[0]),
    );
    // Without the window, or a window that draws none, the parts on their plates.
    for (const other of [
      chat(assembledBox(), { stills: undefined }),
      chat(assembledBox(), {}, "WebGL isn't available"),
      chat({ ...assembledBox(), assembly: undefined } as unknown as Document),
    ]) {
      await make.run(other.workspace, { title: "Box", steps } as never);
      assert.equal(other.offered[0]?.kept.source.piece, undefined);
      assert.match(other.offered[0]?.kept.source.design ?? "", /id="bottom"/);
    }
  });

  it("are drawn without the engravings only by the user's words, and say it of one view", async () => {
    assert.ok(make);
    const words = "bitte ohne die Gravuren";
    const { workspace, asked } = chat(assembledBox(), {
      said: (said) => said === words,
    });
    const answer = await make.run(workspace, {
      title: "Box",
      bare: words,
      picture: photo(1),
      steps: [{ text: "Put the box together.", view: { focus: [1, 2, 3] } }],
    } as never);
    assert.ok(
      asked[0]?.model.parts.every(
        (part) => part.front === null && part.back === null,
      ),
    );
    assert.match(sheetOf(answer).text.note, /shows the picture of the view/);
  });

  it("refuse the guide with every other reason at once, before the window draws", async () => {
    assert.ok(make);
    const { workspace, asked, offered } = chat(assembledBox(), {
      stills: undefined,
    });
    await assert.rejects(
      async () =>
        make.run(workspace, {
          title: "Box",
          bare: "no engravings at all",
          steps: [
            { text: "Lay the bottom down.", view: { focus: [1] } },
            { text: "Put the front on.", view: { parts: 1, focus: [2] } },
            { text: "Again.", view: { focus: [1] } },
            {
              text: "Put the lid on.",
              view: { focus: [4] },
              pictures: [photo(1), photo(2), photo(3), photo(4)],
            },
            { text: "Wait." },
          ],
        } as never),
      {
        name: "DocumentError",
        message: new RegExp(
          [
            "^The guide waits for 6 things, which all need mending before you call it again: ",
            "\\(1\\) Step 5 has no picture, .*",
            "\\(2\\) Step 4 has more than 4 pictures with the picture of its view, which comes first: give it 3 pictures at most beside its view\\. ",
            "\\(3\\) This client draws no 3D pictures: the window of Promptline does\\. ",
            "\\(4\\) The focus lies beyond the parts shown: step 2 names part 2, step 4 names part 4, which it doesn't show\\. Give parts at least as many as the last part of focus; the model has 3\\. ",
            '\\(5\\) The user didn\'t write "no engravings at all" in the chat\\. .*',
            "\\(6\\) Step 1, 3 shows only pictures that other steps show too, .*; two steps with the same view show the same picture\\.$",
          ].join(""),
        ),
      },
    );
    assert.deepEqual(asked, []);
    assert.deepEqual(offered, []);
  });

  it("refuse a model that isn't whole once, a design without parts, and say why the window drew none", async () => {
    assert.ok(make);
    // The lid neither placed nor left out: the guide and its views wait for the same.
    const { front, bottom } = BOX_PARTS;
    const open = {
      ...assembledBox(null),
      assembly: { parts: { front, bottom } },
    } as Document;
    await assert.rejects(
      async () =>
        make.run(chat(open).workspace, {
          title: "Box",
          steps: [{ text: "Lay the bottom down.", view: { focus: [1] } }],
        } as never),
      (error: Error) =>
        error.message.startsWith(
          "The guide waits until the model is the whole piece",
        ) && !error.message.includes("(1)"),
    );
    await assert.rejects(
      async () =>
        make.run(chat(createDocument()).workspace, {
          title: "Box",
          steps: [{ text: "Lay it down.", view: {} }],
        } as never),
      {
        message:
          "The laser cuts no part out of the design yet: a part is a closed outline on a shown layer that cuts, as list_parts lists them.",
      },
    );
    const late = chat(assembledBox(), {}, "WebGL isn't available");
    await assert.rejects(
      async () =>
        make.run(late.workspace, { title: "Box", steps: BOX_STEPS } as never),
      { message: "The 3D pictures weren't drawn: WebGL isn't available." },
    );
    assert.deepEqual(late.offered, []);
  });
});

describe("the views of edit_assembly_guide", () => {
  /** A guide of the box made with views, in a chat that edits it. */
  async function guided(more: Partial<Workspace> = {}) {
    assert.ok(make);
    const made = chat(assembledBox(), more);
    await make.run(made.workspace, { title: "Box", steps: BOX_STEPS } as never);
    return made;
  }

  it("draw a step's picture anew in place of its first, or before the pictures given, and of a new step", async () => {
    assert.ok(edit);
    const { workspace, asked, offered } = await guided();
    const answer = await edit.run(workspace, {
      steps: [
        { op: "change", step: 2, view: { focus: [2], look: "left" } },
        {
          op: "change",
          step: 1,
          view: { focus: [1], look: "top" },
          pictures: [photo(3)],
        },
        {
          op: "add",
          after: 3,
          text: "Open the lid.",
          view: { pose: [{ joint: "Lid", at: "max" }] },
        },
        { op: "change", step: 3, text: "Put the lid on top." },
      ],
    } as never);
    // One call of the window for the three views of the changes.
    assert.equal(asked.length, 2);
    const plans = asked[1]?.plans ?? [];
    assert.deepEqual(
      plans.map((plan) => plan.shown.length),
      [2, 1, 3],
    );
    assert.deepEqual(plans[2]?.pose, { Lid: 110 });
    const made = asked[0]?.plans ?? [];
    assert.deepEqual(
      offered[1]?.kept.source.steps.map((step) => step.pictures),
      [
        [drawnName(plans[1]), nameOf(3)],
        [drawnName(plans[0]), nameOf(1)],
        [drawnName(made[2])],
        [drawnName(plans[2])],
      ],
    );
    assert.equal(offered[1]?.kept.source.steps[2]?.text, "Put the lid on top.");
    const { files, text } = sheetOf(answer);
    assert.equal(files?.length, 3);
    assert.deepEqual(
      text.pictures.map((picture: { change: number }) => picture.change),
      [1, 2, 3],
    );
    assert.deepEqual(
      [text.file, text.from, text.steps],
      ["/chat/guides/2/Box.pdf", "/chat/guides/1/Box.pdf", 4],
    );
  });

  it("refuse a view that shows what another step shows, too many pictures, a client without the window and a few words alone", async () => {
    assert.ok(edit);
    const { workspace, offered } = await guided();
    // The picture of the first step again, drawn: two steps show only it.
    await assert.rejects(
      async () =>
        edit.run(workspace, {
          steps: [{ op: "change", step: 3, view: { focus: [1] } }],
        } as never),
      { message: /^Step 1, 3 shows only pictures that other steps show too/ },
    );
    await assert.rejects(
      async () =>
        edit.run(workspace, {
          steps: [
            {
              op: "change",
              step: 2,
              view: { focus: [2], look: "top" },
              pictures: [photo(1), photo(2), photo(3), photo(4)],
            },
          ],
        } as never),
      {
        message:
          /^Step 2 has more than 4 pictures with the picture of its view/,
      },
    );
    await assert.rejects(
      async () =>
        edit.run({ ...workspace, stills: undefined }, {
          steps: [{ op: "change", step: 1, view: { focus: [1] } }],
        } as never),
      {
        name: "DocumentError",
        message:
          "This client draws no 3D pictures: the window of Promptline does.",
      },
    );
    await assert.rejects(
      async () =>
        edit.run({ ...workspace, keep: undefined }, {
          steps: [{ op: "change", step: 1, view: { focus: [5] } }],
        } as never),
      {
        message:
          /^The views wait for 2 things, .*\(1\) This client draws no 3D pictures.*\(2\) The focus lies beyond the parts shown: change 1 names part 5/,
      },
    );
    await assert.rejects(
      async () =>
        edit.run(workspace, { bare: "without the engravings" } as never),
      { message: /^Nothing to change: / },
    );
    assert.equal(offered.length, 1);
  });
});

describe("the 3D pictures of render_3d", () => {
  it("name every reason at once", async () => {
    const render = TOOLS.find((tool) => tool.name === "render_3d");
    assert.ok(render);
    await assert.rejects(
      async () =>
        render.run(chat(assembledBox(), { stills: undefined }).workspace, {
          title: "Box",
          pictures: [{ focus: [9] }],
        } as never),
      {
        message:
          /^The pictures wait for 2 things, which all need mending before you call it again: \(1\) This client draws no 3D pictures: .* \(2\) The focus lies beyond the parts shown: picture 1 names part 9/,
      },
    );
  });
});

/**
 * The box with its parts placed in another order: the bottom, the lid, which holds
 * only once the front is on, and the front; or with places of its own.
 */
function boxInOrder(places: Partial<typeof BOX_PARTS> = {}): Document {
  const { bottom, front, lid } = { ...BOX_PARTS, ...places };
  return {
    ...assembledBox(null),
    assembly: { parts: { bottom, lid, front } as typeof BOX_PARTS },
  };
}

/** Why make_assembly_guide refuses a guide, all its reasons. */
async function refusedWith(
  document: Document,
  args: Record<string, unknown>,
): Promise<string> {
  assert.ok(make);
  try {
    await make.run(chat(document).workspace, {
      title: "Box",
      ...args,
    } as never);
  } catch (error) {
    return (error as Error).message;
  }
  assert.fail("The guide was made.");
}

describe("the steps of an assembly guide by their views", () => {
  it("name the parts that each puts on, count them, and say what to hold until a later part holds it", async () => {
    assert.ok(make);
    const { workspace, offered } = chat(boxInOrder());
    const answer = await make.run(workspace, {
      title: "Box",
      language: "de",
      steps: [
        { text: "Lay the bottom down.", view: { focus: [1] } },
        { text: "Hold the lid over it.", view: { focus: [2] } },
        { text: "Put the front on.", parts: ["C", "A"], view: { focus: [3] } },
      ],
    } as never);
    const source = offered[0]?.kept.source;
    assert.deepEqual(
      source?.steps.map(({ parts, counts, hold }) => ({ parts, counts, hold })),
      [
        { parts: ["A"], counts: { A: 1 }, hold: undefined },
        {
          parts: ["B"],
          counts: { B: 1 },
          hold: "Teil B hält erst, wenn Teil C sitzt: halte es bis dahin fest.",
        },
        // The bottom, which it names besides, lies there from the first step.
        { parts: ["C", "A"], counts: { C: 1 }, hold: undefined },
      ],
    );
    // The agent learns which steps say what to hold.
    assert.deepEqual(sheetOf(answer).text.holds, [
      {
        step: 2,
        hold: "Teil B hält erst, wenn Teil C sitzt: halte es bis dahin fest.",
      },
    ]);
    const html = offered[0]?.html ?? "";
    assert.match(
      html,
      /<div class="note hold"><b>Festhalten<\/b><span>Teil B hält erst/,
    );
    assert.match(html, /<div class="use before"><span class="letter">A</);
    assert.match(html, /<span class="many">1×<\/span>/);
    assert.match(html, /<div class="progress">Schritt 3 von 3<\/div>/);
  });

  it("show each chapter as its last step leaves the piece, and turn a look that shows edges alone", async () => {
    assert.ok(make);
    const { workspace, asked, offered } = chat();
    const answer = await make.run(workspace, {
      title: "Box",
      steps: [
        {
          text: "Lay the bottom down.",
          chapter: "Body",
          view: { focus: [1] },
        },
        // From above, the front is a line on the bottom.
        { text: "Put the front on.", view: { focus: [2], look: "top" } },
        { text: "Let it dry.", pictures: [photo(1)] },
        { text: "Put the lid on.", chapter: "Lid", view: { focus: [3] } },
        { text: "Sand it.", chapter: "Finish", pictures: [photo(2)] },
      ],
    } as never);
    const [request] = asked;
    // The three views, the piece for the cover, and the two chapters with a view.
    assert.deepEqual(
      request?.plans.map((plan) => plan.shown.length),
      [1, 2, 3, 3, 2, 3],
    );
    const plans = request?.plans ?? [];
    assert.notEqual(plans[1]?.pitch, Math.PI / 2);
    assert.equal(plans[1]?.edgeOn, false);
    const source = offered[0]?.kept.source;
    assert.deepEqual(source?.chapters, [
      { title: "Body", picture: drawnName(plans[4]) },
      { title: "Lid", picture: drawnName(plans[5]) },
    ]);
    assert.deepEqual(
      source?.steps.map((step) => step.chapter),
      ["Body", "Body", "Body", "Lid", "Finish"],
    );
    const { text } = sheetOf(answer);
    assert.deepEqual(text.turned, [{ step: 2, look: "top" }]);
    assert.equal(text.pictures[4].chapter, "Body");
    // An edit looks from where it is asked to, as the user wants that picture.
    assert.ok(edit);
    await edit.run(workspace, {
      steps: [{ op: "change", step: 2, view: { focus: [2], look: "top" } }],
    } as never);
    assert.equal(asked[1]?.plans[0]?.pitch, Math.PI / 2);
    // With a picture of its own on the cover, the chapters come right after the views.
    const own = chat();
    await make.run(own.workspace, {
      title: "Box",
      picture: photo(3),
      steps: [
        { text: "Body.", chapter: "Body", view: { focus: [1, 2] } },
        { text: "Lid.", chapter: "Lid", view: { focus: [3] } },
      ],
    } as never);
    assert.deepEqual(own.offered[0]?.kept.source.chapters, [
      { title: "Body", picture: drawnName(own.asked[0]?.plans[2]) },
      { title: "Lid", picture: drawnName(own.asked[0]?.plans[3]) },
    ]);
  });

  it("tell nothing of a view that looks again, or of one of the whole piece", async () => {
    assert.ok(make);
    const { workspace, offered } = chat(boxInOrder());
    await make.run(workspace, {
      title: "Box",
      steps: [
        { text: "Lay the bottom down.", view: { focus: [1] } },
        { text: "Hold the lid over it.", view: { focus: [2] } },
        {
          text: "Look at both from the front.",
          view: { parts: 2, focus: [1, 2], look: "front", lift: false },
        },
        { text: "Put the front on.", view: { focus: [3] } },
      ],
    } as never);
    assert.deepEqual(
      offered[0]?.kept.source.steps.map((step) => [
        step.counts,
        step.hold !== undefined,
      ]),
      [
        [{ A: 1 }, false],
        [{ B: 1 }, true],
        [undefined, false],
        [{ C: 1 }, false],
      ],
    );
    const whole = chat(boxInOrder());
    await make.run(whole.workspace, {
      title: "Box",
      picture: photo(1),
      steps: [{ text: "Look at it.", view: {} }],
    } as never);
    assert.deepEqual(whole.offered[0]?.kept.source.steps[0]?.parts, []);
    assert.equal(whole.offered[0]?.kept.source.steps[0]?.counts, undefined);
  });

  it("refuse a step that doesn't name all that it puts on, and a part that nothing holds", async () => {
    const message = await refusedWith(
      boxInOrder({ lid: { at: [0, 60, 90], facing: "up", turn: 0 } }),
      {
        steps: [
          { text: "Lay the bottom down.", view: { focus: [1] } },
          { text: "Hold the lid.", parts: ["A"], view: { focus: [2] } },
          { text: "Put the front on.", view: { focus: [3] } },
        ],
      },
    );
    assert.match(
      message,
      /Step 2 puts on Lid B \(part 2\) new, which its parts don't name: name them, or leave its parts out, and the guide takes them from its view\./,
    );
    assert.match(
      message,
      /Step 2 puts on Lid B \(part 2\), which nothing holds, also once all the parts are on: place it where it touches what holds it, with place_parts\./,
    );
    // The lid in the air lies wrong as well, as the fit finds it.
    assert.match(
      message,
      /The guide waits while parts lie wrong, as its pictures would show them and the piece wouldn't go together: Lid: it touches no other part\..* Place them right with place_parts/,
    );
  });

  it("refuse parts that no step puts on, a part put on twice, and parts that no step takes", async () => {
    // The bottom and the front as one part, A, which no step puts on whole.
    const parts = [
      { name: "Shell", ids: ["bottom", "front"] },
      { name: "Lid", ids: ["lid"] },
    ];
    const unput = await refusedWith(assembledBox(), {
      parts,
      steps: [
        { text: "Put the lid on.", view: { parts: 3, focus: [3] } },
        { text: "Look again.", view: { focus: [3] } },
      ],
    });
    assert.match(
      unput,
      /No step puts on Shell A \(parts 1–2\): give each a step whose view has it in focus, .*; a copy of the piece that the guide shows once, as a plate cuts several, leave out with leave_out of place_parts\./,
    );
    assert.match(
      unput,
      /Step 2 puts on Lid B \(part 3\), which the picture of step 1 shows in place already: put each part on in one step/,
    );
    // Parts that forget the lid, which the model has, by its own name.
    const forgotten = await refusedWith(assembledBox(), {
      parts: [{ name: "Shell", ids: ["bottom", "front"] }],
      steps: [
        { text: "Lay it down.", parts: ["A"], pictures: [photo(1)] },
        { text: "Put the lid on.", view: { focus: [3] } },
      ],
    });
    assert.match(
      forgotten,
      /The parts of the guide leave out Lid \(part 3\), which the model has: add each to a part of parts, or leave it out of the build with leave_out of place_parts, with why\./,
    );
    const named = await refusedWith(assembledBox(), {
      steps: [
        { text: "Lay the bottom down.", parts: ["A"], pictures: [photo(1)] },
      ],
    });
    assert.match(
      named,
      /No step takes Lid B, Front C: give each part a step that takes it, or leave it out of parts\./,
    );
  });

  it("refuse parts that lie inside each other, as the fit finds them", async () => {
    const message = await refusedWith(assembledBox(null), {
      steps: [{ text: "Put it together.", view: { focus: [1, 2, 3] } }],
    }).catch(() => "");
    assert.equal(message, "");
    const sunk = await refusedWith(
      {
        ...assembledBox(null),
        assembly: {
          parts: {
            ...BOX_PARTS,
            front: { at: [0, 0, 41], facing: "front", turn: 0 },
            lid: { at: [0, 60, 44], facing: "up", turn: 0 },
          },
        },
      },
      { steps: [{ text: "Put it together.", view: { focus: [1, 2, 3] } }] },
    );
    assert.match(
      sunk,
      /^The guide waits while parts lie wrong, as its pictures would show them and the piece wouldn't go together: Bottom: \d+ mm of its fingers and edges lie inside another part\. Front: \d+ mm of its fingers and edges lie inside another part\. Place them right with place_parts, whose fit says the same without a build\.$/,
    );
  });

  it("count the parts of a view that an edit draws anew, and say what to hold", async () => {
    assert.ok(make);
    assert.ok(edit);
    const { workspace, offered } = chat(boxInOrder());
    await make.run(workspace, {
      title: "Box",
      steps: [
        { text: "Lay the bottom down.", view: { focus: [1] } },
        { text: "Put the lid and the front on.", view: { focus: [2, 3] } },
      ],
    } as never);
    assert.deepEqual(offered[0]?.kept.source.steps[1]?.counts, { B: 1, C: 1 });
    await edit.run(workspace, {
      steps: [
        { op: "change", step: 2, view: { focus: [2] } },
        {
          op: "add",
          after: 2,
          text: "Put the front on.",
          view: { focus: [3] },
        },
      ],
    } as never);
    assert.deepEqual(
      offered[1]?.kept.source.steps.map(({ parts, counts, hold }) => ({
        parts,
        counts,
        hold,
      })),
      [
        { parts: ["A"], counts: { A: 1 }, hold: undefined },
        {
          parts: ["B", "C"],
          counts: { B: 1 },
          hold: "Part B holds only once part C is on: hold it until then.",
        },
        { parts: ["C"], counts: { C: 1 }, hold: undefined },
      ],
    );
    await assert.rejects(
      async () =>
        edit.run(workspace, {
          steps: [
            { op: "change", step: 3, parts: ["A"], view: { focus: [3] } },
          ],
        } as never),
      {
        message:
          /Change 1 puts on Front C \(part 3\) new, which its parts don't name/,
      },
    );
  });
});

describe("a guide brought to the design of now", () => {
  const STEPS = [
    {
      text: "Lay the bottom down.",
      chapter: "Body",
      tip: "On a flat table.",
      view: { focus: [1] },
    },
    {
      text: "Put the front on.",
      view: { focus: [2], look: "left" },
      pictures: [photo(1)],
    },
    {
      text: "Put the lid on.",
      chapter: "Lid",
      view: { focus: [3], pose: [{ joint: "Lid", at: "max" }], lift: false },
    },
    { text: "Sand it.", pictures: [photo(2)] },
  ];
  /** A guide of the box, whose design then changes by operations. */
  async function guided(
    operations: readonly Operation[],
    document?: Document,
    more: Partial<Workspace> = {},
  ) {
    assert.ok(make);
    const made = chat(document, more);
    await make.run(made.workspace, { title: "Box", steps: STEPS } as never);
    made.workspace.history.commit({
      label: "Change the box",
      author: { kind: "user" },
      operations,
    });
    const update = async (args: object = {}) => {
      assert.ok(edit);
      const answer = await edit.run(made.workspace, {
        update: true,
        ...args,
      } as never);
      return {
        answer: answer as { updated: string[] } & ToolImage,
        source: made.offered.at(-1)?.kept.source as GuideSource,
        plans: made.asked.at(-1)?.plans ?? [],
      };
    };
    return { ...made, update };
  }
  const wider = (id: string, width: number): Operation => ({
    type: "update-object",
    id,
    patch: { width },
  });

  it("keeps its words, tips, photos and letters, and has the sizes, the plates and the pictures of now", async () => {
    const { offered, update } = await guided([wider("front", 90)]);
    const before = offered[0]?.kept.source as GuideSource;
    const { answer, source, plans } = await update();
    // The three views, the piece for the cover and both chapters, in one call.
    assert.deepEqual(
      plans.map((plan) => plan.shown.length),
      [1, 2, 3, 3, 2, 3],
    );
    assert.deepEqual(
      source.steps.map(({ text, chapter, tip, parts, counts }) => ({
        text,
        chapter,
        tip,
        parts,
        counts,
      })),
      before.steps.map(({ text, chapter, tip, parts, counts }) => ({
        text,
        chapter,
        tip,
        parts,
        counts,
      })),
    );
    assert.deepEqual(
      source.steps.map((step) => step.pictures),
      [
        [drawnName(plans[0])],
        [drawnName(plans[1]), nameOf(1)],
        [drawnName(plans[2])],
        [nameOf(2)],
      ],
    );
    // As the agent asked for them: the lid open in its place, the front from the left.
    assert.deepEqual(plans[2]?.moves, {});
    assert.equal(source.steps[1]?.view?.look, "left");
    assert.deepEqual(source.steps[2]?.view, {
      picture: drawnName(plans[2]),
      focus: ["lid"],
      pose: { Lid: "max" },
      inPlace: true,
    });
    assert.deepEqual(
      source.parts.map(({ letter, name, width }) => [letter, name, width]),
      [
        ["A", "Bottom", 100],
        ["B", "Lid", 100],
        ["C", "Front", 90],
      ].map(([letter, name, width]) => [
        letter,
        name,
        before.parts.find((part) => part.letter === letter)?.name === "Front"
          ? 90
          : width,
      ]),
    );
    assert.notDeepEqual(source.plates, before.plates);
    assert.notEqual(source.design, before.design);
    assert.equal(source.piece, drawnName(plans[3]));
    assert.deepEqual(source.chapters, [
      { title: "Body", picture: drawnName(plans[4]) },
      { title: "Lid", picture: drawnName(plans[5]) },
    ]);
    const said = sheetOf(answer);
    assert.deepEqual(said.text.updated, []);
    assert.equal("outdated" in said.text, false);
    assert.deepEqual(
      said.text.pictures.map(
        ({ step, cover, chapter }: Record<string, unknown>) =>
          step ?? cover ?? chapter,
      ),
      [1, 2, 3, true, "Body", "Lid"],
    );
    // Read again from its file, it is updated as well, and an edit in the same call
    // comes after the update.
    assert.deepEqual(
      guideSourceFrom(JSON.parse(JSON.stringify(source))),
      JSON.parse(JSON.stringify(source)),
    );
    const again = await update({
      steps: [
        { op: "change", step: 2, text: "The front goes on." },
        { op: "change", step: 1, view: { focus: [1], look: "top" } },
      ],
    });
    assert.equal(again.source.steps[1]?.text, "The front goes on.");
    assert.equal(again.source.steps[0]?.view?.look, "top");
    assert.deepEqual(
      sheetOf(again.answer).text.pictures.map(
        (each: { change?: number }) => each.change,
      ),
      [2],
    );
  });

  it("says which steps lost their parts, which parts are new, and what a guide of before keeps", async () => {
    const { workspace, update, offered } = await guided([
      { type: "remove-object", id: "lid" },
      { type: "remove-object", id: "hinge-1" },
      { type: "remove-object", id: "hinge-2" },
      {
        type: "add-object",
        layer: "cut",
        index: 0,
        object: {
          ...(assembledBox().objects.bottom as object),
          id: "shelf",
          name: "Shelf",
          transform: [1, 0, 0, 1, 120, 100],
        } as never,
      },
      {
        type: "set-assembly",
        assembly: {
          parts: {
            bottom: BOX_PARTS.bottom,
            front: BOX_PARTS.front,
            shelf: { at: [0, 60, 6], facing: "up", turn: 0 },
          },
        },
      } as never,
    ]);
    const { answer, source, plans } = await update();
    // The lid's step keeps its words and its old picture, the others go on without it.
    assert.deepEqual(source.steps[2]?.parts, []);
    assert.deepEqual(
      source.steps[2]?.pictures,
      offered[0]?.kept.source.steps[2]?.pictures,
    );
    assert.equal(
      source.parts.some((part) => part.name === "Lid"),
      false,
    );
    assert.equal(plans.length, 4);
    const said = sheetOf(answer).text.updated.join(" ");
    assert.match(
      said,
      /^The parts of step 3 are gone from the design, so it keeps its old picture: remove it,/,
    );
    assert.match(
      said,
      /New in the piece, without a letter and a step: Shelf\./,
    );
    // One made before Promptline kept what each picture shows: only its lists change.
    const kept = offered[0]?.kept as KeptGuide;
    const old = {
      ...kept.source,
      piece: undefined,
      chapters: undefined,
      steps: kept.source.steps.map(({ view: _, ...step }) => step),
    };
    offered.push({
      file: "/chat/guides/9/Box.pdf",
      html: "",
      kept: { ...kept, source: old },
    });
    const plain = await update({ guide: "/chat/guides/9/Box.pdf" });
    assert.equal(plain.source.piece, undefined);
    assert.deepEqual(plain.source.steps[0], old.steps[0]);
    const words = plain.answer.updated.join(" ");
    assert.match(words, /^The parts of step 3 are gone/);
    assert.match(words, /Step 1, 2 keeps the picture of before,/);
    // Two steps without their parts, in the plural.
    workspace.history.commit({
      label: "Nothing left",
      author: { kind: "user" },
      operations: [{ type: "remove-object", id: "front" }],
    });
    assert.match(
      (await update({ guide: "/chat/guides/9/Box.pdf" })).answer.updated[0] ??
        "",
      /step 2, 3 are gone from the design, so they keep their old picture: remove them,/,
    );
  });

  it("waits until every part has a place, and says so in the window", async () => {
    const { update, asked } = await guided([
      {
        type: "set-assembly",
        assembly: { parts: { bottom: BOX_PARTS.bottom } },
      } as never,
    ]);
    const before = asked.length;
    await assert.rejects(update(), /waits until the model is the whole piece/);
    assert.equal(asked.length, before);
  });

  it("builds the piece in the order of its steps, also after one moved", async () => {
    const { workspace, offered, update } = await guided([]);
    const [first] = offered;
    // In the window, the front goes on last: its picture still shows the piece without the lid.
    const from = {
      source: first?.kept.source as GuideSource,
      picture: (name: string) => first?.kept.pictures.get(name) ?? null,
    };
    const steps = from.source.steps.map((step) => ({
      ...step,
      tip: step.tip ?? "",
      warning: "",
      pictures: step.pictures.map((name) => ({ name })),
    }));
    const [bottom, front, lid, sand] = steps as [
      (typeof steps)[0],
      (typeof steps)[0],
      (typeof steps)[0],
      (typeof steps)[0],
    ];
    const saved = savedGuide(
      from,
      {
        from: "",
        title: "Box",
        cover: null,
        steps: [bottom, { ...lid, chapter: "Body" }, front, sand],
      },
      () => null,
    );
    assert.ok("kept" in saved);
    // What each picture shows went with it.
    assert.deepEqual(
      saved.kept.source.steps.map((step) => step.view?.focus),
      [["bottom"], ["lid"], ["front"], undefined],
    );
    await workspace.offerGuide?.("", "Box.pdf", saved.kept);
    const { plans } = await update();
    assert.deepEqual(
      plans.slice(0, 3).map((plan) => plan.shown),
      [["bottom"], ["bottom", "lid"], ["bottom", "lid", "front"]],
    );
  });

  it("turns a blank over as it lies now, and keeps the picture of one with nothing on it", async () => {
    const { offered, update, workspace } = await guided([wider("bottom", 95)], {
      ...assembledBox(),
      plateBacks: [{ plate: 1, flip: "sideways", align: "jig" }],
    } as Document);
    const { source } = await update();
    const before = offered[0]?.kept.source as GuideSource;
    assert.equal(source.steps.length, before.steps.length);
    assert.equal(source.steps[0]?.text, before.steps[0]?.text);
    // The plate is drawn anew, under the same words.
    assert.equal(source.steps[0]?.pictures.length, 1);
    assert.notDeepEqual(source.steps[0]?.pictures, before.steps[0]?.pictures);
    // Nothing left on it, there is nothing to draw: the turn keeps what it showed.
    workspace.history.commit({
      label: "Nothing left",
      author: { kind: "user" },
      operations: Object.keys(workspace.history.document.objects).map((id) => ({
        type: "remove-object" as const,
        id,
      })),
    });
    const kept = offered.at(-1)?.kept as KeptGuide;
    offered.push({
      file: "/chat/guides/9/Box.pdf",
      html: "",
      kept: {
        ...kept,
        source: {
          ...kept.source,
          piece: undefined,
          steps: kept.source.steps.slice(0, 1),
        },
      },
    });
    const emptied = await update({ guide: "/chat/guides/9/Box.pdf" });
    assert.deepEqual(
      emptied.source.steps[0]?.pictures,
      source.steps[0]?.pictures,
    );
  });
});

describe("what the picture of a step shows", () => {
  const order = ["a", "b", "c", "d"];

  it("is kept by the parts, and asked again by their places of now", () => {
    const whole = keptView({}, order, "p.jpg");
    assert.deepEqual(whole, { picture: "p.jpg", focus: [] });
    assert.deepEqual(viewAgain(whole, ["a"], new Set()), {
      parts: 1,
      focus: [],
    });
    const some = keptView(
      {
        parts: 3,
        focus: [2, 9],
        look: "top",
        pose: [
          { joint: "Lid", at: 10 },
          { joint: "Gone", at: "min" },
        ],
        apart: true,
      },
      order,
      "p.jpg",
    );
    assert.deepEqual(some, {
      picture: "p.jpg",
      focus: ["b"],
      last: "c",
      look: "top",
      pose: { Lid: 10, Gone: "min" },
      apart: true,
    });
    assert.deepEqual(viewAgain(some, ["b", "a", "c"], new Set(["Lid"])), {
      parts: 3,
      focus: [1],
      look: "top",
      pose: [{ joint: "Lid", at: 10 }],
      apart: true,
    });
    // The last part that it showed is gone: up to the new one then.
    assert.equal(viewAgain(some, ["a", "b"], new Set())?.parts, 2);
    // Nothing new left, or no part at all.
    assert.equal(viewAgain(some, ["a", "c"], new Set()), null);
    assert.equal(viewAgain(whole, [], new Set()), null);
    // One of the whole piece round its new part shows what came since as well.
    const round = keptView({ parts: 4, focus: [1] }, order, "p.jpg");
    assert.equal(round.whole, true);
    assert.equal(viewAgain(round, ["a", "b", "x"], new Set())?.parts, 3);
    // And one up to its new part shows no more than that, also where it was the last.
    const latest = keptView({ parts: 4, focus: [4] }, order, "p.jpg");
    assert.deepEqual(latest, { picture: "p.jpg", focus: ["d"] });
    assert.equal(viewAgain(latest, ["a", "d", "x"], new Set())?.parts, 2);
    // A view of parts that names none new, whose last is gone, shows what there is.
    const calm = keptView({ parts: 2 }, order, "p.jpg");
    assert.equal(viewAgain(calm, ["a", "c"], new Set())?.parts, 2);
  });

  const step = (focus: string[], pictures = ["p"]): GuideStepSource => ({
    text: "Do it.",
    parts: [],
    pictures,
    view: { picture: "p", focus },
  });

  it("comes in the order of the steps, a part that none names behind the one before it", () => {
    assert.deepEqual(guideOrder([step(["a"]), step(["c"])], order), order);
    assert.deepEqual(
      guideOrder([step(["c"]), step(["a"]), step(["c", "a"])], order),
      ["c", "d", "a", "b"],
    );
    // A picture that the step hasn't any more says nothing.
    assert.deepEqual(
      guideOrder([step(["c"], ["other"]), step(["a"])], order),
      order,
    );
  });

  it("changes the parts of a step that it puts on, and keeps those that it goes on", () => {
    const before: GuideStepSource = {
      ...step(["b"], ["photo", "p"]),
      parts: ["A", "B", "C"],
      counts: { B: 2 },
      hold: "Hold it.",
    };
    const letters = new Set(["A", "B", "D"]);
    const view = { picture: "q", focus: ["d"] };
    assert.deepEqual(
      stepNow(before, letters, {
        view,
        told: { parts: ["D"], counts: { D: 1 } },
      }),
      {
        text: "Do it.",
        parts: ["A", "D"],
        counts: { D: 1 },
        pictures: ["photo", "q"],
        view,
      },
    );
    assert.deepEqual(stepNow(before, new Set(["A"]), null), {
      text: "Do it.",
      parts: ["A"],
      pictures: ["photo", "p"],
      view: before.view,
      hold: "Hold it.",
    });
    // A view that tells of no part leaves those of before.
    assert.deepEqual(
      stepNow({ ...before, counts: undefined }, letters, { view, told: {} })
        .parts,
      ["A", "B"],
    );
  });

  it("is read from the file of the guide, and left out where it is wrong", () => {
    const picture = `${"0a".repeat(12)}.jpg`;
    const read = (view: unknown) =>
      guideSourceFrom({
        title: "Box",
        language: "en",
        tools: [],
        cover: null,
        design: null,
        parts: [],
        steps: [{ text: "Do it.", parts: [], pictures: [picture], view }],
      })?.steps[0]?.view;
    const right = {
      picture,
      focus: ["a"],
      last: "b",
      whole: true,
      look: "top",
      pose: { Lid: 5 },
      apart: true,
      inPlace: true,
    };
    assert.deepEqual(read(right), right);
    assert.deepEqual(read({ picture, focus: [] }), { picture, focus: [] });
    for (const wrong of [
      null,
      { ...right, picture: "other" },
      { ...right, focus: "a" },
      { ...right, last: 4 },
      { ...right, look: "inside" },
      { ...right, pose: { Lid: "open" } },
    ]) {
      assert.equal(read(wrong), undefined);
    }
  });

  it("leaves the parts of a guide made before they knew their objects as they are", () => {
    const part = {
      letter: "A",
      name: "Lid",
      count: 1,
      picture: "<svg></svg>",
      width: 1,
      height: 1,
    };
    assert.deepEqual(partsNow(assembledBox(), [part]), [part]);
    // Fewer objects than before are counted anew.
    const pair = {
      ...part,
      letter: "Q",
      name: "Boards",
      count: 7,
      objects: ["bottom", "front"],
    };
    const [both] = partsNow(assembledBox(), [pair]);
    assert.deepEqual([both?.letter, both?.count], ["Q", 7]);
    const [one] = partsNow(assembledBox(), [
      { ...pair, objects: ["bottom", "gone"] },
    ]);
    assert.equal(one?.count, 1);
  });

  it("is told to the user in the editor, with what is left to do", () => {
    const done = { gone: [], kept: [], added: [] };
    assert.equal(
      updatedText(done, textOf("en")),
      "The guide shows the design of now, as a new version.",
    );
    assert.equal(
      updatedText({ gone: [3], kept: [1, 2], added: ["Shelf"] }, textOf("de")),
      "Die Anleitung zeigt den Entwurf, wie er jetzt ist, in einer neuen Version. Schritt 3 setzt Teile ein, die es nicht mehr gibt: Lösche ihn, oder ändere Text und Bild. Schritt 1, 2 behält sein Bild von vorher, das nur der Chat neu zeichnen kann. Neu im Entwurf und noch ohne Schritt: Shelf. Bitte den Chat, die Anleitung damit neu zu erstellen.",
    );
  });
});
